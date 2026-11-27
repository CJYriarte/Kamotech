// travelerDocs.js
//
// Ang patakaran sa ID ng bawat biyahero (kinumpirma ng client):
//
//   INTERNATIONAL na trip : PASSPORT ang kailangan (lahat ng biyahero).
//   LOCAL na trip         : 18 taong gulang pataas -> valid GOVERNMENT ID
//                           wala pang 18          -> PSA Birth Certificate
//                                                    o School ID
//
// Kailangan ang petsa ng kapanganakan ng bawat biyahero para malaman kung
// bata o matanda, kaya required na rin ito.
//
// PAALALA: Ang listahan ng mga ID sa ibaba ay kailangang TUGMA sa listahan
// na sinusuri ng database (create_booking). Kapag may binago dito, sabihan
// ako para mabago rin doon.

// Mga tinatanggap na valid goverment ID for 18 years old above (Local Trip)

export const GOV_ID_TYPES = [
  { value: 'philsys', label: 'PhilSys National ID' },
  { value: 'drivers_license', label: "Driver's License" },
  { value: 'passport', label: 'Passport' },
  { value: 'umid', label: 'UMID' },
  { value: 'prc', label: 'PRC ID' },
  { value: 'postal', label: 'Postal ID' },
  { value: 'voters', label: "Voter's ID / Certification" },
  { value: 'senior_citizen', label: 'Senior Citizen ID' },
  { value: 'pwd', label: 'PWD ID' },
];


// Mga tinatanggap para sa wala pang 18 (Local Trip)
export const MINOR_DOC_TYPES = [
    {value: 'psa_birth_certificate', label: 'PSA Birth Certificate' },
    {value: 'school_id', label: 'School ID' },
];



// Ilang taon na ang tao sa isang petsa.
// birthDate at onDate ay nasa anyong "YYYY-MM-DD".
// Kung walang birthDate o mali ito, ang sagot ay null.
export function ageOn(birthDate, onDate) {
  if (!birthDate || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return null;

  const day = onDate && /^\d{4}-\d{2}-\d{2}/.test(onDate) ? onDate.slice(0, 10) : localToday();

  const birthYear = Number(birthDate.slice(0, 4));
  const birthMonth = Number(birthDate.slice(5, 7));
  const birthDay = Number(birthDate.slice(8, 10));

  const year = Number(day.slice(0, 4));
  const month = Number(day.slice(5, 7));
  const dayOfMonth = Number(day.slice(8, 10));

  let age = year - birthYear;

  // Hindi pa dumarating ang kaarawan ngayong taon
  if (month < birthMonth || (month === birthMonth && dayOfMonth < birthDay)) {
    age = age - 1;
  }

  return age;
}



// Lalabas ba ng bansa ang package na ito? (kung oo, passport ang kailangan)
// Ang batayan ay ang "travel_scope" ng package ('international' o 'local'),
// na itinatakda ng admin sa package form. Kung wala pa ang value (lumang data),
// susundan ang category.
export function isInternationalPackage(pkg) {
  if (!pkg) return false;

  if (pkg.travel_scope) return pkg.travel_scope === 'international';

  return pkg.category === 'international';
}



// Ano ang uri ng dokumentong kailangan ng biyaherong ito?
// Isa sa: 'passport', 'gov_id', 'minor_doc', o 'need_birth_date'
export function requiredDocKind(traveler, isInternational, travelDate) {
  if (isInternational) return 'passport';

  const age = ageOn(traveler.birth_date, travelDate);

  if (age === null) return 'need_birth_date';
  if (age < 18) return 'minor_doc';

  return 'gov_id';
}



// Ang listahan ng mapipiling dokumento ayon sa uri
export function docOptionsFor(kind) {
  if (kind === 'gov_id') return GOV_ID_TYPES;
  if (kind === 'minor_doc') return MINOR_DOC_TYPES;
  return [];
}



// Sinusuri ang isang biyahero. Ang sagot ay mensahe ng problema,
// o walang laman na text ('') kung kumpleto na.
export function travelerProblem(traveler, isInternational, travelDate) {
  const name = (traveler.full_name || '').trim();

  if (name.length < 2) return 'enter the full name';

  // Petsa ng kapanganakan: required, at hindi puwedeng nasa hinaharap
  const age = ageOn(traveler.birth_date, travelDate);

  if (age === null) return 'enter the date of birth';
  if ((traveler.birth_date || '') > localToday()) return 'enter a valid date of birth';

  const kind = requiredDocKind(traveler, isInternational, travelDate);

  if (kind === 'passport') {
    if ((traveler.passport_number || '').trim().length < 4) return 'enter the passport number';
    return '';
  }

  const options = docOptionsFor(kind);
  const chosen = options.find((o) => o.value === traveler.id_type);

  if (!chosen) {
    return kind === 'gov_id' ? 'choose a valid government ID' : 'choose PSA Birth Certificate or School ID';
  }

  // Sa matanda, kailangan ang numero ng ID. Sa bata, optional ang numero.
  if (kind === 'gov_id' && (traveler.id_number || '').trim().length < 4) {
    return 'enter the ID number';
  }

  return '';
}



// Sinusuri ang LAHAT ng biyahero. Ang sagot ay unang mensahe ng problema
// (hal. "Traveler 2: enter the date of birth") o '' kung kumpleto na.
export function firstTravelerProblem(travelers, isInternational, travelDate) {
  if (!Array.isArray(travelers) || travelers.length === 0) return 'Please add the travelers.';

  for (let i = 0; i < travelers.length; i++) {
    const problem = travelerProblem(travelers[i], isInternational, travelDate);

    if (problem) {
      return `Traveler ${i + 1}: please ${problem}.`;
    }
  }

  return '';
}
