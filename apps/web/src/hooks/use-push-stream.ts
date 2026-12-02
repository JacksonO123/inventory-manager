import { useEffect, useRef } from 'react';
import {
  itemEventSchema,
  orgEventClientSchema,
  orgMemberEventSchema,
  reservationEventSchema,
  type ClientPushEvent
} from '@invm/api-contracts/schemas';
import { useReservations } from '../stores/reservations';
import { useOrgs } from '../stores/orgs';
import { useItems } from '../stores/items';
import { useOrgMembers } from '../stores/org-members';
import type {
  Item,
  Org,
  PartialAdminAndEmail,
  ReservationWithOptionalBorrowerDetails
} from '../types/types';
import { tsr } from '../server/tsr';
import { env } from '../env';

const RECONNECT_BASE_MS = 1000;
const RECONNECT_MAX_MS = 15000;

function upsertReservation(
  prev: ReservationWithOptionalBorrowerDetails[],
  next: ReservationWithOptionalBorrowerDetails
): ReservationWithOptionalBorrowerDetails[] {
  const index = prev.findIndex((reservation) => reservation.id === next.id);
  if (index === -1) return [...prev, next];
  const copy = [...prev];
  copy[index] = next;
  return copy;
}

function upsertOrg(prev: Org[], next: Org): Org[] {
  const index = prev.findIndex((org) => org.id === next.id);
  if (index === -1) return [...prev, next];
  const copy = [...prev];
  copy[index] = next;
  return copy;
}

function upsertItem(prev: Item[], next: Item): Item[] {
  const index = prev.findIndex((item) => item.id === next.id);
  if (index === -1) return [...prev, next];
  const copy = [...prev];
  copy[index] = next;
  return copy;
}

function parsePushEvent(data: string): ClientPushEvent | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(data);
  } catch {
    return null;
  }

  const reservation = reservationEventSchema.safeParse(parsed);
  if (reservation.success) return reservation.data;

  const org = orgEventClientSchema.safeParse(parsed);
  if (org.success) return org.data;

  const item = itemEventSchema.safeParse(parsed);
  if (item.success) return item.data;

  const orgMember = orgMemberEventSchema.safeParse(parsed);
  if (orgMember.success) return orgMember.data;

  return null;
}

export function usePushStream(scopes: string[], onReconnect?: () => void) {
  const setReservationsFor = useReservations((state) => state.setReservationsFor);
  const removeReservation = useReservations((state) => state.remove);
  const setOrgs = useOrgs((state) => state.setOrgs);
  const setItemsFor = useItems((state) => state.setItemsFor);
  const setAdminMembersFor = useOrgMembers((state) => state.setAdminMembersFor);
  const setUserMembersFor = useOrgMembers((state) => state.setUserMembersFor);

  const onReconnectRef = useRef(onReconnect);
  onReconnectRef.current = onReconnect;

  const scopesKey = scopes.join(',');

  useEffect(() => {
    let disposed = false;
    let socket: WebSocket | null = null;
    let reconnectTimer: number | undefined;
    let reconnectDelayMs = RECONNECT_BASE_MS;

    const handleEvent = (event: ClientPushEvent) => {
      if (event.kind === 'reservation') {
        if (event.type === 'deleted') {
          removeReservation(event.itemId, event.reservation.id);
        } else {
          setReservationsFor(event.itemId, (prev) => upsertReservation(prev, event.reservation));
        }
        return;
      }

      if (event.kind === 'org') {
        if (event.type === 'deleted') {
          setOrgs((prev) => prev.filter((org) => org.id !== event.org.id));
        } else {
          setOrgs((prev) => upsertOrg(prev, event.org));
        }
        return;
      }

      if (event.kind === 'org-member') {
        const updateMembers = (prev: PartialAdminAndEmail[]) => {
          if (event.type === 'added') {
            const index = prev.findIndex((member) => member.email === event.member.email);
            if (index === -1) return [...prev, event.member];
            const copy = [...prev];
            copy[index] = event.member;
            return copy;
          }
          return prev.filter((member) => member.userId !== event.member.userId);
        };

        if (event.memberType === 'admin') {
          setAdminMembersFor(event.orgId, updateMembers);
        } else {
          setUserMembersFor(event.orgId, updateMembers);
        }

        return;
      }

      if (event.type === 'deleted') {
        setItemsFor(event.orgId, (prev) => prev.filter((item) => item.id !== event.item.id));
      } else {
        setItemsFor(event.orgId, (prev) => upsertItem(prev, event.item));
      }
    };

    async function connect() {
      if (disposed) return;

      const tokenResult = await tsr.reservation.getStreamToken.mutate({
        body: { scopes: scopesKey.split(',') }
      });
      if (disposed) return;

      if (tokenResult.status !== 200) {
        scheduleReconnect();
        return;
      }

      const url = new URL('/ws', env.PUSH_SERVER_WS_URL);
      url.searchParams.set('token', tokenResult.body.token);

      const nextSocket = new WebSocket(url.toString());
      socket = nextSocket;

      nextSocket.onopen = () => {
        reconnectDelayMs = RECONNECT_BASE_MS;
        onReconnectRef.current?.();
      };

      nextSocket.onmessage = (message) => {
        const event = parsePushEvent(String(message.data));
        if (event !== null) handleEvent(event);
      };

      nextSocket.onclose = () => {
        if (disposed) return;
        scheduleReconnect();
      };
    }

    function scheduleReconnect() {
      if (disposed) return;
      reconnectTimer = window.setTimeout(connect, reconnectDelayMs);
      reconnectDelayMs = Math.min(reconnectDelayMs * 2, RECONNECT_MAX_MS);
    }

    void connect();

    return () => {
      disposed = true;
      if (reconnectTimer !== undefined) window.clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, [
    scopesKey,
    setReservationsFor,
    removeReservation,
    setOrgs,
    setItemsFor,
    setAdminMembersFor,
    setUserMembersFor
  ]);
}
