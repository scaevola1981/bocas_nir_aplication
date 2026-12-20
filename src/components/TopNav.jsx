import React, { useState, useEffect, useRef } from 'react';
import {
  FolderOpen, FolderOutput, RefreshCw, Sun, Moon, DownloadCloud,
  Sparkles, X, Laptop, Search, ChevronDown, HardDrive
} from 'lucide-react';
import styles from './TopNav.module.css';

export function TopNav({
  activeTab,
  onSelectTab,
  excelState,
  loadingExcel,
  auditResult,
  backupsCount,
  onConnectExcel,
  onSaveExcelAs,
  saveMode = 'direct',
  onChangeSaveMode,
  onOpenQuickSearch,
  shortcutLabel = 'Ctrl K',
  theme,
  onToggleTheme,
  hasUpdate,
  onUpdateAction
}) {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [showFileMenu, setShowFileMenu] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [upToDateNote, setUpToDateNote] = useState(false);
  const fileMenuRef = useRef(null);

  const handleUpdateBtn = async () => {
    if (!onUpdateAction || checkingUpdate) return;
    if (hasUpdate) {
      onUpdateAction();
      return;
    }
    setCheckingUpdate(true);
    try {
      const result = await onUpdateAction();
      if (result === 'up_to_date') {
        setUpToDateNote(true);
        setTimeout(() => setUpToDateNote(false), 2600);
      }
    } finally {
      setCheckingUpdate(false);
    }
  };

  useEffect(() => {
    if (!showFileMenu) return undefined;
    const onOutside = (e) => {
      if (fileMenuRef.current && !fileMenuRef.current.contains(e.target)) {
        setShowFileMenu(false);
      }
    };
    const onEsc = (e) => {
      if (e.key === 'Escape') setShowFileMenu(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEsc);
    };
  }, [showFileMenu]);

  useEffect(() => {
    if (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone) {
      setIsInstalled(true);
    }

    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setShowGuide(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') setIsInstalled(true);
      setDeferredPrompt(null);
    } else {
      setShowGuide(true);
    }
  };

  const canSaveDirect = Boolean(excelState.isLocalApi || excelState.isNativeHandle);
  const issueCount = auditResult?.issues?.length || 0;
  const hasErrors = auditResult && !auditResult.ok;

  const tabs = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'import', label: 'Import Facturi' },
    {
      id: 'gestiune',
      label: 'Gestiune',
      badge: excelState.connected ? (auditResult?.totalGestiuneProducts ?? null) : null
    },
    {
      id: 'archive',
      label: 'Arhivă NIR',
      badge: excelState.connected ? (auditResult?.totalNirs ?? excelState.nirSheetsCount ?? 0) : null
    },
    {
      id: 'maintenance',
      label: 'Backup & Reparații',
      badge: issueCount > 0 ? `!${issueCount}` : (backupsCount > 0 ? backupsCount : null),
      badgeTone: hasErrors ? 'danger' : issueCount > 0 ? 'warning' : 'neutral'
    }
  ];

  return (
    <header className={`${styles.topNav} no-print`}>
      <div className={styles.inner}>
        {/* Left: Brand */}
        <button
          type="button"
          className={styles.brand}
          onClick={() => onSelectTab('dashboard')}
          title="Înapoi la Dashboard"
        >
          <img
            src={`${import.meta.env.BASE_URL}app-icon.png`}
            alt="Bocas Project"
            className={styles.brandIcon}
          />
          <span className={styles.brandName}>Bocas Gestiune</span>
        </button>

        {/* Center: Floating Pill Navigation */}
        <nav className={styles.pillNav} aria-label="Navigare principală">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                className={`${styles.pillBtn} ${isActive ? styles.pillBtnActive : ''}`}
                onClick={() => onSelectTab(tab.id)}
              >
                <span>{tab.label}</span>
                {tab.badge !== null && tab.badge !== undefined && (
                  <span
                    className={`${styles.pillBadge} ${
                      tab.badgeTone === 'danger'
                        ? styles.badgeDanger
                        : tab.badgeTone === 'warning'
                          ? styles.badgeWarning
                          : isActive
                            ? styles.badgeOnActive
                            : ''
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Right: Quick Search + File Status Popover + Utilities */}
        <div className={styles.actions}>
          {onOpenQuickSearch && (
            <button
              type="button"
              className={styles.searchTriggerBtn}
              onClick={onOpenQuickSearch}
              title={`Căutare rapidă (${shortcutLabel})`}
              aria-label={`Căutare rapidă (${shortcutLabel})`}
            >
              <Search size={14} />
              <kbd className={styles.searchKbd}>{shortcutLabel}</kbd>
            </button>
          )}

          {excelState.connected ? (
            <div className={styles.fileMenuWrap} ref={fileMenuRef}>
              <button
                type="button"
                className={`${styles.fileChip} ${showFileMenu ? styles.fileChipOpen : ''}`}
                onClick={() => setShowFileMenu((prev) => !prev)}
                disabled={loadingExcel}
                title={`${excelState.fileName} — Click pentru detalii și acțiuni rapide`}
              >
                <span className={saveMode === 'save_as' ? styles.dotBlue : canSaveDirect ? styles.dotGreen : styles.dotAmber} />
                <span className={styles.fileChipName}>{excelState.fileName}</span>
                <ChevronDown size={13} className={`${styles.fileChevron} ${showFileMenu ? styles.fileChevronOpen : ''}`} />
              </button>

              {showFileMenu && (
                <div className={styles.filePopover}>
                  <div className={styles.popoverHead}>
                    <div className={styles.popoverFileName}>{excelState.fileName}</div>
                    <div className={styles.popoverMeta}>
                      {excelState.monthStr} {excelState.yearStr} • {auditResult?.totalNirs ?? excelState.nirSheetsCount} NIR-uri • {auditResult?.totalGestiuneProducts ?? 0} poz.
                    </div>
                  </div>

                  {onChangeSaveMode && (
                    <button
                      type="button"
                      className={styles.popoverToggle}
                      onClick={() => onChangeSaveMode(saveMode === 'save_as' ? 'direct' : 'save_as')}
                    >
                      {saveMode === 'save_as' ? <FolderOutput size={14} /> : <HardDrive size={14} />}
                      <div className={styles.popoverToggleText}>
                        <span>{saveMode === 'save_as' ? 'Salvează ca... (activ)' : 'Salvare directă (activă)'}</span>
                        <small>Click pentru a comuta modul</small>
                      </div>
                    </button>
                  )}

                  <div className={styles.popoverActions}>
                    <button
                      type="button"
                      className={styles.popoverBtn}
                      onClick={() => {
                        setShowFileMenu(false);
                        onConnectExcel?.();
                      }}
                    >
                      <FolderOpen size={14} />
                      <span>Schimbă fișierul</span>
                    </button>
                    {onSaveExcelAs && (
                      <button
                        type="button"
                        className={`${styles.popoverBtn} ${styles.popoverBtnPrimary}`}
                        onClick={() => {
                          setShowFileMenu(false);
                          onSaveExcelAs();
                        }}
                      >
                        <FolderOutput size={14} />
                        <span>Salvează ca...</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              className={styles.connectBtn}
              onClick={onConnectExcel}
              disabled={loadingExcel}
            >
              {loadingExcel ? <RefreshCw size={14} className={styles.spin} /> : <FolderOpen size={14} />}
              <span>{loadingExcel ? 'Se încarcă...' : 'Conectează Excel'}</span>
            </button>
          )}

          {!isInstalled && (
            <button
              type="button"
              className={styles.circleBtn}
              onClick={handleInstallClick}
              title="Instalează aplicația pe Desktop"
              aria-label="Instalează aplicația pe Desktop"
            >
              <DownloadCloud size={17} />
            </button>
          )}

          <button
            type="button"
            className={styles.circleBtn}
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'Comută pe Mod Luminos' : 'Comută pe Mod Întunecat'}
            aria-label="Comută Tema"
          >
            {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
          </button>

          <div className={styles.updateSlotWrap}>
            <button
              type="button"
              className={hasUpdate ? styles.updateReadyBtn : styles.circleBtn}
              onClick={handleUpdateBtn}
              disabled={checkingUpdate}
              title={
                hasUpdate
                  ? 'Actualizare nouă disponibilă! Apasă pentru detalii și instalare'
                  : 'Verifică actualizări (aplicația este la zi)'
              }
              aria-label={hasUpdate ? 'Actualizare nouă disponibilă' : 'Verifică actualizări'}
            >
              {hasUpdate ? (
                <>
                  <Sparkles size={16} />
                  <span className={styles.updateDot} />
                </>
              ) : (
                <RefreshCw size={16} className={checkingUpdate ? styles.spin : ''} />
              )}
            </button>
            {upToDateNote && !hasUpdate && (
              <div className={styles.upToDateBubble}>✓ Ești la zi</div>
            )}
          </div>
        </div>
      </div>

      {showGuide && (
        <div className={styles.guideOverlay} onClick={() => setShowGuide(false)}>
          <div className={styles.guideCard} onClick={(e) => e.stopPropagation()}>
            <div className={styles.guideHeader}>
              <div className={styles.guideTitleGroup}>
                <img
                  src={`${import.meta.env.BASE_URL}app-icon.png`}
                  alt="Bocas Logo"
                  className={styles.guideLogoImg}
                />
                <div>
                  <h3>Instalează ca Aplicație pe Desktop</h3>
                  <p>Adaugă aplicația direct pe ecran cu iconița Bocas Project</p>
                </div>
              </div>
              <button className={styles.guideCloseBtn} onClick={() => setShowGuide(false)}>
                <X size={18} />
              </button>
            </div>

            <div className={styles.guideBody}>
              <div className={styles.stepBox}>
                <span className={styles.stepNum}>1</span>
                <div>
                  <strong>În Google Chrome sau Microsoft Edge (Windows &amp; Mac):</strong>
                  <p>Apasă pe iconița de instalare din bara de adrese și alege <strong>„Instalează”</strong>.</p>
                </div>
              </div>
              <div className={styles.stepBox}>
                <span className={styles.stepNum}>2</span>
                <div>
                  <strong>În Safari (macOS Sonoma sau mai nou):</strong>
                  <p>Mergi la <strong>Fișier (File)</strong> &rarr; <strong>„Adăugați la Dock...”</strong>.</p>
                </div>
              </div>
              <div className={styles.benefitNotice}>
                <Laptop size={18} />
                <span>Aplicația va avea propria iconiță pe Desktop / Taskbar, într-o fereastră curată.</span>
              </div>
            </div>

            <div className={styles.guideFooter}>
              <button className={styles.guideOkBtn} onClick={() => setShowGuide(false)}>
                Am înțeles
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
