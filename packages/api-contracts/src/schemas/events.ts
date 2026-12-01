import { z } from 'zod';
import { itemSchema, orgSchema, reservationSchema } from './web';

export const RESERVATION_EVENTS_CHANNEL = 'reservation_events';
export const ORG_EVENTS_CHANNEL = 'org_events';
export const ITEM_EVENTS_CHANNEL = 'item_events';
export const ORG_MEMBER_EVENTS_CHANNEL = 'org_member_events';

export const reservationEventTypeEnum = z.enum(['created', 'updated', 'deleted', 'status-changed']);

export type ReservationEventType = z.infer<typeof reservationEventTypeEnum>;

export const reservationEventSchema = z.object({
  kind: z.literal('reservation'),
  type: reservationEventTypeEnum,
  orgId: z.number().int().gte(0),
  itemId: z.number().int().gte(0),
  reservation: reservationSchema
});

export type ReservationEvent = z.infer<typeof reservationEventSchema>;

export const orgEventTypeEnum = z.enum(['created', 'updated', 'deleted']);

export type OrgEventType = z.infer<typeof orgEventTypeEnum>;

export const orgEventSchema = z.object({
  kind: z.literal('org'),
  type: orgEventTypeEnum,
  org: orgSchema,
  recipientUserIds: z.array(z.string())
});

export type OrgEvent = z.infer<typeof orgEventSchema>;

export const orgEventClientSchema = orgEventSchema.omit({ recipientUserIds: true });

export type OrgEventClient = z.infer<typeof orgEventClientSchema>;

export const itemEventTypeEnum = z.enum(['created', 'updated', 'deleted']);

export type ItemEventType = z.infer<typeof itemEventTypeEnum>;

export const itemEventSchema = z.object({
  kind: z.literal('item'),
  type: itemEventTypeEnum,
  orgId: z.number().int().gte(0),
  item: itemSchema
});

export type ItemEvent = z.infer<typeof itemEventSchema>;

export const orgMemberEventTypeEnum = z.enum(['added', 'removed']);

export type OrgMemberEventType = z.infer<typeof orgMemberEventTypeEnum>;

export const orgMemberEventSchema = z.object({
  kind: z.literal('org-member'),
  type: orgMemberEventTypeEnum,
  orgId: z.number().int().gte(0),
  memberType: z.enum(['admin', 'user']),
  member: z.object({ userId: z.string(), email: z.string() })
});

export type OrgMemberEvent = z.infer<typeof orgMemberEventSchema>;

export type PushEvent = ReservationEvent | OrgEvent | ItemEvent | OrgMemberEvent;

export type ClientPushEvent = ReservationEvent | OrgEventClient | ItemEvent | OrgMemberEvent;
