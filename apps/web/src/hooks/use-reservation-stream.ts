import { useEffect, useRef } from 'react';
import { reservationEventSchema, type ReservationEvent } from '@invm/api-contracts/schemas';
import { useReservations } from '../stores/reservations';
import type { ReservationWithOptionalBorrowerName } from '../types/types';
import { tsr } from '../server/tsr';
import { env } from '../env';

const RECONNECT_BASE_MS = 1000;
const RECONNECT_MAX_MS = 15000;

function upsert(
  prev: ReservationWithOptionalBorrowerName[],
  next: ReservationWithOptionalBorrowerName
): ReservationWithOptionalBorrowerName[] {
  const index = prev.findIndex((reservation) => reservation.id === next.id);
  if (index === -1) return [...prev, next];
  const copy = [...prev];
  copy[index] = next;
  return copy;
}

export function useReservationStream(orgId: number, onReconnect?: () => void) {
  const setReservationsFor = useReservations((state) => state.setReservationsFor);
  const remove = useReservations((state) => state.remove);

  const onReconnectRef = useRef(onReconnect);
  onReconnectRef.current = onReconnect;

  useEffect(() => {
    let disposed = false;
    let socket: WebSocket | null = null;
    let reconnectTimer: number | undefined;
    let reconnectDelayMs = RECONNECT_BASE_MS;

    const handleEvent = (event: ReservationEvent) => {
      if (event.type === 'deleted') {
        remove(event.itemId, event.reservation.id);
      } else {
        setReservationsFor(event.itemId, (prev) => upsert(prev, event.reservation));
      }
    };

    async function connect() {
      if (disposed) return;

      const tokenResult = await tsr.reservation.getStreamToken.query({ params: { orgId } });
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
        try {
          const event = reservationEventSchema.parse(JSON.parse(String(message.data)));
          handleEvent(event);
        } catch {
          return;
        }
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
  }, [orgId, setReservationsFor, remove]);
}
