import { addDays, getWeek } from 'date-fns';

export function getNextWeekNumber(now: Date = new Date()): number {
  return getWeek(addDays(now, 7));
}