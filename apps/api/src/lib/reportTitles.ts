import {
  academicYearLabel,
  RENT_BAND_LABELS,
  SCHOOL_LABELS,
  STUDY_YEAR_LABELS,
  type ReportList,
  type SystemReportQuery,
} from '@urcst/shared';

/**
 * The report's title in plain words, built from the administrator's choices, such as
 * "Year 1 students who rent with other students in Nyamirambo, academic year 2026–2027".
 */

const ARRANGEMENT_PHRASES: Record<string, string> = {
  RENTED: 'who rent a room or house',
  RENTED_ALONE: 'who rent a room or house on their own',
  RENTED_SHARED: 'who rent with other students',
  PRIVATE_HOSTEL: 'who live in a private hostel',
  UNIVERSITY_HOSTEL: 'who live in a university hostel',
  FAMILY: 'who live with family or relatives',
  OTHER: 'who live somewhere else',
};

const IDENTITY_PHRASES: Record<string, string> = {
  UNVERIFIED: 'whose identity is not checked yet',
  PENDING: 'waiting for an identity check',
  UNDER_REVIEW: 'whose identity is being checked',
  VERIFIED: 'whose identity is checked',
  REJECTED: 'whose identity check was not approved',
  INFO_REQUIRED: 'asked for more identity information',
};

const ROOM_NOUNS: Record<string, string> = {
  SINGLE: 'single rooms',
  SHARED: 'shared rooms',
  STUDIO: 'studios',
  APARTMENT: 'apartments',
};

const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const words = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ');

export function reportTitles(
  q: SystemReportQuery,
  /** The chosen neighbourhood of the listings, such as "Nyamirambo". */
  sectorName: string | null,
  /** Where the students live, the place's own name, such as "Nyamirambo" or "Biryogo". */
  homeName: string | null,
): Record<ReportList, string> {
  const search = q.q ? `matching “${q.q}”` : null;
  const account = (status: string) =>
    status === 'ACTIVE' ? 'active' : status === 'SUSPENDED' ? 'suspended' : null;

  // "active Year 1 Engineering students"
  const studentNoun = words(
    account(q.studentStatus),
    q.studyYear !== 'all' && STUDY_YEAR_LABELS[q.studyYear],
    q.school !== 'all' && SCHOOL_LABELS[q.school],
    'students',
  );
  // "who rent with other students in Nyamirambo"
  const home =
    q.arrangement !== 'all'
      ? words(ARRANGEMENT_PHRASES[q.arrangement], homeName && `in ${homeName}`)
      : homeName && `living in ${homeName}`;
  const signUp =
    q.signUp === 'GOOGLE'
      ? 'who signed up with Google'
      : q.signUp === 'EMAIL'
        ? 'who signed up with email and password'
        : null;
  const academicYear =
    q.academicYear !== 'all' && `, academic year ${academicYearLabel(q.academicYear)}`;
  const students = `${capitalise(words(studentNoun, home, signUp, search))}${academicYear || ''}`;

  const landlords = capitalise(
    words(
      account(q.landlordStatus),
      'landlords',
      q.verification !== 'all' && IDENTITY_PHRASES[q.verification],
      sectorName && `with listings in ${sectorName}`,
      search,
    ),
  );

  const listingNoun = words(
    q.availability === 'AVAILABLE' ? 'available' : q.availability === 'OCCUPIED' && 'occupied',
    q.furnished === 'YES' ? 'furnished' : q.furnished === 'NO' && 'unfurnished',
    q.roomType !== 'all' ? ROOM_NOUNS[q.roomType] : 'listings',
  );
  const rent = q.rentBand !== 'all' && `, rent ${RENT_BAND_LABELS[q.rentBand].replace(/^U/, 'u')}`;
  const listings = `${capitalise(words(listingNoun, sectorName && `in ${sectorName}`, search))}${rent || ''}`;

  const studentsChosen = studentNoun !== 'students' || home || signUp || search;
  const contacts = `${words(
    'Messages and viewings',
    studentsChosen && `from ${words(studentNoun, home, signUp, search)}`,
    sectorName && `about listings in ${sectorName}`,
  )}${academicYear || ''}`;

  return { students, landlords, listings, contacts };
}
