const dateTime = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  dateStyle: 'medium',
  timeStyle: 'short',
});
// Calendar dates (expected delivery) are stored as UTC midnight of that date.
const calendar = new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', dateStyle: 'medium' });
const istDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' });

export const formatDateTime = (value) => (value ? dateTime.format(new Date(value)) : '—');
export const formatCalendarDate = (value) => (value ? calendar.format(new Date(value)) : '—');
/** Today in the business timezone, as YYYY-MM-DD (the earliest allowed delivery date). */
export const todayIst = () => istDay.format(new Date());
