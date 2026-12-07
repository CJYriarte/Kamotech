/*
  Installment plan rules (same rules as the database function create_booking, SQL 26).
  The database is the real check. This file only helps the customer see the result early.

  Rules:
  - Full payment must be complete 30 days before the travel date.
  - Two installments must be at least 7 days apart.
  - One payment is due in 14 days, but never after the deadline.
*/

export const FULL_PAYMENT_DAYS_BEFORE_TRAVEL = 30;
export const MIN_DAYS_BETWEEN_INSTALLMENT = 7;

export function todayText() {
    return new Date().toISOString().slice(0, 10);
}

export function daysBetween(a, b) {
    const first = Date.parse(a + "T00:00:00Z");
    const second = Date.parse(b + "T00:00:00Z");

    if (isNaN(first) || isNaN(second)) {
        return null;
    }
    return Math.round(second - first) / 86400000;
}

// Add days to a date text and give a date text
export function addDays(dateText, days) {
    const start = Date.parse(dateText + "T00:00:00Z");

    return new Date(start + days * 86400000).toISOString().slice(0, 10);
}

/*
  Days left until the payment deadline (travel date minus 30 days).
  A negative number means the travel date is too close.
  Gives null if the date is not valid.
*/
export function getDaysLeft(tripDate, today) {
    const t = today || todayText();
    const days = daysBetween(t, tripDate);

    if (days === null) {
        return null;
    }

    return days - FULL_PAYMENT_DAYS_BEFORE_TRAVEL;
}

// Can the customer use this number of installments?
export function canUseInstallments(daysLeft, n) {
    if ( daysLeft === null || daysLeft < 0) {
        return false;
    }
    if (n === 1) {
        return true;
    }
    return daysLeft >= MIN_DAYS_BETWEEN_INSTALLMENT * n;
}

// The due dates or the date text for n installments
export function getDueDates(tripDate, n, today) {
    const t = today || todayText();
    const daysLeft = getDaysLeft(tripDate, t);
    const dates = [];

    if (!canUseInstallments(daysLeft, n)) {
        return dates;
    }
    if (n === 1) {
        dates.push(addDays(t, Math.min(14, daysLeft)));
    }
    for (let i = 1; i <= n; i++) {
        dates.push(addDays(t, Math.floor((daysLeft * i) / n)));
    }
    return dates;
}

/*
  Turn a database message into a safe message for the customer.
  Only the known messages are shown. Any other message is hidden.
*/
export function friendlyBookingError(message) {
    const text = String(message || '');

    if (text.indexOf('less than 30 days') !== -1) {
    return 'This travel date is less than 30 days away. Please send us an inquiry so our staff can help you.';
  }

  if (text.indexOf('not enough time left') !== -1) {
    return 'There is not enough time left for that many installments. Please choose fewer installments.';
  }

  if (text.indexOf('Privacy Policy') !== -1) {
    return 'Please accept the Privacy Policy first, then try again.';
  }

  if (text.indexOf('slots') !== -1 || text.indexOf('expired') !== -1 || text.indexOf('not currently available') !== -1) {
    return 'Sorry, this package or date is no longer available for that number of travelers.';
  }

  return 'Your booking could not be made. Please check your details and try again.';
}