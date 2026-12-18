export const BUSINESS_TIMEZONE = 'Asia/Kolkata';

const dateFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: BUSINESS_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

// "YYYY-MM-DD" of the given instant in IST (D-23).
export const istDate = (instant = new Date()) => dateFormat.format(instant);
export const istYear = (instant = new Date()) => istDate(instant).slice(0, 4);

// UTC instant at which an IST calendar day starts (IST is UTC+05:30, no DST).
export const istDayStart = (yyyyMmDd) => new Date(`${yyyyMmDd}T00:00:00+05:30`);
