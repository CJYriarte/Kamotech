import React from 'react';



// One rule for every button in the system:
//   primary / secondary  = POSITIVE actions (book, pay, save, approve, submit)  -> blue
//   danger / dangerOutline = NEGATIVE actions (cancel, delete, reject, remove)  -> red
const VARIANTS = {
  primary: 'bg-sky-primary hover:bg-sky-deep text-white',
  secondary: 'bg-white border border-sky-primary text-sky-primary hover:bg-cloud-100',
  danger: 'bg-brand-red hover:bg-brand-redDeep text-white',
  dangerOutline: 'bg-white border border-rose-300 text-rose-600 hover:bg-rose-50',
  neutral: 'bg-white border border-cloud-200 text-ink-secondary hover:border-sky-primary',
};



const SIZES = {
  sm: 'px-3 py-1.5 text-xs',
  md: 'px-5 py-2.5 text-sm',
  lg: 'px-8 py-3 text-sm',
};



export default function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  className = '',
  children,
  ...props
}) {
  return (
    <button
      {...props}
      disabled={props.disabled || loading}
      className={`action-button inline-flex items-center justify-center gap-2 rounded-lg font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
    >
      {loading ? 'Please wait…' : children}
    </button>
  );
}