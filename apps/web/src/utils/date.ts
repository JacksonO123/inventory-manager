import { ReservationWithOptionalBorrowerDetails } from '../types/types';

type GTFunction = (message: string, options?: Record<string, unknown>) => string;

export function hoursBetween(dateStart: Date, dateEnd: Date) {
  return (dateEnd.getTime() - dateStart.getTime()) / (1000 * 60 * 60);
}

export function sameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function formatMonth(date: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale, { month: 'short' }).format(date);
}

export function formatDay(date: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    month: 'short',
    day: 'numeric'
  }).format(date);
}

export function formatTime(date: Date, gt: GTFunction): string {
  const hours = date.getHours() % 12 || 12;
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const meridiem = date.getHours() < 12 ? gt('AM') : gt('PM');
  return `${hours}:${minutes} ${meridiem}`;
}

export function formatDuration(start: Date, end: Date, allDay: boolean, gt: GTFunction) {
  if (allDay) {
    const days = Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
    return days <= 1 ? gt('1 day') : gt('{days} days', { days });
  }

  const mins = Math.round((end.getTime() - start.getTime()) / 60_000);

  if (mins < 60) {
    return gt('{mins} min', { mins });
  }

  if (mins < 60 * 24) {
    const hours = Math.floor(mins / 60);
    const remainderMins = mins % 60;
    return remainderMins
      ? gt('{hours}h {remainderMins}m', { hours, remainderMins })
      : gt('{hours}h', { hours });
  }

  const days = Math.round(mins / (60 * 24));
  return days === 1 ? gt('1 day') : gt('{days} days', { days });
}

export function formatReservationRange(
  res: Pick<ReservationWithOptionalBorrowerDetails, 'start' | 'end' | 'allDay'>,
  gt: GTFunction,
  locale: string
) {
  const { start, end, allDay } = res;

  if (allDay) {
    return sameDay(start, end)
      ? `${formatDay(start, locale)}, ${gt('all day')}`
      : `${formatDay(start, locale)} – ${formatDay(end, locale)}`;
  }

  return sameDay(start, end)
    ? `${formatDay(start, locale)}, ${formatTime(start, gt)} – ${formatTime(end, gt)}`
    : `${formatDay(start, locale)}, ${formatTime(start, gt)} – ${formatDay(end, locale)}, ${formatTime(end, gt)}`;
}
