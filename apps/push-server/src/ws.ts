import { WebSocket } from 'ws';
import { type PushEvent } from '@invm/api-contracts/schemas';
import { toClientFrame } from './util';

const DEFAULT_PING_INTERVAL_MS = 25000;

const ORGS_SCOPE = 'orgs';
const ITEMS_SCOPE = 'items';
const orgScope = (orgId: number) => `org:${orgId}`;

type TrackedSocket = {
  socket: WebSocket;
  alive: boolean;
};

type SocketEntry = {
  userId: string;
  scopes: Set<string>;
  tracked: TrackedSocket;
};

export class WsHub {
  private sockets = new Map<WebSocket, SocketEntry>();
  private pingIntervalMs: number;
  private pingTimer: NodeJS.Timeout | null = null;

  constructor(options?: { pingIntervalMs?: number }) {
    this.pingIntervalMs = options?.pingIntervalMs ?? DEFAULT_PING_INTERVAL_MS;
  }

  addSocket(userId: string, scopes: string[], socket: WebSocket) {
    const tracked: TrackedSocket = { socket, alive: true };
    this.sockets.set(socket, { userId, scopes: new Set(scopes), tracked });

    socket.on('pong', () => {
      tracked.alive = true;
    });
    socket.on('close', () => this.sockets.delete(socket));

    this.ensurePing();
  }

  fanout(event: PushEvent) {
    const matches = (entry: SocketEntry): boolean => {
      if (event.kind === 'org') {
        return entry.scopes.has(ORGS_SCOPE) && event.recipientUserIds.includes(entry.userId);
      }

      const scope = orgScope(event.orgId);
      if (event.kind === 'reservation') {
        return entry.scopes.has(scope);
      }

      if (event.kind === 'org-member') {
        return entry.scopes.has(scope);
      }

      return entry.scopes.has(scope) || entry.scopes.has(ITEMS_SCOPE);
    };

    const frame = JSON.stringify(toClientFrame(event));
    for (const entry of this.sockets.values()) {
      if (!matches(entry)) continue;
      if (entry.tracked.socket.readyState === WebSocket.OPEN) {
        entry.tracked.socket.send(frame);
      }
    }
  }

  close() {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }

    for (const { tracked } of this.sockets.values()) {
      tracked.socket.close();
    }

    this.sockets.clear();
  }

  private ensurePing() {
    if (this.pingTimer !== null) return;

    this.pingTimer = setInterval(() => {
      for (const { tracked } of this.sockets.values()) {
        if (tracked.alive === false) {
          tracked.socket.terminate();
          continue;
        }

        tracked.alive = false;
        if (tracked.socket.readyState === WebSocket.OPEN) {
          tracked.socket.ping();
        }
      }
    }, this.pingIntervalMs);

    this.pingTimer.unref?.();
  }
}
