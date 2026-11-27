// =====================================================================
// passwords.js
// Gumagawa ng TEMPORARY password para sa bagong staff.
// Ang server ang gumagawa (hindi ang admin) para hindi mahina o pare-pareho.
// Gumagamit ng "crypto" ng Node na ligtas sa pag-random.
// =====================================================================

import { randomInt } from 'node:crypto';
import { checkPasswordStrength } from './validators.js';

// Inalis ang mga magkakamukhang letra (O at 0, l at 1, I) para madaling basahin
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWER = 'abcdefghijkmnopqrstuvwxyz';
const DIGITS = '23456789';
const ALL = UPPER + LOWER + DIGITS;


// Kumuha ng isang random na letra mula sa isang listahan ng letra
function pickOne(characters) {
  const position = randomInt(0, characters.length);
  return characters[position];
}


// Gumawa ng 12-character na temporary password
export function generateTempPassword() {
  // Siguradong may malaking letra, maliit na letra at number
  const letters = [pickOne(UPPER), pickOne(LOWER), pickOne(DIGITS)];

  // Dagdagan hanggang 12
  while (letters.length < 12) {
    letters.push(pickOne(ALL));
  }

  // Halu-haluin ang pagkakasunod-sunod (Fisher-Yates shuffle)
  for (let i = letters.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1);
    const temp = letters[i];
    letters[i] = letters[j];
    letters[j] = temp;
  }

  const password = letters.join('');

  // Dobleng sigurado: dapat pumasa sa sarili nating password rule
  if (checkPasswordStrength(password) !== '') {
    return generateTempPassword();
  }

  return password;
}
