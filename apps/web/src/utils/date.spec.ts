import {
  hoursBetween,
  sameDay,
  formatMonth,
  formatDay,
  formatTime,
  formatDuration,
  formatReservationRange
} from './date';

// Stub translation function that performs ICU-style {var} interpolation.
const gt = (message: string, options?: Record<string, unknown>): string =>
  Object.entries(options ?? {}).reduce(
    (str, [key, value]) => str.split(`{${key}}`).join(String(value)),
    message
  );

describe('hoursBetween', () => {
  it('returns the number of hours between two dates', () => {
    const start = new Date('2026-01-01T00:00:00Z');
    const end = new Date('2026-01-01T06:00:00Z');

    expect(hoursBetween(start, end)).toBe(6);
  });

  it('returns a fractional value for sub-hour spans', () => {
    const start = new Date('2026-01-01T00:00:00Z');
    const end = new Date('2026-01-01T00:30:00Z');

    expect(hoursBetween(start, end)).toBeCloseTo(0.5);
  });

  it('returns a negative value when the end is before the start', () => {
    const start = new Date('2026-01-01T12:00:00Z');
    const end = new Date('2026-01-01T00:00:00Z');

    expect(hoursBetween(start, end)).toBe(-12);
  });

  it('returns zero for identical dates', () => {
    const date = new Date('2026-01-01T00:00:00Z');

    expect(hoursBetween(date, date)).toBe(0);
  });
});

describe('sameDay', () => {
  it('returns true when both dates are on the same calendar day', () => {
    const a = new Date(2026, 0, 1, 0, 0);
    const b = new Date(2026, 0, 1, 23, 59);

    expect(sameDay(a, b)).toBe(true);
  });

  it('returns false when the dates are on different calendar days', () => {
    const a = new Date(2026, 0, 1, 23, 59);
    const b = new Date(2026, 0, 2, 0, 0);

    expect(sameDay(a, b)).toBe(false);
  });
});

describe('formatMonth', () => {
  it('returns the short month name', () => {
    expect(formatMonth(new Date(2026, 0, 15), 'en')).toBe('Jan');
    expect(formatMonth(new Date(2026, 11, 1), 'en')).toBe('Dec');
  });
});

describe('formatDay', () => {
  it('formats as short weekday, short month and day number', () => {
    // 2026-01-01 is a Thursday
    expect(formatDay(new Date(2026, 0, 1), 'en')).toBe('Thu, Jan 1');
  });
});

describe('formatTime', () => {
  it('formats 12-hour time with two-digit minutes', () => {
    expect(formatTime(new Date(2026, 0, 1, 13, 5), gt)).toBe('1:05 PM');
    expect(formatTime(new Date(2026, 0, 1, 0, 5), gt)).toBe('12:05 AM');
    expect(formatTime(new Date(2026, 0, 1, 12, 0), gt)).toBe('12:00 PM');
  });
});

describe('formatDuration', () => {
  it('counts whole days for all-day reservations', () => {
    const start = new Date(2026, 0, 1);
    const end = new Date(2026, 0, 2);

    expect(formatDuration(start, end, true, gt)).toBe('2 days');
  });

  it('formats sub-hour spans as minutes', () => {
    const start = new Date(2026, 0, 1, 0, 0);
    const end = new Date(2026, 0, 1, 0, 30);

    expect(formatDuration(start, end, false, gt)).toBe('30 min');
  });

  it('formats hour spans with a minute remainder', () => {
    const start = new Date(2026, 0, 1, 0, 0);
    const end = new Date(2026, 0, 1, 2, 15);

    expect(formatDuration(start, end, false, gt)).toBe('2h 15m');
  });

  it('formats whole hour spans without a minute remainder', () => {
    const start = new Date(2026, 0, 1, 0, 0);
    const end = new Date(2026, 0, 1, 2, 0);

    expect(formatDuration(start, end, false, gt)).toBe('2h');
  });

  it('formats multi-day spans as days', () => {
    const start = new Date(2026, 0, 1, 0, 0);
    const end = new Date(2026, 0, 3, 0, 0);

    expect(formatDuration(start, end, false, gt)).toBe('2 days');
  });
});

describe('formatReservationRange', () => {
  const jan1 = new Date(2026, 0, 1);
  const jan2 = new Date(2026, 0, 2);

  it('formats a same-day all-day reservation', () => {
    expect(formatReservationRange({ start: jan1, end: jan1, allDay: true }, gt, 'en')).toBe(
      'Thu, Jan 1, all day'
    );
  });

  it('formats a multi-day all-day reservation', () => {
    expect(formatReservationRange({ start: jan1, end: jan2, allDay: true }, gt, 'en')).toBe(
      'Thu, Jan 1 – Fri, Jan 2'
    );
  });

  it('formats a same-day timed reservation', () => {
    const start = new Date(2026, 0, 1, 9, 0);
    const end = new Date(2026, 0, 1, 10, 30);

    expect(formatReservationRange({ start, end, allDay: false }, gt, 'en')).toBe(
      'Thu, Jan 1, 9:00 AM – 10:30 AM'
    );
  });

  it('formats a multi-day timed reservation', () => {
    const start = new Date(2026, 0, 1, 9, 0);
    const end = new Date(2026, 0, 2, 17, 0);

    expect(formatReservationRange({ start, end, allDay: false }, gt, 'en')).toBe(
      'Thu, Jan 1, 9:00 AM – Fri, Jan 2, 5:00 PM'
    );
  });
});
