/** The example data belongs to one fixed day, so the screens never go stale. 10:30 AM in Ohio. */
export const NOW = "2026-12-23T15:30:00.000Z";
export const OFFICE_TIME_ZONE = "America/New_York";
const LAST_MOMENT_TODAY = "2026-12-24T04:59:59.000Z";

export type Clock = { now(): Date };

/** Starts at the fixed moment and ticks, so retry delays still pass. It never leaves the fixed day. */
export function officeClock(startedAt = Date.now()): Clock {
  const last = Date.parse(LAST_MOMENT_TODAY);
  return { now: () => new Date(Math.min(Date.parse(NOW) + Date.now() - startedAt, last)) };
}

/** The real time, for a company that works on its own tables. */
export const realClock: Clock = { now: () => new Date() };

/** A clock moved by hand, for tests and for building the example data. */
export function manualClock(start: string) {
  let current = Date.parse(start);
  return {
    now: () => new Date(current),
    advance(milliseconds: number) {
      current += milliseconds;
    },
    /** Never goes back. */
    moveTo(moment: string) {
      current = Math.max(current, Date.parse(moment));
    },
  };
}
export type ManualClock = ReturnType<typeof manualClock>;

export const after = (moment: string, milliseconds: number) => new Date(Date.parse(moment) + milliseconds).toISOString();

const dayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: OFFICE_TIME_ZONE });

/** The calendar day in the office, as YYYY-MM-DD. Budgets reset at midnight there, not at midnight UTC. */
export const officeDay = (moment: string | Date) => dayFormat.format(new Date(moment));

export const TODAY = officeDay(NOW);

/** Every day from `first` to `last`, both included. */
export function daysBetween(first: string, last: string) {
  const days: string[] = [];
  for (let day = first; day <= last; day = after(`${day}T12:00:00Z`, 86_400_000).slice(0, 10)) days.push(day);
  return days;
}
