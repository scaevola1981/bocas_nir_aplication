import React, { useState, useMemo } from 'react';
import {
  Search, Eye, Undo2, AlertTriangle, CheckCircle2, Archive, FolderOpen
} from 'lucide-react';
import styles from './NirArchiveView.module.css';

export function NirArchiveView({
  excelState,
  auditResult,
  onViewSheet,
  onUndoLastNir,
  undoing,
  onConnectExcel
}) {
  const [query, setQuery] = useState('');

  const summaries = auditResult?.nirSummaries || [];
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return summaries;
    return summaries.filter((s) =>
      String(s.nirNumber).includes(q) ||
      s.supplierName.toLowerCase().includes(q) ||
      s.invoiceNumber.toLowerCase().includes(q) ||
      s.invoiceDate.toLowerCase().includes(q)
    );
  }, [summaries, query]);

  if (!excelState.connected) {
    return (
      <div className={styles.emptyCard}>
        <Archive size={34} className={styles.emptyIcon} />
        <h3>Niciun registru Excel conectat</h3>
        <p>Conectează fișierul Excel pentru a răsfoi, verifica și printa toate NIR-urile din lună.</p>
        <button type="button" className={styles.primaryBtn} onClick={onConnectExcel}>
          <FolderOpen size={16} /> Alege Fișierul Excel
        </button>
      </div>
    );
  }

  return (
    <section className={styles.wrapper}>
      <div className={styles.toolbar}>
        <div className={styles.searchBox}>
          <Search size={16} className={styles.searchIcon} />
          <input
            type="text"
            placeholder="Caută după nr. NIR, furnizor, nr. factură sau dată..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        {excelState.maxNirNum > 0 && (
          <button
            type="button"
            className={styles.undoBtn}
            onClick={onUndoLastNir}
            disabled={undoing}
            title={`Șterge NIR ${excelState.maxNirNum} și rândurile lui din Gestiune (se salvează backup automat înainte)`}
          >
            <Undo2 size={15} />
            <span>{undoing ? 'Se anulează...' : `Anulează ultimul (NIR ${excelState.maxNirNum})`}</span>
          </button>
        )}
      </div>

      <div className={styles.tableCard}>
        <div className={styles.tableScroll}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th style={{ width: '90px' }}>NIR</th>
                <th style={{ width: '110px' }}>Dată</th>
                <th>Furnizor</th>
                <th style={{ width: '130px' }}>Nr. Factură</th>
                <th style={{ width: '80px', textAlign: 'center' }}>Poziții</th>
                <th style={{ width: '126px', textAlign: 'right' }}>Total fără TVA</th>
                <th style={{ width: '112px', textAlign: 'center' }}>Reconciliere</th>
                <th style={{ width: '130px', textAlign: 'right' }}>Acțiuni</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className={styles.noResults}>
                    {summaries.length === 0
                      ? 'Nu există încă NIR-uri completate în acest registru.'
                      : `Niciun NIR găsit pentru „${query}”.`}
                  </td>
                </tr>
              ) : (
                filtered.map((s) => {
                  const isLatest = s.nirNumber === excelState.maxNirNum;
                  return (
                    <tr key={s.sheetName}>
                      <td>
                        <div className={styles.nirCell}>
                          <strong className="tabularNums">NIR {s.nirNumber}</strong>
                          {isLatest && <span className={styles.latestPill}>Ultimul</span>}
                        </div>
                      </td>
                      <td className="tabularNums">{s.invoiceDate || '—'}</td>
                      <td className={styles.supplierCell}>{s.supplierName || '—'}</td>
                      <td className="tabularNums">{s.invoiceNumber || '—'}</td>
                      <td className={`${styles.centerCell} tabularNums`}>{s.itemsCount}</td>
                      <td className={`${styles.valCell} tabularNums`}>{s.nirTotal.toFixed(2)} lei</td>
                      <td className={styles.centerCell}>
                        {s.ok ? (
                          <span className={styles.okPill}>
                            <CheckCircle2 size={13} /> OK
                          </span>
                        ) : (
                          <span
                            className={styles.warnPill}
                            title={`Gestiune (${s.nirCode}): ${s.gestSum.toFixed(2)} lei (diferență ${s.diff.toFixed(2)} lei)`}
                          >
                            <AlertTriangle size={13} /> Dif. {s.diff.toFixed(2)}
                          </span>
                        )}
                      </td>
                      <td className={styles.actionsCell}>
                        <button
                          type="button"
                          className={styles.viewBtn}
                          onClick={() => onViewSheet(s.sheetName)}
                        >
                          <Eye size={14} />
                          <span>Vezi / Print</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
