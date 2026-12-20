import ExcelJS from 'exceljs';
import { BOCAS_LOGO_BASE64 } from './logoAsset.js';

// Protecție globală împotriva Excel Formula Injection pe orice text extern (furnizor, nr. factură, dată, denumire, U/M)
export function sanitizeExcelText(val) {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (/^\s*[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

// Conversie sigură a oricărui tip de celulă Excel (Date, RichText, Formula, Hyperlink, Error) în text afișabil
export function cellToString(cellOrVal) {
  const val = cellOrVal && typeof cellOrVal === 'object' && 'value' in cellOrVal && !('richText' in cellOrVal) && !('result' in cellOrVal) && !('hyperlink' in cellOrVal) && !('error' in cellOrVal)
    ? cellOrVal.value
    : cellOrVal;
  if (val === null || val === undefined) return '';
  if (val instanceof Date) {
    if (Number.isNaN(val.getTime())) return '';
    const dd = String(val.getDate()).padStart(2, '0');
    const mm = String(val.getMonth() + 1).padStart(2, '0');
    const yyyy = val.getFullYear();
    return `${dd},${mm},${yyyy}`;
  }
  if (typeof val === 'object') {
    if (Array.isArray(val.richText)) {
      return val.richText.map((part) => (part && typeof part.text === 'string' ? part.text : '')).join('');
    }
    if (val.result !== undefined && val.result !== null) {
      return cellToString(val.result);
    }
    if (typeof val.text === 'string') {
      return val.text;
    }
    if (val.error !== undefined) {
      return '';
    }
    if (val.formula) {
      return '';
    }
    return '';
  }
  return String(val);
}

// Helper pentru adaugare logo antet in foaia NIR (pe STÂNGA, umple exact caseta A1:C5 cu background transparent)
export function addNirHeaderLogo(workbook, worksheet) {
  if (!workbook || !worksheet || !BOCAS_LOGO_BASE64) return;
  try {
    // Resetăm media de pe foaie pentru a preveni dublarea sau poziția veche din dreapta
    worksheet._media = [];

    let imageId = workbook._bocasLogoImageId;
    const hasCachedImage = imageId !== undefined && imageId !== null && Array.isArray(workbook.media) && workbook.media[imageId];
    if (!hasCachedImage) {
      imageId = workbook.addImage({
        base64: BOCAS_LOGO_BASE64,
        extension: 'png'
      });
      workbook._bocasLogoImageId = imageId;
    }
    // Umple exact spațiul marcat A1:C5 (orizontal până la coloana D, vertical până la rândul 5)
    worksheet.addImage(imageId, {
      tl: { col: 0, row: 0 },
      br: { col: 3, row: 5 },
      editAs: 'twoCell'
    });
  } catch (err) {
    console.warn('Nu s-a putut adăuga logo-ul în NIR:', err);
  }
}

// Helper pentru formatarea și încadrarea antetului NIR:
// Logo pe stânga (A1:C5, transparent) și datele firmei pe dreapta (D1:D5), ambele pe aceeași înălțime (rândurile 1-5)
export function applyNirHeaderLayout(sheet, workbook) {
  if (!sheet) return;

  // 1. Înălțimi rânduri antet 1..5 pentru a se alinia perfect cu înălțimea logo-ului (A1:C5)
  sheet.getRow(1).height = 20.4;
  sheet.getRow(2).height = 17;
  sheet.getRow(3).height = 17;
  sheet.getRow(4).height = 17;
  sheet.getRow(5).height = 17;

  // 2. Extragere text existent dacă foaia conține deja date
  const prevA1 = cellToString(sheet.getCell('A1'));
  const prevA2 = cellToString(sheet.getCell('A2'));
  const prevA3 = cellToString(sheet.getCell('A3'));
  const prevA4 = cellToString(sheet.getCell('A4'));
  const prevA5 = cellToString(sheet.getCell('A5'));

  const prevD1 = cellToString(sheet.getCell('D1'));
  const prevD2 = cellToString(sheet.getCell('D2'));
  const prevD3 = cellToString(sheet.getCell('D3'));
  const prevD4 = cellToString(sheet.getCell('D4'));
  const prevD5 = cellToString(sheet.getCell('D5'));

  // Dacă foaia curentă nu are antet firmă complet, moștenim de la o altă foaie NIR din același registru
  const targetWbForHeader = workbook || sheet.workbook;
  const fallbackHeader = ['', '', '', '', ''];
  if (targetWbForHeader && !prevD1.trim() && !prevA1.trim()) {
    targetWbForHeader.eachSheet((other) => {
      if (other === sheet || fallbackHeader[0]) return;
      if (/^(?:Nir\s*)?([0-9]+)$/i.test(other.name.trim())) {
        const od1 = cellToString(other.getCell('D1')).trim();
        if (od1) {
          fallbackHeader[0] = od1;
          fallbackHeader[1] = cellToString(other.getCell('D2')).trim();
          fallbackHeader[2] = cellToString(other.getCell('D3')).trim();
          fallbackHeader[3] = cellToString(other.getCell('D4')).trim();
          fallbackHeader[4] = cellToString(other.getCell('D5')).trim();
        }
      }
    });
  }

  // 3. Curățare celule din zona logo-ului (A1:C5) pentru un background curat
  ['A1','A2','A3','A4','A5','B1','B2','B3','B4','B5','C1','C2','C3','C4','C5'].forEach(addr => {
    sheet.getCell(addr).value = null;
  });

  // 4. Încadrare text date firmă pe 5 rânduri (D1..D5) exact la aceeași înălțime cu logo-ul
  // (fără date private IBAN/telefon/email scrise în codul sursă public)
  const d1 = sheet.getCell('D1');
  d1.value = prevD1.trim() || prevA1.trim() || fallbackHeader[0] || 'S.C. BOCAS PROJECT SRL';
  d1.font = { name: 'Arial', size: 14, bold: true };
  d1.alignment = { vertical: 'middle', horizontal: 'left' };

  let regVal = fallbackHeader[1] || '';
  let sediuVal = fallbackHeader[2] || '';

  const rawRow2 = prevD2.trim() || prevA2.trim() || '';
  if (rawRow2.includes('Sediu')) {
    const parts = rawRow2.split(/[,;\s]+Sediu\s*:\s*/i);
    if (parts[0] && parts[0].trim()) {
      regVal = parts[0].replace(/[,;\s]+$/, '').trim();
    }
    if (parts[1] && parts[1].trim()) {
      sediuVal = 'Sediu : ' + parts[1].replace(/[,;\s]+$/, '').trim();
    }
  } else if (rawRow2) {
    regVal = rawRow2;
  }
  const d2 = sheet.getCell('D2');
  d2.value = regVal;
  d2.font = { name: 'Arial', size: 8 };
  d2.alignment = { vertical: 'middle', horizontal: 'left' };

  const d3 = sheet.getCell('D3');
  if (prevD3.trim() && !prevD3.includes('IBAN')) {
    sediuVal = prevD3.trim();
  } else if (prevA3.trim() && !prevA3.includes('IBAN')) {
    sediuVal = prevA3.trim();
  }
  d3.value = sediuVal;
  d3.font = { name: 'Arial', size: 8 };
  d3.alignment = { vertical: 'middle', horizontal: 'left' };

  const d4 = sheet.getCell('D4');
  let ibanVal = fallbackHeader[3] || '';
  if (prevD4.includes('IBAN')) {
    ibanVal = prevD4.trim();
  } else if (prevD3.includes('IBAN')) {
    ibanVal = prevD3.trim();
  } else if (prevA3.includes('IBAN')) {
    ibanVal = prevA3.trim();
  }
  d4.value = ibanVal;
  d4.font = { name: 'Arial', size: 8 };
  d4.alignment = { vertical: 'middle', horizontal: 'left' };

  const d5 = sheet.getCell('D5');
  let contactVal = fallbackHeader[4] || '';
  if (prevD5.trim()) {
    contactVal = prevD5.trim();
  } else if (prevD4 && (prevD4.includes('Tel') || prevD4.includes('mobil'))) {
    contactVal = prevD4.trim();
  } else if (prevA4 && (prevA4.includes('Tel') || prevA4.includes('mobil'))) {
    contactVal = prevA4.trim();
  } else if (prevA5.trim()) {
    contactVal = prevA5.trim();
  }
  d5.value = contactVal;
  d5.font = { name: 'Arial', size: 8 };
  d5.alignment = { vertical: 'middle', horizontal: 'left' };

  // 5. Inserare logo pe stânga A1:C5 cu background transparent
  const targetWb = workbook || sheet.workbook;
  if (targetWb) {
    addNirHeaderLogo(targetWb, sheet);
  }
}

const NIR_THIN_BORDER = {
  top: { style: 'thin' },
  left: { style: 'thin' },
  bottom: { style: 'thin' },
  right: { style: 'thin' }
};

// Detectează dinamic limitele tabelului NIR (suportă atât 22 poziții standard, cât și > 22 poziții)
export function getNirTableBounds(sheet) {
  const firstItemRow = 15;
  if (!sheet) {
    return { firstItemRow, lastItemRow: 36, totalRow: 37, cumulatRow: 38 };
  }

  const maxScan = Math.max(38, sheet.rowCount || 38);
  for (let r = firstItemRow; r <= maxScan; r++) {
    const bVal = String(sheet.getCell(`B${r}`).value || '').trim().toUpperCase();
    const fCell = sheet.getCell(`F${r}`);
    const fFormula = fCell.formula || (typeof fCell.value === 'object' && fCell.value?.formula) || '';

    if (bVal === 'TOTAL' || /SUM\s*\(/i.test(String(fFormula))) {
      return {
        firstItemRow,
        lastItemRow: Math.max(firstItemRow, r - 1),
        totalRow: r,
        cumulatRow: r + 1
      };
    }
  }

  return { firstItemRow, lastItemRow: 36, totalRow: 37, cumulatRow: 38 };
}

function clearNirDataRows(sheet, fromRow = 15) {
  if (!sheet) return;
  const maxRow = Math.max(40, sheet.rowCount || 40);
  for (let r = fromRow; r <= maxRow; r++) {
    const row = sheet.getRow(r);
    for (let c = 1; c <= 10; c++) {
      const cell = row.getCell(c);
      cell.value = null;
      cell.border = undefined;
    }
  }
}

// Helper robust pentru identificarea tab-ului Gestiune (tolerant la litere mari/mici, spații accidentale, prefixe sau tab-ul "G")
export function getGestiuneSheet(workbook) {
  if (!workbook) return null;
  // 1. Potrivire exactă
  let sheet = workbook.getWorksheet('Gestiune');
  if (sheet) return sheet;

  // 2. Potrivire fără spații și case-insensitive
  sheet = workbook.worksheets.find(s => s.name && s.name.trim().toLowerCase() === 'gestiune');
  if (sheet) return sheet;

  // 3. Foaia numită 'G' (abreviere uzuală pentru Gestiune în registrul original Bocas)
  sheet = workbook.worksheets.find(s => s.name && s.name.trim().toUpperCase() === 'G');
  if (sheet) return sheet;

  // 4. Potrivire parțială (ex: "Gestiune 2026", "Foaie Gestiune")
  sheet = workbook.worksheets.find(s => s.name && s.name.trim().toLowerCase().includes('gestiune'));
  if (sheet) return sheet;

  // 5. Căutare după conținutul antetului: orice foaie care conține "DENUMIRE PRODUS" și "COD"
  sheet = workbook.worksheets.find(s => {
    try {
      const row4 = s.getRow(4).values;
      const str = JSON.stringify(row4 || '').toUpperCase();
      return str.includes('DENUMIRE') && str.includes('COD');
    } catch (e) {
      return false;
    }
  });
  return sheet || null;
}

export function analyzeWorkbookInstance(workbook) {
  if (!workbook) {
    throw new Error('Registrul Excel este invalid sau neîncărcat.');
  }

  const gestiuneSheet = getGestiuneSheet(workbook);
  if (!gestiuneSheet) {
    const existingSheets = workbook.worksheets.map(s => `"${s.name}"`).join(', ');
    throw new Error(
      `Nu s-a găsit foaia "Gestiune" în fișierul Excel încărcat.\n` +
      `Foile identificate în acest fișier sunt: [${existingSheets || 'niciuna'}].\n\n` +
      `Sfat: La Pasul 1 trebuie să conectezi registrul central de lucru (de exemplu fișierul "Document de lucru.xlsx" sau "gestiune...xlsx"), NU o factură sau un fișier Excel descărcat de la furnizor.`
    );
  }

  // 1. Determine highest NIR number and collect existing invoices for duplicate safety
  let maxNirNum = 0;
  let lastNirSheetName = null;
  const sheetsList = [];
  const existingInvoices = [];

  workbook.eachSheet((sheet) => {
    sheetsList.push(sheet.name);

    // Recunoaște atât formatul "Nir 12", "NIR 12" cât și formatul simplu "12" (din registrul original)
    const match = sheet.name.trim().match(/^(?:Nir\s*)?([0-9]+)$/i);
    if (match) {
      const num = parseInt(match[1], 10);

      // Verificăm dacă foaia are conținut efectiv de NIR (furnizor, factură sau rânduri de produse)
      const invNum = sheet.getCell('D11').value;
      const supp = sheet.getCell('E9').value;
      const invDate = sheet.getCell('F11').value;
      const f7Val = sheet.getCell('F7').value;
      const hasContent = Boolean(invNum || supp || (f7Val && sheet.actualRowCount > 5));

      if (hasContent) {
        if (num > maxNirNum) {
          maxNirNum = num;
          lastNirSheetName = sheet.name;
        }

        const { firstItemRow, lastItemRow, totalRow } = getNirTableBounds(sheet);
        const totCell = sheet.getCell(`F${totalRow}`);
        const totalNir = typeof totCell.value === 'object' ? (totCell.result || 0) : Number(totCell.value || 0);

        const sheetItems = [];
        for (let r = firstItemRow; r <= lastItemRow; r++) {
          const pName = sheet.getCell(`B${r}`).value;
          const pQty = sheet.getCell(`D${r}`).value;
          if (pName && String(pName).trim()) {
            sheetItems.push({
              name: String(pName).trim().toUpperCase(),
              quantity: Number(pQty || 0)
            });
          }
        }

        existingInvoices.push({
          sheetName: sheet.name,
          nirNumber: num,
          invoiceNumber: cellToString(invNum).trim(),
          supplierName: cellToString(supp).trim(),
          invoiceDate: cellToString(invDate).trim(),
          totalNir,
          items: sheetItems
        });
      }
    }
  });

  const nextNirNum = maxNirNum > 0 ? maxNirNum + 1 : 1;

  // 2. Find Total Row and last populated product row in Gestiune
  let totalRowNumber = null;
  let lastPopulatedProductRow = 4;
  let maxCod = 0;

  gestiuneSheet.eachRow((row, rowNumber) => {
    const col7Formula = row.getCell(7).formula || '';
    const col10Formula = row.getCell(10).formula || '';
    const col1Val = row.getCell(1).value;

    // Check if this row is the TOTAL row
    if (/SUM\s*\(/i.test(col7Formula) || /SUM\s*\(/i.test(col10Formula)) {
      totalRowNumber = rowNumber;
    }

    const trimmedCol1 = String(col1Val || '').trim();

    // Check if this row is a populated product row (must be before Total row if detected)
    if (rowNumber >= 5 && (!totalRowNumber || rowNumber < totalRowNumber) && trimmedCol1 && !/Intocmit/i.test(trimmedCol1)) {
      lastPopulatedProductRow = Math.max(lastPopulatedProductRow, rowNumber);
      const codVal = row.getCell(2).value;
      if (codVal) {
        const parsed = parseInt(String(codVal).replace(/[^0-9]/g, ''), 10);
        if (!isNaN(parsed) && parsed > maxCod) {
          maxCod = parsed;
        }
      }
    }
  });

  // If there are pre-numbered blank rows right after the last populated product
  let firstAvailableRow = lastPopulatedProductRow + 1;
  const nextCod = maxCod > 0 ? maxCod + 1 : 10001;

  // 3. Detect Month / Year from Gestiune Row 1
  let monthStr = 'AUGUST';
  let yearStr = '2026';
  try {
    const r1f = gestiuneSheet.getCell('F1').value;
    const r1i = gestiuneSheet.getCell('I1').value;
    if (r1f) monthStr = String(r1f).trim();
    if (r1i) yearStr = String(r1i).trim();
  } catch (e) {
    console.warn('Could not read month/year from Gestiune:', e);
  }

  return {
    workbook,
    gestiuneSheetName: gestiuneSheet.name,
    sheetsList,
    existingInvoices,
    nirSheetsCount: existingInvoices.length,
    maxNirNum,
    nextNirNum,
    lastNirSheetName,
    maxCod,
    nextCod,
    totalRowNumber,
    lastPopulatedProductRow,
    firstAvailableRow,
    monthStr,
    yearStr
  };
}

export async function analyzeExcelWorkbook(arrayBuffer) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(arrayBuffer);
  return analyzeWorkbookInstance(workbook);
}

export function normalizeDate(dateStr) {
  if (!dateStr) return '';
  const s = String(dateStr).trim();
  const isoMatch = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[3].padStart(2, '0')}${isoMatch[2].padStart(2, '0')}${isoMatch[1]}`;
  }
  const roMatch = s.match(/^(\d{1,2})[-/.,](\d{1,2})[-/.,](\d{4})/);
  if (roMatch) {
    return `${roMatch[1].padStart(2, '0')}${roMatch[2].padStart(2, '0')}${roMatch[3]}`;
  }
  return s.replace(/\D/g, '');
}

export function areDatesMatching(d1, d2) {
  const norm1 = normalizeDate(d1);
  const norm2 = normalizeDate(d2);
  if (!norm1 || !norm2) return false;
  return norm1 === norm2;
}

export function areSuppliersMatching(s1, s2) {
  if (!s1 || !s2) return false;
  const clean = (str) => String(str)
    .toUpperCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(S\.?R\.?L\.?|S\.?A\.?|S\.?C\.?|SRL|SA|SC|PFA|II|IF|ROMANIA|SOCIETATEA|COM|IMPEX)\b/gi, '')
    .replace(/[^A-Z0-9]/g, '');

  const c1 = clean(s1);
  const c2 = clean(s2);
  if (!c1 || !c2) return false;
  if (c1 === c2) return true;
  if (c1.length >= 4 && c2.length >= 4) {
    if (c1.includes(c2) || c2.includes(c1)) return true;
  }
  return false;
}

// Check if an incoming invoice is already recorded in the existing NIR sheets
export function checkInvoiceDuplicate(
  existingInvoices,
  newInvoiceNumber,
  newSupplierName,
  newItems = [],
  newTotal = 0,
  newInvoiceDate = ''
) {
  if (!existingInvoices || !existingInvoices.length) return { isDuplicate: false };

  const cleanStr = (str) => String(str || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const getDigits = (str) => String(str || '').replace(/[^0-9]/g, '');

  const targetClean = cleanStr(newInvoiceNumber);
  const targetDigits = getDigits(newInvoiceNumber);
  const targetNormDigits = targetDigits.replace(/^0+/, '');

  for (const inv of existingInvoices) {
    const existingClean = cleanStr(inv.invoiceNumber);
    const existingDigits = getDigits(inv.invoiceNumber);
    const existingNormDigits = existingDigits.replace(/^0+/, '');

    const hasTargetNum = targetClean.length >= 2;
    const hasExistingNum = existingClean.length >= 2;

    // CAZ 1: Ambele documente au număr de factură explicit
    if (hasTargetNum && hasExistingNum) {
      let isNumberMatch = false;

      // Potrivire exactă alfanumerică
      if (targetClean === existingClean) {
        isNumberMatch = true;
      } else if (targetDigits.length >= 4 && existingDigits.length >= 4 && targetDigits === existingDigits) {
        isNumberMatch = true;
      } else if (targetNormDigits.length >= 3 && existingNormDigits.length >= 3 && targetNormDigits === existingNormDigits) {
        isNumberMatch = true;
      }

      if (isNumberMatch) {
        // Dacă ambele au furnizor specificat, verificăm dacă e același furnizor
        const supplierMatches = !newSupplierName || !inv.supplierName || areSuppliersMatching(newSupplierName, inv.supplierName);
        if (supplierMatches) {
          return {
            isDuplicate: true,
            matchReason: 'invoice_number',
            existingSheet: inv.sheetName,
            existingNumber: inv.invoiceNumber || 'Fără număr',
            existingSupplier: inv.supplierName,
            existingDate: inv.invoiceDate
          };
        }
      }

      // CRITICAL: Ambele facturi au numere explicite și sunt DIFERITE (ex: 4401356219 vs 4401355420).
      // Sunt facturi fiscale distincte! Nu se trece NICIODATĂ la fallback de produse identice!
      continue;
    }

    // CAZ 2: Fallback DOAR dacă cel puțin una dintre facturi NU are număr (ex: NIR manual necompletat în Excel)
    if (!hasTargetNum || !hasExistingNum) {
      const supplierMatches = newSupplierName && inv.supplierName && areSuppliersMatching(newSupplierName, inv.supplierName);
      if (!supplierMatches) continue;

      // Dacă ambele au date și datele diferă, sunt achiziții diferite
      if (newInvoiceDate && inv.invoiceDate && !areDatesMatching(newInvoiceDate, inv.invoiceDate)) {
        continue;
      }

      // Comparăm produsele și totalurile
      if (inv.items && inv.items.length > 0 && newItems && newItems.length > 0) {
        const matchCount = newItems.filter(ni => {
          const niName = cleanStr(ni.name);
          return inv.items.some(ei => {
            const eiClean = cleanStr(ei.name);
            return (eiClean.includes(niName) || niName.includes(eiClean)) && Math.abs(Number(ei.quantity) - Number(ni.quantity)) < 0.01;
          });
        }).length;

        const isSingleItem = newItems.length === 1 && inv.items.length === 1;
        const totalMatches = newTotal > 0 && inv.totalNir > 0 && Math.abs(newTotal - inv.totalNir) < 0.5;

        if ((matchCount >= 2 && matchCount === newItems.length && newItems.length === inv.items.length) ||
            (isSingleItem && matchCount === 1 && (totalMatches || areDatesMatching(newInvoiceDate, inv.invoiceDate)))) {
          return {
            isDuplicate: true,
            matchReason: 'content_fallback',
            existingSheet: inv.sheetName,
            existingNumber: inv.invoiceNumber || 'Fără număr',
            existingSupplier: inv.supplierName,
            existingDate: inv.invoiceDate
          };
        }
      }
    }
  }

  return { isDuplicate: false };
}

export function getNirSheetContent(workbook, sheetName) {
  if (!workbook) return null;
  let ws = workbook.getWorksheet(sheetName);
  if (!ws) {
    const cleanNum = String(sheetName).replace(/\D+/g, '');
    ws = workbook.getWorksheet(cleanNum) || workbook.getWorksheet(`Nir ${cleanNum}`);
  }
  if (!ws) return null;

  const { firstItemRow, lastItemRow, totalRow, cumulatRow } = getNirTableBounds(ws);
  const items = [];
  for (let r = firstItemRow; r <= lastItemRow; r++) {
    const name = cellToString(ws.getCell(`B${r}`)).trim();
    if (name) {
      const valCell = ws.getCell(`F${r}`);
      items.push({
        idx: ws.getCell(`A${r}`).value,
        name,
        um: cellToString(ws.getCell(`C${r}`)).trim() || 'BUC.',
        quantity: getNumericCellValue(ws.getCell(`D${r}`)),
        unitPrice: getNumericCellValue(ws.getCell(`E${r}`)),
        total: typeof valCell.value === 'object' ? (valCell.result || 0) : valCell.value,
        cod: cellToString(ws.getCell(`G${r}`)).trim()
      });
    }
  }
  const computedTotal = items.reduce((acc, item) => {
    const val = Number(item.total);
    if (Number.isFinite(val) && val !== 0) return acc + val;
    const fallback = Number(item.quantity || 0) * Number(item.unitPrice || 0);
    return acc + (Number.isFinite(fallback) ? fallback : 0);
  }, 0);

  const companyHeader = [1, 2, 3, 4, 5]
    .map((r) => cellToString(ws.getCell(`D${r}`)).trim())
    .filter(Boolean);

  return {
    sheetName: ws.name,
    nirNum: cellToString(ws.getCell('F7')).trim() || sheetName,
    supplierName: cellToString(ws.getCell('E9')).trim(),
    invoiceNumber: cellToString(ws.getCell('D11')).trim(),
    invoiceDate: cellToString(ws.getCell('F11')).trim(),
    totalNIR: ws.getCell(`F${totalRow}`).value,
    cumulatNIR: ws.getCell(`F${cumulatRow}`).value,
    computedTotal: Number(computedTotal.toFixed(2)),
    totalRow,
    cumulatRow,
    companyHeader,
    items
  };
}

// Generate the 6-digit NIR code for Gestiune (e.g., 260835 for year 2026, month 08, nir 35)
export function calculateNirGestiuneCode(yearStr, monthStr, nirNum) {
  const yy = String(yearStr).slice(-2);
  const monthMap = {
    'IANUARIE': '01', 'FEBRUARIE': '02', 'MARTIE': '03', 'APRILIE': '04',
    'MAI': '05', 'IUNIE': '06', 'IULIE': '07', 'AUGUST': '08',
    'SEPTEMBRIE': '09', 'OCTOMBRIE': '10', 'NOIEMBRIE': '11', 'DECEMBRIE': '12'
  };
  const mm = monthMap[monthStr.toUpperCase()] || '08';
  const nn = String(nirNum).padStart(2, '0');
  return `${yy}${mm}${nn}`;
}

export async function processInvoiceIntoExcel(workbook, invoiceData) {
  const {
    supplierName,
    invoiceNumber,
    invoiceDate,
    items
  } = invoiceData;

  const validItems = items.filter(item => item.selected);
  if (validItems.length === 0) {
    throw new Error('Nu a fost selectat niciun produs pentru generare NIR.');
  }

  const analysis = analyzeWorkbookInstance(workbook);
  const {
    nextNirNum,
    lastNirSheetName,
    nextCod,
    totalRowNumber,
    lastPopulatedProductRow,
    yearStr,
    monthStr
  } = analysis;

  // Duplicate safety check: verify against all existing invoices in the workbook
  const validTotal = validItems.reduce((acc, curr) => acc + (curr.totalWithoutVat || 0), 0);
  const dupCheck = checkInvoiceDuplicate(analysis.existingInvoices, invoiceNumber, supplierName, validItems, validTotal, invoiceDate);
  if (dupCheck.isDuplicate && !invoiceData.forceDuplicate) {
    const sheetNumInfo = dupCheck.existingNumber ? ` (factura înregistrată: "${dupCheck.existingNumber}")` : '';
    const dateInfo = dupCheck.existingDate ? ` din data de ${dupCheck.existingDate}` : '';
    throw new Error(`SIGURANȚĂ ACTIVATĂ: Factura "${invoiceNumber || 'fără număr'}" figurează deja înregistrată în Excel (foaia ${dupCheck.existingSheet}${sheetNumInfo}, furnizor: ${dupCheck.existingSupplier || 'Nespecificat'}${dateInfo}). Pentru a preveni dublarea accidentală a stocurilor în gestiune, generarea NIR a fost oprită.`);
  }

  // Respectăm convenția de denumire a foilor NIR din registrul utilizatorului (ex: "Nir 13" sau simplu "13")
  const usesNirPrefix = lastNirSheetName && /^Nir\s*/i.test(lastNirSheetName);
  const nirSheetName = usesNirPrefix ? `Nir ${nextNirNum}` : String(nextNirNum);
  const nirGestiuneCode = calculateNirGestiuneCode(yearStr, monthStr, nextNirNum);

  // 1. Clone or Create NIR Sheet
  const templateSheet = lastNirSheetName ? workbook.getWorksheet(lastNirSheetName) : null;
  
  // Dacă foaia există deja în registrul utilizatorului (ex: foi goale 13..35 pre-create de contabil), o refolosim
  let newSheet = workbook.getWorksheet(nirSheetName) ||
                 (usesNirPrefix ? workbook.getWorksheet(String(nextNirNum)) : workbook.getWorksheet(`Nir ${nextNirNum}`));

  if (newSheet) {
    if (templateSheet && newSheet !== templateSheet) {
      copySheetStructure(templateSheet, newSheet);
    }
  } else {
    newSheet = workbook.addWorksheet(nirSheetName);
    if (templateSheet) {
      copySheetStructure(templateSheet, newSheet);
    } else {
      setupDefaultNirSheet(newSheet, workbook);
    }
  }

  // Adaugă logo-ul în antetul foii NIR (dacă nu există deja)
  addNirHeaderLogo(workbook, newSheet);

  // 2. Populate NIR Header (cu protecție anti-Formula Injection pe toate câmpurile externe)
  newSheet.getCell('F7').value = nextNirNum;
  newSheet.getCell('E9').value = sanitizeExcelText(supplierName);
  newSheet.getCell('D11').value = sanitizeExcelText(invoiceNumber);
  newSheet.getCell('F11').value = sanitizeExcelText(invoiceDate);

  // Curățăm complet zona de date și eventualele rânduri vechi/excedentare (inclusiv > 38)
  clearNirDataRows(newSheet, 15);

  const firstItemRow = 15;
  const lastItemRow = Math.max(36, firstItemRow + validItems.length - 1);
  const totalRow = lastItemRow + 1;
  const cumulatRow = totalRow + 1;

  // 3. Populate NIR Items (dinamic: minim rândurile 15..36, extins automat pentru > 22 poziții) - font strict Arial, marime 8
  let currentCod = nextCod;
  validItems.forEach((item, idx) => {
    const r = firstItemRow + idx;
    item.assignedCod = currentCod;
    newSheet.getRow(r).height = 18;

    const effectiveUnitPrice = (item.totalWithoutVat && item.quantity)
      ? (Math.abs(item.quantity * item.unitPrice - item.totalWithoutVat) > 0.005
          ? Number((item.totalWithoutVat / item.quantity).toFixed(4))
          : Number(item.unitPrice))
      : Number(item.unitPrice);

    const safeName = sanitizeExcelText(item.name);

    // A: nr.crt.
    const aCell = newSheet.getCell(`A${r}`);
    aCell.value = idx + 1;
    aCell.alignment = { horizontal: 'center', vertical: 'middle' };
    aCell.font = { name: 'Arial', size: 8 };
    aCell.border = NIR_THIN_BORDER;

    // B: Denumire produs
    const bCell = newSheet.getCell(`B${r}`);
    bCell.value = safeName;
    bCell.alignment = { horizontal: 'left', vertical: 'middle' };
    bCell.font = { name: 'Arial', size: 8 };
    bCell.border = NIR_THIN_BORDER;

    // C: U/M
    const cCell = newSheet.getCell(`C${r}`);
    cCell.value = sanitizeExcelText(item.um || 'BUC.');
    cCell.alignment = { horizontal: 'left', vertical: 'middle' };
    cCell.font = { name: 'Arial', size: 8 };
    cCell.border = NIR_THIN_BORDER;

    // D: Cantitate - aliniat la dreapta lângă linia celulei
    const dCell = newSheet.getCell(`D${r}`);
    dCell.value = Number(item.quantity);
    dCell.alignment = { horizontal: 'right', vertical: 'middle' };
    dCell.font = { name: 'Arial', size: 8 };
    dCell.numFmt = '#,##0.00';
    dCell.border = NIR_THIN_BORDER;

    // E: Preț unitar - aliniat la dreapta lângă linia celulei
    const eCell = newSheet.getCell(`E${r}`);
    eCell.value = effectiveUnitPrice;
    eCell.alignment = { horizontal: 'right', vertical: 'middle' };
    eCell.font = { name: 'Arial', size: 8 };
    eCell.numFmt = '#,##0.00';
    eCell.border = NIR_THIN_BORDER;

    // F: Valoare fără TVA - aliniat la dreapta lângă linia celulei
    const fCell = newSheet.getCell(`F${r}`);
    fCell.value = { formula: `D${r}*E${r}`, result: Number(item.totalWithoutVat) };
    fCell.alignment = { horizontal: 'right', vertical: 'middle' };
    fCell.numFmt = '#,##0.00';
    fCell.font = { name: 'Arial', size: 8, bold: false };
    fCell.border = NIR_THIN_BORDER;

    // G: Cod intrare
    const gCell = newSheet.getCell(`G${r}`);
    gCell.value = String(currentCod);
    gCell.alignment = { horizontal: 'center', vertical: 'middle' };
    gCell.font = { name: 'Arial', size: 8 };
    gCell.border = NIR_THIN_BORDER;

    currentCod++;
  });

  // Clear any remaining item rows up to lastItemRow with Arial 8 and borders
  for (let r = firstItemRow + validItems.length; r <= lastItemRow; r++) {
    newSheet.getRow(r).height = 18;

    const aCell = newSheet.getCell(`A${r}`);
    aCell.value = r - 14;
    aCell.alignment = { horizontal: 'center', vertical: 'middle' };
    aCell.font = { name: 'Arial', size: 8 };
    aCell.border = NIR_THIN_BORDER;

    const bCell = newSheet.getCell(`B${r}`);
    bCell.value = '';
    bCell.font = { name: 'Arial', size: 8 };
    bCell.border = NIR_THIN_BORDER;

    const cCell = newSheet.getCell(`C${r}`);
    cCell.value = '';
    cCell.font = { name: 'Arial', size: 8 };
    cCell.border = NIR_THIN_BORDER;

    const dCell = newSheet.getCell(`D${r}`);
    dCell.value = null;
    dCell.alignment = { horizontal: 'right', vertical: 'middle' };
    dCell.font = { name: 'Arial', size: 8 };
    dCell.border = NIR_THIN_BORDER;

    const eCell = newSheet.getCell(`E${r}`);
    eCell.value = null;
    eCell.alignment = { horizontal: 'right', vertical: 'middle' };
    eCell.font = { name: 'Arial', size: 8 };
    eCell.border = NIR_THIN_BORDER;

    const fCell = newSheet.getCell(`F${r}`);
    fCell.value = { formula: `D${r}*E${r}`, result: 0 };
    fCell.alignment = { horizontal: 'right', vertical: 'middle' };
    fCell.numFmt = '#,##0.00';
    fCell.font = { name: 'Arial', size: 8, bold: false };
    fCell.border = NIR_THIN_BORDER;

    const gCell = newSheet.getCell(`G${r}`);
    gCell.value = '';
    gCell.font = { name: 'Arial', size: 8 };
    gCell.border = NIR_THIN_BORDER;
  }

  // NIR Total Formulas & Formatting (TOTAL Arial 8 bold, F{totalRow} Arial 8 bold, F{cumulatRow} Arial 8)
  newSheet.getRow(totalRow).height = 20;
  ['A', 'C', 'D', 'E', 'G'].forEach(col => {
    newSheet.getCell(`${col}${totalRow}`).value = null;
  });
  ['A', 'B', 'C', 'D', 'E', 'F', 'G'].forEach(col => {
    newSheet.getCell(`${col}${totalRow}`).border = NIR_THIN_BORDER;
  });

  const bTotalCell = newSheet.getCell(`B${totalRow}`);
  bTotalCell.value = 'TOTAL';
  bTotalCell.font = { name: 'Arial', size: 8, bold: true };
  bTotalCell.alignment = { horizontal: 'left', vertical: 'middle' };

  const fTotalCell = newSheet.getCell(`F${totalRow}`);
  fTotalCell.value = { formula: `SUM(F${firstItemRow}:F${lastItemRow})`, result: Number(validTotal.toFixed(2)) };
  fTotalCell.font = { name: 'Arial', size: 8, bold: true };
  fTotalCell.alignment = { horizontal: 'right', vertical: 'middle' };
  fTotalCell.numFmt = '#,##0.00';

  newSheet.getRow(cumulatRow).height = 18;
  ['A', 'B', 'C', 'D', 'E', 'G'].forEach(col => {
    const cell = newSheet.getCell(`${col}${cumulatRow}`);
    cell.value = null;
    cell.border = undefined;
  });
  newSheet.getCell(`F${cumulatRow}`).border = undefined;

  let prevCumulatRow = 38;
  if (lastNirSheetName && templateSheet) {
    prevCumulatRow = getNirTableBounds(templateSheet).cumulatRow;
  }

  const fCumulatCell = newSheet.getCell(`F${cumulatRow}`);
  if (lastNirSheetName) {
    fCumulatCell.value = { formula: `F${totalRow}+'${lastNirSheetName}'!F${prevCumulatRow}` };
  } else {
    fCumulatCell.value = { formula: `F${totalRow}` };
  }
  fCumulatCell.font = { name: 'Arial', size: 8, bold: false };
  fCumulatCell.alignment = { horizontal: 'right', vertical: 'middle' };
  fCumulatCell.numFmt = '#,##0.00';

  // 4. Update Gestiune Sheet (Insert BEFORE Total Row)
  const gestiuneSheet = getGestiuneSheet(workbook);
  let currentRowIndex = lastPopulatedProductRow + 1;

  for (const item of validItems) {
    // If we've reached or passed the Total row, we need to insert a new row above Total
    if (totalRowNumber && currentRowIndex >= totalRowNumber) {
      gestiuneSheet.spliceRows(currentRowIndex, 0, []);
    }

    const row = gestiuneSheet.getRow(currentRowIndex);
    const r = currentRowIndex;
    row.height = 18;

    const safeName = sanitizeExcelText(item.name);
    row.getCell(1).value = safeName; // A: Denumire
    row.getCell(1).alignment = { horizontal: 'left', vertical: 'middle' };

    row.getCell(2).value = String(item.assignedCod); // B: Cod
    row.getCell(2).alignment = { horizontal: 'center', vertical: 'middle' };

    row.getCell(3).value = String(nirGestiuneCode); // C: NIR
    row.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };

    row.getCell(4).value = sanitizeExcelText(item.um || 'BUC.'); // D: U/M
    row.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };
    
    // E, F, G: Stoc initial
    row.getCell(5).value = null;
    row.getCell(6).value = null;
    row.getCell(7).value = 0;

    const effectiveUnitPrice = (item.totalWithoutVat && item.quantity)
      ? (Math.abs(item.quantity * item.unitPrice - item.totalWithoutVat) > 0.005
          ? Number((item.totalWithoutVat / item.quantity).toFixed(4))
          : Number(item.unitPrice))
      : Number(item.unitPrice);

    // H, I, J: Intrari
    row.getCell(8).value = Number(item.quantity);
    row.getCell(9).value = effectiveUnitPrice;
    row.getCell(10).value = { formula: `H${r}*I${r}`, result: Number(item.totalWithoutVat) };

    // K, L, M: Iesiri
    row.getCell(11).value = null;
    row.getCell(12).value = { formula: `I${r}`, result: effectiveUnitPrice };
    row.getCell(13).value = { formula: `K${r}*L${r}`, result: 0 };

    // N, O, P: Stoc final
    row.getCell(14).value = { formula: `E${r}+H${r}-K${r}`, result: Number(item.quantity) };
    row.getCell(15).value = { formula: `I${r}`, result: effectiveUnitPrice };
    row.getCell(16).value = { formula: `N${r}*O${r}`, result: Number(item.totalWithoutVat) };

    // Copiază stilul și garantează alinierea numerelor la dreapta pe coloanele 5..16
    const prevRow = gestiuneSheet.getRow(r - 1);
    for (let c = 1; c <= 16; c++) {
      if (prevRow.getCell(c).style) {
        row.getCell(c).style = { ...prevRow.getCell(c).style };
      }
      if (c >= 5) {
        row.getCell(c).alignment = { horizontal: 'right', vertical: 'middle' };
        row.getCell(c).numFmt = '#,##0.00';
      }
    }

    row.commit();
    currentRowIndex++;
  }

  // Update total formulas in Gestiune if rows were added
  const endProductRow = currentRowIndex - 1;
  const updatedTotalRowIdx = totalRowNumber ? Math.max(totalRowNumber, currentRowIndex) : null;
  if (updatedTotalRowIdx) {
    const totalRow = gestiuneSheet.getRow(updatedTotalRowIdx);
    totalRow.height = 22;
    totalRow.getCell(7).value = { formula: `SUM(G5:G${endProductRow})` };
    totalRow.getCell(10).value = { formula: `SUM(J5:J${endProductRow})` };
    totalRow.getCell(13).value = { formula: `SUM(M5:M${endProductRow})` };
    totalRow.getCell(16).value = { formula: `SUM(P5:P${endProductRow})` };
    [7, 10, 13, 16].forEach(c => {
      totalRow.getCell(c).alignment = { horizontal: 'right', vertical: 'middle' };
      totalRow.getCell(c).numFmt = '#,##0.00';
    });
    totalRow.commit();
  }

  // Repară și standardizează automat stilurile tuturor foilor NIR și Gestiune din registru
  repairAllWorkbookFormatting(workbook);

  return {
    nextNirNum,
    nirSheetName,
    nirGestiuneCode,
    itemsAdded: validItems.length,
    firstCod: nextCod,
    lastCod: currentCod - 1
  };
}

export function repairAllNirSheetsFormatting(workbook) {
  if (!workbook) return 0;
  let fixedCount = 0;
  workbook.eachSheet((sheet) => {
    const match = sheet.name.trim().match(/^(?:Nir\s*)?([0-9]+)$/i);
    if (match) {
      // 1. Lățimi coloane identice cu NIR-model.xlsx
      sheet.getColumn(1).width = 6.11;
      sheet.getColumn(2).width = 29.0;
      sheet.getColumn(3).width = 5.0;
      sheet.getColumn(4).width = 10.5;
      sheet.getColumn(5).width = 9.5;
      sheet.getColumn(6).width = 10.5;
      sheet.getColumn(7).width = 9.0;

      // 2. Înălțimi rânduri conform modelului oficial
      sheet.getRow(7).height = 20.4;
      sheet.getRow(8).height = 22.8;
      sheet.getRow(9).height = 18;
      sheet.getRow(11).height = 18;
      sheet.getRow(13).height = 15;
      sheet.getRow(14).height = 15;

      // 3. Antet NIR: Logo transparent pe stânga (A1:C5) și datele firmei pe dreapta (D1:D5) la aceeași înălțime
      applyNirHeaderLayout(sheet, workbook);

      // 4. Detalii NIR (rândurile 7, 9, 11) - font Arial
      const b7 = sheet.getCell('B7');
      b7.font = { name: 'Arial', size: 14, bold: true };
      b7.alignment = { horizontal: 'left', vertical: 'middle' };

      const e7 = sheet.getCell('E7');
      e7.font = { name: 'Arial', size: 14, bold: true };
      e7.alignment = { horizontal: 'right', vertical: 'middle' };

      const f7 = sheet.getCell('F7');
      f7.font = { name: 'Arial', size: 14, bold: true };
      f7.alignment = { horizontal: 'left', vertical: 'middle' };

      const b9 = sheet.getCell('B9');
      b9.font = { name: 'Arial', size: 8 };
      b9.alignment = { horizontal: 'left', vertical: 'middle' };

      const e9 = sheet.getCell('E9');
      e9.font = { name: 'Arial', size: 8, bold: true };
      e9.alignment = { horizontal: 'left', vertical: 'middle' };

      const b11 = sheet.getCell('B11');
      b11.font = { name: 'Arial', size: 8 };
      b11.alignment = { horizontal: 'left', vertical: 'middle' };

      const d11 = sheet.getCell('D11');
      d11.font = { name: 'Arial', size: 8 };
      d11.alignment = { horizontal: 'left', vertical: 'middle' };

      const e11 = sheet.getCell('E11');
      e11.font = { name: 'Arial', size: 8 };
      e11.alignment = { horizontal: 'right', vertical: 'middle' };

      const f11 = sheet.getCell('F11');
      f11.font = { name: 'Arial', size: 8 };
      f11.alignment = { horizontal: 'left', vertical: 'middle' };

      // 5. Cap tabel Rând 14 (Arial 8 bold cu chenare)
      const headers = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
      headers.forEach(col => {
        const cell = sheet.getCell(`${col}14`);
        cell.font = { name: 'Arial', size: 8, bold: true };
        cell.border = NIR_THIN_BORDER;
      });

      // 6. Rândurile de produse (dinamic: firstItemRow..lastItemRow, strict Arial 8, numere aliniate la dreapta, chenar complet)
      const { firstItemRow, lastItemRow, totalRow, cumulatRow } = getNirTableBounds(sheet);
      for (let r = firstItemRow; r <= lastItemRow; r++) {
        sheet.getRow(r).height = 18;

        const cellA = sheet.getCell(`A${r}`);
        cellA.font = { name: 'Arial', size: 8 };
        cellA.alignment = { horizontal: 'center', vertical: 'middle' };
        cellA.border = NIR_THIN_BORDER;

        const cellB = sheet.getCell(`B${r}`);
        cellB.font = { name: 'Arial', size: 8 };
        cellB.alignment = { horizontal: 'left', vertical: 'middle' };
        cellB.border = NIR_THIN_BORDER;

        const cellC = sheet.getCell(`C${r}`);
        cellC.font = { name: 'Arial', size: 8 };
        cellC.alignment = { horizontal: 'left', vertical: 'middle' };
        cellC.border = NIR_THIN_BORDER;

        // D: Cantitate - aliniat la dreapta
        const cellD = sheet.getCell(`D${r}`);
        cellD.font = { name: 'Arial', size: 8 };
        cellD.alignment = { horizontal: 'right', vertical: 'middle' };
        cellD.border = NIR_THIN_BORDER;
        if (cellD.value !== null && cellD.value !== undefined && cellD.value !== '') {
          cellD.numFmt = '#,##0.00';
        }

        // E: Pret unitar - aliniat la dreapta
        const cellE = sheet.getCell(`E${r}`);
        cellE.font = { name: 'Arial', size: 8 };
        cellE.alignment = { horizontal: 'right', vertical: 'middle' };
        cellE.border = NIR_THIN_BORDER;
        if (cellE.value !== null && cellE.value !== undefined && cellE.value !== '') {
          cellE.numFmt = '#,##0.00';
        }

        // F: Valoare fara tva - aliniat la dreapta
        const cellF = sheet.getCell(`F${r}`);
        cellF.font = { name: 'Arial', size: 8, bold: false };
        cellF.alignment = { horizontal: 'right', vertical: 'middle' };
        cellF.border = NIR_THIN_BORDER;
        cellF.numFmt = '#,##0.00';

        // G: Cod intrare
        const cellG = sheet.getCell(`G${r}`);
        cellG.font = { name: 'Arial', size: 8 };
        cellG.alignment = { horizontal: 'center', vertical: 'middle' };
        cellG.border = NIR_THIN_BORDER;
      }

      // 7. Totaluri aliniate la dreapta cu format monetar și chenar (pe rândurile dinamice totalRow / cumulatRow)
      sheet.getRow(totalRow).height = 20;
      headers.forEach(col => {
        sheet.getCell(`${col}${totalRow}`).border = NIR_THIN_BORDER;
      });

      const bTotal = sheet.getCell(`B${totalRow}`);
      bTotal.value = 'TOTAL';
      bTotal.font = { name: 'Arial', size: 8, bold: true };
      bTotal.alignment = { horizontal: 'left', vertical: 'middle' };

      const fTotal = sheet.getCell(`F${totalRow}`);
      fTotal.font = { name: 'Arial', size: 8, bold: true };
      fTotal.alignment = { horizontal: 'right', vertical: 'middle' };
      fTotal.numFmt = '#,##0.00';

      sheet.getRow(cumulatRow).height = 18;
      const fCumulat = sheet.getCell(`F${cumulatRow}`);
      fCumulat.font = { name: 'Arial', size: 8, bold: false };
      fCumulat.alignment = { horizontal: 'right', vertical: 'middle' };
      fCumulat.numFmt = '#,##0.00';

      // Curățare resturi/duplicate vechi DOAR dacă ultimul rând de produse este gol (nu a depășit tabelul)
      const lastItemName = String(sheet.getCell(`B${lastItemRow}`).value || '').trim();
      if (!lastItemName) {
        ['A', 'C', 'D', 'E', 'G'].forEach(col => {
          sheet.getCell(`${col}${totalRow}`).value = null;
        });
        ['A', 'B', 'C', 'D', 'E', 'G'].forEach(col => {
          const cell = sheet.getCell(`${col}${cumulatRow}`);
          cell.value = null;
          cell.border = undefined;
        });
        const maxRow = Math.max(cumulatRow, sheet.rowCount || cumulatRow);
        for (let r = cumulatRow + 1; r <= maxRow; r++) {
          const row = sheet.getRow(r);
          for (let c = 1; c <= 10; c++) {
            const cell = row.getCell(c);
            cell.value = null;
            cell.border = undefined;
          }
        }
      }

      fixedCount++;
    }
  });
  return fixedCount;
}

export function repairGestiuneFormatting(workbook) {
  if (!workbook) return false;
  const gestiuneSheet = getGestiuneSheet(workbook);
  if (!gestiuneSheet) return false;

  gestiuneSheet.getRow(4).height = 25;
  for (let c = 1; c <= 16; c++) {
    const cell = gestiuneSheet.getRow(4).getCell(c);
    cell.font = { name: 'Arial', size: 8, bold: true };
  }

  gestiuneSheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber >= 5) {
      row.height = 18;
      const col1Val = String(row.getCell(1).value || '').trim();
      const isTotal = /TOTAL/i.test(col1Val) || /SUM\s*\(/i.test(row.getCell(7).formula || '') || /SUM\s*\(/i.test(row.getCell(10).formula || '');

      if (isTotal) {
        row.height = 22;
        row.getCell(1).font = { name: 'Arial', size: 8, bold: true };
        [7, 10, 13, 16].forEach(col => {
          const cell = row.getCell(col);
          cell.font = { name: 'Arial', size: 8, bold: true };
          cell.alignment = { horizontal: 'right', vertical: 'middle' };
          cell.numFmt = '#,##0.00';
        });
      } else {
        row.getCell(1).font = { name: 'Arial', size: 8 };
        row.getCell(1).alignment = { horizontal: 'left', vertical: 'middle' };

        for (let c = 2; c <= 4; c++) {
          row.getCell(c).font = { name: 'Arial', size: 8 };
          row.getCell(c).alignment = { horizontal: 'center', vertical: 'middle' };
        }

        // Toate coloanele numerice (5..16) aliniate la linia din dreapta cu font Arial 8
        for (let c = 5; c <= 16; c++) {
          const cell = row.getCell(c);
          cell.font = { name: 'Arial', size: 8 };
          cell.alignment = { horizontal: 'right', vertical: 'middle' };
          if (cell.value !== null && cell.value !== undefined && cell.value !== '') {
            cell.numFmt = '#,##0.00';
          }
        }
      }
    }
  });
  return true;
}

export function repairAllWorkbookFormatting(workbook) {
  const nirsCount = repairAllNirSheetsFormatting(workbook);
  repairGestiuneFormatting(workbook);
  return nirsCount;
}

function copySheetStructure(srcSheet, destSheet) {
  srcSheet.columns.forEach((col, idx) => {
    if (col && col.width) {
      destSheet.getColumn(idx + 1).width = col.width;
    }
  });

  // Copiem doar structura antetului (rândurile 1..14) pentru a nu clona poziții sau rânduri excedentare vechi
  srcSheet.eachRow({ includeEmpty: true }, (row, rowNumber) => {
    if (rowNumber > 14) return;
    const destRow = destSheet.getRow(rowNumber);
    destRow.height = row.height;

    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      const destCell = destRow.getCell(colNumber);
      destCell.value = cell.value;
      if (cell.style) {
        destCell.style = JSON.parse(JSON.stringify(cell.style));
      }
    });
    destRow.commit();
  });

  // Curățăm eventualele date/resturi existente de pe foaia destinație (rândul 15+)
  clearNirDataRows(destSheet, 15);

  // Înălțimi standardizate conform modelului oficial
  destSheet.getRow(7).height = 20.4;
  destSheet.getRow(14).height = 15;

  // Antet NIR: Logo transparent pe stânga (A1:C5) și datele firmei pe dreapta (D1:D5) la aceeași înălțime
  applyNirHeaderLayout(destSheet, destSheet.workbook || srcSheet.workbook);
}

function setupDefaultNirSheet(sheet, workbook) {
  sheet.columns = [
    { width: 6.11 }, // A: nr.crt.
    { width: 29.0 }, // B: Denumire produs
    { width: 5.0 },  // C: U/M
    { width: 10.5 }, // D: Cantitate
    { width: 9.5 },  // E: Pret unitar
    { width: 10.5 }, // F: Valoare fara tva
    { width: 9.0 }   // G: Cod intrare
  ];

  sheet.getRow(7).height = 20.4;
  sheet.getRow(8).height = 22.8;
  sheet.getRow(9).height = 18;
  sheet.getRow(11).height = 18;
  sheet.getRow(13).height = 15;
  sheet.getRow(14).height = 15;

  // Antet NIR: Logo transparent pe stânga (A1:C5) și datele firmei pe dreapta (D1:D5) la aceeași înălțime
  applyNirHeaderLayout(sheet, workbook);

  sheet.getCell('B7').value = 'NOTE DE INTRARE RECEPTIE';
  sheet.getCell('B7').font = { name: 'Arial', size: 14, bold: true };
  sheet.getCell('B7').alignment = { horizontal: 'left', vertical: 'middle' };

  sheet.getCell('E7').value = 'Nr.';
  sheet.getCell('E7').font = { name: 'Arial', size: 14, bold: true };
  sheet.getCell('E7').alignment = { horizontal: 'right', vertical: 'middle' };

  sheet.getCell('B9').value = 'Se receptioneaza marfurile furnizate de';
  sheet.getCell('B9').font = { name: 'Arial', size: 8 };
  sheet.getCell('B9').alignment = { horizontal: 'left', vertical: 'middle' };

  sheet.getCell('B11').value = 'Conform facturii ';
  sheet.getCell('B11').font = { name: 'Arial', size: 8 };
  sheet.getCell('B11').alignment = { horizontal: 'left', vertical: 'middle' };

  sheet.getCell('E11').value = 'din';
  sheet.getCell('E11').font = { name: 'Arial', size: 8 };
  sheet.getCell('E11').alignment = { horizontal: 'right', vertical: 'middle' };
  
  const headers = [
    { col: 'A', text: 'nr.crt.', align: 'center' },
    { col: 'B', text: 'Denumire produs', align: 'left' },
    { col: 'C', text: 'U/M', align: 'left' },
    { col: 'D', text: 'Cantitate', align: 'left' },
    { col: 'E', text: 'Pret unitar', align: 'left' },
    { col: 'F', text: 'Valoare fara tva', align: 'left' },
    { col: 'G', text: 'Cod intrare', align: 'left' }
  ];
  headers.forEach(h => {
    const cell = sheet.getCell(`${h.col}14`);
    cell.value = h.text;
    cell.font = { name: 'Arial', size: 8, bold: true };
    cell.alignment = { horizontal: h.align, vertical: 'middle' };
    cell.border = NIR_THIN_BORDER;
  });

  for (let r = 15; r <= 36; r++) {
    sheet.getRow(r).height = 18;
    ['A', 'B', 'C', 'D', 'E', 'F', 'G'].forEach(col => {
      const cell = sheet.getCell(`${col}${r}`);
      cell.border = NIR_THIN_BORDER;
      cell.font = { name: 'Arial', size: 8 };
      if (col === 'A') {
        cell.value = r - 14;
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
      } else if (col === 'F') {
        cell.value = { formula: `D${r}*E${r}`, result: 0 };
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
        cell.numFmt = '#,##0.00';
      }
    });
  }

  sheet.getRow(37).height = 20;
  ['A', 'B', 'C', 'D', 'E', 'F', 'G'].forEach(col => {
    sheet.getCell(`${col}37`).border = NIR_THIN_BORDER;
  });
  sheet.getCell('B37').value = 'TOTAL';
  sheet.getCell('B37').font = { name: 'Arial', size: 8, bold: true };
  sheet.getCell('B37').alignment = { horizontal: 'left', vertical: 'middle' };

  sheet.getCell('F37').value = { formula: 'SUM(F15:F36)' };
  sheet.getCell('F37').font = { name: 'Arial', size: 8, bold: true };
  sheet.getCell('F37').alignment = { horizontal: 'right', vertical: 'middle' };
  sheet.getCell('F37').numFmt = '#,##0.00';

  sheet.getRow(38).height = 18;
  sheet.getCell('F38').font = { name: 'Arial', size: 8, bold: false };
  sheet.getCell('F38').alignment = { horizontal: 'right', vertical: 'middle' };
  sheet.getCell('F38').numFmt = '#,##0.00';
}

function getNumericCellValue(cell) {
  if (!cell) return 0;
  const v = cell.value;
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v === 'object' && v !== null) {
    if (v.result !== undefined && v.result !== null) {
      const r = Number(v.result);
      return Number.isFinite(r) ? r : 0;
    }
    return 0;
  }
  const parsed = Number(String(v || '').replace(/\s+/g, '').replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : 0;
}

// Audit de integritate automat: reconciliază sumele NIR ↔ Gestiune, verifică coduri duplicate, resturi de rânduri și goluri de numerotare
export function auditWorkbookIntegrity(workbook) {
  const analysis = analyzeWorkbookInstance(workbook);
  const gestiuneSheet = getGestiuneSheet(workbook);
  const issues = [];

  // 1. Grupăm intrările din Gestiune după codul NIR (coloana C) și verificăm codurile produselor (coloana B)
  const gestByNirCode = new Map();
  const seenCodes = new Map();
  let totalGestiuneProducts = 0;

  if (gestiuneSheet) {
    const endRow = analysis.totalRowNumber ? analysis.totalRowNumber - 1 : gestiuneSheet.rowCount;
    for (let r = 5; r <= endRow; r++) {
      const row = gestiuneSheet.getRow(r);
      const name = String(row.getCell(1).value || '').trim();
      if (!name || /Intocmit/i.test(name) || /^TOTAL$/i.test(name)) continue;

      totalGestiuneProducts++;

      const cod = String(row.getCell(2).value || '').trim();
      if (cod) {
        if (seenCodes.has(cod)) {
          issues.push({
            severity: 'error',
            code: 'DUPLICATE_COD',
            message: `Cod de produs duplicat "${cod}" în Gestiune (rândurile ${seenCodes.get(cod)} și ${r}).`
          });
        } else {
          seenCodes.set(cod, r);
        }
      }

      const nirCode = String(row.getCell(3).value || '').trim();
      const qtyIn = getNumericCellValue(row.getCell(8));
      const priceIn = getNumericCellValue(row.getCell(9));
      const valInRaw = getNumericCellValue(row.getCell(10));
      const valIn = valInRaw !== 0 ? valInRaw : qtyIn * priceIn;

      if (nirCode) {
        const current = gestByNirCode.get(nirCode) || { count: 0, sum: 0 };
        current.count += 1;
        current.sum += valIn;
        gestByNirCode.set(nirCode, current);
      }
    }
  }

  // 2. Reconciliem fiecare foaie NIR populată cu totalul din Gestiune și verificăm structura
  const nirSummaries = [];
  const nirNums = [];

  for (const inv of analysis.existingInvoices) {
    nirNums.push(inv.nirNumber);
    const ws = workbook.getWorksheet(inv.sheetName);
    const content = ws ? getNirSheetContent(workbook, inv.sheetName) : null;
    const nirTotal = content ? content.computedTotal : Number(inv.totalNir || 0);
    const itemsCount = content ? content.items.length : (inv.items?.length || 0);

    const expectedNirCode = calculateNirGestiuneCode(analysis.yearStr, analysis.monthStr, inv.nirNumber);
    let gestEntry = gestByNirCode.get(expectedNirCode);
    let matchedNirCode = expectedNirCode;

    if (!gestEntry) {
      const nn = String(inv.nirNumber).padStart(2, '0');
      for (const [k, v] of gestByNirCode.entries()) {
        if (k.length >= 4 && k.endsWith(nn)) {
          gestEntry = v;
          matchedNirCode = k;
          break;
        }
      }
    }

    const gestSum = gestEntry ? Number(gestEntry.sum.toFixed(2)) : 0;
    const gestCount = gestEntry ? gestEntry.count : 0;
    const diff = Number((nirTotal - gestSum).toFixed(2));
    const hasMismatch = (gestCount > 0 || nirTotal > 0) && Math.abs(diff) > 0.05;

    if (hasMismatch) {
      issues.push({
        severity: 'error',
        code: 'TOTAL_MISMATCH',
        sheetName: inv.sheetName,
        nirCode: matchedNirCode,
        gestCount,
        gestSum,
        canRebuildFromGestiune: gestCount > 0,
        message: `${inv.sheetName}: totalul foii (${nirTotal.toFixed(2)} lei) diferă de intrările din Gestiune pe codul ${matchedNirCode} (${gestSum.toFixed(2)} lei, diferență ${diff > 0 ? '+' : ''}${diff.toFixed(2)} lei).`
      });
    }

    // Verificăm eventuale resturi de overflow (bug-ul vechi > 22 poziții)
    if (ws && content) {
      const { totalRow, cumulatRow } = content;
      const staleOnTotal = ['A', 'C', 'D', 'E', 'G'].some((col) => {
        const v = ws.getCell(`${col}${totalRow}`).value;
        return v !== null && v !== undefined && String(v).trim() !== '';
      });
      const staleOnCumulat = ['A', 'B', 'C', 'D', 'E', 'G'].some((col) => {
        const v = ws.getCell(`${col}${cumulatRow}`).value;
        return v !== null && v !== undefined && String(v).trim() !== '';
      });
      let staleBelow = false;
      const maxRow = ws.rowCount || cumulatRow;
      for (let r = cumulatRow + 1; r <= maxRow; r++) {
        for (let c = 1; c <= 7; c++) {
          const v = ws.getRow(r).getCell(c).value;
          if (v !== null && v !== undefined && String(v).trim() !== '') {
            staleBelow = true;
            break;
          }
        }
        if (staleBelow) break;
      }

      if (staleOnTotal || staleOnCumulat || staleBelow) {
        const lastItemName = String(ws.getCell(`B${totalRow - 1}`).value || '').trim();
        const isLegacyOverflow = lastItemName.length > 0;
        issues.push({
          severity: 'warning',
          code: 'OVERFLOW_RESIDUE',
          sheetName: inv.sheetName,
          isLegacyOverflow,
          nirCode: matchedNirCode,
          gestCount,
          gestSum,
          canRebuildFromGestiune: isLegacyOverflow && gestCount > 0,
          message: isLegacyOverflow
            ? `${inv.sheetName}: NIR vechi cu depășire peste rândul TOTAL (${totalRow}) — articolele suplimentare au fost suprascrise peste TOTAL/Cumulat. Folosește „Reconstruiește din Gestiune” pentru reparare completă.`
            : `${inv.sheetName}: detectate celule reziduale pe/sub rândul TOTAL (${totalRow}). Apasă „Aliniază & Repară Formatul” pentru curățare automată.`
        });
      }
    }

    nirSummaries.push({
      sheetName: inv.sheetName,
      nirNumber: inv.nirNumber,
      nirCode: matchedNirCode,
      invoiceNumber: inv.invoiceNumber || '',
      supplierName: inv.supplierName || '',
      invoiceDate: inv.invoiceDate || '',
      itemsCount,
      nirTotal: Number(nirTotal.toFixed(2)),
      gestSum,
      gestCount,
      diff,
      ok: !hasMismatch
    });
  }

  // 3. Verificăm goluri de numerotare între cel mai mic și cel mai mare NIR
  if (nirNums.length >= 2) {
    const sorted = [...new Set(nirNums)].sort((a, b) => a - b);
    const missing = [];
    for (let n = sorted[0]; n <= sorted[sorted.length - 1]; n++) {
      if (!sorted.includes(n)) missing.push(n);
    }
    if (missing.length > 0 && missing.length <= 15) {
      issues.push({
        severity: 'warning',
        code: 'NUMBER_GAP',
        message: `Lipsesc numere de NIR din serie: ${missing.join(', ')}.`
      });
    }
  }

  nirSummaries.sort((a, b) => b.nirNumber - a.nirNumber);

  return {
    ok: issues.filter((i) => i.severity === 'error').length === 0,
    totalNirs: analysis.existingInvoices.length,
    totalGestiuneProducts,
    issues,
    nirSummaries
  };
}

// Anulează ultimul NIR înregistrat: șterge foaia NIR și rândurile aferente din Gestiune, actualizând formulele TOTAL
export function undoLastNir(workbook) {
  const analysis = analyzeWorkbookInstance(workbook);
  if (!analysis.lastNirSheetName || !analysis.maxNirNum) {
    throw new Error('Nu există niciun NIR înregistrat pentru a fi anulat.');
  }

  const lastSheet = workbook.getWorksheet(analysis.lastNirSheetName);
  if (!lastSheet) {
    throw new Error(`Foaia "${analysis.lastNirSheetName}" nu a fost găsită.`);
  }

  const nirGestiuneCode = calculateNirGestiuneCode(analysis.yearStr, analysis.monthStr, analysis.maxNirNum);
  const gestiuneSheet = getGestiuneSheet(workbook);
  let removedGestiuneRows = 0;

  if (gestiuneSheet) {
    const scanEnd = analysis.totalRowNumber ? analysis.totalRowNumber - 1 : gestiuneSheet.rowCount;
    const rowsToDelete = [];

    for (let r = 5; r <= scanEnd; r++) {
      const codeCell = String(gestiuneSheet.getRow(r).getCell(3).value || '').trim();
      if (codeCell === String(nirGestiuneCode)) {
        rowsToDelete.push(r);
      }
    }

    // Ștergem de jos în sus pentru a păstra indecșii nealterați
    for (let i = rowsToDelete.length - 1; i >= 0; i--) {
      gestiuneSheet.spliceRows(rowsToDelete[i], 1);
      removedGestiuneRows++;
    }

    // Re-identificăm rândul TOTAL și ultimul rând de produs pentru a reface formulele SUM
    let newTotalRowIdx = null;
    let lastProdRow = 4;
    gestiuneSheet.eachRow((row, rowNumber) => {
      const c1 = String(row.getCell(1).value || '').trim();
      const f7 = row.getCell(7).formula || (typeof row.getCell(7).value === 'object' && row.getCell(7).value?.formula) || '';
      const f10 = row.getCell(10).formula || (typeof row.getCell(10).value === 'object' && row.getCell(10).value?.formula) || '';

      if (/^TOTAL$/i.test(c1) || /SUM\s*\(/i.test(f7) || /SUM\s*\(/i.test(f10)) {
        newTotalRowIdx = rowNumber;
      } else if (rowNumber >= 5 && (!newTotalRowIdx || rowNumber < newTotalRowIdx) && c1 && !/Intocmit/i.test(c1)) {
        lastProdRow = Math.max(lastProdRow, rowNumber);
      }
    });

    if (newTotalRowIdx) {
      const endProd = Math.max(5, lastProdRow);
      const tRow = gestiuneSheet.getRow(newTotalRowIdx);
      tRow.getCell(7).value = { formula: `SUM(G5:G${endProd})` };
      tRow.getCell(10).value = { formula: `SUM(J5:J${endProd})` };
      tRow.getCell(13).value = { formula: `SUM(M5:M${endProd})` };
      tRow.getCell(16).value = { formula: `SUM(P5:P${endProd})` };
      [7, 10, 13, 16].forEach((c) => {
        tRow.getCell(c).alignment = { horizontal: 'right', vertical: 'middle' };
        tRow.getCell(c).numFmt = '#,##0.00';
      });
      tRow.commit();
    }
  }

  workbook.removeWorksheet(lastSheet.id);

  return {
    removedNirSheet: analysis.lastNirSheetName,
    removedNirNum: analysis.maxNirNum,
    removedGestiuneCode: nirGestiuneCode,
    removedGestiuneRows
  };
}

// Reconstruiește integral o foaie NIR din intrările existente ale foii Gestiune (repară sigur NIR-urile vechi cu depășire > 22 poziții)
export function rebuildNirSheetFromGestiune(workbook, sheetName) {
  if (!workbook) throw new Error('Registrul Excel nu este încărcat.');

  let ws = workbook.getWorksheet(sheetName);
  if (!ws) {
    const cleanNum = String(sheetName).replace(/\D+/g, '');
    ws = workbook.getWorksheet(cleanNum) || workbook.getWorksheet(`Nir ${cleanNum}`);
  }
  if (!ws) throw new Error(`Foaia NIR „${sheetName}” nu a fost găsită.`);

  const numMatch = ws.name.trim().match(/^(?:Nir\s*)?([0-9]+)$/i);
  const nirNumber = numMatch ? parseInt(numMatch[1], 10) : parseInt(String(sheetName).replace(/\D+/g, ''), 10);
  if (!Number.isFinite(nirNumber) || nirNumber <= 0) {
    throw new Error(`Nu s-a putut determina numărul NIR pentru foaia „${ws.name}”.`);
  }

  const analysis = analyzeWorkbookInstance(workbook);
  const gestiuneSheet = getGestiuneSheet(workbook);
  if (!gestiuneSheet) {
    throw new Error('Foaia Gestiune nu a fost găsită în registru.');
  }

  const endRow = analysis.totalRowNumber ? analysis.totalRowNumber - 1 : gestiuneSheet.rowCount;
  const expectedNirCode = calculateNirGestiuneCode(analysis.yearStr, analysis.monthStr, nirNumber);
  const nn = String(nirNumber).padStart(2, '0');

  let matchedNirCode = expectedNirCode;
  const rowsByCode = new Map();
  for (let r = 5; r <= endRow; r++) {
    const row = gestiuneSheet.getRow(r);
    const name = String(row.getCell(1).value || '').trim();
    if (!name || /Intocmit/i.test(name) || /^TOTAL$/i.test(name)) continue;
    const nirCode = String(row.getCell(3).value || '').trim();
    if (!nirCode) continue;
    if (!rowsByCode.has(nirCode)) rowsByCode.set(nirCode, []);
    rowsByCode.get(nirCode).push(row);
  }

  let matchedRows = rowsByCode.get(expectedNirCode) || [];
  if (matchedRows.length === 0) {
    for (const [k, list] of rowsByCode.entries()) {
      if (k.length >= 4 && k.endsWith(nn)) {
        matchedNirCode = k;
        matchedRows = list;
        break;
      }
    }
  }

  if (matchedRows.length === 0) {
    throw new Error(`Nu s-au găsit articole în Gestiune pentru ${ws.name} (cod ${expectedNirCode}).`);
  }

  const items = matchedRows.map((row) => {
    const name = String(row.getCell(1).value || '').trim();
    const cod = String(row.getCell(2).value || '').trim();
    const um = String(row.getCell(4).value || 'BUC.').trim();
    const quantity = getNumericCellValue(row.getCell(8));
    const unitPrice = getNumericCellValue(row.getCell(9));
    const valInRaw = getNumericCellValue(row.getCell(10));
    const total = valInRaw !== 0 ? valInRaw : quantity * unitPrice;
    return { name, cod, um, quantity, unitPrice, total: Number(total.toFixed(2)) };
  });

  // Curățăm zona veche de produse + TOTAL/Cumulat + eventuale reziduuri sub rândul 38
  const clearEnd = Math.max(ws.rowCount || 38, 38, 15 + items.length + 5);
  for (let r = 15; r <= clearEnd; r++) {
    const row = ws.getRow(r);
    for (let c = 1; c <= 10; c++) {
      const cell = row.getCell(c);
      cell.value = null;
      cell.border = undefined;
    }
  }

  const firstItemRow = 15;
  const lastItemRow = Math.max(36, firstItemRow + items.length - 1);
  const totalRow = lastItemRow + 1;
  const cumulatRow = totalRow + 1;

  let sumTotal = 0;
  for (let r = firstItemRow; r <= lastItemRow; r++) {
    const idx = r - firstItemRow;
    const item = items[idx];

    ws.getCell(`A${r}`).value = idx + 1;
    ws.getCell(`A${r}`).font = { name: 'Arial', size: 8 };
    ws.getCell(`A${r}`).alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getCell(`A${r}`).border = NIR_THIN_BORDER;

    if (item) {
      sumTotal += item.total;
      ws.getCell(`B${r}`).value = sanitizeExcelText(item.name);
      ws.getCell(`C${r}`).value = sanitizeExcelText(item.um || 'BUC.');
      ws.getCell(`D${r}`).value = item.quantity;
      ws.getCell(`E${r}`).value = item.unitPrice;
      ws.getCell(`F${r}`).value = { formula: `D${r}*E${r}`, result: item.total };
      ws.getCell(`G${r}`).value = item.cod;
    } else {
      ws.getCell(`B${r}`).value = null;
      ws.getCell(`C${r}`).value = null;
      ws.getCell(`D${r}`).value = null;
      ws.getCell(`E${r}`).value = null;
      ws.getCell(`F${r}`).value = { formula: `D${r}*E${r}`, result: 0 };
      ws.getCell(`G${r}`).value = null;
    }
  }

  ['A', 'B', 'C', 'D', 'E', 'F', 'G'].forEach((col) => {
    ws.getCell(`${col}${totalRow}`).border = NIR_THIN_BORDER;
  });
  ws.getCell(`B${totalRow}`).value = 'TOTAL';
  ws.getCell(`B${totalRow}`).font = { name: 'Arial', size: 8, bold: true };
  ws.getCell(`B${totalRow}`).alignment = { horizontal: 'left', vertical: 'middle' };
  ws.getCell(`F${totalRow}`).value = {
    formula: `SUM(F${firstItemRow}:F${lastItemRow})`,
    result: Number(sumTotal.toFixed(2))
  };
  ws.getCell(`F${totalRow}`).font = { name: 'Arial', size: 8, bold: true };
  ws.getCell(`F${totalRow}`).alignment = { horizontal: 'right', vertical: 'middle' };
  ws.getCell(`F${totalRow}`).numFmt = '#,##0.00';

  // Identificăm foaia NIR anterioară și foaia NIR următoare pentru a păstra lanțul Cumulat corect
  const nirSheets = [];
  workbook.eachSheet((s) => {
    const m = s.name.trim().match(/^(?:Nir\s*)?([0-9]+)$/i);
    if (m) nirSheets.push({ num: parseInt(m[1], 10), sheet: s });
  });
  nirSheets.sort((a, b) => a.num - b.num);

  let prevEntry = null;
  let nextEntry = null;
  for (const entry of nirSheets) {
    if (entry.num < nirNumber) prevEntry = entry;
    if (entry.num > nirNumber && !nextEntry) nextEntry = entry;
  }

  const fCumulat = ws.getCell(`F${cumulatRow}`);
  if (prevEntry) {
    const prevBounds = getNirTableBounds(prevEntry.sheet);
    fCumulat.value = { formula: `F${totalRow}+'${prevEntry.sheet.name}'!F${prevBounds.cumulatRow}` };
  } else {
    fCumulat.value = { formula: `F${totalRow}` };
  }
  fCumulat.font = { name: 'Arial', size: 8, bold: false };
  fCumulat.alignment = { horizontal: 'right', vertical: 'middle' };
  fCumulat.numFmt = '#,##0.00';

  if (nextEntry) {
    const nextBounds = getNirTableBounds(nextEntry.sheet);
    const nextCumulatCell = nextEntry.sheet.getCell(`F${nextBounds.cumulatRow}`);
    nextCumulatCell.value = {
      formula: `F${nextBounds.totalRow}+'${ws.name}'!F${cumulatRow}`
    };
  }

  repairAllWorkbookFormatting(workbook);

  return {
    sheetName: ws.name,
    nirNumber,
    nirCode: matchedNirCode,
    itemsCount: items.length,
    total: Number(sumTotal.toFixed(2)),
    totalRow,
    cumulatRow
  };
}
