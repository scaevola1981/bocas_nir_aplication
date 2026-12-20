import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import styles from './ErrorBoundary.module.css';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'Eroare neașteptată în interfață.'
    };
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary]', error, info);
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className={styles.wrapper} role="alert">
          <div className={styles.card}>
            <div className={styles.iconCircle}>
              <AlertTriangle size={28} />
            </div>
            <h1 className={styles.title}>A apărut o eroare neașteptată</h1>
            <p className={styles.message}>
              Fișierele tale Excel de pe calculator și copiile automate de siguranță din <strong>IndexedDB</strong> sunt în siguranță și nu au fost afectate.
            </p>
            {this.state.errorMessage && (
              <details className={styles.details}>
                <summary>Detalii tehnice</summary>
                <pre>{this.state.errorMessage}</pre>
              </details>
            )}
            <button
              type="button"
              className={styles.reloadBtn}
              onClick={this.handleReload}
            >
              <RefreshCw size={16} />
              <span>Reîncarcă aplicația</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
