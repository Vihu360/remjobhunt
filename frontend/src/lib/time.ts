import { useSyncExternalStore } from "react";

const MINUTE = 60_000;

/** Minutes a zone is ahead of UTC at the given moment. */
export function zoneOffset(zone: string, at: number) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric",
  }).formatToParts(at);
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  const local = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  return Math.round((local - Math.floor(at / MINUTE) * MINUTE) / MINUTE);
}

/** Local time of day in a zone as a decimal hour, 0 to 24. */
export function localHour(zone: string, at: number) {
  const minutes = Math.floor(at / MINUTE) + zoneOffset(zone, at);
  return (((minutes % 1440) + 1440) % 1440) / 60;
}

export function formatHour(hour: number) {
  const minutes = Math.round(hour * 60) % 1440;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

export const WORKDAY = { start: 9, end: 17 };

/**
 * Where a team's core hours land in the viewer's day, as segments on a 0 to 24
 * axis (two when they cross midnight), and how many fall within 09:00 to 17:00.
 */
export function teamHoursInDay(core: { start: number; end: number }, teamZone: string, zone: string, at: number) {
  const shift = (zoneOffset(zone, at) - zoneOffset(teamZone, at)) / 60;
  const length = core.end - core.start;
  const start = (((core.start + shift) % 24) + 24) % 24;
  const end = start + length;
  const segments = end <= 24 ? [{ start, end }] : [{ start, end: 24 }, { start: 0, end: end - 24 }];
  const shared = segments.reduce(
    (sum, s) => sum + Math.max(0, Math.min(s.end, WORKDAY.end) - Math.max(s.start, WORKDAY.start)), 0);
  return { start, end: end % 24, length, segments, shared };
}

/** Current time, refreshed each minute. Null while rendering on the server. */
export function useNow() {
  const minute = useSyncExternalStore(
    (notify) => {
      const id = setInterval(notify, 5_000);
      return () => clearInterval(id);
    },
    () => Math.floor(Date.now() / MINUTE),
    () => null,
  );
  return minute === null ? null : minute * MINUTE;
}
