export function easterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day, 12);
}

export function nationalHolidaysForMonth(year: number, month: number): { day: number; name: string }[] {
  const holidays = [
    { month: 0, day: 1, name: "Confraternização Universal" },
    { month: 3, day: 21, name: "Tiradentes" },
    { month: 4, day: 1, name: "Dia do Trabalho" },
    { month: 8, day: 7, name: "Independência do Brasil" },
    { month: 9, day: 12, name: "Nossa Senhora Aparecida" },
    { month: 10, day: 2, name: "Finados" },
    { month: 10, day: 15, name: "Proclamação da República" },
    ...(year >= 2024 ? [{ month: 10, day: 20, name: "Consciência Negra" }] : []),
    { month: 11, day: 25, name: "Natal" },
  ];
  const goodFriday = easterSunday(year);
  goodFriday.setDate(goodFriday.getDate() - 2);
  holidays.push({ month: goodFriday.getMonth(), day: goodFriday.getDate(), name: "Paixão de Cristo" });
  return holidays.filter((holiday) => holiday.month === month).sort((a, b) => a.day - b.day)
    .map(({ day, name }) => ({ day, name }));
}
