export type CalendarView = "daily" | "weekly" | "monthly";

export function shiftCalendarDate(date: Date, direction: -1 | 1, view: CalendarView): Date {
  if (view !== "monthly") {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + direction * (view === "weekly" ? 7 : 1));
  }

  const first = new Date(date.getFullYear(), date.getMonth() + direction, 1);
  const lastDay = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return new Date(first.getFullYear(), first.getMonth(), Math.min(date.getDate(), lastDay));
}
