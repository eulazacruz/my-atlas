/* Virada do dia do casal: humor, bateria e status valem até o próximo horário de virada. */
export const DEFAULT_RESET_HOUR = 5;
export function lastReset(hour = DEFAULT_RESET_HOUR, now = new Date()) {
  const r = new Date(now);
  r.setHours(hour, 0, 0, 0);
  if (now < r) r.setDate(r.getDate() - 1);
  return r;
}
export const isStale = (ts: string | null | undefined, hour = DEFAULT_RESET_HOUR) => !ts || new Date(ts) < lastReset(hour);
export const periodKey = (hour = DEFAULT_RESET_HOUR) => lastReset(hour).toISOString().slice(0, 13);
