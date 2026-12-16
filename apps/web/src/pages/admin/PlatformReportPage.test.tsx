import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { REPORT_SECTIONS, type AuthUser, type SystemReport } from '@urcst/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { json, renderRoute, stubApi } from '../../test/render';

const admin: AuthUser = {
  id: 'a1',
  email: 'admin@example.test',
  fullName: 'Test Admin',
  phone: null,
  role: 'ADMIN',
};

const accounts = {
  registeredInPeriod: 3,
  totalAtEnd: 12,
  activeAtEnd: 11,
  suspendedAtEnd: 1,
  activeNow: 12,
  suspendedNow: 0,
};

const report: SystemReport = {
  from: '2026-01-01',
  to: '2026-12-15',
  sector: null,
  generatedAt: '2026-12-15T08:00:00.000Z',
  sections: [...REPORT_SECTIONS],
  choices: [],
  titles: {
    students: 'Year 1 students who rent with other students in Biryogo',
    landlords: 'Landlords',
    listings: 'Listings',
    contacts: 'Messages and viewings',
  },
  records: {
    students: [
      {
        id: 'u1',
        name: 'Aline Uwase',
        email: 'aline@example.test',
        status: 'ACTIVE',
        registeredAt: '2026-10-02T08:00:00.000Z',
        school: 'Information and Communication Technology',
        programme: 'BSc in Software Engineering',
        studyYear: 'Year 1',
        academicYear: '2026–2027',
        place: 'Biryogo, Biryogo, Nyarugenge, Nyarugenge',
        arrangement: 'Rented a room or house on my own',
        rentRwf: 45000,
        inquiries: 2,
        viewings: 1,
      },
    ],
    studentTotal: 1,
    listings: [
      {
        id: 'p1',
        title: 'Quiet room near campus',
        landlord: 'Jean Landlord',
        place: 'Isoko, Kiyovu, Nyarugenge, Nyarugenge',
        roomType: 'Single room',
        rentRwf: 60000,
        availability: 'Available',
        reviewStatus: 'Approved',
        inquiries: 3,
        viewings: 1,
      },
    ],
    listingTotal: 1,
    contacts: [],
    contactTotal: 0,
  },
  homes: {
    records: 2,
    students: 2,
    byStudyYear: [{ key: 'YEAR_1', label: 'Year 1', count: 2 }],
    bySchool: [],
    byArrangement: [],
    bySector: [],
    byCell: [{ key: '110902', label: 'Biryogo (Nyarugenge)', count: 2 }],
    cellByYear: [],
    foundOnPlatform: 1,
    rent: { average: 45000, median: 45000, given: 2 },
    withStudies: 2,
    list: [
      {
        name: 'Aline Uwase',
        school: 'Information and Communication Technology',
        programme: null,
        academicYear: '2026–2027',
        studyYear: 'Year 1',
        place: 'Biryogo, Biryogo, Nyarugenge, Nyarugenge',
        arrangement: 'Rented a room or house on my own',
        rentRwf: 45000,
        foundOnPlatform: true,
      },
    ],
  },
  students: {
    accounts,
    signUpMethod: [{ key: 'google', label: 'Signed up with Google', count: 4 }],
    profile: [],
    activity: [],
    preferredAreas: [],
    monthly: [{ month: '2026-12', count: 3 }],
  },
  landlords: {
    accounts: { ...accounts, totalAtEnd: 2 },
    verificationNow: [],
    verificationAtEnd: [],
    withListings: 1,
    landlords: [],
    monthly: [],
  },
  properties: {
    submittedInPeriod: 5,
    approvedInPeriod: 4,
    totalAtEnd: 5,
    byStatus: [],
    published: 4,
    available: 3,
    occupied: 1,
    hidden: 0,
    byType: [],
    furnished: [],
    rent: { minimum: 40_000, average: 70_000, median: 60_000, maximum: 120_000 },
    rentBands: [],
    bySector: [],
  },
  activity: {
    inquiries: 9,
    inquiriesAnswered: 7,
    studentsWhoContacted: 5,
    viewings: 4,
    viewingsByStatus: [],
    completionRate: 50,
    acceptanceRate: 75,
    saves: 6,
    searches: 2,
  },
  findings: ['Students sent 9 messages to landlords; 7 (78%) were answered.'],
  recommendations: ['Remind landlords to answer the 2 messages still waiting for a reply.'],
  sectors: [{ code: 's1', name: 'Kimisagara' }],
};

/** What the admin menu and the rest of the page ask for, besides the report itself. */
function other(path: string) {
  if (path.startsWith('/admin/summary')) {
    return json({ counts: { pending: 0, openReports: 0, newInquiries: 0 } });
  }
  return json({ items: [], total: 0, page: 1, pageSize: 20 });
}

function stubReport() {
  return stubApi((path) => {
    if (path.startsWith('/admin/system-report?')) return json(report);
    return other(path);
  }, admin);
}

/** The query sent with the last report request. */
function lastReport(fetchMock: ReturnType<typeof stubReport>) {
  const call = fetchMock.mock.calls
    .map(([input]) => String(input))
    .filter((url) => url.includes('/admin/system-report?'))
    .at(-1);
  return new URL(call ?? '', 'http://x').searchParams;
}

describe('Platform report', () => {
  beforeEach(() => localStorage.clear());

  it('opens on the students and lists them straight away in a table', async () => {
    const fetchMock = stubReport();
    renderRoute('/admin/platform-report');

    const table = await screen.findByRole('table', { name: 'Students found' });
    expect(within(table).getByText('Aline Uwase')).toBeInTheDocument();
    expect(screen.queryByText('Student accounts and activity')).not.toBeInTheDocument();
    // The title states every choice, as the downloads do.
    expect(
      screen.getByRole('heading', {
        name: 'Year 1 students who rent with other students in Biryogo',
      }),
    ).toBeInTheDocument();
    expect(within(table).getByText('Biryogo, Biryogo, Nyarugenge, Nyarugenge')).toBeInTheDocument();
    expect(screen.getByText(/1 student found\./)).toBeInTheDocument();
    expect(lastReport(fetchMock).get('sections')).toBe('students,homes');

    const pdf = screen.getByRole('link', { name: 'Download PDF' });
    expect(pdf.getAttribute('href')).toMatch(
      /^\/api\/admin\/system-report\/export\.pdf\?from=\d{4}-01-01&to=/,
    );
    // PDF only: there is no Excel download.
    expect(screen.queryByRole('link', { name: 'Download Excel' })).not.toBeInTheDocument();
    // The download is the list itself, not the full platform report.
    expect(pdf.getAttribute('href')).toContain('list=students');
  });

  it('searches by typing, and the downloads hold only what was found', async () => {
    const fetchMock = stubReport();
    renderRoute('/admin/platform-report');
    const pdf = await screen.findByRole('link', { name: 'Download PDF' });

    await userEvent.type(
      screen.getByLabelText('Search by name, email, programme or place'),
      'biryogo',
    );
    await waitFor(() => expect(lastReport(fetchMock).get('q')).toBe('biryogo'));
    expect(pdf.getAttribute('href')).toContain('q=biryogo');
    expect(screen.getByRole('button', { name: /“biryogo”/ })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(pdf.getAttribute('href')).not.toContain('q=');
  });

  it('sets several filters in the pop-up and only applies them on Generate report', async () => {
    const fetchMock = stubReport();
    renderRoute('/admin/platform-report');
    const pdf = await screen.findByRole('link', { name: 'Download PDF' });
    expect(screen.getByText('everyone, with no filters.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Filters' }));
    const dialog = screen.getByRole('dialog', {
      name: /Choose the details of the students report/,
    });
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Year 1' }));
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Engineering' }));
    await userEvent.click(within(dialog).getByRole('radio', { name: 'All time' }));
    // Nothing is asked for until the admin generates the report.
    expect(lastReport(fetchMock).get('studyYear')).toBeNull();

    await userEvent.click(within(dialog).getByRole('button', { name: 'Generate report' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(lastReport(fetchMock).get('studyYear')).toBe('YEAR_1'));
    const sent = lastReport(fetchMock);
    expect(sent.get('school')).toBe('ENGINEERING');
    expect(sent.get('from')).toBe('2025-01-01');
    expect(pdf.getAttribute('href')).toContain('studyYear=YEAR_1');
    expect(pdf.getAttribute('href')).toContain('school=ENGINEERING');
    expect(await screen.findByText('Report generated with your choices.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filters (2)' })).toBeInTheDocument();
    await waitFor(() => expect(document.getElementById('report-results')).toHaveFocus());

    // Each choice shows as a tag that removes it.
    await userEvent.click(
      screen.getByRole('button', { name: /^Year of study: Year 1 \(remove\)/ }),
    );
    expect(pdf.getAttribute('href')).not.toContain('studyYear');
    expect(pdf.getAttribute('href')).toContain('school=ENGINEERING');
  });

  it('makes "students who rent in a neighbourhood this month" in one pop-up', async () => {
    const fetchMock = stubReport();
    renderRoute('/admin/platform-report');
    const pdf = await screen.findByRole('link', { name: 'Download PDF' });

    await userEvent.click(screen.getByRole('button', { name: 'Filters' }));
    const dialog = screen.getByRole('dialog');
    const where = within(dialog).getByRole('radiogroup', { name: /Where they live/ });
    await userEvent.click(within(where).getByRole('radio', { name: 'Kimisagara' }));
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Rented (alone or shared)' }));
    await userEvent.click(within(dialog).getByRole('radio', { name: 'This month' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Generate report' }));

    await waitFor(() => expect(lastReport(fetchMock).get('home')).toBe('s1'));
    const sent = lastReport(fetchMock);
    expect(sent.get('arrangement')).toBe('RENTED');
    expect(sent.get('from')).toMatch(/-01$/);
    expect(pdf.getAttribute('href')).toContain('home=s1');
    expect(pdf.getAttribute('href')).toContain('arrangement=RENTED');
    expect(
      screen.getByRole('button', { name: /^Where they live: Kimisagara \(remove\)/ }),
    ).toBeInTheDocument();
  });

  it('keeps the old report when the pop-up is cancelled', async () => {
    const fetchMock = stubReport();
    renderRoute('/admin/platform-report');
    await screen.findByRole('table', { name: 'Students found' });
    await userEvent.click(screen.getByRole('button', { name: 'Filters' }));
    await userEvent.click(screen.getByRole('radio', { name: 'Year 2' }));
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(lastReport(fetchMock).get('studyYear')).toBeNull();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Filters' })).toHaveFocus());
  });

  it('explains a start date after the end date and keeps the pop-up open', async () => {
    stubReport();
    renderRoute('/admin/platform-report');
    await screen.findByRole('link', { name: 'Download PDF' });

    await userEvent.click(screen.getByRole('button', { name: 'Filters' }));
    await userEvent.click(screen.getByRole('radio', { name: 'Choose dates' }));
    const start = screen.getByLabelText('Start date');
    await userEvent.clear(start);
    await userEvent.type(start, '2027-01-01');
    await userEvent.click(screen.getByRole('button', { name: 'Generate report' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The start date must be on or before the end date.',
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('says when nothing is found and offers to clear the search', async () => {
    stubApi((path) => {
      if (path.startsWith('/admin/system-report?')) {
        return json({ ...report, records: { ...report.records, students: [], studentTotal: 0 } });
      }
      return other(path);
    }, admin);
    renderRoute('/admin/platform-report');
    await userEvent.type(
      await screen.findByLabelText('Search by name, email, programme or place'),
      'zzz',
    );
    expect(await screen.findByText('Nothing found')).toBeInTheDocument();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Clear the search and filters' }),
    );
    expect(screen.getByLabelText('Search by name, email, programme or place')).toHaveValue('');
  });

  it('tells the admin the download is being prepared', async () => {
    stubReport();
    renderRoute('/admin/platform-report');
    const pdf = await screen.findByRole('link', { name: 'Download PDF' });
    pdf.addEventListener('click', (event) => event.preventDefault());
    await userEvent.click(pdf);
    expect(
      await screen.findByText('Preparing your PDF. It downloads in a few seconds.'),
    ).toBeInTheDocument();
  });
});

describe('Platform report types', () => {
  beforeEach(() => localStorage.clear());

  it('switches to listings, with their own filters and table', async () => {
    const fetchMock = stubReport();
    renderRoute('/admin/platform-report');
    await screen.findByRole('table', { name: 'Students found' });

    await userEvent.click(screen.getByRole('radio', { name: 'Listings' }));
    const table = await screen.findByRole('table', { name: 'Listings found' });
    expect(within(table).getByText('Quiet room near campus')).toBeInTheDocument();
    await waitFor(() => expect(lastReport(fetchMock).get('sections')).toBe('properties,areas'));

    // The pop-up offers the listing filters, not the student ones.
    await userEvent.click(screen.getByRole('button', { name: 'Filters' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('radiogroup', { name: /Room type/ })).toBeInTheDocument();
    expect(
      within(dialog).queryByRole('radiogroup', { name: /Year of study/ }),
    ).not.toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Kimisagara' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Generate report' }));
    await waitFor(() => expect(lastReport(fetchMock).get('sector')).toBe('s1'));
  });

  it('shows the findings for the whole platform, with the figures folded below', async () => {
    stubReport();
    renderRoute('/admin/platform-report?type=full');
    expect(
      await screen.findByText('Students sent 9 messages to landlords; 7 (78%) were answered.'),
    ).toBeInTheDocument();
    const figures = screen.getByRole('table', { name: 'Key figures' });
    expect(
      within(figures).getByRole('rowheader', { name: 'Messages to landlords' }).parentElement,
    ).toHaveTextContent('9');
    // Only the report itself: no folded figure sections below it.
    expect(screen.queryByText('Where students live')).not.toBeInTheDocument();
  });
});
