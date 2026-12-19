/**
 * Payment Dashboard — Google Sheets Apps Script Connector
 * ------------------------------------------------------------------
 * Columns (17):
 * DATE | COMPANY NAME | PO NUMBERS | PO DATE | QTY | GROSS VALUE |
 * BASIC VALUE | TDS @0.10% | CGST | SGST | IGST | INVOICE NO |
 * PAYMENT DUE | PAYMENT RECEIVED | PAYMENT RECEIVED DATE |
 * DUE OR NOT DUE | DUE DAYS
 *
 * Setup steps:
 * 1. Open your Google Sheet -> Extensions -> Apps Script.
 * 2. Paste this entire file into Code.gs and Save.
 * 3. Click Deploy -> New deployment -> Web app:
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 4. Copy the Web App URL (ending in /exec) into Dashboard -> Settings -> Google Sheet.
 */

const SHEET_NAME = 'Sale A/C';
// Optional secret token. If non-empty, enter the same token in Dashboard Settings.
const API_TOKEN = '';

const HEADERS = [
  'DATE',
  'COMPANY NAME',
  'PO NUMBERS',
  'PO DATE',
  'QTY',
  'GROSS VALUE',
  'BASIC VALUE',
  'TDS @0.10%',
  'CGST',
  'SGST',
  'IGST',
  'INVOICE NO',
  'PAYMENT DUE',
  'PAYMENT RECEIVED',
  'PAYMENT RECEIVED DATE',
  'DUE OR NOT DUE',
  'DUE DAYS',
];

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Payment Dashboard')
    .addItem('Setup Sale A/C Headers', 'setupSheetHeaders')
    .addToUi();
}

function getTargetSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return ss.getSheetByName(SHEET_NAME) || ss.getActiveSheet();
}

function setupSheetHeaders() {
  const sheet = getTargetSheet_();
  const range = sheet.getRange(1, 1, 1, HEADERS.length);
  range.setValues([HEADERS]);
  range
    .setBackground('#212849')
    .setFontColor('#ffffff')
    .setFontWeight('bold')
    .setHorizontalAlignment('left');
  sheet.setFrozenRows(1);
  if (!sheet.getFilter()) {
    sheet.getRange(1, 1, Math.max(1, sheet.getLastRow()), HEADERS.length).createFilter();
  }
  sheet.autoResizeColumns(1, HEADERS.length);
}

function checkToken_(provided) {
  if (!API_TOKEN) return true;
  return String(provided || '').trim() === API_TOKEN;
}

function jsonOut_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON,
  );
}

function normalizeHeader_(name) {
  return String(name || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ');
}

function formatDateValue_(val, tz) {
  if (val === null || val === undefined || val === '') return '';
  if (val instanceof Date && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, tz, 'yyyy-MM-dd');
  }
  return String(val).trim();
}

function cleanNumber_(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') return isFinite(val) ? val : null;
  const cleaned = String(val).replace(/[₹,\s]/g, '').trim();
  if (!cleaned || cleaned === '-' || cleaned === '—') return null;
  const num = Number(cleaned);
  return isFinite(num) ? num : null;
}

function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    if (!checkToken_(params.token)) {
      return jsonOut_({ ok: false, error: 'Unauthorized: invalid API token.' });
    }

    const sheet = getTargetSheet_();
    const tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone() || 'Asia/Kolkata';
    const lastRow = sheet.getLastRow();
    const lastCol = sheet.getLastColumn();

    if (params.action === 'ping') {
      return jsonOut_({
        ok: true,
        sheetName: sheet.getName(),
        rowCount: Math.max(0, lastRow - 1),
      });
    }

    if (lastRow < 2 || lastCol < 1) {
      return jsonOut_({
        ok: true,
        sheetName: sheet.getName(),
        syncedAt: new Date().toISOString(),
        count: 0,
        rows: [],
      });
    }

    const values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
    const rawHeaders = values[0].map(normalizeHeader_);
    const colIdx = {};
    for (let c = 0; c < rawHeaders.length; c++) {
      if (rawHeaders[c]) colIdx[rawHeaders[c]] = c;
    }

    function pick(row, aliases) {
      for (let i = 0; i < aliases.length; i++) {
        const idx = colIdx[aliases[i]];
        if (idx !== undefined) return row[idx];
      }
      return '';
    }

    const rows = [];
    for (let r = 1; r < values.length; r++) {
      const row = values[r];
      const dateStr = formatDateValue_(pick(row, ['DATE', 'INVOICE DATE']), tz);
      const company = String(pick(row, ['COMPANY NAME', 'COMPANY', 'CLIENT']) || '').trim();
      const invoiceNo = String(pick(row, ['INVOICE NO', 'INVOICE NUMBER', 'INV NO']) || '').trim();
      const gross = cleanNumber_(pick(row, ['GROSS VALUE', 'GROSS', 'TOTAL']));
      if (!dateStr && !company && !invoiceNo && gross === null) continue;

      rows.push({
        rowNumber: r + 1,
        date: dateStr,
        companyName: company,
        poNumber: String(pick(row, ['PO NUMBERS', 'PO NUMBER', 'PO NO']) || '').trim(),
        poDate: formatDateValue_(pick(row, ['PO DATE']), tz),
        qty: cleanNumber_(pick(row, ['QTY', 'QUANTITY'])),
        grossValue: gross || 0,
        basicValue: cleanNumber_(pick(row, ['BASIC VALUE', 'BASIC'])),
        tds: cleanNumber_(pick(row, ['TDS @0.10%', 'TDS', 'TDS 0.10%'])),
        cgst: cleanNumber_(pick(row, ['CGST'])),
        sgst: cleanNumber_(pick(row, ['SGST'])),
        igst: cleanNumber_(pick(row, ['IGST'])),
        invoiceNo: invoiceNo,
        paymentDue: cleanNumber_(pick(row, ['PAYMENT DUE', 'NET DUE'])) || 0,
        paymentReceived: cleanNumber_(pick(row, ['PAYMENT RECEIVED', 'RECEIVED'])),
        paymentReceivedDate: formatDateValue_(
          pick(row, ['PAYMENT RECEIVED DATE', 'RECEIVED DATE']),
          tz,
        ),
        dueOrNotDue: String(
          pick(row, ['DUE OR NOT DUE', 'DUE/NOT DUE', 'STATUS']) || '',
        ).trim(),
        dueDays: cleanNumber_(pick(row, ['DUE DAYS', 'AGING'])) || 0,
      });
    }

    return jsonOut_({
      ok: true,
      sheetName: sheet.getName(),
      syncedAt: new Date().toISOString(),
      count: rows.length,
      rows: rows,
    });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function rowObjectToArray_(obj) {
  return [
    obj.date || '',
    obj.companyName || '',
    obj.poNumber || '',
    obj.poDate || '',
    obj.qty === null || obj.qty === undefined ? '' : obj.qty,
    obj.grossValue === null || obj.grossValue === undefined ? '' : obj.grossValue,
    obj.basicValue === null || obj.basicValue === undefined ? '' : obj.basicValue,
    obj.tds === null || obj.tds === undefined ? '' : obj.tds,
    obj.cgst === null || obj.cgst === undefined ? '' : obj.cgst,
    obj.sgst === null || obj.sgst === undefined ? '' : obj.sgst,
    obj.igst === null || obj.igst === undefined ? '' : obj.igst,
    obj.invoiceNo || '',
    obj.paymentDue === null || obj.paymentDue === undefined ? '' : obj.paymentDue,
    obj.paymentReceived === null || obj.paymentReceived === undefined ? '' : obj.paymentReceived,
    obj.paymentReceivedDate || '',
    obj.dueOrNotDue || '',
    obj.dueDays === null || obj.dueDays === undefined ? 0 : obj.dueDays,
  ];
}

function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) || '{}';
    const body = JSON.parse(raw);

    if (!checkToken_(body.token)) {
      return jsonOut_({ ok: false, error: 'Unauthorized: invalid API token.' });
    }

    const sheet = getTargetSheet_();
    const action = body.action || 'appendInvoice';

    if (action === 'syncAll') {
      const incoming = Array.isArray(body.rows) ? body.rows : [];
      const matrix = [HEADERS].concat(incoming.map(rowObjectToArray_));
      sheet.clearContents();
      sheet.getRange(1, 1, matrix.length, HEADERS.length).setValues(matrix);
      setupSheetHeaders();
      return jsonOut_({
        ok: true,
        action: 'syncAll',
        sheetName: sheet.getName(),
        written: incoming.length,
        syncedAt: new Date().toISOString(),
      });
    }

    if (action === 'appendInvoice') {
      if (sheet.getLastRow() === 0) {
        setupSheetHeaders();
      }
      const rowValues = rowObjectToArray_(body.row || {});
      sheet.appendRow(rowValues);
      return jsonOut_({
        ok: true,
        action: 'appendInvoice',
        sheetName: sheet.getName(),
        rowNumber: sheet.getLastRow(),
      });
    }

    if (action === 'updateStatus') {
      const targetInvNo = String(body.invoiceNo || '').trim().toLowerCase();
      const targetDate = String(body.date || '').trim();
      const lastRow = sheet.getLastRow();
      const lastCol = Math.max(HEADERS.length, sheet.getLastColumn());
      if (lastRow < 2) {
        return jsonOut_({ ok: false, error: 'Sheet has no data rows to update.' });
      }

      const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(normalizeHeader_);
      const tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone() || 'Asia/Kolkata';
      const invCol = headers.indexOf('INVOICE NO');
      const dateCol = headers.indexOf('DATE');
      const recCol = headers.indexOf('PAYMENT RECEIVED');
      const recDateCol = headers.indexOf('PAYMENT RECEIVED DATE');
      const dueCol = headers.indexOf('DUE OR NOT DUE');
      const daysCol = headers.indexOf('DUE DAYS');

      if (invCol === -1) {
        return jsonOut_({ ok: false, error: 'INVOICE NO column not found in sheet.' });
      }

      const data = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
      for (let i = 0; i < data.length; i++) {
        const cellInv = String(data[i][invCol] || '').trim().toLowerCase();
        const cellDate = dateCol !== -1 ? formatDateValue_(data[i][dateCol], tz) : '';
        if (cellInv === targetInvNo && (!targetDate || !cellDate || cellDate === targetDate)) {
          const rowNum = i + 2;
          if (recCol !== -1) {
            sheet
              .getRange(rowNum, recCol + 1)
              .setValue(body.paymentReceived === null || body.paymentReceived === undefined ? '' : body.paymentReceived);
          }
          if (recDateCol !== -1) {
            sheet.getRange(rowNum, recDateCol + 1).setValue(body.paymentReceivedDate || '');
          }
          if (dueCol !== -1) {
            sheet.getRange(rowNum, dueCol + 1).setValue(body.dueOrNotDue || '');
          }
          if (daysCol !== -1 && body.dueDays !== undefined) {
            sheet.getRange(rowNum, daysCol + 1).setValue(body.dueDays);
          }
          return jsonOut_({
            ok: true,
            action: 'updateStatus',
            updatedRow: rowNum,
          });
        }
      }

      return jsonOut_({
        ok: false,
        error: 'Matching invoice row not found in Google Sheet.',
      });
    }

    if (action === 'updateInvoice') {
      const targetInvNo = String(body.oldInvoiceNo || (body.row && body.row.invoiceNo) || '')
        .trim()
        .toLowerCase();
      const targetDate = String(body.oldDate || (body.row && body.row.date) || '').trim();
      const lastRow = sheet.getLastRow();
      const lastCol = Math.max(HEADERS.length, sheet.getLastColumn());
      if (lastRow < 2) {
        return jsonOut_({ ok: false, error: 'Sheet has no data rows to update.' });
      }

      const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(normalizeHeader_);
      const tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone() || 'Asia/Kolkata';
      const invCol = headers.indexOf('INVOICE NO');
      const dateCol = headers.indexOf('DATE');
      if (invCol === -1) {
        return jsonOut_({ ok: false, error: 'INVOICE NO column not found in sheet.' });
      }

      const data = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
      for (let i = 0; i < data.length; i++) {
        const cellInv = String(data[i][invCol] || '').trim().toLowerCase();
        const cellDate = dateCol !== -1 ? formatDateValue_(data[i][dateCol], tz) : '';
        if (cellInv === targetInvNo && (!targetDate || !cellDate || cellDate === targetDate)) {
          const rowNum = i + 2;
          const rowValues = rowObjectToArray_(body.row || {});
          sheet.getRange(rowNum, 1, 1, HEADERS.length).setValues([rowValues]);
          return jsonOut_({
            ok: true,
            action: 'updateInvoice',
            updatedRow: rowNum,
          });
        }
      }

      return jsonOut_({
        ok: false,
        error: 'Matching invoice row not found in Google Sheet.',
      });
    }

    if (action === 'deleteInvoice') {
      const targetInvNo = String(body.invoiceNo || '').trim().toLowerCase();
      const targetDate = String(body.date || '').trim();
      const lastRow = sheet.getLastRow();
      const lastCol = Math.max(HEADERS.length, sheet.getLastColumn());
      if (lastRow < 2) {
        return jsonOut_({ ok: false, error: 'Sheet has no data rows to delete.' });
      }

      const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(normalizeHeader_);
      const tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone() || 'Asia/Kolkata';
      const invCol = headers.indexOf('INVOICE NO');
      const dateCol = headers.indexOf('DATE');
      if (invCol === -1) {
        return jsonOut_({ ok: false, error: 'INVOICE NO column not found in sheet.' });
      }

      const data = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
      for (let i = 0; i < data.length; i++) {
        const cellInv = String(data[i][invCol] || '').trim().toLowerCase();
        const cellDate = dateCol !== -1 ? formatDateValue_(data[i][dateCol], tz) : '';
        if (cellInv === targetInvNo && (!targetDate || !cellDate || cellDate === targetDate)) {
          const rowNum = i + 2;
          sheet.deleteRow(rowNum);
          return jsonOut_({
            ok: true,
            action: 'deleteInvoice',
            deletedRow: rowNum,
          });
        }
      }

      return jsonOut_({
        ok: false,
        error: 'Matching invoice row not found in Google Sheet.',
      });
    }

    return jsonOut_({ ok: false, error: 'Unknown action: ' + action });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}
