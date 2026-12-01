import { EventEmitter } from 'events';
import type { Client, Notification } from 'pg';
import { createListenClient } from './db';
import {
  RESERVATION_EVENTS_CHANNEL,
  reservationEventSchema,
  type ReservationEvent
} from '@invm/api-contracts/schemas';

const INITIAL_RETRY_MS = 1000;
const MAX_RETRY_MS = 15000;

export class ReservationListener extends EventEmitter {
  private client: Client | null = null;
  private closed = false;
  private connecting = false;
  private retryDelayMs = INITIAL_RETRY_MS;

  start() {
    this.closed = false;
    void this.connect();
  }

  stop() {
    this.closed = true;
    void this.teardown();
  }

  private async connect() {
    if (this.closed || this.connecting) return;
    this.connecting = true;

    const client = createListenClient();
    this.client = client;

    client.on('error', (err) => {
      console.error('[push-server] listen client error:', err.message);
      void this.teardown();
    });
    client.on('end', () => void this.teardown());
    client.on('notification', (msg) => this.handleNotification(msg));

    try {
      await client.connect();
      await client.query(`LISTEN ${RESERVATION_EVENTS_CHANNEL}`);
      this.retryDelayMs = INITIAL_RETRY_MS;
      console.log(`[push-server] listening on channel ${RESERVATION_EVENTS_CHANNEL}`);
    } catch (err) {
      console.error('[push-server] failed to open listen connection:', err);
      await this.teardown();
    } finally {
      this.connecting = false;
    }
  }

  private handleNotification(msg: Notification) {
    if (msg.payload === undefined) return;

    let parsed: unknown;
    try {
      parsed = JSON.parse(msg.payload);
    } catch {
      console.error('[push-server] dropped notification with invalid JSON payload');
      return;
    }

    const result = reservationEventSchema.safeParse(parsed);
    if (!result.success) {
      console.error('[push-server] dropped notification that failed validation', result.error);
      return;
    }

    const event = result.data as ReservationEvent;
    this.emit('event', event);
  }

  private async teardown() {
    const client = this.client;
    this.client = null;

    if (client) {
      client.removeAllListeners();
      await client.end().catch(() => {});
    }

    if (this.closed) return;
    const delay = this.retryDelayMs;
    this.retryDelayMs = Math.min(this.retryDelayMs * 2, MAX_RETRY_MS);

    console.log(`[push-server] reconnecting listen client in ${delay}ms`);
    setTimeout(() => void this.connect(), delay);
  }
}
