import React, { useState, useEffect } from 'react';
import {
  CheckSquare, Square, Trash2, Send, X, Info, ShieldAlert,
  Lock, AlertTriangle, Plus, BookmarkPlus
} from 'lucide-react';
import { calculateNirGestiuneCode } from '../services/excelEngine';
import styles from './NirReviewModal.module.css';

export function NirReviewModal({
  invoiceData,
  excelState,
  queueCount = 0,
  onHeaderChange,
  onItemToggle,
  onItemDelete,
  onItemChange,
  onItemAdd,
  onRememberConsumable,
  onConfirm,
  onCancel,
  saving
}) {
  const [forceDuplicate, setForceDuplicate] = useState(false);

  useEffect(() => {
    setForceDuplicate(false);
  }, [invoiceData?.originalFileName, invoiceData?.invoiceNumber]);

  useEffect(() => {
    if (!invoiceData) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !saving) onCancel?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [invoiceData, saving, onCancel]);

  if (!invoiceData) return null;

  const validItems = invoiceData.items.filter(i => i.selected);
  const excludedItems = invoiceData.items.filter(i => !i.selected);
  const totalNIR = validItems.reduce((acc, curr) => acc + Number(curr.totalWithoutVat || 0), 0);
  const totalExcluded = excludedItems.reduce((acc, curr) => acc + Number(curr.totalWithoutVat || 0), 0);
  const sumAllLines = totalNIR + totalExcluded;
  const docTotal = Number(invoiceData.totalInvoice || 0);
  const hasDocMismatch = docTotal > 0 && Math.abs(sumAllLines - docTotal) > 0.05;

  const isDuplicate = Boolean(invoiceData.duplicateWarning?.isDuplicate);
  const nirGestiuneCode = calculateNirGestiuneCode(excelState.yearStr, excelState.monthStr, excelState.nextNirNum);
  let selectedOffset = 0;

  return (
    <div className={styles.modalOverlay} role="dialog" aria-modal="true" aria-label="Verificare și filtrare NIR">
      <div className={styles.modalCard}>
        {/* Modal Header */}
        <div className={styles.modalHeader}>
          <div className={styles.headerLeft}>
            <div className={styles.badgeRow}>
              <span className={styles.nirBadge}>Se va crea: NIR {excelState.nextNirNum}</span>
              <span className={styles.metaBadge}>Cod NIR: {nirGestiuneCode}</span>
              {invoiceData.sourceFormat && (
                <span className={styles.formatBadge}>{invoiceData.sourceFormat}</span>
              )}
              {queueCount > 0 && (
                <span className={styles.queueBadge}>+{queueCount} în coadă</span>
              )}
              {isDuplicate && (
                <span className={styles.dupBadge}>
                  <ShieldAlert size={13} /> DUPLICAT
                </span>
              )}
            </div>
            <h2 className={styles.modalTitle}>Verificare și Filtrare NIR înainte de scriere în Excel</h2>

            {/* Editable Invoice Header Fields */}
            <div className={styles.headerEditGrid}>
              <label className={styles.headerField}>
                <span>Furnizor</span>
                <input
                  type="text"
                  value={invoiceData.supplierName || ''}
                  onChange={(e) => onHeaderChange?.('supplierName', e.target.value)}
                  disabled={saving}
                  placeholder="Nume furnizor"
                />
              </label>
              <label className={styles.headerField}>
                <span>Nr. Factură</span>
                <input
                  type="text"
                  value={invoiceData.invoiceNumber || ''}
                  onChange={(e) => onHeaderChange?.('invoiceNumber', e.target.value)}
                  disabled={saving}
                  placeholder="Ex: FA26964"
                />
              </label>
              <label className={styles.headerField}>
                <span>Data Facturii</span>
                <input
                  type="text"
                  value={invoiceData.invoiceDate || ''}
                  onChange={(e) => onHeaderChange?.('invoiceDate', e.target.value)}
                  disabled={saving}
                  placeholder="ZZ,LL,AAAA"
                />
              </label>
            </div>
          </div>

          <button className={styles.closeBtn} onClick={onCancel} disabled={saving} title="Închide">
            <X size={18} />
          </button>
        </div>

        {/* Duplicate Warning Banner */}
        {isDuplicate && (
          <div className={styles.duplicateAlert}>
            <ShieldAlert size={24} className={styles.dupIcon} />
            <div className={styles.dupContent}>
              <h4 className={styles.dupTitle}>FACTURĂ DEJA ÎNREGISTRATĂ ÎN REGISTRU</h4>
              <p className={styles.dupText}>
                Factura <strong>{invoiceData.invoiceNumber}</strong> apare deja în foaia <strong>{invoiceData.duplicateWarning.existingSheet}</strong>
                {invoiceData.duplicateWarning.existingSupplier ? ` (${invoiceData.duplicateWarning.existingSupplier})` : ''}
                {invoiceData.duplicateWarning.existingDate ? ` din ${invoiceData.duplicateWarning.existingDate}` : ''}.
              </p>
              <label className={styles.forceCheckboxLabel}>
                <input
                  type="checkbox"
                  checked={forceDuplicate}
                  onChange={(e) => setForceDuplicate(e.target.checked)}
                />
                <span>Sunt sigur că doresc forțarea acestei facturi chiar dacă este duplicat</span>
              </label>
            </div>
          </div>
        )}

        {/* Toolbar / Info */}
        <div className={styles.toolbarRow}>
          <div className={styles.noticeInline}>
            <Info size={16} />
            <span>Debifează consumabilele care nu intră pe stoc. Poți memora orice articol debifat pentru excludere automată pe viitor.</span>
          </div>
          <button
            type="button"
            className={styles.addRowBtn}
            onClick={onItemAdd}
            disabled={saving}
          >
            <Plus size={15} />
            <span>Adaugă poziție manual</span>
          </button>
        </div>

        {/* Items Table */}
        <div className={styles.tableWrapper}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th style={{ width: '48px', textAlign: 'center' }}>Inclus</th>
                <th style={{ width: '38px', textAlign: 'center' }}>#</th>
                <th>Denumire Produs</th>
                <th style={{ width: '76px', textAlign: 'center' }}>U/M</th>
                <th style={{ width: '96px', textAlign: 'right' }}>Cantitate</th>
                <th style={{ width: '108px', textAlign: 'right' }}>Preț Unitar</th>
                <th style={{ width: '122px', textAlign: 'right' }}>Valoare fără TVA</th>
                <th style={{ width: '88px', textAlign: 'center' }}>Cod</th>
                <th style={{ width: '44px' }}></th>
              </tr>
            </thead>
            <tbody>
              {invoiceData.items.map((item, idx) => {
                const assignedCod = item.selected ? excelState.nextCod + selectedOffset++ : null;
                return (
                  <tr key={item.id} className={item.selected ? styles.rowSelected : styles.rowExcluded}>
                    <td className={styles.centerCell}>
                      <button
                        type="button"
                        className={styles.checkBtn}
                        onClick={() => onItemToggle(item.id)}
                        disabled={saving}
                        title={item.selected ? 'Exclude din NIR' : 'Include în NIR'}
                      >
                        {item.selected ? (
                          <CheckSquare size={18} className={styles.checkOn} />
                        ) : (
                          <Square size={18} className={styles.checkOff} />
                        )}
                      </button>
                    </td>
                    <td className={`${styles.centerCell} tabularNums`}>{idx + 1}</td>
                    <td>
                      <div className={styles.nameCellWrap}>
                        <input
                          type="text"
                          className={styles.nameInput}
                          value={item.name}
                          onChange={(e) => onItemChange(item.id, 'name', e.target.value)}
                          disabled={!item.selected || saving}
                        />
                        {item.autoExcluded && !item.selected && (
                          <span className={styles.autoExcludedTag} title={`Potrivire regulă: ${item.autoExcludedRule}`}>
                            Exclus automat
                          </span>
                        )}
                        {!item.selected && !item.autoExcluded && onRememberConsumable && (
                          <button
                            type="button"
                            className={styles.rememberBtn}
                            onClick={() => onRememberConsumable(item.name)}
                            title="Memorează ca regulă pentru auto-excludere la facturile viitoare"
                          >
                            <BookmarkPlus size={12} /> Memorează
                          </button>
                        )}
                      </div>
                    </td>
                    <td>
                      <input
                        type="text"
                        className={styles.smallInput}
                        value={item.um}
                        onChange={(e) => onItemChange(item.id, 'um', e.target.value)}
                        disabled={!item.selected || saving}
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        step="any"
                        className={`${styles.numInput} tabularNums`}
                        value={item.quantity}
                        onChange={(e) => onItemChange(item.id, 'quantity', parseFloat(e.target.value) || 0)}
                        disabled={!item.selected || saving}
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        step="any"
                        className={`${styles.numInput} tabularNums`}
                        value={item.unitPrice}
                        onChange={(e) => onItemChange(item.id, 'unitPrice', parseFloat(e.target.value) || 0)}
                        disabled={!item.selected || saving}
                      />
                    </td>
                    <td className={`${styles.valCell} tabularNums`}>
                      {Number(item.totalWithoutVat !== undefined ? item.totalWithoutVat : (item.quantity * item.unitPrice)).toFixed(2)} lei
                    </td>
                    <td className={styles.centerCell}>
                      <span className={`${styles.codBadge} tabularNums`}>
                        {assignedCod !== null ? assignedCod : '—'}
                      </span>
                    </td>
                    <td className={styles.centerCell}>
                      <button
                        type="button"
                        className={styles.deleteBtn}
                        onClick={() => onItemDelete(item.id)}
                        disabled={saving}
                        title="Șterge rândul"
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Reconciliation Bar & Footer */}
        <div className={styles.modalFooter}>
          <div className={styles.reconciliationBar}>
            <div className={styles.recItem}>
              <span className={styles.recLabel}>Inclus în NIR ({validItems.length}):</span>
              <strong className={`${styles.recPrimary} tabularNums`}>{totalNIR.toFixed(2)} lei</strong>
            </div>
            <div className={styles.recItem}>
              <span className={styles.recLabel}>Exclus ({excludedItems.length}):</span>
              <strong className={`${styles.recMuted} tabularNums`}>{totalExcluded.toFixed(2)} lei</strong>
            </div>
            {docTotal > 0 && (
              <div className={styles.recItem}>
                <span className={styles.recLabel}>Total document:</span>
                <strong className={`${hasDocMismatch ? styles.recWarn : styles.recOk} tabularNums`}>
                  {docTotal.toFixed(2)} lei
                </strong>
              </div>
            )}
            {hasDocMismatch && (
              <span className={styles.mismatchPill}>
                <AlertTriangle size={13} /> Diferență {(sumAllLines - docTotal).toFixed(2)} lei — verifică liniile
              </span>
            )}
          </div>

          <div className={styles.actionButtons}>
            <button type="button" className={styles.cancelBtn} onClick={onCancel} disabled={saving}>
              Renunță
            </button>
            <button
              type="button"
              className={
                isDuplicate && !forceDuplicate
                  ? styles.blockedBtn
                  : isDuplicate && forceDuplicate
                    ? styles.forceSubmitBtn
                    : styles.submitBtn
              }
              onClick={() => onConfirm(forceDuplicate)}
              disabled={validItems.length === 0 || saving || (isDuplicate && !forceDuplicate)}
            >
              {isDuplicate && !forceDuplicate ? (
                <>
                  <Lock size={16} />
                  <span>Duplicat (Blocat)</span>
                </>
              ) : isDuplicate && forceDuplicate ? (
                <>
                  <AlertTriangle size={16} />
                  <span>Forțează (NIR {excelState.nextNirNum})</span>
                </>
              ) : (
                <>
                  <Send size={16} />
                  <span>{saving ? 'Se scrie în Excel...' : `Trimite în Excel (NIR ${excelState.nextNirNum})`}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
