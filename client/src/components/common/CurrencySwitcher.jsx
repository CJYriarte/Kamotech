import React, { useEffect, useRef, useState } from 'react';
import { Globe, Check } from 'lucide-react';
import { CURRENCIES, useCurrency } from '../../context/CurrencyContext';



// Klook-style language/currency picker: a globe + the code, opens a small list.
export default function CurrencySwitcher() {
  const { currency, setCurrency, live } = useCurrency();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);



  useEffect(() => {
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);



  return (
    <div className="relative" ref={ref}>

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 px-2 py-1.5 rounded-full text-xs font-semibold text-ink-primary hover:bg-cloud-100 transition-colors"
        aria-expanded={open} aria-label="Change currency"
      >
        <Globe className="w-4 h-4 text-ink-muted" />
        {currency}
      </button>

      {open && (
        <div className="header-popover absolute right-0 mt-2 w-60 bg-white border border-cloud-200 rounded-xl shadow-softLg p-2 z-50">

          <p className="px-2 pt-1 pb-2 text-[11px] uppercase tracking-wider text-ink-muted font-semibold">Currency</p>

          {CURRENCIES.map((c) => (
            <button
              key={c.code}
              type="button"
              onClick={() => { setCurrency(c.code); setOpen(false); }}
              className={`w-full flex items-center justify-between gap-2 px-2 py-2 rounded-lg text-sm text-left hover:bg-cloud-100 ${
                c.code === currency ? 'text-sky-primary font-semibold' : 'text-ink-primary'
              }`}
            >
              <span>{c.name} <span className="text-ink-muted">({c.code})</span></span>
              {c.code === currency && <Check className="w-4 h-4" />}
            </button>
          ))}

          <p className="px-2 pt-2 mt-1 border-t border-cloud-200 text-[11px] text-ink-muted leading-snug">
            Prices are converted for your reference{live ? '' : ' (approximate rates)'}. Payments are always in Philippine pesos (PHP).
          </p>

        </div>
      )}

    </div>
  );
}