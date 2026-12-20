import React, { useState, useMemo, useEffect } from 'react';
import { Search, FolderOutput, Table2, FolderOpen } from 'lucide-react';
import { getGestiuneSheet } from '../services/excelEngine';
import styles from './GestiuneView.module.css';

function readCell(cell) {
  const v = cell?.value;
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') {
    if (v.result !== undefined && v.result !== null) return String(v.result);
    return v.formula ? `=${v.formula}` : '';
  }
  return String(v);
}

function toNum(val) {
  const n = Number(String(val || '').replace(/\s+/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

export function GestiuneView({
  excelState,
  onDownloadExcel,
  onSaveExcelAs,
  onConnectExcel,
  initialQuery = null
}) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (initialQuery && typeof initialQuery === 'object' && initialQuery.query) {
      setQuery(initialQuery.query);
    }
  }, [initialQuery]);

  const { rows, totalRow } = useMemo(() => {
    if (!excelState.connected || !excelState.workbook) {
      return { rows: [], totalRow: null };
    }
    const sheet = getGestiuneSheet(excelState.workbook);
    if (!sheet) return { rows: [], totalRow: null };

    const parsedRows = [];
    let foundTotal = null;

    sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber < 5) return;
      const name = readCell(row.getCell(1)).trim();
      if (!name || /Intocmit/i.test(name)) return;

      const f7 = row.getCell(7).formula || (typeof row.getCell(7).value === 'object' && row.getCell(7).value?.formula) || '';
      const f10 = row.getCell(10).formula || (typeof row.getCell(10).value === 'object' && row.getCell(10).value?.formula) || '';
      const isTotal = /^TOTAL$/i.test(name) || /SUM\s*\(/i.test(f7) || /SUM\s*\(/i.test(f10);

      const rec = {
        rowNumber,
        name,
        cod: readCell(row.getCell(2)),
        nir: readCell(row.getCell(3)),
        um: readCell(row.getCell(4)),
        siVal: toNum(readCell(row.getCell(7))),
        inQty: toNum(readCell(row.getCell(8))),
        inPrice: toNum(readCell(row.getCell(9))),
        inVal: toNum(readCell(row.getCell(10))),
        outQty: toNum(readCell(row.getCell(11))),
        outVal: toNum(readCell(row.getCell(13))),
        sfQty: toNum(readCell(row.getCell(14))),
        sfVal: toNum(readCell(row.getCell(16)))
      };

      if (isTotal) {
        foundTotal = rec;
      } else {
        parsedRows.push(rec);
      }
    });

    return { rows: parsedRows, totalRow: foundTotal };
  }, [excelState.connected, excelState.workbook, excelState.nirSheetsCount, excelState.maxCod]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      r.name.toLowerCase().includes(q) ||
      r.cod.toLowerCase().includes(q) ||
      r.nir.toLowerCase().includes(q)
    );
  }, [rows, query]);

  const summary = useMemo(() => {
    return filtered.reduce(
      (acc, r) => ({
        siVal: acc.siVal + (r.siVal || 0),
        inVal: acc.inVal + (r.inVal !== null ? r.inVal : ((r.inQty || 0) * (r.inPrice || 0))),
        outVal: acc.outVal + (r.outVal || 0),
        sfVal: acc.sfVal + (r.sfVal !== null ? r.sfVal : ((r.sfQty || 0) * (r.inPrice || 0)))
      }),
      { siVal: 0, inVal: 0, outVal: 0, sfVal: 0 }
    );
  }, [filtered]);

  if (!excelState.connected) {
    return (
      <div className={styles.emptyCard}>
        <Table2 size={34} className={styles.emptyIcon} />
        <h3>Niciun registru Excel conectat</h3>
        <p>Conectează fișierul de gestiune pentru a vizualiza și căuta produsele din foaia Gestiune.</p>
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
            placeholder="Caută după denumire produs, cod produs sau cod NIR..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className={styles.toolbarRight}>
          <span className={`${styles.countBadge} tabularNums`}>
            {filtered.length} / {rows.length} poziții
          </span>
          <button type="button" className={styles.downloadBtn} onClick={onSaveExcelAs || onDownloadExcel}>
            <FolderOutput size={15} /> Salvează ca... (.xlsx)
          </button>
        </div>
      </div>

      <div className={styles.tableCard}>
        <div className={styles.tableScroll}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th style={{ width: '48px', textAlign: 'center' }}>#</th>
                <th>Denumire Produs</th>
                <th style={{ width: '82px', textAlign: 'center' }}>Cod</th>
                <th style={{ width: '84px', textAlign: 'center' }}>NIR</th>
                <th style={{ width: '64px', textAlign: 'center' }}>U/M</th>
                <th style={{ width: '90px', textAlign: 'right' }}>Intrări Cant.</th>
                <th style={{ width: '96px', textAlign: 'right' }}>Preț Intrare</th>
                <th style={{ width: '108px', textAlign: 'right' }}>Valoare Intrări</th>
                <th style={{ width: '90px', textAlign: 'right' }}>Stoc Final</th>
                <th style={{ width: '112px', textAlign: 'right' }}>Val. Stoc Final</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className={styles.noResults}>
                    Niciun produs găsit pentru „{query}”.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => (
                  <tr key={r.rowNumber}>
                    <td className={`${styles.mutedCell} tabularNums`}>{r.rowNumber}</td>
                    <td className={styles.nameCell} title={r.name}>{r.name}</td>
                    <td className={`${styles.centerCell} tabularNums`}>
                      <span className={styles.codePill}>{r.cod || '—'}</span>
                    </td>
                    <td className={`${styles.centerCell} tabularNums`}>{r.nir || '—'}</td>
                    <td className={styles.centerCell}>{r.um || '—'}</td>
                    <td className={`${styles.numCell} tabularNums`}>{r.inQty !== null ? r.inQty.toFixed(2) : '—'}</td>
                    <td className={`${styles.numCell} tabularNums`}>{r.inPrice !== null ? r.inPrice.toFixed(2) : '—'}</td>
                    <td className={`${styles.valCell} tabularNums`}>
                      {r.inVal !== null ? r.inVal.toFixed(2) : (r.inQty !== null && r.inPrice !== null ? (r.inQty * r.inPrice).toFixed(2) : '0.00')}
                    </td>
                    <td className={`${styles.numCell} tabularNums`}>{r.sfQty !== null ? r.sfQty.toFixed(2) : '—'}</td>
                    <td className={`${styles.valCell} tabularNums`}>
                      {r.sfVal !== null ? r.sfVal.toFixed(2) : '0.00'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr className={styles.totalRow}>
                <td colSpan={7} className={styles.totalLabel}>
                  TOTAL {query.trim() ? 'FILTRAT' : 'REGISTRU'} ({filtered.length} produse)
                  {totalRow && !query.trim() && <span className={styles.totalHint}> • rând Excel {totalRow.rowNumber}</span>}
                </td>
                <td className={`${styles.totalVal} tabularNums`}>{summary.inVal.toFixed(2)}</td>
                <td></td>
                <td className={`${styles.totalVal} tabularNums`}>{summary.sfVal.toFixed(2)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </section>
  );
}
