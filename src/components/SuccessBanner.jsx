import React from 'react';
import { CheckCircle2, AlertTriangle, FolderOutput, Download, X } from 'lucide-react';
import styles from './SuccessBanner.module.css';

export function SuccessBanner({ result, onDismiss, onSaveAs, savePickerSupported }) {
  if (!result) return null;

  const isCancelled = Boolean(result.cancelled);
  const isSavedAs = Boolean(result.savedAs);
  const isSavedInPlace = Boolean(result.savedInPlace);

  let statusText = `✓ Fișierul actualizat a fost descărcat: ${result.fileName}`;
  if (isCancelled) {
    statusText = 'Salvarea pe disc a fost anulată — modificarea există doar în memorie.';
  } else if (isSavedAs) {
    statusText = `✓ Salvat în folderul ales: ${result.fileName}`;
  } else if (isSavedInPlace) {
    statusText = '✓ Modificările au fost salvate direct în fișierul original pe PC.';
  }

  return (
    <div className={`${styles.banner} ${isCancelled ? styles.bannerWarn : ''}`}>
      <div className={styles.left}>
        <div className={`${styles.iconCircle} ${isCancelled ? styles.iconCircleWarn : ''}`}>
          {isCancelled ? (
            <AlertTriangle size={22} />
          ) : (
            <CheckCircle2 size={22} />
          )}
        </div>
        <div className={styles.body}>
          <h3 className={`${styles.title} ${isCancelled ? styles.titleWarn : ''}`}>
            {result.title || `${result.nirSheetName} a fost adăugat cu succes în Excel!`}
          </h3>
          <p className={styles.details}>
            {result.customMessage ? (
              result.customMessage
            ) : (
              <>
                S-au înregistrat <strong>{result.itemsAdded} produse</strong> în foaia <code>Gestiune</code> cu codurile <strong>{result.firstCod} - {result.lastCod}</strong> (Cod NIR: <code>{result.nirGestiuneCode}</code>).
              </>
            )}
          </p>
          <div className={styles.footerRow}>
            <span className={`${styles.savedLocation} ${isCancelled ? styles.savedLocationWarn : ''}`}>
              {statusText}
            </span>

            {onSaveAs && (
              <button
                type="button"
                className={isCancelled ? styles.saveAsBtnUrgent : styles.saveAsBtn}
                onClick={onSaveAs}
              >
                {savePickerSupported ? <FolderOutput size={14} /> : <Download size={14} />}
                <span>
                  {isCancelled
                    ? 'Alege folderul și salvează acum'
                    : savePickerSupported
                      ? 'Salvează o copie în alt folder...'
                      : 'Descarcă copie .xlsx'}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>

      <button type="button" className={styles.closeBtn} onClick={onDismiss} title="Închide">
        <X size={16} />
      </button>
    </div>
  );
}
