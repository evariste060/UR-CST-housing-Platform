import { kigaliParts, type ReportRow, type SystemReport } from '@urcst/shared';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';

/**
 * The platform report as a PDF (for reading and printing) and an Excel workbook (for working with
 * the numbers). Both are built from the same SystemReport, so they always agree with the screen.
 * Contact details (email, phone) and identity numbers are never included.
 */

const BLUE = '#1d4ed8';
const DARK = '#0f172a';
const MUTED = '#475569';
const LINE = '#cbd5e1';
const SOFT = '#eff6ff';
const GREEN = '#15803d';

const n = (value: number | null) => (value === null ? '–' : value.toLocaleString('en-GB'));
const rwf = (value: number | null) => (value === null ? '–' : `${n(value)} RWF`);
const pct = (value: number | null) => (value === null ? '–' : `${value}%`);

const longDate = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

function generatedLabel(report: SystemReport) {
  const { date, time } = kigaliParts(report.generatedAt);
  return `${longDate(date)} at ${time} (Kigali time)`;
}

const monthLabel = (month: string) =>
  new Date(`${month}-01T12:00:00Z`).toLocaleDateString('en-GB', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

const areaLabel = (report: SystemReport) =>
  report.sector ? report.sector.name : 'All UR-CST neighbourhoods';

function accountRows(figures: SystemReport['students']['accounts']): [string, string][] {
  return [
    ['Registered during the period', n(figures.registeredInPeriod)],
    ['Total accounts by the end of the period', n(figures.totalAtEnd)],
    ['Active at the end of the period', n(figures.activeAtEnd)],
    ['Suspended at the end of the period', n(figures.suspendedAtEnd)],
    ['Active today', n(figures.activeNow)],
    ['Suspended today', n(figures.suspendedNow)],
  ];
}

// ----- PDF -----

export function reportPdf(report: SystemReport, reference: string): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: 56, bottom: 64, left: 50, right: 50 },
    bufferPages: true,
    info: {
      Title: `UR-CST Student Housing – Platform report ${reference}`,
      Author: 'UR-CST Student Housing Platform',
      Subject: `Platform activity from ${report.from} to ${report.to}`,
    },
  });
  const chunks: Buffer[] = [];
  doc.on('data', (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve) =>
    doc.on('end', () => resolve(Buffer.concat(chunks))),
  );

  const left = doc.page.margins.left;
  const width = doc.page.width - left - doc.page.margins.right;
  const bottom = () => doc.page.height - doc.page.margins.bottom;

  const space = (height: number) => {
    if (doc.y + height > bottom()) doc.addPage();
  };

  const section = (number: number, title: string, intro?: string) => {
    doc.addPage();
    doc.rect(left, doc.y, 6, 26).fill(BLUE);
    doc
      .fillColor(DARK)
      .font('Helvetica-Bold')
      .fontSize(20)
      .text(`${number}. ${title}`, left + 16, doc.y + 2, { width: width - 16 });
    doc.x = left;
    doc.moveDown(0.6);
    if (intro) {
      doc.font('Helvetica').fontSize(11).fillColor(MUTED).text(intro, left, doc.y, { width });
      doc.moveDown(0.8);
    }
  };

  const heading = (text: string) => {
    space(60);
    doc.moveDown(0.4);
    doc.font('Helvetica-Bold').fontSize(13).fillColor(DARK).text(text, left, doc.y, { width });
    doc.moveDown(0.4);
  };

  const note = (text: string) => {
    doc.font('Helvetica-Oblique').fontSize(9.5).fillColor(MUTED).text(text, left, doc.y, { width });
    doc.moveDown(0.5);
  };

  /** Figure tiles, three to a row. */
  const tiles = (items: [string, string][]) => {
    const gap = 10;
    const tileWidth = (width - gap * 2) / 3;
    const height = 58;
    for (let index = 0; index < items.length; index += 3) {
      space(height + gap);
      const y = doc.y;
      items.slice(index, index + 3).forEach(([label, value], column) => {
        const x = left + column * (tileWidth + gap);
        doc.roundedRect(x, y, tileWidth, height, 6).fillAndStroke(SOFT, LINE);
        doc
          .fillColor(BLUE)
          .font('Helvetica-Bold')
          .fontSize(18)
          .text(value, x + 10, y + 9, {
            width: tileWidth - 20,
          });
        doc
          .fillColor(MUTED)
          .font('Helvetica')
          .fontSize(9)
          .text(label, x + 10, y + 34, {
            width: tileWidth - 20,
          });
      });
      doc.y = y + height + gap;
      doc.x = left;
    }
  };

  /** A table. The first column is left-aligned, numbers right-aligned. */
  const table = (headers: string[], rows: string[][], widths?: number[], size = 9.5) => {
    const columns = widths ?? [
      width * 0.4,
      ...headers.slice(1).map(() => (width * 0.6) / (headers.length - 1)),
    ];
    const padding = 4;
    const rowHeight = (cells: string[], bold: boolean) => {
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(size);
      return (
        Math.max(
          ...cells.map((cell, index) =>
            doc.heightOfString(cell, { width: columns[index]! - padding * 2 }),
          ),
        ) +
        padding * 2
      );
    };
    const draw = (cells: string[], bold: boolean, fill?: string) => {
      const height = rowHeight(cells, bold);
      if (doc.y + height > bottom()) {
        doc.addPage();
        draw(headers, true, BLUE);
      }
      const y = doc.y;
      if (fill) doc.rect(left, y, width, height).fill(fill);
      let x = left;
      cells.forEach((cell, index) => {
        doc
          .fillColor(fill === BLUE ? '#ffffff' : DARK)
          .font(bold ? 'Helvetica-Bold' : 'Helvetica')
          .fontSize(size)
          .text(cell, x + padding, y + padding, {
            width: columns[index]! - padding * 2,
            align: index === 0 ? 'left' : 'right',
          });
        x += columns[index]!;
      });
      doc
        .moveTo(left, y + height)
        .lineTo(left + width, y + height)
        .lineWidth(0.5)
        .stroke(LINE);
      doc.y = y + height;
      doc.x = left;
    };
    space(40);
    draw(headers, true, BLUE);
    rows.forEach((row, index) => draw(row, false, index % 2 ? '#f8fafc' : undefined));
    if (rows.length === 0) {
      doc
        .font('Helvetica')
        .fontSize(size)
        .fillColor(MUTED)
        .text('No records.', left + 4, doc.y + 4);
    }
    doc.moveDown(0.8);
  };

  /** A horizontal bar for each row, with the number written at the end (never colour alone). */
  const bars = (rows: ReportRow[], color = BLUE) => {
    if (rows.length === 0) {
      note('No records for this period.');
      return;
    }
    const most = Math.max(1, ...rows.map(({ count }) => count));
    const labelWidth = width * 0.38;
    const barSpace = width - labelWidth - 50;
    for (const row of rows) {
      space(20);
      const y = doc.y;
      doc
        .font('Helvetica')
        .fontSize(9.5)
        .fillColor(DARK)
        .text(row.label, left, y + 2, {
          width: labelWidth - 8,
          ellipsis: true,
          height: 14,
        });
      doc.rect(left + labelWidth, y + 3, barSpace, 9).fill('#e2e8f0');
      if (row.count > 0) {
        doc
          .rect(left + labelWidth, y + 3, Math.max(2, (row.count / most) * barSpace), 9)
          .fill(color);
      }
      doc
        .font('Helvetica-Bold')
        .fontSize(9.5)
        .fillColor(DARK)
        .text(n(row.count), left + labelWidth + barSpace + 6, y + 2, {
          width: 44,
          align: 'right',
        });
      doc.y = y + 18;
      doc.x = left;
    }
    doc.moveDown(0.6);
  };

  /** Monthly counts as columns with the number above each. */
  const columns = (months: { month: string; count: number }[], label: string) => {
    if (months.length === 0) return;
    const height = 110;
    space(height + 40);
    const top = doc.y + 14;
    const most = Math.max(1, ...months.map(({ count }) => count));
    const slot = width / months.length;
    const barWidth = Math.min(36, slot * 0.6);
    doc
      .moveTo(left, top + height)
      .lineTo(left + width, top + height)
      .lineWidth(0.8)
      .stroke(LINE);
    months.forEach(({ month, count }, index) => {
      const x = left + index * slot + (slot - barWidth) / 2;
      const barHeight = (count / most) * (height - 16);
      if (count > 0) doc.rect(x, top + height - barHeight, barWidth, barHeight).fill(BLUE);
      doc
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .fillColor(DARK)
        .text(n(count), x - 10, top + height - barHeight - 12, {
          width: barWidth + 20,
          align: 'center',
        });
      doc
        .font('Helvetica')
        .fontSize(7.5)
        .fillColor(MUTED)
        .text(monthLabel(month), left + index * slot, top + height + 4, {
          width: slot,
          align: 'center',
        });
    });
    doc.y = top + height + 20;
    doc.x = left;
    note(label);
  };

  const bullets = (items: string[], color = BLUE) => {
    for (const item of items) {
      space(30);
      const y = doc.y;
      doc.circle(left + 4, y + 6, 2.5).fill(color);
      doc
        .font('Helvetica')
        .fontSize(11)
        .fillColor(DARK)
        .text(item, left + 14, y, { width: width - 14 });
      doc.moveDown(0.4);
      doc.x = left;
    }
  };

  // ----- Cover -----
  const { students, landlords, properties: p, activity: a } = report;
  doc.rect(0, 0, doc.page.width, 250).fill(BLUE);
  doc
    .fillColor('#ffffff')
    .font('Helvetica')
    .fontSize(12)
    .text('University of Rwanda · College of Science and Technology', left, 70, { width });
  doc.font('Helvetica-Bold').fontSize(30).text('UR-CST Student Housing', left, 100, { width });
  doc.font('Helvetica').fontSize(18).text('Platform Activity Report', left, 142, { width });
  doc.fontSize(12).text(`${longDate(report.from)} – ${longDate(report.to)}`, left, 186, { width });
  doc.fillColor(DARK);
  const cover: [string, string][] = [
    ['Reporting period', `${longDate(report.from)} to ${longDate(report.to)}`],
    ['Area', areaLabel(report)],
    ['Reference number', reference],
    ['Generated', generatedLabel(report)],
    ['Prepared from', 'Live records of the UR-CST Student Housing Platform'],
  ];
  doc.y = 300;
  for (const [label, value] of cover) {
    doc
      .font('Helvetica')
      .fontSize(10)
      .fillColor(MUTED)
      .text(label.toUpperCase(), left, doc.y, { width });
    doc
      .font('Helvetica-Bold')
      .fontSize(13)
      .fillColor(DARK)
      .text(value, left, doc.y + 2, { width });
    doc.moveDown(0.9);
  }
  doc.moveDown(1);
  doc
    .font('Helvetica')
    .fontSize(10)
    .fillColor(MUTED)
    .text(
      'Contents: 1. Executive summary · 2. Student enrollment · 3. Landlord enrollment · 4. Property inventory · 5. Contacts and viewings · 6. Geographic analysis · 7. Findings and recommendations',
      left,
      doc.y,
      { width },
    );
  doc.moveDown(1);
  note(
    'Every figure is counted from records in the platform database for the period shown. Students contact landlords and book viewings on the platform; it does not handle rent payment, bookings or contracts. Email addresses, phone numbers and identity numbers are left out of this report.',
  );

  // ----- 1. Executive summary -----
  section(
    1,
    'Executive summary',
    `How the platform was used from ${longDate(report.from)} to ${longDate(report.to)} (${areaLabel(report)}).`,
  );
  tiles([
    ['Students on the platform', n(students.accounts.totalAtEnd)],
    ['New students in the period', n(students.accounts.registeredInPeriod)],
    ['Landlords on the platform', n(landlords.accounts.totalAtEnd)],
    ['Approved listings now', n(p.published)],
    ['Available rooms now', n(p.available)],
    ['Average rent (approved)', rwf(p.rent.average)],
    ['Messages to landlords', n(a.inquiries)],
    ['Viewings booked', n(a.viewings)],
    ['Viewings that took place', pct(a.completionRate)],
  ]);
  heading('Key findings');
  bullets(report.findings);

  // ----- 2. Students -----
  section(
    2,
    'Student enrollment',
    'Student accounts, how they signed up, and what they did on the platform. The platform does not record where students live or what they study, so those are not reported.',
  );
  heading('Accounts');
  table(['Measure', 'Students'], accountRows(students.accounts), [width * 0.7, width * 0.3]);
  heading('New students each month');
  columns(students.monthly, 'Student accounts created in each month of the period.');
  heading('How students signed up');
  bars(students.signUpMethod);
  heading('Profile details given');
  bars(students.profile);
  note('Counted among all student accounts that existed by the end of the period.');
  heading('What students did during the period');
  bars(students.activity);
  note('Each student is counted once per activity.');
  heading('Preferred areas (from roommate profiles)');
  bars(students.preferredAreas);

  // ----- 3. Landlords -----
  section(
    3,
    'Landlord enrollment',
    'Landlord accounts, identity checks and the listings each landlord manages.',
  );
  heading('Accounts');
  table(['Measure', 'Landlords'], accountRows(landlords.accounts), [width * 0.7, width * 0.3]);
  note(`${n(landlords.withListings)} of these landlords have at least one listing.`);
  heading('New landlords each month');
  columns(landlords.monthly, 'Landlord accounts created in each month of the period.');
  heading('Identity checks');
  const checkKeys = [
    ...new Set(
      [...landlords.verificationNow, ...landlords.verificationAtEnd].map(({ label }) => label),
    ),
  ];
  table(
    ['Status', 'End of period', 'Today'],
    checkKeys.map((label) => [
      label,
      n(landlords.verificationAtEnd.find((row) => row.label === label)?.count ?? 0),
      n(landlords.verificationNow.find((row) => row.label === label)?.count ?? 0),
    ]),
  );
  heading('Landlords and their listings');
  const w = width;
  table(
    [
      'Landlord',
      'Joined',
      'Account',
      'Identity',
      'Total',
      'Appr.',
      'Wait.',
      'Not appr.',
      'Avail.',
      'Occup.',
      'Msgs',
      'Views',
    ],
    landlords.landlords.map((row) => [
      row.name,
      kigaliParts(row.registeredAt).date,
      row.status === 'ACTIVE' ? 'Active' : 'Suspended',
      row.verification,
      n(row.listings),
      n(row.approved),
      n(row.pending),
      n(row.notApproved),
      n(row.available),
      n(row.occupied),
      n(row.inquiries),
      n(row.viewings),
    ]),
    [w * 0.16, w * 0.1, w * 0.08, w * 0.12, ...Array.from({ length: 8 }, () => (w * 0.54) / 8)],
    7.5,
  );
  note(
    'Total = all listings sent for review. Appr. = approved; Wait. = waiting for review; Not appr. = changes requested, rejected or removed. Msgs and Views count messages and viewing requests received during the period.',
  );

  // ----- 4. Properties -----
  section(
    4,
    'Property inventory',
    'Listings sent for review (drafts are left out). Availability is set by the landlord; approval is set by an administrator.',
  );
  tiles([
    ['New listings in the period', n(p.submittedInPeriod)],
    ['Approved in the period', n(p.approvedInPeriod)],
    ['Listings by the end of the period', n(p.totalAtEnd)],
    ['Approved and visible now', n(p.published)],
    ['Available now', n(p.available)],
    ['Occupied now', n(p.occupied)],
  ]);
  if (p.hidden > 0)
    note(`${n(p.hidden)} approved listings are hidden while a report is investigated.`);
  heading('Listings by review status (today)');
  bars(p.byStatus);
  heading('Approved listings by room type');
  bars(p.byType);
  heading('Furnished or not (approved listings)');
  bars(p.furnished);
  heading('Monthly rent (approved listings)');
  table(
    ['Lowest', 'Average', 'Middle (median)', 'Highest'],
    [[rwf(p.rent.minimum), rwf(p.rent.average), rwf(p.rent.median), rwf(p.rent.maximum)]],
    [width / 4, width / 4, width / 4, width / 4],
  );
  heading('Rent ranges');
  bars(p.rentBands);

  // ----- 5. Activity -----
  section(
    5,
    'Contacts and viewings',
    'Students contact landlords through the platform and book viewings. The platform does not take bookings or payments, so a completed viewing is the furthest step it records.',
  );
  tiles([
    ['Messages to landlords', n(a.inquiries)],
    ['Messages answered', n(a.inquiriesAnswered)],
    ['Students who sent a message', n(a.studentsWhoContacted)],
    ['Viewings booked', n(a.viewings)],
    ['Accepted by the landlord', pct(a.acceptanceRate)],
    ['Viewings that took place', pct(a.completionRate)],
    ['Properties saved', n(a.saves)],
    ['Searches saved', n(a.searches)],
  ]);
  heading('Viewings by outcome');
  bars(a.viewingsByStatus);

  // ----- 6. Geography -----
  section(
    6,
    'Geographic analysis',
    'Supply (approved listings) and demand (messages and viewing requests during the period) in each neighbourhood.',
  );
  table(
    ['Neighbourhood', 'Approved', 'Available', 'Occupied', 'Average rent', 'Demand'],
    p.bySector.map((row) => [
      row.name,
      n(row.approved),
      n(row.available),
      n(row.occupied),
      rwf(row.averageRentRwf),
      n(row.demand),
    ]),
    [width * 0.3, width * 0.12, width * 0.12, width * 0.12, width * 0.2, width * 0.14],
  );
  heading('Demand by neighbourhood');
  bars(
    p.bySector
      .filter(({ demand }) => demand > 0)
      .map(({ code, name, demand }) => ({ key: code, label: name, count: demand })),
  );
  heading('Available rooms by neighbourhood');
  bars(
    p.bySector
      .filter(({ approved }) => approved > 0)
      .map(({ code, name, available }) => ({ key: code, label: name, count: available })),
    GREEN,
  );

  // ----- 7. Findings -----
  section(7, 'Findings and recommendations');
  heading('Findings');
  bullets(report.findings);
  heading('Recommendations');
  bullets(report.recommendations, GREEN);

  // Footer on every page but the cover.
  const range = doc.bufferedPageRange();
  for (let index = 1; index < range.count; index += 1) {
    doc.switchToPage(index);
    // Writing below the bottom margin would start a new page, so the footer lifts it for a moment.
    doc.page.margins.bottom = 0;
    const y = doc.page.height - 40;
    doc
      .moveTo(left, y - 6)
      .lineTo(left + width, y - 6)
      .lineWidth(0.5)
      .stroke(LINE);
    doc.font('Helvetica').fontSize(8.5).fillColor(MUTED);
    doc.text(`UR-CST Student Housing · Platform report ${reference}`, left, y, {
      width: width / 2,
      lineBreak: false,
    });
    doc.text(`Page ${index + 1} of ${range.count}`, left + width / 2, y, {
      width: width / 2,
      align: 'right',
      lineBreak: false,
    });
  }
  doc.end();
  return done;
}

// ----- Excel -----

export async function reportWorkbook(report: SystemReport, reference: string): Promise<Buffer> {
  const book = new ExcelJS.Workbook();
  book.creator = 'UR-CST Student Housing Platform';
  book.created = new Date(report.generatedAt);
  const { students, landlords, properties: p, activity: a } = report;

  const sheet = (name: string, title: string) => {
    const ws = book.addWorksheet(name, { views: [{ showGridLines: false }] });
    ws.getColumn(1).width = 46;
    for (let col = 2; col <= 14; col += 1) ws.getColumn(col).width = 16;
    ws.addRow(['UR-CST Student Housing – Platform report']).font = {
      bold: true,
      size: 14,
      color: { argb: 'FF1D4ED8' },
    };
    ws.addRow([title]).font = { bold: true, size: 12 };
    ws.addRow([
      `${longDate(report.from)} to ${longDate(report.to)} · ${areaLabel(report)} · ${reference}`,
    ]).font = {
      color: { argb: 'FF475569' },
    };
    ws.addRow([]);
    return ws;
  };

  const block = (ws: ExcelJS.Worksheet, headers: string[], rows: (string | number | null)[][]) => {
    const head = ws.addRow(headers);
    head.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D4ED8' } };
      cell.alignment = { vertical: 'middle', wrapText: true };
    });
    for (const row of rows) {
      const added = ws.addRow(row.map((value) => value ?? '–'));
      added.eachCell((cell) => {
        cell.border = { bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } } };
        if (typeof cell.value === 'number') cell.numFmt = '#,##0';
      });
    }
    ws.addRow([]);
  };

  const counts = (rows: ReportRow[]) => rows.map(({ label, count }) => [label, count]);

  const summary = sheet('Summary', 'Executive summary');
  block(
    summary,
    ['Detail', 'Value'],
    [
      ['Reporting period', `${report.from} to ${report.to}`],
      ['Area', areaLabel(report)],
      ['Reference number', reference],
      ['Generated', generatedLabel(report)],
    ],
  );
  block(
    summary,
    ['Measure', 'Value'],
    [
      ['Students on the platform (end of period)', students.accounts.totalAtEnd],
      ['New students in the period', students.accounts.registeredInPeriod],
      ['Landlords on the platform (end of period)', landlords.accounts.totalAtEnd],
      ['New landlords in the period', landlords.accounts.registeredInPeriod],
      ['Approved listings now', p.published],
      ['Available rooms now', p.available],
      ['Average rent of approved listings (RWF)', p.rent.average],
      ['Messages to landlords', a.inquiries],
      ['Viewings booked', a.viewings],
    ],
  );
  block(
    summary,
    ['Findings'],
    report.findings.map((item) => [item]),
  );
  block(
    summary,
    ['Recommendations'],
    report.recommendations.map((item) => [item]),
  );
  summary.getColumn(1).width = 110;
  summary.getColumn(1).alignment = { wrapText: true, vertical: 'top' };

  const accountsBlock = (figures: SystemReport['students']['accounts']) => [
    ['Registered during the period', figures.registeredInPeriod],
    ['Total accounts by the end of the period', figures.totalAtEnd],
    ['Active at the end of the period', figures.activeAtEnd],
    ['Suspended at the end of the period', figures.suspendedAtEnd],
    ['Active today', figures.activeNow],
    ['Suspended today', figures.suspendedNow],
  ];

  const st = sheet('Students', 'Student enrollment');
  block(st, ['Accounts', 'Students'], accountsBlock(students.accounts));
  block(
    st,
    ['Month', 'New students'],
    students.monthly.map(({ month, count }) => [monthLabel(month), count]),
  );
  block(st, ['How students signed up', 'Students'], counts(students.signUpMethod));
  block(st, ['Profile details given', 'Students'], counts(students.profile));
  block(st, ['Activity during the period', 'Students'], counts(students.activity));
  block(st, ['Preferred area (roommate profiles)', 'Students'], counts(students.preferredAreas));

  const ll = sheet('Landlords', 'Landlord enrollment');
  block(ll, ['Accounts', 'Landlords'], accountsBlock(landlords.accounts));
  block(
    ll,
    ['Month', 'New landlords'],
    landlords.monthly.map(({ month, count }) => [monthLabel(month), count]),
  );
  block(ll, ['Identity check (today)', 'Landlords'], counts(landlords.verificationNow));
  block(ll, ['Identity check (end of period)', 'Landlords'], counts(landlords.verificationAtEnd));
  block(
    ll,
    [
      'Landlord',
      'Joined',
      'Account',
      'Identity check',
      'Neighbourhoods',
      'Listings',
      'Approved',
      'Waiting for review',
      'Not approved',
      'Available',
      'Occupied',
      'Messages in period',
      'Viewings in period',
    ],
    landlords.landlords.map((row) => [
      row.name,
      kigaliParts(row.registeredAt).date,
      row.status === 'ACTIVE' ? 'Active' : 'Suspended',
      row.verification,
      row.sectors.join(', ') || '–',
      row.listings,
      row.approved,
      row.pending,
      row.notApproved,
      row.available,
      row.occupied,
      row.inquiries,
      row.viewings,
    ]),
  );

  const pr = sheet('Properties', 'Property inventory');
  block(
    pr,
    ['Measure', 'Listings'],
    [
      ['New listings in the period', p.submittedInPeriod],
      ['Approved in the period', p.approvedInPeriod],
      ['Listings by the end of the period', p.totalAtEnd],
      ['Approved and visible now', p.published],
      ['Available now', p.available],
      ['Occupied now', p.occupied],
      ['Hidden while a report is checked', p.hidden],
    ],
  );
  block(pr, ['Review status (today)', 'Listings'], counts(p.byStatus));
  block(pr, ['Room type (approved)', 'Listings'], counts(p.byType));
  block(pr, ['Furnished (approved)', 'Listings'], counts(p.furnished));
  block(
    pr,
    ['Rent (RWF, approved)', 'Value'],
    [
      ['Lowest', p.rent.minimum],
      ['Average', p.rent.average],
      ['Middle (median)', p.rent.median],
      ['Highest', p.rent.maximum],
    ],
  );
  block(pr, ['Rent range', 'Listings'], counts(p.rentBands));

  const ac = sheet('Contacts and viewings', 'Contacts and viewings');
  block(
    ac,
    ['Measure', 'Value'],
    [
      ['Messages to landlords', a.inquiries],
      ['Messages answered', a.inquiriesAnswered],
      ['Students who sent a message', a.studentsWhoContacted],
      ['Viewings booked', a.viewings],
      ['Accepted by the landlord (%)', a.acceptanceRate],
      ['Viewings that took place (%)', a.completionRate],
      ['Properties saved', a.saves],
      ['Searches saved', a.searches],
    ],
  );
  block(ac, ['Viewing outcome', 'Viewings'], counts(a.viewingsByStatus));

  const geo = sheet('Neighbourhoods', 'Geographic analysis');
  block(
    geo,
    [
      'Neighbourhood',
      'Approved',
      'Available',
      'Occupied',
      'Average rent (RWF)',
      'Demand (messages + viewing requests)',
    ],
    p.bySector.map((row) => [
      row.name,
      row.approved,
      row.available,
      row.occupied,
      row.averageRentRwf,
      row.demand,
    ]),
  );

  return Buffer.from(await book.xlsx.writeBuffer());
}
