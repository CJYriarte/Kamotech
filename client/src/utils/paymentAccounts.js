/*
  Where customers send their payment.

  DEMO_MODE:
  - true  = the page shows the DEMO account and the DEMO QR (for the presentation only).
  - false = the page shows the real accounts in PAYMENT_ACCOUNTS below.
  Set it to false before the real use. Accounts left empty are not shown.
*/

/* CHANGED (stepS): demo switch */
export const DEMO_MODE = true;



/*
  CHANGED (stepV): the address the demo QR code opens.
  Leave it empty to use the address of the website you are on now.
  A phone cannot open "localhost". For a phone demo on the same WiFi, write the address
  of the laptop, for example 'http://192.168.1.20:5173' (no slash at the end).
  Or write the address of the deployed website.
*/
export const DEMO_WALLET_BASE_URL = '';



/* CHANGED (stepS): demo account. The number and the QR are not real. */
export const DEMO_ACCOUNTS = [
  {
    method: 'e_wallet',
    label: 'GCash (DEMO)',
    accountName: 'SkySurfers Demo',
    accountNumber: '0917 000 0000',
    qrImage: '/demo/demo-gcash-qr.png',
  },

  /* CHANGED (stepS3): demo bank account. Not a real bank and not a real number. */
  {
    method: 'bank_transfer',
    label: 'Bank transfer (DEMO)',
    bankName: 'Demo Bank (not a real bank)',
    accountName: 'SkySurfers Demo',
    accountNumber: '0000 0000 0000',
  },
];



/* The real accounts. FILL THESE IN with the real SkySurfers accounts. */
export const PAYMENT_ACCOUNTS = [
  {
    method: 'e_wallet',
    label: 'GCash',
    accountName: '',
    accountNumber: '',
    qrImage: '',
  },
  {
    method: 'bank_transfer',
    label: 'Bank transfer',
    bankName: '',
    accountName: '',
    accountNumber: '',
  },
];



export const METHOD_LABELS = {
  bank_transfer: 'Bank transfer',
  e_wallet: 'E-wallet',
  cash: 'Cash',
  card: 'Card',
};
