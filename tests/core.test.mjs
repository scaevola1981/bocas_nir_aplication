import test from 'node:test';
import assert from 'node:assert/strict';
import module from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// Alias 'exceljs' to the pre-bundled dist file when supported (Node 22.15+/24+/26+)
// so tests run in ~1-2 seconds instead of traversing node_modules/exceljs/lib/.
if (typeof module.registerHooks === 'function') {
  const excelMinUrl = pathToFileURL(path.resolve('./node_modules/exceljs/dist/exceljs.min.js')).href;
  const jszipMinUrl = pathToFileURL(path.resolve('./node_modules/jszip/dist/jszip.min.js')).href;
  module.registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier === 'exceljs') {
        return { url: excelMinUrl, shortCircuit: true };
      }
      if (specifier === 'jszip') {
        return { url: jszipMinUrl, shortCircuit: true };
      }
      return nextResolve(specifier, context);
    }
  });
}

const { default: ExcelJS } = await import('exceljs');
const { default: JSZip } = await import('jszip');
const { cleanSupplierName, parseInvoiceXml } = await import('../src/services/xmlParser.js');
const { parseInvoiceZip } = await import('../src/services/zipParser.js');
const { parseRoNumber } = await import('../src/services/pdfParser.js');
const { applyConsumableRules } = await import('../src/services/consumablesStore.js');
const {
  analyzeExcelWorkbook,
  analyzeWorkbookInstance,
  checkInvoiceDuplicate,
  processInvoiceIntoExcel,
  getNirSheetContent,
  getNirTableBounds,
  repairAllWorkbookFormatting,
  auditWorkbookIntegrity,
  undoLastNir,
  rebuildNirSheetFromGestiune,
  sanitizeExcelText,
  cellToString
} = await import('../src/services/excelEngine.js');

function createSeedWorkbook() {
  const wb = new ExcelJS.Workbook();
  const g = wb.addWorksheet('Gestiune');
  g.getCell('F1').value = 'NOIEMBRIE';
  g.getCell('I1').value = '2026';

  const gHeaders = [
    'Denumire', 'Cod', 'NIR', 'UM',
    'SI_Cant', 'SI_Pret', 'SI_Val',
    'I_Cant', 'I_Pret', 'I_Val',
    'E_Cant', 'E_Pret', 'E_Val',
    'SF_Cant', 'SF_Pret', 'SF_Val'
  ];
  gHeaders.forEach((h, i) => {
    g.getRow(4).getCell(i + 1).value = h;
  });

  for (let r = 5; r <= 9; r++) {
    const row = g.getRow(r);
    row.getCell(1).value = `Produs vechi ${r - 4}`;
    row.getCell(2).value = String(17800 + r - 4);
    row.getCell(3).value = '261114';
    row.getCell(4).value = 'BUC.';
    row.getCell(7).value = 0;
    row.getCell(8).value = 1;
    row.getCell(9).value = 10;
    row.getCell(10).value = { formula: `H${r}*I${r}`, result: 10 };
    row.getCell(12).value = { formula: `I${r}`, result: 10 };
    row.getCell(13).value = { formula: `K${r}*L${r}`, result: 0 };
    row.getCell(14).value = { formula: `E${r}+H${r}-K${r}`, result: 1 };
    row.getCell(15).value = { formula: `I${r}`, result: 10 };
    row.getCell(16).value = { formula: `N${r}*O${r}`, result: 10 };
  }

  const totRow = g.getRow(12);
  totRow.getCell(1).value = 'TOTAL';
  totRow.getCell(7).value = { formula: 'SUM(G5:G11)', result: 0 };
  totRow.getCell(10).value = { formula: 'SUM(J5:J11)', result: 50 };
  totRow.getCell(13).value = { formula: 'SUM(M5:M11)', result: 0 };
  totRow.getCell(16).value = { formula: 'SUM(P5:P11)', result: 50 };
  g.getRow(14).getCell(1).value = 'Intocmit,';

  const nir14 = wb.addWorksheet('Nir 14');
  nir14.getCell('F7').value = 14;
  nir14.getCell('E9').value = 'FURNIZOR EXEMPLU';
  nir14.getCell('D11').value = 'FACT-014';
  nir14.getCell('F11').value = '01,11,2026';
  nir14.getCell('B14').value = 'Denumire produs';
  nir14.getCell('B15').value = 'Produs initial';
  nir14.getCell('D15').value = 1;
  nir14.getCell('E15').value = 50;
  nir14.getCell('F15').value = { formula: 'D15*E15', result: 50 };
  nir14.getCell('B37').value = 'TOTAL';
  nir14.getCell('F37').value = { formula: 'SUM(F15:F36)', result: 50 };
  nir14.getCell('F38').value = { formula: 'F37', result: 50 };

  return wb;
}

test('cleanSupplierName preserves words containing SC/SRL while stripping company suffixes', () => {
  assert.equal(cleanSupplierName('S.C. BOSCH ROMANIA S.R.L.'), 'BOSCH ROMANIA');
  assert.equal(cleanSupplierName('FISCHER FIXINGS SRL'), 'FISCHER FIXINGS');
  assert.equal(cleanSupplierName('SC CONSTRUCT BUCURESTI S.R.L.'), 'CONSTRUCT BUCURESTI');
  assert.equal(cleanSupplierName('ROMSTAL IMEX S.R.L'), 'ROMSTAL IMEX');
  assert.equal(cleanSupplierName(''), '');
});

test('parseInvoiceXml extracts mock UBL invoice metadata and line items accurately', () => {
  const mockXml = `<?xml version="1.0" encoding="UTF-8"?>
    <Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
             xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
             xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
      <cbc:ID>MOCK-2026-001</cbc:ID>
      <cbc:IssueDate>2026-11-15</cbc:IssueDate>
      <cac:AccountingSupplierParty>
        <cac:Party>
          <cac:PartyLegalEntity>
            <cbc:RegistrationName>S.C. BOSCH EXEMPLU S.R.L.</cbc:RegistrationName>
          </cac:PartyLegalEntity>
        </cac:Party>
      </cac:AccountingSupplierParty>
      <cac:InvoiceLine>
        <cbc:InvoicedQuantity unitCode="H87">5</cbc:InvoicedQuantity>
        <cbc:LineExtensionAmount currencyID="RON">500.00</cbc:LineExtensionAmount>
        <cac:Item><cbc:Name>Surubelnita test</cbc:Name></cac:Item>
        <cac:Price><cbc:PriceAmount currencyID="RON">100.00</cbc:PriceAmount></cac:Price>
      </cac:InvoiceLine>
      <cac:InvoiceLine>
        <cbc:InvoicedQuantity unitCode="MTR">12.5</cbc:InvoicedQuantity>
        <cbc:LineExtensionAmount currencyID="RON">250.00</cbc:LineExtensionAmount>
        <cac:Item><cbc:Name>Cablu exemplu</cbc:Name></cac:Item>
        <cac:Price><cbc:PriceAmount currencyID="RON">20.00</cbc:PriceAmount></cac:Price>
      </cac:InvoiceLine>
    </Invoice>`;

  const result = parseInvoiceXml(mockXml);
  assert.equal(result.supplierName, 'BOSCH EXEMPLU');
  assert.equal(result.invoiceNumber, 'MOCK-2026-001');
  assert.equal(result.invoiceDate, '15,11,2026');
  assert.equal(result.items.length, 2);
  assert.equal(result.items[0].um, 'BUC.');
  assert.equal(result.items[0].totalWithoutVat, 500);
  assert.equal(result.items[1].um, 'ML.');
  assert.equal(result.items[1].quantity, 12.5);
});

test('parseRoNumber handles Romanian and EU thousand/decimal separators', () => {
  assert.equal(parseRoNumber('1.226,30'), 1226.3);
  assert.equal(parseRoNumber('1,226.30'), 1226.3);
  assert.equal(parseRoNumber('1 226,30'), 1226.3);
  assert.equal(parseRoNumber('1.234.567,89'), 1234567.89);
  assert.equal(parseRoNumber('122.63'), 122.63);
  assert.equal(parseRoNumber('1.000'), 1);
  assert.equal(parseRoNumber(''), 0);
});

test('checkInvoiceDuplicate handles exact numbers, distinct numbers, and missing-number fallback', () => {
  const existing = [
    {
      sheetName: 'Nir 14',
      invoiceNumber: 'FACT-100',
      supplierName: 'FURNIZOR EXEMPLU SRL',
      invoiceDate: '01,11,2026',
      totalNir: 200,
      items: [{ name: 'Produs A', quantity: 2 }]
    },
    {
      sheetName: 'Nir 15',
      invoiceNumber: '',
      supplierName: 'FURNIZOR MANUAL SRL',
      invoiceDate: '02,11,2026',
      totalNir: 150,
      items: [{ name: 'Produs B', quantity: 3 }]
    }
  ];

  // Exact match by invoice number + supplier
  const dup1 = checkInvoiceDuplicate(existing, 'FACT-100', 'FURNIZOR EXEMPLU', [], 200, '01,11,2026');
  assert.equal(dup1.isDuplicate, true);
  assert.equal(dup1.matchReason, 'invoice_number');

  // Distinct invoice number with identical items MUST NOT be flagged as duplicate
  const dup2 = checkInvoiceDuplicate(
    existing,
    'FACT-101',
    'FURNIZOR EXEMPLU',
    [{ name: 'Produs A', quantity: 2 }],
    200,
    '01,11,2026'
  );
  assert.equal(dup2.isDuplicate, false);

  // Content fallback when existing sheet has no invoice number
  const dup3 = checkInvoiceDuplicate(
    existing,
    'FACT-200',
    'FURNIZOR MANUAL',
    [{ name: 'Produs B', quantity: 3 }],
    150,
    '02,11,2026'
  );
  assert.equal(dup3.isDuplicate, true);
  assert.equal(dup3.matchReason, 'content_fallback');
});

test('excelEngine handles NIR > 22 items, prevents duplication, cleans legacy sheets, and reuses logo media', async () => {
  const wb = createSeedWorkbook();

  // 1. NIR 15 (3 items)
  const res15 = await processInvoiceIntoExcel(wb, {
    supplierName: 'FURNIZOR EXEMPLU 15',
    invoiceNumber: 'FACT-015',
    invoiceDate: '02,11,2026',
    items: [
      { id: 1, name: 'Articol 15-1', um: 'BUC.', quantity: 1, unitPrice: 10, totalWithoutVat: 10, selected: true },
      { id: 2, name: 'Articol 15-2', um: 'BUC.', quantity: 2, unitPrice: 15, totalWithoutVat: 30, selected: true },
      { id: 3, name: 'Articol 15-3', um: 'BUC.', quantity: 1, unitPrice: 20, totalWithoutVat: 20, selected: true }
    ]
  });
  assert.equal(res15.nextNirNum, 15);
  const ws15 = wb.getWorksheet('Nir 15');
  assert.equal(ws15.getCell('B37').value, 'TOTAL');
  assert.equal(ws15.getCell('F37').value.formula, 'SUM(F15:F36)');
  assert.equal(ws15.getCell('F38').value.formula, "F37+'Nir 14'!F38");

  // 2. NIR 16 (26 items > 22)
  const items16 = Array.from({ length: 26 }, (_, i) => ({
    id: i + 1,
    name: `Articol NIR16 #${i + 1}`,
    um: 'BUC.',
    quantity: 2,
    unitPrice: 10 + i,
    totalWithoutVat: 2 * (10 + i),
    selected: true
  }));
  const expected16Total = items16.reduce((s, x) => s + x.totalWithoutVat, 0);
  const res16 = await processInvoiceIntoExcel(wb, {
    supplierName: 'FURNIZOR EXEMPLU 16',
    invoiceNumber: 'FACT-016',
    invoiceDate: '05,11,2026',
    items: items16
  });
  assert.equal(res16.nextNirNum, 16);
  const ws16 = wb.getWorksheet('Nir 16');
  for (let i = 0; i < 26; i++) {
    const r = 15 + i;
    assert.equal(ws16.getCell(`B${r}`).value, `Articol NIR16 #${i + 1}`);
    assert.equal(ws16.getCell(`F${r}`).value.formula, `D${r}*E${r}`);
  }
  assert.equal(ws16.getCell('A41').value, null);
  assert.equal(ws16.getCell('B41').value, 'TOTAL');
  assert.equal(ws16.getCell('F41').value.formula, 'SUM(F15:F40)');
  assert.equal(ws16.getCell('F41').value.result, expected16Total);
  assert.equal(ws16.getCell('B42').value, null);
  assert.equal(ws16.getCell('F42').value.formula, "F41+'Nir 15'!F38");

  // 3. NIR 17 (2 items) after NIR 16
  const res17 = await processInvoiceIntoExcel(wb, {
    supplierName: 'FURNIZOR EXEMPLU 17',
    invoiceNumber: 'FACT-017',
    invoiceDate: '06,11,2026',
    items: [
      { id: 1, name: 'Articol NIR17 #1', um: 'BUC.', quantity: 1, unitPrice: 100, totalWithoutVat: 100, selected: true },
      { id: 2, name: 'Articol NIR17 #2', um: 'BUC.', quantity: 3, unitPrice: 20, totalWithoutVat: 60, selected: true }
    ]
  });
  assert.equal(res17.nextNirNum, 17);
  const ws17 = wb.getWorksheet('Nir 17');
  assert.equal(ws17.getCell('B15').value, 'Articol NIR17 #1');
  assert.equal(ws17.getCell('B16').value, 'Articol NIR17 #2');
  assert.equal(ws17.getCell('A37').value, null);
  assert.equal(ws17.getCell('B37').value, 'TOTAL');
  assert.equal(ws17.getCell('F37').value.formula, 'SUM(F15:F36)');
  assert.equal(ws17.getCell('B38').value, null);
  assert.equal(ws17.getCell('F38').value.formula, "F37+'Nir 16'!F42");
  for (let r = 39; r <= 45; r++) {
    for (let c = 1; c <= 10; c++) {
      assert.equal(ws17.getRow(r).getCell(c).value, null, `NIR 17 R${r}C${c} should be null`);
    }
  }

  // Logo image MUST be reused across sheets (not duplicated)
  assert.equal(wb.media.length, 1, `Expected 1 embedded logo image, got ${wb.media.length}`);

  // 4. Synchronous analyzeWorkbookInstance matches round-trip analyzeExcelWorkbook
  const syncAnalysis = analyzeWorkbookInstance(wb);
  const buf = await wb.xlsx.writeBuffer();
  const re = await analyzeExcelWorkbook(buf);
  assert.equal(re.nirSheetsCount, syncAnalysis.nirSheetsCount);
  assert.equal(re.maxNirNum, 17);
  assert.equal(re.nextNirNum, 18);
  assert.equal(re.existingInvoices.find(i => i.nirNumber === 16)?.items.length, 26);
  assert.deepEqual(getNirTableBounds(re.workbook.getWorksheet('Nir 16')), {
    firstItemRow: 15, lastItemRow: 40, totalRow: 41, cumulatRow: 42
  });

  repairAllWorkbookFormatting(re.workbook);
  assert.equal(re.workbook.getWorksheet('Nir 16').getCell('B37').value, 'Articol NIR16 #23');
  assert.equal(re.workbook.getWorksheet('Nir 16').getCell('B41').value, 'TOTAL');
  assert.equal(getNirSheetContent(re.workbook, 'Nir 16').items.length, 26);
  assert.equal(getNirSheetContent(re.workbook, 'Nir 17').items.length, 2);

  // Check Gestiune integrity (5 original + 3 + 26 + 2 = 36 rows in 5..40, TOTAL@41)
  const reG = re.workbook.getWorksheet('Gestiune');
  let gestCount = 0;
  for (let r = 5; r <= 40; r++) {
    if (reG.getCell(`A${r}`).value) gestCount++;
  }
  assert.equal(gestCount, 36);
  assert.equal(reG.getCell('A41').value, 'TOTAL');
  assert.equal(reG.getCell('J41').formula || reG.getCell('J41').value?.formula, 'SUM(J5:J40)');

  // 5. Legacy contaminated NIR 18 cleanup
  const legacy18 = re.workbook.addWorksheet('Nir 18');
  legacy18.getCell('F7').value = 18;
  legacy18.getCell('E9').value = 'LEGACY EXEMPLU';
  legacy18.getCell('D11').value = 'FACT-018';
  legacy18.getCell('F11').value = '07,11,2026';
  legacy18.getCell('B15').value = 'Produs 18-1';
  legacy18.getCell('D15').value = 1;
  legacy18.getCell('E15').value = 99;
  legacy18.getCell('F15').value = { formula: 'D15*E15', result: 99 };
  legacy18.getCell('A37').value = 23;
  legacy18.getCell('B37').value = 'TOTAL';
  legacy18.getCell('D37').value = 2;
  legacy18.getCell('F37').value = { formula: 'SUM(F15:F36)', result: 99 };
  legacy18.getCell('G37').value = '10023';
  legacy18.getCell('B38').value = 'Stale #24';
  legacy18.getCell('F38').value = { formula: "F37+'Nir 17'!F38", result: 500 };
  legacy18.getCell('B39').value = 'Stale #25';
  legacy18.getCell('B40').value = 'Stale #26';

  repairAllWorkbookFormatting(re.workbook);
  assert.equal(legacy18.getCell('A37').value, null);
  assert.equal(legacy18.getCell('B37').value, 'TOTAL');
  assert.equal(legacy18.getCell('D37').value, null);
  assert.equal(legacy18.getCell('G37').value, null);
  assert.equal(legacy18.getCell('F37').value.formula, 'SUM(F15:F36)');
  assert.equal(legacy18.getCell('B38').value, null);
  assert.equal(legacy18.getCell('F38').value.formula, "F37+'Nir 17'!F38");
  assert.equal(legacy18.getCell('B39').value, null);
  assert.equal(legacy18.getCell('B40').value, null);
});

test('parseInvoiceZip extracts UBL invoice XML and ignores SPV signature XML', async () => {
  const zip = new JSZip();
  zip.file('semnatura_12345.xml', '<?xml version="1.0"?><ds:Signature xmlns:ds="http://www.w3.org/2000/09/xmldsig#"></ds:Signature>');
  zip.file(
    '12345.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
    <Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
             xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
             xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
      <cbc:ID>ZIP-9001</cbc:ID>
      <cbc:IssueDate>2026-12-10</cbc:IssueDate>
      <cac:AccountingSupplierParty>
        <cac:Party><cac:PartyName><cbc:Name>S.C. FISCHER EXEMPLU S.R.L.</cbc:Name></cac:PartyName></cac:Party>
      </cac:AccountingSupplierParty>
      <cac:LegalMonetaryTotal>
        <cbc:TaxExclusiveAmount currencyID="RON">300.00</cbc:TaxExclusiveAmount>
      </cac:LegalMonetaryTotal>
      <cac:InvoiceLine>
        <cbc:InvoicedQuantity unitCode="H87">3</cbc:InvoicedQuantity>
        <cbc:LineExtensionAmount currencyID="RON">300.00</cbc:LineExtensionAmount>
        <cac:Item><cbc:Name>Diblu test</cbc:Name></cac:Item>
        <cac:Price><cbc:PriceAmount currencyID="RON">100.00</cbc:PriceAmount></cac:Price>
      </cac:InvoiceLine>
    </Invoice>`
  );
  const buffer = await zip.generateAsync({ type: 'uint8array' });
  const invoices = await parseInvoiceZip(buffer, 'spv_export.zip');
  assert.equal(invoices.length, 1);
  assert.equal(invoices[0].supplierName, 'FISCHER EXEMPLU');
  assert.equal(invoices[0].invoiceNumber, 'ZIP-9001');
  assert.equal(invoices[0].totalInvoice, 300);
  assert.equal(invoices[0].sourceFormat, 'SPV ZIP (XML)');
});

test('applyConsumableRules auto-excludes matching consumables case- and diacritic-insensitively', () => {
  const items = [
    { id: 1, name: 'Teava cupru 18mm', selected: true },
    { id: 2, name: 'Pungă transport biodegradabilă', selected: true },
    { id: 3, name: 'Taxă verde DEEE', selected: true }
  ];
  const processed = applyConsumableRules(items, ['PUNGA', 'TAXA VERDE']);
  assert.equal(processed[0].selected, true);
  assert.equal(processed[0].autoExcluded, false);
  assert.equal(processed[1].selected, false);
  assert.equal(processed[1].autoExcluded, true);
  assert.equal(processed[2].selected, false);
  assert.equal(processed[2].autoExcluded, true);
});

test('auditWorkbookIntegrity verifies clean workbooks and catches mismatches/duplicates/overflow', async () => {
  const wb = createSeedWorkbook();
  await processInvoiceIntoExcel(wb, {
    supplierName: 'FURNIZOR EXEMPLU 15',
    invoiceNumber: 'FACT-015',
    invoiceDate: '02,11,2026',
    items: [
      { id: 1, name: 'Articol A', um: 'BUC.', quantity: 2, unitPrice: 50, totalWithoutVat: 100, selected: true }
    ]
  });

  const cleanAudit = auditWorkbookIntegrity(wb);
  assert.equal(cleanAudit.ok, true);
  assert.equal(cleanAudit.issues.length, 0);
  assert.equal(cleanAudit.totalNirs, 2);
  assert.equal(cleanAudit.totalGestiuneProducts, 6);

  // Introduce mismatch in NIR 15 total + duplicate product code in Gestiune + stale row below TOTAL
  const ws15 = wb.getWorksheet('Nir 15');
  ws15.getCell('F15').value = { formula: 'D15*E15', result: 250 };
  ws15.getCell('B39').value = 'Stale row';
  const g = wb.getWorksheet('Gestiune');
  g.getCell('B10').value = '17801'; // duplicate of row 5

  const badAudit = auditWorkbookIntegrity(wb);
  assert.equal(badAudit.ok, false);
  const codes = badAudit.issues.map((i) => i.code);
  assert.ok(codes.includes('TOTAL_MISMATCH'));
  assert.ok(codes.includes('DUPLICATE_COD'));
  assert.ok(codes.includes('OVERFLOW_RESIDUE'));
});

test('undoLastNir removes latest NIR sheet and matching Gestiune rows and updates TOTAL formulas', async () => {
  const wb = createSeedWorkbook();
  await processInvoiceIntoExcel(wb, {
    supplierName: 'FURNIZOR EXEMPLU 15',
    invoiceNumber: 'FACT-015',
    invoiceDate: '02,11,2026',
    items: [
      { id: 1, name: 'Articol 15-1', um: 'BUC.', quantity: 1, unitPrice: 10, totalWithoutVat: 10, selected: true },
      { id: 2, name: 'Articol 15-2', um: 'BUC.', quantity: 2, unitPrice: 20, totalWithoutVat: 40, selected: true }
    ]
  });

  assert.equal(analyzeWorkbookInstance(wb).maxNirNum, 15);
  const undoRes = undoLastNir(wb);
  assert.equal(undoRes.removedNirSheet, 'Nir 15');
  assert.equal(undoRes.removedNirNum, 15);
  assert.equal(undoRes.removedGestiuneRows, 2);
  assert.equal(wb.getWorksheet('Nir 15'), undefined);

  const after = analyzeWorkbookInstance(wb);
  assert.equal(after.maxNirNum, 14);
  assert.equal(after.nextNirNum, 15);

  const auditAfter = auditWorkbookIntegrity(wb);
  assert.equal(auditAfter.ok, true);
  assert.equal(auditAfter.totalGestiuneProducts, 5);
});

test('rebuildNirSheetFromGestiune repairs legacy >22 overflow NIR and updates cumulative chain', () => {
  const wb = new ExcelJS.Workbook();
  const g = wb.addWorksheet('Gestiune');
  g.getCell('A1').value = 'GESTIUNE DECEMBRIE 2026';
  g.getCell('A4').value = 'Denumire produs';

  // 25 products in Gestiune belonging to NIR 16 (code 261216)
  for (let i = 1; i <= 25; i++) {
    const r = 4 + i;
    g.getCell(`A${r}`).value = `Produs 16-${i}`;
    g.getCell(`B${r}`).value = String(17900 + i);
    g.getCell(`C${r}`).value = '261216';
    g.getCell(`D${r}`).value = 'BUC.';
    g.getCell(`H${r}`).value = 1;
    g.getCell(`I${r}`).value = 10;
    g.getCell(`J${r}`).value = { formula: `H${r}*I${r}`, result: 10 };
  }
  // 1 product for NIR 17 (code 261217)
  g.getCell('A30').value = 'Produs 17-1';
  g.getCell('B30').value = '17926';
  g.getCell('C30').value = '261217';
  g.getCell('D30').value = 'BUC.';
  g.getCell('H30').value = 2;
  g.getCell('I30').value = 50;
  g.getCell('J30').value = { formula: 'H30*I30', result: 100 };
  g.getCell('A31').value = 'TOTAL';
  g.getCell('J31').value = { formula: 'SUM(J5:J30)', result: 350 };

  // Corrupted legacy NIR 16 sheet (only 22 rows populated, stale overflow on rows 37-39)
  const ws16 = wb.addWorksheet('16');
  ws16.getCell('F7').value = 16;
  ws16.getCell('E9').value = 'FURNIZOR 16 SRL';
  ws16.getCell('D11').value = 'FACT-16';
  ws16.getCell('F11').value = '10,12,2026';
  for (let i = 1; i <= 22; i++) {
    const r = 14 + i;
    ws16.getCell(`A${r}`).value = i;
    ws16.getCell(`B${r}`).value = `Produs 16-${i}`;
    ws16.getCell(`C${r}`).value = 'BUC.';
    ws16.getCell(`D${r}`).value = 1;
    ws16.getCell(`E${r}`).value = 10;
    ws16.getCell(`F${r}`).value = { formula: `D${r}*E${r}`, result: 10 };
    ws16.getCell(`G${r}`).value = String(17900 + i);
  }
  ws16.getCell('B37').value = 'TOTAL';
  ws16.getCell('C37').value = 'BUC.'; // stale overflow residue
  ws16.getCell('F37').value = { formula: 'SUM(F15:F36)', result: 220 };
  ws16.getCell('B38').value = 'Produs 16-24'; // stale overflow below TOTAL
  ws16.getCell('F38').value = { formula: 'F37' };

  // Next NIR 17 referencing old '16'!F38
  const ws17 = wb.addWorksheet('17');
  ws17.getCell('F7').value = 17;
  ws17.getCell('E9').value = 'FURNIZOR 17 SRL';
  ws17.getCell('D11').value = 'FACT-17';
  ws17.getCell('F11').value = '12,12,2026';
  ws17.getCell('A15').value = 1;
  ws17.getCell('B15').value = 'Produs 17-1';
  ws17.getCell('C15').value = 'BUC.';
  ws17.getCell('D15').value = 2;
  ws17.getCell('E15').value = 50;
  ws17.getCell('F15').value = { formula: 'D15*E15', result: 100 };
  ws17.getCell('G15').value = '17926';
  ws17.getCell('B37').value = 'TOTAL';
  ws17.getCell('F37').value = { formula: 'SUM(F15:F36)', result: 100 };
  ws17.getCell('F38').value = { formula: "F37+'16'!F38" };

  const badAudit = auditWorkbookIntegrity(wb);
  assert.equal(badAudit.ok, false);
  const mismatch = badAudit.issues.find((i) => i.code === 'TOTAL_MISMATCH' && i.sheetName === '16');
  const overflow = badAudit.issues.find((i) => i.code === 'OVERFLOW_RESIDUE' && i.sheetName === '16');
  assert.ok(mismatch && mismatch.canRebuildFromGestiune === true);
  assert.ok(overflow && overflow.isLegacyOverflow === true && overflow.canRebuildFromGestiune === true);

  const res = rebuildNirSheetFromGestiune(wb, '16');
  assert.equal(res.itemsCount, 25);
  assert.equal(res.total, 250);
  assert.equal(res.totalRow, 40);
  assert.equal(res.cumulatRow, 41);

  assert.equal(ws17.getCell('F38').value.formula, "F37+'16'!F41");

  const cleanAudit = auditWorkbookIntegrity(wb);
  assert.equal(cleanAudit.ok, true);
  assert.equal(cleanAudit.issues.length, 0);
});

test('sanitizeExcelText escapes formula injection and cellToString handles Date/RichText/Formula/Error safely', () => {
  assert.equal(sanitizeExcelText('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(sanitizeExcelText('+CMD|calc'), "'+CMD|calc");
  assert.equal(sanitizeExcelText('  -100'), "'  -100");
  assert.equal(sanitizeExcelText('@HYPERLINK("x")'), "'@HYPERLINK(\"x\")");
  assert.equal(sanitizeExcelText('\tTEST'), "'\tTEST");
  assert.equal(sanitizeExcelText('Produs normal'), 'Produs normal');
  assert.equal(sanitizeExcelText(null), '');

  assert.equal(cellToString(new Date(2026, 11, 5)), '05,12,2026');
  assert.equal(cellToString({ richText: [{ text: 'RO ' }, { text: '12345' }] }), 'RO 12345');
  assert.equal(cellToString({ formula: 'A1+B1', result: 42.5 }), '42.5');
  assert.equal(cellToString({ text: 'Link', hyperlink: 'https://example.invalid' }), 'Link');
  assert.equal(cellToString({ error: '#REF!' }), '');
  assert.equal(cellToString({ value: 'Wrapped' }), 'Wrapped');
  assert.equal(cellToString(null), '');
});

test('parseInvoiceXml handles malformed numeric values without producing NaN', () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
           xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
           xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
    <cbc:ID>BAD-NUM-1</cbc:ID>
    <cbc:IssueDate>2026-12-20</cbc:IssueDate>
    <cac:AccountingSupplierParty><cac:Party><cac:PartyName><cbc:Name>EXEMPLU SRL</cbc:Name></cac:PartyName></cac:Party></cac:AccountingSupplierParty>
    <cac:InvoiceLine>
      <cbc:InvoicedQuantity unitCode="H87">abc</cbc:InvoicedQuantity>
      <cbc:LineExtensionAmount>not-a-number</cbc:LineExtensionAmount>
      <cac:Item><cbc:Name>Produs cu numere invalide</cbc:Name></cac:Item>
      <cac:Price><cbc:PriceAmount>invalid</cbc:PriceAmount></cac:Price>
    </cac:InvoiceLine>
  </Invoice>`;

  const res = parseInvoiceXml(xml);
  assert.equal(res.items.length, 1);
  assert.equal(Number.isNaN(res.items[0].quantity), false);
  assert.equal(Number.isNaN(res.items[0].unitPrice), false);
  assert.equal(Number.isNaN(res.items[0].totalWithoutVat), false);
  assert.equal(Number.isNaN(res.totalInvoice), false);
  assert.equal(res.totalInvoice, 0);
});

test('parseInvoiceZip rejects oversized archives and excessive XML entries', async () => {
  const fakeHugeBuffer = { byteLength: 26 * 1024 * 1024 };
  await assert.rejects(() => parseInvoiceZip(fakeHugeBuffer, 'huge.zip'), /limita de siguranță/i);

  const zip = new JSZip();
  for (let i = 0; i < 55; i++) {
    zip.file(`inv_${i}.xml`, '<Invoice></Invoice>');
  }
  const manyBuf = await zip.generateAsync({ type: 'arraybuffer' });
  await assert.rejects(() => parseInvoiceZip(manyBuf, 'many.zip'), /prea multe fișiere XML/i);
});
