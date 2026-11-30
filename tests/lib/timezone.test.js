// Runs with the browser time zone set to Europe/London (see vitest.config.js).
import { describe, expect, it } from 'vitest';
import {
  browserTimeZone,
  isValidTimeZone,
  listTimeZones,
  timeZoneLabel,
  zonedParts,
  zonedTimeToEpoch,
} from '../../src/lib/timezone.js';

describe('browserTimeZone', () => {
  it('reports the browser’s zone', () => expect(browserTimeZone()).toBe('Europe/London'));
});

describe('isValidTimeZone', () => {
  it('accepts IANA names and rejects anything else', () => {
    for (const zone of ['Europe/London', 'America/New_York', 'UTC', 'Asia/Kolkata']) {
      expect(isValidTimeZone(zone)).toBe(true);
    }
    for (const bad of ['Mars/Olympus', '', null, undefined, 42]) expect(isValidTimeZone(bad)).toBe(false);
  });
});

describe('listTimeZones', () => {
  it('is sorted and always offers UTC and the browser’s zone', () => {
    const zones = listTimeZones();
    expect(zones.length).toBeGreaterThan(300);
    expect(zones).toContain('UTC');
    expect(zones).toContain('Europe/London');
    expect(zones).toContain('Europe/Paris');
    expect([...zones].sort()).toEqual(zones);
  });
});

describe('zonedParts', () => {
  it('gives the wall-clock date and time in a zone', () => {
    const t = Date.parse('2024-01-10T23:30:15Z');
    expect(zonedParts(t, 'UTC')).toEqual({ year: 2024, month: 1, day: 10, hour: 23, minute: 30, second: 15 });
    expect(zonedParts(t, 'Asia/Tokyo')).toEqual({ year: 2024, month: 1, day: 11, hour: 8, minute: 30, second: 15 });
    expect(zonedParts(Date.parse('2024-01-11T00:00:00Z'), 'UTC').hour).toBe(0); // not 24
  });
});

describe('zonedTimeToEpoch', () => {
  const at = (zone, year, month, day, hour, minute, seconds = 0) =>
    zonedTimeToEpoch({ year, month, day, hour, minute }, seconds * 1000, zone);

  it('converts wall-clock time in summer and winter', () => {
    expect(at('Europe/London', 2024, 7, 20, 11, 0)).toBe(Date.parse('2024-07-20T10:00:00Z'));
    expect(at('Europe/London', 2024, 1, 20, 11, 0)).toBe(Date.parse('2024-01-20T11:00:00Z'));
    expect(at('America/New_York', 2024, 7, 20, 6, 41, 5.5)).toBe(Date.parse('2024-07-20T10:41:05.500Z'));
  });

  it('handles the day the clocks change', () => {
    // UK clocks went forward at 01:00 GMT on 31 March 2024, and back at 02:00 BST on 27 October
    expect(at('Europe/London', 2024, 3, 31, 0, 30)).toBe(Date.parse('2024-03-31T00:30:00Z'));
    expect(at('Europe/London', 2024, 3, 31, 2, 30)).toBe(Date.parse('2024-03-31T01:30:00Z'));
    expect(at('Europe/London', 2024, 10, 27, 3, 0)).toBe(Date.parse('2024-10-27T03:00:00Z'));
    // 01:30 on 31 March never happened in the UK: it lands just after the change
    expect(at('Europe/London', 2024, 3, 31, 1, 30)).toBe(Date.parse('2024-03-31T01:30:00Z'));
  });

  it('allows day overflow into the next month', () => {
    expect(at('UTC', 2024, 1, 32, 0, 0)).toBe(Date.parse('2024-02-01T00:00:00Z'));
  });
});

describe('timeZoneLabel', () => {
  it('names the zone as it was at that moment', () => {
    expect(timeZoneLabel(Date.parse('2024-07-20T10:00:00Z'), 'Europe/London')).toBe('BST');
    expect(timeZoneLabel(Date.parse('2024-01-20T10:00:00Z'), 'Europe/London')).toBe('GMT');
    expect(timeZoneLabel(Date.parse('2024-07-20T10:00:00Z'), 'Europe/Paris')).toBe('CEST');
    expect(timeZoneLabel(Date.parse('2024-07-20T10:00:00Z'), 'UTC')).toBe('UTC');
  });
});
