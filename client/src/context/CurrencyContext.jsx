import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';



// Prices in the database are always Philippine pesos (PHP).
// This only changes how prices are SHOWN. Payments are always charged in PHP.

export const CURRENCIES = [
  { code: 'PHP', name: 'Philippine peso', symbol: '₱' },
  { code: 'USD', name: 'US dollar', symbol: '$' },
  { code: 'EUR', name: 'Euro', symbol: '€' },
  { code: 'JPY', name: 'Japanese yen', symbol: '¥' },
  { code: 'KRW', name: 'South Korean won', symbol: '₩' },
  { code: 'SGD', name: 'Singapore dollar', symbol: 'S$' },
  { code: 'AUD', name: 'Australian dollar', symbol: 'A$' },
  { code: 'GBP', name: 'British pound', symbol: '£' },
];

// Used when live rates cannot be loaded. Approximate: how much 1 PHP is worth.
const FALLBACK_RATES = {
  PHP: 1, USD: 0.0172, EUR: 0.0148, JPY: 2.6, KRW: 24.5, SGD: 0.0225, AUD: 0.0265, GBP: 0.0129,
};

const CHOICE_KEY = 'skysurfers_currency';
const RATES_KEY = 'skysurfers_rates';
const RATES_MAX_AGE_MS = 12 * 60 * 60 * 1000;



const readStorage = (key) => {
  try { return localStorage.getItem(key); } catch { return null; }
};

const writeStorage = (key, value) => {
  try { localStorage.setItem(key, value); } catch { /* storage can be blocked, that is fine */ }
};



const CurrencyContext = createContext(null);



export function CurrencyProvider({ children }) {
  const { profile } = useAuth();

  const [currency, setCurrencyState] = useState(() => {
    const saved = readStorage(CHOICE_KEY);
    return CURRENCIES.some((c) => c.code === saved) ? saved : 'PHP';
  });

  const [rates, setRates] = useState(FALLBACK_RATES);
  const [live, setLive] = useState(false);



  // International customers start in USD, unless they already picked something.
  useEffect(() => {
    if (readStorage(CHOICE_KEY)) return;
    if (profile?.customer_type === 'international') setCurrencyState('USD');
  }, [profile?.customer_type]);



  // Live rates, cached for 12 hours. On any problem we keep the fallback.
  useEffect(() => {
    let cancelled = false;

    const apply = (table) => {
      const next = { PHP: 1 };
      CURRENCIES.forEach((c) => { if (table[c.code]) next[c.code] = table[c.code]; });
      if (!cancelled) { setRates({ ...FALLBACK_RATES, ...next }); setLive(true); }
    };

    try {
      const cached = JSON.parse(readStorage(RATES_KEY) || 'null');
      if (cached && Date.now() - cached.at < RATES_MAX_AGE_MS) { apply(cached.table); return undefined; }
    } catch { /* ignore a broken cache */ }

    fetch('https://open.er-api.com/v6/latest/PHP')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('rates unavailable'))))
      .then((json) => {
        if (json?.result !== 'success' || !json.rates) throw new Error('bad rates');
        writeStorage(RATES_KEY, JSON.stringify({ at: Date.now(), table: json.rates }));
        apply(json.rates);
      })
      .catch(() => { /* keep fallback rates */ });

    return () => { cancelled = true; };
  }, []);



  const setCurrency = useCallback((code) => {
    setCurrencyState(code);
    writeStorage(CHOICE_KEY, code);
  }, []);



  // money(1500) -> "₱1,500" or "$26" depending on the chosen currency
  const money = useCallback(
    (php) => {
      const value = Number(php || 0);

      if (currency === 'PHP') {
        return `₱${value.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
      }

      const converted = value * (rates[currency] || FALLBACK_RATES[currency]);
      const whole = ['JPY', 'KRW'].includes(currency) || converted >= 100;

      try {
        return new Intl.NumberFormat(undefined, {
          style: 'currency',
          currency,
          maximumFractionDigits: whole ? 0 : 2,
          minimumFractionDigits: whole ? 0 : 2,
        }).format(converted);
      } catch {
        return `${currency} ${converted.toFixed(2)}`;
      }
    },
    [currency, rates]
  );



  const value = useMemo(
    () => ({ currency, setCurrency, money, live, isConverted: currency !== 'PHP' }),
    [currency, setCurrency, money, live]
  );

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}



export function useCurrency() {
  const ctx = useContext(CurrencyContext);

  // Safe fallback so a page never crashes if the provider is missing
  if (!ctx) {
    return {
      currency: 'PHP',
      setCurrency: () => {},
      money: (v) => `₱${Number(v || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`,
      live: false,
      isConverted: false,
    };
  }

  return ctx;
}