/*
  Small plain functions for the Reports page (UC-5.3).
  They do not talk to the database. They only work on lists of data,
  so they are easy to read and easy to test.
*/



/* The periods the staff can choose from */
export const PERIOD_OPTIONS = [
  { key: 'today', label: 'Today' },
  { key: 'last7', label: 'Last 7 days' },
  { key: 'thisMonth', label: 'This month' },
  { key: 'lastMonth', label: 'Last month' },
  { key: 'thisYear', label: 'This year' },
  { key: 'custom', label: 'Custom dates' },
];



/* Turn a Date into the text YYYY-MM-DD (local date, not UTC) */
export function toDateText(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return year + '-' + month + '-' + day;
}



/* Turn the text YYYY-MM-DD into a Date at the start of that local day */
function startOfDay(text) {
  const parts = String(text).split('-');

  return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
}



/*
  Work out the start and the end of a period.
  "end" is the first moment AFTER the period (not included), so a
  record made at 23:59 on the last day is still counted.
  Returns { start, end, fromText, toText } or null if the dates are not okay.
*/
export function getPeriodRange(key, customFrom, customTo, now) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let start = null;
  let lastDay = null;

  if (key === 'today') {
    start = today;
    lastDay = today;
  } else if (key === 'last7') {
    start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6);
    lastDay = today;
  } else if (key === 'thisMonth') {
    start = new Date(today.getFullYear(), today.getMonth(), 1);
    lastDay = today;
  } else if (key === 'lastMonth') {
    start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    lastDay = new Date(today.getFullYear(), today.getMonth(), 0);
  } else if (key === 'thisYear') {
    start = new Date(today.getFullYear(), 0, 1);
    lastDay = today;
  } else if (key === 'custom') {
    if (!customFrom || !customTo) return null;

    start = startOfDay(customFrom);
    lastDay = startOfDay(customTo);

    if (isNaN(start.getTime()) || isNaN(lastDay.getTime())) return null;
    if (lastDay < start) return null;
  } else {
    return null;
  }

  const end = new Date(lastDay.getFullYear(), lastDay.getMonth(), lastDay.getDate() + 1);

  return {
    start: start,
    end: end,
    fromText: toDateText(start),
    toText: toDateText(lastDay),
  };
}



/* Add up the money. Bad or empty values count as 0. */
export function sumAmounts(rows, field) {
  let total = 0;

  rows.forEach(function (row) {
    const value = Number(row[field]);

    if (!isNaN(value)) total = total + value;
  });

  return total;
}



/* Count the bookings for each status */
export function countByStatus(bookings) {
  const counts = { pending: 0, confirmed: 0, completed: 0, cancelled: 0 };

  bookings.forEach(function (booking) {
    if (counts[booking.booking_status] !== undefined) {
      counts[booking.booking_status] = counts[booking.booking_status] + 1;
    }
  });

  return counts;
}



/*
  The most booked packages.
  Cancelled bookings are not counted.
  Returns the best "limit" packages: { title, bookings, travelers }.
*/
export function topPackages(bookings, limit) {
  const map = {};

  bookings.forEach(function (booking) {
    if (booking.booking_status === 'cancelled') return;

    const title = booking.packages && booking.packages.title ? booking.packages.title : 'Unknown package';

    if (!map[title]) {
      map[title] = { title: title, bookings: 0, travelers: 0 };
    }

    map[title].bookings = map[title].bookings + 1;
    map[title].travelers = map[title].travelers + (Number(booking.pax_count) || 0);
  });

  const list = Object.values(map);

  list.sort(function (a, b) {
    if (b.bookings !== a.bookings) return b.bookings - a.bookings;
    return a.title < b.title ? -1 : 1;
  });

  return list.slice(0, limit);
}



/*
  Make one safe cell for a CSV file.
  1. If the text starts with = + - or @, Excel may run it as a formula.
     We put a ' in front so it stays plain text.
  2. If the text has a comma, a quote or a new line, we wrap it in quotes.
*/
export function csvCell(value) {
  let text = value === null || value === undefined ? '' : String(value);

  if (/^[=+\-@\t\r]/.test(text)) {
    text = "'" + text;
  }

  if (/[",\n\r]/.test(text)) {
    text = '"' + text.replace(/"/g, '""') + '"';
  }

  return text;
}



/*
  Make the whole CSV text.
  columns is a list like [{ key: 'title', label: 'Package' }]
*/
export function makeCsv(columns, rows) {
  const lines = [];

  lines.push(columns.map(function (column) { return csvCell(column.label); }).join(','));

  rows.forEach(function (row) {
    lines.push(columns.map(function (column) { return csvCell(row[column.key]); }).join(','));
  });

  return lines.join('\r\n');
}



/* Ask the browser to save a CSV file */
export function downloadCsv(fileName, csvText) {
  /* The first character makes Excel read the file as UTF-8 */
  const blob = new Blob(['﻿' + csvText], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  URL.revokeObjectURL(url);
}
