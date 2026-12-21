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
 * 3. Click Deploy -> Manage deployments -> Edit (or New deployment) -> Web app:
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 4. Copy the Web App URL (ending in /exec) into .env (GOOGLE_SCRIPT_URL).
 */

const SHEET_NAME = 'Sale A/C';
// Optional secret token. If non-empty, set matching GOOGLE_SCRIPT_TOKEN in .env.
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

const SHORT_MONTHS_ = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Payment Dashboard')
    .addItem('Setup Sale A/C Headers', 'setupSheetHeaders')
    .addToUi();
}

function getTargetSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return (
    ss.getSheetByName(SHEET_NAME) ||
    ss.getSheetByName('Sheet1') ||
    ss.getActiveSheet()
  );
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

function findCol_(headers, aliases) {
  for (let i = 0; i < aliases.length; i++) {
    const idx = headers.indexOf(aliases[i]);
    if (idx !== -1) return idx;
  }
  return -1;
}

function pad2_(n) {
  return n < 10 ? '0' + n : String(n);
}

function formatDateValue_(val, tz) {
  if (val === null || val === undefined || val === '') return '';
  if (val instanceof Date && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, tz, 'yyyy-MM-dd');
  }
  const str = String(val).trim();
  if (!str || str === '-' || str === '—') return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;

  const monMatch = str.match(/^(\d{1,2})[\s-/]+([A-Za-z]{3})[\s-/]+(\d{2,4})$/);
  if (monMatch) {
    const d = Number(monMatch[1]);
    const m = SHORT_MONTHS_[monMatch[2].toLowerCase()];
    let y = Number(monMatch[3]);
    if (y < 100) y += 2000;
    if (d && m && y) {
      return y + '-' + pad2_(m) + '-' + pad2_(d);
    }
  }

  const slashMatch = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (slashMatch) {
    const d = Number(slashMatch[1]);
    const m = Number(slashMatch[2]);
    let y = Number(slashMatch[3]);
    if (y < 100) y += 2000;
    if (d >= 1 && d <= 31 && m >= 1 && m <= 12) {
      return y + '-' + pad2_(m) + '-' + pad2_(d);
    }
  }

  return str;
}

function cleanNumber_(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') return isFinite(val) ? val : null;
  const cleaned = String(val).replace(/[₹,\s]/g, '').trim();
  if (!cleaned || cleaned === '-' || cleaned === '—') return null;
  const num = Number(cleaned);
  return isFinite(num) ? num : null;
}

function normalizeInvKey_(val) {
  const txt = String(val || '').trim().toLowerCase();
  if (!txt || txt === 'nan' || txt === 'pending ref') {
    return '__pending__';
  }
  return txt;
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

      const rawDueDays = pick(row, ['DUE DAYS', 'AGING']);
      const dueDaysNum = cleanNumber_(rawDueDays);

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
        dueDays: dueDaysNum !== null ? dueDaysNum : 0,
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

function findInvoiceRow_(sheet, headers, tz, criteria) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return { rowNum: -1, error: 'Sheet has no data rows.' };

  const invCol = findCol_(headers, ['INVOICE NO', 'INVOICE NUMBER', 'INV NO']);
  if (invCol === -1) {
    return { rowNum: -1, error: 'INVOICE NO column not found in sheet.' };
  }
  const dateCol = findCol_(headers, ['DATE', 'INVOICE DATE']);
  const poCol = findCol_(headers, ['PO NUMBERS', 'PO NUMBER', 'PO NO']);
  const grossCol = findCol_(headers, ['GROSS VALUE', 'GROSS', 'TOTAL']);

  const targetInvKeys = [];
  if (criteria.invoiceNo !== undefined && criteria.invoiceNo !== null) {
    targetInvKeys.push(normalizeInvKey_(criteria.invoiceNo));
  }
  if (criteria.rawInvoiceNo !== undefined && criteria.rawInvoiceNo !== null) {
    const rawKey = normalizeInvKey_(criteria.rawInvoiceNo);
    if (targetInvKeys.indexOf(rawKey) === -1) targetInvKeys.push(rawKey);
  }

  const targetDate = formatDateValue_(criteria.date || '', tz);
  const targetPo = String(criteria.poNumber || '').trim().toLowerCase();
  const targetGross = cleanNumber_(criteria.grossValue);

  const lastCol = headers.length;
  const data = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();

  function rowMatchesInv(row) {
    const cellInv = normalizeInvKey_(row[invCol]);
    return targetInvKeys.indexOf(cellInv) !== -1;
  }

  // 1. Direct O(1) verified rowNumber lookup when provided
  const hintRow = Number(criteria.rowNumber);
  if (hintRow >= 2 && hintRow <= lastRow) {
    const hintData = data[hintRow - 2];
    if (rowMatchesInv(hintData)) {
      const hintDate = dateCol !== -1 ? formatDateValue_(hintData[dateCol], tz) : '';
      if (!targetDate || !hintDate || hintDate === targetDate) {
        return { rowNum: hintRow };
      }
    }
  }

  // 2. Scored scan with tie-breaking for Pending Ref / same-date rows
  let bestExactDateRow = -1;
  let uniqueInvMatchRow = -1;
  let uniqueInvMatchCount = 0;

  for (let i = 0; i < data.length; i++) {
    const row = data[i];
    if (!rowMatchesInv(row)) continue;

    const rowNum = i + 2;
    const cellDate = dateCol !== -1 ? formatDateValue_(row[dateCol], tz) : '';
    const dateMatches = !targetDate || !cellDate || cellDate === targetDate;

    if (dateMatches) {
      const cellPo = poCol !== -1 ? String(row[poCol] || '').trim().toLowerCase() : '';
      const cellGross = grossCol !== -1 ? cleanNumber_(row[grossCol]) : null;
      const poMatches = targetPo && cellPo && cellPo === targetPo;
      const grossMatches =
        targetGross !== null && cellGross !== null && Math.abs(cellGross - targetGross) <= 0.5;

      if (poMatches && grossMatches) {
        return { rowNum: rowNum };
      }
      if ((poMatches || grossMatches) && bestExactDateRow === -1) {
        bestExactDateRow = rowNum;
      } else if (bestExactDateRow === -1) {
        bestExactDateRow = rowNum;
      }
    }

    uniqueInvMatchRow = rowNum;
    uniqueInvMatchCount += 1;
  }

  if (bestExactDateRow !== -1) {
    return { rowNum: bestExactDateRow };
  }

  const hasNonPendingKey = targetInvKeys.some(function (k) {
    return k !== '__pending__' && k !== '';
  });
  if (hasNonPendingKey && uniqueInvMatchCount === 1) {
    return { rowNum: uniqueInvMatchRow };
  }

  return { rowNum: -1, error: 'Matching invoice row not found in Google Sheet.' };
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
    const tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone() || 'Asia/Kolkata';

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
      const lastRow = sheet.getLastRow();
      const lastCol = Math.max(HEADERS.length, sheet.getLastColumn());
      if (lastRow < 2) {
        if (body.row) {
          if (lastRow === 0) setupSheetHeaders();
          sheet.appendRow(rowObjectToArray_(body.row));
          return jsonOut_({
            ok: true,
            action: 'updateStatus',
            upserted: true,
            updatedRow: sheet.getLastRow(),
          });
        }
        return jsonOut_({ ok: false, error: 'Sheet has no data rows to update.' });
      }

      const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(normalizeHeader_);
      const found = findInvoiceRow_(sheet, headers, tz, {
        rowNumber: body.rowNumber,
        invoiceNo: body.invoiceNo,
        rawInvoiceNo: body.rawInvoiceNo,
        date: body.date,
        poNumber: body.poNumber,
        grossValue: body.grossValue,
      });

      if (found.rowNum === -1) {
        if (body.row) {
          sheet.appendRow(rowObjectToArray_(body.row));
          return jsonOut_({
            ok: true,
            action: 'updateStatus',
            upserted: true,
            updatedRow: sheet.getLastRow(),
          });
        }
        return jsonOut_({ ok: false, error: found.error });
      }

      const recCol = findCol_(headers, ['PAYMENT RECEIVED', 'RECEIVED']);
      const recDateCol = findCol_(headers, ['PAYMENT RECEIVED DATE', 'RECEIVED DATE']);
      const dueCol = findCol_(headers, ['DUE OR NOT DUE', 'DUE/NOT DUE', 'STATUS']);
      const daysCol = findCol_(headers, ['DUE DAYS', 'AGING']);
      const rowNum = found.rowNum;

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

    if (action === 'updateInvoice') {
      const lastRow = sheet.getLastRow();
      const lastCol = Math.max(HEADERS.length, sheet.getLastColumn());
      const rowPayload = body.row || {};
      if (lastRow < 2) {
        if (lastRow === 0) setupSheetHeaders();
        sheet.appendRow(rowObjectToArray_(rowPayload));
        return jsonOut_({
          ok: true,
          action: 'updateInvoice',
          upserted: true,
          updatedRow: sheet.getLastRow(),
        });
      }

      const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(normalizeHeader_);
      const found = findInvoiceRow_(sheet, headers, tz, {
        rowNumber: body.rowNumber,
        invoiceNo: body.oldInvoiceNo || rowPayload.invoiceNo,
        rawInvoiceNo: body.oldRawInvoiceNo || rowPayload.invoiceNo,
        date: body.oldDate || rowPayload.date,
        poNumber: body.oldPoNumber || rowPayload.poNumber,
        grossValue: body.oldGrossValue !== undefined ? body.oldGrossValue : rowPayload.grossValue,
      });

      if (found.rowNum === -1) {
        sheet.appendRow(rowObjectToArray_(rowPayload));
        return jsonOut_({
          ok: true,
          action: 'updateInvoice',
          upserted: true,
          updatedRow: sheet.getLastRow(),
        });
      }

      const rowValues = rowObjectToArray_(rowPayload);
      sheet.getRange(found.rowNum, 1, 1, HEADERS.length).setValues([rowValues]);
      return jsonOut_({
        ok: true,
        action: 'updateInvoice',
        updatedRow: found.rowNum,
      });
    }

    if (action === 'deleteInvoice') {
      const lastRow = sheet.getLastRow();
      const lastCol = Math.max(HEADERS.length, sheet.getLastColumn());
      if (lastRow < 2) {
        return jsonOut_({ ok: false, error: 'Sheet has no data rows to delete.' });
      }

      const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(normalizeHeader_);
      const found = findInvoiceRow_(sheet, headers, tz, {
        rowNumber: body.rowNumber,
        invoiceNo: body.invoiceNo,
        rawInvoiceNo: body.rawInvoiceNo,
        date: body.date,
        poNumber: body.poNumber,
        grossValue: body.grossValue,
      });

      if (found.rowNum === -1) {
        return jsonOut_({ ok: false, error: found.error });
      }

      sheet.deleteRow(found.rowNum);
      return jsonOut_({
        ok: true,
        action: 'deleteInvoice',
        deletedRow: found.rowNum,
      });
    }

    return jsonOut_({ ok: false, error: 'Unknown action: ' + action });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}
