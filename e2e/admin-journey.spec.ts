import { expect, test, type Page } from '@playwright/test';
import { logIn } from './helpers';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

async function signIn(page: Page, email: string, home: RegExp) {
  await page.goto('/login');
  await logIn(page, email);
  await expect(page).toHaveURL(home);
}

/** A fresh pending listing from Demo Landlord B, so the journey never runs out of demo data. */
async function submitListing(page: Page, title: string) {
  await signIn(page, 'landlord.b@demo.ur', /\/landlord$/);
  const created = await page.request.post('/api/landlord/properties', {
    data: {
      title,
      type: 'SINGLE',
      rooms: 1,
      description:
        'A bright single room near campus. Water and electricity are included in the rent.',
      landmark: 'Near the market',
      rentRwf: 70000,
      availability: 'AVAILABLE',
    },
  });
  const { id } = (await created.json()) as { id: string };
  // Imena village in Kiyovu cell, with a pin inside it.
  await page.request.patch(`/api/landlord/properties/${id}`, {
    data: { areaCode: '11090304', coords: { lat: -1.95223, lng: 30.06478 } },
  });
  await page.request.post(`/api/landlord/properties/${id}/photos`, {
    multipart: { photos: { name: 'room.png', mimeType: 'image/png', buffer: PNG } },
  });
  const submitted = await page.request.post(`/api/landlord/properties/${id}/submit`);
  expect(submitted.ok()).toBe(true);
  return id;
}

test('Journey C: an administrator approves a listing, students find it, and a report is resolved', async ({
  browser,
}) => {
  const title = `Journey C Room ${Date.now()}`;
  const landlord = await (await browser.newContext()).newPage();
  await submitListing(landlord, title);

  const admin = await (await browser.newContext()).newPage();
  await signIn(admin, 'admin@demo.ur', /\/admin$/);
  await expect(
    admin.getByRole('heading', { level: 1, name: 'Administrator dashboard' }),
  ).toBeVisible();

  await admin.getByRole('link', { name: /^Pending reviews/ }).click();
  await expect(admin).toHaveURL(/\/admin\/review$/);
  await admin.getByRole('link', { name: `View details of ${title}` }).click();
  await expect(admin.getByRole('heading', { level: 1, name: title })).toBeVisible();
  await expect(admin.getByRole('heading', { name: 'Review checklist' })).toBeVisible();

  await admin.getByRole('button', { name: 'Approve listing' }).click();
  await admin.getByRole('alertdialog').getByRole('button', { name: 'Approve listing' }).click();
  await expect(admin.getByText('Listing approved. Students can see it now.')).toBeVisible();
  await expect(admin.getByRole('link', { name: 'Open student view' })).toBeVisible();

  // A student searching straight away finds it.
  const student = await (await browser.newContext()).newPage();
  await student.goto(`/search?q=${encodeURIComponent(title)}`);
  await expect(student.getByRole('article', { name: title })).toBeVisible();

  // The landlord is told.
  await landlord.goto('/notifications');
  await expect(
    landlord.getByRole('link', { name: new RegExp(`Listing approved: ${title}`) }),
  ).toBeVisible();

  // A report about it is opened and resolved.
  const id = new URL(admin.url()).pathname.split('/').pop()!;
  const reported = await student.request.post(`/api/properties/${id}/reports`, {
    data: { reason: 'WRONG_INFORMATION', details: 'The rent is different.' },
  });
  expect(reported.ok()).toBe(true);
  await admin.goto('/admin/reports');
  await admin
    .getByRole('button', { name: `View claim about ${title}` })
    .first()
    .click();
  await expect(admin.getByText('The rent is different.')).toBeVisible();
  await admin.getByRole('button', { name: 'Close' }).last().click();
  await admin
    .getByRole('button', { name: `Resolve the claim about ${title}` })
    .first()
    .click();
  const dialog = admin.getByRole('alertdialog');
  await dialog.getByRole('button', { name: 'Resolve claim' }).click();
  await expect(dialog.getByText('Please add a short note.')).toBeVisible();
  await dialog.getByLabel(/Resolution note/).fill('Landlord confirmed the rent.');
  await dialog.getByRole('button', { name: 'Resolve claim' }).click();
  await expect(admin.getByText('Claim resolved.')).toBeVisible();
  await admin.getByRole('button', { name: /^Resolved/ }).click();
  await expect(admin.getByText(title).first()).toBeVisible();

  // Keep the demo search tidy for the next run.
  expect((await landlord.request.delete(`/api/landlord/properties/${id}`)).ok()).toBe(true);
});

test('a removed listing disappears from search and from saved lists', async ({ browser }) => {
  const title = `Removed Room ${Date.now()}`;
  const landlord = await (await browser.newContext()).newPage();
  const id = await submitListing(landlord, title);

  const admin = await (await browser.newContext()).newPage();
  await signIn(admin, 'admin@demo.ur', /\/admin$/);
  expect((await admin.request.post(`/api/admin/listings/${id}/approve`)).ok()).toBe(true);

  const student = await (await browser.newContext()).newPage();
  await signIn(student, 'student@demo.ur', /\/student$/);
  expect((await student.request.post(`/api/me/saved/${id}`)).ok()).toBe(true);

  await admin.goto(`/admin/review/${id}`);
  await admin.getByRole('button', { name: 'Remove listing' }).click();
  const dialog = admin.getByRole('alertdialog');
  await dialog.getByLabel(/Reason/).fill('The room was found to be already let.');
  await dialog.getByRole('button', { name: 'Remove listing' }).click();
  await expect(admin.getByText('Listing removed. The landlord has been notified.')).toBeVisible();

  await student.goto(`/search?q=${encodeURIComponent(title)}`);
  await expect(student.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(student.getByRole('article', { name: title })).toHaveCount(0);
  const saved = (await (await student.request.get('/api/me/saved/ids')).json()) as {
    ids: string[];
  };
  expect(saved.ids).not.toContain(id);
  await landlord.request.delete(`/api/landlord/properties/${id}`);
});

test('changes requested need a note, and the landlord sees it', async ({ browser }) => {
  const title = `Changes Room ${Date.now()}`;
  const landlord = await (await browser.newContext()).newPage();
  const id = await submitListing(landlord, title);

  const admin = await (await browser.newContext()).newPage();
  await signIn(admin, 'admin@demo.ur', /\/admin$/);
  await admin.goto('/admin/review');
  await admin.getByRole('button', { name: `Request changes to ${title}` }).click();
  const dialog = admin.getByRole('alertdialog');
  await dialog.getByRole('button', { name: 'Send request' }).click();
  await expect(dialog.getByText('Please write a short note for the landlord.')).toBeVisible();
  await dialog.getByLabel(/What should the landlord change/).fill('Please add a bathroom photo.');
  await dialog.getByRole('button', { name: 'Send request' }).click();
  await expect(admin.getByText('Changes requested. The landlord has been notified.')).toBeVisible();

  const rows = (await (
    await landlord.request.get(`/api/landlord/properties?q=${encodeURIComponent(title)}`)
  ).json()) as { items: { id: string; reviewNote: string | null; reviewStatus: string }[] };
  expect(rows.items.find((row) => row.id === id)).toMatchObject({
    reviewStatus: 'CHANGES_REQUESTED',
    reviewNote: 'Please add a bathroom photo.',
  });
  await landlord.request.delete(`/api/landlord/properties/${id}`);
});

test('users can be suspended and reactivated', async ({ page }) => {
  await signIn(page, 'admin@demo.ur', /\/admin$/);
  await page.goto('/admin/users');
  await page.getByLabel('Search users').fill('samuel');
  await page.getByRole('button', { name: /^Suspend Samuel/ }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Suspend account' }).click();
  await expect(page.getByText('Account suspended.')).toBeVisible();
  await page.getByRole('button', { name: /^Reactivate Samuel/ }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Reactivate account' }).click();
  await expect(page.getByText('Account reactivated.')).toBeVisible();
});

test('a support message can be answered and resolved', async ({ page }) => {
  const name = `E2E Guest ${Date.now()}`;
  const sent = await page.request.post('/api/support', {
    data: {
      name,
      email: 'e2e.guest@example.com',
      topic: 'ACCOUNT',
      message: 'I cannot find where to change my phone number.',
    },
  });
  expect(sent.ok()).toBe(true);

  await signIn(page, 'admin@demo.ur', /\/admin$/);
  await page.getByRole('link', { name: /^Support/ }).click();
  await page.getByLabel('Search support messages').fill(name);
  await page.getByRole('link', { name: `Open the message from ${name}` }).click();

  await page.getByRole('button', { name: 'Send reply' }).click();
  await expect(page.getByText('Please write your reply.')).toBeVisible();
  await page.getByLabel(/Your reply/).fill('Open My account, then Edit details.');
  await page.getByRole('button', { name: 'Send reply' }).click();
  await expect(page.getByText('Reply sent to e2e.guest@example.com.')).toBeVisible();
  await expect(page.getByText('Open My account, then Edit details.')).toBeVisible();

  await page.getByRole('button', { name: 'Mark as resolved' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Mark as resolved' }).click();
  await expect(page.getByText('Marked as resolved.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reopen' })).toBeVisible();
});

test('a site announcement shows on every page and can be turned off', async ({ page }) => {
  const text = `Planned maintenance on Saturday ${Date.now()}.`;
  await signIn(page, 'admin@demo.ur', /\/admin$/);
  await page.goto('/admin/settings');

  await page.getByRole('radio', { name: 'Show the banner' }).click();
  await page.getByLabel(/Announcement text/).fill(text);
  await page.getByRole('button', { name: 'Save settings' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Save settings' }).click();
  await expect(page.getByText('Settings saved. Everyone sees the changes now.')).toBeVisible();

  // A guest, in a separate browser session.
  const visitor = await page.context().browser()!.newPage();
  await visitor.goto(`${test.info().project.use.baseURL}/`);
  await expect(visitor.getByRole('region', { name: 'Site announcement' })).toContainText(text);
  await visitor.close();

  await page.getByRole('radio', { name: 'Hide the banner' }).click();
  await page.getByRole('button', { name: 'Save settings' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Save settings' }).click();
  await expect(page.getByText('Settings saved. Everyone sees the changes now.')).toBeVisible();
});
