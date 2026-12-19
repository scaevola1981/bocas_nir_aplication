import React from 'react';
import {
  FileUp, Table2, Archive, ShieldCheck, FolderOpen,
  Download, RefreshCw, AlertTriangle, CheckCircle2, HardDriveDownload
} from 'lucide-react';
import styles from './Sidebar.module.css';

export function Sidebar({
  activeTab,
  onSelectTab,
  excelState,
  loadingExcel,
  excelError,
  auditResult,
  backupsCount,
  onConnectExcel,
  onDownloadExcel
}) {
  const canSaveDirect = Boolean(excelState.isLocalApi || excelState.isNativeHandle);
  const issueCount = auditResult?.issues?.length || 0;
  const hasErrors = auditResult && !auditResult.ok;

  const navItems = [
    { id: 'import', label: 'Import Facturi', icon: FileUp, badge: null },
    {
      id: 'gestiune',
      label: 'Registru Gestiune',
      icon: Table2,
      badge: excelState.connected ? (auditResult?.totalGestiuneProducts ?? null) : null
    },
    {
      id: 'archive',
      label: 'Arhivă NIR-uri',
      icon: Archive,
      badge: excelState.connected ? (auditResult?.totalNirs ?? excelState.nirSheetsCount ?? 0) : null
    },
    {
      id: 'maintenance',
      label: 'Backup & Reparații',
      icon: ShieldCheck,
      badge: issueCount > 0 ? `!${issueCount}` : (backupsCount > 0 ? backupsCount : null),
      badgeTone: hasErrors ? 'danger' : issueCount > 0 ? 'warning' : 'neutral'
    }
  ];

  return (
    <aside className={`${styles.sidebar} no-print`}>
      {/* Brand */}
      <div className={styles.brand}>
        <img
          src={`${import.meta.env.BASE_URL}app-icon.png`}
          alt="Bocas Project"
          className={styles.brandIcon}
        />
        <div className={styles.brandText}>
          <div className={styles.brandTitle}>Bocas Gestiune</div>
          <div className={styles.brandSub}>e-Factură &amp; NIR • Local</div>
        </div>
      </div>

      {/* Active Excel Register Card */}
      <div className={styles.excelCard}>
        <div className={styles.sectionLabel}>Registru Excel activ</div>

        {!excelState.connected ? (
          <div className={styles.disconnectedBox}>
            <p className={styles.disconnectedText}>
              Conectează registrul tău <code>.xlsx</code> pentru a începe.
            </p>
            <button
              type="button"
              className={styles.connectPrimaryBtn}
              onClick={onConnectExcel}
              disabled={loadingExcel}
            >
              {loadingExcel ? <RefreshCw size={15} className={styles.spin} /> : <FolderOpen size={15} />}
              <span>{loadingExcel ? 'Se încarcă...' : 'Alege Fișierul Excel'}</span>
            </button>
          </div>
        ) : (
          <div className={styles.connectedBox}>
            <div className={styles.fileName} title={excelState.fileName}>
              {excelState.fileName}
            </div>
            <div className={styles.fileMeta}>
              <span>{excelState.monthStr} {excelState.yearStr}</span>
              <span>•</span>
              <span>Ultimul: NIR {excelState.maxNirNum}</span>
            </div>

            <div className={canSaveDirect ? styles.saveModeDirect : styles.saveModeDownload}>
              {canSaveDirect ? <CheckCircle2 size={13} /> : <HardDriveDownload size={13} />}
              <span>
                {canSaveDirect ? 'Salvare directă în fișier' : 'Salvare prin descărcare copie'}
              </span>
            </div>

            <div className={styles.excelActions}>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={onConnectExcel}
                disabled={loadingExcel}
                title="Schimbă sau reîncarcă fișierul Excel"
              >
                {loadingExcel ? <RefreshCw size={13} className={styles.spin} /> : <FolderOpen size={13} />}
                <span>Schimbă</span>
              </button>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={onDownloadExcel}
                title="Descarcă o copie .xlsx a registrului curent"
              >
                <Download size={13} />
                <span>Descarcă</span>
              </button>
            </div>
          </div>
        )}

        {excelError && (
          <div className={styles.errorText}>
            <AlertTriangle size={13} />
            <span>{excelError}</span>
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav className={styles.nav} aria-label="Navigare principală">
        <div className={styles.sectionLabel}>Spațiu de lucru</div>
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`${styles.navBtn} ${isActive ? styles.navBtnActive : ''}`}
              onClick={() => onSelectTab(item.id)}
            >
              <Icon size={17} className={styles.navIcon} />
              <span className={styles.navLabel}>{item.label}</span>
              {item.badge !== null && (
                <span
                  className={`${styles.navBadge} ${
                    item.badgeTone === 'danger'
                      ? styles.badgeDanger
                      : item.badgeTone === 'warning'
                        ? styles.badgeWarning
                        : ''
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer note */}
      <div className={styles.footer}>
        <div className={styles.offlinePill}>
          <span className={styles.offlineDot} />
          <span>Procesare 100% locală</span>
        </div>
      </div>
    </aside>
  );
}
