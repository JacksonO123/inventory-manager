import { ClientPushEvent, OrgEventClient, PushEvent } from '@invm/api-contracts/schemas';
import type { ServerResponse } from 'http';

export function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

export function toClientFrame(event: PushEvent): ClientPushEvent {
  if (event.kind === 'org') {
    const clientEvent: OrgEventClient = { kind: event.kind, type: event.type, org: event.org };
    return clientEvent;
  }
  return event;
}
