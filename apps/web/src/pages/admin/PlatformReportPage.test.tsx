import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AuthUser, SystemReport } from '@urcst/shared';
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
  sector: 'all',
  generatedAt: '2026-12-15T08:00:00.000Z',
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

describe('Platform report', () => {
  beforeEach(() => localStorage.clear());

  it('shows the figures, findings and download links for the chosen period', async () => {
    const fetchMock = stubReport();
    renderRoute('/admin/platform-report');

    expect(
      await screen.findByText('Students sent 9 messages to landlords; 7 (78%) were answered.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Messages to landlords').previousSibling).toHaveTextContent('9');

    const pdf = screen.getByRole('link', { name: 'Download PDF' });
    expect(pdf.getAttribute('href')).toMatch(
      /^\/api\/admin\/system-report\/export\.pdf\?from=\d{4}-01-01&to=/,
    );
    expect(screen.getByRole('link', { name: 'Download Excel' }).getAttribute('href')).toContain(
      'export.xlsx',
    );

    // Picking a neighbourhood asks for that neighbourhood's report.
    await userEvent.click(screen.getByRole('radio', { name: 'Kimisagara' }));
    expect(fetchMock.mock.calls.some(([input]) => String(input).includes('sector=s1'))).toBe(true);
    expect(pdf.getAttribute('href')).toContain('sector=s1');
  });

  it('explains a start date after the end date and hides the downloads', async () => {
    stubReport();
    renderRoute('/admin/platform-report');
    await screen.findByRole('link', { name: 'Download PDF' });

    await userEvent.click(screen.getByRole('radio', { name: 'Choose dates' }));
    const start = screen.getByLabelText('Start date');
    await userEvent.clear(start);
    await userEvent.type(start, '2027-01-01');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The start date must be on or before the end date.',
    );
    expect(screen.queryByRole('link', { name: 'Download PDF' })).not.toBeInTheDocument();
  });

  it('lists the student register', async () => {
    stubApi((path) => {
      if (path.startsWith('/admin/system-report/students')) {
        return json({
          items: [
            {
              id: 'u1',
              name: 'Aline Uwase',
              email: 'aline@example.test',
              registeredAt: '2026-10-02T08:00:00.000Z',
              status: 'ACTIVE',
              inquiries: 2,
              viewings: 1,
              saved: 3,
            },
          ],
          total: 1,
          page: 1,
          pageSize: 20,
        });
      }
      if (path.startsWith('/admin/system-report?')) return json(report);
      return other(path);
    }, admin);
    renderRoute('/admin/platform-report');

    await userEvent.click(await screen.findByRole('button', { name: 'Registers' }));
    const table = await screen.findByRole('table', { name: 'Student register' });
    expect(within(table).getByText('Aline Uwase')).toBeInTheDocument();
    expect(
      within(table).getByRole('button', { name: 'Open the record of Aline Uwase' }),
    ).toBeInTheDocument();
  });
});
