import React, { useState } from 'react';
import { UploadCloud, FileText, FileCode, FileArchive, AlertTriangle, ShieldCheck } from 'lucide-react';
import styles from './DropZone.module.css';

export function DropZone({ onFilesSelected, disabled, processing }) {
  const [isDragOver, setIsDragOver] = useState(false);

  const isSupportedFile = (file) => /\.(zip|xml|pdf)$/i.test(file?.name || '');

  const handleDragOver = (e) => {
    e.preventDefault();
    if (disabled || processing) return;
    setIsDragOver(true);
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragOver(false);
    if (disabled || processing) return;

    const files = Array.from(e.dataTransfer.files).filter(isSupportedFile);
    if (files.length > 0) {
      onFilesSelected(files);
    }
  };

  const handleFileInput = (e) => {
    const files = Array.from(e.target.files || []).filter(isSupportedFile);
    if (files.length > 0) {
      onFilesSelected(files);
    }
    e.target.value = '';
  };

  return (
    <section className={styles.container}>
      <label
        className={`${styles.dropBox} ${isDragOver ? styles.dragOver : ''} ${disabled ? styles.disabled : ''}`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <input
          type="file"
          accept=".zip,.xml,.pdf"
          multiple
          onChange={handleFileInput}
          disabled={disabled || processing}
          className={styles.hiddenInput}
        />

        <div className={styles.dropContent}>
          <div className={styles.uploadIcon}>
            <UploadCloud size={30} />
          </div>

          <h3 className={styles.dropTitle}>
            {processing ? 'Se procesează facturile...' : 'Trage aici facturi (.zip SPV, .xml sau .pdf)'}
          </h3>
          <p className={styles.dropText}>
            sau <span className={styles.browseLink}>alege unul sau mai multe fișiere</span> de pe calculator — poți importa și un lot întreg deodată
          </p>

          <div className={styles.badgesRow}>
            <span className={`${styles.fileBadge} ${styles.fileBadgePrimary}`}>
              <FileArchive size={14} /> Arhivă ZIP (SPV ANAF)
            </span>
            <span className={styles.fileBadge}>
              <FileCode size={14} /> XML e-Factura (UBL)
            </span>
            <span className={styles.fileBadge}>
              <FileText size={14} /> PDF (SmartBill / furnizor)
            </span>
            <span className={styles.securityBadge}>
              <ShieldCheck size={14} /> Anti-duplicat &amp; Auto-backup activ
            </span>
          </div>

          {disabled && (
            <div className={styles.warningNote}>
              <AlertTriangle size={15} />
              <span>Conectează mai întâi registrul Excel din bara laterală din stânga.</span>
            </div>
          )}
        </div>
      </label>
    </section>
  );
}
