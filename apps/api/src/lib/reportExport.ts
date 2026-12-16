import {
  kigaliParts,
  STUDY_YEAR_LABELS,
  STUDY_YEARS,
  type ReportRow,
  type ReportSection,
  type SystemReport,
} from '@urcst/shared';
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
const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Africa/Kigali',
  });
const listNote = (shown: number, total: number, noun: string) =>
  shown < total ? `The first ${n(shown)} of ${n(total)} ${noun} are listed.` : null;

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

  let sectionNumber = 0;
  const section = (title: string, intro?: string) => {
    sectionNumber += 1;
    const number = sectionNumber;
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

  /** A table. The first `textColumns` columns hold words and are left-aligned; numbers go right. */
  const table = (
    headers: string[],
    rows: string[][],
    widths?: number[],
    size = 9.5,
    textColumns = 1,
  ) => {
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
            align: index < textColumns ? 'left' : 'right',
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
  const { students, landlords, properties: p, activity: a, homes } = report;
  const has = (key: ReportSection) => report.sections.includes(key);
  const titles: [ReportSection, string][] = [
    ['summary', 'Executive summary'],
    ['students', 'Student enrollment'],
    ['homes', 'Where students live'],
    ['landlords', 'Landlord enrollment'],
    ['properties', 'Property inventory'],
    ['activity', 'Contacts and viewings'],
    ['areas', 'Geographic analysis'],
  ];
  const contents = titles.filter(([key]) => has(key)).map(([, title]) => title);
  if (has('summary')) contents.push('Findings and recommendations');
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
  if (report.choices.length > 0) {
    doc.moveDown(0.3);
    const boxTop = doc.y;
    doc.font('Helvetica-Bold').fontSize(11).fillColor(DARK);
    doc.text('Report built from these choices', left + 12, boxTop + 10, { width: width - 24 });
    doc.moveDown(0.3);
    for (const { label, value } of report.choices) {
      doc
        .font('Helvetica-Bold')
        .fontSize(9.5)
        .fillColor(DARK)
        .text(`${label}: `, left + 12, doc.y, { width: width - 24, continued: true })
        .font('Helvetica')
        .text(value);
    }
    const boxBottom = doc.y + 8;
    doc
      .roundedRect(left, boxTop, width, boxBottom - boxTop, 6)
      .lineWidth(1)
      .stroke(BLUE);
    doc.y = boxBottom + 10;
    doc.x = left;
  }
  doc.moveDown(0.5);
  doc
    .font('Helvetica')
    .fontSize(10)
    .fillColor(MUTED)
    .text(
      `Contents: ${contents.map((title, index) => `${index + 1}. ${title}`).join(' · ')}`,
      left,
      doc.y,
      { width },
    );
  doc.moveDown(1);
  note(
    'Every figure is counted from records in the platform database for the period shown. Where students live and what they study is what students recorded themselves. Students contact landlords and book viewings on the platform; it does not handle rent payment, bookings or contracts. Email addresses, phone numbers and identity numbers are left out of this report.',
  );

  // ----- Executive summary -----
  if (has('summary')) {
    section(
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
  }

  // ----- Students -----
  if (has('students')) {
    section(
      'Student enrollment',
      'Student accounts, how they signed up, and what they did on the platform.',
    );
    heading(`Students found (${n(report.records.studentTotal)})`);
    table(
      ['Student', 'School', 'Year', 'Place', 'How they live', 'Messages', 'Viewings'],
      report.records.students.map((row) => [
        `${row.name}\n${row.email}`,
        row.programme ? `${row.school}\n${row.programme}` : row.school,
        row.studyYear ?? '–',
        row.place ?? 'Not recorded',
        row.arrangement ?? '–',
        n(row.inquiries),
        n(row.viewings),
      ]),
      [
        width * 0.2,
        width * 0.17,
        width * 0.08,
        width * 0.22,
        width * 0.15,
        width * 0.09,
        width * 0.09,
      ],
      7.5,
      5,
    );
    const studentsNote = listNote(
      report.records.students.length,
      report.records.studentTotal,
      'students',
    );
    if (studentsNote) note(studentsNote);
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
  }

  // ----- Where students live -----
  if (has('homes')) {
    section(
      'Where students live',
      'What students recorded on their Studies and home page: their school, year of study and where they lived in each academic year. Without a chosen academic year, every academic year that overlaps the period is included.',
    );
    tiles([
      ['Homes recorded', n(homes.records)],
      ['Students', n(homes.students)],
      ['Found their home on this platform', n(homes.foundOnPlatform)],
      ['Average monthly rent paid', rwf(homes.rent.average)],
      ['Middle (median) rent paid', rwf(homes.rent.median)],
      ['Students who said what they study', n(homes.withStudies)],
    ]);
    if (homes.rent.given < homes.records) {
      note(`Rent figures come from the ${n(homes.rent.given)} homes where students gave the rent.`);
    }
    heading('By year of study');
    bars(homes.byStudyYear);
    heading('By school');
    bars(homes.bySchool);
    heading('How students live');
    bars(homes.byArrangement);
    heading('By sector');
    bars(homes.bySector);
    heading('Most common cells');
    bars(homes.byCell, GREEN);
    heading('Cells by year of study');
    const yearHeads = STUDY_YEARS.map((year) =>
      year === 'POSTGRADUATE' ? 'PG' : STUDY_YEAR_LABELS[year].replace('Year ', 'Y'),
    );
    table(
      ['Cell', 'Sector', ...yearHeads, 'Total'],
      homes.cellByYear.map((row) => [
        row.cell,
        row.sector,
        ...STUDY_YEARS.map((year) => n(row.counts[year])),
        n(row.total),
      ]),
      [width * 0.2, width * 0.18, ...STUDY_YEARS.map(() => width * 0.08), width * 0.14],
      8.5,
      2,
    );
    note('Y1 to Y5 = year of study; PG = postgraduate.');
    heading('Students and their homes');
    table(
      [
        'Student',
        'School',
        'Year',
        'Academic year',
        'Place',
        'How they live',
        'Rent',
        'Via platform',
      ],
      homes.list.map((row) => [
        row.name,
        row.school,
        row.studyYear,
        row.academicYear,
        row.place,
        row.arrangement,
        rwf(row.rentRwf),
        row.foundOnPlatform ? 'Yes' : 'No',
      ]),
      [
        width * 0.14,
        width * 0.14,
        width * 0.08,
        width * 0.1,
        width * 0.2,
        width * 0.14,
        width * 0.11,
        width * 0.09,
      ],
      7.5,
      6,
    );
    if (homes.records > homes.list.length) {
      note(
        `The first ${n(homes.list.length)} of ${n(homes.records)} homes are listed. The Excel file has the same list.`,
      );
    }
  }

  // ----- Landlords -----
  if (has('landlords')) {
    section(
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
      4,
    );
    note(
      'Total = all listings sent for review. Appr. = approved; Wait. = waiting for review; Not appr. = changes requested, rejected or removed. Msgs and Views count messages and viewing requests received during the period.',
    );
  }

  // ----- Properties -----
  if (has('properties')) {
    section(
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
    heading(`Listings found (${n(report.records.listingTotal)})`);
    table(
      ['Listing', 'Landlord', 'Place', 'Room type', 'Review', 'Availability', 'Rent'],
      report.records.listings.map((row) => [
        row.title,
        row.landlord,
        row.place ?? '–',
        row.roomType,
        row.reviewStatus,
        row.availability,
        rwf(row.rentRwf),
      ]),
      [
        width * 0.2,
        width * 0.13,
        width * 0.2,
        width * 0.12,
        width * 0.12,
        width * 0.1,
        width * 0.13,
      ],
      7.5,
      6,
    );
    const listingsNote = listNote(
      report.records.listings.length,
      report.records.listingTotal,
      'listings',
    );
    if (listingsNote) note(listingsNote);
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
  }

  // ----- Activity -----
  if (has('activity')) {
    section(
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
    heading(`Messages and viewings (${n(report.records.contactTotal)})`);
    table(
      ['Date', 'What', 'Student', 'Listing', 'Status'],
      report.records.contacts.map((row) => [
        shortDate(row.at),
        row.kind,
        row.student,
        row.listing,
        row.status,
      ]),
      [width * 0.14, width * 0.1, width * 0.22, width * 0.32, width * 0.22],
      7.5,
      5,
    );
    const contactsNote = listNote(
      report.records.contacts.length,
      report.records.contactTotal,
      'messages and viewings',
    );
    if (contactsNote) note(contactsNote);
  }

  // ----- Geography -----
  if (has('areas')) {
    section(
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
  }

  // ----- Findings -----
  if (has('summary')) {
    section('Findings and recommendations');
    heading('Findings');
    bullets(report.findings);
    heading('Recommendations');
    bullets(report.recommendations, GREEN);
  }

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
      width: width * 0.75,
      lineBreak: false,
    });
    doc.text(`Page ${index + 1} of ${range.count}`, left + width * 0.75, y, {
      width: width * 0.25,
      align: 'right',
      lineBreak: false,
    });
  }
  doc.end();
  return done;
}

// ----- Excel -----
