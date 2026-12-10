import React from 'react';
import { localToday } from '../../utils/packageHelpers';



export const emptyTraveler = () => ({
  full_name: '',
  birth_date: '',
  passport_number: '',
});



// Makes sure there is exactly one row per traveler (keeps what was already typed)
export function normalizeTravelers(list, count, defaultFirstName = '') {
  const rows = Array.isArray(list) ? list.slice(0, count) : [];

  while (rows.length < count) rows.push(emptyTraveler());

  if (defaultFirstName && rows[0] && !rows[0].full_name) {
    rows[0] = { ...rows[0], full_name: defaultFirstName };
  }

  return rows;
}



export function travelersComplete(travelers, options = {}) {
  const { requirePassport = false } = options;

  return (
    Array.isArray(travelers) &&
    travelers.length > 0 &&
    travelers.every(
      (t) =>
        (t.full_name || '').trim().length > 1 &&
        (!requirePassport || (t.passport_number || '').trim().length > 3)
    )
  );
}



const inputClass =
  'w-full px-3 py-2 rounded-lg border border-cyan-pale bg-white text-sm text-navy-main placeholder-ink-muted focus:outline-none focus:ring-2 focus:ring-sky-primary';



export default function TravelerForm({ travelers, onChange, requirePassport = false }) {
  const update = (index, field, value) => {
    onChange(travelers.map((t, i) => (i === index ? { ...t, [field]: value } : t)));
  };

  return (
    <div className="space-y-4">

      {travelers.map((t, index) => (
        <div key={index} className="border border-cyan-pale rounded-xl p-4 bg-cloud-50">

          <p className="text-xs font-bold uppercase tracking-wider text-sky-primary mb-3">
            Traveler {index + 1}
            {index === 0 ? ' (main contact)' : ''}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">

            <div className="sm:col-span-2">
              <label htmlFor={`traveler-${index}-name`} className="text-xs text-ink-muted block mb-1">
                Full name (as on your ID or passport) *
              </label>
              <input
                type="text"
                id={`traveler-${index}-name`} value={t.full_name}
                onChange={(e) => update(index, 'full_name', e.target.value)}
                placeholder="e.g. Juan Dela Cruz"
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor={`traveler-${index}-birth`} className="text-xs text-ink-muted block mb-1">Date of birth</label>
              <input
                type="date"
                max={localToday()}
                id={`traveler-${index}-birth`} value={t.birth_date}
                onChange={(e) => update(index, 'birth_date', e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor={`traveler-${index}-passport`} className="text-xs text-ink-muted block mb-1">
                {requirePassport ? 'Passport number *' : 'Passport number (optional)'}
              </label>
              <input
                type="text"
                id={`traveler-${index}-passport`} value={t.passport_number}
                onChange={(e) => update(index, 'passport_number', e.target.value)}
                placeholder="For international trips"
                className={inputClass}
              />
            </div>

          </div>

        </div>
      ))}

    </div>
  );
}