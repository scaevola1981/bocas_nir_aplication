import React, { useMemo, useState } from 'react';
import {
  Wallet, FileCheck2, Package, ShieldCheck, AlertTriangle,
  FolderOpen, FolderOutput, RefreshCw, ArrowRight, Eye, Lightbulb,
  FileArchive, CheckCircle2, HardDriveDownload, Sparkles, ChevronRight
} from 'lucide-react';
import { DropZone } from './DropZone';
import { calculateNirGestiuneCode } from '../services/excelEngine';
import styles from './DashboardView.module.css';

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

function getAvatarColor(name) {
  let hash = 0;
  const s = String(name || '');
  for (let i = 0; i < s.length; i++) hash = (hash * 31 + s.charCodeAt(i)) % 997;
  return SUPPLIER_COLORS[hash % SUPPLIER_COLORS.length];
}

function formatRon(val) {
  const n = Number(val || 0);
  return n.toLocaleString('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatCompact(val) {
  const n = Number(val || 0);
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return n.toFixed(0);
}

export function DashboardView({
  excelState,
  auditResult,
  backupsCount,
  loadingExcel,
  processingInvoice,
  onConnectExcel,
  onDownloadExcel,
  onSaveExcelAs,
  saveMode = 'direct',
  onChangeSaveMode,
  onFilesSelected,
  onViewSheet,
  onOpenSuppliers,
  onOpenAnalytics,
  onNavigate
}) {
  const [hoveredBar, setHoveredBar] = useState(null);

  const stats = useMemo(() => {
    const summaries = auditResult?.nirSummaries || [];
    const totalNirs = summaries.length;
    const totalValue = summaries.reduce((acc, s) => acc + Number(s.nirTotal || 0), 0);
    const okCount = summaries.filter((s) => s.ok).length;
    const reconciledRate = totalNirs > 0 ? Math.round((okCount / totalNirs) * 100) : 100;
    const avgValue = totalNirs > 0 ? totalValue / totalNirs : 0;

    // Latest 12 NIRs sorted chronologically for column chart
    const chartData = [...summaries]
      .sort((a, b) => a.nirNumber - b.nirNumber)
      .slice(-12);
    const maxBarValue = Math.max(1, ...chartData.map((d) => Number(d.nirTotal || 0)));

    // Top 5 suppliers aggregated by real total
    const supMap = new Map();
    for (const s of summaries) {
      const displayName = String(s.supplierName || 'Nespecificat').trim();
      const key = displayName.toUpperCase();
      const prev = supMap.get(key) || { key, name: displayName, total: 0, count: 0 };
      prev.total += Number(s.nirTotal || 0);
      prev.count += 1;
      supMap.set(key, prev);
    }
    const totalSuppliersCount = supMap.size;
    const topSuppliers = Array.from(supMap.values())
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);
    const maxSupplierTotal = Math.max(1, ...topSuppliers.map((s) => s.total));

    // Biggest NIR
    const biggestNir = summaries.reduce(
      (best, cur) => (!best || cur.nirTotal > best.nirTotal ? cur : best),
      null
    );

    return {
      summaries,
      totalNirs,
      totalValue,
      okCount,
      reconciledRate,
      avgValue,
      chartData,
      maxBarValue,
      topSuppliers,
      totalSuppliersCount,
      maxSupplierTotal,
      biggestNir
    };
  }, [auditResult]);

  // Disconnected onboarding hero
  if (!excelState.connected) {
    return (
      <div className={styles.onboardingWrap}>
        <section className={styles.onboardingHero}>
          <div className={styles.heroGlow} />
          <div className={styles.onboardingContent}>
            <span className={styles.heroEyebrow}>
              <Sparkles size={13} /> Procesare 100% locală • Zero date trimise în cloud
            </span>
            <h1 className={styles.onboardingTitle}>
              Panou de Control e-Factură &amp; NIR
            </h1>
            <p className={styles.onboardingSub}>
              Conectează registrul tău Excel <code>.xlsx</code> pentru a vedea evoluția intrărilor, top furnizori, auditul de integritate și pentru a importa facturi direct din <strong>.zip SPV</strong>, <strong>.xml</strong> sau <strong>.pdf</strong>.
            </p>
            <button
              type="button"
              className={styles.heroCta}
              onClick={onConnectExcel}
              disabled={loadingExcel}
            >
              {loadingExcel ? <RefreshCw size={18} className={styles.spin} /> : <FolderOpen size={18} />}
              <span>{loadingExcel ? 'Se analizează registrul...' : 'Alege Fișierul Excel (.xlsx)'}</span>
            </button>
          </div>
          <div className={styles.onboardingVisual}>
            <img
              src={`${import.meta.env.BASE_URL}app-icon.png`}
              alt="Bocas Gestiune"
              className={styles.onboardingLogo}
            />
          </div>
        </section>

        <div className={styles.featureGrid}>
          <div className={styles.featureCard}>
            <div className={`${styles.featureIcon} ${styles.iconIndigo}`}>
              <FileArchive size={22} />
            </div>
            <h3>Import Rapid SPV .zip</h3>
            <p>Tragi arhiva descărcată direct din ANAF SPV — XML-ul oficial se citește instant, fără dezarhivare.</p>
          </div>
          <div className={styles.featureCard}>
            <div className={`${styles.featureIcon} ${styles.iconEmerald}`}>
              <ShieldCheck size={22} />
            </div>
            <h3>Audit NIR ↔ Gestiune</h3>
            <p>Verifică automat egalitatea sumelor, codurile duplicate și previne erorile la NIR-uri cu peste 22 poziții.</p>
          </div>
          <div className={styles.featureCard}>
            <div className={`${styles.featureIcon} ${styles.iconOrange}`}>
              <Wallet size={22} />
            </div>
            <h3>Backup Automat &amp; Print A4</h3>
            <p>Salvează automat ultimele 15 copii locale și generează NIR-uri oficiale gata de tipărire A4.</p>
          </div>
        </div>
      </div>
    );
  }

  const canSaveDirect = Boolean(excelState.isLocalApi || excelState.isNativeHandle);
  const issues = auditResult?.issues || [];
  const hasErrors = !auditResult?.ok;
  const nextNirCode = calculateNirGestiuneCode(excelState.yearStr, excelState.monthStr, excelState.nextNirNum);
  const recentNirs = stats.summaries.slice(0, 6);

  return (
    <div className={styles.dashboard}>
      {/* Hero Header Row */}
      <div className={styles.heroRow}>
        <div>
          <h1 className={styles.pageTitle}>
            Panou Gestiune — <span className={styles.monthAccent}>{excelState.monthStr} {excelState.yearStr}</span>
          </h1>
          <div className={styles.heroMeta}>
            {onChangeSaveMode ? (
              <button
                type="button"
                className={
                  saveMode === 'save_as'
                    ? styles.saveBadgeSaveAs
                    : canSaveDirect
                      ? styles.saveBadgeDirect
                      : styles.saveBadgeDownload
                }
                onClick={() => onChangeSaveMode(saveMode === 'save_as' ? 'direct' : 'save_as')}
                title="Click pentru a schimba modul de salvare (direct / alege folderul)"
              >
                {saveMode === 'save_as' ? (
                  <>
                    <FolderOutput size={13} />
                    <span>Mod: Alege folderul (Salvează ca...)</span>
                    <span className={styles.badgeSwitchCue}>Schimbă</span>
                  </>
                ) : canSaveDirect ? (
                  <>
                    <CheckCircle2 size={13} />
                    <span>Salvare directă în fișier</span>
                    <span className={styles.badgeSwitchCue}>Schimbă</span>
                  </>
                ) : (
                  <>
                    <HardDriveDownload size={13} />
                    <span>Salvare prin descărcare copie</span>
                    <span className={styles.badgeSwitchCue}>Schimbă</span>
                  </>
                )}
              </button>
            ) : (
              <span className={canSaveDirect ? styles.saveBadgeDirect : styles.saveBadgeDownload}>
                {canSaveDirect ? <CheckCircle2 size={13} /> : <HardDriveDownload size={13} />}
                {canSaveDirect ? 'Salvare directă în fișier' : 'Salvare prin descărcare copie'}
              </span>
            )}
            <span className={styles.metaSep}>•</span>
            <span className={`${styles.nextCodeChip} tabularNums`}>
              Următorul: <strong>NIR {excelState.nextNirNum}</strong> · Cod <strong>{excelState.nextCod}</strong> · {nextNirCode}
            </span>
          </div>
        </div>

        <div className={styles.heroActions}>
          <button
            type="button"
            className={styles.ghostBtn}
            onClick={onConnectExcel}
            disabled={loadingExcel}
          >
            {loadingExcel ? <RefreshCw size={15} className={styles.spin} /> : <FolderOpen size={15} />}
            <span>Schimbă fișierul</span>
          </button>
          <button
            type="button"
            className={styles.primarySoftBtn}
            onClick={onSaveExcelAs || onDownloadExcel}
          >
            <FolderOutput size={15} />
            <span>Salvează ca...</span>
          </button>
        </div>
      </div>

      {/* Row 1: 4 Colorful KPI Cards (Elegostra style) */}
      <div className={styles.kpiGrid}>
        <div className={styles.kpiCard}>
          <div className={styles.kpiTop}>
            <span className={styles.kpiLabel}>Valoare Intrări Lună</span>
            <div className={`${styles.kpiIcon} ${styles.iconIndigo}`}>
              <Wallet size={18} />
            </div>
          </div>
          <div className={`${styles.kpiValue} tabularNums`}>
            {formatRon(stats.totalValue)} <small>lei</small>
          </div>
          <div className={styles.kpiSub}>
            Medie: <strong className="tabularNums">{formatRon(stats.avgValue)} lei</strong> / NIR
          </div>
        </div>

        <div className={styles.kpiCard} onClick={() => onNavigate('archive')} role="button" tabIndex={0}>
          <div className={styles.kpiTop}>
            <span className={styles.kpiLabel}>NIR-uri Emise</span>
            <div className={`${styles.kpiIcon} ${styles.iconEmerald}`}>
              <FileCheck2 size={18} />
            </div>
          </div>
          <div className={`${styles.kpiValue} tabularNums`}>{stats.totalNirs}</div>
          <div className={styles.kpiSub}>
            <span className={styles.pillGreen}>Următor: NIR {excelState.nextNirNum}</span>
          </div>
        </div>

        <div className={styles.kpiCard} onClick={() => onNavigate('gestiune')} role="button" tabIndex={0}>
          <div className={styles.kpiTop}>
            <span className={styles.kpiLabel}>Poziții în Gestiune</span>
            <div className={`${styles.kpiIcon} ${styles.iconOrange}`}>
              <Package size={18} />
            </div>
          </div>
          <div className={`${styles.kpiValue} tabularNums`}>{auditResult?.totalGestiuneProducts || 0}</div>
          <div className={styles.kpiSub}>
            Ultimul cod: <strong className="tabularNums">{excelState.maxCod || '—'}</strong>
          </div>
        </div>

        <div
          className={`${styles.kpiCard} ${issues.length > 0 ? styles.kpiCardAlert : ''}`}
          onClick={() => onNavigate('maintenance')}
          role="button"
          tabIndex={0}
        >
          <div className={styles.kpiTop}>
            <span className={styles.kpiLabel}>Integritate Registru</span>
            <div className={`${styles.kpiIcon} ${hasErrors ? styles.iconRose : issues.length > 0 ? styles.iconOrange : styles.iconCyan}`}>
              {issues.length > 0 ? <AlertTriangle size={18} /> : <ShieldCheck size={18} />}
            </div>
          </div>
          <div className={`${styles.kpiValue} tabularNums`}>{stats.reconciledRate}%</div>
          <div className={styles.kpiSub}>
            {issues.length === 0 ? (
              <span className={styles.pillGreen}>0 neconcordanțe • {backupsCount} backup</span>
            ) : (
              <span className={hasErrors ? styles.pillRose : styles.pillOrange}>
                {issues.length} {issues.length === 1 ? 'atenționare' : 'atenționări'} — verifică
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Row 2: 3-Column Bento Analytics Grid */}
      <div className={styles.analyticsGrid}>
        {/* Chart 1: Evoluție Intrări pe NIR (interactive — click card for full analytics, click bar for single NIR) */}
        <section
          className={`${styles.bentoCard} ${styles.supCardInteractive}`}
          onClick={() => onOpenAnalytics?.()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onOpenAnalytics?.();
            }
          }}
        >
          <div className={styles.cardHead}>
            <div>
              <h3 className={styles.cardTitle}>Evoluție Intrări pe NIR</h3>
              <p className={styles.cardSub}>Apasă pe card pentru analiză completă • Click pe bară pentru detalii</p>
            </div>
            <button
              type="button"
              className={styles.viewAllBtn}
              onClick={(e) => {
                e.stopPropagation();
                onOpenAnalytics?.();
              }}
            >
              Analiză ({stats.totalNirs}) <ArrowRight size={13} />
            </button>
          </div>

          {stats.chartData.length === 0 ? (
            <div className={styles.chartEmpty}>Nu există încă NIR-uri pentru afișarea graficului.</div>
          ) : (
            <div className={styles.chartWrap}>
              {hoveredBar && (
                <div className={styles.chartTooltip}>
                  <strong>NIR {hoveredBar.nirNumber}</strong> • {hoveredBar.supplierName || '—'}
                  <div className={styles.tooltipMeta}>
                    <span className="tabularNums">{formatRon(hoveredBar.nirTotal)} lei</span>
                    <span>•</span>
                    <span>{hoveredBar.itemsCount} poz.</span>
                  </div>
                </div>
              )}
              <svg viewBox="0 0 600 220" className={styles.barSvg} role="img" aria-label="Evoluție valori pe NIR">
                <defs>
                  <linearGradient id="bocasBarGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2563eb" />
                    <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.65" />
                  </linearGradient>
                  <linearGradient id="bocasBarGradHover" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#1d4ed8" />
                    <stop offset="100%" stopColor="#06b6d4" stopOpacity="0.92" />
                  </linearGradient>
                  <pattern id="bocasStripes" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                    <line x1="0" y1="0" x2="0" y2="8" stroke="rgba(255,255,255,0.28)" strokeWidth="2.5" />
                  </pattern>
                </defs>

                {/* Horizontal gridlines */}
                {[0, 0.25, 0.5, 0.75, 1].map((t, i) => {
                  const y = 20 + (1 - t) * 162;
                  return (
                    <g key={i}>
                      <line x1="48" y1={y} x2="590" y2={y} stroke="var(--border)" strokeDasharray={t === 0 ? undefined : '4 4'} />
                      <text x="42" y={y + 4} textAnchor="end" className={styles.axisLabel}>
                        {formatCompact(stats.maxBarValue * t)}
                      </text>
                    </g>
                  );
                })}

                {/* Bars */}
                {stats.chartData.map((d, idx) => {
                  const plotW = 532;
                  const slotW = plotW / stats.chartData.length;
                  const barW = Math.min(44, Math.max(14, slotW * 0.62));
                  const x = 54 + idx * slotW + (slotW - barW) / 2;
                  const ratio = Math.max(0.03, Number(d.nirTotal || 0) / stats.maxBarValue);
                  const h = ratio * 162;
                  const y = 182 - h;
                  const isHovered = hoveredBar?.sheetName === d.sheetName;

                  return (
                    <g
                      key={d.sheetName}
                      className={styles.barGroup}
                      onMouseEnter={() => setHoveredBar(d)}
                      onMouseLeave={() => setHoveredBar(null)}
                      onClick={(e) => {
                        e.stopPropagation();
                        onViewSheet(d.sheetName);
                      }}
                    >
                      <rect
                        x={x}
                        y={y}
                        width={barW}
                        height={h}
                        rx="7"
                        fill={isHovered ? 'url(#bocasBarGradHover)' : 'url(#bocasBarGrad)'}
                      />
                      <rect
                        x={x}
                        y={y}
                        width={barW}
                        height={h}
                        rx="7"
                        fill="url(#bocasStripes)"
                      />
                      <text x={x + barW / 2} y="202" textAnchor="middle" className={styles.axisLabel}>
                        #{d.nirNumber}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
        </section>

        {/* Chart 2: Top Furnizori (interactive — click card for all suppliers, click row for supplier profile) */}
        <section
          className={`${styles.bentoCard} ${styles.supCardInteractive}`}
          onClick={() => onOpenSuppliers?.(null)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onOpenSuppliers?.(null);
            }
          }}
        >
          <div className={styles.cardHead}>
            <div>
              <h3 className={styles.cardTitle}>Top Furnizori</h3>
              <p className={styles.cardSub}>Apasă pe o firmă pentru NIR-uri și produse</p>
            </div>
            {stats.totalSuppliersCount > 0 && (
              <button
                type="button"
                className={styles.viewAllBtn}
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenSuppliers?.(null);
                }}
              >
                Toți ({stats.totalSuppliersCount}) <ArrowRight size={13} />
              </button>
            )}
          </div>

          <div className={`${styles.supHeadline} tabularNums`}>
            {formatRon(stats.totalValue)} <small>lei</small>
          </div>

          {stats.topSuppliers.length === 0 ? (
            <div className={styles.chartEmpty}>Fără date încă.</div>
          ) : (
            <div className={styles.supList}>
              {stats.topSuppliers.map((sup, idx) => {
                const color = SUPPLIER_COLORS[idx % SUPPLIER_COLORS.length];
                const pct = Math.max(6, Math.round((sup.total / stats.maxSupplierTotal) * 100));
                return (
                  <button
                    key={sup.key}
                    type="button"
                    className={styles.supRowBtn}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenSuppliers?.(sup.key);
                    }}
                    title={`Vezi toate facturile și produsele de la ${sup.name}`}
                  >
                    <div className={styles.supTop}>
                      <span className={styles.supNameWrap}>
                        <span className={styles.supName}>{sup.name}</span>
                        <span className={styles.supMetaTag}>{sup.count}</span>
                      </span>
                      <span className={styles.supRightGroup}>
                        <span className={`${styles.supVal} tabularNums`}>{formatRon(sup.total)} lei</span>
                        <ChevronRight size={13} className={styles.supChevron} />
                      </span>
                    </div>
                    <div className={styles.supTrack}>
                      <div
                        className={styles.supFill}
                        style={{
                          width: `${pct}%`,
                          backgroundColor: color.bg,
                          backgroundImage: `repeating-linear-gradient(45deg, transparent, transparent 6px, ${color.stripe} 6px, ${color.stripe} 10px)`
                        }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Card 3: Gradient Insights Card (Zentra + Elegostra signature widget) */}
        <section className={`${styles.insightCard} ${issues.length > 0 ? styles.insightWarn : styles.insightHealthy}`}>
          <div className={styles.insightBadge}>
            <Lightbulb size={13} />
            <span>Status &amp; Insights</span>
          </div>

          <div className={`${styles.insightBig} tabularNums`}>{stats.reconciledRate}%</div>

          {issues.length > 0 ? (
            <>
              <p className={styles.insightText}>
                Au fost detectate <strong>{issues.length} observații</strong> în registrul curent.
                {' '}
                {issues[0].message}
              </p>
              <button
                type="button"
                className={styles.insightBtn}
                onClick={() => onNavigate('maintenance')}
              >
                <span>Deschide Backup &amp; Reparații</span>
                <ArrowRight size={15} />
              </button>
            </>
          ) : (
            <>
              <p className={styles.insightText}>
                Toate cele <strong>{stats.totalNirs} NIR-uri</strong> sunt reconciliate corect cu Gestiunea.
                {stats.biggestNir && (
                  <> Cel mai mare NIR: <strong>NIR {stats.biggestNir.nirNumber}</strong> ({formatRon(stats.biggestNir.nirTotal)} lei).</>
                )}
              </p>
              <button
                type="button"
                className={styles.insightBtn}
                onClick={() => onNavigate('archive')}
              >
                <span>Vezi Arhivă NIR-uri</span>
                <ArrowRight size={15} />
              </button>
            </>
          )}
        </section>
      </div>

      {/* Row 3: Rapid Import + Recent Activity */}
      <div className={styles.bottomGrid}>
        <section className={styles.bentoCard}>
          <div className={styles.cardHead}>
            <div>
              <h3 className={styles.cardTitle}>Import Rapid Factură</h3>
              <p className={styles.cardSub}>Trage direct arhiva .zip SPV ANAF, .xml sau .pdf</p>
            </div>
          </div>
          <DropZone
            onFilesSelected={onFilesSelected}
            disabled={!excelState.connected}
            processing={processingInvoice}
          />
        </section>

        <section className={styles.bentoCard}>
          <div className={styles.cardHead}>
            <div>
              <h3 className={styles.cardTitle}>Activitate Recentă</h3>
              <p className={styles.cardSub}>Ultimele recepții înregistrate</p>
            </div>
            <button
              type="button"
              className={styles.viewAllBtn}
              onClick={() => onNavigate('archive')}
            >
              Vezi toate <ArrowRight size={13} />
            </button>
          </div>

          {recentNirs.length === 0 ? (
            <div className={styles.chartEmpty}>Încă nu există activitate în acest registru.</div>
          ) : (
            <div className={styles.txList}>
              {recentNirs.map((s) => {
                const avatar = getAvatarColor(s.supplierName);
                return (
                  <div key={s.sheetName} className={styles.txRow}>
                    <div
                      className={styles.txAvatar}
                      style={{ background: avatar.soft, color: avatar.text }}
                    >
                      {getInitials(s.supplierName)}
                    </div>
                    <div className={styles.txInfo}>
                      <div className={styles.txTitle}>{s.supplierName || 'Furnizor'}</div>
                      <div className={styles.txSub}>
                        <span className="tabularNums">NIR {s.nirNumber}</span> • {s.invoiceDate || '—'} • {s.itemsCount} poz.
                      </div>
                    </div>
                    <div className={styles.txRight}>
                      <span className={`${styles.txAmount} tabularNums`}>{formatRon(s.nirTotal)} lei</span>
                      <div className={styles.txActions}>
                        <span className={s.ok ? styles.txOk : styles.txDiff}>
                          {s.ok ? 'OK' : `Dif. ${s.diff.toFixed(0)}`}
                        </span>
                        <button
                          type="button"
                          className={styles.txViewBtn}
                          onClick={() => onViewSheet(s.sheetName)}
                          title="Vezi și printează A4"
                        >
                          <Eye size={13} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
