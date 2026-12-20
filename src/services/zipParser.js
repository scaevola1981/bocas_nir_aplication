// zipParser.js - Import direct al arhivelor .zip descărcate din SPV ANAF (100% client-side, cu protecție anti-ZIP-bomb)
import JSZip from 'jszip';
import { parseInvoiceXml } from './xmlParser.js';

export const MAX_ZIP_BYTES = 25 * 1024 * 1024;      // 25 MB arhivă
export const MAX_XML_ENTRIES = 50;                    // max 50 fișiere XML per arhivă
export const MAX_XML_TEXT_BYTES = 10 * 1024 * 1024;   // 10 MB text XML dezarhivat

export async function parseInvoiceZip(arrayBuffer, originalFileName = '') {
  const byteLength = arrayBuffer?.byteLength ?? arrayBuffer?.length ?? 0;
  if (byteLength > MAX_ZIP_BYTES) {
    throw new Error(`Arhiva ZIP depășește limita de siguranță (${(MAX_ZIP_BYTES / (1024 * 1024)).toFixed(0)} MB).`);
  }

  const zip = await JSZip.loadAsync(arrayBuffer);

  const xmlEntries = Object.values(zip.files).filter((entry) => {
    if (entry.dir) return false;
    const name = entry.name || '';
    if (name.includes('__MACOSX/')) return false;
    if (!/\.xml$/i.test(name)) return false;
    if (/semnatura/i.test(name)) return false;
    return true;
  });

  if (xmlEntries.length > MAX_XML_ENTRIES) {
    throw new Error(`Arhiva ZIP conține prea multe fișiere XML (${xmlEntries.length}; limita este ${MAX_XML_ENTRIES}).`);
  }

  const parsedInvoices = [];
  for (const entry of xmlEntries) {
    const xmlText = await entry.async('text');
    if (xmlText.length > MAX_XML_TEXT_BYTES) {
      throw new Error(`Fișierul XML „${entry.name}” din arhivă depășește limita de siguranță (${(MAX_XML_TEXT_BYTES / (1024 * 1024)).toFixed(0)} MB).`);
    }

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
