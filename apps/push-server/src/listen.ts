import { EventEmitter } from 'events';
import type { Client, Notification } from 'pg';
import { createListenClient } from './db';
import {
  ITEM_EVENTS_CHANNEL,
  ORG_EVENTS_CHANNEL,
  ORG_MEMBER_EVENTS_CHANNEL,
  RESERVATION_EVENTS_CHANNEL,
  itemEventSchema,
  orgEventSchema,
  orgMemberEventSchema,
  reservationEventSchema,
  type PushEvent
} from '@invm/api-contracts/schemas';

const INITIAL_RETRY_MS = 1000;
const MAX_RETRY_MS = 15000;

const CHANNELS = [
  { channel: RESERVATION_EVENTS_CHANNEL, schema: reservationEventSchema },
  { channel: ORG_EVENTS_CHANNEL, schema: orgEventSchema },
  { channel: ITEM_EVENTS_CHANNEL, schema: itemEventSchema },
  { channel: ORG_MEMBER_EVENTS_CHANNEL, schema: orgMemberEventSchema }
] as const;

export class PushListener extends EventEmitter {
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
      for (const { channel } of CHANNELS) {
        await client.query(`LISTEN ${channel}`);
        console.log(`[push-server] listening on channel ${channel}`);
      }
      this.retryDelayMs = INITIAL_RETRY_MS;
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

    const entry = CHANNELS.find(({ channel }) => channel === msg.channel);
    if (entry === undefined) return;

    const result = entry.schema.safeParse(parsed);
    if (!result.success) {
      console.error('[push-server] dropped notification that failed validation', result.error);
      return;
    }

    this.emit('event', result.data as PushEvent);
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
