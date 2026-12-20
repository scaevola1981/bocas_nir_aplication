import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Search,
  ChevronRight,
  ArrowLeft,
  X,
  Eye,
  FileCheck2,
  Package,
  Wallet,
  ShieldCheck,
  AlertTriangle,
  Layers,
  List
} from 'lucide-react';
import { getNirSheetContent } from '../services/excelEngine';
import styles from './SuppliersModal.module.css';

const SUPPLIER_COLORS = [
  { bg: '#22c55e', soft: '#ecfdf5', text: '#15803d', stripe: 'rgba(255,255,255,0.28)' },
  { bg: '#4f46e5', soft: '#eef2ff', text: '#4338ca', stripe: 'rgba(255,255,255,0.25)' },
  { bg: '#ec4899', soft: '#fdf2f8', text: '#be185d', stripe: 'rgba(255,255,255,0.28)' },
  { bg: '#f97316', soft: '#fff7ed', text: '#c2410c', stripe: 'rgba(255,255,255,0.26)' },
  { bg: '#06b6d4', soft: '#ecfeff', text: '#0e7490', stripe: 'rgba(255,255,255,0.28)' }
];

function getInitials(name) {
  const parts = String(name || 'F').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'F';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function getSupplierColor(name) {
  let hash = 0;
  const s = String(name || '');
  for (let i = 0; i < s.length; i++) hash = (hash * 31 + s.charCodeAt(i)) % 997;
  return SUPPLIER_COLORS[hash % SUPPLIER_COLORS.length];
}

function formatRon(val) {
  return Number(val || 0).toLocaleString('ro-RO', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function formatQty(val) {
  const n = Number(val || 0);
  if (!Number.isFinite(n)) return '0';
  return n.toLocaleString('ro-RO', {
    minimumFractionDigits: n % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 3
  });
}

function toNumber(val) {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof val === 'object' && val !== null && val.result !== undefined && val.result !== null) {
    const r = Number(val.result);
    return Number.isFinite(r) ? r : 0;
  }
  const n = Number(String(val || '').replace(/\s+/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

export function SuppliersModal({
  isOpen,
  initialSupplierKey = null,
  excelState,
  auditResult,
  onClose,
  onViewSheet
}) {
  const [selectedKey, setSelectedKey] = useState(initialSupplierKey);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('value'); // 'value' | 'count' | 'name'
  const [detailTab, setDetailTab] = useState('nirs'); // 'nirs' | 'products'
  const [productQuery, setProductQuery] = useState('');
  const [productViewMode, setProductViewMode] = useState('grouped'); // 'grouped' | 'lines'

  useEffect(() => {
    if (isOpen) {
      setSelectedKey(initialSupplierKey || null);
      setSearchQuery('');
      setProductQuery('');
      setDetailTab('nirs');
    }
  }, [isOpen, initialSupplierKey]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const { suppliers, grandTotal } = useMemo(() => {
    const summaries = auditResult?.nirSummaries || [];
    const totalAll = summaries.reduce((acc, s) => acc + Number(s.nirTotal || 0), 0);
    const map = new Map();

    for (const s of summaries) {
      const displayName = String(s.supplierName || 'Nespecificat').trim();
      const key = displayName.toUpperCase();
      const existing = map.get(key) || {
        key,
        name: displayName,
        total: 0,
        nirCount: 0,
        itemsCount: 0,
        issueCount: 0,
        lastDate: '',
        lastNirNum: -1,
        nirs: []
      };

      existing.total += Number(s.nirTotal || 0);
      existing.nirCount += 1;
      existing.itemsCount += Number(s.itemsCount || 0);
      if (!s.ok) existing.issueCount += 1;
      existing.nirs.push(s);

      if (s.nirNumber > existing.lastNirNum) {
        existing.lastNirNum = s.nirNumber;
        existing.lastDate = s.invoiceDate || '—';
      }
      map.set(key, existing);
    }

    const list = Array.from(map.values()).map((sup) => ({
      ...sup,
      sharePct: totalAll > 0 ? (sup.total / totalAll) * 100 : 0,
      avgPerNir: sup.nirCount > 0 ? sup.total / sup.nirCount : 0,
      lastDate: sup.lastDate || '—',
      nirs: [...sup.nirs].sort((a, b) => b.nirNumber - a.nirNumber)
    }));

    return { suppliers: list, grandTotal: totalAll };
  }, [auditResult]);

  const maxSupplierTotal = useMemo(
    () => Math.max(1, ...suppliers.map((s) => s.total)),
    [suppliers]
  );

  const filteredSuppliers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? suppliers.filter((s) => s.name.toLowerCase().includes(q))
      : [...suppliers];

    if (sortBy === 'count') {
      list.sort((a, b) => b.nirCount - a.nirCount || b.total - a.total);
    } else if (sortBy === 'name') {
      list.sort((a, b) => a.name.localeCompare(b.name, 'ro'));
    } else {
      list.sort((a, b) => b.total - a.total);
    }
    return list;
  }, [suppliers, searchQuery, sortBy]);

  const selectedSupplier = useMemo(() => {
    if (!selectedKey) return null;
    return suppliers.find((s) => s.key === selectedKey) || null;
  }, [suppliers, selectedKey]);

  const { allLines, groupedProducts } = useMemo(() => {
    if (!selectedSupplier || !excelState?.workbook) {
      return { allLines: [], groupedProducts: [] };
    }

    const lines = [];
    const prodMap = new Map();

    for (const nir of selectedSupplier.nirs) {
      const content = getNirSheetContent(excelState.workbook, nir.sheetName);
      if (!content || !Array.isArray(content.items)) continue;

      for (const item of content.items) {
        const name = String(item.name || '').trim();
        if (!name) continue;
        const um = String(item.um || 'BUC.').trim();
        const qty = toNumber(item.quantity);
        const unitPrice = toNumber(item.unitPrice);
        const rawTotal = toNumber(item.total);
        const total = rawTotal !== 0 ? rawTotal : qty * unitPrice;

        lines.push({
          nirNumber: nir.nirNumber,
          sheetName: nir.sheetName,
          invoiceNumber: String(content.invoiceNumber || nir.invoiceNumber || '—'),
          invoiceDate: String(content.invoiceDate || nir.invoiceDate || '—'),
          name,
          um,
          quantity: qty,
          unitPrice,
          total,
          cod: item.cod ? String(item.cod) : ''
        });

        const groupKey = `${name.toUpperCase()}||${um.toUpperCase()}`;
        const prev = prodMap.get(groupKey) || {
          key: groupKey,
          name,
          um,
          totalQty: 0,
          totalVal: 0,
          minPrice: unitPrice > 0 ? unitPrice : Infinity,
          maxPrice: unitPrice > 0 ? unitPrice : 0,
          occurrences: 0,
          nirRefs: []
        };

        prev.totalQty += qty;
        prev.totalVal += total;
        if (unitPrice > 0) {
          prev.minPrice = Math.min(prev.minPrice, unitPrice);
          prev.maxPrice = Math.max(prev.maxPrice, unitPrice);
        }
        prev.occurrences += 1;
        if (!prev.nirRefs.some((r) => r.sheetName === nir.sheetName)) {
          prev.nirRefs.push({ sheetName: nir.sheetName, nirNumber: nir.nirNumber });
        }
        prodMap.set(groupKey, prev);
      }
    }

    const grouped = Array.from(prodMap.values())
      .map((p) => ({
        ...p,
        minPrice: p.minPrice === Infinity ? 0 : p.minPrice,
        avgPrice: p.totalQty > 0 ? p.totalVal / p.totalQty : 0,
        nirRefs: p.nirRefs.sort((a, b) => b.nirNumber - a.nirNumber)
      }))
      .sort((a, b) => b.totalVal - a.totalVal);

    return { allLines: lines, groupedProducts: grouped };
  }, [selectedSupplier, excelState?.workbook]);

  const filteredGroupedProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    if (!q) return groupedProducts;
    return groupedProducts.filter(
      (p) => p.name.toLowerCase().includes(q) || p.um.toLowerCase().includes(q)
    );
  }, [groupedProducts, productQuery]);

  const filteredLines = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    if (!q) return allLines;
    return allLines.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        l.invoiceNumber.toLowerCase().includes(q) ||
        String(l.nirNumber).includes(q)
    );
  }, [allLines, productQuery]);

  if (!isOpen) return null;

  const selectedColor = selectedSupplier ? getSupplierColor(selectedSupplier.name) : null;

  return (
    <div
      className={`${styles.overlay} no-print`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={selectedSupplier ? `Fișa furnizorului ${selectedSupplier.name}` : 'Furnizori din registru'}
    >
      <div className={styles.modal}>
        {/* HEADER */}
        <div className={styles.header}>
          {selectedSupplier ? (
            <div className={styles.headerLeft}>
              <button
                type="button"
                className={styles.backBtn}
                onClick={() => {
                  setSelectedKey(null);
                  setProductQuery('');
                  setDetailTab('nirs');
                }}
              >
                <ArrowLeft size={15} />
                <span>Toți furnizorii</span>
              </button>
              <div
                className={styles.headerAvatar}
                style={{ background: selectedColor.soft, color: selectedColor.text }}
              >
                {getInitials(selectedSupplier.name)}
              </div>
              <div className={styles.headerText}>
                <h2 className={styles.title}>{selectedSupplier.name}</h2>
                <p className={styles.subtitle}>
                  Fișa furnizorului • {excelState?.monthStr} {excelState?.yearStr}
                </p>
              </div>
            </div>
          ) : (
            <div className={styles.headerLeft}>
              <div className={styles.headerIcon}>
                <Building2 size={20} />
              </div>
              <div className={styles.headerText}>
                <h2 className={styles.title}>Furnizori din Registru</h2>
                <p className={styles.subtitle}>
                  <strong className="tabularNums">{suppliers.length}</strong> furnizori • Total:{' '}
                  <strong className="tabularNums">{formatRon(grandTotal)} lei</strong> • {excelState?.monthStr} {excelState?.yearStr}
                </p>
              </div>
            </div>
          )}

          <button type="button" className={styles.closeBtn} onClick={onClose} title="Închide (Esc)">
            <X size={18} />
          </button>
        </div>

        {/* BODY */}
        <div className={styles.body}>
          {!selectedSupplier ? (
            <>
              <div className={styles.toolbar}>
                <div className={styles.searchBox}>
                  <Search size={15} className={styles.searchIcon} />
                  <input
                    type="text"
                    placeholder="Caută furnizor după denumire..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    autoFocus
                  />
                </div>
                <div className={styles.sortGroup}>
                  <button
                    type="button"
                    className={`${styles.sortPill} ${sortBy === 'value' ? styles.sortPillActive : ''}`}
                    onClick={() => setSortBy('value')}
                  >
                    Valoare
                  </button>
                  <button
                    type="button"
                    className={`${styles.sortPill} ${sortBy === 'count' ? styles.sortPillActive : ''}`}
                    onClick={() => setSortBy('count')}
                  >
                    Nr. NIR-uri
                  </button>
                  <button
                    type="button"
                    className={`${styles.sortPill} ${sortBy === 'name' ? styles.sortPillActive : ''}`}
                    onClick={() => setSortBy('name')}
                  >
                    A–Z
                  </button>
                </div>
              </div>

              {filteredSuppliers.length === 0 ? (
                <div className={styles.emptyState}>
                  Nu a fost găsit niciun furnizor pentru „{searchQuery}”.
                </div>
              ) : (
                <div className={styles.supplierList}>
                  {filteredSuppliers.map((sup) => {
                    const color = getSupplierColor(sup.name);
                    const pctWidth = Math.max(4, Math.round((sup.total / maxSupplierTotal) * 100));
                    return (
                      <button
                        key={sup.key}
                        type="button"
                        className={styles.supplierCard}
                        onClick={() => {
                          setSelectedKey(sup.key);
                          setDetailTab('nirs');
                          setProductQuery('');
                        }}
                      >
                        <div className={styles.supCardLeft}>
                          <div
                            className={styles.supAvatar}
                            style={{ background: color.soft, color: color.text }}
                          >
                            {getInitials(sup.name)}
                          </div>
                          <div className={styles.supInfo}>
                            <div className={styles.supNameRow}>
                              <span className={styles.supName}>{sup.name}</span>
                              {sup.issueCount > 0 && (
                                <span className={styles.warnBadge}>
                                  <AlertTriangle size={11} /> {sup.issueCount} dif.
                                </span>
                              )}
                            </div>
                            <div className={styles.supMeta}>
                              <span className="tabularNums">{sup.nirCount} {sup.nirCount === 1 ? 'NIR' : 'NIR-uri'}</span>
                              <span>•</span>
                              <span className="tabularNums">{sup.itemsCount} poz.</span>
                              <span>•</span>
                              <span>Ultima: {sup.lastDate}</span>
                            </div>
                            <div className={styles.supBarTrack}>
                              <div
                                className={styles.supBarFill}
                                style={{
                                  width: `${pctWidth}%`,
                                  backgroundColor: color.bg,
                                  backgroundImage: `repeating-linear-gradient(45deg, transparent, transparent 6px, ${color.stripe} 6px, ${color.stripe} 10px)`
                                }}
                              />
                            </div>
                          </div>
                        </div>

                        <div className={styles.supCardRight}>
                          <div className={styles.supValueCol}>
                            <span className={`${styles.supTotal} tabularNums`}>
                              {formatRon(sup.total)} <small>lei</small>
                            </span>
                            <span className={`${styles.supShare} tabularNums`}>
                              {sup.sharePct.toFixed(1)}% din lună
                            </span>
                          </div>
                          <ChevronRight size={17} className={styles.supChevron} />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <>
              {/* Supplier KPI Row */}
              <div className={styles.kpiGrid}>
                <div className={styles.kpiCard}>
                  <div className={styles.kpiTop}>
                    <span>Total Achiziții</span>
                    <div className={`${styles.kpiIcon} ${styles.iconIndigo}`}>
                      <Wallet size={15} />
                    </div>
                  </div>
                  <div className={`${styles.kpiValue} tabularNums`}>
                    {formatRon(selectedSupplier.total)} <small>lei</small>
                  </div>
                  <div className={styles.kpiSub}>
                    <strong className="tabularNums">{selectedSupplier.sharePct.toFixed(1)}%</strong> din totalul lunii
                  </div>
                </div>

                <div className={styles.kpiCard}>
                  <div className={styles.kpiTop}>
                    <span>Facturi / NIR-uri</span>
                    <div className={`${styles.kpiIcon} ${styles.iconEmerald}`}>
                      <FileCheck2 size={15} />
                    </div>
                  </div>
                  <div className={`${styles.kpiValue} tabularNums`}>{selectedSupplier.nirCount}</div>
                  <div className={styles.kpiSub}>
                    Medie: <strong className="tabularNums">{formatRon(selectedSupplier.avgPerNir)} lei</strong> / NIR
                  </div>
                </div>

                <div className={styles.kpiCard}>
                  <div className={styles.kpiTop}>
                    <span>Articole Recepționate</span>
                    <div className={`${styles.kpiIcon} ${styles.iconOrange}`}>
                      <Package size={15} />
                    </div>
                  </div>
                  <div className={`${styles.kpiValue} tabularNums`}>{selectedSupplier.itemsCount}</div>
                  <div className={styles.kpiSub}>
                    <strong className="tabularNums">{groupedProducts.length}</strong> produse distincte
                  </div>
                </div>

                <div className={styles.kpiCard}>
                  <div className={styles.kpiTop}>
                    <span>Status &amp; Ultima Livrare</span>
                    <div className={`${styles.kpiIcon} ${selectedSupplier.issueCount > 0 ? styles.iconRose : styles.iconCyan}`}>
                      {selectedSupplier.issueCount > 0 ? <AlertTriangle size={15} /> : <ShieldCheck size={15} />}
                    </div>
                  </div>
                  <div className={`${styles.kpiValue} ${selectedSupplier.issueCount > 0 ? styles.textRose : styles.textGreen}`}>
                    {selectedSupplier.issueCount > 0
                      ? `${selectedSupplier.issueCount} dif.`
                      : 'OK'}
                  </div>
                  <div className={styles.kpiSub}>
                    Ultima: <strong>{selectedSupplier.lastDate}</strong>
                  </div>
                </div>
              </div>

              {/* Detail Tabs */}
              <div className={styles.detailTabsRow}>
                <div className={styles.tabPills}>
                  <button
                    type="button"
                    className={`${styles.tabPill} ${detailTab === 'nirs' ? styles.tabPillActive : ''}`}
                    onClick={() => setDetailTab('nirs')}
                  >
                    <FileCheck2 size={14} />
                    <span>Facturi &amp; NIR-uri ({selectedSupplier.nirCount})</span>
                  </button>
                  <button
                    type="button"
                    className={`${styles.tabPill} ${detailTab === 'products' ? styles.tabPillActive : ''}`}
                    onClick={() => setDetailTab('products')}
                  >
                    <Package size={14} />
                    <span>Produse Achiziționate ({groupedProducts.length})</span>
                  </button>
                </div>

                {detailTab === 'products' && (
                  <div className={styles.viewModeToggle}>
                    <button
                      type="button"
                      className={`${styles.modeBtn} ${productViewMode === 'grouped' ? styles.modeBtnActive : ''}`}
                      onClick={() => setProductViewMode('grouped')}
                      title="Produse grupate"
                    >
                      <Layers size={13} /> Grupate
                    </button>
                    <button
                      type="button"
                      className={`${styles.modeBtn} ${productViewMode === 'lines' ? styles.modeBtnActive : ''}`}
                      onClick={() => setProductViewMode('lines')}
                      title="Toate liniile din facturi"
                    >
                      <List size={13} /> Toate liniile
                    </button>
                  </div>
                )}
              </div>

              {/* Detail Content */}
              {detailTab === 'nirs' ? (
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>NIR</th>
                        <th>Nr. Factură</th>
                        <th>Data</th>
                        <th className={styles.alignRight}>Poziții</th>
                        <th className={styles.alignRight}>Valoare (lei)</th>
                        <th className={styles.alignCenter}>Status</th>
                        <th className={styles.alignRight}>Acțiune</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedSupplier.nirs.map((nir) => (
                        <tr key={nir.sheetName}>
                          <td className="tabularNums">
                            <strong>NIR {nir.nirNumber}</strong>
                          </td>
                          <td className="tabularNums">{nir.invoiceNumber || '—'}</td>
                          <td>{nir.invoiceDate || '—'}</td>
                          <td className={`${styles.alignRight} tabularNums`}>{nir.itemsCount}</td>
                          <td className={`${styles.alignRight} tabularNums`}>
                            <strong>{formatRon(nir.nirTotal)}</strong>
                          </td>
                          <td className={styles.alignCenter}>
                            <span className={nir.ok ? styles.okPill : styles.diffPill}>
                              {nir.ok ? 'OK' : `Dif. ${nir.diff.toFixed(2)}`}
                            </span>
                          </td>
                          <td className={styles.alignRight}>
                            <button
                              type="button"
                              className={styles.viewBtn}
                              onClick={() => onViewSheet?.(nir.sheetName)}
                            >
                              <Eye size={13} />
                              <span>Vezi / Print</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <>
                  <div className={styles.searchBox}>
                    <Search size={15} className={styles.searchIcon} />
                    <input
                      type="text"
                      placeholder={
                        productViewMode === 'grouped'
                          ? 'Caută produs după denumire sau U/M...'
                          : 'Caută după produs, nr. factură sau nr. NIR...'
                      }
                      value={productQuery}
                      onChange={(e) => setProductQuery(e.target.value)}
                    />
                  </div>

                  {productViewMode === 'grouped' ? (
                    <div className={styles.tableWrap}>
                      <table className={styles.table}>
                        <thead>
                          <tr>
                            <th>Produs</th>
                            <th className={styles.alignCenter}>U/M</th>
                            <th className={styles.alignRight}>Cant. totală</th>
                            <th className={styles.alignRight}>Preț unitar</th>
                            <th className={styles.alignRight}>Valoare (lei)</th>
                            <th>NIR-uri</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredGroupedProducts.length === 0 ? (
                            <tr>
                              <td colSpan={6} className={styles.emptyCell}>
                                Niciun produs găsit.
                              </td>
                            </tr>
                          ) : (
                            filteredGroupedProducts.map((p) => {
                              const hasRange = Math.abs(p.maxPrice - p.minPrice) > 0.009;
                              return (
                                <tr key={p.key}>
                                  <td className={styles.prodNameCell}>{p.name}</td>
                                  <td className={styles.alignCenter}>{p.um}</td>
                                  <td className={`${styles.alignRight} tabularNums`}>
                                    {formatQty(p.totalQty)}
                                  </td>
                                  <td className={`${styles.alignRight} tabularNums`}>
                                    {hasRange
                                      ? `${formatRon(p.minPrice)}–${formatRon(p.maxPrice)}`
                                      : formatRon(p.minPrice || p.avgPrice)}
                                  </td>
                                  <td className={`${styles.alignRight} tabularNums`}>
                                    <strong>{formatRon(p.totalVal)}</strong>
                                  </td>
                                  <td>
                                    <div className={styles.nirRefsWrap}>
                                      {p.nirRefs.map((ref) => (
                                        <button
                                          key={ref.sheetName}
                                          type="button"
                                          className={styles.nirRefChip}
                                          onClick={() => onViewSheet?.(ref.sheetName)}
                                          title={`Deschide NIR ${ref.nirNumber}`}
                                        >
                                          #{ref.nirNumber}
                                        </button>
                                      ))}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className={styles.tableWrap}>
                      <table className={styles.table}>
                        <thead>
                          <tr>
                            <th>NIR / Factură</th>
                            <th>Produs</th>
                            <th className={styles.alignCenter}>U/M</th>
                            <th className={styles.alignRight}>Cant.</th>
                            <th className={styles.alignRight}>Preț unitar</th>
                            <th className={styles.alignRight}>Valoare (lei)</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredLines.length === 0 ? (
                            <tr>
                              <td colSpan={6} className={styles.emptyCell}>
                                Nicio poziție găsită.
                              </td>
                            </tr>
                          ) : (
                            filteredLines.map((l, idx) => (
                              <tr key={`${l.sheetName}-${idx}`}>
                                <td>
                                  <button
                                    type="button"
                                    className={styles.nirRefChip}
                                    onClick={() => onViewSheet?.(l.sheetName)}
                                  >
                                    NIR {l.nirNumber}
                                  </button>
                                  <div className={styles.lineSubMeta}>{l.invoiceDate}</div>
                                </td>
                                <td className={styles.prodNameCell}>{l.name}</td>
                                <td className={styles.alignCenter}>{l.um}</td>
                                <td className={`${styles.alignRight} tabularNums`}>
                                  {formatQty(l.quantity)}
                                </td>
                                <td className={`${styles.alignRight} tabularNums`}>
                                  {formatRon(l.unitPrice)}
                                </td>
                                <td className={`${styles.alignRight} tabularNums`}>
                                  <strong>{formatRon(l.total)}</strong>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
