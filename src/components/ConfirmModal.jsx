import React, { useEffect } from 'react';
import { AlertTriangle, RotateCcw, ShieldCheck, X, RefreshCw } from 'lucide-react';
import styles from './ConfirmModal.module.css';

export function ConfirmModal({
  isOpen,
  variant = 'primary',
  title,
  message,
  detail,
  confirmText = 'Confirmă',
  cancelText = 'Anulează',
  onConfirm,
  onCancel,
  loading = false
}) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e) => {
      if (e.key === 'Escape' && !loading) {
        onCancel?.();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, loading, onCancel]);

  if (!isOpen) return null;

  const Icon = variant === 'danger'
    ? AlertTriangle
    : variant === 'warning'
      ? RotateCcw
      : ShieldCheck;

  const iconClass = variant === 'danger'
    ? styles.iconDanger
    : variant === 'warning'
      ? styles.iconWarning
      : styles.iconPrimary;

  const confirmBtnClass = variant === 'danger'
    ? styles.confirmDanger
    : variant === 'warning'
      ? styles.confirmWarning
      : styles.confirmPrimary;

  return (
    <div
      className={styles.overlay}
      onClick={() => !loading && onCancel?.()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className={styles.card} onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className={styles.closeBtn}
          onClick={onCancel}
          disabled={loading}
          title="Închide"
          aria-label="Închide"
        >
          <X size={16} />
        </button>

        <div className={`${styles.iconCircle} ${iconClass}`}>
          <Icon size={26} />
        </div>

        <h3 id="confirm-modal-title" className={styles.title}>{title}</h3>
        {message && <p className={styles.message}>{message}</p>}
        {detail && <div className={styles.detailBox}>{detail}</div>}

        <div className={styles.actions}>
          <button
            type="button"
            className={styles.cancelBtn}
            onClick={onCancel}
            disabled={loading}
          >
            {cancelText}
          </button>
          <button
            type="button"
            className={`${styles.confirmBtn} ${confirmBtnClass}`}
            onClick={onConfirm}
            disabled={loading}
          >
            {loading ? (
              <>
                <RefreshCw size={15} className={styles.spin} />
                <span>Se procesează...</span>
              </>
            ) : (
              <span>{confirmText}</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
