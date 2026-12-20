import React, { useState } from 'react';
import {
  ShieldCheck, AlertTriangle, Sparkles, RefreshCw, History,
  RotateCcw, Download, Tag, Plus, X, RotateCw,
  FolderOutput, HardDrive, CheckCircle2, Info, Wrench
} from 'lucide-react';
import styles from './MaintenanceView.module.css';

function formatBytes(bytes) {
  if (!bytes) return '0 KB';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDate(iso) {
  try {
    return new Date(iso).toLocaleString('ro-RO', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  } catch {
    return iso;
  }
}

export function MaintenanceView({
  excelState,
  auditResult,
  backups,
  consumableRules,
  repairing,
  restoringId,
  onRepairFormatting,
  onRestoreBackup,
  onDownloadBackup,
  onAddConsumableRule,
  onRemoveConsumableRule,
  onResetConsumableRules,
  saveMode = 'direct',
  onChangeSaveMode,
  savePickerSupported = false,
  repairFeedback = null,
  rebuildingSheet = null,
  onRebuildNirFromGestiune
}) {
  const [newRule, setNewRule] = useState('');

  const handleAddRule = (e) => {
    e.preventDefault();
    if (!newRule.trim()) return;
    onAddConsumableRule(newRule.trim());
    setNewRule('');
  };

  return (
    <div className={styles.grid}>
      {/* Card 0: Destinație Salvare Excel (.xlsx) */}
      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <div className={styles.cardTitleGroup}>
            <div className={`${styles.cardIconBadge} ${styles.badgeCyan}`}>
              <FolderOutput size={19} />
            </div>
            <div>
              <h3>Destinație Salvare Excel (.xlsx)</h3>
              <p>Alege dacă modificările suprascriu direct fișierul deschis sau dacă vrei să alegi folderul și numele la fiecare salvare.</p>
            </div>
          </div>
        </div>

        <div className={styles.modeGrid}>
          <button
            type="button"
            className={`${styles.modeOption} ${saveMode === 'direct' ? styles.modeOptionActive : ''}`}
            onClick={() => onChangeSaveMode?.('direct')}
          >
            <div className={styles.modeOptionHead}>
              <div className={styles.modeOptionTitle}>
                <HardDrive size={16} />
                <span>Salvare directă în fișierul original</span>
              </div>
              {saveMode === 'direct' && <CheckCircle2 size={16} className={styles.modeCheck} />}
            </div>
            <p className={styles.modeOptionDesc}>
              Actualizează instant fișierul Excel conectat, fără a crea copii duplicate.
            </p>
          </button>

          <button
            type="button"
            className={`${styles.modeOption} ${saveMode === 'save_as' ? styles.modeOptionActive : ''}`}
            onClick={() => onChangeSaveMode?.('save_as')}
          >
            <div className={styles.modeOptionHead}>
              <div className={styles.modeOptionTitle}>
                <FolderOutput size={16} />
                <span>Alege folderul de fiecare dată (Salvează ca...)</span>
              </div>
              {saveMode === 'save_as' && <CheckCircle2 size={16} className={styles.modeCheck} />}
            </div>
            <p className={styles.modeOptionDesc}>
              Deschide fereastra PC-ului pentru a alege exact folderul și numele fișierului la fiecare salvare.
            </p>
          </button>
        </div>

        {!savePickerSupported && (
          <div className={styles.pickerNote}>
            <Info size={14} />
            <span>
              Browserul curent (ex. Safari/Firefox) salvează copiile automat în folderul <strong>Downloads</strong>. Pentru alegerea liberă a folderului folosește Google Chrome sau Microsoft Edge.
            </span>
          </div>
        )}
      </section>

      {/* Card 1: Audit Integritate Registru */}
      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <div className={styles.cardTitleGroup}>
            <div className={`${styles.cardIconBadge} ${styles.badgeIndigo}`}>
              <ShieldCheck size={19} />
            </div>
            <div>
              <h3>Audit Integritate Registru (NIR ↔ Gestiune)</h3>
              <p>Verifică automat egalitatea sumelor, codurile duplicate și structura foilor NIR.</p>
            </div>
          </div>

          {excelState.connected && (
            <button
              type="button"
              className={styles.actionBtn}
              onClick={onRepairFormatting}
              disabled={repairing}
            >
              {repairing ? <RefreshCw size={15} className={styles.spin} /> : <Sparkles size={15} />}
              <span>{repairing ? 'Se repară...' : 'Aliniază & Repară Formatul'}</span>
            </button>
          )}
        </div>

        {repairFeedback && (
          <div className={repairFeedback.type === 'ok' ? styles.feedbackOk : styles.feedbackInfo}>
            {repairFeedback.type === 'ok' ? <CheckCircle2 size={16} /> : <Info size={16} />}
            <span>{repairFeedback.text}</span>
          </div>
        )}

        {!excelState.connected ? (
          <p className={styles.mutedNote}>Conectează registrul Excel pentru a rula auditul de integritate.</p>
        ) : auditResult && auditResult.issues.length === 0 ? (
          <div className={styles.okBanner}>
            <ShieldCheck size={18} />
            <span>
              Registrul este curat: <strong>{auditResult.totalNirs} NIR-uri</strong> și{' '}
              <strong>{auditResult.totalGestiuneProducts} poziții</strong> în Gestiune — 0 diferențe, 0 coduri duplicate.
            </span>
          </div>
        ) : (
          <ul className={styles.issueList}>
            {(() => {
              const shownRebuildFor = new Set();
              return (auditResult?.issues || []).map((issue, idx) => {
                const showRebuildBtn =
                  Boolean(issue.canRebuildFromGestiune && issue.sheetName && onRebuildNirFromGestiune) &&
                  !shownRebuildFor.has(issue.sheetName);
                if (showRebuildBtn) shownRebuildFor.add(issue.sheetName);

                return (
                  <li
                    key={idx}
                    className={issue.severity === 'error' ? styles.issueError : styles.issueWarn}
                  >
                    <div className={styles.issueLeft}>
                      <AlertTriangle size={15} className={styles.issueIcon} />
                      <span>{issue.message}</span>
                    </div>
                    {showRebuildBtn && (
                      <button
                        type="button"
                        className={styles.rebuildBtn}
                        onClick={() => onRebuildNirFromGestiune(issue)}
                        disabled={Boolean(rebuildingSheet)}
                      >
                        {rebuildingSheet === issue.sheetName ? (
                          <RefreshCw size={13} className={styles.spin} />
                        ) : (
                          <Wrench size={13} />
                        )}
                        <span>
                          {rebuildingSheet === issue.sheetName
                            ? 'Se reconstruiește...'
                            : 'Reconstruiește din Gestiune'}
                        </span>
                      </button>
                    )}
                  </li>
                );
              });
            })()}
          </ul>
        )}
      </section>

      {/* Card 2: Backup-uri Automate Locale (IndexedDB) */}
      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <div className={styles.cardTitleGroup}>
            <div className={`${styles.cardIconBadge} ${styles.badgeEmerald}`}>
              <History size={19} />
            </div>
            <div>
              <h3>Backup-uri Automate Locale (IndexedDB)</h3>
              <p>Înainte de fiecare modificare, o copie a registrului se salvează automat local (ultimele 15 versiuni).</p>
            </div>
          </div>
        </div>

        {backups.length === 0 ? (
          <p className={styles.mutedNote}>
            Nu există backup-uri încă. Prima copie va fi creată automat la salvarea unui NIR, repararea formatului sau anularea ultimului NIR.
          </p>
        ) : (
          <div className={styles.backupList}>
            {backups.map((b) => (
              <div key={b.id} className={styles.backupRow}>
                <div className={styles.backupInfo}>
                  <div className={styles.backupTop}>
                    <strong>{b.reason}</strong>
                    {b.nirLabel && <span className={styles.nirTag}>{b.nirLabel}</span>}
                  </div>
                  <div className={styles.backupMeta}>
                    <span className="tabularNums">{formatDate(b.createdAt)}</span>
                    <span>•</span>
                    <span>{b.fileName}</span>
                    <span>•</span>
                    <span className="tabularNums">{formatBytes(b.sizeBytes)}</span>
                  </div>
                </div>
                <div className={styles.backupBtns}>
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={() => onDownloadBackup(b.id)}
                    title="Descarcă această copie .xlsx"
                  >
                    <Download size={14} /> Descarcă
                  </button>
                  <button
                    type="button"
                    className={styles.restoreBtn}
                    onClick={() => onRestoreBackup(b.id)}
                    disabled={restoringId === b.id}
                    title="Restaurează această versiune ca registru activ"
                  >
                    <RotateCcw size={14} />
                    <span>{restoringId === b.id ? 'Se restaurează...' : 'Restaurează'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Card 3: Reguli Consumabile (Auto-Exclude) */}
      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <div className={styles.cardTitleGroup}>
            <div className={`${styles.cardIconBadge} ${styles.badgeOrange}`}>
              <Tag size={19} />
            </div>
            <div>
              <h3>Reguli Consumabile (Auto-Exclude)</h3>
              <p>Articolele a căror denumire conține aceste cuvinte cheie vor fi debifate automat la importul facturilor.</p>
            </div>
          </div>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={onResetConsumableRules}
            title="Revine la lista implicită"
          >
            <RotateCw size={13} /> Resetează implicite
          </button>
        </div>

        <form className={styles.ruleForm} onSubmit={handleAddRule}>
          <input
            type="text"
            placeholder="Ex: TRANSPORT, DISC TAIERE, MANUSI..."
            value={newRule}
            onChange={(e) => setNewRule(e.target.value)}
          />
          <button type="submit" className={styles.addBtn}>
            <Plus size={15} /> Adaugă regulă
          </button>
        </form>

        <div className={styles.tagsWrap}>
          {consumableRules.length === 0 ? (
            <span className={styles.mutedNote}>Nicio regulă activă momentan.</span>
          ) : (
            consumableRules.map((rule) => (
              <span key={rule} className={styles.ruleTag}>
                <span>{rule}</span>
                <button
                  type="button"
                  onClick={() => onRemoveConsumableRule(rule)}
                  title={`Șterge regula ${rule}`}
                >
                  <X size={12} />
                </button>
              </span>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
