import type { ReportList, SystemReport } from '@urcst/shared';
import { fileURLToPath } from 'node:url';
import PDFDocument from 'pdfkit';

/**
 * A download that holds one list and nothing else: the logo, the report's title with the
 * administrator's choices, and the table of what was found.
 */

const BLUE = '#1d4ed8';
/** The university's own blue, taken from its logo. */
const UR_BLUE = '#1b5f8c';
const UR_LOGO = fileURLToPath(new URL('../../assets/ur-logo.png', import.meta.url));
const DARK = '#0f172a';
const MUTED = '#475569';
const LINE = '#cbd5e1';

const n = (value: number) => value.toLocaleString('en-GB');
const rwf = (value: number | null) => (value === null ? '–' : `${n(value)} RWF`);
const day = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Africa/Kigali',
  });
const longDay = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

interface ListTable {
  title: string;
  /** The Excel sheet's name. */
  sheet: string;
  noun: string;
  total: number;
  headers: string[];
  /** Share of the page width for each column; they add up to 1. */
  widths: number[];
  /** Columns from this index on are numbers and line up on the right. */
  numbersFrom: number;
  rows: (string | number | null)[][];
}

function listTable(report: SystemReport, list: ReportList): ListTable {
  const { records } = report;
  if (list === 'students') {
    return {
      title: report.titles.students,
      sheet: 'Students',
      noun: 'students',
      total: records.studentTotal,
      headers: [
        'Student',
        'Email',
        'School and programme',
        'Year of study',
        'Where they live',
        'How they live',
        'Rent a month',
      ],
      widths: [0.14, 0.17, 0.17, 0.08, 0.2, 0.13, 0.11],
      numbersFrom: 6,
      rows: records.students.map((row) => [
        row.name,
        row.email,
        row.programme ? `${row.school}\n${row.programme}` : row.school,
        row.studyYear ?? '–',
        row.place ?? 'Not recorded',
        row.arrangement ?? '–',
        row.rentRwf,
      ]),
    };
  }
  if (list === 'landlords') {
    return {
      title: report.titles.landlords,
      sheet: 'Landlords',
      noun: 'landlords',
      total: report.landlords.landlords.length,
      headers: [
        'Landlord',
        'Joined',
        'Identity check',
        'Neighbourhoods',
        'Listings',
        'Approved',
        'Available',
      ],
      widths: [0.2, 0.11, 0.15, 0.24, 0.1, 0.1, 0.1],
      numbersFrom: 4,
      rows: report.landlords.landlords.map((row) => [
        row.name,
        day(row.registeredAt),
        row.verification,
        row.sectors.join(', ') || '–',
        row.listings,
        row.approved,
        row.available,
      ]),
    };
  }
  if (list === 'listings') {
    return {
      title: report.titles.listings,
      sheet: 'Listings',
      noun: 'listings',
      total: records.listingTotal,
      headers: [
        'Listing',
        'Landlord',
        'Place',
        'Room type',
        'Admin approval',
        'Availability',
        'Rent a month',
      ],
      widths: [0.19, 0.13, 0.23, 0.1, 0.13, 0.1, 0.12],
      numbersFrom: 6,
      rows: records.listings.map((row) => [
        row.title,
        row.landlord,
        row.place ?? '–',
        row.roomType,
        row.reviewStatus,
        row.availability,
        row.rentRwf,
      ]),
    };
  }
  return {
    title: report.titles.contacts,
    sheet: 'Contacts and viewings',
    noun: 'messages and viewings',
    total: records.contactTotal,
    headers: ['Date', 'What', 'Student', 'Listing', 'Status'],
    widths: [0.13, 0.1, 0.22, 0.33, 0.22],
    numbersFrom: 5,
    rows: records.contacts.map((row) => [
      day(row.at),
      row.kind,
      row.student,
      row.listing,
      row.status,
    ]),
  };
}

const periodLine = (report: SystemReport) => `${longDay(report.from)} to ${longDay(report.to)}`;

/**
 * The University of Rwanda's emblem from its logo file, drawn whole as the file holds it. The file
 * also has the university's name, cut short at its right edge, so only the emblem part (the first
 * 109 of 242 pixels) is shown and the name is written out beside it. Returns the width used.
 */
function drawUniversityLogo(doc: PDFKit.PDFDocument, x: number, y: number, height: number) {
  // In the 242 × 133 file the emblem fills x 0–108 and y 3–129.
  const scale = height / 127;
  const width = 109 * scale;
  doc.save();
  doc.rect(x, y, width, height).clip();
  doc.image(UR_LOGO, x, y - 3 * scale, { width: 242 * scale });
  doc.restore();
  return width;
}

/** The platform's logo: a blue rounded square with a white house, as in the app's header. */
function drawLogo(doc: PDFKit.PDFDocument, x: number, y: number, size: number) {
  doc.roundedRect(x, y, size, size, size * 0.22).fill(BLUE);
  const scale = (size * 0.62) / 24;
  doc.save();
  doc.translate(x + size * 0.19, y + size * 0.17).scale(scale);
  doc
    .path('M3 11 12 4l9 7M5 9.5V19a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5M10 20v-5h4v5')
    .lineWidth(2)
    .lineCap('round')
    .lineJoin('round')
    .stroke('#ffffff');
  doc.restore();
}

/** Who downloaded the report, printed above the signature line. */
export interface Exporter {
  name: string;
  email: string;
  role: string;
}

export function listPdf(
  report: SystemReport,
  list: ReportList,
  reference: string,
  exporter: Exporter,
) {
  const table = listTable(report, list);
  const doc = new PDFDocument({
    size: 'A4',
    layout: 'landscape',
    margins: { top: 40, bottom: 50, left: 40, right: 40 },
    bufferPages: true,
    info: {
      Title: `UR-CST Student Housing – ${table.title} ${reference}`,
      Author: 'UR-CST Student Housing Platform',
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

  // ----- Letterhead: the university on the left, the platform on the right -----
  const top = 34;
  const logoSize = 64;
  const emblemWidth = drawUniversityLogo(doc, left, top, logoSize);
  doc
    .fillColor(UR_BLUE)
    .font('Helvetica-Bold')
    .fontSize(14)
    .text('UNIVERSITY OF RWANDA', left + emblemWidth + 12, top + 14, { width: width / 2 });
  doc
    .font('Helvetica')
    .fontSize(10.5)
    .fillColor(MUTED)
    .text('College of Science and Technology', left + emblemWidth + 12, doc.y + 2, {
      width: width / 2,
    });

  const platformSize = 44;
  const platformX = left + width - platformSize;
  drawLogo(doc, platformX, top + (logoSize - platformSize) / 2, platformSize);
  doc
    .fillColor(DARK)
    .font('Helvetica-Bold')
    .fontSize(13)
    .text('UR-CST Student Housing', left, top + 16, {
      width: width - platformSize - 12,
      align: 'right',
    });
  doc
    .font('Helvetica')
    .fontSize(10)
    .fillColor(MUTED)
    .text('Student accommodation platform', left, doc.y + 2, {
      width: width - platformSize - 12,
      align: 'right',
    });

  const ruleY = top + logoSize + 12;
  doc
    .moveTo(left, ruleY)
    .lineTo(left + width, ruleY)
    .lineWidth(1.5)
    .stroke(BLUE);

  // ----- Title and the report's details -----
  doc.y = ruleY + 16;
  // The title holds every choice, such as "Year 1 students who rent in Nyamirambo".
  doc.fillColor(DARK).font('Helvetica-Bold').fontSize(18);
  // Wrapped at spaces only, so a year such as "2026–2027" never splits across lines.
  const lines: string[] = [];
  for (const word of table.title.split(' ')) {
    const line = lines.length ? `${lines.at(-1)} ${word}` : word;
    if (lines.length && doc.widthOfString(line) <= width) lines[lines.length - 1] = line;
    else lines.push(word);
  }
  for (const line of lines) {
    doc.text(line, left, doc.y, { width, align: 'center', lineBreak: false });
  }
  doc.moveDown(0.3);
  const shown = table.rows.length;
  doc
    .font('Helvetica')
    .fontSize(11)
    .fillColor(MUTED)
    .text(
      `Period: ${periodLine(report)}   ·   ${
        shown < table.total
          ? `${n(table.total)} ${table.noun} found; the first ${n(shown)} are listed`
          : `${n(table.total)} ${table.noun} found`
      }   ·   Reference: ${reference}`,
      left,
      doc.y,
      { width, align: 'center' },
    );
  doc.moveDown(0.8);

  // ----- The table -----
  const columns = table.widths.map((share) => share * width);
  const padding = 5;
  const size = 9.5;
  const cellText = (value: string | number | null, index: number) =>
    value === null
      ? '–'
      : typeof value === 'number'
        ? index === table.headers.length - 1 && table.headers[index]!.startsWith('Rent')
          ? rwf(value)
          : n(value)
        : value;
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
  const draw = (cells: string[], header: boolean, shade: boolean) => {
    const height = rowHeight(cells, header);
    if (doc.y + height > bottom()) {
      doc.addPage();
      if (!header) draw(table.headers, true, false);
    }
    const y = doc.y;
    if (header) doc.rect(left, y, width, height).fill(BLUE);
    else if (shade) doc.rect(left, y, width, height).fill('#f1f5f9');
    let x = left;
    cells.forEach((cell, index) => {
      doc
        .fillColor(header ? '#ffffff' : DARK)
        .font(header ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(size)
        .text(cell, x + padding, y + padding, {
          width: columns[index]! - padding * 2,
          align: index >= table.numbersFrom ? 'right' : 'left',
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
  draw(table.headers, true, false);
  table.rows.forEach((row, index) =>
    draw(
      row.map((value, column) => cellText(value, column)),
      false,
      index % 2 === 1,
    ),
  );
  if (table.rows.length === 0) {
    doc
      .font('Helvetica')
      .fontSize(11)
      .fillColor(MUTED)
      .text(`No ${table.noun} match these choices.`, left + padding, doc.y + 8, { width });
  }

  // ----- Who exported it, and where to sign -----
  const generated = new Date(report.generatedAt).toLocaleString('en-GB', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Africa/Kigali',
  });
  const boxWidth = 300;
  const boxHeight = 150;
  if (doc.y + 30 + boxHeight > bottom()) doc.addPage();
  const boxX = left + width - boxWidth;
  const boxY = doc.y + 24;
  doc
    .fillColor(DARK)
    .font('Helvetica-Bold')
    .fontSize(11)
    .text('Exported by', boxX, boxY, { width: boxWidth });
  const fact = (label: string, value: string) => {
    doc
      .font('Helvetica')
      .fontSize(10)
      .fillColor(MUTED)
      .text(`${label}: `, boxX, doc.y + 3, { width: boxWidth, continued: true })
      .fillColor(DARK)
      .text(value);
  };
  fact('Name', exporter.name);
  fact('Role', exporter.role);
  fact('Email', exporter.email);
  fact('Date and time', generated);
  const signY = doc.y + 34;
  doc
    .moveTo(boxX + 60, signY)
    .lineTo(boxX + boxWidth, signY)
    .lineWidth(0.8)
    .stroke(DARK);
  doc
    .font('Helvetica')
    .fontSize(10)
    .fillColor(MUTED)
    .text('Signature:', boxX, signY - 11, { width: 60, lineBreak: false });

  // ----- Footer on every page -----
  const range = doc.bufferedPageRange();
  for (let index = 0; index < range.count; index += 1) {
    doc.switchToPage(index);
    doc.page.margins.bottom = 0;
    const y = doc.page.height - 32;
    doc.font('Helvetica').fontSize(8.5).fillColor(MUTED);
    doc.text(`${reference} · Generated ${generated}`, left, y, {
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
