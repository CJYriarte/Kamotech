/*
  MESSENGER (Phase 1, for the demo)

  This is NOT the Facebook API. It only does two simple things:
  1. Builds a link that opens a chat with the SkySurfers Facebook Page.
  2. Builds a ready message that staff can copy and paste into Messenger.

  Staff send the message by themselves. Nothing is sent automatically,
  nothing is saved in the database, and no secret key is needed.

  The full integration (messages coming in and going out by themselves) is Phase 2.
  It needs the adviser's approval because it changes the ERD.
*/



/*
  TODO: put the username of the SkySurfers Facebook Page here.
  Example: if the page is facebook.com/SkySurfersTravel, write 'SkySurfersTravel'.
  You may also paste the whole link, for example 'https://www.facebook.com/SkySurfersTravel'.
  Leave it empty ('') until the client gives the real page. The buttons stay off while it is empty.
  This is a public page name. It is NOT a secret.
*/
export const MESSENGER_PAGE = 'skysurferstravelandtours';



// A page username may only have letters, numbers, dots, dashes and underscores
function pageNameIsOk(name) {
  const text = String(name || '');

  if (text.length < 5 || text.length > 50) return false;

  const allowed = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.-_';

  for (let i = 0; i < text.length; i++) {
    if (allowed.indexOf(text[i]) === -1) return false;
  }

  return true;
}



/*
  The person may paste the whole Facebook link instead of only the username.
  This function takes the username out of the link. It accepts only these websites:
  facebook.com, www.facebook.com, m.facebook.com, fb.com, www.fb.com and m.me.
  If the text is not a link, it is returned as it is (the check below decides if it is fine).
*/
function getPageName(value) {
  let text = String(value || '').trim();

  if (text === '') return '';

  // Remove "https://" or "http://" at the start
  if (text.toLowerCase().indexOf('https://') === 0) text = text.slice(8);
  else if (text.toLowerCase().indexOf('http://') === 0) text = text.slice(7);

  // No slash means it is only the username
  if (text.indexOf('/') === -1) return text;

  // Split the host and the rest of the link
  const slashAt = text.indexOf('/');
  const host = text.slice(0, slashAt).toLowerCase();
  let rest = text.slice(slashAt + 1);

  const goodHosts = ['facebook.com', 'www.facebook.com', 'm.facebook.com', 'fb.com', 'www.fb.com', 'm.me'];

  if (goodHosts.indexOf(host) === -1) return '';

  // Cut the part after "?" or "#" but remember the query for profile.php?id=123
  let query = '';
  const questionAt = rest.indexOf('?');

  if (questionAt !== -1) {
    query = rest.slice(questionAt + 1);
    rest = rest.slice(0, questionAt);
  }

  const hashAt = rest.indexOf('#');
  if (hashAt !== -1) rest = rest.slice(0, hashAt);

  // Take the first part of the path
  let name = rest;
  const nextSlash = name.indexOf('/');
  if (nextSlash !== -1) name = name.slice(0, nextSlash);

  // Link like facebook.com/profile.php?id=1234567890
  if (name === 'profile.php') {
    const parts = query.split('&');

    for (let i = 0; i < parts.length; i++) {
      if (parts[i].indexOf('id=') === 0) return parts[i].slice(3);
    }

    return '';
  }

  return name;
}



// Returns the chat link, or '' when the page name is empty or not valid
export function messengerLink(pageName) {
  const name = getPageName(pageName);

  if (!pageNameIsOk(name)) return '';

  // The link is always built by us, on m.me, from the checked name
  return 'https://m.me/' + name;
}



// Cut a long text so the message stays short
function shorten(value, max) {
  const text = String(value || '').trim();

  if (text.length <= max) return text;

  return text.slice(0, max) + '...';
}



// Message for an inquiry follow-up. It has no phone number and no private details.
export function buildInquiryMessage(customerName, subject) {
  const name = shorten(customerName, 60) || 'there';
  const topic = shorten(subject, 100);

  let text = 'Hello ' + name + ', this is SkySurfers Travel and Tours.';

  if (topic) {
    text = text + ' We are following up on your inquiry: "' + topic + '".';
  } else {
    text = text + ' We are following up on your inquiry.';
  }

  return text + ' Please reply here if you have any questions. Thank you!';
}



// Message for a payment reminder. amountText and dueText are already formatted by the page.
export function buildPaymentMessage(customerName, packageTitle, amountText, dueText) {
  const name = shorten(customerName, 60) || 'there';
  const trip = shorten(packageTitle, 100);

  let text = 'Hello ' + name + ', this is SkySurfers Travel and Tours.';

  if (trip) {
    text = text + ' This is a friendly reminder about your payment for ' + trip + '.';
  } else {
    text = text + ' This is a friendly reminder about your payment.';
  }

  text = text + ' Amount not yet paid: ' + amountText + '.';

  if (dueText) {
    text = text + ' Oldest due date: ' + dueText + '.';
  }

  return text + ' Please reply here if you need help. Thank you!';
}



