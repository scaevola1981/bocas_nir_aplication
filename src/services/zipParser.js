// zipParser.js - Import direct al arhivelor .zip descărcate din SPV ANAF (100% client-side)
import JSZip from 'jszip';
import { parseInvoiceXml } from './xmlParser.js';

export async function parseInvoiceZip(arrayBuffer, originalFileName = '') {
  const zip = await JSZip.loadAsync(arrayBuffer);

  const xmlEntries = Object.values(zip.files).filter((entry) => {
    if (entry.dir) return false;
    const name = entry.name || '';
    if (name.includes('__MACOSX/')) return false;
    if (!/\.xml$/i.test(name)) return false;
    if (/semnatura/i.test(name)) return false;
    return true;
  });

  const parsedInvoices = [];
  for (const entry of xmlEntries) {
    const xmlText = await entry.async('text');
    // Ignoră fișierele XML care reprezintă doar semnătura digitală (fără element Invoice)
    const isSignatureOnly = /<(?:\w+:)?Signature\b/i.test(xmlText) && !/<(?:\w+:)?Invoice\b/i.test(xmlText);
    if (isSignatureOnly) continue;

    if (!/<(?:\w+:)?Invoice\b/i.test(xmlText)) continue;

    const parsed = parseInvoiceXml(xmlText);
    if (parsed && Array.isArray(parsed.items) && parsed.items.length > 0) {
      const displayName = xmlEntries.length > 1
        ? `${originalFileName} → ${entry.name}`
        : (originalFileName || entry.name);
      parsedInvoices.push({
        ...parsed,
        originalFileName: displayName,
        sourceFormat: 'SPV ZIP (XML)'
      });
    }
  }

  if (parsedInvoices.length === 0) {
    throw new Error('Arhiva ZIP nu conține un fișier XML e-Factura (UBL) valid.');
  }

  return parsedInvoices;
}
