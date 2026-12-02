import { ReservationWithOptionalBorrowerDetails } from '../types/types';

type GTFunction = (message: string, options?: Record<string, unknown>) => string;

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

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

export function formatMonth(date: Date, gt: GTFunction): string {
  return gt(MONTHS[date.getMonth()]!);
}

export function formatDay(date: Date, gt: GTFunction): string {
  return `${gt(WEEKDAYS[date.getDay()]!)}, ${gt(MONTHS[date.getMonth()]!)} ${date.getDate()}`;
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
  gt: GTFunction
) {
  const { start, end, allDay } = res;

  if (allDay) {
    return sameDay(start, end)
      ? `${formatDay(start, gt)}, ${gt('all day')}`
      : `${formatDay(start, gt)} – ${formatDay(end, gt)}`;
  }

  return sameDay(start, end)
    ? `${formatDay(start, gt)}, ${formatTime(start, gt)} – ${formatTime(end, gt)}`
    : `${formatDay(start, gt)}, ${formatTime(start, gt)} – ${formatDay(end, gt)}, ${formatTime(end, gt)}`;
}
