import React, { useState, useEffect } from 'react';
import {
  DownloadCloud, X, Laptop, HelpCircle, Sun, Moon, Sparkles
} from 'lucide-react';
import { calculateNirGestiuneCode } from '../services/excelEngine';
import styles from './Header.module.css';

export function Header({
  sectionTitle,
  excelConnected,
  yearStr,
  monthStr,
  nextNir,
  nextCod,
  onOpenHelp,
  theme,
  onToggleTheme,
  hasUpdate,
  onOpenUpdateModal
}) {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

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
      if (choice.outcome === 'accepted') {
        setIsInstalled(true);
      }
      setDeferredPrompt(null);
    } else {
      setShowGuide(true);
    }
  };

  const nextNirCode = excelConnected ? calculateNirGestiuneCode(yearStr || '2026', monthStr || 'AUGUST', nextNir || 1) : '';

  return (
    <header className={`${styles.header} no-print`}>
      <div className={styles.left}>
        <h1 className={styles.title}>{sectionTitle || 'Import Facturi'}</h1>
        {excelConnected && (
          <div className={`${styles.nextPill} tabularNums`}>
            <span>Următorul:</span>
            <strong>NIR {nextNir}</strong>
            <span className={styles.dot}>•</span>
            <span>Cod {nextCod}</span>
            <span className={styles.dot}>•</span>
            <span className={styles.mono}>{nextNirCode}</span>
          </div>
        )}
      </div>

      <div className={styles.rightActions}>
        {hasUpdate && (
          <button
            type="button"
            className={styles.updateAvailableBtn}
            onClick={onOpenUpdateModal}
            title="A apărut o versiune nouă a programului! Apasă pentru actualizare."
          >
            <Sparkles size={15} />
            <span>Versiune nouă</span>
          </button>
        )}

        {!isInstalled && (
          <button
            type="button"
            className={styles.installBtn}
            onClick={handleInstallClick}
            title="Instalează aplicația pe Desktop"
          >
            <DownloadCloud size={15} />
            <span>Instalează Desktop</span>
          </button>
        )}

        <button
          type="button"
          className={styles.iconBtn}
          onClick={onToggleTheme}
          title={theme === 'dark' ? 'Comută pe Mod Luminos' : 'Comută pe Mod Întunecat'}
          aria-label="Comută Tema"
        >
          {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
        </button>

        <button
          type="button"
          className={styles.iconBtn}
          onClick={onOpenHelp}
          title="Ghid & Instrucțiuni de utilizare"
          aria-label="Instrucțiuni"
        >
          <HelpCircle size={17} />
        </button>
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
                  <p>
                    Apasă pe iconița de instalare din partea dreaptă a barei de adrese și apasă <strong>„Instalează”</strong>.
                  </p>
                </div>
              </div>

              <div className={styles.stepBox}>
                <span className={styles.stepNum}>2</span>
                <div>
                  <strong>În Safari (macOS Sonoma sau mai nou):</strong>
                  <p>
                    Mergi sus în meniul <strong>Fișier (File)</strong> &rarr; <strong>„Adăugați la Dock...” (Add to Dock...)</strong>.
                  </p>
                </div>
              </div>

              <div className={styles.benefitNotice}>
                <Laptop size={18} />
                <span>
                  Aplicația va avea propria iconiță pe Desktop / Taskbar și se va deschide într-o fereastră curată de program!
                </span>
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
