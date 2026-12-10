import React, { useState } from 'react';
import { CheckCircle, Copy } from 'lucide-react';
import logo from '../../assets/branding/logo.png';
import { DEMO_MODE } from '../../utils/paymentAccounts';



/*
  SkySurfers Demo Wallet (for the presentation only).

  This is NOT a real wallet and it is NOT GCash. It never sends money.
  The customer types the amount to pay, and the page makes a fake reference number that starts with "DEMO-".
  Staff still check the payment, the same as the real flow.
  The page works only while DEMO_MODE is true.
*/

const MAX_DEMO_AMOUNT = 10000000;



/* Read the amount from the link. We do not trust it, so we check it. Gives null if it is not good. */
export function readDemoAmount(text) {
  if (typeof text !== 'string' || !/^\d{1,8}(\.\d{1,2})?$/.test(text)) {
    return null;
  }

  const amount = Number(text);

  if (!(amount > 0) || amount > MAX_DEMO_AMOUNT) {
    return null;
  }

  return amount;
}



/* Make a fake reference number such as DEMO-K3M9QX2A */
export function makeDemoReference() {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const numbers = new Uint8Array(8);
  let code = '';

  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(numbers);
  } else {
    for (let i = 0; i < 8; i++) {
      numbers[i] = Math.floor(Math.random() * 256);
    }
  }

  for (let i = 0; i < 8; i++) {
    code = code + letters.charAt(numbers[i] % letters.length);
  }

  return 'DEMO-' + code;
}



export default function DemoWalletPage() {
  const [amountText, setAmountText] = useState('');
  const [amountError, setAmountError] = useState('');
  const [reference, setReference] = useState('');
  const [copied, setCopied] = useState(false);



  const handlePay = () => {
    if (reference) {
      return;
    }

    /* The amount is typed by the customer, so we check it */
    if (readDemoAmount(amountText.trim()) === null) {
      setAmountError('Please type a valid amount, for example 1500 or 1500.50.');
      return;
    }

    setAmountError('');

    setReference(makeDemoReference());
  };



  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(reference);
      setCopied(true);
    } catch (e) {
      /* Some phones block copy. The customer can still type the reference by hand. */
      setCopied(false);
    }
  };



  if (!DEMO_MODE) {
    return (
      <div className="max-w-sm mx-auto py-20 px-4 text-center text-sm text-ink-secondary">
        The demo wallet is turned off.
      </div>
    );
  }




  return (
    <div className="demo-wallet min-h-screen flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-sm mx-auto">

        <div className="text-sm text-amber-900 bg-amber-100 border border-amber-300 rounded-lg px-4 py-2 mb-4 text-center font-semibold">
          DEMO ONLY - no real money is sent
        </div>

        <div className="bg-white rounded-2xl shadow-softLg overflow-hidden">

          <div className="bg-navy-main text-white px-5 py-4 flex items-center gap-2">
            <img src={logo} alt="SkySurfers Travel and Tours" className="h-12 w-12 rounded-full" />
            <span className="font-bold">SkySurfers Demo Wallet</span>
          </div>

          <div className="p-5 space-y-4 text-sm">

            <div>
              <p className="text-xs text-ink-muted">Pay to</p>
              <p className="font-semibold text-ink-primary">SkySurfers Demo</p>
            </div>

            <div>
              <label htmlFor="demo-amount" className="text-xs text-ink-muted block mb-1">Amount to pay (PHP)</label>

              {!reference ? (
                <input
                  id="demo-amount" type="text"
                  inputMode="decimal"
                  maxLength={11}
                  value={amountText}
                  onChange={(e) => { setAmountText(e.target.value); setAmountError(''); }}
                  placeholder="0.00"
                  className="w-full px-3 py-3 rounded-lg border border-cloud-200 text-2xl font-bold text-ink-primary focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              ) : (
                <p className="text-3xl font-black text-ink-primary">PHP {Number(amountText.trim()).toFixed(2)}</p>
              )}

              {amountError && <p className="text-xs text-rose-700 mt-1">{amountError}</p>}
            </div>

            {!reference ? (
              <button
                type="button"
                onClick={handlePay}
                className="w-full bg-sky-primary hover:bg-sky-deep text-white font-semibold rounded-lg py-3"
              >
                Pay (demo)
              </button>
            ) : (
              <div className="text-center space-y-3">
                <CheckCircle className="w-10 h-10 text-emerald-500 mx-auto" />
                <p className="font-semibold text-ink-primary">Demo payment done</p>

                <div>
                  <p className="text-xs text-ink-muted">Demo reference number</p>
                  <p className="font-mono text-lg font-bold text-ink-primary">{reference}</p>
                </div>

                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-2 text-blue-700 border border-blue-300 rounded-lg px-4 py-2"
                >
                  <Copy className="w-4 h-4" />
                  {copied ? 'Copied' : 'Copy reference'}
                </button>

                <p className="text-xs text-ink-muted">
                  Go back to the SkySurfers payment page, type this reference number, upload a screenshot of this page, and submit.
                  Our staff will still check it.
                </p>
              </div>
            )}

          </div>
        </div>

      </div>
    </div>
  );
}
