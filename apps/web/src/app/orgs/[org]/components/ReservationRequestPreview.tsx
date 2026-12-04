import { ArrowRight, CalendarDays, Clock } from 'lucide-react';
import Link from 'next/link';
import { Org, Reservation, ReservationWithOptionalBorrowerDetails } from '../../../../types/types';
import { Button } from '../../../../components/ui/button';
import { T, Var, useGT, useLocale } from 'gt-next';
import {
  formatDay,
  formatTime,
  formatMonth,
  formatDuration,
  sameDay
} from '../../../../utils/date';

type ReservationRequestCardProps = {
  req: ReservationWithOptionalBorrowerDetails;
  org: Org;
  itemName?: string;
  onAccept: () => void;
  onReject: () => void;
};

export function ReservationRequestCard({
  req,
  org,
  itemName,
  onAccept,
  onReject
}: ReservationRequestCardProps) {
  const gt = useGT();
  return (
    <ReservationCard
      reservation={req}
      title={req.borrowerName ?? gt('Unknown')}
      item={
        <Link href={`/orgs/${org.path}/${req.itemId}`} className="hover:underline">
          {itemName ?? (
            <T>
              Item <Var>{req.itemId}</Var>
            </T>
          )}
        </Link>
      }
      actions={
        <>
          <Link
            href={`/orgs/${org.path}/${req.itemId}?date=${encodeURIComponent(req.start.toISOString())}`}
          >
            <Button variant="ghost">
              <CalendarDays className="h-4 w-4" />
              <T>View</T>
            </Button>
          </Link>
          <Button variant="destructive" onClick={onReject}>
            <T>Reject</T>
          </Button>
          <Button onClick={onAccept}>
            <T>Accept</T>
          </Button>
        </>
      }
    />
  );
}

type ReservationCardProps = {
  reservation: Reservation;
  title: React.ReactNode;
  /** The item this reservation is for, rendered below the title */
  item?: React.ReactNode;
  /** Rendered at the right of the title row, e.g. buttons or a status badge */
  actions?: React.ReactNode;
};

/** Date tile, title and time range for one reservation; shared by admin and member views */
export function ReservationCard({ reservation: req, title, item, actions }: ReservationCardProps) {
  const single = sameDay(req.start, req.end);
  const gt = useGT();
  const locale = useLocale();

  return (
    <div className="flex items-start gap-4 rounded-md border p-4">
      <div className="flex w-14 shrink-0 flex-col items-center rounded-md bg-muted py-2 text-center">
        <span className="text-xs text-muted-foreground">{formatMonth(req.start, locale)}</span>
        <span className="text-xl font-semibold leading-none">{req.start.getDate()}</span>
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <h3 className="truncate font-medium">{title}</h3>
          {actions !== undefined && <div className="flex gap-2 items-center">{actions}</div>}
        </div>

        {item !== undefined && <div className="truncate text-sm">{item}</div>}

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
          {req.allDay ? (
            <>
              <CalendarDays className="h-4 w-4" />
              {single ? (
                <span>
                  {formatDay(req.start, locale)}, <T>all day</T>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1">
                  {formatDay(req.start, locale)}
                  <ArrowRight className="h-3.5 w-3.5" />
                  {formatDay(req.end, locale)}
                </span>
              )}
            </>
          ) : single ? (
            <>
              <Clock className="h-4 w-4" />
              <span className="inline-flex items-center gap-1">
                {formatTime(req.start, gt)}
                <ArrowRight className="h-3.5 w-3.5" />
                {formatTime(req.end, gt)}
              </span>
            </>
          ) : (
            <>
              <CalendarDays className="h-4 w-4" />
              <span className="inline-flex items-center gap-1">
                {formatDay(req.start, locale)}, {formatTime(req.start, gt)}
                <ArrowRight className="h-3.5 w-3.5" />
                {formatDay(req.end, locale)}, {formatTime(req.end, gt)}
              </span>
            </>
          )}
          <span aria-hidden>·</span>
          <span>{formatDuration(req.start, req.end, req.allDay, gt)}</span>
        </div>
      </div>
    </div>
  );
}
