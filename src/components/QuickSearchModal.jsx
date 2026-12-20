import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Building2,
  FileCheck2,
  Package,
  CornerDownLeft,
  LayoutDashboard,
  Upload,
  Table2,
  Archive,
  ShieldCheck,
  X
} from 'lucide-react';
import { getGestiuneSheet } from '../services/excelEngine';
import styles from './QuickSearchModal.module.css';

function readCell(cell) {
  const v = cell?.value;
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') {
    if (v.result !== undefined && v.result !== null) return String(v.result);
    return '';
  }
  return String(v);
}

function formatRon(val) {
  return Number(val || 0).toLocaleString('ro-RO', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', desc: 'Panou KPI, grafice și activitate', icon: LayoutDashboard },
  { id: 'import', label: 'Import Facturi', desc: 'Încarcă .zip SPV, .xml sau .pdf', icon: Upload },
  { id: 'gestiune', label: 'Registru Gestiune', desc: 'Toate produsele și stocurile', icon: Table2 },
  { id: 'archive', label: 'Arhivă NIR-uri', desc: 'Listă completă, Print A4 & Undo', icon: Archive },
  { id: 'maintenance', label: 'Backup & Reparații', desc: 'Audit, IndexedDB, consumabile', icon: ShieldCheck }
];

export function QuickSearchModal({
  isOpen,
  excelState,
  auditResult,
  shortcutLabel = 'Ctrl K',
  onClose,
  onNavigate,
  onViewSheet,
  onOpenSupplier,
  onSearchGestiune
}) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [isOpen]);

  // Extract suppliers list from auditResult
  const allSuppliers = useMemo(() => {
    const map = new Map();
    for (const s of auditResult?.nirSummaries || []) {
      const displayName = String(s.supplierName || 'Nespecificat').trim();
      const key = displayName.toUpperCase();
      const prev = map.get(key) || { key, name: displayName, total: 0, count: 0 };
      prev.total += Number(s.nirTotal || 0);
      prev.count += 1;
      map.set(key, prev);
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [auditResult]);

  // Extract Gestiune products once per workbook update
  const allProducts = useMemo(() => {
    if (!excelState?.connected || !excelState?.workbook) return [];
    const sheet = getGestiuneSheet(excelState.workbook);
    if (!sheet) return [];

    const rows = [];
    sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber < 5) return;
      const name = readCell(row.getCell(1)).trim();
      if (!name || /Intocmit/i.test(name) || /^TOTAL$/i.test(name)) return;
      const cod = readCell(row.getCell(2)).trim();
      const nir = readCell(row.getCell(3)).trim();
      const um = readCell(row.getCell(4)).trim();
      rows.push({ rowNumber, name, cod, nir, um });
    });
    return rows;
  }, [excelState?.connected, excelState?.workbook, excelState?.nirSheetsCount, excelState?.maxCod]);

  // Build categorized & flattened results
  const { sections, flatResults } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const listSections = [];

    if (!q) {
      listSections.push({
        title: 'Navigare rapidă',
        items: NAV_ITEMS.map((nav) => ({
          key: `nav-${nav.id}`,
          kind: 'nav',
          title: nav.label,
          subtitle: nav.desc,
          meta: 'Pagină',
          icon: nav.icon,
          run: () => onNavigate?.(nav.id)
        }))
      });

      if (allSuppliers.length > 0) {
        listSections.push({
          title: 'Top Furnizori',
          items: allSuppliers.slice(0, 4).map((sup) => ({
            key: `sup-${sup.key}`,
            kind: 'supplier',
            title: sup.name,
            subtitle: `${sup.count} ${sup.count === 1 ? 'NIR' : 'NIR-uri'}`,
            meta: `${formatRon(sup.total)} lei`,
            icon: Building2,
            run: () => onOpenSupplier?.(sup.key)
          }))
        });
      }
    } else {
      const matchedSuppliers = allSuppliers
        .filter((s) => s.name.toLowerCase().includes(q))
        .slice(0, 5);
      if (matchedSuppliers.length > 0) {
        listSections.push({
          title: 'Furnizori',
          items: matchedSuppliers.map((sup) => ({
            key: `sup-${sup.key}`,
            kind: 'supplier',
            title: sup.name,
            subtitle: `${sup.count} ${sup.count === 1 ? 'NIR' : 'NIR-uri'} • Fișa furnizorului`,
            meta: `${formatRon(sup.total)} lei`,
            icon: Building2,
            run: () => onOpenSupplier?.(sup.key)
          }))
        });
      }

      const matchedNirs = (auditResult?.nirSummaries || [])
        .filter((n) => {
          const nirStr = `nir ${n.nirNumber}`;
          return (
            String(n.nirNumber).includes(q) ||
            nirStr.includes(q) ||
            String(n.invoiceNumber || '').toLowerCase().includes(q) ||
            String(n.supplierName || '').toLowerCase().includes(q) ||
            String(n.invoiceDate || '').toLowerCase().includes(q)
          );
        })
        .slice(0, 6);
      if (matchedNirs.length > 0) {
        listSections.push({
          title: 'NIR-uri',
          items: matchedNirs.map((n) => ({
            key: `nir-${n.sheetName}`,
            kind: 'nir',
            title: `NIR ${n.nirNumber} — ${n.supplierName || 'Furnizor'}`,
            subtitle: `Fact. ${n.invoiceNumber || '—'} • ${n.invoiceDate || '—'} • ${n.itemsCount} poz.`,
            meta: `${formatRon(n.nirTotal)} lei`,
            icon: FileCheck2,
            run: () => onViewSheet?.(n.sheetName)
          }))
        });
      }

      const matchedProducts = allProducts
        .filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.cod.toLowerCase().includes(q) ||
            p.nir.toLowerCase().includes(q)
        )
        .slice(0, 8);
      if (matchedProducts.length > 0) {
        listSections.push({
          title: 'Produse din Gestiune',
          items: matchedProducts.map((p) => ({
            key: `prod-${p.rowNumber}`,
            kind: 'product',
            title: p.name,
            subtitle: `Cod ${p.cod || '—'} • NIR ${p.nir || '—'} • ${p.um || '—'}`,
            meta: 'Deschide Gestiune',
            icon: Package,
            run: () => onSearchGestiune?.(p.cod || p.name)
          }))
        });
      }
    }

    const flat = [];
    for (const sec of listSections) {
      for (const item of sec.items) {
        item._index = flat.length;
        flat.push(item);
      }
    }

    return { sections: listSections, flatResults: flat };
  }, [query, allSuppliers, allProducts, auditResult, onNavigate, onOpenSupplier, onViewSheet, onSearchGestiune]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose?.();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (flatResults.length > 0) {
          setActiveIndex((prev) => (prev + 1) % flatResults.length);
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (flatResults.length > 0) {
          setActiveIndex((prev) => (prev - 1 + flatResults.length) % flatResults.length);
        }
      } else if (e.key === 'Enter') {
        if (flatResults[activeIndex]) {
          e.preventDefault();
          const chosen = flatResults[activeIndex];
          onClose?.();
          chosen.run();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, flatResults, activeIndex, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className={`${styles.overlay} no-print`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Căutare rapidă"
    >
      <div className={styles.modal}>
        <div className={styles.inputRow}>
          <Search size={18} className={styles.searchIcon} />
          <input
            ref={inputRef}
            type="text"
            className={styles.input}
            placeholder="Caută furnizor, produs, cod produs sau număr NIR..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button
              type="button"
              className={styles.clearBtn}
              onClick={() => setQuery('')}
              title="Șterge textul"
            >
              <X size={15} />
            </button>
          )}
          <kbd className={styles.escBadge}>Esc</kbd>
        </div>

        <div className={styles.results}>
          {flatResults.length === 0 ? (
            <div className={styles.empty}>
              {excelState?.connected
                ? `Niciun rezultat pentru „${query}”.`
                : 'Conectează mai întâi un fișier Excel pentru a căuta furnizori, produse și NIR-uri.'}
            </div>
          ) : (
            sections.map((sec) => (
              <div key={sec.title} className={styles.section}>
                <div className={styles.sectionTitle}>{sec.title}</div>
                {sec.items.map((item) => {
                  const Icon = item.icon;
                  const isSelected = item._index === activeIndex;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      className={`${styles.item} ${isSelected ? styles.itemActive : ''}`}
                      onMouseEnter={() => setActiveIndex(item._index)}
                      onClick={() => {
                        onClose?.();
                        item.run();
                      }}
                    >
                      <div
                        className={`${styles.itemIcon} ${
                          item.kind === 'supplier'
                            ? styles.iconEmerald
                            : item.kind === 'nir'
                              ? styles.iconOcean
                              : item.kind === 'product'
                                ? styles.iconOrange
                                : styles.iconNeutral
                        }`}
                      >
                        <Icon size={16} />
                      </div>
                      <div className={styles.itemText}>
                        <div className={styles.itemTitle}>{item.title}</div>
                        <div className={styles.itemSub}>{item.subtitle}</div>
                      </div>
                      <div className={styles.itemRight}>
                        <span className={`${styles.itemMeta} tabularNums`}>{item.meta}</span>
                        {isSelected && <CornerDownLeft size={14} className={styles.enterIcon} />}
                      </div>
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div className={styles.footer}>
          <span><kbd>↑</kbd><kbd>↓</kbd> Navigare</span>
          <span><kbd>Enter</kbd> Deschide</span>
          <span><kbd>Esc</kbd> Închide</span>
          <span className={styles.footerRight}>Scurtătură: <kbd>{shortcutLabel}</kbd></span>
        </div>
      </div>
    </div>
  );
}
