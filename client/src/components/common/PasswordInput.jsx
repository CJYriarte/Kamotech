import React, { useState } from 'react';
import { Lock, Eye, EyeOff } from 'lucide-react';



// Password field with a lock icon and a show/hide eye button.
// `tone="dark"` is for the dark Staff Portal card.
export default function PasswordInput({ tone = 'light', className = '', ...props }) {
  const [visible, setVisible] = useState(false);

  const dark = tone === 'dark';

  return (
    <div className="relative">
      <Lock className={`absolute left-3 top-3.5 w-4 h-4 ${dark ? 'text-cyan-light' : 'text-ink-muted'}`} />

      <input
        {...props}
        type={visible ? 'text' : 'password'}
        className={`w-full pl-10 pr-10 py-3 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-primary ${
          dark
            ? 'bg-navy-deep border border-navy-deep text-white placeholder-cyan-light/60'
            : 'border border-cyan-pale text-ink-primary placeholder-ink-muted'
        } ${className}`}
      />

      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className={`absolute right-3 top-3 p-0.5 ${dark ? 'text-cyan-light hover:text-white' : 'text-ink-muted hover:text-sky-primary'}`}
        aria-label={visible ? 'Hide password' : 'Show password'}
      >
        {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  );
}