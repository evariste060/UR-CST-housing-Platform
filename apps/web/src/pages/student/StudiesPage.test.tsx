import { currentAcademicYear, type AuthUser, type MyStudies } from '@urcst/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { json, renderRoute, stubApi } from '../../test/render';

/** The body of the last PUT to `path`. */
function putBody(fetchMock: ReturnType<typeof stubApi>, path: string): unknown {
  const call = fetchMock.mock.calls
    .filter(([input, init]) => String(input) === `/api${path}` && init?.method === 'PUT')
    .at(-1);
  return JSON.parse(call?.[1]?.body as string);
}

const student: AuthUser = {
  id: 's1',
  email: 'student@example.test',
  fullName: 'Test Student',
  phone: null,
  role: 'STUDENT',
};

const YEAR = currentAcademicYear();

/** The places of Biryogo, one level at a time. */
const PLACES: Record<string, { code: string; name: string }[]> = {
  top: [{ code: '1', name: 'City of Kigali' }],
  '1': [{ code: '11', name: 'Nyarugenge' }],
  '11': [{ code: '1109', name: 'Nyarugenge' }],
  '1109': [{ code: '110902', name: 'Biryogo' }],
  '110902': [{ code: '11090201', name: 'Biryogo village' }],
};

function stub(studies: MyStudies) {
  return stubApi((path, init) => {
    if (path.startsWith('/areas')) {
      const parent = new URLSearchParams(path.split('?')[1]).get('parent') ?? 'top';
      const items = PLACES[parent] ?? [];
      return json({ items, total: items.length, page: 1, pageSize: 50 });
    }
    if (path.startsWith('/me/studies/homes/') && init?.method === 'PUT') {
      return json({
        ...studies,
        homes: [
          {
            academicYear: YEAR,
            studyYear: 'YEAR_1',
            areaCode: '110902',
            place: 'Biryogo, Nyarugenge, Nyarugenge',
            arrangement: 'RENTED_ALONE',
            rentRwf: 45000,
            foundOnPlatform: false,
            updatedAt: '2026-12-15T08:00:00.000Z',
          },
        ],
      });
    }
    if (path === '/me/studies' && init?.method === 'PUT') {
      return json({ ...studies, school: 'ICT', programme: 'BSc Software Engineering' });
    }
    if (path === '/me/studies') return json(studies);
    return json({ items: [], total: 0, page: 1, pageSize: 20 });
  }, student);
}

describe('Studies and home', () => {
  beforeEach(() => localStorage.clear());

  it('saves the school and programme', async () => {
    const fetchMock = stub({ school: null, programme: null, homes: [] });
    renderRoute('/student/studies');

    await userEvent.click(await screen.findByRole('button', { name: 'Save my studies' }));
    expect(await screen.findByText('Choose your school.')).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole('radio', { name: 'Information and Communication Technology' }),
    );
    await userEvent.type(screen.getByLabelText('Programme (optional)'), 'BSc Software Engineering');
    await userEvent.click(screen.getByRole('button', { name: 'Save my studies' }));

    expect(await screen.findByText('Your studies are saved.')).toBeInTheDocument();
    expect(putBody(fetchMock, '/me/studies')).toEqual({
      school: 'ICT',
      programme: 'BSc Software Engineering',
    });
  });

  it('records where the student lived this academic year', { timeout: 20000 }, async () => {
    const fetchMock = stub({ school: 'ICT', programme: null, homes: [] });
    renderRoute('/student/studies');

    await userEvent.click(
      await screen.findByRole('button', {
        name: `Add where you lived in ${YEAR.replace('-', '–')}`,
      }),
    );
    const card = screen.getByRole('button', { name: 'Save' }).closest('li')!;
    await userEvent.click(within(card).getByRole('button', { name: 'Save' }));
    expect(within(card).getByText('Choose your year of study.')).toBeInTheDocument();

    await userEvent.click(within(card).getByRole('radio', { name: 'Year 1' }));
    const pick = async (group: string, name: string) =>
      userEvent.click(
        within(await within(card).findByRole('radiogroup', { name: group })).getByRole('radio', {
          name,
        }),
      );
    await pick('District', 'Nyarugenge');
    await pick('Sector', 'Nyarugenge');
    await pick('Cell', 'Biryogo');
    await userEvent.click(
      within(card).getByRole('radio', { name: 'Rented a room or house on my own' }),
    );
    await userEvent.type(
      within(card).getByLabelText('Your monthly rent in RWF (optional)'),
      '45,000',
    );
    await userEvent.click(within(card).getByRole('button', { name: 'Save' }));

    expect(await screen.findByText(/Biryogo, Nyarugenge, Nyarugenge/)).toBeInTheDocument();
    expect(putBody(fetchMock, `/me/studies/homes/${YEAR}`)).toEqual({
      studyYear: 'YEAR_1',
      areaCode: '110902',
      arrangement: 'RENTED_ALONE',
      rentRwf: 45000,
      foundOnPlatform: false,
    });
  });
});
