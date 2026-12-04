/*
  nameRules.js
  Rules for the name fields of the sign up form.

    First name   required
    Middle name  optional (leave it empty when the person has none)
    Last name    required

  The database checks the same rules (SQL file 24), so a name cannot
  skip the check by calling Supabase directly.
*/

export const NAME_MIN_LENGTH = 2;
export const NAME_MAX_LENGTH = 50;

/*
  A name must start with a letter. After that it can have letters,
  spaces, dots, apostrophes and hyphens. Examples that are allowed:
  "Maria Cristina", "Dela Cruz", "O'Brien", "Jose-Mari", "Ñ", "Peña".

  Note: a character is counted as a letter when it has a small and a
  capital form (a and A, ñ and Ñ). Names written in scripts without
  capital letters (for example Chinese) are not accepted by this form.
*/



/* True when the character is a letter */
function isLetter(character) {
  return character.toLowerCase() !== character.toUpperCase();
}



/* True when the character is one of the extra marks a name may have */
function isAllowedMark(character) {
  return character === ' ' || character === '.' || character === "'" || character === '’' || character === '-';
}



/* True when the whole name follows the rule above */
function nameLooksFine(name) {
  if (!isLetter(name.charAt(0))) {
    return false;
  }

  for (let i = 1; i < name.length; i++) {
    const character = name.charAt(i);

    if (!isLetter(character) && !isAllowedMark(character)) {
      return false;
    }
  }

  return true;
}



/* Remove spaces at the start and end, and make many spaces into one */
export function cleanName(text) {
  if (typeof text !== 'string') {
    return '';
  }

  /* Put letters like ñ in one standard form */
  const trimmed = text.normalize('NFC').trim();
  let result = '';
  let lastWasSpace = false;

  for (let i = 0; i < trimmed.length; i++) {
    const character = trimmed.charAt(i);

    /* A space, a tab or a new line all count as a space */
    if (character.trim() === '') {
      if (!lastWasSpace) {
        result = result + ' ';
      }

      lastWasSpace = true;
    } else {
      result = result + character;
      lastWasSpace = false;
    }
  }

  return result;
}



/*
  Check one name. Returns '' when it is fine, or a message.
  label = "First name", "Middle name" or "Last name"
  isRequired = true for first and last name
*/
export function checkName(label, value, isRequired) {
  const name = cleanName(value);

  if (name === '') {
    if (isRequired) {
      return 'Please enter your ' + label.toLowerCase() + '.';
    }

    return '';
  }

  if (isRequired && name.length < NAME_MIN_LENGTH) {
    return label + ' must have at least ' + NAME_MIN_LENGTH + ' letters.';
  }

  if (name.length > NAME_MAX_LENGTH) {
    return label + ' must have ' + NAME_MAX_LENGTH + ' characters or less.';
  }

  if (!nameLooksFine(name)) {
    return label + ' can only have letters, spaces, dots, apostrophes and hyphens.';
  }

  return '';
}



/* Check the three names. Returns the first problem, or '' when all is fine. */
export function checkNameParts(firstName, middleName, lastName) {
  const firstProblem = checkName('First name', firstName, true);

  if (firstProblem !== '') {
    return firstProblem;
  }

  const middleProblem = checkName('Middle name', middleName, false);

  if (middleProblem !== '') {
    return middleProblem;
  }

  return checkName('Last name', lastName, true);
}



/* Make the full name: "First Middle Last", or "First Last" with no middle name */
export function buildFullName(firstName, middleName, lastName) {
  const first = cleanName(firstName);
  const middle = cleanName(middleName);
  const last = cleanName(lastName);

  if (middle === '') {
    return first + ' ' + last;
  }

  return first + ' ' + middle + ' ' + last;
}
