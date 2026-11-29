import ExcelJS from 'exceljs';
import Papa from 'papaparse';
import yauzl from 'yauzl';
import { extname } from 'node:path';
import { assert, AppError, fingerprint, money, record, validateJournal } from './accounting.js';

export const IMPORT_FIELDS = [
  'date',
  'reference',
  'accountCode',
  'debit',
  'credit',
  'description',
  'cashFlowCategory',
  'counterpartyEntityId',
];
export const REQUIRED_FIELDS = [
  'date',
  'reference',
  'accountCode',
  'debit',
  'credit',
  'cashFlowCategory',
];

async function checkZip(buffer) {
  await new Promise((resolve, reject) => {
    yauzl.fromBuffer(buffer, { lazyEntries: true }, (error, zip) => {
      if (error) return reject(new AppError(400, 'The XLSX file is not a valid ZIP workbook.'));
      let bytes = 0,
        actualBytes = 0,
        entries = 0,
        finished = false;
      const fail = (message) => {
        if (!finished) {
          finished = true;
          zip.close();
          reject(new AppError(400, message));
        }
      };
      zip.on('error', () => fail('Invalid or corrupted XLSX archive.'));
      zip.on('entry', (entry) => {
        bytes += entry.uncompressedSize;
        if (++entries > 1500 || bytes > 20 * 1024 * 1024)
          return fail('Workbook expands beyond the safe 20 MB processing limit.');
        if (/vbaProject\.bin$/i.test(entry.fileName) || entry.generalPurposeBitFlag & 1)
          return fail('Macros and encrypted workbooks are not supported.');
        // Stream every entry before ExcelJS sees it: do not trust ZIP metadata
        // alone when enforcing the expanded-size bound.
        zip.openReadStream(entry, (streamError, stream) => {
          if (streamError) return fail('Invalid or corrupted XLSX entry.');
          stream.on('data', (chunk) => {
            actualBytes += chunk.length;
            if (actualBytes > 20 * 1024 * 1024) {
              stream.destroy();
              fail('Workbook expands beyond the safe 20 MB processing limit.');
            }
          });
          stream.on('error', () => fail('Workbook entry size does not match its metadata.'));
          stream.on('end', () => {
            if (!finished) zip.readEntry();
          });
        });
      });
      zip.on('end', () => {
        if (!finished) {
          finished = true;
          resolve();
        }
      });
      zip.readEntry();
    });
  });
}

export async function readUpload(file) {
  assert(file, 400, 'Choose a CSV or XLSX file.');
  const extension = extname(file.originalname).toLowerCase();
  assert(
    ['.csv', '.xlsx'].includes(extension),
    400,
    'Only .csv and .xlsx files are supported. Legacy .xls files must be saved as .xlsx.',
  );
  let matrix;
  if (extension === '.csv') {
    assert(!file.buffer.includes(0), 400, 'CSV must be UTF-8 text, not a binary file.');
    let content;
    try {
      content = new TextDecoder('utf-8', { fatal: true }).decode(file.buffer);
    } catch {
      throw new AppError(400, 'CSV must use valid UTF-8 text encoding.');
    }
    const parsed = Papa.parse(content.replace(/^\uFEFF/, ''), {
      skipEmptyLines: 'greedy',
    });
    assert(!parsed.errors.length, 400, 'Unable to parse CSV. Check delimiters and quoted fields.');
    matrix = parsed.data;
  } else {
    await checkZip(file.buffer);
    const workbook = new ExcelJS.Workbook();
    try {
      await workbook.xlsx.load(file.buffer);
    } catch {
      throw new AppError(400, 'Unable to read the XLSX workbook.');
    }
    assert(workbook.worksheets.length === 1, 400, 'Use exactly one worksheet per import.');
    const sheet = workbook.worksheets[0];
    assert(
      sheet.rowCount <= 5001 && sheet.columnCount <= 30,
      400,
      'Maximum 5,000 data rows and 30 columns per import.',
    );
    matrix = [];
    sheet.eachRow((row) => {
      const values = [];
      for (let i = 1; i <= sheet.columnCount; i++) {
        const cell = row.getCell(i).value;
        assert(
          !cell || typeof cell !== 'object' || cell instanceof Date,
          400,
          'Formula, hyperlink, and rich-text cells are not supported. Paste plain values before importing.',
        );
        values.push(cell instanceof Date ? cell.toISOString().slice(0, 10) : String(cell ?? ''));
      }
      matrix.push(values);
    });
  }
  assert(
    matrix.length >= 2 && matrix.length <= 5001,
    400,
    'Provide a header and between 1 and 5,000 data rows.',
  );
  const headers = matrix[0].map((v) => String(v).trim());
  assert(
    headers.length <= 30 &&
      headers.every((h) => h && h.length <= 80) &&
      new Set(headers).size === headers.length,
    400,
    'Headers must be non-empty, unique, and at most 80 characters; maximum 30 columns.',
  );
  const rows = matrix.slice(1).map((values, index) => {
    assert(
      values.length <= headers.length && values.every((v) => String(v).length <= 1000),
      400,
      `Row ${index + 2} contains extra columns or an oversized value.`,
    );
    return Object.fromEntries(headers.map((header, i) => [header, String(values[i] ?? '').trim()]));
  });
  const mapping = Object.fromEntries(
    IMPORT_FIELDS.map((field) => [
      field,
      headers.find((h) => h.toLowerCase().replace(/[ _-]/g, '') === field.toLowerCase()) || '',
    ]),
  );
  return { headers, sourceRows: rows, mapping };
}

export function validateImport(draft, mapping, accounts, existingJournals, entities) {
  const errors = [];
  for (const field of REQUIRED_FIELDS)
    if (!mapping[field] || !draft.headers.includes(mapping[field]))
      errors.push({ row: 1, field, message: `Map a valid column to ${field}.` });
  const mapped = Object.values(mapping).filter(Boolean);
  if (new Set(mapped).size !== mapped.length)
    errors.push({ row: 1, field: 'mapping', message: 'A source column may only be mapped once.' });
  if (errors.length) return { errors, preview: [], journals: [] };
  const groups = new Map();
  const preview = draft.sourceRows.map((row, i) => {
    const value = Object.fromEntries(
      IMPORT_FIELDS.map((field) => [field, row[mapping[field]] || '']),
    );
    const key = `${value.date}|${value.reference}`;
    if (!groups.has(key))
      groups.set(key, {
        rows: [],
        journal: record({
          entityId: draft.entityId,
          date: value.date,
          reference: value.reference,
          description: value.description,
          cashFlowCategory: value.cashFlowCategory,
          source: 'import',
          importId: draft.id,
          createdBy: draft.createdBy,
          lines: [],
        }),
      });
    const group = groups.get(key);
    group.rows.push(i + 2);
    if (group.journal.cashFlowCategory !== value.cashFlowCategory)
      errors.push({
        row: i + 2,
        field: 'cashFlowCategory',
        message: 'All lines in a journal must use the same cash-flow category.',
      });
    group.journal.lines.push({
      accountCode: value.accountCode,
      debit: value.debit || '0',
      credit: value.credit || '0',
      counterpartyEntityId: value.counterpartyEntityId || null,
    });
    return { row: i + 2, ...value };
  });
  const journals = [],
    seen = new Set();
  for (const { journal, rows } of groups.values()) {
    if (journal.reference.length > 80 || journal.description.length > 500)
      errors.push({
        row: rows[0],
        field: 'reference',
        message: 'Reference is limited to 80 characters and description to 500.',
      });
    const issues = validateJournal(journal, accounts, entities);
    for (const message of issues) errors.push({ row: rows[0], field: 'journal', message });
    if (issues.length) continue;
    journal.lines = journal.lines.map((line) => ({
      ...line,
      debit: money(line.debit),
      credit: money(line.credit),
    }));
    journal.fingerprint = fingerprint(journal);
    const duplicate =
      seen.has(journal.fingerprint) ||
      existingJournals.some(
        (j) =>
          j.fingerprint === journal.fingerprint ||
          (j.date === journal.date && j.reference === journal.reference),
      );
    if (duplicate)
      errors.push({
        row: rows[0],
        field: 'duplicate',
        message: `Duplicate journal: ${journal.reference}. This entity already contains the same date/reference or transaction content.`,
      });
    seen.add(journal.fingerprint);
    journals.push(journal);
  }
  return { errors, preview, journals };
}
