import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  TrendingUp,
  X,
  Eye,
  Wallet,
  Calculator,
  ArrowUpRight,
  ArrowDownRight
} from 'lucide-react';
import styles from './NirAnalyticsModal.module.css';

function formatRon(val) {
  return Number(val || 0).toLocaleString('ro-RO', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function formatCompact(val) {
  const n = Number(val || 0);
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return n.toFixed(0);
}

export function NirAnalyticsModal({
  isOpen,
  excelState,
  auditResult,
  onClose,
  onViewSheet
}) {
  const [rangeMode, setRangeMode] = useState('all'); // 'all' | 'last12' | 'top10'
  const [chartType, setChartType] = useState('bars'); // 'bars' | 'cumulative'
  const [sortBy, setSortBy] = useState('chronological'); // 'chronological' | 'value' | 'items'
  const [activeSheet, setActiveSheet] = useState(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (isOpen) {
      setActiveSheet(null);
    }
  }, [isOpen]);

  const {
    enrichedAll,
    grandTotal,
    avgValue,
    medianValue,
    maxNir,
    minNir
  } = useMemo(() => {
    const raw = [...(auditResult?.nirSummaries || [])].sort(
      (a, b) => a.nirNumber - b.nirNumber
    );
    const total = raw.reduce((acc, s) => acc + Number(s.nirTotal || 0), 0);

    let running = 0;
    const enriched = raw.map((s) => {
      const val = Number(s.nirTotal || 0);
      running += val;
      return {
        ...s,
        nirTotal: val,
        cumulativeTotal: Number(running.toFixed(2)),
        sharePct: total > 0 ? (val / total) * 100 : 0
      };
    });

    const avg = enriched.length > 0 ? total / enriched.length : 0;

    let median = 0;
    if (enriched.length > 0) {
      const sortedVals = enriched.map((e) => e.nirTotal).sort((a, b) => a - b);
      const mid = Math.floor(sortedVals.length / 2);
      median = sortedVals.length % 2 === 0
        ? (sortedVals[mid - 1] + sortedVals[mid]) / 2
        : sortedVals[mid];
    }

    const biggest = enriched.reduce(
      (best, cur) => (!best || cur.nirTotal > best.nirTotal ? cur : best),
      null
    );
    const smallest = enriched.reduce(
      (best, cur) => (!best || cur.nirTotal < best.nirTotal ? cur : best),
      null
    );

    return {
      enrichedAll: enriched,
      grandTotal: total,
      avgValue: avg,
      medianValue: median,
      maxNir: biggest,
      minNir: smallest
    };
  }, [auditResult]);

  const chartItems = useMemo(() => {
    if (rangeMode === 'last12') {
      return enrichedAll.slice(-12);
    }
    if (rangeMode === 'top10') {
      return [...enrichedAll]
        .sort((a, b) => b.nirTotal - a.nirTotal)
        .slice(0, 10);
    }
    return enrichedAll;
  }, [enrichedAll, rangeMode]);

  const tableItems = useMemo(() => {
    const list = [...chartItems];
    if (sortBy === 'value') {
      list.sort((a, b) => b.nirTotal - a.nirTotal);
    } else if (sortBy === 'items') {
      list.sort((a, b) => b.itemsCount - a.itemsCount || b.nirTotal - a.nirTotal);
    } else {
      list.sort((a, b) => b.nirNumber - a.nirNumber);
    }
    return list;
  }, [chartItems, sortBy]);

  const activeItem = useMemo(() => {
    if (!activeSheet) return null;
    return enrichedAll.find((e) => e.sheetName === activeSheet) || null;
  }, [enrichedAll, activeSheet]);

  if (!isOpen) return null;

  // Chart geometry
  const svgW = 820;
  const svgH = 270;
  const padLeft = 58;
  const padRight = 24;
  const padTop = 26;
  const padBottom = 38;
  const plotW = svgW - padLeft - padRight;
  const plotH = svgH - padTop - padBottom;
  const baseY = padTop + plotH;

  const maxBarVal = Math.max(
    1,
    avgValue * 1.08,
    ...chartItems.map((d) => d.nirTotal)
  );
  const maxCumVal = Math.max(
    1,
    ...chartItems.map((d) => (rangeMode === 'top10' ? d.nirTotal : d.cumulativeTotal))
  );
  const avgY = baseY - (avgValue / maxBarVal) * plotH;

  const labelStep = chartItems.length > 26 ? 3 : chartItems.length > 18 ? 2 : 1;

  // Cumulative series points (in Top 10 mode, compute local cumulative so the curve stays monotonic)
  let localCum = 0;
  const cumPoints = chartItems.map((d, idx) => {
    const yVal = rangeMode === 'top10' ? (localCum += d.nirTotal) : d.cumulativeTotal;
    const x =
      chartItems.length === 1
        ? padLeft + plotW / 2
        : padLeft + (idx / (chartItems.length - 1)) * plotW;
    return { d, idx, x, yVal };
  });
  const effectiveMaxCum = Math.max(1, ...cumPoints.map((p) => p.yVal));
  const scaledCumPoints = cumPoints.map((p) => ({
    ...p,
    y: baseY - (p.yVal / effectiveMaxCum) * plotH
  }));

  const polylineStr = scaledCumPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const areaPathStr =
    scaledCumPoints.length > 0
      ? `M ${scaledCumPoints[0].x.toFixed(1)},${baseY} ` +
        scaledCumPoints.map((p) => `L ${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ') +
        ` L ${scaledCumPoints[scaledCumPoints.length - 1].x.toFixed(1)},${baseY} Z`
      : '';

  return (
    <div
      className={`${styles.overlay} no-print`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Analiză evoluție intrări pe NIR"
    >
      <div className={styles.modal}>
        {/* Header */}
        <div className={styles.header}>
          <div className={styles.headerLeft}>
            <div className={styles.headerIcon}>
              <BarChart3 size={20} />
            </div>
            <div>
              <h2 className={styles.title}>Analiză Evoluție Intrări pe NIR</h2>
              <p className={styles.subtitle}>
                <strong className="tabularNums">{enrichedAll.length}</strong> recepții • Total:{' '}
                <strong className="tabularNums">{formatRon(grandTotal)} lei</strong> •{' '}
                {excelState?.monthStr} {excelState?.yearStr}
              </p>
            </div>
          </div>

          <button type="button" className={styles.closeBtn} onClick={onClose} title="Închide (Esc)">
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className={styles.body}>
          {/* 4 KPI Cards */}
          <div className={styles.kpiGrid}>
            <div className={styles.kpiCard}>
              <div className={styles.kpiTop}>
                <span>Total Intrări</span>
                <div className={`${styles.kpiIcon} ${styles.iconOcean}`}>
                  <Wallet size={15} />
                </div>
              </div>
              <div className={`${styles.kpiValue} tabularNums`}>
                {formatRon(grandTotal)} <small>lei</small>
              </div>
              <div className={styles.kpiSub}>
                Din <strong>{enrichedAll.length}</strong> NIR-uri emise
              </div>
            </div>

            <div className={styles.kpiCard}>
              <div className={styles.kpiTop}>
                <span>Medie &amp; Mediană / NIR</span>
                <div className={`${styles.kpiIcon} ${styles.iconIndigo}`}>
                  <Calculator size={15} />
                </div>
              </div>
              <div className={`${styles.kpiValue} tabularNums`}>
                {formatRon(avgValue)} <small>lei</small>
              </div>
              <div className={styles.kpiSub}>
                Mediană: <strong className="tabularNums">{formatRon(medianValue)} lei</strong>
              </div>
            </div>

            <button
              type="button"
              className={`${styles.kpiCard} ${styles.kpiClickable}`}
              onClick={() => maxNir && onViewSheet?.(maxNir.sheetName)}
              disabled={!maxNir}
              title={maxNir ? `Deschide NIR ${maxNir.nirNumber}` : ''}
            >
              <div className={styles.kpiTop}>
                <span>Cel mai mare NIR</span>
                <div className={`${styles.kpiIcon} ${styles.iconEmerald}`}>
                  <ArrowUpRight size={15} />
                </div>
              </div>
              <div className={`${styles.kpiValue} tabularNums`}>
                {maxNir ? `${formatRon(maxNir.nirTotal)} ` : '—'}
                {maxNir && <small>lei</small>}
              </div>
              <div className={styles.kpiSub}>
                {maxNir ? (
                  <>
                    <strong>NIR {maxNir.nirNumber}</strong> • {maxNir.supplierName || '—'}
                  </>
                ) : (
                  '—'
                )}
              </div>
            </button>

            <button
              type="button"
              className={`${styles.kpiCard} ${styles.kpiClickable}`}
              onClick={() => minNir && onViewSheet?.(minNir.sheetName)}
              disabled={!minNir}
              title={minNir ? `Deschide NIR ${minNir.nirNumber}` : ''}
            >
              <div className={styles.kpiTop}>
                <span>Cel mai mic NIR</span>
                <div className={`${styles.kpiIcon} ${styles.iconOrange}`}>
                  <ArrowDownRight size={15} />
                </div>
              </div>
              <div className={`${styles.kpiValue} tabularNums`}>
                {minNir ? `${formatRon(minNir.nirTotal)} ` : '—'}
                {minNir && <small>lei</small>}
              </div>
              <div className={styles.kpiSub}>
                {minNir ? (
                  <>
                    <strong>NIR {minNir.nirNumber}</strong> • {minNir.supplierName || '—'}
                  </>
                ) : (
                  '—'
                )}
              </div>
            </button>
          </div>

          {/* Chart Card */}
          <section className={styles.chartCard}>
            <div className={styles.chartToolbar}>
              <div className={styles.pillGroup}>
                <button
                  type="button"
                  className={`${styles.pill} ${rangeMode === 'all' ? styles.pillActive : ''}`}
                  onClick={() => setRangeMode('all')}
                >
                  Toate ({enrichedAll.length})
                </button>
                <button
                  type="button"
                  className={`${styles.pill} ${rangeMode === 'last12' ? styles.pillActive : ''}`}
                  onClick={() => setRangeMode('last12')}
                >
                  Ultimele 12
                </button>
                <button
                  type="button"
                  className={`${styles.pill} ${rangeMode === 'top10' ? styles.pillActive : ''}`}
                  onClick={() => setRangeMode('top10')}
                >
                  Top 10 valoare
                </button>
              </div>

              <div className={styles.pillGroup}>
                <button
                  type="button"
                  className={`${styles.pill} ${chartType === 'bars' ? styles.pillActive : ''}`}
                  onClick={() => setChartType('bars')}
                >
                  <BarChart3 size={13} /> Bare per NIR
                </button>
                <button
                  type="button"
                  className={`${styles.pill} ${chartType === 'cumulative' ? styles.pillActive : ''}`}
                  onClick={() => setChartType('cumulative')}
                >
                  <TrendingUp size={13} /> Cumulat lună
                </button>
              </div>
            </div>

            {/* Live Inspector Strip */}
            <div className={styles.inspectorBar}>
              {activeItem ? (
                <div className={styles.inspectorActive}>
                  <span className={styles.inspectorChip}>NIR {activeItem.nirNumber}</span>
                  <strong className={styles.inspectorSupplier}>
                    {activeItem.supplierName || 'Nespecificat'}
                  </strong>
                  <span className={styles.inspectorDot}>•</span>
                  <span className="tabularNums">{activeItem.invoiceDate || '—'}</span>
                  <span className={styles.inspectorDot}>•</span>
                  <span className="tabularNums">{activeItem.itemsCount} poz.</span>
                  <span className={styles.inspectorDot}>•</span>
                  <strong className={`${styles.inspectorAmount} tabularNums`}>
                    {formatRon(activeItem.nirTotal)} lei
                  </strong>
                  <span className={styles.inspectorShare}>
                    ({activeItem.sharePct.toFixed(1)}% din lună)
                  </span>
                </div>
              ) : (
                <span className={styles.inspectorHint}>
                  Treci cu mouse-ul peste o bară, un punct sau un rând din tabel pentru detalii sincronizate • Click pentru a deschide NIR-ul.
                </span>
              )}
            </div>

            {chartItems.length === 0 ? (
              <div className={styles.emptyState}>Nu există NIR-uri pentru afișare.</div>
            ) : (
              <div className={styles.svgWrap}>
                <svg
                  viewBox={`0 0 ${svgW} ${svgH}`}
                  className={styles.chartSvg}
                  role="img"
                  aria-label="Grafic interactiv evoluție intrări pe NIR"
                >
                  <defs>
                    <linearGradient id="anaBarGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#4f46e5" />
                      <stop offset="100%" stopColor="#818cf8" stopOpacity="0.65" />
                    </linearGradient>
                    <linearGradient id="anaBarGradActive" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#2563eb" />
                      <stop offset="100%" stopColor="#06b6d4" stopOpacity="0.9" />
                    </linearGradient>
                    <pattern id="anaStripes" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                      <line x1="0" y1="0" x2="0" y2="8" stroke="rgba(255,255,255,0.26)" strokeWidth="2.5" />
                    </pattern>
                    <linearGradient id="anaAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#2563eb" stopOpacity="0.32" />
                      <stop offset="100%" stopColor="#06b6d4" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>

                  {/* Horizontal gridlines */}
                  {[0, 0.25, 0.5, 0.75, 1].map((t, i) => {
                    const y = padTop + (1 - t) * plotH;
                    const gridVal = chartType === 'bars' ? maxBarVal * t : effectiveMaxCum * t;
                    return (
                      <g key={i}>
                        <line
                          x1={padLeft}
                          y1={y}
                          x2={svgW - padRight}
                          y2={y}
                          stroke="var(--border)"
                          strokeDasharray={t === 0 ? undefined : '4 4'}
                        />
                        <text x={padLeft - 8} y={y + 4} textAnchor="end" className={styles.axisLabel}>
                          {formatCompact(gridVal)}
                        </text>
                      </g>
                    );
                  })}

                  {chartType === 'bars' ? (
                    <>
                      {/* Average reference line */}
                      {avgValue > 0 && (
                        <g>
                          <line
                            x1={padLeft}
                            y1={avgY}
                            x2={svgW - padRight}
                            y2={avgY}
                            stroke="#f97316"
                            strokeWidth="1.5"
                            strokeDasharray="6 4"
                          />
                          <rect
                            x={svgW - padRight - 108}
                            y={Math.max(4, avgY - 19)}
                            width="108"
                            height="16"
                            rx="8"
                            fill="#f97316"
                          />
                          <text
                            x={svgW - padRight - 54}
                            y={Math.max(15, avgY - 8)}
                            textAnchor="middle"
                            className={styles.avgTagText}
                          >
                            Medie: {formatCompact(avgValue)} lei
                          </text>
                        </g>
                      )}

                      {/* Bars */}
                      {chartItems.map((d, idx) => {
                        const slotW = plotW / chartItems.length;
                        const barW = Math.min(48, Math.max(10, slotW * 0.64));
                        const x = padLeft + idx * slotW + (slotW - barW) / 2;
                        const ratio = Math.max(0.025, d.nirTotal / maxBarVal);
                        const h = ratio * plotH;
                        const y = baseY - h;
                        const isActive = activeSheet === d.sheetName;

                        return (
                          <g
                            key={d.sheetName}
                            className={styles.barGroup}
                            onMouseEnter={() => setActiveSheet(d.sheetName)}
                            onMouseLeave={() => setActiveSheet(null)}
                            onClick={() => onViewSheet?.(d.sheetName)}
                          >
                            {/* Hover column background */}
                            <rect
                              x={padLeft + idx * slotW}
                              y={padTop}
                              width={slotW}
                              height={plotH}
                              fill={isActive ? 'rgba(37, 99, 235, 0.06)' : 'transparent'}
                            />
                            <rect
                              x={x}
                              y={y}
                              width={barW}
                              height={h}
                              rx="6"
                              fill={isActive ? 'url(#anaBarGradActive)' : 'url(#anaBarGrad)'}
                            />
                            <rect
                              x={x}
                              y={y}
                              width={barW}
                              height={h}
                              rx="6"
                              fill="url(#anaStripes)"
                            />
                            {(idx % labelStep === 0 || isActive) && (
                              <text
                                x={x + barW / 2}
                                y={baseY + 18}
                                textAnchor="middle"
                                className={isActive ? styles.axisLabelActive : styles.axisLabel}
                              >
                                #{d.nirNumber}
                              </text>
                            )}
                          </g>
                        );
                      })}
                    </>
                  ) : (
                    <>
                      {/* Area & cumulative line */}
                      {areaPathStr && <path d={areaPathStr} fill="url(#anaAreaGrad)" />}
                      {scaledCumPoints.length > 1 && (
                        <polyline
                          points={polylineStr}
                          fill="none"
                          stroke="#2563eb"
                          strokeWidth="2.8"
                          strokeLinejoin="round"
                          strokeLinecap="round"
                        />
                      )}

                      {scaledCumPoints.map((p) => {
                        const isActive = activeSheet === p.d.sheetName;
                        return (
                          <g
                            key={p.d.sheetName}
                            className={styles.barGroup}
                            onMouseEnter={() => setActiveSheet(p.d.sheetName)}
                            onMouseLeave={() => setActiveSheet(null)}
                            onClick={() => onViewSheet?.(p.d.sheetName)}
                          >
                            {isActive && (
                              <line
                                x1={p.x}
                                y1={padTop}
                                x2={p.x}
                                y2={baseY}
                                stroke="rgba(37, 99, 235, 0.35)"
                                strokeDasharray="4 4"
                              />
                            )}
                            {/* Larger invisible hit area */}
                            <circle cx={p.x} cy={p.y} r="14" fill="transparent" />
                            <circle
                              cx={p.x}
                              cy={p.y}
                              r={isActive ? 6.5 : 4}
                              fill={isActive ? '#06b6d4' : '#2563eb'}
                              stroke="#ffffff"
                              strokeWidth="2"
                            />
                            {(p.idx % labelStep === 0 || isActive) && (
                              <text
                                x={p.x}
                                y={baseY + 18}
                                textAnchor="middle"
                                className={isActive ? styles.axisLabelActive : styles.axisLabel}
                              >
                                #{p.d.nirNumber}
                              </text>
                            )}
                          </g>
                        );
                      })}
                    </>
                  )}
                </svg>
              </div>
            )}
          </section>

          {/* Synced Data Table */}
          <div className={styles.tableHeaderRow}>
            <h3>Detalii recepții ({tableItems.length})</h3>
            <div className={styles.sortGroup}>
              <button
                type="button"
                className={`${styles.sortPill} ${sortBy === 'chronological' ? styles.sortPillActive : ''}`}
                onClick={() => setSortBy('chronological')}
              >
                Cronologic
              </button>
              <button
                type="button"
                className={`${styles.sortPill} ${sortBy === 'value' ? styles.sortPillActive : ''}`}
                onClick={() => setSortBy('value')}
              >
                După valoare
              </button>
              <button
                type="button"
                className={`${styles.sortPill} ${sortBy === 'items' ? styles.sortPillActive : ''}`}
                onClick={() => setSortBy('items')}
              >
                După poziții
              </button>
            </div>
          </div>

          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>NIR</th>
                  <th>Furnizor</th>
                  <th>Data</th>
                  <th className={styles.alignRight}>Poziții</th>
                  <th className={styles.alignRight}>Valoare (lei)</th>
                  <th className={styles.alignRight}>Cumulat (lei)</th>
                  <th className={styles.alignRight}>% lună</th>
                  <th className={styles.alignRight}>Acțiune</th>
                </tr>
              </thead>
              <tbody>
                {tableItems.map((row) => {
                  const isActive = activeSheet === row.sheetName;
                  return (
                    <tr
                      key={row.sheetName}
                      className={isActive ? styles.rowActive : ''}
                      onMouseEnter={() => setActiveSheet(row.sheetName)}
                      onMouseLeave={() => setActiveSheet(null)}
                    >
                      <td className="tabularNums">
                        <strong>NIR {row.nirNumber}</strong>
                      </td>
                      <td className={styles.supCell}>{row.supplierName || '—'}</td>
                      <td>{row.invoiceDate || '—'}</td>
                      <td className={`${styles.alignRight} tabularNums`}>{row.itemsCount}</td>
                      <td className={`${styles.alignRight} tabularNums`}>
                        <strong>{formatRon(row.nirTotal)}</strong>
                      </td>
                      <td className={`${styles.alignRight} tabularNums ${styles.mutedCell}`}>
                        {formatRon(row.cumulativeTotal)}
                      </td>
                      <td className={`${styles.alignRight} tabularNums`}>
                        <span className={styles.sharePill}>{row.sharePct.toFixed(1)}%</span>
                      </td>
                      <td className={styles.alignRight}>
                        <button
                          type="button"
                          className={styles.viewBtn}
                          onClick={() => onViewSheet?.(row.sheetName)}
                        >
                          <Eye size={13} /> Vezi / Print
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
