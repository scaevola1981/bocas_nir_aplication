import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, FileSpreadsheet, Printer } from 'lucide-react';
import styles from './NirViewModal.module.css';

const DEFAULT_HEADER = ['S.C. BOCAS PROJECT SRL'];

export function NirViewModal({ nirData, onClose }) {
  useEffect(() => {
    if (!nirData) return undefined;
    document.body.classList.add('printing-nir');
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.classList.remove('printing-nir');
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [nirData, onClose]);

  if (!nirData) return null;

  const computedTotal = nirData.computedTotal !== undefined
    ? Number(nirData.computedTotal)
    : nirData.items.reduce((acc, item) => acc + Number(item.total || 0), 0);

  const headerLines = (nirData.companyHeader && nirData.companyHeader.length > 0)
    ? nirData.companyHeader
    : DEFAULT_HEADER;

  const handlePrint = () => {
    window.print();
  };

  const printSheet = createPortal(
    <div id="nir-print-sheet" className={`nir-print-portal ${styles.printSheet}`}>
      <div className={styles.printHeader}>
        <div className={styles.printLogoBox}>
          <img
            src={`${import.meta.env.BASE_URL}bocas-logo-transparent.png`}
            alt="Bocas Project"
            className={styles.printLogo}
          />
        </div>
        <div className={styles.printCompany}>
          {headerLines.map((line, i) => (
            <div key={i} className={i === 0 ? styles.printCompanyName : styles.printCompanyLine}>
              {line}
            </div>
          ))}
        </div>
      </div>

      <div className={styles.printTitleRow}>
        <h1>NOTĂ DE INTRARE RECEPȚIE</h1>
        <div className={styles.printNirNo}>Nr. {nirData.nirNum}</div>
      </div>

      <div className={styles.printMeta}>
        <div>Se recepționează mărfurile furnizate de: <strong>{nirData.supplierName || '—'}</strong></div>
        <div>Conform facturii: <strong>{nirData.invoiceNumber || '—'}</strong> din data de <strong>{nirData.invoiceDate || '—'}</strong></div>
      </div>

      <table className={styles.printTable}>
        <thead>
          <tr>
            <th style={{ width: '7%' }}>Nr. crt.</th>
            <th style={{ width: '39%' }}>Denumire produs</th>
            <th style={{ width: '8%' }}>U/M</th>
            <th style={{ width: '11%' }}>Cantitate</th>
            <th style={{ width: '11%' }}>Preț unitar</th>
            <th style={{ width: '13%' }}>Valoare fără TVA</th>
            <th style={{ width: '11%' }}>Cod intrare</th>
          </tr>
        </thead>
        <tbody>
          {nirData.items.map((item, i) => (
            <tr key={i}>
              <td style={{ textAlign: 'center' }}>{item.idx || i + 1}</td>
              <td>{item.name}</td>
              <td style={{ textAlign: 'center' }}>{item.um}</td>
              <td style={{ textAlign: 'right' }}>{Number(item.quantity || 0).toFixed(2)}</td>
              <td style={{ textAlign: 'right' }}>{Number(item.unitPrice || 0).toFixed(2)}</td>
              <td style={{ textAlign: 'right' }}>{Number(item.total || (item.quantity * item.unitPrice) || 0).toFixed(2)}</td>
              <td style={{ textAlign: 'center' }}>{item.cod}</td>
            </tr>
          ))}
          <tr className={styles.printTotalRow}>
            <td></td>
            <td><strong>TOTAL</strong></td>
            <td></td>
            <td></td>
            <td></td>
            <td style={{ textAlign: 'right' }}><strong>{computedTotal.toFixed(2)}</strong></td>
            <td></td>
          </tr>
        </tbody>
      </table>

      <div className={styles.printSignatures}>
        <div>
          <strong>Comisia de recepție</strong>
          <div className={styles.sigLine}></div>
        </div>
        <div>
          <strong>Gestionar</strong>
          <div className={styles.sigLine}></div>
        </div>
      </div>
    </div>,
    document.body
  );

  return (
    <>
      <div
        className={`${styles.modalOverlay} no-print`}
        onClick={onClose}
        role="dialog"
        aria-modal="true"
        aria-label={`NIR ${nirData.nirNum}`}
      >
        <div className={styles.modalCard} onClick={(e) => e.stopPropagation()}>
          <div className={styles.modalHeader}>
            <div className={styles.brandRow}>
              <div className={styles.iconCircle}>
                <FileSpreadsheet size={20} />
              </div>
              <div>
                <h2 className={styles.title}>NIR {nirData.nirNum} ({nirData.sheetName})</h2>
                <p className={styles.sub}>Previzualizare și tipărire oficială A4</p>
              </div>
            </div>

            <div className={styles.headerActions}>
              <button type="button" className={styles.printBtn} onClick={handlePrint}>
                <Printer size={16} />
                <span>Printează / PDF (A4)</span>
              </button>
              <button type="button" className={styles.closeBtn} onClick={onClose} title="Închide">
                <X size={18} />
              </button>
            </div>
          </div>

          <div className={styles.body}>
            <div className={styles.metaGrid}>
              <div className={styles.metaItem}>
                <span className={styles.metaLabel}>Furnizor</span>
                <span className={styles.metaValue}>{nirData.supplierName || '—'}</span>
              </div>
              <div className={styles.metaItem}>
                <span className={styles.metaLabel}>Nr. Factură</span>
                <span className={styles.metaValue}>{nirData.invoiceNumber || '—'}</span>
              </div>
              <div className={styles.metaItem}>
                <span className={styles.metaLabel}>Dată Factură</span>
                <span className={styles.metaValue}>{nirData.invoiceDate || '—'}</span>
              </div>
              <div className={styles.metaItem}>
                <span className={styles.metaLabel}>Poziții</span>
                <span className={`${styles.metaValue} tabularNums`}>{nirData.items.length}</span>
              </div>
              <div className={styles.metaItem}>
                <span className={styles.metaLabel}>Total fără TVA</span>
                <span className={`${styles.metaValue} ${styles.metaTotal} tabularNums`}>
                  {computedTotal.toFixed(2)} lei
                </span>
              </div>
            </div>

            <div className={styles.tableScroll}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th style={{ width: '44px', textAlign: 'center' }}>#</th>
                    <th>Denumire Produs</th>
                    <th style={{ width: '72px', textAlign: 'center' }}>U/M</th>
                    <th style={{ width: '96px', textAlign: 'right' }}>Cantitate</th>
                    <th style={{ width: '110px', textAlign: 'right' }}>Preț Unitar</th>
                    <th style={{ width: '126px', textAlign: 'right' }}>Valoare fără TVA</th>
                    <th style={{ width: '90px', textAlign: 'center' }}>Cod</th>
                  </tr>
                </thead>
                <tbody>
                  {nirData.items.map((item, i) => (
                    <tr key={i}>
                      <td className={`${styles.centerCell} tabularNums`}>{item.idx || i + 1}</td>
                      <td className={styles.prodName}>{item.name}</td>
                      <td className={styles.centerCell}>{item.um}</td>
                      <td className={`${styles.rightCell} tabularNums`}>{Number(item.quantity || 0).toFixed(2)}</td>
                      <td className={`${styles.rightCell} tabularNums`}>{Number(item.unitPrice || 0).toFixed(2)}</td>
                      <td className={`${styles.valCell} tabularNums`}>
                        {Number(item.total || (item.quantity * item.unitPrice) || 0).toFixed(2)} lei
                      </td>
                      <td className={styles.centerCell}>
                        <span className={`${styles.codBadge} tabularNums`}>{item.cod}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className={styles.modalFooter}>
            <div className={styles.footerTotal}>
              Total fără TVA: <strong className="tabularNums">{computedTotal.toFixed(2)} lei</strong>
            </div>
            <button type="button" className={styles.closeFooterBtn} onClick={onClose}>
              Închide
            </button>
          </div>
        </div>
      </div>
      {printSheet}
    </>
  );
}
