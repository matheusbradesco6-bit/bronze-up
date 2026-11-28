export const calendarStartHour = 8;
export const calendarEndHour = 20;
export const calendarStartMinutes = calendarStartHour * 60;
export const calendarEndMinutes = calendarEndHour * 60;
export const calendarHours = Array.from({ length: calendarEndHour - calendarStartHour }, (_, index) => index + calendarStartHour);
