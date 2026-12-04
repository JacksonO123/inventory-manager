'use client';

import type {
  DateSelectInfo,
  EventClickInfo,
  EventDropInfo,
  EventResizeDoneInfo
} from '@fullcalendar/react';
import themePlugin from '@fullcalendar/react/themes/breezy';
import timeGridPlugin from '@fullcalendar/react/timegrid';
import interactionPlugin from '@fullcalendar/react/interaction';
import resourceTimelinePlugin from '@fullcalendar/react-scheduler/resource-timeline';

import '@fullcalendar/react/skeleton.css';
import '@fullcalendar/react/themes/breezy/theme.css';
import '@fullcalendar/react/themes/breezy/palettes/indigo.css';
import './style.css';

import dynamic from 'next/dynamic';
import { XIcon } from 'lucide-react';
import { cn } from 'cn';
import { useEffect, useMemo, useRef, useState } from 'react';

const FullCalendar = dynamic(() => import('@fullcalendar/react').then((mod) => mod.default), {
  ssr: false
});

import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { MAX_FREE_RESERVE_HOURS } from '../../utils/constants';
import { OTHER_RESERVATION_COLOR, PENDING_CLASS_NAME } from './constants';
import { hoursBetween, formatDuration, formatReservationRange } from '../../utils/date';
import { toast } from '../ui/toast';
import { BookingTargetForm } from './BookingTargetForm';
import { Org, Reservation, ReservationWithOptionalBorrowerDetails } from '../../types/types';
import { authClient } from '../../client/auth-client';
import { env } from '../../env';
import { QrCodeDialog } from './QrCodeDialog';
import {
  useReservationCrudForItem,
  useReservationCrudForOrg
} from '../../hooks/use-reservation-crud';
import { usePushStream } from '../../hooks/use-push-stream';
import { useReservationsFor } from '../../hooks/use-reservations-for';
import { useReservations } from '../../stores/reservations';
import { useItemsFor } from '../../hooks/use-items-for';
import { useItemCrudFor } from '../../hooks/use-item-crud';
import { useAdmin } from '../../hooks/use-admin';
import { tsr } from '../../server/tsr';
import { tsrErrorMessage } from '../../utils/utils';
import { ReservationActions } from './ReservationActions';
import { useTheme } from '../../hooks/use-theme';
import { T, Var, useGT, useLocale } from 'gt-next';

const DETAIL_PANEL_WIDTH = 288;
const DETAIL_PANEL_GAP = 12;
const DETAIL_VIEWPORT_MARGIN = 8;
const DETAIL_PANEL_ESTIMATED_HEIGHT = 200;
const CLICK_DRAG_THRESHOLD_PX = 5;
// a click can wobble across a slot edge and select two slots, so treat small moves as a click
const CLICK_JITTER_PX = 10;
const CLICK_BOOKING_MINUTES = 30;
// a reservation that has been picked on the calendar but not submitted yet (styled in style.css)
const DRAFT_CLASS_NAME = 'event-draft';

type GTFunction = (message: string, options?: Record<string, unknown>) => string;

function positionDetailPanel(x: number, y: number, panelHeight: number) {
  const left = Math.min(
    x + DETAIL_PANEL_GAP,
    window.innerWidth - DETAIL_PANEL_WIDTH - DETAIL_VIEWPORT_MARGIN
  );
  const top =
    y + DETAIL_PANEL_GAP + panelHeight > window.innerHeight - DETAIL_VIEWPORT_MARGIN
      ? y - DETAIL_PANEL_GAP - panelHeight
      : y + DETAIL_PANEL_GAP;

  return {
    left: Math.max(DETAIL_VIEWPORT_MARGIN, left),
    top: Math.max(DETAIL_VIEWPORT_MARGIN, top)
  };
}

function isInsidePopupSurface(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    (target.closest('[data-slot="dropdown-menu-content"]') !== null ||
      target.closest('[data-slot="dialog-content"]') !== null)
  );
}

/**
 * The server only sends a borrower's name to admins and to the borrower themselves, so a
 * reservation without a name is someone else's booking seen by a regular member.
 */
function reservationTitle(
  reservation: Pick<ReservationWithOptionalBorrowerDetails, 'borrowerName'>,
  gt: GTFunction
) {
  return reservation.borrowerName !== undefined
    ? gt("{name}'s reservation", { name: reservation.borrowerName })
    : gt('Reserved');
}

type CalendarProps = React.ComponentProps<'div'> & {
  org: Org;
  itemId: number;
  initialDate?: Date;
};

export function ItemCalendar({ org, itemId, initialDate, ...props }: CalendarProps) {
  const session = authClient.useSession();
  const { admin, superAdmin } = useAdmin();
  const gt = useGT();
  const locale = useLocale();
  const { reservations, setTempReservation, tempReservation } = useReservationsFor(itemId);
  const { addReservation, fetchReservationsBetweenDates, updateReservation, deleteReservation } =
    useReservationCrudForItem(org.id, itemId);
  const { items } = useItemsFor(org.id);
  const { editItemFields, setLentOut } = useItemCrudFor(org.id);
  const liveItem = items.find((item) => item.id === itemId);
  // the server enforces the same rule
  const bookable = liveItem === undefined || liveItem.is_available;
  const [selected, setSelected] = useState<{
    reservation: ReservationWithOptionalBorrowerDetails;
    x: number;
    y: number;
  } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // the draft sits on the calendar (movable and resizable) until the user hits reserve
  const [confirmingDraft, setConfirmingDraft] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [qrReservation, setQrReservation] = useState<ReservationWithOptionalBorrowerDetails | null>(
    null
  );

  const deletingRef = useRef(false);
  const detailRef = useRef<HTMLDivElement>(null);
  const confirmDialogRef = useRef<HTMLDivElement>(null);
  const calendarRef = useRef<HTMLDivElement>(null);
  const suppressSelectAtRef = useRef<{ x: number; y: number } | null>(null);
  const pointerDownAtRef = useRef<{ x: number; y: number } | null>(null);
  const userId = session.data?.user.id ?? null;

  const { theme } = useTheme();

  // Admins manage every booking; regular members only their own (the server enforces the same)
  const canModify = (reservation: ReservationWithOptionalBorrowerDetails) =>
    admin || superAdmin || reservation.borrower === userId;

  const statusForDuration = (start: Date, end: Date, isSelf: boolean) =>
    hoursBetween(start, end) > MAX_FREE_RESERVE_HOURS && !((admin || superAdmin) && !isSelf)
      ? 'pending'
      : 'accepted';

  const events = useMemo(() => {
    const all: ReservationWithOptionalBorrowerDetails[] = tempReservation
      ? [...reservations, tempReservation]
      : reservations;
    return all
      .filter((reservation) => reservation.status !== 'canceled')
      .map(({ status, ...res }) => {
        const mine = admin || superAdmin || res.borrower === userId;
        const event = {
          ...res,
          title:
            res.id === tempReservation?.id
              ? gt('New reservation')
              : reservationTitle(res, gt) +
                (status === 'pending' ? gt(' (Waiting for approval)') : ''),
          editable: mine,
          ...(mine ? {} : { color: OTHER_RESERVATION_COLOR })
        };
        const classNames = [
          status === 'pending' ? PENDING_CLASS_NAME : null,
          res.id === tempReservation?.id ? DRAFT_CLASS_NAME : null
        ].filter((name) => name !== null);
        return classNames.length > 0 ? { ...event, className: classNames.join(' ') } : event;
      });
  }, [reservations, tempReservation, admin, superAdmin, userId, gt]);

  const visibleRangeRef = useRef<{ start: Date; end: Date } | null>(null);

  usePushStream([`org:${org.id}`, 'orgs'], () => {
    const range = visibleRangeRef.current;
    if (range !== null) fetchReservationsBetweenDates(range.start, range.end);
  });

  const handleSelectEvent = (info: DateSelectInfo) => {
    if (session.data === null) return;

    info.view.calendar.unselect();

    if (suppressSelectAtRef.current !== null) {
      const { x, y } = suppressSelectAtRef.current;
      suppressSelectAtRef.current = null;
      const jsEvent = info.jsEvent;
      const traveled =
        jsEvent === null ? Infinity : Math.abs(jsEvent.clientX - x) + Math.abs(jsEvent.clientY - y);
      if (traveled <= CLICK_DRAG_THRESHOLD_PX) return;
    }
    const eventId = crypto.randomUUID();
    const start = info.start;
    const pressedAt = pointerDownAtRef.current;
    const isClick =
      !info.allDay &&
      pressedAt !== null &&
      info.jsEvent !== null &&
      Math.abs(info.jsEvent.clientX - pressedAt.x) + Math.abs(info.jsEvent.clientY - pressedAt.y) <=
        CLICK_JITTER_PX;
    const end = isClick ? new Date(start.getTime() + CLICK_BOOKING_MINUTES * 60_000) : info.end;

    const reservation: Reservation = {
      id: eventId,
      orgId: org.id,
      itemId: itemId,
      start,
      end,
      status: statusForDuration(start, end, true),
      allDay: info.allDay ?? false,
      borrower: session.data.user.id
    };

    setConfirmingDraft(false);
    setTempReservation(reservation);
  };

  function cancelDraft() {
    setConfirmingDraft(false);
    setTempReservation(null);
  }

  // drop a draft if the item goes out of service mid-booking
  useEffect(() => {
    if (!bookable && tempReservation !== null) cancelDraft();
  }, [bookable, tempReservation]);

  useEffect(() => {
    if (tempReservation === null || confirmingDraft) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') cancelDraft();
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [tempReservation, confirmingDraft]);

  async function commitEvent(borrowerEmail?: string) {
    if (session.data === null || tempReservation === null) return;

    const isSelf = borrowerEmail === undefined;
    const reservation: Reservation = {
      ...tempReservation,
      status: statusForDuration(tempReservation.start, tempReservation.end, isSelf)
    };

    const res = await addReservation(reservation, borrowerEmail ?? session.data.user.email);

    setConfirmingDraft(false);
    setTempReservation(null);

    if (res.status === 'error') {
      toast.add({
        type: 'error',
        title: res.error ?? gt('Failed to add reservation')
      });
    }
  }

  function moveTempReservation(info: {
    event: { id: string; start: Date | null; end: Date | null };
  }) {
    if (tempReservation === null || info.event.id !== tempReservation.id) return false;

    const start = info.event.start;
    const end = info.event.end;
    if (start === null || end === null) return false;

    setTempReservation({
      ...tempReservation,
      start,
      end,
      status: statusForDuration(start, end, true)
    });
    return true;
  }

  async function handleEventDrop(info: EventDropInfo) {
    const start = info.event.start;
    const end = info.event.end;
    if (start === null || end === null) return;

    if (moveTempReservation(info)) return;

    const ok = await updateReservation(info.event.id, start, end);
    if (!ok) info.revert();
  }

  async function handleEventResize(info: EventResizeDoneInfo) {
    const start = info.event.start;
    const end = info.event.end;
    if (start === null || end === null) return;

    if (moveTempReservation(info)) return;

    const ok = await updateReservation(info.event.id, start, end);
    if (!ok) info.revert();
  }

  function handleEventClick(info: EventClickInfo) {
    const target = reservations.find((reservation) => reservation.id === info.event.id);
    if (target === undefined) return;

    setSelected({
      reservation: target,
      x: info.jsEvent.clientX,
      y: info.jsEvent.clientY
    });
    setConfirmDelete(false);
  }

  async function handleDeleteClick() {
    if (selected === null || deletingRef.current) return;

    deletingRef.current = true;
    setDeleting(true);
    const ok = await deleteReservation(selected.reservation.id);
    setDeleting(false);
    deletingRef.current = false;

    if (ok) {
      setSelected(null);
      setConfirmDelete(false);
    }
  }

  useEffect(() => {
    if (selected === null) return;

    function handleMouseDown(event: MouseEvent) {
      const target = event.target as Element | null;
      if (detailRef.current?.contains(target)) return;
      if (confirmDialogRef.current?.contains(target)) return;
      if (isInsidePopupSurface(target)) return;

      setSelected(null);

      if (calendarRef.current?.contains(target) ?? false) {
        suppressSelectAtRef.current = { x: event.clientX, y: event.clientY };
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setSelected(null);
    }

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [selected]);

  useEffect(() => {
    if (session.data === null) return;
    if (visibleRangeRef.current === null) return;
    const { start, end } = visibleRangeRef.current;
    fetchReservationsBetweenDates(start, end);
  }, [session.data]);

  async function validateUser(email: string): Promise<true | string> {
    const isValidMemberRes = await tsr.user.checkUserExists.mutate({
      body: { email }
    });
    return isValidMemberRes.status === 200
      ? isValidMemberRes.body.exists
        ? true
        : gt('Not a valid new member')
      : tsrErrorMessage(isValidMemberRes.body, gt('Failed to validate new member email'));
  }

  return (
    <>
      <Dialog
        open={tempReservation !== null && confirmingDraft}
        onOpenChange={(open) => !open && setConfirmingDraft(false)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {tempReservation?.status === 'pending' ? (
                <T>Request reservation?</T>
              ) : (
                <T>Confirm reservation?</T>
              )}
            </DialogTitle>
            {tempReservation !== null && (
              <div className="flex flex-col gap-2 text-sm">
                <p className="text-muted-foreground">
                  {formatReservationRange(tempReservation, gt, locale)} (
                  {formatDuration(
                    tempReservation.start,
                    tempReservation.end,
                    tempReservation.allDay,
                    gt
                  )}
                  )
                </p>
                {tempReservation.status === 'pending' && (
                  <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-amber-900">
                    <T>
                      Reservations longer than <Var>{MAX_FREE_RESERVE_HOURS}</Var> hours need an
                      admin to approve them.
                    </T>
                  </p>
                )}
              </div>
            )}
            <BookingTargetForm
              canBookForOther={admin || superAdmin}
              onSubmit={({ borrowerEmail }) => commitEvent(borrowerEmail)}
              onCancel={() => setConfirmingDraft(false)}
              externalValidator={validateUser}
            />
          </DialogHeader>
        </DialogContent>
      </Dialog>

      {selected !== null && (
        <div
          ref={detailRef}
          role="dialog"
          aria-label={gt('Reservation details')}
          className="fixed z-50 grid gap-4 rounded-xl bg-popover p-4 text-sm text-popover-foreground ring-1 ring-foreground/10"
          style={{
            ...positionDetailPanel(
              selected.x,
              selected.y,
              detailRef.current?.offsetHeight ?? DETAIL_PANEL_ESTIMATED_HEIGHT
            ),
            width: DETAIL_PANEL_WIDTH,
            maxHeight: `calc(100vh - ${DETAIL_VIEWPORT_MARGIN * 2}px)`,
            overflowY: 'auto'
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-medium leading-tight">
              {reservationTitle(selected.reservation, gt)}
            </h3>
            <button
              type="button"
              onClick={() => setSelected(null)}
              aria-label={gt('Close')}
              className="rounded p-0.5 text-muted-foreground hover:bg-muted"
            >
              <XIcon className="h-4 w-4" />
            </button>
          </div>
          <p className="text-muted-foreground">
            {formatReservationRange(selected.reservation, gt, locale)}
          </p>
          <p className="text-muted-foreground">
            <T>
              Status: <Var>{selected.reservation.status}</Var>
            </T>
          </p>
          {liveItem !== undefined ? (
            <div className="flex flex-wrap gap-1.5">
              <Badge variant={liveItem.is_damaged ? 'destructive' : 'secondary'}>
                {liveItem.is_damaged ? <T>Damaged</T> : <T>Not damaged</T>}
              </Badge>
              <Badge variant={liveItem.is_available ? 'success' : 'destructive'}>
                {liveItem.is_available ? <T>Available</T> : <T>Not available</T>}
              </Badge>
            </div>
          ) : (
            <p className="text-muted-foreground">
              <T>This item is no longer in the organization.</T>
            </p>
          )}
          {(admin || superAdmin) && liveItem !== undefined ? (
            <ReservationActions
              item={liveItem}
              reservationEnd={selected.reservation.end}
              reservationStatus={selected.reservation.status}
              borrowerName={selected.reservation.borrowerName}
              borrowerEmail={selected.reservation.borrowerEmail}
              onSetLentOut={(isLentOut) => setLentOut(liveItem.id, isLentOut)}
              onEditItem={(edits) => editItemFields(liveItem.id, edits)}
              onShowQr={() => setQrReservation(selected.reservation)}
              onDelete={() => setConfirmDelete(true)}
            />
          ) : (
            canModify(selected.reservation) && (
              <Button
                variant="destructive"
                onClick={() => setConfirmDelete(true)}
                className="w-full"
                disabled={deleting}
              >
                <T>Delete</T>
              </Button>
            )
          )}
        </div>
      )}

      {qrReservation !== null && (
        <QrCodeDialog
          open={true}
          onOpenChange={(open) => !open && setQrReservation(null)}
          reservation={qrReservation}
          verifyUrl={`${env.WEB_BASE_URL}/qr-verify/${qrReservation.id}`}
        />
      )}

      <Dialog open={confirmDelete} onOpenChange={(open) => !open && setConfirmDelete(false)}>
        <DialogContent ref={confirmDialogRef}>
          <DialogHeader>
            <DialogTitle>
              <T>Delete reservation?</T>
            </DialogTitle>
            <div className="flex gap-4">
              <Button
                variant="destructive"
                onClick={handleDeleteClick}
                className="flex-1"
                disabled={deleting}
              >
                {deleting ? <T>Deleting…</T> : <T>Delete</T>}
              </Button>
              <Button
                onClick={() => setConfirmDelete(false)}
                variant="outline"
                className="flex-1"
                disabled={deleting}
              >
                <T>Cancel</T>
              </Button>
            </div>
          </DialogHeader>
        </DialogContent>
      </Dialog>

      <div
        {...props}
        ref={calendarRef}
        className={cn('flex flex-col gap-2', props.className)}
        onPointerDownCapture={(event) => {
          pointerDownAtRef.current = { x: event.clientX, y: event.clientY };
        }}
      >
        {!bookable ? (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            <p role="status" className="min-w-0 flex-1">
              <T>This item is damaged or unavailable, so it can&apos;t be reserved right now.</T>
            </p>
            {liveItem !== undefined && (admin || superAdmin) && (
              <Button
                size="sm"
                className="shrink-0"
                onClick={() => editItemFields(liveItem.id, { is_available: true })}
              >
                <T>Set as available</T>
              </Button>
            )}
          </div>
        ) : tempReservation === null ? (
          <p className="text-sm text-muted-foreground">
            <T>Click a time to start a reservation, or drag across the times you want.</T>
          </p>
        ) : (
          <div
            role="status"
            className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-primary/40 bg-primary/5 px-3 py-2 text-sm"
          >
            <div className="flex flex-col">
              <span className="font-medium">
                <T>New reservation:</T> {formatReservationRange(tempReservation, gt, locale)} (
                {formatDuration(
                  tempReservation.start,
                  tempReservation.end,
                  tempReservation.allDay,
                  gt
                )}
                )
              </span>
              <span className="text-muted-foreground">
                <T>Drag the block to move it, or pull its bottom edge to change the length.</T>
              </span>
            </div>
            <div className="ml-auto flex gap-2">
              <Button variant="outline" size="sm" onClick={cancelDraft}>
                <T>Cancel</T>
              </Button>
              <Button size="sm" onClick={() => setConfirmingDraft(true)}>
                <T>Reserve</T>
              </Button>
            </div>
          </div>
        )}
        <div className="min-h-0 flex-1">
          <FullCalendar
            plugins={[themePlugin, timeGridPlugin, interactionPlugin]}
            colorScheme={theme}
            initialView="timeGridWeek"
            initialDate={initialDate}
            selectable={selected === null && bookable}
            selectMirror={true}
            select={handleSelectEvent}
            datesSet={(arg) => {
              visibleRangeRef.current = { start: arg.start, end: arg.end };
              if (session.data !== null) {
                fetchReservationsBetweenDates(arg.start, arg.end);
              }
            }}
            events={events}
            editable={true}
            slotDuration="00:15:00"
            nowIndicator={true}
            height="100%"
            headerToolbar={{
              left: 'prev,next today',
              center: 'title',
              right: 'timeGridWeek,timeGridDay'
            }}
            eventDrop={handleEventDrop}
            eventResize={handleEventResize}
            eventClick={handleEventClick}
            eventDidMount={(info) => {
              if (info.event.extendedProps.status === 'pending') {
                info.el.style.borderStyle = 'dashed';
                info.el.style.borderWidth = '2px';
                info.el.style.opacity = '0.8';
              }
            }}
          />
        </div>
      </div>
    </>
  );
}

type OrgItemCalendarSummaryProps = React.ComponentProps<'div'> & {
  org: Org;
  visibleRangeRef: React.RefObject<{ start: Date; end: Date } | null>;
};

export function OrgItemCalendarSummary({
  org,
  visibleRangeRef,
  ...props
}: OrgItemCalendarSummaryProps) {
  const session = authClient.useSession();
  const gt = useGT();
  const locale = useLocale();
  const { items } = useItemsFor(org.id);
  const { editItemFields, setLentOut } = useItemCrudFor(org.id);
  const { reservations } = useReservations();
  const { fetchReservationsBetweenDates } = useReservationCrudForOrg(org.id);
  const { admin, superAdmin } = useAdmin();
  const userId = session.data?.user.id ?? null;
  const [selected, setSelected] = useState<{
    reservation: ReservationWithOptionalBorrowerDetails;
    x: number;
    y: number;
  } | null>(null);
  const [qrReservation, setQrReservation] = useState<ReservationWithOptionalBorrowerDetails | null>(
    null
  );
  const detailRef = useRef<HTMLDivElement>(null);
  const itemIdToName = useMemo(
    () =>
      items.reduce(
        (acc, curr) => {
          acc[curr.id] = curr.name;
          return acc;
        },
        {} as Record<number, string>
      ),
    [items]
  );
  const liveItem =
    selected !== null ? items.find((i) => i.id === selected.reservation.itemId) : undefined;

  const { theme } = useTheme();

  useEffect(() => {
    if (session.data === null) return;
    if (visibleRangeRef.current === null) return;
    const { start, end } = visibleRangeRef.current;
    fetchReservationsBetweenDates(start, end);
  }, [session.data]);

  const flatReservations = useMemo(
    () =>
      Object.values(reservations)
        .flat()
        .filter((reservation) => reservation.status !== 'canceled'),
    [reservations]
  );

  const resources = useMemo(
    () =>
      Object.keys(reservations).map((itemId) => ({
        id: itemId,
        title: itemIdToName[Number(itemId)]
      })),
    [reservations, itemIdToName]
  );

  const events = flatReservations.map((reservation) => {
    const withResourceId = {
      ...reservation,
      resourceId: reservation.itemId + '',
      title: reservationTitle(reservation, gt),
      ...(admin || superAdmin || reservation.borrower === userId
        ? {}
        : { color: OTHER_RESERVATION_COLOR })
    };
    return reservation.status === 'pending'
      ? { ...withResourceId, className: PENDING_CLASS_NAME }
      : withResourceId;
  });

  function handleEventClick(info: EventClickInfo) {
    const target = flatReservations.find((reservation) => reservation.id === info.event.id);
    if (target === undefined) return;

    setSelected({
      reservation: target,
      x: info.jsEvent.clientX,
      y: info.jsEvent.clientY
    });
  }

  useEffect(() => {
    if (selected === null) return;

    function handleMouseDown(event: MouseEvent) {
      const target = event.target as Element | null;
      if (detailRef.current?.contains(target)) return;
      if (isInsidePopupSurface(target)) return;
      setSelected(null);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setSelected(null);
    }

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [selected]);

  return (
    <>
      {selected !== null && (
        <div
          ref={detailRef}
          role="dialog"
          aria-label={gt('Reservation details')}
          className="fixed z-50 grid gap-4 rounded-xl bg-popover p-4 text-sm text-popover-foreground ring-1 ring-foreground/10"
          style={{
            ...positionDetailPanel(
              selected.x,
              selected.y,
              detailRef.current?.offsetHeight ?? DETAIL_PANEL_ESTIMATED_HEIGHT
            ),
            width: DETAIL_PANEL_WIDTH,
            maxHeight: `calc(100vh - ${DETAIL_VIEWPORT_MARGIN * 2}px)`,
            overflowY: 'auto'
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-medium leading-tight">
              {reservationTitle(selected.reservation, gt)}
            </h3>
            <button
              type="button"
              onClick={() => setSelected(null)}
              aria-label={gt('Close')}
              className="rounded p-0.5 text-muted-foreground hover:bg-muted"
            >
              <XIcon className="h-4 w-4" />
            </button>
          </div>
          <p className="text-muted-foreground">
            {formatReservationRange(selected.reservation, gt, locale)}
          </p>
          <p className="text-muted-foreground">
            <T>
              Status: <Var>{selected.reservation.status}</Var>
            </T>
          </p>
          {liveItem !== undefined && (
            <div className="flex flex-wrap gap-1.5">
              <Badge variant={liveItem.is_damaged ? 'destructive' : 'secondary'}>
                {liveItem.is_damaged ? <T>Damaged</T> : <T>Not damaged</T>}
              </Badge>
              <Badge variant={liveItem.is_available ? 'success' : 'destructive'}>
                {liveItem.is_available ? <T>Available</T> : <T>Not available</T>}
              </Badge>
            </div>
          )}
          {(admin || superAdmin) && liveItem !== undefined && (
            <ReservationActions
              item={liveItem}
              reservationEnd={selected.reservation.end}
              reservationStatus={selected.reservation.status}
              borrowerName={selected.reservation.borrowerName}
              borrowerEmail={selected.reservation.borrowerEmail}
              onSetLentOut={(isLentOut) => setLentOut(liveItem.id, isLentOut)}
              onEditItem={(edits) => editItemFields(liveItem.id, edits)}
              onShowQr={() => setQrReservation(selected.reservation)}
            />
          )}
        </div>
      )}

      {qrReservation !== null && (
        <QrCodeDialog
          open={true}
          onOpenChange={(open) => !open && setQrReservation(null)}
          reservation={qrReservation}
          verifyUrl={`${env.WEB_BASE_URL}/qr-verify/${qrReservation.id}`}
        />
      )}

      <div {...props}>
        <FullCalendar
          plugins={[themePlugin, resourceTimelinePlugin]}
          colorScheme={theme}
          schedulerLicenseKey="CC-Attribution-NonCommercial-NoDerivatives"
          headerToolbar={{
            start: 'today prev,next title',
            end: 'resourceTimelineDay,resourceTimelineWeek,resourceTimelineMonth'
          }}
          datesSet={(arg) => {
            visibleRangeRef.current = { start: arg.start, end: arg.end };
            if (session.data !== null) {
              fetchReservationsBetweenDates(arg.start, arg.end);
            }
          }}
          height="100%"
          initialView="resourceTimelineDay"
          resources={resources}
          events={events}
          eventClick={handleEventClick}
        />
      </div>
    </>
  );
}
