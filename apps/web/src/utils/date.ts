import { ReservationWithOptionalBorrowerName } from '../types/types';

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

export function formatMonth(date: Date): string {
  return MONTHS[date.getMonth()]!;
}

export function formatDay(date: Date): string {
  return `${WEEKDAYS[date.getDay()]}, ${MONTHS[date.getMonth()]} ${date.getDate()}`;
}

export function formatTime(date: Date): string {
  const hours = date.getHours() % 12 || 12;
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const meridiem = date.getHours() < 12 ? 'AM' : 'PM';
  return `${hours}:${minutes} ${meridiem}`;
}

export function formatDuration(start: Date, end: Date, allDay: boolean) {
  if (allDay) {
    const days = Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
    return days <= 1 ? '1 day' : `${days} days`;
  }

  const mins = Math.round((end.getTime() - start.getTime()) / 60_000);

  if (mins < 60) {
    return `${mins} min`;
  }

  if (mins < 60 * 24) {
    const hours = Math.floor(mins / 60);
    const remainderMins = mins % 60;
    return remainderMins ? `${hours}h ${remainderMins}m` : `${hours}h`;
  }

  const days = Math.round(mins / (60 * 24));
  return `${days} day${days === 1 ? '' : 's'}`;
}

export function formatReservationRange(
  res: Pick<ReservationWithOptionalBorrowerName, 'start' | 'end' | 'allDay'>
) {
  const { start, end, allDay } = res;

  if (allDay) {
    return sameDay(start, end)
      ? `${formatDay(start)}, all day`
      : `${formatDay(start)} – ${formatDay(end)}`;
  }

  return sameDay(start, end)
    ? `${formatDay(start)}, ${formatTime(start)} – ${formatTime(end)}`
    : `${formatDay(start)}, ${formatTime(start)} – ${formatDay(end)}, ${formatTime(end)}`;
}
