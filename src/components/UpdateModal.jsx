import React, { useState } from 'react';
import { Sparkles, RefreshCw, X, ShieldCheck, CheckCircle2 } from 'lucide-react';
import styles from './UpdateModal.module.css';

export function UpdateModal({ isOpen, onClose, onConfirmUpdate }) {
  const [updating, setUpdating] = useState(false);

  if (!isOpen) return null;

  const handleUpdateClick = async () => {
    setUpdating(true);
    await onConfirmUpdate();
  };

  return (
    <div className={styles.modalOverlay}>
      <div className={styles.modalCard}>
        <button className={styles.closeBtn} onClick={onClose} disabled={updating} title="Închide">
          <X size={18} />
        </button>

        <div className={styles.iconCircle}>
          <Sparkles size={28} color="#0284c7" />
        </div>

        <h3 className={styles.title}>Versiune Nouă Disponibilă!</h3>
        <p className={styles.subtitle}>
          A fost publicată o actualizare pentru <strong>Gestiune e-Factură & NIR</strong> cu următoarele noutăți și optimizări:
        </p>

        <div className={styles.changesCard}>
          <div className={styles.changesHeader}>
            <Sparkles size={14} color="#0284c7" />
            <span>Noutăți în această versiune:</span>
          </div>
          <ul className={styles.changesList}>
            <li>
              <CheckCircle2 size={16} color="#16a34a" className={styles.checkIcon} />
              <span>
                <strong>Interfață desktop nouă (Sidebar + 4 ecrane):</strong> Navigare rapidă între <em>Import Facturi</em>, <em>Registru Gestiune</em> cu căutare, <em>Arhivă NIR-uri</em> și <em>Backup &amp; Reparații</em>, plus <strong>Print A4 / PDF</strong> oficial pentru NIR.
              </span>
            </li>
            <li>
              <CheckCircle2 size={16} color="#16a34a" className={styles.checkIcon} />
              <span>
                <strong>Siguranță contabilă anti-fault:</strong> Backup automat local (ultimele 15 versiuni), audit de reconciliere <code>NIR ↔ Gestiune</code>, buton <strong>Anulează ultimul NIR</strong> și suport dinamic pentru NIR-uri cu <strong>&gt; 22 poziții</strong>.
              </span>
            </li>
            <li>
              <CheckCircle2 size={16} color="#16a34a" className={styles.checkIcon} />
              <span>
                <strong>Import SPV .zip &amp; verificare editabilă:</strong> Suport direct pentru arhivele <code>.zip</code> ANAF, editare furnizor/factură/dată, adăugare linii manual, reconciliere totaluri și auto-excludere consumabile.
              </span>
            </li>
          </ul>
        </div>

        <div className={styles.infoBox}>
          <ShieldCheck size={18} color="#16a34a" />
          <span>Toate fișierele și datele tale de pe calculator rămân 100% în siguranță și intacte.</span>
        </div>

        <div className={styles.btnRow}>
          <button className={styles.laterBtn} onClick={onClose} disabled={updating}>
            Mai târziu
          </button>
          <button className={styles.updateBtn} onClick={handleUpdateClick} disabled={updating}>
            {updating ? (
              <>
                <RefreshCw size={17} className={styles.spinner} />
                <span>Se actualizează...</span>
              </>
            ) : (
              <>
                <RefreshCw size={17} />
                <span>Actualizează Acum</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

