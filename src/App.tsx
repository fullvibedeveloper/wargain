import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { LogOut, RefreshCw, Settings, X } from 'lucide-react';
import { auth, googleProvider } from './lib/firebase';
import {
  createVerifiedReceipt,
  deleteAnalysisRecord,
  deleteSparringSession,
  deleteVerifiedReceipt,
  fetchUserPreferredCity,
  listUserAnalyses,
  listUserSparringSessions,
  listVerifiedReceipts,
  recordAnalysisOutcome,
  savePriceAnalysis,
  saveSparringSession,
  syncUserProfile,
  updateAnalysisChecklist,
} from './lib/firestore';
import { AnalyzerView, type ReauditFormSeed } from './components/AnalyzerView';
import { LandingPage } from './components/LandingPage';
import { SparringView, type SparringSeedConfig } from './components/SparringView';
import { ReceiptsLedgerView, type ReceiptPrefillSeed } from './components/ReceiptsLedgerView';
import { HistoryView } from './components/HistoryView';
import { RolePickerModal } from './components/RolePickerModal';
import { SettingsModal } from './components/SettingsModal';
import { WargainWordmark } from './components/WargainWordmark';
import { evaluateScamAlert, splitEvidenceLists } from './lib/pricingEngine';
import {
  buildChecklistFallbackKey,
  buildPairedInspectionExtras,
  filterCategoryCompatibleExtras,
  isSnapshotForSameItem,
  loadChecklistSnapshot,
  saveChecklistSnapshot,
} from './lib/inspectionChecklist';
import { recordRejectedCheckHistory } from './lib/coverageGate';
import {
  loadGuestRolePreference,
  loadUserRolePreference,
  roleFullLabel,
  roleShortLabel,
  saveGuestRolePreference,
  saveUserRolePreference,
} from './lib/rolePreference';
import {
  CurrencySelector,
  detectBrowserDefaultLanguage,
  LanguageProvider,
  LanguageToggle,
  useLanguage,
} from './lib/i18n';
import type {
  AnalysisMode,
  AnalyzeResponse,
  ChannelOption,
  CounterpartyPersona,
  PriceAnalysisRecord,
  ReceiptEvidenceType,
  SalesChannel,
  SparringMessage,
  SparringSessionRecord,
  SparringStatus,
  UserRolePreference,
  VerifiedReceiptRecord,
} from './types/tawar';

type ActiveTab = 'analyze' | 'sparring' | 'receipts' | 'history';

const VALID_TABS = new Set<ActiveTab>(['analyze', 'sparring', 'receipts', 'history']);

function readTabFromHash(): ActiveTab {
  if (typeof window === 'undefined') return 'analyze';
  const raw = window.location.hash.replace(/^#/, '').trim() as ActiveTab;
  return VALID_TABS.has(raw) ? raw : 'analyze';
}

interface ToastMessage {
  id: number;
  tone: 'success' | 'error' | 'info';
  text: string;
}

function AppShell({
  user,
  authReady,
  authError,
  setAuthError,
  isSigningIn,
  onGoogleSignIn,
  onSignOut,
}: {
  user: User | null;
  authReady: boolean;
  authError: string | null;
  setAuthError: React.Dispatch<React.SetStateAction<string | null>>;
  isSigningIn: boolean;
  onGoogleSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
}) {
  const { lang, currency, exchangeRateNote, t } = useLanguage();
  const [activeTab, setActiveTabState] = useState<ActiveTab>(readTabFromHash);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  const [defaultCity, setDefaultCity] = useState('Jakarta Selatan');
  const [analyses, setAnalyses] = useState<PriceAnalysisRecord[]>([]);
  const [receipts, setReceipts] = useState<VerifiedReceiptRecord[]>([]);
  const [sparringSessions, setSparringSessions] = useState<SparringSessionRecord[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [workspaceDataError, setWorkspaceDataError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const [activeResult, setActiveResult] = useState<AnalyzeResponse | null>(null);
  const [activeRecordId, setActiveRecordId] = useState<string | null>(null);
  const [activeCheckedChecklistIds, setActiveCheckedChecklistIds] = useState<string[] | undefined>(
    undefined,
  );
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const [isRetryingArchive, setIsRetryingArchive] = useState(false);
  const [activeInputSnapshot, setActiveInputSnapshot] = useState<{
    mode: AnalysisMode;
    itemName: string;
    category: string;
    city: string;
    channel: SalesChannel;
    channelChoice?: ChannelOption;
    channelLabelText?: string;
    declaredCondition: string;
    askingPrice: number;
    sellerReason: string;
  } | null>(null);
  const [isGuestMode, setIsGuestMode] = useState(false);
  const [userRolePref, setUserRolePref] = useState<UserRolePreference>(() =>
    loadGuestRolePreference(),
  );
  const [showRolePicker, setShowRolePicker] = useState(false);
  const [isFirstLoginRolePrompt, setIsFirstLoginRolePrompt] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [reauditSeed, setReauditSeed] = useState<ReauditFormSeed | null>(null);
  const [sparringSeed, setSparringSeed] = useState<SparringSeedConfig | null>(null);
  const [receiptPrefill, setReceiptPrefill] = useState<ReceiptPrefillSeed | null>(null);
  const pendingGuestSaveRef = useRef(false);

  const navItems: Array<{ id: ActiveTab; label: string }> = [
    { id: 'analyze', label: t('Cek Harga', 'Price Check') },
    { id: 'sparring', label: t('Simulasi Tawar', 'Bargaining Practice') },
    { id: 'receipts', label: t('Bukti Bayar', 'Payment Receipts') },
    { id: 'history', label: t('Riwayat', 'History') },
  ];

  const landingNavItems: Array<{ href: string; label: string }> = [
    { href: '#fitur', label: t('Fitur Utama', 'Key Features') },
    { href: '#cara-kerja', label: t('Cara Kerja', 'How It Works') },
  ];

  const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    const id = Date.now();
    setToast({ id, tone, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      setToast((curr) => (curr?.id === toast.id ? null : curr));
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const setActiveTab = useCallback((nextTab: ActiveTab) => {
    setActiveTabState(nextTab);
    if (typeof window !== 'undefined' && window.location.hash !== `#${nextTab}`) {
      window.history.replaceState(null, '', `#${nextTab}`);
    }
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      setActiveTabState(readTabFromHash());
    };
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        if (e.key === '1') {
          e.preventDefault();
          setActiveTab('analyze');
        } else if (e.key === '2') {
          e.preventDefault();
          setActiveTab('sparring');
        } else if (e.key === '3') {
          e.preventDefault();
          setActiveTab('receipts');
        } else if (e.key === '4') {
          e.preventDefault();
          setActiveTab('history');
        }
      }
    };

    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [setActiveTab]);

  const loadUserWorkspaceData = useCallback(
    async (signedInUser: User) => {
      setIsLoadingData(true);
      setWorkspaceDataError(null);
      try {
        await syncUserProfile(signedInUser);
        const [cityPref, userAnalyses, publicReceipts, userSparrings] = await Promise.all([
          fetchUserPreferredCity(signedInUser.uid),
          listUserAnalyses(signedInUser.uid),
          listVerifiedReceipts(),
          listUserSparringSessions(signedInUser.uid),
        ]);
        setDefaultCity(cityPref);
        setAnalyses(userAnalyses);
        setReceipts(publicReceipts);
        setSparringSessions(userSparrings);
      } catch (err) {
        console.error('Failed to load workspace data:', err);
        setWorkspaceDataError(
          lang === 'en'
            ? 'Failed to sync your History and receipt ledger from Firebase. Check your connection and try reloading.'
            : 'Gagal menyinkronkan data arsip dan buku harga dari Firebase. Periksa koneksi lalu coba muat ulang.',
        );
      } finally {
        setIsLoadingData(false);
      }
    },
    [lang],
  );

  useEffect(() => {
    if (user) {
      setIsGuestMode(false);
      const savedRole = loadUserRolePreference(user.uid);
      if (savedRole) {
        setUserRolePref(savedRole);
        setShowRolePicker(false);
        setIsFirstLoginRolePrompt(false);
      } else {
        setUserRolePref('both');
        setIsFirstLoginRolePrompt(true);
        setShowRolePicker(true);
      }
      void loadUserWorkspaceData(user);
    } else if (authReady) {
      setWorkspaceDataError(null);
      setAnalyses([]);
      setReceipts([]);
      setSparringSessions([]);
      setUserRolePref(loadGuestRolePreference());
      setShowRolePicker(false);
      setIsFirstLoginRolePrompt(false);
    }
  }, [user, authReady, loadUserWorkspaceData]);

  const persistChecklistForRecord = useCallback(
    (
      recordId: string,
      itemName: string,
      category: string,
      askingPrice: number,
      aiExtras?: string[],
    ) => {
      const fallbackKey = buildChecklistFallbackKey(itemName, askingPrice);
      const rawRecord = loadChecklistSnapshot(recordId);
      const fromRecord = isSnapshotForSameItem(rawRecord.itemName, itemName, category)
        ? rawRecord
        : { checkedIds: [], aiExtras: [] };
      const rawFallback = loadChecklistSnapshot(fallbackKey);
      const fromFallback = isSnapshotForSameItem(rawFallback.itemName, itemName, category)
        ? rawFallback
        : { checkedIds: [], aiExtras: [] };
      const mergedChecked = Array.from(
        new Set([...fromRecord.checkedIds, ...fromFallback.checkedIds]),
      );
      const resolvedExtras = Array.isArray(aiExtras)
        ? filterCategoryCompatibleExtras(itemName, category, aiExtras, lang)
        : filterCategoryCompatibleExtras(
            itemName,
            category,
            fromRecord.aiExtras.length > 0 ? fromRecord.aiExtras : fromFallback.aiExtras,
            lang,
          );
      saveChecklistSnapshot(recordId, {
        itemName,
        checkedIds: mergedChecked,
        aiExtras: resolvedExtras,
      });
      saveChecklistSnapshot(fallbackKey, {
        itemName,
        checkedIds: mergedChecked,
        aiExtras: resolvedExtras,
      });
    },
    [lang],
  );

  // If guest clicked "Sign in & Save to History", save the active result right after Google sign-in
  useEffect(() => {
    if (!user || !pendingGuestSaveRef.current || !activeResult || !activeInputSnapshot) return;
    pendingGuestSaveRef.current = false;
    void (async () => {
      try {
        const saved = await savePriceAnalysis(user.uid, activeInputSnapshot, activeResult);
        persistChecklistForRecord(
          saved.id,
          activeInputSnapshot.itemName,
          activeInputSnapshot.category,
          activeInputSnapshot.askingPrice,
          activeResult.inspectionExtras,
        );
        setActiveRecordId(saved.id);
        setAnalyses((prev) => [saved, ...prev]);
        showToast(
          t(
            'Hasil cek harga berhasil disimpan ke Riwayat.',
            'Price check result saved to History.',
          ),
          'success',
        );
      } catch (err) {
        console.error('Failed to save guest analysis after sign-in:', err);
        setArchiveError(
          t(
            'Gagal menyimpan hasil cek harga ke Riwayat Firebase. Klik Coba Simpan Ulang.',
            'Failed to save price check result to Firebase History. Click Try Saving Again.',
          ),
        );
      }
    })();
  }, [user, activeResult, activeInputSnapshot, persistChecklistForRecord, showToast, t]);

  const handleGoogleSignInClick = async () => {
    try {
      await onGoogleSignIn();
      showToast(
        t('Berhasil masuk dengan akun Google.', 'Signed in with Google.'),
        'success',
      );
    } catch {
      pendingGuestSaveRef.current = false;
    }
  };

  const handleSignOutClick = async () => {
    try {
      await onSignOut();
      setActiveRecordId(null);
      setIsGuestMode(false);
      setShowRolePicker(false);
      setIsFirstLoginRolePrompt(false);
      setShowSettingsModal(false);
      showToast(t('Anda telah keluar dari akun.', 'You have signed out.'), 'info');
    } catch {
      showToast(
        t('Gagal keluar dari sesi saat ini. Coba lagi.', 'Failed to sign out. Please try again.'),
        'error',
      );
    }
  };

  const handleSelectRole = (nextRole: UserRolePreference) => {
    setUserRolePref(nextRole);
    if (user) {
      saveUserRolePreference(user.uid, nextRole);
    } else {
      saveGuestRolePreference(nextRole);
    }
    setShowRolePicker(false);
    setIsFirstLoginRolePrompt(false);
    showToast(
      t(
        `Tampilan diatur ke: ${roleFullLabel(nextRole, 'id')}.`,
        `View set to: ${roleFullLabel(nextRole, 'en')}.`,
      ),
      'success',
    );
  };

  const handleSkipOrCloseRolePicker = () => {
    if (isFirstLoginRolePrompt && user) {
      setUserRolePref('both');
      saveUserRolePreference(user.uid, 'both');
    }
    setShowRolePicker(false);
    setIsFirstLoginRolePrompt(false);
  };

  const enterGuestWorkspace = (tab: ActiveTab = 'analyze') => {
    setIsGuestMode(true);
    setUserRolePref(loadGuestRolePreference());
    setShowRolePicker(false);
    setIsFirstLoginRolePrompt(false);
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAnalysisComplete = async (
    input: {
      mode: AnalysisMode;
      itemName: string;
      category: string;
      city: string;
      channel: SalesChannel;
      channelChoice?: ChannelOption;
      channelLabelText?: string;
      declaredCondition: string;
      sellerReason: string;
      askingPrice: number;
    },
    result: AnalyzeResponse,
    options?: { skipArchive?: boolean },
  ) => {
    setActiveRecordId(null);
    setActiveCheckedChecklistIds(undefined);
    setActiveResult(result);
    setArchiveError(null);
    setActiveInputSnapshot({
      mode: input.mode,
      itemName: input.itemName,
      category: input.category,
      city: input.city,
      channel: input.channel,
      channelChoice: input.channelChoice,
      channelLabelText: input.channelLabelText,
      declaredCondition: input.declaredCondition,
      askingPrice: input.askingPrice,
      sellerReason: input.sellerReason,
    });

    if (result.coverageRejection) {
      recordRejectedCheckHistory(result.coverageRejection);
      return;
    }

    if (options?.skipArchive) {
      return;
    }

    if (user) {
      try {
        const saved = await savePriceAnalysis(user.uid, input, result);
        persistChecklistForRecord(
          saved.id,
          input.itemName,
          input.category,
          input.askingPrice,
          result.inspectionExtras,
        );
        setActiveRecordId(saved.id);
        setAnalyses((prev) => [saved, ...prev]);
        showToast(
          t('Hasil cek harga tersimpan ke Riwayat.', 'Price check result saved to History.'),
          'success',
        );
        if (input.city && input.city !== defaultCity) {
          setDefaultCity(input.city);
          void syncUserProfile(user, input.city).catch(() => {
            // non-critical preference sync
          });
        }
      } catch (err) {
        console.error('Failed to archive analysis:', err);
        setActiveRecordId(null);
        setArchiveError(
          t(
            'Gagal menyimpan hasil cek harga ke Riwayat Firebase. Pastikan akun Google aktif dan koneksi stabil, lalu klik Coba Simpan Ulang.',
            'Failed to save price check result to Firebase History. Make sure your Google account is active and connection is stable, then click Try Saving Again.',
          ),
        );
        showToast(
          t(
            'Hasil cek harga tampil lengkap, tetapi gagal disimpan ke Riwayat Firebase.',
            'Price check result is displayed, but could not be saved to Firebase History.',
          ),
          'error',
        );
      }
    } else {
      setActiveRecordId(null);
    }
  };

  const handleRetryArchive = async () => {
    if (!user || !activeResult || !activeInputSnapshot || isRetryingArchive) return;
    setIsRetryingArchive(true);
    setArchiveError(null);
    try {
      const saved = await savePriceAnalysis(user.uid, activeInputSnapshot, activeResult);
      persistChecklistForRecord(
        saved.id,
        activeInputSnapshot.itemName,
        activeInputSnapshot.category,
        activeInputSnapshot.askingPrice,
        activeResult.inspectionExtras,
      );
      setActiveRecordId(saved.id);
      setAnalyses((prev) => [saved, ...prev]);
      showToast(
        t('Hasil cek harga berhasil disimpan ke Riwayat.', 'Price check result saved to History.'),
        'success',
      );
    } catch (err) {
      console.error('Retry archive failed:', err);
      setArchiveError(
        t(
          'Penyimpanan ulang ke Firebase masih gagal. Muat ulang halaman lalu coba kembali.',
          'Saving to Firebase failed again. Please reload the page and try again.',
        ),
      );
      showToast(
        t('Gagal menyimpan ulang ke Riwayat Firebase.', 'Failed to re-save to Firebase History.'),
        'error',
      );
    } finally {
      setIsRetryingArchive(false);
    }
  };

  const handleSaveReceipt = async (input: {
    itemName: string;
    category: string;
    finalPrice: number;
    city: string;
    channel: SalesChannel;
    merchantOrPlatform: string;
    condition: string;
    transactionDate: string;
    verificationConfidence: number;
    verificationNotes: string;
    receiptEvidenceType: ReceiptEvidenceType;
    verificationSignature?: string;
  }) => {
    if (!user) return;
    const created = await createVerifiedReceipt(user.uid, input);
    setReceipts((prev) => [created, ...prev]);
    showToast(
      t(
        'Bukti bayar asli berhasil disimpan ke daftar harga nyata.',
        'Verified payment receipt saved to the real-price ledger.',
      ),
      'success',
    );
  };

  const handleDeleteReceipt = async (receiptId: string) => {
    try {
      await deleteVerifiedReceipt(receiptId);
      setReceipts((prev) => prev.filter((r) => r.id !== receiptId));
      showToast(t('Catatan bukti bayar dihapus.', 'Payment receipt record deleted.'), 'info');
    } catch {
      showToast(
        t(
          'Gagal menghapus catatan bukti bayar. Coba lagi.',
          'Failed to delete payment receipt. Please try again.',
        ),
        'error',
      );
    }
  };

  const handleRecordOutcome = async (
    analysisId: string,
    outcomeStatus: 'deal' | 'walked_away',
    finalDealPrice: number,
    outcomeNotes: string,
  ) => {
    await recordAnalysisOutcome(analysisId, outcomeStatus, finalDealPrice, outcomeNotes);
    setAnalyses((prev) =>
      prev.map((a) =>
        a.id === analysisId
          ? {
              ...a,
              outcomeStatus,
              finalDealPrice: outcomeStatus === 'deal' ? finalDealPrice : 0,
              outcomeNotes,
              updatedAtMs: Date.now(),
            }
          : a,
      ),
    );
    showToast(
      t(
        'Hasil negosiasi berhasil dicatat ke riwayat.',
        'Bargaining outcome recorded in History.',
      ),
      'success',
    );
  };

  const handleDeleteAnalysis = async (analysisId: string) => {
    try {
      await deleteAnalysisRecord(analysisId);
      setAnalyses((prev) => prev.filter((a) => a.id !== analysisId));
      if (activeRecordId === analysisId) {
        setActiveRecordId(null);
      }
      showToast(t('Arsip analisis berhasil dihapus.', 'Saved price check deleted.'), 'info');
    } catch {
      showToast(
        t(
          'Gagal menghapus arsip analisis. Coba lagi.',
          'Failed to delete saved price check. Please try again.',
        ),
        'error',
      );
    }
  };

  const handleDeleteSparringSession = async (sessionId: string) => {
    try {
      await deleteSparringSession(sessionId);
      setSparringSessions((prev) => prev.filter((s) => s.id !== sessionId));
      showToast(
        t('Arsip simulasi tawar berhasil dihapus.', 'Saved practice session deleted.'),
        'info',
      );
    } catch {
      showToast(
        t(
          'Gagal menghapus arsip simulasi. Coba lagi.',
          'Failed to delete saved practice session. Please try again.',
        ),
        'error',
      );
    }
  };

  const handleOpenAnalysisFromHistory = (record: PriceAnalysisRecord) => {
    const { validPriceEvidence } = splitEvidenceLists(record.evidence);
    const derivedPhotoSource =
      record.conditionGrade.includes('Foto Sendiri') || record.conditionGrade.includes('Own Photo')
        ? 'camera'
        : record.conditionGrade.includes('Foto Penjual') ||
            record.conditionGrade.includes('Seller Photo')
          ? 'gallery'
          : 'none';
    const rawRecordSnap = loadChecklistSnapshot(record.id);
    const recordChecklistSnap = isSnapshotForSameItem(
      rawRecordSnap.itemName,
      record.itemName,
      record.category,
    )
      ? rawRecordSnap
      : { checkedIds: [], aiExtras: [], aiExtrasId: [], aiExtrasEn: [] };
    const rawFallbackSnap = loadChecklistSnapshot(
      buildChecklistFallbackKey(record.itemName, record.askingPrice),
    );
    const fallbackChecklistSnap = isSnapshotForSameItem(
      rawFallbackSnap.itemName,
      record.itemName,
      record.category,
    )
      ? rawFallbackSnap
      : { checkedIds: [], aiExtras: [], aiExtrasId: [], aiExtrasEn: [] };
    const pairedExtras = buildPairedInspectionExtras({
      itemName: record.itemName,
      category: record.category,
      aiExtras:
        recordChecklistSnap.aiExtras.length > 0
          ? recordChecklistSnap.aiExtras
          : fallbackChecklistSnap.aiExtras,
      aiExtrasId:
        record.inspectionExtrasId && record.inspectionExtrasId.length > 0
          ? record.inspectionExtrasId
          : recordChecklistSnap.aiExtrasId && recordChecklistSnap.aiExtrasId.length > 0
            ? recordChecklistSnap.aiExtrasId
            : fallbackChecklistSnap.aiExtrasId,
      aiExtrasEn:
        record.inspectionExtrasEn && record.inspectionExtrasEn.length > 0
          ? record.inspectionExtrasEn
          : recordChecklistSnap.aiExtrasEn && recordChecklistSnap.aiExtrasEn.length > 0
            ? recordChecklistSnap.aiExtrasEn
            : fallbackChecklistSnap.aiExtrasEn,
    });
    const restoredExtrasId = pairedExtras.map((p) => p.idText);
    const restoredExtrasEn = pairedExtras.map((p) => p.enText);
    const restoredInspectionExtras = lang === 'en' ? restoredExtrasEn : restoredExtrasId;
    setArchiveError(null);
    setActiveResult({
      normalizedItemName: record.itemName,
      category: record.category,
      detectedAskingPrice: record.askingPrice,
      fairMin: record.fairMin,
      fairMedian: record.fairMedian,
      fairMax: record.fairMax,
      verdictCode: record.verdictCode,
      verdictSummary: record.verdictSummary,
      confidenceScore: record.confidenceScore,
      confidenceExplanation: record.confidenceExplanation,
      conditionAudit: {
        grade: record.conditionGrade,
        adjustmentPct: record.conditionAdjustmentPct,
        findings: record.conditionFindings,
        photoInspected:
          derivedPhotoSource !== 'none' || record.conditionGrade.toLowerCase().includes('grade'),
        photoSource: derivedPhotoSource,
      },
      factors: record.factors,
      evidence: record.evidence,
      negotiationPlan: record.negotiationPlan,
      verifiedReceiptCount: record.verifiedReceiptCount,
      groundingQueryCount: validPriceEvidence.length,
      validPriceSourceCount: validPriceEvidence.length,
      scamAlert: evaluateScamAlert(
        record.mode,
        record.askingPrice,
        record.fairMin,
        record.fairMedian,
        lang,
      ),
      inspectionExtrasId: restoredExtrasId,
      inspectionExtrasEn: restoredExtrasEn,
      inspectionExtras: restoredInspectionExtras,
    });
    setActiveRecordId(record.id);
    setActiveCheckedChecklistIds(record.checkedChecklistIds);
    setActiveInputSnapshot({
      mode: record.mode,
      itemName: record.itemName,
      category: record.category,
      city: record.city,
      channel: record.channel,
      declaredCondition: record.declaredCondition,
      askingPrice: record.askingPrice,
      sellerReason: record.sellerReason,
    });
    setActiveTab('analyze');
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
  };

  const handleChecklistChange = useCallback(
    (recordId: string, checkedIds: string[], extrasId: string[], extrasEn: string[]) => {
      setAnalyses((prev) =>
        prev.map((a) =>
          a.id === recordId
            ? {
                ...a,
                checkedChecklistIds: checkedIds,
                inspectionExtrasId:
                  extrasId.length > 0 ? extrasId : a.inspectionExtrasId,
                inspectionExtrasEn:
                  extrasEn.length > 0 ? extrasEn : a.inspectionExtrasEn,
              }
            : a,
        ),
      );
      if (user) {
        void updateAnalysisChecklist(recordId, checkedIds, extrasId, extrasEn).catch((err) => {
          console.error('Failed to sync checklist to Firestore:', err);
        });
      }
    },
    [user],
  );

  const handleReauditFromHistory = (record: PriceAnalysisRecord) => {
    setReauditSeed({
      id: Date.now(),
      mode: record.mode,
      itemName: record.itemName,
      askingPrice: record.askingPrice,
      city: record.city,
      channel: record.channel,
      declaredCondition: record.declaredCondition,
      sellerReason: record.sellerReason,
    });
    setActiveTab('analyze');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast(
      t(
        'Form terisi dari Riwayat. Klik tombol cek harga untuk memeriksa ulang.',
        'Form filled from History. Click the price check button to run a fresh check.',
      ),
      'info',
    );
  };

  const handlePrefillReceiptFromDeal = (record: PriceAnalysisRecord) => {
    setReceiptPrefill({
      itemName: record.itemName,
      category: record.category,
      finalPrice: record.finalDealPrice,
      city: record.city,
      channel: record.channel,
      condition: record.declaredCondition,
      transactionDate: new Date().toISOString().slice(0, 10),
    });
    setActiveTab('receipts');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLaunchSparring = (config: SparringSeedConfig) => {
    setSparringSeed(config);
    setActiveTab('sparring');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveSparring = async (input: {
    analysisId?: string;
    itemName: string;
    userRole: AnalysisMode;
    counterpartyPersona: CounterpartyPersona;
    askingPrice: number;
    fairMedian: number;
    lastOfferPrice: number;
    status: SparringStatus;
    coachSummary: string;
    transcript: SparringMessage[];
  }) => {
    if (!user) return;
    const saved = await saveSparringSession(user.uid, input);
    setSparringSessions((prev) => [saved, ...prev]);
    showToast(
      t('Transkrip simulasi tersimpan ke Riwayat.', 'Practice transcript saved to History.'),
      'success',
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F0F9FF] text-[#0C4A6E] overflow-x-clip">
      {/* Strict 3-Zone Top Bar Contract with P0-1 Language Toggle (ID | EN) and Currency Selector */}
      <header className="sticky top-0 z-30 bg-[#F0F9FF]/95 backdrop-blur-sm border-b border-[#BAE6FD]">
        <div className="max-w-[1360px] mx-auto px-2.5 sm:px-6 lg:px-10 h-14 md:h-16 flex items-center justify-between gap-1.5 sm:gap-6">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => {
              if (user) {
                setActiveTab('analyze');
              } else if (isGuestMode) {
                setIsGuestMode(false);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              } else {
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}
            className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#0C4A6E] whitespace-nowrap shrink-0 cursor-pointer py-1"
          >
            <WargainWordmark />
          </button>

          {/* Zone 2: 4 Clean Single-Line Text Nav Links */}
          <nav
            aria-label={t('Navigasi utama', 'Main navigation')}
            className="hidden md:flex items-center gap-6 lg:gap-7 text-sm font-medium"
          >
            {user || isGuestMode ? (
              navItems.map((item, idx) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={isActive ? 'page' : undefined}
                    title={`${item.label} (Alt+${idx + 1})`}
                    onClick={() => setActiveTab(item.id)}
                    className={`py-5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'border-[#0284C7] text-[#0C4A6E] font-semibold'
                        : 'border-transparent text-[#0284C7] hover:text-[#0369A1]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })
            ) : (
              <>
                {landingNavItems.map((item) => (
                  <a
                    key={item.href}
                    href={item.href}
                    className="py-5 border-b-2 border-transparent transition-colors whitespace-nowrap shrink-0 text-[#0284C7] hover:text-[#0369A1] hover:border-[#0284C7]"
                  >
                    {item.label}
                  </a>
                ))}
                <button
                  type="button"
                  onClick={() => enterGuestWorkspace('analyze')}
                  className="py-5 border-b-2 border-transparent transition-colors whitespace-nowrap shrink-0 cursor-pointer text-[#0284C7] hover:text-[#0369A1] hover:border-[#0284C7]"
                >
                  {t('Cek Harga', 'Price Check')}
                </button>
                <button
                  type="button"
                  onClick={() => enterGuestWorkspace('history')}
                  className="py-5 border-b-2 border-transparent transition-colors whitespace-nowrap shrink-0 cursor-pointer text-[#0284C7] hover:text-[#0369A1] hover:border-[#0284C7]"
                >
                  {t('Riwayat', 'History')}
                </button>
              </>
            )}
          </nav>

          {/* Zone 3: Language toggle (ID | EN), Currency selector, Role switcher chip, Settings, and Primary Account Action */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0 min-w-0">
            <LanguageToggle />
            <CurrencySelector variant="compact" id="headerCurrencySelector" />

            {(user || isGuestMode) && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setIsFirstLoginRolePrompt(false);
                    setShowRolePicker(true);
                  }}
                  title={t(
                    'Ganti pilihan Saya mau beli / Saya mau jual',
                    'Switch between I want to buy / I want to sell',
                  )}
                  className="min-h-[34px] sm:min-h-[38px] px-1.5 sm:px-2.5 py-1 text-[11px] sm:text-xs font-medium text-[#0C4A6E] border border-[#BAE6FD] bg-white hover:bg-[#E0F2FE] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span className="hidden sm:inline">{t('Peran: ', 'Role: ')}</span>
                  {roleShortLabel(userRolePref, lang)}
                </button>
                <button
                  type="button"
                  onClick={() => setShowSettingsModal(true)}
                  aria-label={t('Pengaturan', 'Settings')}
                  title={t('Pengaturan', 'Settings')}
                  className="min-h-[34px] sm:min-h-[38px] px-1.5 sm:px-2.5 py-1 text-xs font-medium text-[#0369A1] hover:text-[#0C4A6E] border border-[#BAE6FD] bg-white hover:bg-[#E0F2FE] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{t('Pengaturan', 'Settings')}</span>
                </button>
              </>
            )}

            {!authReady ? (
              <span className="text-xs font-mono text-[#0369A1] whitespace-nowrap shrink-0">
                {t('Memuat...', 'Loading...')}
              </span>
            ) : user ? (
              <button
                type="button"
                onClick={() => void handleSignOutClick()}
                className="min-h-[34px] sm:min-h-[38px] px-2 sm:px-3 py-1 text-[11px] sm:text-xs font-medium text-[#0C4A6E] border border-[#BAE6FD] bg-white hover:bg-[#E0F2FE] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                title={t(
                  `Keluar dari ${user.email || user.displayName}`,
                  `Sign out of ${user.email || user.displayName}`,
                )}
              >
                <span className="max-w-[70px] sm:max-w-[100px] truncate">
                  {user.displayName?.split(' ')[0] || t('Akun', 'Account')}
                </span>
                <LogOut className="w-3.5 h-3.5 text-[#0369A1]" />
              </button>
            ) : (
              <button
                type="button"
                disabled={isSigningIn}
                onClick={() => void handleGoogleSignInClick()}
                className="min-h-[34px] sm:min-h-[38px] px-2.5 sm:px-4 py-1 text-[11px] sm:text-xs font-semibold text-white bg-[#0284C7] hover:bg-[#0369A1] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                {isSigningIn ? (
                  t('Menghubungkan...', 'Connecting...')
                ) : isGuestMode ? (
                  <>
                    <span className="sm:hidden">{t('Masuk', 'Sign in')}</span>
                    <span className="hidden sm:inline">
                      {t('Masuk dengan Google', 'Sign in with Google')}
                    </span>
                  </>
                ) : (
                  t('Masuk dengan Google', 'Sign in with Google')
                )}
              </button>
            )}
          </div>
        </div>
        {currency !== 'IDR' && (
          <div className="bg-[#F0F9FF] border-t border-[#BAE6FD] px-3 sm:px-6 lg:px-10 py-1">
            <div className="max-w-[1360px] mx-auto flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#0369A1]">
              <span>{exchangeRateNote}</span>
              <span className="font-sans">
                {t(
                  'Data pasar asli dari marketplace Indonesia (Rp), dikonversi untuk kemudahan baca.',
                  'Market data sourced from Indonesian stores (Rp), converted for display.',
                )}
              </span>
            </div>
          </div>
        )}
      </header>

      {/* Non-sticky Mobile Navigation Row (< md only, shown when in workspace) */}
      {(user || isGuestMode) && (
        <nav
          aria-label={t('Navigasi seluler', 'Mobile navigation')}
          className="md:hidden bg-white border-b border-[#BAE6FD] px-4 flex items-center justify-between overflow-x-auto"
        >
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => setActiveTab(item.id)}
                className={`min-h-[44px] py-2.5 px-2.5 text-xs font-medium border-b-2 whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'border-[#0284C7] text-[#0C4A6E] font-semibold'
                    : 'border-transparent text-[#0284C7] hover:text-[#0369A1]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      )}

      {/* Network & Sync Resilience Banners */}
      {!isOnline && (
        <div
          role="alert"
          className="no-print bg-[#FFF1F2] border-b border-[#9F1239] px-6 lg:px-10 py-2.5 text-xs text-[#9F1239]"
        >
          <div className="max-w-[1360px] mx-auto">
            {t(
              'Koneksi internet terputus. Isian formulir Anda tetap tersimpan di layar, namun analisis AI dan sinkronisasi arsip memerlukan koneksi aktif.',
              'Internet connection lost. Your form inputs remain saved on screen, but live AI checks and History syncing require an active connection.',
            )}
          </div>
        </div>
      )}

      {workspaceDataError && user && (
        <div
          role="alert"
          className="no-print max-w-[1360px] w-full mx-auto px-6 lg:px-10 pt-4"
        >
          <div className="p-3 bg-[#FFF1F2] border border-[#9F1239] text-xs text-[#9F1239] flex flex-wrap items-center justify-between gap-3">
            <span>{workspaceDataError}</span>
            <button
              type="button"
              disabled={isLoadingData}
              onClick={() => void loadUserWorkspaceData(user)}
              className="inline-flex items-center gap-1.5 px-3 py-1 bg-white border border-[#9F1239] text-[#9F1239] font-semibold hover:bg-[#FFE4E6] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>{t('Coba Muat Ulang', 'Try Reloading')}</span>
            </button>
          </div>
        </div>
      )}

      {authError && (
        <div className="no-print max-w-[1360px] w-full mx-auto px-6 lg:px-10 pt-4">
          <div className="p-3 bg-[#FFF1F2] border border-[#9F1239] text-xs text-[#9F1239] flex items-center justify-between gap-4">
            <span>{authError}</span>
            <button
              type="button"
              onClick={() => setAuthError(null)}
              className="underline font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t('Tutup', 'Close')}
            </button>
          </div>
        </div>
      )}

      {/* Main Content Canvas: Public Landing Page or Workspace (Signed-in or Guest Mode) */}
      <main
        className={`flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-10 ${
          user || isGuestMode ? 'py-4 lg:py-5' : 'py-8 lg:py-10'
        }`}
      >
        {!authReady ? (
          <div className="py-16 space-y-4 max-w-2xl">
            <div className="h-4 w-48 bg-[#E0F2FE] animate-pulse" />
            <div className="h-10 w-full bg-[#E0F2FE] animate-pulse" />
            <div className="h-5 w-3/4 bg-[#E0F2FE] animate-pulse" />
          </div>
        ) : !user && !isGuestMode ? (
          <LandingPage
            isSigningIn={isSigningIn}
            onSignIn={() => void handleGoogleSignInClick()}
            onTryGuest={() => enterGuestWorkspace('analyze')}
          />
        ) : (
          <>
            <div hidden={activeTab !== 'analyze'}>
              <AnalyzerView
                defaultCity={defaultCity}
                isSignedIn={Boolean(user)}
                userRolePref={userRolePref}
                verifiedReceipts={receipts}
                pastAnalyses={analyses}
                activeResult={activeResult}
                activeRecordId={activeRecordId}
                activeCheckedChecklistIds={activeCheckedChecklistIds}
                archiveError={archiveError}
                isRetryingArchive={isRetryingArchive}
                activeInputSnapshot={activeInputSnapshot}
                reauditSeed={reauditSeed}
                onAnalysisComplete={handleAnalysisComplete}
                onChecklistChange={handleChecklistChange}
                onRetryArchive={() => void handleRetryArchive()}
                onSaveGuestResult={() => {
                  pendingGuestSaveRef.current = true;
                  void handleGoogleSignInClick();
                }}
                onStartSparringFromResult={handleLaunchSparring}
                onRequireSignIn={() => void handleGoogleSignInClick()}
              />
            </div>

            <div hidden={activeTab !== 'sparring'}>
              <SparringView
                seedConfig={sparringSeed}
                defaultCity={defaultCity}
                isSignedIn={Boolean(user)}
                onSaveSession={handleSaveSparring}
                onRequireSignIn={() => void handleGoogleSignInClick()}
              />
            </div>

            {activeTab === 'receipts' && (
              <ReceiptsLedgerView
                currentUserId={user?.uid || null}
                defaultCity={defaultCity}
                prefillSeed={receiptPrefill}
                receipts={receipts}
                isLoading={isLoadingData}
                onSaveReceipt={handleSaveReceipt}
                onDeleteReceipt={handleDeleteReceipt}
                onRequireSignIn={() => void handleGoogleSignInClick()}
              />
            )}

            {activeTab === 'history' && (
              <HistoryView
                isSignedIn={Boolean(user)}
                analyses={analyses}
                sparringSessions={sparringSessions}
                isLoading={isLoadingData}
                onRecordOutcome={handleRecordOutcome}
                onDeleteAnalysis={handleDeleteAnalysis}
                onDeleteSparringSession={handleDeleteSparringSession}
                onOpenAnalysis={handleOpenAnalysisFromHistory}
                onReauditRecord={handleReauditFromHistory}
                onSubmitDealToReceipts={handlePrefillReceiptFromDeal}
                onStartSparringFromRecord={(record) =>
                  handleLaunchSparring({
                    analysisId: record.id,
                    userRole: record.mode,
                    itemName: record.itemName,
                    city: record.city,
                    askingPrice: record.askingPrice || record.fairMax,
                    fairMin: record.fairMin,
                    fairMedian: record.fairMedian,
                    fairMax: record.fairMax,
                    conditionSummary: `${record.conditionGrade}. ${record.conditionFindings}`,
                    sellerReason: record.sellerReason,
                  })
                }
                onRequireSignIn={() => void handleGoogleSignInClick()}
              />
            )}
          </>
        )}
      </main>

      {/* Accessible Non-Blocking Toast Feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-5 right-5 z-40 max-w-sm bg-white border border-[#0284C7] px-4 py-3 flex items-start justify-between gap-3 text-xs"
        >
          <span
            className={
              toast.tone === 'error'
                ? 'text-[#9F1239] font-medium'
                : toast.tone === 'success'
                  ? 'text-[#0369A1] font-medium'
                  : 'text-[#0C4A6E]'
            }
          >
            {toast.text}
          </span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label={t('Tutup notifikasi', 'Dismiss notification')}
            className="text-[#0369A1] hover:text-[#0C4A6E] cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* P0-3 Role Picker & Settings Modals */}
      <RolePickerModal
        open={showRolePicker}
        isFirstLoginPrompt={isFirstLoginRolePrompt}
        currentRole={userRolePref}
        onSelectRole={handleSelectRole}
        onSkipOrClose={handleSkipOrCloseRolePicker}
      />

      <SettingsModal
        open={showSettingsModal}
        isSignedIn={Boolean(user)}
        userEmail={user?.email || null}
        currentRole={userRolePref}
        onSelectRole={(nextRole) => {
          handleSelectRole(nextRole);
        }}
        onClose={() => setShowSettingsModal(false)}
        onSignIn={() => void handleGoogleSignInClick()}
      />

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-[#BAE6FD] bg-white">
        <div className="max-w-[1360px] mx-auto px-6 lg:px-10 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#0369A1]">
          <span>
            <WargainWordmark className="font-semibold" />
            {t(
              ' · Alat cek harga & tawar-menawar yang terbuka',
              ' · Transparent price check & bargaining assistant',
            )}
          </span>
          <span>
            {t(
              'Semua hitungan menyertakan tautan sumber dan penjelasan seberapa yakin datanya.',
              'Every calculation includes source links and a clear explanation of how confident the result is.',
            )}
          </span>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg.includes('popup-closed-by-user')) {
        const storedLang = window.localStorage.getItem('tawarlab_lang_v1');
        const isEn = (storedLang || detectBrowserDefaultLanguage()) === 'en';
        setAuthError(
          isEn
            ? 'Google Sign-In popup was blocked or cancelled. Please allow popups and try again.'
            : 'Pop-up Google Sign-In diblokir atau dibatalkan. Izinkan pop-up lalu coba kembali.',
        );
      }
      throw err;
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  return (
    <LanguageProvider uid={user?.uid}>
      <AppShell
        user={user}
        authReady={authReady}
        authError={authError}
        setAuthError={setAuthError}
        isSigningIn={isSigningIn}
        onGoogleSignIn={handleGoogleSignIn}
        onSignOut={handleSignOut}
      />
    </LanguageProvider>
  );
}
