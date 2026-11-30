// Runs in Europe/London (see vitest.config.js).
import { describe, expect, it } from 'vitest';
import {
  clockTimeNearRide,
  formatClock,
  formatTimecode,
  parseTimecode,
} from '../../src/lib/timecode.js';

describe('formatTimecode', () => {
  it.each([
    [0, '0:00:00.0'],
    [83.45, '0:01:23.4'],
    [3723.9, '1:02:03.9'],
    [0.3, '0:00:00.3'],
    [-5, '-0:00:05.0'],
    [-0.04, '0:00:00.0'],
    [null, '-:--:--.-'],
  ])('%s -> %s', (seconds, text) => expect(formatTimecode(seconds)).toBe(text));
});

describe('parseTimecode', () => {
  it.each([
    ['45', 45],
    ['1:30', 90],
    ['1:02:03.5', 3723.5],
    [' -0:30 ', -30],
    ['90:00', 5400],
  ])('%j -> %s', (text, seconds) => expect(parseTimecode(text)).toBe(seconds));

  it.each(['', 'abc', '1:60', '1:2:3:4', '1.5:00', '1::2', '-'])('rejects %j', (text) =>
    expect(parseTimecode(text)).toBeNull()
  );

  it('round-trips with formatTimecode to a tenth of a second', () => {
    for (const s of [0, 1.5, 59.9, 3600, 4000.2, -12.3]) {
      expect(parseTimecode(formatTimecode(s))).toBe(Math.trunc(s * 10) / 10);
    }
  });
});

describe('formatClock', () => {
  it('shows local 24-hour time (BST in summer)', () => {
    expect(formatClock(Date.parse('2024-07-20T10:41:05.300Z'))).toBe('11:41:05');
    expect(formatClock(Date.parse('2024-01-20T10:41:05Z'))).toBe('10:41:05');
  });

  it('adds tenths only when asked and not zero', () => {
    expect(formatClock(Date.parse('2024-07-20T10:41:05.300Z'), { tenths: true })).toBe('11:41:05.3');
    expect(formatClock(Date.parse('2024-07-20T10:41:05Z'), { tenths: true })).toBe('11:41:05');
  });

  it('shows dashes for no time', () => expect(formatClock(null)).toBe('--:--:--'));

  it('shows the time in another time zone', () => {
    const t = Date.parse('2024-07-20T10:41:05.300Z');
    expect(formatClock(t, { timeZone: 'Europe/Paris' })).toBe('12:41:05');
    expect(formatClock(t, { timeZone: 'America/New_York', tenths: true })).toBe('06:41:05.3');
    expect(formatClock(t, { timeZone: 'UTC' })).toBe('10:41:05');
    expect(formatClock(t, { timeZone: 'Asia/Kolkata' })).toBe('16:11:05'); // half-hour offset
  });
});

describe('clockTimeNearRide', () => {
  const start = Date.parse('2024-07-20T10:40:58Z');
  const end = Date.parse('2024-07-20T12:24:37Z');

  it('reads a local clock time on the day of the ride', () => {
    expect(clockTimeNearRide('11:50', start, end)).toBe(Date.parse('2024-07-20T10:50:00Z'));
    expect(clockTimeNearRide('11:41:05.3', start, end)).toBe(Date.parse('2024-07-20T10:41:05.300Z'));
  });

  it('picks the right day for a ride that crosses midnight', () => {
    const nightStart = Date.parse('2024-01-10T23:30:00Z');
    const nightEnd = Date.parse('2024-01-11T00:45:00Z');
    expect(clockTimeNearRide('00:10', nightStart, nightEnd)).toBe(Date.parse('2024-01-11T00:10:00Z'));
    expect(clockTimeNearRide('23:50', nightStart, nightEnd)).toBe(Date.parse('2024-01-10T23:50:00Z'));
  });

  it.each(['25:00', '11:5', '11:60', 'noon', ''])('rejects %j', (text) =>
    expect(clockTimeNearRide(text, start, end)).toBeNull()
  );

  it('reads clock times in the ride’s time zone', () => {
    expect(clockTimeNearRide('12:50', start, end, 'Europe/Paris')).toBe(Date.parse('2024-07-20T10:50:00Z'));
    expect(clockTimeNearRide('06:50:30', start, end, 'America/New_York')).toBe(Date.parse('2024-07-20T10:50:30Z'));
    expect(clockTimeNearRide('16:20', start, end, 'Asia/Kolkata')).toBe(Date.parse('2024-07-20T10:50:00Z'));
  });

  it('picks the right day when the ride’s time zone is a day ahead of UTC', () => {
    // 23:30-00:45 UTC is 08:30-09:45 next morning in Tokyo
    const nightStart = Date.parse('2024-01-10T23:30:00Z');
    const nightEnd = Date.parse('2024-01-11T00:45:00Z');
    expect(clockTimeNearRide('09:00', nightStart, nightEnd, 'Asia/Tokyo')).toBe(Date.parse('2024-01-11T00:00:00Z'));
    expect(clockTimeNearRide('08:45', nightStart, nightEnd, 'Asia/Tokyo')).toBe(Date.parse('2024-01-10T23:45:00Z'));
  });

  it('round-trips with formatClock in any time zone', () => {
    for (const timeZone of ['Europe/London', 'Europe/Paris', 'America/Los_Angeles', 'Australia/Adelaide']) {
      const t = start + 1234500;
      expect(clockTimeNearRide(formatClock(t, { tenths: true, timeZone }), start, end, timeZone)).toBe(t);
    }
  });
});
