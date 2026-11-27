// Where customers send their payment.
// FILL THESE IN with SkySurfers' real accounts. Accounts left empty are not shown.
// (I did not invent any account numbers on purpose.)

export const PAYMENT_ACCOUNTS = [
  {
    method: 'e_wallet',
    label: 'GCash',
    accountName: '',
    accountNumber: '',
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