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
                <strong>Căutare rapidă (<code>Ctrl + K</code> Windows / <code>⌘K</code> Mac) &amp; TopNav pe 1 rând:</strong> Găsești instant orice furnizor, produs sau NIR de oriunde, plus meniu rapid pe fișierul activ și paletă unificată <strong>Albastru Ocean</strong>.
              </span>
            </li>
            <li>
              <CheckCircle2 size={16} color="#16a34a" className={styles.checkIcon} />
              <span>
                <strong>Analiză Evoluție Intrări pe NIR:</strong> Click pe graficul din Dashboard pentru <em>Toate / Ultimele 12 / Top 10</em>, comutare <strong>Bare per NIR</strong> ↔ <strong>Cumulat lună</strong>, linie de medie, KPI medie/mediană și tabel sincronizat.
              </span>
            </li>
            <li>
              <CheckCircle2 size={16} color="#16a34a" className={styles.checkIcon} />
              <span>
                <strong>Top Furnizori interactiv &amp; Fișa Furnizorului:</strong> Click pe cardul <em>Top Furnizori</em> pentru lista completă a firmelor (cu căutare și sortare), iar click pe orice firmă deschide toate <strong>NIR-urile</strong> și <strong>produsele achiziționate</strong> (grupate sau pe linii).
              </span>
            </li>
            <li>
              <CheckCircle2 size={16} color="#16a34a" className={styles.checkIcon} />
              <span>
                <strong>Dashboard Bento Modern &amp; Colorat:</strong> Navigare tip pill în bara de sus, 4 carduri KPI live, grafic interactiv <em>Evoluție Intrări pe NIR</em>, top furnizori cu bare colorate și card de <em>Insights &amp; Status</em>.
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
                <strong>Import SPV .zip, Print A4 &amp; „Salvează ca...”:</strong> Suport direct pentru arhivele <code>.zip</code> ANAF, editare antet/linii manual, auto-excludere consumabile, <strong>alegere folder și nume fișier</strong> la salvare și tipărire A4 oficială.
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

