import React, { useState, useRef, useEffect } from 'react';
import { Table, Eye, CheckCircle2, ChevronRight, Download, ChevronDown, Check, Sparkles, RefreshCw } from 'lucide-react';
import { getGestiuneSheet } from '../services/excelEngine.js';
import styles from './LiveExcelExplorer.module.css';

export function LiveExcelExplorer({
  excelState,
  onDownloadExcel,
  onRepairFormatting,
  repairing,
  activeTab: externalActiveTab,
  onTabChange
}) {
  const defaultTab = excelState?.gestiuneSheetName || 'Gestiune';
  const [internalTab, setInternalTab] = useState(defaultTab);
  const activeTab = externalActiveTab !== undefined ? externalActiveTab : internalTab;
  const setActiveTab = onTabChange || setInternalTab;
  const [historyOpen, setHistoryOpen] = useState(false);
  const historyRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(event) {
      if (historyRef.current && !historyRef.current.contains(event.target)) {
        setHistoryOpen(false);
      }
    }
    if (historyOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [historyOpen]);

  if (!excelState.connected || !excelState.workbook) return null;

  const currentSheet = excelState.workbook.getWorksheet(activeTab) ||
    excelState.workbook.worksheets.find(s => s.name && s.name.trim().toLowerCase() === String(activeTab).trim().toLowerCase()) ||
    getGestiuneSheet(excelState.workbook);

  // Extract sheet rows
  const rowsData = [];
  if (currentSheet) {
    currentSheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      // Limit to columns 1 to 16
      const cells = [];
      for (let c = 1; c <= 16; c++) {
        const cell = row.getCell(c);
        let val = cell.value;
        if (typeof val === 'object' && val !== null) {
          val = val.result !== undefined ? val.result : (val.formula ? `=${val.formula}` : '');
        }
        cells.push(val !== null && val !== undefined ? String(val) : '');
      }
      rowsData.push({ rowNumber, cells });
    });
  }

  const gestiuneName = excelState?.gestiuneSheetName || 'Gestiune';
  const isGestiune = String(activeTab).trim().toLowerCase() === String(gestiuneName).trim().toLowerCase();

  return (
    <section className={styles.container} id="live-excel-explorer">
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <div className={styles.iconBox}>
            <Table size={20} color="var(--primary)" />
          </div>
          <div>
            <h3 className={styles.title}>Explorator Excel Live (Conținutul Fișierului de pe Desktop)</h3>
            <p className={styles.sub}>
              Vizualizează în timp real datele din <strong>{excelState.fileName}</strong> fără a avea nevoie de programul Excel instalat.
            </p>
          </div>
        </div>

        <div className={styles.headerBtnGroup}>
          {onRepairFormatting && (
            <button
              type="button"
              className={styles.repairBtn}
              onClick={onRepairFormatting}
              disabled={repairing}
              title="Mărește primele 2 rânduri de antet și aliniază cifrele la linia din dreapta pe toate foile NIR și Gestiune"
            >
              {repairing ? <RefreshCw className={styles.spinner} size={15} /> : <Sparkles size={15} />}
              <span>{repairing ? 'Se aliniază...' : 'Aliniază & Repară Formatul'}</span>
            </button>
          )}
          <button className={styles.downloadBtn} onClick={onDownloadExcel}>
            <Download size={15} /> Descarcă Fișierul (.xlsx)
          </button>
        </div>
      </div>

      {/* Sheet Tabs Bar: Show Gestiune & Latest NIR only */}
      {(() => {
        const isNirSheet = (name) => /^(?:Nir\s*)?[0-9]+$/i.test(String(name).trim());
        const latestNirName = excelState.lastNirSheetName || (excelState.maxNirNum > 0
          ? ((excelState.sheetsList || []).includes(String(excelState.maxNirNum)) ? String(excelState.maxNirNum) : `Nir ${excelState.maxNirNum}`)
          : null);
        const latestNirDisplay = excelState.maxNirNum > 0 ? `NIR ${excelState.maxNirNum}` : latestNirName;
        const gestiuneLabel = gestiuneName === 'G' ? 'Gestiune (G)' : gestiuneName;

        // Preluăm NIR-urile anterioare sortate descrescător (cele mai recente primele) și limitate la 10
        const allOlderNir = (excelState.sheetsList || [])
          .filter(name => isNirSheet(name) && name !== latestNirName)
          .sort((a, b) => {
            const numA = parseInt(String(a).replace(/\D+/g, '') || '0', 10);
            const numB = parseInt(String(b).replace(/\D+/g, '') || '0', 10);
            return numB - numA;
          });

        const olderNirSheets = allOlderNir.slice(0, 10);
        const hasSelectedOlder = isNirSheet(activeTab) && activeTab !== latestNirName;

        return (
          <div className={styles.tabBar}>
            {/* Tab Gestiune */}
            <button
              className={`${styles.tabBtn} ${isGestiune ? styles.tabActive : ''}`}
              onClick={() => setActiveTab(gestiuneName)}
            >
              <span>{gestiuneLabel}</span>
            </button>

            {/* Tab Ultimul NIR */}
            {latestNirName && (
              <button
                className={`${styles.tabBtn} ${activeTab === latestNirName ? styles.tabActive : ''}`}
                onClick={() => setActiveTab(latestNirName)}
              >
                <span>{latestNirDisplay}</span>
                <span className={styles.latestTag}>ULTIMUL NIR</span>
              </button>
            )}

            {/* Selector dropdown personalizat poziționat exact sub buton (limitat la max 10) */}
            {olderNirSheets.length > 0 && (
              <div className={styles.olderNirContainer} ref={historyRef}>
                <button
                  type="button"
                  className={`${styles.olderNirBtn} ${historyOpen ? styles.olderNirBtnOpen : ''} ${
                    hasSelectedOlder ? styles.olderNirBtnActive : ''
                  }`}
                  onClick={() => setHistoryOpen(prev => !prev)}
                  title="Afișează istoricul celor mai recente 10 NIR-uri arhivate"
                >
                  <span>
                    {hasSelectedOlder ? activeTab : `Istoric NIR-uri (${olderNirSheets.length})`}
                  </span>
                  <ChevronDown size={14} className={`${styles.chevron} ${historyOpen ? styles.chevronOpen : ''}`} />
                </button>

                {historyOpen && (
                  <div className={styles.dropdownMenu}>
                    <div className={styles.dropdownHeader}>
                      Ultimele {olderNirSheets.length} NIR-uri
                    </div>
                    <div className={styles.dropdownList}>
                      {olderNirSheets.map(name => {
                        const isSelected = activeTab === name;
                        return (
                          <button
                            key={name}
                            type="button"
                            className={`${styles.dropdownItem} ${isSelected ? styles.dropdownItemActive : ''}`}
                            onClick={() => {
                              setActiveTab(name);
                              setHistoryOpen(false);
                            }}
                          >
                            <span>{name}</span>
                            {isSelected && <Check size={14} className={styles.itemCheck} />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })()}

      {/* Sheet Content Viewer */}
      <div className={styles.tableScroll}>
        <table className={styles.table}>
          <tbody>
            {rowsData.map(({ rowNumber, cells }) => {
              const isHeader = isGestiune && (rowNumber === 3 || rowNumber === 4);
              const isTotal = isGestiune && (
                String(cells[0] || '').trim().toUpperCase() === 'TOTAL' ||
                cells.some(c => /^=SUM\(/i.test(String(c || '').trim()))
              );

              return (
                <tr
                  key={rowNumber}
                  className={`
                    ${isHeader ? styles.headerRow : ''}
                    ${isTotal ? styles.totalRow : ''}
                  `}
                >
                  <td className={styles.rowNumberCell}>{rowNumber}</td>
                  {cells.map((val, cIdx) => (
                    <td key={cIdx} className={styles.cell} title={val}>
                      {val}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className={styles.footerNote}>
        Vizualizare directă din memoria locală — folosește butonul <strong>Descarcă Fișierul (.xlsx)</strong> pentru o copie separată oricând.
      </div>
    </section>
  );
}
