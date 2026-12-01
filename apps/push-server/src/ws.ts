import { WebSocket } from 'ws';
import type { ReservationEvent } from '@invm/api-contracts/schemas';

const DEFAULT_PING_INTERVAL_MS = 25000;

type TrackedSocket = {
  socket: WebSocket;
  alive: boolean;
};

export class WsHub {
  private sockets = new Map<number, Set<TrackedSocket>>();
  private pingIntervalMs: number;
  private pingTimer: NodeJS.Timeout | null = null;

  constructor(options?: { pingIntervalMs?: number }) {
    this.pingIntervalMs = options?.pingIntervalMs ?? DEFAULT_PING_INTERVAL_MS;
  }

  addSocket(orgId: number, socket: WebSocket) {
    const tracked: TrackedSocket = { socket, alive: true };

    let set = this.sockets.get(orgId);
    if (set === undefined) {
      set = new Set();
      this.sockets.set(orgId, set);
    }
    set.add(tracked);

    socket.on('pong', () => {
      tracked.alive = true;
    });
    socket.on('close', () => this.removeSocket(orgId, tracked));

    this.ensurePing();
  }

  removeSocket(orgId: number, tracked: TrackedSocket) {
    const set = this.sockets.get(orgId);
    if (set === undefined) return;
    set.delete(tracked);
    if (set.size === 0) this.sockets.delete(orgId);
  }

  fanout(event: ReservationEvent) {
    const set = this.sockets.get(event.orgId);
    if (set === undefined) return;

    const frame = JSON.stringify(event);
    for (const { socket } of set) {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(frame);
      }
    }
  }

  close() {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }

    for (const set of this.sockets.values()) {
      for (const { socket } of set) {
        socket.close();
      }
    }

    this.sockets.clear();
  }

  private ensurePing() {
    if (this.pingTimer !== null) return;

    this.pingTimer = setInterval(() => {
      for (const set of this.sockets.values()) {
        for (const tracked of set) {
          if (tracked.alive === false) {
            tracked.socket.terminate();
            continue;
          }

          tracked.alive = false;
          if (tracked.socket.readyState === WebSocket.OPEN) {
            tracked.socket.ping();
          }
        }
      }
    }, this.pingIntervalMs);

    this.pingTimer.unref?.();
  }
}
