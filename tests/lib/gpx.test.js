import { describe, expect, it } from 'vitest';
import { parseGpx } from '../../src/lib/gpx.js';
import { makeRide } from '../helpers/gpx.js';

const pt = (lat, lon, time, extra = '') =>
  `<trkpt lat="${lat}" lon="${lon}">${extra}${time ? `<time>${time}</time>` : ''}</trkpt>`;

describe('parseGpx', () => {
  it('reads every point with numeric coordinates, elevation, time and speed', () => {
    const ride = makeRide({ count: 10 });
    const route = parseGpx(ride.text);
    expect(route.name).toBe('Test ride');
    expect(route.hasTimes).toBe(true);
    expect(route.droppedPoints).toBe(0);
    expect(route.points).toHaveLength(10);
    expect(route.points.map((p) => [p.lon, p.lat])).toEqual(ride.coords);
    expect(route.points.map((p) => p.time)).toEqual(ride.times);
    expect(route.points[3]).toMatchObject({ ele: 103, speed: 5 });
  });

  it('reads GPX 1.1 with metadata, several tracks and segments, and a comment before the root', () => {
    const route = parseGpx(`<?xml version="1.0"?><!-- exported -->
      <gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1">
        <metadata><name>Meta name</name><time>2024-01-01T00:00:00Z</time></metadata>
        <trk><trkseg>${pt(51, 0, '2024-01-01T10:00:00Z')}${pt(51.1, 0.1, '2024-01-01T10:00:01Z')}</trkseg>
             <trkseg>${pt(51.2, 0.2, '2024-01-01T10:05:00Z')}</trkseg></trk>
        <trk><trkseg>${pt(51.3, 0.3, '2024-01-01T11:00:00Z')}</trkseg></trk>
      </gpx>`);
    expect(route.points).toHaveLength(4);
    expect(route.name).toBe('Meta name');
    // The <metadata> time is not mistaken for a point's time
    expect(route.points[0].time).toBe(Date.parse('2024-01-01T10:00:00Z'));
  });

  it('ignores extensions such as heart rate', () => {
    const route = parseGpx(`<gpx xmlns:x="urn:x"><trk><trkseg>
      ${pt(1, 2, '2024-01-01T10:00:00Z', '<extensions><x:hr>140</x:hr></extensions>')}
      ${pt(1, 2, '2024-01-01T10:00:01Z')}</trkseg></trk></gpx>`);
    expect(route.points).toHaveLength(2);
  });

  it('drops points with no time or a time that goes backwards, keeping times in line with points', () => {
    const route = parseGpx(`<gpx><trk><name>T</name><trkseg>
      ${pt(1, 1, '2024-01-01T10:00:00Z')}${pt(2, 2, null)}${pt(3, 3, '2024-01-01T10:00:05Z')}
      ${pt(4, 4, '2024-01-01T10:00:03Z')}${pt(5, 5, '2024-01-01T10:00:09Z')}</trkseg></trk></gpx>`);
    expect(route.points.map((p) => p.lat)).toEqual([1, 3, 5]);
    expect(route.droppedPoints).toBe(2);
  });

  it('keeps the whole route, untimed, when most points have no time', () => {
    const route = parseGpx(`<gpx><trk><trkseg>
      ${pt(1, 1, '2024-01-01T10:00:00Z')}${pt(2, 2, null)}${pt(3, 3, null)}${pt(4, 4, null)}</trkseg></trk></gpx>`);
    expect(route.points).toHaveLength(4);
    expect(route.hasTimes).toBe(false);
  });

  it('falls back to route points for planned routes', () => {
    const route = parseGpx('<gpx><rte><name>Planned</name><rtept lat="1" lon="2"/><rtept lat="3" lon="4"/></rte></gpx>');
    expect(route.points).toHaveLength(2);
    expect(route.name).toBe('Planned');
    expect(route.hasTimes).toBe(false);
  });

  it('skips points with missing or invalid coordinates', () => {
    const route = parseGpx(`<gpx><trk><trkseg><trkpt lat="" lon="1"/><trkpt lat="x" lon="1"/>${pt(1, 1, null)}</trkseg></trk></gpx>`);
    expect(route.points).toHaveLength(1);
  });

  it('returns a null name when the file has none', () => {
    expect(parseGpx(makeRide({ count: 2, name: null }).text).name).toBeNull();
  });

  it('throws on text that is not XML', () => {
    expect(() => parseGpx('<gpx><trk>')).toThrow(/not valid XML/);
  });
});
