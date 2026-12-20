import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck, AlertTriangle, Eye, HelpCircle, ArrowRight
} from 'lucide-react';
import { TopNav } from './components/TopNav';
import { DashboardView } from './components/DashboardView';
import { DropZone } from './components/DropZone';
import { NirReviewModal } from './components/NirReviewModal';
import { NirViewModal } from './components/NirViewModal';
import { SuppliersModal } from './components/SuppliersModal';
import { NirAnalyticsModal } from './components/NirAnalyticsModal';
import { QuickSearchModal } from './components/QuickSearchModal';
import { GestiuneView } from './components/GestiuneView';
import { NirArchiveView } from './components/NirArchiveView';
import { MaintenanceView } from './components/MaintenanceView';
import { SuccessBanner } from './components/SuccessBanner';
import { UpdateModal } from './components/UpdateModal';
import { ConfirmModal } from './components/ConfirmModal';
import {
  openLocalExcelFile,
  saveExcelFile,
  saveRawExcelBuffer,
  saveExcelFileAs,
  saveRawExcelBufferAs,
  supportsSaveFilePicker
} from './services/fileSystem';
import {
  analyzeExcelWorkbook,
  analyzeWorkbookInstance,
  processInvoiceIntoExcel,
  getNirSheetContent,
  checkInvoiceDuplicate,
  repairAllWorkbookFormatting,
  auditWorkbookIntegrity,
  undoLastNir,
  rebuildNirSheetFromGestiune
} from './services/excelEngine';
import { parseInvoicePdf } from './services/pdfParser';
import { parseInvoiceXml } from './services/xmlParser';
import { parseInvoiceZip } from './services/zipParser';
import {
  saveWorkbookBackup,
  listBackups,
  getBackupById
} from './services/backupStore';
import {
  getConsumableRules,
  addConsumableRule,
  removeConsumableRule,
  resetConsumableRules,
  applyConsumableRules
} from './services/consumablesStore';
import { initUpdateManager, applyAppUpdate, checkForAppUpdate } from './services/updateManager';
import styles from './App.module.css';

export function App() {
  const [activeTab, setActiveTab] = useState('dashboard');

  const [excelState, setExcelState] = useState({
    connected: false,
    fileName: '',
    workbook: null,
    fileHandle: null,
    isLocalApi: false,
    isNativeHandle: false,
    gestiuneSheetName: 'Gestiune',
    lastNirSheetName: null,
    nirSheetsCount: 0,
    sheetsList: [],
    existingInvoices: [],
    maxNirNum: 0,
    nextNirNum: 1,
    maxCod: 0,
    nextCod: 1,
    lastGestiuneRow: 4,
    monthStr: 'AUGUST',
    yearStr: '2026'
  });

  const [auditResult, setAuditResult] = useState(null);
  const [backups, setBackups] = useState([]);
  const [consumableRules, setConsumableRules] = useState(() => getConsumableRules());
  const [restoringId, setRestoringId] = useState(null);
  const [undoing, setUndoing] = useState(false);
  const [repairingFormatting, setRepairingFormatting] = useState(false);
  const [repairFeedback, setRepairFeedback] = useState(null);
  const [rebuildingSheet, setRebuildingSheet] = useState(null);

  const [loadingExcel, setLoadingExcel] = useState(false);
  const [excelError, setExcelError] = useState('');

  const [processingInvoice, setProcessingInvoice] = useState(false);
  const [currentReviewInvoice, setCurrentReviewInvoice] = useState(null);
  const [invoiceQueue, setInvoiceQueue] = useState([]);
  const [savingNir, setSavingNir] = useState(false);
  const [successResult, setSuccessResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [inspectedNir, setInspectedNir] = useState(null);
  const [suppliersModalState, setSuppliersModalState] = useState({ open: false, supplierKey: null });
  const [showAnalyticsModal, setShowAnalyticsModal] = useState(false);
  const [showQuickSearch, setShowQuickSearch] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [gestiuneSearchSeed, setGestiuneSearchSeed] = useState({ query: '', seq: 0 });
  const isMacPlatform = typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || '');
  const quickSearchShortcut = isMacPlatform ? '⌘K' : 'Ctrl K';
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [hasUpdate, setHasUpdate] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState(null);

  const [theme, setTheme] = useState(() => localStorage.getItem('bocas_theme') || 'light');
  const [saveMode, setSaveMode] = useState(() => {
    const stored = localStorage.getItem('bocas_save_mode');
    return stored === 'save_as' ? 'save_as' : 'direct';
  });

  const handleChangeSaveMode = (nextMode) => {
    const normalized = nextMode === 'save_as' ? 'save_as' : 'direct';
    setSaveMode(normalized);
    localStorage.setItem('bocas_save_mode', normalized);
  };

  const refreshBackups = useCallback(async () => {
    try {
      const list = await listBackups();
      setBackups(list);
    } catch (err) {
      console.warn('Nu s-au putut încărca backup-urile locale:', err);
    }
  }, []);

  useEffect(() => {
    refreshBackups();
  }, [refreshBackups]);

  useEffect(() => {
    const cleanup = initUpdateManager(() => {
      // Nu forțăm deschiderea modalului — doar aprindem indicatorul butonului de actualizare din TopNav
      setHasUpdate(true);
    });
    return cleanup;
  }, []);

  const handleUpdateButtonClick = async () => {
    if (hasUpdate) {
      setShowUpdateModal(true);
      return 'opened';
    }
    const found = await checkForAppUpdate();
    if (found) {
      setHasUpdate(true);
      setShowUpdateModal(true);
      return 'found';
    }
    return 'up_to_date';
  };

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('bocas_theme', theme);
  }, [theme]);

  // Avertisment la închiderea ferestrei dacă o salvare pe disc a fost anulată (modificări doar în memorie)
  useEffect(() => {
    if (!hasUnsavedChanges) return undefined;
    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges]);

  // Căutare rapidă universală: Ctrl + K (Windows/Linux) sau Cmd + K (macOS)
  useEffect(() => {
    const handleGlobalKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowQuickSearch((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleGlobalKey);
    return () => window.removeEventListener('keydown', handleGlobalKey);
  }, []);

  const syncWorkbookState = useCallback((workbook, analysis, extras = {}) => {
    const audit = auditWorkbookIntegrity(workbook);
    setAuditResult(audit);
    setExcelState((prev) => ({
      ...prev,
      ...extras,
      connected: true,
      workbook,
      gestiuneSheetName: analysis.gestiuneSheetName,
      lastNirSheetName: analysis.lastNirSheetName,
      nirSheetsCount: analysis.nirSheetsCount,
      sheetsList: analysis.sheetsList,
      existingInvoices: analysis.existingInvoices,
      maxNirNum: analysis.maxNirNum,
      nextNirNum: analysis.nextNirNum,
      maxCod: analysis.maxCod,
      nextCod: analysis.nextCod,
      lastGestiuneRow: analysis.lastGestiuneRow,
      monthStr: analysis.monthStr,
      yearStr: analysis.yearStr
    }));
    return audit;
  }, []);

  const createSafetyBackup = async (reason, nirLabel = '') => {
    if (!excelState.workbook) return;
    try {
      const preBuffer = await excelState.workbook.xlsx.writeBuffer();
      await saveWorkbookBackup(preBuffer, {
        fileName: excelState.fileName || 'Registru_Gestiune.xlsx',
        reason,
        nirLabel
      });
      await refreshBackups();
    } catch (err) {
      console.warn('Backup automat nereușit:', err);
    }
  };

  const handleConnectExcel = async () => {
    setLoadingExcel(true);
    setExcelError('');
    setErrorMsg('');
    let fileData = null;
    try {
      fileData = await openLocalExcelFile();
      if (!fileData) {
        setLoadingExcel(false);
        return;
      }

      const analysis = await analyzeExcelWorkbook(fileData.buffer);
      syncWorkbookState(analysis.workbook, analysis, {
        fileName: fileData.fileName,
        fileHandle: fileData.handle,
        isLocalApi: Boolean(fileData.isLocalApi),
        isNativeHandle: Boolean(fileData.isNativeHandle)
      });
      setSuppliersModalState({ open: false, supplierKey: null });
      setShowAnalyticsModal(false);
      setRepairFeedback(null);
      setHasUnsavedChanges(false);
      setSuccessResult(null);
    } catch (err) {
      console.error(err);
      setExcelError(`Eroare la deschiderea fișierului Excel: ${err.message}`);
      setErrorMsg(`Eroare la deschiderea fișierului Excel: ${err.message}`);
    } finally {
      setLoadingExcel(false);
    }
  };

  const handleFilesSelected = async (files) => {
    if (!excelState.connected) {
      setErrorMsg('Conectează mai întâi registrul Excel de gestiune folosind butonul „Conectează Excel”.');
      return;
    }

    setProcessingInvoice(true);
    setErrorMsg('');
    const parsedList = [];
    const allInvoicesToCheck = [...(excelState.existingInvoices || [])];
    const currentRules = getConsumableRules();

    const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
    try {
      for (const file of files) {
        if (file.size > MAX_UPLOAD_BYTES) {
          throw new Error(`Fișierul „${file.name}” depășește limita de siguranță de 25 MB.`);
        }
        const buffer = await file.arrayBuffer();
        const lower = file.name.toLowerCase();
        let extracted = [];

        if (lower.endsWith('.zip')) {
          extracted = await parseInvoiceZip(buffer, file.name);
        } else if (lower.endsWith('.xml')) {
          const text = new TextDecoder('utf-8').decode(buffer);
          const parsed = parseInvoiceXml(text);
          if (parsed) {
            parsed.originalFileName = file.name;
            extracted = [parsed];
          }
        } else if (lower.endsWith('.pdf')) {
          const parsed = await parseInvoicePdf(buffer);
          if (parsed) {
            parsed.originalFileName = file.name;
            extracted = [parsed];
          }
        }

        for (const parsedData of extracted) {
          const itemsWithRules = applyConsumableRules(parsedData.items || [], currentRules);
          const totalVal = itemsWithRules.reduce((acc, curr) => acc + (curr.totalWithoutVat || 0), 0) || parsedData.totalInvoice || 0;
          const dupCheck = checkInvoiceDuplicate(
            allInvoicesToCheck,
            parsedData.invoiceNumber,
            parsedData.supplierName,
            itemsWithRules,
            totalVal,
            parsedData.invoiceDate
          );

          parsedList.push({
            ...parsedData,
            items: itemsWithRules,
            duplicateWarning: dupCheck
          });

          allInvoicesToCheck.push({
            sheetName: `Lotul curent (${parsedData.originalFileName || file.name})`,
            invoiceNumber: parsedData.invoiceNumber,
            supplierName: parsedData.supplierName,
            invoiceDate: parsedData.invoiceDate,
            items: itemsWithRules,
            totalNir: totalVal
          });
        }
      }

      if (parsedList.length > 0) {
        setCurrentReviewInvoice(parsedList[0]);
        setInvoiceQueue(parsedList.slice(1));
      } else {
        setErrorMsg('Nu s-au putut extrage date din fișierele încărcate.');
      }
    } catch (err) {
      console.error(err);
      setErrorMsg(`Eroare la citirea facturii: ${err.message}`);
    } finally {
      setProcessingInvoice(false);
    }
  };

  const handleHeaderChange = (field, value) => {
    setCurrentReviewInvoice((prev) => {
      if (!prev) return prev;
      const updated = { ...prev, [field]: value };
      const totalVal = (updated.items || []).reduce((acc, curr) => acc + (curr.totalWithoutVat || 0), 0) || updated.totalInvoice || 0;
      updated.duplicateWarning = checkInvoiceDuplicate(
        excelState.existingInvoices || [],
        updated.invoiceNumber,
        updated.supplierName,
        updated.items,
        totalVal,
        updated.invoiceDate
      );
      return updated;
    });
  };

  const handleItemToggle = (itemId) => {
    setCurrentReviewInvoice((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        items: prev.items.map((item) =>
          item.id === itemId ? { ...item, selected: !item.selected, autoExcluded: false } : item
        )
      };
    });
  };

  const handleItemDelete = (itemId) => {
    setCurrentReviewInvoice((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        items: prev.items.filter((item) => item.id !== itemId)
      };
    });
  };

  const handleItemChange = (itemId, field, value) => {
    setCurrentReviewInvoice((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        items: prev.items.map((item) => {
          if (item.id === itemId) {
            const updated = { ...item, [field]: value };
            if (field === 'quantity' || field === 'unitPrice') {
              updated.totalWithoutVat = Number((Number(updated.quantity || 0) * Number(updated.unitPrice || 0)).toFixed(4));
            }
            return updated;
          }
          return item;
        })
      };
    });
  };

  const handleItemAdd = () => {
    setCurrentReviewInvoice((prev) => {
      if (!prev) return prev;
      const nextId = prev.items.reduce((max, it) => Math.max(max, Number(it.id) || 0), 0) + 1;
      return {
        ...prev,
        items: [
          ...prev.items,
          {
            id: nextId,
            name: 'Articol nou',
            um: 'BUC.',
            quantity: 1,
            unitPrice: 0,
            totalWithoutVat: 0,
            selected: true,
            autoExcluded: false
          }
        ]
      };
    });
  };

  const handleRememberConsumable = (itemName) => {
    if (!itemName || !itemName.trim()) return;
    const updatedRules = addConsumableRule(itemName.trim());
    setConsumableRules(updatedRules);
    setCurrentReviewInvoice((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        items: applyConsumableRules(prev.items, updatedRules)
      };
    });
  };

  const handleConfirmNir = async (forceDuplicate = false) => {
    if (!currentReviewInvoice || !excelState.workbook) return;

    setSavingNir(true);
    setErrorMsg('');

    try {
      await createSafetyBackup(
        `Înainte de adăugare NIR ${excelState.nextNirNum}`,
        `NIR ${excelState.nextNirNum}`
      );

      const invoicePayload = {
        ...currentReviewInvoice,
        forceDuplicate: Boolean(forceDuplicate)
      };

      const result = await processInvoiceIntoExcel(excelState.workbook, invoicePayload);

      let saveResult = { savedInPlace: false, savedAs: false, cancelled: true, fileName: excelState.fileName };
      try {
        saveResult = await saveExcelFile(excelState.workbook, {
          handle: excelState.fileHandle,
          fileName: excelState.fileName,
          isLocalApi: excelState.isLocalApi,
          saveMode
        });
      } finally {
        const reAnalysis = analyzeWorkbookInstance(excelState.workbook);
        syncWorkbookState(excelState.workbook, reAnalysis);
      }

      const reAnalysis = analyzeWorkbookInstance(excelState.workbook);
      setHasUnsavedChanges(Boolean(saveResult?.cancelled));

      setSuccessResult({
        ...result,
        ...saveResult
      });

      if (invoiceQueue.length > 0) {
        const nextInv = invoiceQueue[0];
        const nextTotal = (nextInv.items || []).reduce((acc, curr) => acc + (curr.totalWithoutVat || 0), 0) || nextInv.totalInvoice || 0;
        const nextDupCheck = checkInvoiceDuplicate(
          reAnalysis.existingInvoices,
          nextInv.invoiceNumber,
          nextInv.supplierName,
          nextInv.items,
          nextTotal,
          nextInv.invoiceDate
        );
        setCurrentReviewInvoice({ ...nextInv, duplicateWarning: nextDupCheck });
        setInvoiceQueue(prev => prev.slice(1));
      } else {
        setCurrentReviewInvoice(null);
      }
    } catch (err) {
      console.error(err);
      setErrorMsg(`Eroare la scrierea în Excel: ${err.message}`);
    } finally {
      setSavingNir(false);
    }
  };

  const handleCancelReview = () => {
    setCurrentReviewInvoice(null);
    setInvoiceQueue([]);
  };

  const handleDownloadExcel = async () => {
    if (!excelState.workbook) return;
    const buffer = await excelState.workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = excelState.fileName || 'Registru_Gestiune.xlsx';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleSaveExcelAs = async () => {
    if (!excelState.workbook) return;
    setErrorMsg('');
    try {
      const res = await saveExcelFileAs(
        excelState.workbook,
        excelState.fileName || 'Registru_Gestiune.xlsx'
      );
      if (!res.cancelled) {
        setHasUnsavedChanges(false);
        setSuccessResult({
          title: 'Registru Excel salvat cu succes!',
          customMessage: res.savedAs
            ? `Copia actualizată a fost salvată în folderul ales ca „${res.fileName}”.`
            : `Copia actualizată „${res.fileName}” a fost descărcată.`,
          ...res
        });
      }
    } catch (err) {
      console.error(err);
      setErrorMsg(`Eroare la salvarea copiei Excel: ${err.message}`);
    }
  };

  const handleRepairFormatting = async () => {
    if (!excelState.workbook) return;
    setRepairingFormatting(true);
    setRepairFeedback(null);
    setErrorMsg('');
    try {
      await createSafetyBackup('Înainte de reparare & aliniere format', 'Formatare');

      const fixedCount = repairAllWorkbookFormatting(excelState.workbook);
      const saveResult = await saveExcelFile(excelState.workbook, {
        handle: excelState.fileHandle,
        fileName: excelState.fileName,
        isLocalApi: excelState.isLocalApi,
        saveMode
      });

      const reAnalysis = analyzeWorkbookInstance(excelState.workbook);
      const afterAudit = syncWorkbookState(excelState.workbook, reAnalysis);
      const afterCount = afterAudit?.issues?.length || 0;
      setHasUnsavedChanges(Boolean(saveResult?.cancelled));

      let customMessage = '';
      if (saveResult?.cancelled) {
        customMessage = `Formatarea a fost aliniată în memorie pe ${fixedCount} foi NIR, dar salvarea pe disc a fost anulată.`;
      } else if (afterCount === 0) {
        customMessage = `Au fost standardizate toate cele ${fixedCount} foi NIR și foaia Gestiune. Auditul este acum 100% curat (0 atenționări).`;
      } else {
        customMessage = `Formatarea a fost aliniată pe toate cele ${fixedCount} foi NIR. Au rămas ${afterCount} ${afterCount === 1 ? 'atenționare care necesită' : 'atenționări care necesită'} acțiune dedicată (ex. „Reconstruiește din Gestiune” pentru NIR-urile vechi cu depășire).`;
      }

      setRepairFeedback({
        type: afterCount === 0 && !saveResult?.cancelled ? 'ok' : 'info',
        text: customMessage
      });

      setSuccessResult({
        nirSheetName: 'Toate Foile',
        nextNirNum: reAnalysis.nextNirNum,
        nirGestiuneCode: '',
        itemsAdded: 0,
        fileName: saveResult?.fileName || excelState.fileName,
        savedInPlace: saveResult?.savedInPlace,
        savedAs: saveResult?.savedAs,
        cancelled: saveResult?.cancelled,
        methodText: saveResult?.methodText,
        title: saveResult?.cancelled
          ? 'Formatare pregătită — salvare anulată'
          : afterCount === 0
            ? 'Formatare reparată și audit 100% curat!'
            : `Formatare aliniată (${afterCount} atenționări rămase)`,
        customMessage
      });
    } catch (err) {
      console.error(err);
      setErrorMsg(`Eroare la repararea formatării: ${err.message}`);
    } finally {
      setRepairingFormatting(false);
    }
  };

  const executeRebuildNirFromGestiune = async (issue) => {
    setConfirmDialog(null);
    if (!excelState.workbook || !issue?.sheetName) return;

    setRebuildingSheet(issue.sheetName);
    setRepairFeedback(null);
    setErrorMsg('');
    try {
      await createSafetyBackup(`Înainte de reconstruire NIR ${issue.sheetName}`, `Rebuild ${issue.sheetName}`);

      const res = rebuildNirSheetFromGestiune(excelState.workbook, issue.sheetName);
      const saveResult = await saveExcelFile(excelState.workbook, {
        handle: excelState.fileHandle,
        fileName: excelState.fileName,
        isLocalApi: excelState.isLocalApi,
        saveMode
      });

      const reAnalysis = analyzeWorkbookInstance(excelState.workbook);
      const afterAudit = syncWorkbookState(excelState.workbook, reAnalysis);
      const afterCount = afterAudit?.issues?.length || 0;
      setHasUnsavedChanges(Boolean(saveResult?.cancelled));

      const customMessage = saveResult?.cancelled
        ? `Foaia NIR ${res.sheetName} a fost reconstruită în memorie (${res.itemsCount} poziții, ${res.total.toFixed(2)} lei), dar salvarea pe disc a fost anulată.`
        : `Foaia NIR ${res.sheetName} a fost reconstruită cu ${res.itemsCount} poziții (${res.total.toFixed(2)} lei), TOTAL mutat pe rândul ${res.totalRow} și lanțul Cumulat actualizat.${afterCount === 0 ? ' Auditul este acum 100% curat!' : ''}`;

      setRepairFeedback({
        type: afterCount === 0 && !saveResult?.cancelled ? 'ok' : 'info',
        text: customMessage
      });

      setSuccessResult({
        nirSheetName: res.sheetName,
        fileName: saveResult?.fileName || excelState.fileName,
        savedInPlace: saveResult?.savedInPlace,
        savedAs: saveResult?.savedAs,
        cancelled: saveResult?.cancelled,
        methodText: saveResult?.methodText,
        title: saveResult?.cancelled
          ? `NIR ${res.sheetName} reconstruit — salvare anulată`
          : `NIR ${res.sheetName} reconstruit cu succes din Gestiune!`,
        customMessage
      });
    } catch (err) {
      console.error(err);
      setErrorMsg(`Eroare la reconstruirea foii ${issue.sheetName}: ${err.message}`);
    } finally {
      setRebuildingSheet(null);
    }
  };

  const handleRebuildNirFromGestiune = (issue) => {
    if (!excelState.workbook || !issue?.sheetName) return;
    setConfirmDialog({
      variant: 'warning',
      title: `Reconstruiești foaia NIR ${issue.sheetName} din Gestiune?`,
      message: `Foaia va fi refăcută complet folosind cele ${issue.gestCount} articole din Gestiune (cod ${issue.nirCode}, total ${Number(issue.gestSum || 0).toFixed(2)} lei). Rândurile TOTAL/Cumulat și legătura către foaia următoare vor fi mutate dinamic.`,
      detail: 'Înainte de modificare se salvează automat un backup local în IndexedDB.',
      confirmText: 'Reconstruiește acum',
      cancelText: 'Renunță',
      onConfirm: () => executeRebuildNirFromGestiune(issue)
    });
  };

  const executeUndoLastNir = async () => {
    setConfirmDialog(null);
    if (!excelState.workbook || !excelState.maxNirNum) return;

    setUndoing(true);
    setErrorMsg('');
    try {
      await createSafetyBackup(`Înainte de anulare NIR ${excelState.maxNirNum}`, `Undo NIR ${excelState.maxNirNum}`);

      const undoRes = undoLastNir(excelState.workbook);
      const saveResult = await saveExcelFile(excelState.workbook, {
        handle: excelState.fileHandle,
        fileName: excelState.fileName,
        isLocalApi: excelState.isLocalApi,
        saveMode
      });

      const reAnalysis = analyzeWorkbookInstance(excelState.workbook);
      syncWorkbookState(excelState.workbook, reAnalysis);
      setHasUnsavedChanges(Boolean(saveResult?.cancelled));

      setSuccessResult({
        nirSheetName: undoRes.removedNirSheet,
        fileName: saveResult?.fileName || excelState.fileName,
        savedInPlace: saveResult?.savedInPlace,
        savedAs: saveResult?.savedAs,
        cancelled: saveResult?.cancelled,
        methodText: saveResult?.methodText,
        title: `${undoRes.removedNirSheet} a fost anulat cu succes!`,
        customMessage: `Au fost eliminate ${undoRes.removedGestiuneRows} poziții din Gestiune (cod ${undoRes.removedGestiuneCode}) și actualizate formulele TOTAL.`
      });
    } catch (err) {
      console.error(err);
      setErrorMsg(`Eroare la anularea ultimului NIR: ${err.message}`);
    } finally {
      setUndoing(false);
    }
  };

  const handleUndoLastNir = () => {
    if (!excelState.workbook || !excelState.maxNirNum) return;
    setConfirmDialog({
      variant: 'danger',
      title: `Anulezi NIR ${excelState.maxNirNum}?`,
      message: `Se va șterge foaia „${excelState.lastNirSheetName}” și toate rândurile aferente din Gestiune.`,
      detail: 'Înainte de ștergere se salvează automat o copie de backup locală în IndexedDB, pe care o poți restaura oricând.',
      confirmText: `Anulează NIR ${excelState.maxNirNum}`,
      cancelText: 'Păstrează NIR',
      onConfirm: executeUndoLastNir
    });
  };

  const executeRestoreBackup = async (snap) => {
    setConfirmDialog(null);
    setRestoringId(snap.id);
    setErrorMsg('');
    try {
      const analysis = await analyzeExcelWorkbook(snap.buffer);
      let saveResult = { savedInPlace: false, savedAs: false, cancelled: false, fileName: snap.fileName };
      if (excelState.connected && (saveMode === 'save_as' || excelState.isLocalApi || excelState.isNativeHandle)) {
        saveResult = await saveRawExcelBuffer(snap.buffer, {
          handle: excelState.fileHandle,
          fileName: excelState.fileName || snap.fileName,
          isLocalApi: excelState.isLocalApi,
          saveMode
        });
      }

      syncWorkbookState(analysis.workbook, analysis, {
        fileName: excelState.fileName || snap.fileName
      });

      setSuccessResult({
        fileName: saveResult?.fileName || excelState.fileName || snap.fileName,
        savedInPlace: saveResult?.savedInPlace,
        savedAs: saveResult?.savedAs,
        cancelled: saveResult?.cancelled,
        methodText: saveResult?.methodText,
        title: 'Backup restaurat cu succes!',
        customMessage: `A fost încărcată versiunea „${snap.reason}” (${analysis.nirSheetsCount} NIR-uri).`
      });
    } catch (err) {
      console.error(err);
      setErrorMsg(`Eroare la restaurarea backup-ului: ${err.message}`);
    } finally {
      setRestoringId(null);
    }
  };

  const handleRestoreBackup = async (backupId) => {
    const snap = await getBackupById(backupId);
    if (!snap || !snap.buffer) return;

    setConfirmDialog({
      variant: 'warning',
      title: 'Restaurezi acest backup?',
      message: `Registrul curent va fi înlocuit cu copia „${snap.reason}” din ${snap.fileName}.`,
      detail: 'Modificările nesalvate din sesiunea curentă vor fi înlocuite de versiunea restaurată.',
      confirmText: 'Restaurează acum',
      cancelText: 'Renunță',
      onConfirm: () => executeRestoreBackup(snap)
    });
  };

  const handleDownloadBackup = async (backupId) => {
    const snap = await getBackupById(backupId);
    if (!snap || !snap.buffer) return;
    const suggestedName = `BACKUP_${snap.createdAt.slice(0, 16).replace(/[:T]/g, '-')}_${snap.fileName}`;
    await saveRawExcelBufferAs(snap.buffer, suggestedName);
  };

  const handleViewSheet = (sheetName) => {
    if (!excelState.workbook) return;
    const nirData = getNirSheetContent(excelState.workbook, sheetName);
    setInspectedNir(nirData);
  };

  const recentNirs = (auditResult?.nirSummaries || []).slice(0, 5);

  return (
    <div className={styles.appShell}>
      <TopNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        excelState={excelState}
        loadingExcel={loadingExcel}
        auditResult={auditResult}
        backupsCount={backups.length}
        onConnectExcel={handleConnectExcel}
        onSaveExcelAs={handleSaveExcelAs}
        saveMode={saveMode}
        onChangeSaveMode={handleChangeSaveMode}
        onOpenQuickSearch={() => setShowQuickSearch(true)}
        shortcutLabel={quickSearchShortcut}
        theme={theme}
        onToggleTheme={() => setTheme(prev => (prev === 'dark' ? 'light' : 'dark'))}
        hasUpdate={hasUpdate}
        onUpdateAction={handleUpdateButtonClick}
      />

      <main className={`${styles.mainContent} no-print`}>
        <SuccessBanner
          result={successResult}
          onDismiss={() => setSuccessResult(null)}
          onSaveAs={excelState.connected ? handleSaveExcelAs : null}
          savePickerSupported={supportsSaveFilePicker()}
        />

        {(errorMsg || excelError) && (
          <div className={styles.errorBanner}>
            <span>{errorMsg || excelError}</span>
            <button type="button" onClick={() => { setErrorMsg(''); setExcelError(''); }}>✕</button>
          </div>
        )}

        <div key={activeTab} className={styles.tabFade}>
        {activeTab === 'dashboard' && (
          <DashboardView
            excelState={excelState}
            auditResult={auditResult}
            backupsCount={backups.length}
            loadingExcel={loadingExcel}
            processingInvoice={processingInvoice}
            onConnectExcel={handleConnectExcel}
            onDownloadExcel={handleDownloadExcel}
            onSaveExcelAs={handleSaveExcelAs}
            saveMode={saveMode}
            onChangeSaveMode={handleChangeSaveMode}
            onFilesSelected={handleFilesSelected}
            onViewSheet={handleViewSheet}
            onOpenSuppliers={(supplierKey = null) => setSuppliersModalState({ open: true, supplierKey })}
            onOpenAnalytics={() => setShowAnalyticsModal(true)}
            onNavigate={setActiveTab}
          />
        )}

        {activeTab === 'import' && (
          <div className={styles.importStack}>
            <div className={styles.sectionHeader}>
              <h1>Import Facturi</h1>
              <p>Încarcă arhive <strong>.zip</strong> din SPV ANAF, fișiere <strong>.xml</strong> e-Factura sau facturi <strong>.pdf</strong>.</p>
            </div>

            <DropZone
              onFilesSelected={handleFilesSelected}
              disabled={!excelState.connected}
              processing={processingInvoice}
            />

            {excelState.connected && auditResult && (
              <div
                className={auditResult.ok && auditResult.issues.length === 0 ? styles.healthOk : styles.healthWarn}
                onClick={() => setActiveTab('maintenance')}
                role="button"
                tabIndex={0}
              >
                <div className={styles.healthLeft}>
                  {auditResult.ok && auditResult.issues.length === 0 ? (
                    <ShieldCheck size={18} />
                  ) : (
                    <AlertTriangle size={18} />
                  )}
                  <span>
                    {auditResult.ok && auditResult.issues.length === 0
                      ? `Registru verificat: ${auditResult.totalNirs} NIR-uri • ${auditResult.totalGestiuneProducts} poziții • 0 neconcordanțe`
                      : `Audit registru: ${auditResult.issues.length} observații detectate — apasă pentru detalii și reparații`}
                  </span>
                </div>
                <span className={styles.healthLink}>
                  Backup &amp; Audit <ArrowRight size={14} />
                </span>
              </div>
            )}

            {excelState.connected && recentNirs.length > 0 && (
              <section className={styles.recentCard}>
                <div className={styles.recentHeader}>
                  <h3>Activitate recentă</h3>
                  <button
                    type="button"
                    className={styles.textLinkBtn}
                    onClick={() => setActiveTab('archive')}
                  >
                    Vezi toate ({auditResult?.totalNirs || recentNirs.length}) <ArrowRight size={13} />
                  </button>
                </div>
                <div className={styles.recentList}>
                  {recentNirs.map((s) => (
                    <div key={s.sheetName} className={styles.recentRow}>
                      <div className={styles.recentMain}>
                        <strong className="tabularNums">NIR {s.nirNumber}</strong>
                        <span className={styles.recentSep}>•</span>
                        <span className={styles.recentSupplier}>{s.supplierName || '—'}</span>
                        <span className={styles.recentMeta}>
                          {s.itemsCount} poz. • {s.invoiceDate || '—'}
                        </span>
                      </div>
                      <div className={styles.recentRight}>
                        <strong className="tabularNums">{s.nirTotal.toFixed(2)} lei</strong>
                        <button
                          type="button"
                          className={styles.miniViewBtn}
                          onClick={() => handleViewSheet(s.sheetName)}
                        >
                          <Eye size={13} /> Vezi / Print
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {!excelState.connected && (
              <section className={styles.helpCard}>
                <div className={styles.helpIcon}>
                  <HelpCircle size={20} />
                </div>
                <div>
                  <h4 className={styles.helpTitle}>Cum începi?</h4>
                  <ol className={styles.helpList}>
                    <li>Apasă <strong>Conectează Excel</strong> din bara de sus și alege registrul tău <code>.xlsx</code>.</li>
                    <li>Trage aici una sau mai multe facturi (<strong>.zip</strong> din SPV ANAF, <strong>.xml</strong> sau <strong>.pdf</strong>).</li>
                    <li>Verifică și debifează consumabilele — poți edita furnizorul, nr. facturii, data sau adăuga linii manual.</li>
                    <li>Apeși <strong>Trimite în Excel</strong> — se salvează automat un <strong>backup local</strong> înainte de fiecare modificare.</li>
                  </ol>
                </div>
              </section>
            )}
          </div>
        )}

        {activeTab === 'gestiune' && (
          <div className={styles.importStack}>
            <div className={styles.sectionHeader}>
              <h1>Registru Gestiune</h1>
              <p>Caută instant după denumire produs, cod produs sau număr de NIR.</p>
            </div>
            <GestiuneView
              excelState={excelState}
              onDownloadExcel={handleDownloadExcel}
              onSaveExcelAs={handleSaveExcelAs}
              onConnectExcel={handleConnectExcel}
              initialQuery={gestiuneSearchSeed}
            />
          </div>
        )}

        {activeTab === 'archive' && (
          <div className={styles.importStack}>
            <div className={styles.sectionHeader}>
              <h1>Arhivă NIR-uri</h1>
              <p>Toate notele de intrare recepție din registru, cu previzualizare, Print A4 și anulare sigură a ultimului NIR.</p>
            </div>
            <NirArchiveView
              excelState={excelState}
              auditResult={auditResult}
              onViewSheet={handleViewSheet}
              onUndoLastNir={handleUndoLastNir}
              undoing={undoing}
              onConnectExcel={handleConnectExcel}
            />
          </div>
        )}

        {activeTab === 'maintenance' && (
          <div className={styles.importStack}>
            <div className={styles.sectionHeader}>
              <h1>Backup &amp; Reparații</h1>
              <p>Audit automat de reconciliere, copii de siguranță locale și reguli de auto-excludere consumabile.</p>
            </div>
            <MaintenanceView
              excelState={excelState}
              auditResult={auditResult}
              backups={backups}
              consumableRules={consumableRules}
              repairing={repairingFormatting}
              restoringId={restoringId}
              onRepairFormatting={handleRepairFormatting}
              onRestoreBackup={handleRestoreBackup}
              onDownloadBackup={handleDownloadBackup}
              onAddConsumableRule={(kw) => setConsumableRules(addConsumableRule(kw))}
              onRemoveConsumableRule={(kw) => setConsumableRules(removeConsumableRule(kw))}
              onResetConsumableRules={() => setConsumableRules(resetConsumableRules())}
              saveMode={saveMode}
              onChangeSaveMode={handleChangeSaveMode}
              savePickerSupported={supportsSaveFilePicker()}
              repairFeedback={repairFeedback}
              rebuildingSheet={rebuildingSheet}
              onRebuildNirFromGestiune={handleRebuildNirFromGestiune}
            />
          </div>
        )}
        </div>
      </main>

      {currentReviewInvoice && (
        <NirReviewModal
          invoiceData={currentReviewInvoice}
          excelState={excelState}
          queueCount={invoiceQueue.length}
          onHeaderChange={handleHeaderChange}
          onItemToggle={handleItemToggle}
          onItemDelete={handleItemDelete}
          onItemChange={handleItemChange}
          onItemAdd={handleItemAdd}
          onRememberConsumable={handleRememberConsumable}
          onConfirm={handleConfirmNir}
          onCancel={handleCancelReview}
          saving={savingNir}
        />
      )}

      <SuppliersModal
        isOpen={suppliersModalState.open}
        initialSupplierKey={suppliersModalState.supplierKey}
        excelState={excelState}
        auditResult={auditResult}
        onClose={() => setSuppliersModalState({ open: false, supplierKey: null })}
        onViewSheet={handleViewSheet}
      />

      <NirAnalyticsModal
        isOpen={showAnalyticsModal}
        excelState={excelState}
        auditResult={auditResult}
        onClose={() => setShowAnalyticsModal(false)}
        onViewSheet={handleViewSheet}
      />

      <QuickSearchModal
        isOpen={showQuickSearch}
        excelState={excelState}
        auditResult={auditResult}
        shortcutLabel={quickSearchShortcut}
        onClose={() => setShowQuickSearch(false)}
        onNavigate={(tab) => setActiveTab(tab)}
        onViewSheet={handleViewSheet}
        onOpenSupplier={(supplierKey) => setSuppliersModalState({ open: true, supplierKey })}
        onSearchGestiune={(q) => {
          setGestiuneSearchSeed((prev) => ({ query: q, seq: prev.seq + 1 }));
          setActiveTab('gestiune');
        }}
      />

      {inspectedNir && (
        <NirViewModal
          nirData={inspectedNir}
          onClose={() => setInspectedNir(null)}
        />
      )}

      <UpdateModal
        isOpen={showUpdateModal}
        onClose={() => setShowUpdateModal(false)}
        onConfirmUpdate={applyAppUpdate}
      />

      <ConfirmModal
        isOpen={Boolean(confirmDialog)}
        variant={confirmDialog?.variant}
        title={confirmDialog?.title}
        message={confirmDialog?.message}
        detail={confirmDialog?.detail}
        confirmText={confirmDialog?.confirmText}
        cancelText={confirmDialog?.cancelText}
        onConfirm={confirmDialog?.onConfirm}
        onCancel={() => setConfirmDialog(null)}
        loading={undoing || Boolean(restoringId)}
      />
    </div>
  );
}
