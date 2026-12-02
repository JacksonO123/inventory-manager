import { pool } from '../../db';
import {
  ITEM_EVENTS_CHANNEL,
  ORG_EVENTS_CHANNEL,
  ORG_MEMBER_EVENTS_CHANNEL,
  RESERVATION_EVENTS_CHANNEL,
  type ItemEvent,
  type ItemEventType,
  type OrgEvent,
  type OrgEventType,
  type OrgMemberEvent,
  type OrgMemberEventType,
  type ReservationEvent,
  type ReservationEventType
} from '@invm/api-contracts/schemas';
import type {
  Item as ItemType,
  Org as OrgType,
  ReservationWithOptionalBorrowerDetails
} from '../../../types/types';

export function buildReservationEvent(
  type: ReservationEventType,
  orgId: number,
  itemId: number,
  reservation: ReservationWithOptionalBorrowerDetails
): ReservationEvent {
  return { kind: 'reservation', type, orgId, itemId, reservation };
}

export async function publishReservationEvent(event: ReservationEvent) {
  try {
    await pool.query('SELECT pg_notify($1, $2)', [
      RESERVATION_EVENTS_CHANNEL,
      JSON.stringify(event)
    ]);
  } catch (err) {
    console.error('[publish] failed to publish reservation event', err);
  }
}

export function buildOrgEvent(
  type: OrgEventType,
  org: OrgType,
  recipientUserIds: string[]
): OrgEvent {
  return { kind: 'org', type, org, recipientUserIds };
}

export async function publishOrgEvent(event: OrgEvent) {
  try {
    await pool.query('SELECT pg_notify($1, $2)', [ORG_EVENTS_CHANNEL, JSON.stringify(event)]);
  } catch (err) {
    console.error('[publish] failed to publish org event', err);
  }
}

export function buildItemEvent(type: ItemEventType, orgId: number, item: ItemType): ItemEvent {
  return { kind: 'item', type, orgId, item };
}

export async function publishItemEvent(event: ItemEvent) {
  try {
    await pool.query('SELECT pg_notify($1, $2)', [ITEM_EVENTS_CHANNEL, JSON.stringify(event)]);
  } catch (err) {
    console.error('[publish] failed to publish item event', err);
  }
}

export function buildOrgMemberEvent(
  type: OrgMemberEventType,
  orgId: number,
  memberType: 'admin' | 'user',
  member: { userId: string; email: string }
): OrgMemberEvent {
  return { kind: 'org-member', type, orgId, memberType, member };
}

export async function publishOrgMemberEvent(event: OrgMemberEvent) {
  try {
    await pool.query('SELECT pg_notify($1, $2)', [
      ORG_MEMBER_EVENTS_CHANNEL,
      JSON.stringify(event)
    ]);
  } catch (err) {
    console.error('[publish] failed to publish org member event', err);
  }
}
