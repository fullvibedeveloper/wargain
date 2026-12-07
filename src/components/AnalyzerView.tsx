import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Camera,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  HelpCircle,
  MapPin,
  Printer,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AnalysisMode,
  AnalyzeResponse,
  ChannelOption,
  CurrencyCode,
  ImageUploadPayload,
  Language,
  ListingComparisonResponse,
  PhotoCaptureSource,
  PriceAnalysisRecord,
  ReplyDissectResponse,
  SalesChannel,
  TagScanResponse,
  UserRolePreference,
  VerifiedReceiptRecord,
} from '../types/tawar';
import {
  channelLabel,
  channelOptionLabel,
  compressImageFile,
  confidenceLabelText,
  copyTextReliable,
  formatDateId,
  formatEvidencePrice,
  formatNumericInput,
  formatRupiah,
  formatSignedPct,
  formatSignedRupiah,
  getPriceInputPlaceholder,
  parseRupiahInput,
  sanitizePriceInputText,
  sanitizeSafeHttpUrl,
  scrubProsePriceFormats,
  translateCategoryLabel,
  translateConditionPreset,
  verdictMeta,
} from '../lib/format';
import {
  computeConfidenceBreakdown,
  computeDeterministicAudit,
  computeDeterministicVerdictCode,
  computeDeviationPct,
  detectListingCondition,
  evaluateScamAlert,
  formatVariantClusterNote,
  isStaleEvidenceDate,
  SCAM_ALERT_HEADLINE,
  SCAM_ALERT_HEADLINE_EN,
  splitEvidenceLists,
} from '../lib/pricingEngine';
import {
  buildChecklistFallbackKey,
  buildHybridInspectionChecklist,
  buildPairedInspectionExtras,
  isBrandNewCondition,
  isSnapshotForSameItem,
  loadChecklistSnapshot,
  saveCheckedChecklistIds,
  saveChecklistSnapshot,
} from '../lib/inspectionChecklist';
import { evaluateNetProtocol } from '../lib/netProtocol';
import {
  buildCoverageWarnings,
  localizeCoverageRejection,
  localizeCoverageWarnings,
} from '../lib/coverageGate';
import { AuthRequiredError, postOptionalAuthJson, RequestCancelledError } from '../lib/api';
import { useLanguage } from '../lib/i18n';

const ANALYZER_DRAFT_KEY = 'tawarlab_analyzer_draft_v3';
const SMART_DEFAULTS_KEY = 'tawarlab_smart_defaults_v1';

function channelOptionToSalesChannel(opt: ChannelOption): SalesChannel {
  if (opt === 'marketplace') return 'marketplace';
  if (opt === 'online') return 'online';
  return 'offline';
}

function salesChannelToOption(ch?: string): ChannelOption {
  if (ch === 'marketplace') return 'marketplace';
  if (ch === 'online') return 'online';
  if (ch === 'offline_cod' || ch === 'offline_market' || ch === 'offline_store') {
    return ch;
  }
  return 'offline_store';
}

interface SmartDefaults {
  channelChoice: ChannelOption;
  declaredCondition: string;
  city: string;
}

function loadSmartDefaults(): SmartDefaults {
  const empty: SmartDefaults = {
    channelChoice: 'offline_store',
    declaredCondition: '',
    city: '',
  };
  try {
    const raw = window.localStorage.getItem(SMART_DEFAULTS_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<SmartDefaults>;
    return {
      channelChoice: salesChannelToOption(parsed.channelChoice),
      declaredCondition:
        typeof parsed.declaredCondition === 'string' ? parsed.declaredCondition.slice(0, 80) : '',
      city: typeof parsed.city === 'string' ? parsed.city.slice(0, 80) : '',
    };
  } catch {
    return empty;
  }
}

function saveSmartDefaults(next: SmartDefaults): void {
  try {
    const sanitized: SmartDefaults = {
      channelChoice: salesChannelToOption(next.channelChoice),
      declaredCondition: next.declaredCondition.trim().slice(0, 80),
      city: next.city.trim().slice(0, 80),
    };
    window.localStorage.setItem(SMART_DEFAULTS_KEY, JSON.stringify(sanitized));
  } catch {
    // localStorage unavailable
  }
}

interface AnalyzerDraft {
  mode: AnalysisMode;
  itemName: string;
  city: string;
  channelChoice: ChannelOption;
  declaredCondition: string;
  askingPriceText: string;
  askingPriceRp?: number;
  currency?: CurrencyCode;
  draftSchemaV2?: boolean;
  sellerReason: string;
}

/**
 * Resolves the canonical Rupiah value from a saved AnalyzerDraft.
 * - For v2 drafts, uses the stored canonical `askingPriceRp`.
 * - For legacy drafts saved before the currency selector (or corrupted by the initial currency switch
 *   where "3.500.000" was misread as 3.50 USD -> Rp 57.700 / $3.50), heals the value back to canonical Rp (P0-1).
 */
function resolveSavedDraftCanonicalRp(parsed: Partial<AnalyzerDraft>): number {
  const rawText = typeof parsed.askingPriceText === 'string' ? parsed.askingPriceText.trim() : '';

  if (
    parsed.draftSchemaV2 === true &&
    typeof parsed.askingPriceRp === 'number' &&
    Number.isFinite(parsed.askingPriceRp) &&
    parsed.askingPriceRp >= 0
  ) {
    const cleanDigits = rawText.replace(/,/g, '');
    if (
      parsed.currency &&
      parsed.currency !== 'IDR' &&
      parsed.askingPriceRp >= 100_000_000 &&
      /^\d{4,6}$/.test(cleanDigits)
    ) {
      const healedRp = Number.parseInt(cleanDigits, 10);
      if (Number.isFinite(healedRp) && healedRp >= 5_000) {
        return healedRp;
      }
    }
    return Math.round(parsed.askingPriceRp);
  }

  if (!rawText) return 0;

  // Heal legacy values corrupted into "X.Y0" USD (e.g. "3.50" from "3.500.000", "1.20" from "1.200.000")
  if (/^\d{1,2}\.\d0$/.test(rawText)) {
    const asDec = Number.parseFloat(rawText);
    if (Number.isFinite(asDec) && asDec >= 1 && asDec < 100) {
      return Math.round(asDec * 1_000_000);
    }
  }

  // Legacy values saved before draftSchemaV2 are always read in Rp (IDR) format
  const legacyRp = parseRupiahInput(rawText, 'IDR');
  if (legacyRp <= 0) return 0;

  // Heal legacy values corrupted by the previous build's (X.Y * 16500) conversion (e.g. 57.700 / 57.750 -> 3.500.000, 19.800 -> 1.200.000)
  if (legacyRp >= 16_000 && legacyRp < 500_000 && legacyRp % 5_000 !== 0) {
    for (let k = 10; k <= 300; k += 1) {
      const corruptedRp = (k / 10) * 16_500;
      if (Math.abs(legacyRp - corruptedRp) <= 100) {
        return k * 100_000;
      }
    }
  }

  return legacyRp;
}

function loadAnalyzerDraft(activeCurrency: CurrencyCode): AnalyzerDraft {
  const smart = loadSmartDefaults();
  const fallback: AnalyzerDraft = {
    mode: 'buyer',
    itemName: '',
    city: smart.city,
    channelChoice: smart.channelChoice,
    declaredCondition: smart.declaredCondition,
    askingPriceText: '',
    askingPriceRp: 0,
    currency: activeCurrency,
    draftSchemaV2: true,
    sellerReason: '',
  };
  try {
    const raw =
      window.sessionStorage.getItem(ANALYZER_DRAFT_KEY) ||
      window.localStorage.getItem(ANALYZER_DRAFT_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<AnalyzerDraft>;
    const canonicalRp = resolveSavedDraftCanonicalRp(parsed);
    const formattedPrice =
      canonicalRp > 0 ? formatNumericInput(canonicalRp, activeCurrency) : '';
    return {
      mode: parsed.mode === 'seller' ? 'seller' : 'buyer',
      itemName: typeof parsed.itemName === 'string' ? parsed.itemName.slice(0, 160) : '',
      city: typeof parsed.city === 'string' ? parsed.city.slice(0, 80) : smart.city,
      channelChoice: parsed.channelChoice
        ? salesChannelToOption(parsed.channelChoice)
        : smart.channelChoice,
      declaredCondition:
        typeof parsed.declaredCondition === 'string'
          ? parsed.declaredCondition
          : smart.declaredCondition,
      askingPriceText: formattedPrice,
      askingPriceRp: canonicalRp,
      currency: activeCurrency,
      draftSchemaV2: true,
      sellerReason: typeof parsed.sellerReason === 'string' ? parsed.sellerReason.slice(0, 300) : '',
    };
  } catch {
    return fallback;
  }
}

function normalizeDetectedCity(address: Record<string, unknown> | undefined): string {
  if (!address || typeof address !== 'object') return '';
  const candidates = [
    address.city,
    address.town,
    address.municipality,
    address.county,
    address.city_district,
    address.regency,
    address.state,
  ];
  for (const cand of candidates) {
    if (typeof cand === 'string' && cand.trim()) {
      const cleaned = cand
        .trim()
        .replace(/^Kota\s+Administrasi\s+/i, '')
        .replace(/^Kota\s+/i, '')
        .slice(0, 80)
        .trim();
      if (cleaned) return cleaned;
    }
  }
  return '';
}

export interface ReauditFormSeed {
  id: number;
  mode: AnalysisMode;
  itemName: string;
  askingPrice: number;
  city: string;
  channel: SalesChannel;
  declaredCondition: string;
  sellerReason: string;
}

interface TermHelpButtonProps {
  id: string;
  label: string;
  explanation: string;
  activeId: string | null;
  onToggle: (id: string) => void;
}

const TermHelpButton: React.FC<TermHelpButtonProps> = ({
  id,
  label,
  explanation,
  activeId,
  onToggle,
}) => {
  const isOpen = activeId === id;
  return (
    <span className="relative inline-flex items-center align-middle ml-1">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggle(id);
        }}
        aria-label={label}
        aria-expanded={isOpen}
        className="inline-flex items-center justify-center w-4 h-4 text-[#0369A1] hover:text-[#0C4A6E] focus:outline-none focus:ring-1 focus:ring-[#0284C7] cursor-pointer"
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>
      {isOpen && (
        <span
          role="tooltip"
          className="absolute z-30 right-0 sm:left-0 sm:right-auto top-6 w-60 max-w-[calc(100vw-3rem)] p-2.5 bg-[#0284C7] text-white text-[11px] font-sans font-normal leading-relaxed shadow-md text-left whitespace-normal"
        >
          {explanation}
        </span>
      )}
    </span>
  );
};

const CollapsiblePanel: React.FC<{ open: boolean; children: React.ReactNode }> = ({
  open,
  children,
}) => (
  <div
    aria-hidden={!open}
    className={`grid grid-cols-[minmax(0,1fr)] transition-[grid-template-rows,opacity,visibility] duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
      open
        ? 'grid-rows-[1fr] opacity-100 visible'
        : 'grid-rows-[0fr] opacity-0 invisible pointer-events-none'
    }`}
  >
    <div className="min-h-0 min-w-0 overflow-hidden">{children}</div>
  </div>
);

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

const PRODUCT_TOKEN_STOPWORDS = new Set([
  'dan',
  'atau',
  'yang',
  'untuk',
  'dengan',
  'plus',
  'body',
  'kit',
  'unit',
  'buah',
  'baru',
  'bekas',
  'second',
  'seken',
  'mulus',
  'ori',
  'original',
  'resmi',
  'fullset',
  'murah',
  'pro',
  'max',
  'mini',
  'air',
  'lite',
  'ultra',
  'gb',
  'tb',
  'mm',
  'cm',
  'kg',
  'inch',
  'inci',
  'hitam',
  'putih',
  'silver',
  'midnight',
  'purple',
]);

function extractProductTokens(text: string): string[] {
  return (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !PRODUCT_TOKEN_STOPWORDS.has(t));
}

function isDifferentProduct(prevName: string, nextName: string): boolean {
  const nextTrimmed = (nextName || '').trim();
  if (nextTrimmed.length < 3) return false;
  const prevTokens = extractProductTokens(prevName);
  const nextTokens = extractProductTokens(nextTrimmed);
  if (prevTokens.length === 0 || nextTokens.length === 0) return false;

  for (const nt of nextTokens) {
    for (const pt of prevTokens) {
      if (nt === pt) return false;
      if (nt.length >= 3 && (pt.startsWith(nt) || nt.startsWith(pt))) return false;
    }
  }
  return true;
}

interface AnalyzerViewProps {
  defaultCity: string;
  isSignedIn: boolean;
  userRolePref: UserRolePreference;
  verifiedReceipts: VerifiedReceiptRecord[];
  pastAnalyses: PriceAnalysisRecord[];
  activeResult: AnalyzeResponse | null;
  activeRecordId: string | null;
  activeCheckedChecklistIds?: string[];
  archiveError: string | null;
  isRetryingArchive: boolean;
  activeInputSnapshot: {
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
  } | null;
  reauditSeed?: ReauditFormSeed | null;
  onAnalysisComplete: (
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
  ) => Promise<void>;
  onChecklistChange?: (
    recordId: string,
    checkedIds: string[],
    extrasId: string[],
    extrasEn: string[],
  ) => void;
  onRetryArchive: () => void;
  onSaveGuestResult?: () => void;
  onStartSparringFromResult: (payload: {
    analysisId: string;
    userRole: AnalysisMode;
    itemName: string;
    city: string;
    askingPrice: number;
    fairMin: number;
    fairMedian: number;
    fairMax: number;
    conditionSummary: string;
    sellerReason: string;
  }) => void;
  onRequireSignIn: () => void;
}

const CONDITION_PRESETS = [
  'Baru Tersegel',
  'Baru Tanpa Segel / Display',
  'Bekas Mulus (Seperti Baru)',
  'Bekas Pemakaian Normal',
  'Bekas Ada Minus Fisik / Fungsi',
];

const EXAMPLE_SCENARIOS: Array<{
  label: string;
  mode: AnalysisMode;
  itemName: string;
  category: string;
  city: string;
  channelChoice: ChannelOption;
  declaredCondition: string;
  askingPrice: number;
  sellerReasonId: string;
  sellerReasonEn: string;
}> = [
  {
    label: 'Sony A6400 Kit · Bandung',
    mode: 'buyer',
    itemName: 'Sony Alpha A6400 Body + 16-50mm Kit Lens',
    category: 'Kamera & Lensa',
    city: 'Bandung',
    channelChoice: 'offline_cod',
    declaredCondition: 'Bekas Pemakaian Normal',
    askingPrice: 12200000,
    sellerReasonId:
      'Jarang dipakai, beli resmi Sony Indonesia, bonus tas kamera dan SD card 64GB',
    sellerReasonEn:
      'Rarely used, official Sony Indonesia unit, includes camera bag and 64GB SD card',
  },
  {
    label: 'Seiko 5 Sports SRPD55 · Surabaya',
    mode: 'buyer',
    itemName: 'Seiko 5 Sports Automatic SRPD55K1',
    category: 'Jam Tangan & Koleksi',
    city: 'Surabaya',
    channelChoice: 'online',
    declaredCondition: 'Bekas Pemakaian Normal',
    askingPrice: 3150000,
    sellerReasonId: 'Koleksi pribadi, garansi habis, ada baret halus di pengait rantai',
    sellerReasonEn: 'Personal collection, warranty expired, light scratch on bracelet clasp',
  },
  {
    label: 'MacBook Air M2 16/256 · Jakarta Selatan',
    mode: 'seller',
    itemName: 'MacBook Air M2 13 inch 16GB 256GB Midnight',
    category: 'Laptop & Komputer',
    city: 'Jakarta Selatan',
    channelChoice: 'marketplace',
    declaredCondition: 'Bekas Mulus (Seperti Baru)',
    askingPrice: 13500000,
    sellerReasonId:
      'Ganti ke MacBook Pro, baterai sehat, lengkap kotak dan pengisi daya asli iBox',
    sellerReasonEn:
      'Upgrading to MacBook Pro, healthy battery, complete with original iBox box and charger',
  },
  {
    label: 'iPhone 14 Pro 256GB · Bandung',
    mode: 'seller',
    itemName: 'iPhone 14 Pro 256GB Deep Purple iBox',
    category: 'Elektronik & Gadget',
    city: 'Bandung',
    channelChoice: 'offline_cod',
    declaredCondition: 'Bekas Pemakaian Normal',
    askingPrice: 11800000,
    sellerReasonId: 'Ingin laku minggu ini, lengkap kotak asli dan kabel, baterai 88%',
    sellerReasonEn: 'Want to sell this week, includes original box and cable, battery health 88%',
  },
];

interface UploadedPhoto {
  payload: ImageUploadPayload;
  previewUrl: string;
  captureSource: PhotoCaptureSource;
}

const RECEIPT_STOPWORDS = new Set([
  'air',
  'dan',
  'di',
  'untuk',
  'yang',
  'kg',
  'liter',
  'l',
  'pcs',
  'unit',
  'buah',
  'sak',
  'baru',
  'bekas',
]);

function localizeEvidenceTitle(title: string, lang: Language): string {
  if (lang === 'id') return title;
  if (title === 'Harga di Toko Online') return 'Online Store Listing';
  if (title === 'Transaksi Bukti Bayar') return 'Verified Payment Receipt';
  return title;
}

function localizeEvidenceSource(source: string, lang: Language): string {
  if (lang === 'id') return source;
  if (source === 'Bukti Bayar Asli') return 'Verified Receipt';
  if (source === 'Toko Online') return 'Online Store';
  return source;
}

export const AnalyzerView: React.FC<AnalyzerViewProps> = ({
  isSignedIn,
  userRolePref,
  verifiedReceipts,
  pastAnalyses,
  activeResult,
  activeRecordId,
  activeCheckedChecklistIds,
  archiveError,
  isRetryingArchive,
  activeInputSnapshot,
  reauditSeed,
  onAnalysisComplete,
  onChecklistChange,
  onRetryArchive,
  onSaveGuestResult,
  onStartSparringFromResult,
  onRequireSignIn,
}) => {
  const { lang, t, currency, currencySymbol, exchangeRateNote } = useLanguage();
  const initialDraft = useMemo(() => loadAnalyzerDraft(currency), []);
  const [mode, setMode] = useState<AnalysisMode>(
    userRolePref === 'buyer'
      ? 'buyer'
      : userRolePref === 'seller'
        ? 'seller'
        : initialDraft.mode,
  );
  const [itemName, setItemName] = useState(initialDraft.itemName);
  const [city, setCity] = useState(initialDraft.city);
  const [channelChoice, setChannelChoice] = useState<ChannelOption>(initialDraft.channelChoice);
  const [declaredCondition, setDeclaredCondition] = useState(initialDraft.declaredCondition);
  const [askingPriceText, setAskingPriceText] = useState(initialDraft.askingPriceText);
  const canonicalAskingPriceRpRef = useRef<number>(initialDraft.askingPriceRp || 0);
  const itemNameInputRef = useRef<HTMLInputElement | null>(null);
  const [sellerReason, setSellerReason] = useState(initialDraft.sellerReason);

  const [openGroup1, setOpenGroup1] = useState(true);
  const [openGroup2, setOpenGroup2] = useState(false);
  const [openGroup3, setOpenGroup3] = useState(false);
  const [isFormMinimized, setIsFormMinimized] = useState(false);
  const [activeHelpId, setActiveHelpId] = useState<string | null>(null);

  const [isDetectingLocation, setIsDetectingLocation] = useState(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);

  const channel: SalesChannel = channelOptionToSalesChannel(channelChoice);

  const [priceTagPhoto, setPriceTagPhoto] = useState<UploadedPhoto | null>(null);
  const [conditionPhotos, setConditionPhotos] = useState<UploadedPhoto[]>([]);
  const [tagScanInfo, setTagScanInfo] = useState<string | null>(null);
  const [isDraggingTag, setIsDraggingTag] = useState(false);
  const [isDraggingCondition, setIsDraggingCondition] = useState(false);

  const [isScanningTag, setIsScanningTag] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const [checkedChecklistIds, setCheckedChecklistIds] = useState<string[]>([]);

  const [showCompareBox, setShowCompareBox] = useState(false);
  const [compareInput1, setCompareInput1] = useState('');
  const [compareInput2, setCompareInput2] = useState('');
  const [compareResult, setCompareResult] = useState<ListingComparisonResponse | null>(null);
  const [isComparing, setIsComparing] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);

  const [sellerReplyText, setSellerReplyText] = useState('');
  const [userWalkAwayText, setUserWalkAwayText] = useState('');
  const [dissectPushCount, setDissectPushCount] = useState(0);
  const [dissectPreviousWasNet, setDissectPreviousWasNet] = useState(false);
  const [dissectPreviousNetPrice, setDissectPreviousNetPrice] = useState(0);
  const [dissectInputSnap, setDissectInputSnap] = useState<{
    pushCount: number;
    previousWasNet: boolean;
    previousNetPrice: number;
    sellerReply: string;
  } | null>(null);
  const [dissectResult, setDissectResult] = useState<ReplyDissectResponse | null>(null);
  const [isDissecting, setIsDissecting] = useState(false);
  const [dissectError, setDissectError] = useState<string | null>(null);
  const [copiedDraftKey, setCopiedDraftKey] = useState<string | null>(null);

  const priceTagInputRef = useRef<HTMLInputElement>(null);
  const conditionInputRef = useRef<HTMLInputElement>(null);
  const conditionCameraInputRef = useRef<HTMLInputElement>(null);
  const resultSectionRef = useRef<HTMLElement>(null);
  const analyzeAbortRef = useRef<AbortController | null>(null);
  const dissectAbortRef = useRef<AbortController | null>(null);
  const compareAbortRef = useRef<AbortController | null>(null);
  const lastAuditedContextRef = useRef<{ itemName: string; sellerReason: string } | null>(null);
  const sellerReasonEditedRef = useRef(false);
  const prevCurrencyRef = useRef(currency);

  // Convert typed asking price & walk-away price seamlessly when user switches currency in header/Settings
  useEffect(() => {
    const prevCurr = prevCurrencyRef.current;
    if (prevCurr === currency) return;
    prevCurrencyRef.current = currency;
    setAskingPriceText((prev) => {
      if (!prev.trim()) {
        canonicalAskingPriceRpRef.current = 0;
        return prev;
      }
      const rp =
        canonicalAskingPriceRpRef.current > 0
          ? canonicalAskingPriceRpRef.current
          : parseRupiahInput(prev, prevCurr);
      canonicalAskingPriceRpRef.current = rp;
      return rp > 0 ? formatNumericInput(rp, currency) : '';
    });
    setUserWalkAwayText((prev) => {
      if (!prev.trim()) return prev;
      const rp = parseRupiahInput(prev, prevCurr);
      return rp > 0 ? formatNumericInput(rp, currency) : '';
    });
  }, [currency]);

  // Swap preset sellerReason automatically if user toggles ID/EN right after clicking a preset
  useEffect(() => {
    const trimmed = sellerReason.trim();
    if (!trimmed) return;
    for (const preset of EXAMPLE_SCENARIOS) {
      if (lang === 'en' && trimmed === preset.sellerReasonId) {
        setSellerReason(preset.sellerReasonEn);
        break;
      }
      if (lang === 'id' && trimmed === preset.sellerReasonEn) {
        setSellerReason(preset.sellerReasonId);
        break;
      }
    }
  }, [lang, sellerReason]);

  const toggleHelp = (id: string) => {
    setActiveHelpId((prev) => (prev === id ? null : id));
  };

  useEffect(() => {
    if (!activeHelpId) return;
    const closeOnClick = () => setActiveHelpId(null);
    const closeOnEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveHelpId(null);
    };
    window.addEventListener('click', closeOnClick);
    window.addEventListener('keydown', closeOnEsc);
    return () => {
      window.removeEventListener('click', closeOnClick);
      window.removeEventListener('keydown', closeOnEsc);
    };
  }, [activeHelpId]);

  useEffect(() => {
    try {
      const isCleanEmpty =
        !itemName.trim() && !askingPriceText.trim() && !sellerReason.trim();
      if (isCleanEmpty) {
        window.sessionStorage.removeItem(ANALYZER_DRAFT_KEY);
        window.localStorage.removeItem(ANALYZER_DRAFT_KEY);
        return;
      }
      const canonicalRp = askingPriceText.trim()
        ? canonicalAskingPriceRpRef.current > 0
          ? canonicalAskingPriceRpRef.current
          : parseRupiahInput(askingPriceText, currency)
        : 0;
      const draft: AnalyzerDraft = {
        mode,
        itemName,
        city,
        channelChoice,
        declaredCondition,
        askingPriceText,
        askingPriceRp: canonicalRp,
        currency,
        draftSchemaV2: true,
        sellerReason,
      };
      const serialized = JSON.stringify(draft);
      window.sessionStorage.setItem(ANALYZER_DRAFT_KEY, serialized);
      window.localStorage.setItem(ANALYZER_DRAFT_KEY, serialized);
    } catch {
      // storage unavailable
    }
  }, [mode, itemName, city, channelChoice, declaredCondition, askingPriceText, currency, sellerReason]);

  useEffect(() => {
    if (userRolePref === 'buyer') {
      setMode('buyer');
      if (activeInputSnapshot && activeInputSnapshot.mode !== 'buyer') {
        setIsFormMinimized(false);
      }
    } else if (userRolePref === 'seller') {
      setMode('seller');
      if (activeInputSnapshot && activeInputSnapshot.mode !== 'seller') {
        setIsFormMinimized(false);
      }
    }
  }, [userRolePref, activeInputSnapshot]);

  useEffect(() => {
    if (!reauditSeed) return;
    setMode(userRolePref === 'both' ? reauditSeed.mode : userRolePref);
    setItemName(reauditSeed.itemName);
    canonicalAskingPriceRpRef.current = reauditSeed.askingPrice > 0 ? reauditSeed.askingPrice : 0;
    setAskingPriceText(
      reauditSeed.askingPrice > 0 ? formatNumericInput(reauditSeed.askingPrice, currency) : '',
    );
    setCity(reauditSeed.city || '');
    setChannelChoice(salesChannelToOption(reauditSeed.channel));
    setDeclaredCondition(reauditSeed.declaredCondition || '');
    setSellerReason(reauditSeed.sellerReason || '');
    lastAuditedContextRef.current = {
      itemName: reauditSeed.itemName,
      sellerReason: reauditSeed.sellerReason || '',
    };
    sellerReasonEditedRef.current = false;
    setPriceTagPhoto(null);
    setConditionPhotos([]);
    setTagScanInfo(null);
    setLocationNotice(null);
    setErrorMsg(null);
    setIsFormMinimized(false);
    setOpenGroup1(true);
    setOpenGroup2(false);
    setOpenGroup3(false);
  }, [reauditSeed, userRolePref]);

  useEffect(() => {
    if (!isAnalyzing) {
      setElapsedSec(0);
      return;
    }
    const start = Date.now();
    const timer = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - start) / 1000));
    }, 500);
    return () => window.clearInterval(timer);
  }, [isAnalyzing]);

  useEffect(() => {
    return () => {
      analyzeAbortRef.current?.abort();
      dissectAbortRef.current?.abort();
      compareAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    dissectAbortRef.current?.abort();
    dissectAbortRef.current = null;
    compareAbortRef.current?.abort();
    compareAbortRef.current = null;
    setSellerReplyText('');
    setUserWalkAwayText(
      activeResult && activeResult.negotiationPlan.walkAwayPrice > 0
        ? formatNumericInput(activeResult.negotiationPlan.walkAwayPrice, currency)
        : '',
    );
    setDissectPushCount(0);
    setDissectPreviousWasNet(false);
    setDissectPreviousNetPrice(0);
    setDissectInputSnap(null);
    setDissectResult(null);
    setDissectError(null);
    setIsDissecting(false);
    setCopiedDraftKey(null);
    setShowCompareBox(false);
    setCompareInput1('');
    setCompareInput2('');
    setCompareResult(null);
    setCompareError(null);
    setIsComparing(false);
  }, [activeResult]);

  const handleDetectLocation = () => {
    setLocationNotice(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      const remembered = loadSmartDefaults().city;
      if (!city.trim() && remembered) setCity(remembered);
      setLocationNotice(
        t(
          'Browser tidak mendukung deteksi lokasi. Ketik nama kota secara manual.',
          'Your browser does not support location detection. Please type your city manually.',
        ),
      );
      return;
    }

    setIsDetectingLocation(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
          setIsDetectingLocation(false);
          setLocationNotice(
            t(
              'Gagal membaca lokasi. Silakan ketik nama kota secara manual.',
              'Could not read your location. Please type your city manually.',
            ),
          );
          return;
        }
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 10000);
        try {
          const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
            lat.toFixed(4),
          )}&lon=${encodeURIComponent(lon.toFixed(4))}&zoom=10&accept-language=${lang}`;
          const resp = await fetch(url, {
            method: 'GET',
            headers: { Accept: 'application/json' },
            signal: controller.signal,
          });
          if (!resp.ok) {
            throw new Error('Reverse geocode failed');
          }
          const data = (await resp.json()) as { address?: Record<string, unknown> };
          const detectedCity = normalizeDetectedCity(data.address);
          if (detectedCity) {
            setCity(detectedCity);
            setLocationNotice(
              t(
                `Kota terdeteksi: ${detectedCity}. Tetap bisa diubah manual.`,
                `Detected city: ${detectedCity}. You can still edit it manually.`,
              ),
            );
          } else {
            const remembered = loadSmartDefaults().city;
            if (!city.trim() && remembered) setCity(remembered);
            setLocationNotice(
              t(
                'Nama kota tidak ditemukan. Silakan ketik nama kota secara manual.',
                'City name not found. Please type your city manually.',
              ),
            );
          }
        } catch {
          const remembered = loadSmartDefaults().city;
          if (!city.trim() && remembered) setCity(remembered);
          setLocationNotice(
            t(
              'Gagal mengambil nama kota. Silakan ketik nama kota secara manual.',
              'Failed to look up city name. Please type your city manually.',
            ),
          );
        } finally {
          window.clearTimeout(timer);
          setIsDetectingLocation(false);
        }
      },
      (geoErr) => {
        const remembered = loadSmartDefaults().city;
        if (!city.trim() && remembered) setCity(remembered);
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          setLocationNotice(
            t(
              'Izin lokasi ditolak. Tidak masalah, ketik nama kota secara manual.',
              'Location permission denied. No problem, type your city manually.',
            ),
          );
        } else {
          setLocationNotice(
            t(
              'Deteksi lokasi gagal atau waktu habis. Ketik nama kota secara manual.',
              'Location detection timed out. Please type your city manually.',
            ),
          );
        }
        setIsDetectingLocation(false);
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  };

  const askingPriceNum = askingPriceText.trim()
    ? canonicalAskingPriceRpRef.current > 0
      ? canonicalAskingPriceRpRef.current
      : parseRupiahInput(askingPriceText, currency)
    : 0;

  const matchedReceipts = useMemo(() => {
    const rawTokens = itemName
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 2);
    const meaningfulTokens = rawTokens.filter((w) => !RECEIPT_STOPWORDS.has(w));
    const queryTokens = meaningfulTokens.length > 0 ? meaningfulTokens : rawTokens;
    if (queryTokens.length === 0) return [];
    return verifiedReceipts
      .map((r) => {
        const haystack = `${r.itemName} ${r.category} ${r.city}`.toLowerCase();
        const hits = queryTokens.filter((tkn) => haystack.includes(tkn)).length;
        return { r, hits, score: hits / queryTokens.length };
      })
      .filter((item) => item.hits >= 2 || item.score >= 0.35)
      .sort((a, b) => b.score - a.score || b.hits - a.hits)
      .slice(0, 6)
      .map((item) => item.r);
  }, [itemName, verifiedReceipts]);

  const userHistorySummary = useMemo(() => {
    const closed = pastAnalyses.filter((a) => a.outcomeStatus === 'deal' && a.finalDealPrice > 0);
    if (closed.length === 0) return '';
    const avgDiscount =
      closed.reduce((acc, a) => {
        if (a.askingPrice <= 0) return acc;
        return acc + ((a.askingPrice - a.finalDealPrice) / a.askingPrice) * 100;
      }, 0) / closed.length;
    return lang === 'en'
      ? `User has ${closed.length} past closed deals with an average discount of ${avgDiscount.toFixed(1)}% off the asking price.`
      : `Pengguna memiliki ${closed.length} riwayat deal sukses sebelumnya dengan rata-rata selisih dari harga buka sebesar ${avgDiscount.toFixed(1)}%.`;
  }, [pastAnalyses, lang]);

  const processPriceTagFile = async (file: File) => {
    setErrorMsg(null);
    setTagScanInfo(null);
    try {
      const compressed = await compressImageFile(file);
      setPriceTagPhoto({ ...compressed, captureSource: 'gallery' });
      setIsScanningTag(true);
      const scanned = await postOptionalAuthJson<TagScanResponse>(
        '/api/ai/scan-tag',
        { lang, image: compressed.payload },
        { timeoutMs: 30000 },
      );
      if (scanned.itemName) {
        if (
          lastAuditedContextRef.current &&
          !sellerReasonEditedRef.current &&
          isDifferentProduct(lastAuditedContextRef.current.itemName, scanned.itemName)
        ) {
          setSellerReason('');
          setConditionPhotos([]);
          lastAuditedContextRef.current = null;
        }
        setItemName(scanned.itemName);
      }
      if (scanned.askingPrice > 0) {
        canonicalAskingPriceRpRef.current = scanned.askingPrice;
        setAskingPriceText(formatNumericInput(scanned.askingPrice, currency));
      }
      setTagScanInfo(
        t(
          `Label terbaca (${scanned.confidence}% yakin): ${scanned.itemName || 'Produk terdeteksi'}${scanned.askingPrice > 0 ? ` · ${formatRupiah(scanned.askingPrice)}` : ''}${scanned.detectedStoreOrPlatform ? ` · ${scanned.detectedStoreOrPlatform}` : ''}`,
          `Tag read (${scanned.confidence}% confident): ${scanned.itemName || 'Product detected'}${scanned.askingPrice > 0 ? ` · ${formatRupiah(scanned.askingPrice)}` : ''}${scanned.detectedStoreOrPlatform ? ` · ${scanned.detectedStoreOrPlatform}` : ''}`,
        ),
      );
    } catch (err) {
      if (err instanceof RequestCancelledError) return;
      if (err instanceof AuthRequiredError) {
        onRequireSignIn();
      }
      setErrorMsg(
        err instanceof Error
          ? err.message
          : t('Gagal memproses foto label harga.', 'Failed to process the price tag photo.'),
      );
    } finally {
      setIsScanningTag(false);
      if (priceTagInputRef.current) priceTagInputRef.current.value = '';
    }
  };

  const handlePriceTagUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processPriceTagFile(file);
  };

  const processConditionFiles = async (rawFiles: File[], source: PhotoCaptureSource) => {
    const files = rawFiles.slice(0, 2 - conditionPhotos.length);
    if (files.length === 0) return;
    setErrorMsg(null);
    try {
      const processed = await Promise.all(
        files.map(async (f) => {
          const compressed = await compressImageFile(f);
          return {
            payload: { ...compressed.payload, captureSource: source },
            previewUrl: compressed.previewUrl,
            captureSource: source,
          };
        }),
      );
      setConditionPhotos((prev) => [...prev, ...processed].slice(0, 2));
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : t('Gagal memproses foto kondisi barang.', 'Failed to process item condition photos.'),
      );
    } finally {
      if (conditionInputRef.current) conditionInputRef.current.value = '';
      if (conditionCameraInputRef.current) conditionCameraInputRef.current.value = '';
    }
  };

  const handleConditionPhotoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    source: PhotoCaptureSource,
  ) => {
    await processConditionFiles(Array.from(e.target.files || []), source);
  };

  const cancelRunningAnalysis = () => {
    analyzeAbortRef.current?.abort();
    analyzeAbortRef.current = null;
    setIsAnalyzing(false);
  };

  const executeAnalyze = async () => {
    setErrorMsg(null);

    const trimmedName = itemName.trim();
    if (!trimmedName && !(mode === 'buyer' && priceTagPhoto)) {
      setOpenGroup1(true);
      setErrorMsg(
        mode === 'buyer'
          ? t(
              'Isi nama barang atau unggah foto label harga terlebih dahulu.',
              'Enter the item name or upload a price tag photo first.',
            )
          : t(
              'Isi nama barang yang mau Anda jual terlebih dahulu.',
              'Enter the name of the item you want to sell first.',
            ),
      );
      return;
    }

    if (mode === 'buyer' && askingPriceText.trim() === '' && !priceTagPhoto) {
      setOpenGroup1(true);
      setErrorMsg(
        t(
          `Isi harga yang ditawarkan penjual (${currencySymbol}) terlebih dahulu.`,
          `Enter the seller’s asking price (${currencySymbol}) first.`,
        ),
      );
      return;
    }

    if (askingPriceText.trim() !== '' && askingPriceNum <= 0) {
      setOpenGroup1(true);
      setErrorMsg(
        t(
          `Harga harus berupa angka lebih dari ${formatRupiah(0)}, atau kosongkan jika ingin melihat perkiraan pasar.`,
          `Price must be a number greater than ${formatRupiah(0)}, or leave blank to estimate from market listings.`,
        ),
      );
      return;
    }

    if (!declaredCondition) {
      setOpenGroup3(true);
      setErrorMsg(
        mode === 'buyer'
          ? t(
              'Pilih kondisi barang menurut penjual di bagian 3 (Konteks penjual) terlebih dahulu.',
              'Select the seller’s stated item condition in section 3 (Seller context) first.',
            )
          : t(
              'Pilih kondisi barang Anda di bagian 3 (Konteks barang) terlebih dahulu.',
              'Select your item’s condition in section 3 (Item context) first.',
            ),
      );
      return;
    }

    const rememberedCity = loadSmartDefaults().city;
    const resolvedCity = city.trim() || rememberedCity || 'Indonesia';

    const effectivePhotoSource: PhotoCaptureSource =
      conditionPhotos.length === 0
        ? 'none'
        : conditionPhotos.every((p) => p.captureSource === 'camera')
          ? 'camera'
          : 'gallery';

    let effectiveSellerReason = sellerReason.trim();
    if (
      lastAuditedContextRef.current &&
      !sellerReasonEditedRef.current &&
      isDifferentProduct(lastAuditedContextRef.current.itemName, trimmedName) &&
      effectiveSellerReason === lastAuditedContextRef.current.sellerReason.trim()
    ) {
      effectiveSellerReason = '';
      setSellerReason('');
    }

    dissectAbortRef.current?.abort();
    dissectAbortRef.current = null;
    compareAbortRef.current?.abort();
    compareAbortRef.current = null;
    setSellerReplyText('');
    setDissectResult(null);
    setDissectError(null);
    setCompareResult(null);
    setCompareError(null);

    analyzeAbortRef.current?.abort();
    const controller = new AbortController();
    analyzeAbortRef.current = controller;

    setIsAnalyzing(true);
    try {
      const parsed = await postOptionalAuthJson<AnalyzeResponse>(
        '/api/ai/analyze',
        {
          lang,
          mode,
          itemName: trimmedName,
          category: '',
          city: resolvedCity,
          channel,
          channelChoice,
          declaredCondition,
          sellerReason: effectiveSellerReason,
          askingPrice: askingPriceNum,
          priceTagImage: mode === 'buyer' ? priceTagPhoto?.payload || null : null,
          itemConditionImages: conditionPhotos.map((p) => p.payload),
          photoSource: effectivePhotoSource,
          verifiedReceipts: matchedReceipts.map((r) => ({
            id: r.id,
            itemName: r.itemName,
            finalPrice: r.finalPrice,
            city: r.city,
            channel: r.channel,
            merchantOrPlatform: r.merchantOrPlatform,
            condition: r.condition,
            transactionDate: r.transactionDate,
            verificationConfidence: r.verificationConfidence,
            verificationSignature: r.verificationSignature,
          })),
          userHistoryContext: userHistorySummary,
        },
        { signal: controller.signal, timeoutMs: 65000 },
      );
      const resolvedName = parsed.normalizedItemName || trimmedName;
      if (!trimmedName && parsed.normalizedItemName) {
        setItemName(parsed.normalizedItemName);
      }
      if (askingPriceNum === 0 && parsed.detectedAskingPrice > 0) {
        canonicalAskingPriceRpRef.current = parsed.detectedAskingPrice;
        setAskingPriceText(formatNumericInput(parsed.detectedAskingPrice, currency));
      }
      lastAuditedContextRef.current = {
        itemName: resolvedName,
        sellerReason: effectiveSellerReason,
      };
      sellerReasonEditedRef.current = false;

      saveSmartDefaults({
        channelChoice,
        declaredCondition,
        city: city.trim() || rememberedCity,
      });
      await onAnalysisComplete(
        {
          mode,
          itemName: resolvedName,
          category: parsed.category || (lang === 'en' ? 'Other' : 'Lainnya'),
          city: resolvedCity,
          channel,
          channelChoice,
          channelLabelText: channelOptionLabel(channelChoice, channel, lang),
          declaredCondition,
          sellerReason: effectiveSellerReason,
          askingPrice: parsed.detectedAskingPrice || askingPriceNum,
        },
        parsed,
        parsed.coverageRejection ? { skipArchive: true } : undefined,
      );
      if (parsed.coverageRejection) {
        setIsFormMinimized(false);
        setOpenGroup1(true);
      } else {
        setIsFormMinimized(true);
      }
      window.setTimeout(() => {
        const el = resultSectionRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        if (window.innerWidth < 768 || rect.top < 56 || rect.top > window.innerHeight * 0.45) {
          el.scrollIntoView({
            behavior: prefersReducedMotion() ? 'auto' : 'smooth',
            block: 'start',
          });
        }
      }, 120);
    } catch (err) {
      if (err instanceof RequestCancelledError) {
        return;
      }
      if (err instanceof AuthRequiredError) {
        onRequireSignIn();
      }
      setErrorMsg(
        err instanceof Error
          ? err.message
          : t(
              'Terjadi kesalahan saat menganalisis harga.',
              'An error occurred while checking the price.',
            ),
      );
    } finally {
      if (analyzeAbortRef.current === controller) {
        analyzeAbortRef.current = null;
      }
      setIsAnalyzing(false);
    }
  };

  const handleAnalyzeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await executeAnalyze();
  };

  const loadInstantOfflineDemo = async () => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const demoEvidence = [
      {
        title: 'Semen Tiga Roda 50 kg - TB Mitra Bangunan',
        source: 'Tokopedia',
        price: 63000,
        date: todayIso,
        url: 'https://www.tokopedia.com/mitrabangunan/semen-tiga-roda-50kg',
        evidenceType: 'web_listing' as const,
      },
      {
        title: 'Semen Tiga Roda 50kg Asli - Pratama Bangunan',
        source: 'Tokopedia',
        price: 66000,
        date: todayIso,
        url: 'https://www.tokopedia.com/pratamabangunan/semen-tiga-roda-50kg',
        evidenceType: 'web_listing' as const,
      },
      {
        title: 'Semen Tiga Roda 50 Kg PCC - Depo Material Jaya',
        source: 'Tokopedia',
        price: 69000,
        date: todayIso,
        url: 'https://www.tokopedia.com/depomaterialjaya/semen-tiga-roda-50kg-pcc',
        evidenceType: 'web_listing' as const,
      },
      {
        title: 'Semen Tiga Roda 50kg - Toko Material Sentosa',
        source: 'Shopee',
        price: 76000,
        date: todayIso,
        url: 'https://shopee.co.id/Semen-Tiga-Roda-50kg-i.100231.991201',
        evidenceType: 'web_listing' as const,
      },
      {
        title: 'Semen Tiga Roda 50 kg - Official Store',
        source: 'Tokopedia',
        price: 80000,
        date: todayIso,
        url: 'https://www.tokopedia.com/tigarodaofficial/semen-tiga-roda-50-kg',
        evidenceType: 'web_listing' as const,
      },
    ];
    const demoInput = {
      mode: 'buyer' as AnalysisMode,
      itemName: 'Semen Tiga Roda 50 kg',
      category: 'Bahan Bangunan & Konstruksi',
      city: 'Banjarbaru',
      channel: 'offline' as SalesChannel,
      declaredCondition: 'Baru Tersegel',
      sellerReason: '',
      askingPrice: 75000,
    };
    const det = computeDeterministicAudit({
      ...demoInput,
      lang,
      currency,
      todayIso,
      photoSource: 'none',
      photoInspected: false,
      visualConditionGrade: '',
      visualConditionAdjustmentPct: 0,
      visualConditionFindings: '',
      sellerClaimAssessment: 'neutral',
      sellerClaimReasonNote: '',
      fallbackFairMin: 63000,
      fallbackFairMedian: 69000,
      fallbackFairMax: 80000,
      validPriceEvidence: demoEvidence,
      references: [],
      combinedEvidence: demoEvidence,
      groundingQueryCount: 5,
    });
    setMode(demoInput.mode);
    setItemName(demoInput.itemName);
    setCity(demoInput.city);
    setChannelChoice('offline_store');
    setDeclaredCondition(demoInput.declaredCondition);
    canonicalAskingPriceRpRef.current = demoInput.askingPrice;
    setAskingPriceText(formatNumericInput(demoInput.askingPrice, currency));
    setSellerReason('');
    setLocationNotice(null);
    setErrorMsg(null);
    saveSmartDefaults({
      channelChoice: 'offline_store',
      declaredCondition: demoInput.declaredCondition,
      city: demoInput.city,
    });
    await onAnalysisComplete(
      {
        ...demoInput,
        channelChoice: 'offline_store',
        channelLabelText: channelOptionLabel('offline_store', 'offline', lang),
      },
      {
        normalizedItemName: demoInput.itemName,
        category: demoInput.category,
        detectedAskingPrice: demoInput.askingPrice,
        fairMin: det.fairMin,
        fairMedian: det.fairMedian,
        fairMax: det.fairMax,
        verdictCode: det.verdictCode,
        verdictSummary: det.verdictSummary,
        confidenceScore: det.confidenceScore,
        confidenceExplanation: det.confidenceExplanation,
        confidenceBreakdown: det.confidenceBreakdown,
        hasVerifiedPrices: det.hasVerifiedPrices,
        conditionAudit: {
          grade: det.conditionGrade,
          adjustmentPct: det.conditionAdjustmentPct,
          findings: det.conditionFindings,
          photoInspected: false,
          photoSource: 'none',
        },
        factors: det.factors,
        evidence: demoEvidence,
        negotiationPlan: det.negotiationPlan,
        verifiedReceiptCount: 0,
        groundingQueryCount: 5,
        validPriceSourceCount: demoEvidence.length,
        scamAlert: det.scamAlert,
        inspectionExtras: [],
        cached: true,
      },
      { skipArchive: true },
    );
    lastAuditedContextRef.current = {
      itemName: demoInput.itemName,
      sellerReason: '',
    };
    sellerReasonEditedRef.current = false;
    setIsFormMinimized(true);
    window.setTimeout(() => {
      const el = resultSectionRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (window.innerWidth < 768 || rect.top < 56 || rect.top > window.innerHeight * 0.45) {
        el.scrollIntoView({
          behavior: prefersReducedMotion() ? 'auto' : 'smooth',
          block: 'start',
        });
      }
    }, 120);
  };

  const applyPreset = (preset: (typeof EXAMPLE_SCENARIOS)[number]) => {
    const presetReason = lang === 'en' ? preset.sellerReasonEn : preset.sellerReasonId;
    setMode(preset.mode);
    setItemName(preset.itemName);
    setCity(preset.city);
    setChannelChoice(preset.channelChoice);
    setDeclaredCondition(preset.declaredCondition);
    canonicalAskingPriceRpRef.current = preset.askingPrice > 0 ? preset.askingPrice : 0;
    setAskingPriceText(formatNumericInput(preset.askingPrice, currency));
    setSellerReason(presetReason);
    lastAuditedContextRef.current = {
      itemName: preset.itemName,
      sellerReason: presetReason,
    };
    sellerReasonEditedRef.current = false;
    setPriceTagPhoto(null);
    setConditionPhotos([]);
    setTagScanInfo(null);
    setLocationNotice(null);
    setOpenGroup1(true);
    setErrorMsg(null);
  };

  const resetForm = () => {
    const smart = loadSmartDefaults();
    setItemName('');
    canonicalAskingPriceRpRef.current = 0;
    setAskingPriceText('');
    setCity(smart.city);
    setChannelChoice(smart.channelChoice);
    setDeclaredCondition(smart.declaredCondition);
    setSellerReason('');
    lastAuditedContextRef.current = null;
    sellerReasonEditedRef.current = false;
    setPriceTagPhoto(null);
    setConditionPhotos([]);
    setTagScanInfo(null);
    setLocationNotice(null);
    setErrorMsg(null);
    setOpenGroup1(true);
    setOpenGroup2(false);
    setOpenGroup3(false);
    try {
      window.sessionStorage.removeItem(ANALYZER_DRAFT_KEY);
      window.localStorage.removeItem(ANALYZER_DRAFT_KEY);
    } catch {
      // ignore
    }
  };

  const copyScript = async (text: string, idx: number) => {
    const ok = await copyTextReliable(text);
    if (ok) {
      setCopiedIdx(idx);
      window.setTimeout(() => setCopiedIdx(null), 1800);
    }
  };

  const copyDraftText = async (key: string, text: string) => {
    const ok = await copyTextReliable(text);
    if (ok) {
      setCopiedDraftKey(key);
      window.setTimeout(() => {
        setCopiedDraftKey((prev) => (prev === key ? null : prev));
      }, 1800);
    }
  };

  const resetDissectCounter = () => {
    dissectAbortRef.current?.abort();
    dissectAbortRef.current = null;
    setDissectPushCount(0);
    setDissectPreviousWasNet(false);
    setDissectPreviousNetPrice(0);
    setDissectInputSnap(null);
    setDissectResult(null);
    setDissectError(null);
    setCopiedDraftKey(null);
  };

  const resultMode: AnalysisMode = activeInputSnapshot?.mode || mode;
  const resultAskingPrice =
    activeResult?.detectedAskingPrice || activeInputSnapshot?.askingPrice || askingPriceNum;
  const effectiveChannelChoice: ChannelOption =
    activeInputSnapshot?.channelChoice ||
    (activeInputSnapshot?.channel === 'marketplace'
      ? 'marketplace'
      : activeInputSnapshot?.channel === 'online'
        ? 'online'
        : channelChoice);
  const displayChannelLabel = channelOptionLabel(
    effectiveChannelChoice,
    activeInputSnapshot?.channel || channel,
    lang,
  );
  const effectiveWalkAwayNum = parseRupiahInput(userWalkAwayText, currency);
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const { validPriceEvidence, references: referenceEvidence } = useMemo(
    () =>
      splitEvidenceLists(
        activeResult?.evidence || [],
        activeResult?.normalizedItemName || itemName,
        resultAskingPrice,
      ),
    [activeResult?.evidence, activeResult?.normalizedItemName, itemName, resultAskingPrice],
  );

  // Live re-localization of activeResult prose when user toggles ID | EN or currency in header
  // Preserves exact locked numbers (fairMin, fairMedian, fairMax, verdictCode, openingPrice, targetPrice, walkAwayPrice)
  const localizedResult = useMemo<AnalyzeResponse | null>(() => {
    if (!activeResult) return null;
    if (activeResult.coverageRejection) {
      const localizedRej = localizeCoverageRejection(activeResult.coverageRejection, lang);
      return {
        ...activeResult,
        category: localizedRej.categoryLabel,
        verdictSummary: localizedRej.reason,
        confidenceExplanation: localizedRej.reason,
        coverageRejection: localizedRej,
        coverageWarnings: [],
      };
    }
    const existingClaimFactor = activeResult.factors?.[4];
    const inferredClaimAssessment: 'justified' | 'unverified' | 'neutral' =
      existingClaimFactor && existingClaimFactor.impactPct > 0
        ? 'justified'
        : existingClaimFactor &&
            /(belum terbukti|tidak didukung|not backed|not supported)/i.test(
              existingClaimFactor.rationale || '',
            )
          ? 'unverified'
          : 'neutral';
    const extractedClaimNote = (() => {
      const rawRat = (existingClaimFactor?.rationale || '').trim();
      const colonIdx = rawRat.indexOf(':');
      if (colonIdx !== -1 && colonIdx < rawRat.length - 2) {
        return rawRat.slice(colonIdx + 1).trim();
      }
      return '';
    })();
    const effectiveSellerReason =
      activeInputSnapshot?.sellerReason ||
      sellerReason ||
      (inferredClaimAssessment === 'justified' ? 'garansi resmi' : '');

    const det = computeDeterministicAudit({
      lang,
      currency,
      mode: resultMode,
      itemName: activeResult.normalizedItemName,
      category: activeResult.category,
      city: activeInputSnapshot?.city || city || 'Indonesia',
      declaredCondition: activeInputSnapshot?.declaredCondition || declaredCondition,
      sellerReason: effectiveSellerReason,
      askingPrice: resultAskingPrice,
      todayIso,
      photoSource: activeResult.conditionAudit.photoSource || 'none',
      photoInspected: false,
      visualConditionGrade: '',
      visualConditionAdjustmentPct: activeResult.conditionAudit.adjustmentPct,
      visualConditionFindings: '',
      sellerClaimAssessment: inferredClaimAssessment,
      sellerClaimReasonNote: extractedClaimNote,
      fallbackFairMin: activeResult.fairMin,
      fallbackFairMedian: activeResult.fairMedian,
      fallbackFairMax: activeResult.fairMax,
      validPriceEvidence,
      references: referenceEvidence,
      combinedEvidence: activeResult.evidence,
      groundingQueryCount: activeResult.groundingQueryCount || validPriceEvidence.length,
      channelChoice: effectiveChannelChoice,
      pihpsInfo: activeResult.pihpsInfo,
    });
    const effectiveDeclaredCond = activeInputSnapshot?.declaredCondition || declaredCondition;
    const pairedExtras = buildPairedInspectionExtras({
      itemName: activeResult.normalizedItemName,
      category: activeResult.category,
      declaredCondition: effectiveDeclaredCond,
      aiExtras: activeResult.inspectionExtras,
      aiExtrasId: activeResult.inspectionExtrasId,
      aiExtrasEn: activeResult.inspectionExtrasEn,
    });
    const inspectionExtrasId = pairedExtras.map((p) => p.idText);
    const inspectionExtrasEn = pairedExtras.map((p) => p.enText);
    const validWebListingsCount = validPriceEvidence.filter(
      (e) => e.evidenceType === 'web_listing',
    ).length;
    const syncedConfidenceScore = activeResult.pihpsInfo
      ? det.confidenceBreakdown.totalScore
      : validWebListingsCount <= 1
        ? Math.min(activeResult.confidenceScore, det.confidenceBreakdown.totalScore)
        : det.confidenceBreakdown.totalScore;
    const localizedClusterNote = activeResult.variantClusterInfo
      ? formatVariantClusterNote(
          activeResult.variantClusterInfo,
          activeResult.normalizedItemName,
          resultAskingPrice,
          lang,
          currency,
        )
      : activeResult.variantClusterNote || '';

    return {
      ...activeResult,
      // Keep exact locked numbers unchanged across ID/EN and currencies
      fairMin: activeResult.fairMin,
      fairMedian: activeResult.fairMedian,
      fairMax: activeResult.fairMax,
      confidenceScore: syncedConfidenceScore,
      verdictCode: activeResult.verdictCode,
      verdictEdgeCode: det.verdictEdgeCode ?? activeResult.verdictEdgeCode ?? null,
      // Use deterministic localized prose for active UI language and currency
      verdictSummary: scrubProsePriceFormats(det.verdictSummary, currency),
      confidenceExplanation: scrubProsePriceFormats(det.confidenceExplanation, currency),
      confidenceBreakdown: {
        ...det.confidenceBreakdown,
        totalScore: syncedConfidenceScore,
        label: confidenceLabelText(syncedConfidenceScore, lang),
      },
      conditionAudit: {
        ...activeResult.conditionAudit,
        grade: det.conditionGrade,
        findings: scrubProsePriceFormats(det.conditionFindings, currency),
      },
      factors: det.factors.map((f, idx) => ({
        ...f,
        impactPct:
          idx === 4 && existingClaimFactor ? existingClaimFactor.impactPct : f.impactPct,
        impactAmount:
          idx === 4 && existingClaimFactor ? existingClaimFactor.impactAmount : f.impactAmount,
        rationale: scrubProsePriceFormats(f.rationale, currency),
      })),
      negotiationPlan: {
        openingPrice: activeResult.negotiationPlan.openingPrice,
        targetPrice: activeResult.negotiationPlan.targetPrice,
        walkAwayPrice: activeResult.negotiationPlan.walkAwayPrice,
        scripts: det.negotiationPlan.scripts.map((s) => ({
          ...s,
          message: scrubProsePriceFormats(s.message, currency),
        })),
      },
      scamAlert: (() => {
        const evaluated = evaluateScamAlert(
          resultMode,
          resultAskingPrice,
          activeResult.fairMin,
          activeResult.fairMedian,
          lang,
          activeResult.verdictCode,
          validPriceEvidence.length > 0 || Boolean(activeResult.pihpsInfo),
        );
        return {
          ...evaluated,
          explanation: scrubProsePriceFormats(evaluated.explanation, currency),
        };
      })(),
      inspectionExtrasId,
      inspectionExtrasEn,
      inspectionExtras: lang === 'en' ? inspectionExtrasEn : inspectionExtrasId,
      variantClusterNote: localizedClusterNote,
      conditionMixNote: det.conditionMixNote,
      pricingMethodNote: det.pricingMethodNote,
      regionalScopeNote: det.regionalScopeNote,
      pihpsInfo: activeResult.pihpsInfo,
      coverageWarnings:
        activeResult.coverageWarnings && activeResult.coverageWarnings.length > 0
          ? localizeCoverageWarnings(activeResult.coverageWarnings, lang)
          : buildCoverageWarnings({
              itemName: activeResult.normalizedItemName,
              declaredCondition: effectiveDeclaredCond,
              validPriceSourceCount: validPriceEvidence.length,
              hasPihpsBenchmark: Boolean(activeResult.pihpsInfo),
              lang,
            }),
    };
  }, [
    activeResult,
    lang,
    currency,
    resultMode,
    activeInputSnapshot,
    effectiveChannelChoice,
    city,
    declaredCondition,
    sellerReason,
    resultAskingPrice,
    todayIso,
    validPriceEvidence,
    referenceEvidence,
  ]);

  const hasVerifiedPrices = useMemo(() => {
    if (!localizedResult) return false;
    return localizedResult.hasVerifiedPrices ?? validPriceEvidence.length > 0;
  }, [localizedResult, validPriceEvidence.length]);

  const confidenceBreakdown = useMemo(() => {
    if (!localizedResult) return null;
    if (localizedResult.confidenceBreakdown) return localizedResult.confidenceBreakdown;
    const webOnly = validPriceEvidence.filter((e) => e.evidenceType === 'web_listing');
    return computeConfidenceBreakdown({
      lang,
      validWebListings: webOnly,
      verifiedReceiptCount: localizedResult.verifiedReceiptCount,
      askingPrice: resultAskingPrice,
      fairMin: hasVerifiedPrices ? localizedResult.fairMin : 0,
      fairMax: hasVerifiedPrices ? localizedResult.fairMax : 0,
      todayIso,
    });
  }, [localizedResult, lang, validPriceEvidence, resultAskingPrice, hasVerifiedPrices, todayIso]);

  const effectiveConfidenceScore =
    localizedResult?.confidenceScore ?? confidenceBreakdown?.totalScore ?? 0;
  const effectiveConfidenceLabel = confidenceLabelText(effectiveConfidenceScore, lang);

  // Live re-localization of dissectResult protocol fields when user toggles ID | EN or currency
  // Uses dissectInputSnap (the exact pre-request snapshot that produced dissectResult) so post-request state mutations never bump 1st net to 2nd net!
  const localizedDissectResult = useMemo<ReplyDissectResponse | null>(() => {
    if (!dissectResult || !localizedResult) return dissectResult;
    const snapPushCount = dissectInputSnap
      ? dissectInputSnap.pushCount
      : Math.max(0, dissectResult.pushCount - 1);
    const snapPrevWasNet = dissectInputSnap ? dissectInputSnap.previousWasNet : false;
    const snapPrevNetPrice = dissectInputSnap ? dissectInputSnap.previousNetPrice : 0;
    const snapSellerReply = dissectInputSnap ? dissectInputSnap.sellerReply : sellerReplyText;

    const reEval = evaluateNetProtocol({
      lang,
      currency,
      mode: resultMode,
      itemName: localizedResult.normalizedItemName,
      channel: activeInputSnapshot?.channel || channel,
      channelLabelText: displayChannelLabel,
      sellerReason: activeInputSnapshot?.sellerReason || sellerReason,
      askingPrice: resultAskingPrice,
      fairMin: localizedResult.fairMin,
      fairMedian: localizedResult.fairMedian,
      fairMax: localizedResult.fairMax,
      confidenceScore: effectiveConfidenceScore,
      hasVerifiedPrices,
      walkAwayPrice: effectiveWalkAwayNum,
      sellerReply: snapSellerReply,
      pushCount: snapPushCount,
      previousWasNet: snapPrevWasNet,
      previousNetPrice: snapPrevNetPrice,
    });
    return {
      ...dissectResult,
      ...reEval,
      whatSellerMeans: scrubProsePriceFormats(dissectResult.whatSellerMeans, currency),
      isReasonValid: scrubProsePriceFormats(dissectResult.isReasonValid, currency),
      netClaimAssessment:
        reEval.netClaimAssessment || dissectResult.netClaimAssessment
          ? scrubProsePriceFormats(
              reEval.netClaimAssessment || dissectResult.netClaimAssessment || '',
              currency,
            )
          : null,
      suggestedReply: scrubProsePriceFormats(dissectResult.suggestedReply, currency),
      politeTestDrafts: reEval.politeTestDrafts.map((d) => ({
        ...d,
        message: scrubProsePriceFormats(d.message, currency),
      })),
      finalOptions: reEval.finalOptions.map((o) => ({
        ...o,
        message: scrubProsePriceFormats(o.message, currency),
        note: scrubProsePriceFormats(o.note, currency),
      })),
      pushCount: dissectResult.pushCount,
      isPushLocked: dissectResult.isPushLocked,
    };
  }, [
    dissectResult,
    dissectInputSnap,
    localizedResult,
    lang,
    currency,
    resultMode,
    activeInputSnapshot,
    channel,
    displayChannelLabel,
    sellerReason,
    resultAskingPrice,
    effectiveConfidenceScore,
    hasVerifiedPrices,
    effectiveWalkAwayNum,
    sellerReplyText,
  ]);

  const handleDissectReply = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setDissectError(null);

    const trimmedReply = sellerReplyText.trim();
    if (!trimmedReply) {
      setDissectError(
        t('Tempel dulu balasan penjualnya.', 'Paste the seller’s reply first.'),
      );
      return;
    }

    if (!localizedResult) return;

    const requestSnap = {
      pushCount: dissectPushCount,
      previousWasNet: dissectPreviousWasNet,
      previousNetPrice: dissectPreviousNetPrice,
      sellerReply: trimmedReply,
    };

    dissectAbortRef.current?.abort();
    const controller = new AbortController();
    dissectAbortRef.current = controller;

    setIsDissecting(true);
    try {
      const dissected = await postOptionalAuthJson<ReplyDissectResponse>(
        '/api/ai/dissect-reply',
        {
          lang,
          currency,
          mode: resultMode,
          itemName: localizedResult.normalizedItemName,
          city: activeInputSnapshot?.city || city || 'Indonesia',
          channel: activeInputSnapshot?.channel || channel,
          channelLabelText: displayChannelLabel,
          sellerReason: activeInputSnapshot?.sellerReason || sellerReason,
          askingPrice: resultAskingPrice,
          fairMin: localizedResult.fairMin,
          fairMedian: localizedResult.fairMedian,
          fairMax: localizedResult.fairMax,
          confidenceScore: effectiveConfidenceScore,
          hasVerifiedPrices,
          openingPrice: localizedResult.negotiationPlan.openingPrice,
          targetPrice: localizedResult.negotiationPlan.targetPrice,
          walkAwayPrice: effectiveWalkAwayNum,
          sellerReply: trimmedReply,
          pushCount: requestSnap.pushCount,
          previousWasNet: requestSnap.previousWasNet,
          previousNetPrice: requestSnap.previousNetPrice,
        },
        { signal: controller.signal, timeoutMs: 35000 },
      );
      setDissectInputSnap(requestSnap);
      setDissectResult(dissected);
      setDissectPushCount(dissected.pushCount);
      if (dissected.netClaimKind !== 'none') {
        setDissectPreviousWasNet(true);
      }
      if (dissected.verification && dissected.verification.detectedNetPrice > 0) {
        setDissectPreviousNetPrice(dissected.verification.detectedNetPrice);
      }
      setCopiedDraftKey(null);
    } catch (err) {
      if (err instanceof RequestCancelledError) return;
      if (err instanceof AuthRequiredError) {
        onRequireSignIn();
      }
      setDissectError(
        err instanceof Error
          ? err.message
          : t(
              'Gagal membedah balasan penjual. Coba lagi.',
              'Failed to analyze the seller’s reply. Please try again.',
            ),
      );
    } finally {
      if (dissectAbortRef.current === controller) {
        dissectAbortRef.current = null;
      }
      setIsDissecting(false);
    }
  };

  const inspectionChecklist = useMemo(() => {
    if (!localizedResult) return null;
    return buildHybridInspectionChecklist({
      lang,
      itemName: localizedResult.normalizedItemName,
      category: localizedResult.category,
      declaredCondition: activeInputSnapshot?.declaredCondition || declaredCondition,
      aiExtras: localizedResult.inspectionExtras,
      aiExtrasId: localizedResult.inspectionExtrasId,
      aiExtrasEn: localizedResult.inspectionExtrasEn,
      sellerTexts: [
        activeInputSnapshot?.sellerReason || sellerReason,
        sellerReplyText,
        localizedDissectResult?.whatSellerMeans || '',
      ],
    });
  }, [
    localizedResult,
    lang,
    activeInputSnapshot?.declaredCondition,
    declaredCondition,
    activeInputSnapshot?.sellerReason,
    sellerReason,
    sellerReplyText,
    localizedDissectResult?.whatSellerMeans,
  ]);

  const checklistFallbackKey = useMemo(
    () =>
      localizedResult
        ? buildChecklistFallbackKey(localizedResult.normalizedItemName, resultAskingPrice)
        : '',
    [localizedResult, resultAskingPrice],
  );

  useEffect(() => {
    if (!activeResult) {
      setCheckedChecklistIds([]);
      return;
    }
    const itemNameForCheck = activeResult.normalizedItemName;
    const categoryForCheck = activeResult.category;

    const rawRecord = activeRecordId
      ? loadChecklistSnapshot(activeRecordId)
      : { checkedIds: [], aiExtras: [], aiExtrasId: [], aiExtrasEn: [] };
    const recordMatches = isSnapshotForSameItem(
      rawRecord.itemName,
      itemNameForCheck,
      categoryForCheck,
    );
    const fromRecord = recordMatches
      ? rawRecord
      : { checkedIds: [], aiExtras: [], aiExtrasId: [], aiExtrasEn: [] };

    const rawFallback = checklistFallbackKey
      ? loadChecklistSnapshot(checklistFallbackKey)
      : { checkedIds: [], aiExtras: [], aiExtrasId: [], aiExtrasEn: [] };
    const fallbackMatches = isSnapshotForSameItem(
      rawFallback.itemName,
      itemNameForCheck,
      categoryForCheck,
    );
    const fromFallback = fallbackMatches
      ? rawFallback
      : { checkedIds: [], aiExtras: [], aiExtrasId: [], aiExtrasEn: [] };

    const mergedChecked = Array.from(
      new Set([
        ...(Array.isArray(activeCheckedChecklistIds) ? activeCheckedChecklistIds : []),
        ...fromRecord.checkedIds,
        ...fromFallback.checkedIds,
      ]),
    );

    const pairedExtras = buildPairedInspectionExtras({
      itemName: itemNameForCheck,
      category: categoryForCheck,
      declaredCondition: activeInputSnapshot?.declaredCondition || declaredCondition,
      aiExtras:
        Array.isArray(activeResult.inspectionExtras) && activeResult.inspectionExtras.length > 0
          ? activeResult.inspectionExtras
          : fromRecord.aiExtras.length > 0
            ? fromRecord.aiExtras
            : fromFallback.aiExtras,
      aiExtrasId:
        activeResult.inspectionExtrasId ||
        (fromRecord.aiExtrasId && fromRecord.aiExtrasId.length > 0
          ? fromRecord.aiExtrasId
          : fromFallback.aiExtrasId),
      aiExtrasEn:
        activeResult.inspectionExtrasEn ||
        (fromRecord.aiExtrasEn && fromRecord.aiExtrasEn.length > 0
          ? fromRecord.aiExtrasEn
          : fromFallback.aiExtrasEn),
    });
    const resolvedExtrasId = pairedExtras.map((p) => p.idText);
    const resolvedExtrasEn = pairedExtras.map((p) => p.enText);
    const resolvedExtras = lang === 'en' ? resolvedExtrasEn : resolvedExtrasId;

    setCheckedChecklistIds(mergedChecked);

    if (mergedChecked.length > 0 || resolvedExtras.length > 0) {
      if (activeRecordId) {
        saveChecklistSnapshot(activeRecordId, {
          itemName: itemNameForCheck,
          checkedIds: mergedChecked,
          aiExtras: resolvedExtras,
          aiExtrasId: resolvedExtrasId,
          aiExtrasEn: resolvedExtrasEn,
        });
      }
      if (checklistFallbackKey) {
        saveChecklistSnapshot(checklistFallbackKey, {
          itemName: itemNameForCheck,
          checkedIds: mergedChecked,
          aiExtras: resolvedExtras,
          aiExtrasId: resolvedExtrasId,
          aiExtrasEn: resolvedExtrasEn,
        });
      }
    }
  }, [
    activeResult,
    activeRecordId,
    activeCheckedChecklistIds,
    checklistFallbackKey,
    lang,
    activeInputSnapshot?.declaredCondition,
    declaredCondition,
  ]);

  const toggleChecklistItem = (itemId: string) => {
    setCheckedChecklistIds((prev) => {
      const exists = prev.includes(itemId);
      const next = exists ? prev.filter((id) => id !== itemId) : [...prev, itemId];
      const itemNameForCheck = activeResult?.normalizedItemName;
      const pairedExtras = activeResult
        ? buildPairedInspectionExtras({
            itemName: activeResult.normalizedItemName,
            category: activeResult.category,
            declaredCondition: activeInputSnapshot?.declaredCondition || declaredCondition,
            aiExtras: activeResult.inspectionExtras,
            aiExtrasId: activeResult.inspectionExtrasId,
            aiExtrasEn: activeResult.inspectionExtrasEn,
          })
        : [];
      const extrasId = pairedExtras.map((p) => p.idText);
      const extrasEn = pairedExtras.map((p) => p.enText);
      const currentExtras = activeResult ? (lang === 'en' ? extrasEn : extrasId) : undefined;
      if (activeRecordId) {
        saveCheckedChecklistIds(
          activeRecordId,
          next,
          currentExtras,
          itemNameForCheck,
          extrasId,
          extrasEn,
        );
        onChecklistChange?.(activeRecordId, next, extrasId, extrasEn);
      }
      if (checklistFallbackKey) {
        saveCheckedChecklistIds(
          checklistFallbackKey,
          next,
          currentExtras,
          itemNameForCheck,
          extrasId,
          extrasEn,
        );
      }
      return next;
    });
  };

  const effectiveVerdictCode = useMemo(() => {
    if (!localizedResult) return 'fair' as const;
    return computeDeterministicVerdictCode(
      resultMode,
      resultAskingPrice,
      localizedResult.fairMin,
      localizedResult.fairMedian,
      localizedResult.fairMax,
    );
  }, [localizedResult, resultMode, resultAskingPrice]);

  const deviationPct = useMemo(
    () =>
      localizedResult && hasVerifiedPrices
        ? computeDeviationPct(resultAskingPrice, localizedResult.fairMedian)
        : null,
    [localizedResult, hasVerifiedPrices, resultAskingPrice],
  );

  const handleCompareListings = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setCompareError(null);
    if (!localizedResult) return;

    const competitors = [compareInput1.trim(), compareInput2.trim()].filter((s) => s.length > 0);
    if (competitors.length === 0) {
      setCompareError(
        t(
          'Tempel minimal 1 listing pembanding (nama barang, harga, dan kondisi) terlebih dahulu.',
          'Paste at least 1 competitor listing (item name, price, and condition) first.',
        ),
      );
      return;
    }

    compareAbortRef.current?.abort();
    const controller = new AbortController();
    compareAbortRef.current = controller;

    setIsComparing(true);
    try {
      const compared = await postOptionalAuthJson<ListingComparisonResponse>(
        '/api/ai/compare-listings',
        {
          lang,
          currency,
          primaryListing: {
            itemName: localizedResult.normalizedItemName,
            category: localizedResult.category,
            askingPrice: resultAskingPrice,
            fairMin: hasVerifiedPrices ? localizedResult.fairMin : 0,
            fairMedian: hasVerifiedPrices ? localizedResult.fairMedian : 0,
            fairMax: hasVerifiedPrices ? localizedResult.fairMax : 0,
            verdictCode: effectiveVerdictCode,
            verdictLabel: hasVerifiedPrices
              ? verdictMeta(effectiveVerdictCode, lang).label
              : t('Belum bisa dinilai', 'Not rated yet'),
            deviationPct,
            hasVerifiedPrices,
            declaredCondition: activeInputSnapshot?.declaredCondition || declaredCondition,
            city: activeInputSnapshot?.city || city || 'Indonesia',
            channelLabelText: displayChannelLabel,
            sellerReason: activeInputSnapshot?.sellerReason || sellerReason,
          },
          competitors,
        },
        { signal: controller.signal, timeoutMs: 35000 },
      );
      setCompareResult(compared);
    } catch (err) {
      if (err instanceof RequestCancelledError) return;
      if (err instanceof AuthRequiredError) {
        onRequireSignIn();
      }
      setCompareError(
        err instanceof Error
          ? err.message
          : t(
              'Gagal membandingkan listing. Coba lagi.',
              'Failed to compare listings. Please try again.',
            ),
      );
    } finally {
      if (compareAbortRef.current === controller) {
        compareAbortRef.current = null;
      }
      setIsComparing(false);
    }
  };

  const localizedCompareResult = useMemo<ListingComparisonResponse | null>(() => {
    if (!compareResult) return null;
    return {
      ...compareResult,
      bestChoiceLabel: scrubProsePriceFormats(compareResult.bestChoiceLabel, currency),
      bestChoiceSummary: scrubProsePriceFormats(compareResult.bestChoiceSummary, currency),
      rankings: compareResult.rankings.map((r) => ({
        ...r,
        reason: scrubProsePriceFormats(r.reason, currency),
      })),
      tableRows: compareResult.tableRows.map((row) => ({
        ...row,
        priceText: scrubProsePriceFormats(row.priceText, currency),
        conditionText: scrubProsePriceFormats(row.conditionText, currency),
        completenessText: scrubProsePriceFormats(row.completenessText, currency),
        locationText: scrubProsePriceFormats(row.locationText, currency),
        sellerTrustText: scrubProsePriceFormats(row.sellerTrustText, currency),
      })),
    };
  }, [compareResult, currency]);

  const scamAlert = useMemo(() => {
    if (!localizedResult) {
      return { isScamRisk: false, headline: '', explanation: '', verificationSteps: [] };
    }
    if (localizedResult.scamAlert) return localizedResult.scamAlert;
    return evaluateScamAlert(
      resultMode,
      resultAskingPrice,
      localizedResult.fairMin,
      localizedResult.fairMedian,
      lang,
      localizedResult.verdictCode,
      hasVerifiedPrices,
    );
  }, [localizedResult, hasVerifiedPrices, resultMode, resultAskingPrice, lang]);

  const photoTrustStatus = useMemo<'camera' | 'gallery' | 'none'>(() => {
    if (!localizedResult) return 'none';
    if (localizedResult.conditionAudit.photoSource === 'camera') return 'camera';
    if (localizedResult.conditionAudit.photoSource === 'gallery') return 'gallery';
    if (
      localizedResult.conditionAudit.grade.includes('Foto Sendiri') ||
      localizedResult.conditionAudit.grade.includes('Own Photo')
    )
      return 'camera';
    if (
      localizedResult.conditionAudit.grade.includes('Foto Penjual') ||
      localizedResult.conditionAudit.grade.includes('Seller Photo')
    )
      return 'gallery';
    return localizedResult.conditionAudit.photoInspected ? 'gallery' : 'none';
  }, [localizedResult]);

  const copyAuditBrief = async () => {
    if (!localizedResult) return;
    const links = validPriceEvidence
      .slice(0, 5)
      .map(
        (ev, i) =>
          `${i + 1}. ${localizeEvidenceTitle(ev.title, lang)} (${localizeEvidenceSource(ev.source, lang)}, ${ev.date ? formatDateId(ev.date, lang) : t('Tanggal tidak tertera', 'No date listed')}): ${formatRupiah(ev.price)}${sanitizeSafeHttpUrl(ev.url) ? ` - ${sanitizeSafeHttpUrl(ev.url)}` : ''}`,
      )
      .join('\n');

    const brief =
      lang === 'en'
        ? [
            `WARGAIN PRICE CHECK: ${localizedResult.normalizedItemName}`,
            `City: ${activeInputSnapshot?.city || city} | Channel: ${displayChannelLabel}`,
            hasVerifiedPrices
              ? `Fair price range: ${formatRupiah(localizedResult.fairMin)} to ${formatRupiah(localizedResult.fairMax)} (Middle market price: ${formatRupiah(localizedResult.fairMedian)})`
              : 'Fair price range: No verified market prices yet',
            resultAskingPrice > 0 ? `Asking price: ${formatRupiah(resultAskingPrice)}` : '',
            `Price verdict: ${hasVerifiedPrices ? verdictMeta(effectiveVerdictCode, 'en').label : 'Not rated yet'} (How confident is this result: ${effectiveConfidenceScore}% - ${effectiveConfidenceLabel})`,
            confidenceBreakdown ? `Confidence breakdown: ${confidenceBreakdown.summaryLine}` : '',
            scamAlert.isScamRisk ? `WARNING: ${scamAlert.headline}` : '',
            `Summary: ${localizedResult.verdictSummary}`,
            scamAlert.isScamRisk
              ? 'Safe step: Verify the seller and item in person or via escrow first, never send a deposit.'
              : `Price targets: Opening ${formatRupiah(localizedResult.negotiationPlan.openingPrice)} | Target ${formatRupiah(localizedResult.negotiationPlan.targetPrice)} | Your max price ${formatRupiah(localizedResult.negotiationPlan.walkAwayPrice)}`,
            links ? `\nMarket prices found:\n${links}` : '',
          ]
            .filter(Boolean)
            .join('\n')
        : [
            `HASIL CEK HARGA WARGAIN: ${localizedResult.normalizedItemName}`,
            `Wilayah: ${activeInputSnapshot?.city || city} | Tempat transaksi: ${displayChannelLabel}`,
            hasVerifiedPrices
              ? `Kisaran harga yang wajar: ${formatRupiah(localizedResult.fairMin)} sampai ${formatRupiah(localizedResult.fairMax)} (Harga tengah pasar: ${formatRupiah(localizedResult.fairMedian)})`
              : 'Kisaran harga: Belum ada harga yang bisa dicek',
            resultAskingPrice > 0 ? `Harga ditawarkan: ${formatRupiah(resultAskingPrice)}` : '',
            `Status harga: ${hasVerifiedPrices ? verdictMeta(effectiveVerdictCode, 'id').label : 'Belum bisa dinilai'} (Seberapa yakin: ${effectiveConfidenceScore}% - ${effectiveConfidenceLabel})`,
            confidenceBreakdown ? `Rincian keyakinan: ${confidenceBreakdown.summaryLine}` : '',
            scamAlert.isScamRisk ? `PERINGATAN: ${scamAlert.headline}` : '',
            `Ringkasan: ${localizedResult.verdictSummary}`,
            scamAlert.isScamRisk
              ? 'Langkah aman: Cek penjual dan fisik barang dulu (ketemuan/rekber, tanpa DP).'
              : `Rencana angka: Pertama ${formatRupiah(localizedResult.negotiationPlan.openingPrice)} | Target ${formatRupiah(localizedResult.negotiationPlan.targetPrice)} | Mentok ${formatRupiah(localizedResult.negotiationPlan.walkAwayPrice)}`,
            links ? `\nHarga yang ditemukan:\n${links}` : '',
          ]
            .filter(Boolean)
            .join('\n');

    const ok = await copyTextReliable(brief);
    if (ok) {
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 2000);
    }
  };

  const scaleStats = useMemo(() => {
    if (!localizedResult || !hasVerifiedPrices || localizedResult.fairMax <= 0) return null;
    const minRef = Math.min(localizedResult.fairMin, resultAskingPrice || localizedResult.fairMin);
    const maxRef = Math.max(localizedResult.fairMax, resultAskingPrice || localizedResult.fairMax);
    const pad = Math.max((maxRef - minRef) * 0.25, localizedResult.fairMedian * 0.12);
    const domainMin = Math.max(0, minRef - pad);
    const domainMax = maxRef + pad;
    const span = Math.max(1, domainMax - domainMin);
    const toPct = (val: number) => Math.max(0, Math.min(100, ((val - domainMin) / span) * 100));
    return {
      fairStartPct: toPct(localizedResult.fairMin),
      fairWidthPct: Math.max(4, toPct(localizedResult.fairMax) - toPct(localizedResult.fairMin)),
      medianPct: toPct(localizedResult.fairMedian),
      askPct: resultAskingPrice > 0 ? toPct(resultAskingPrice) : null,
    };
  }, [localizedResult, hasVerifiedPrices, resultAskingPrice]);

  const visiblePresets = EXAMPLE_SCENARIOS.filter((preset) => preset.mode === mode);
  const photoCountSummary =
    (mode === 'buyer' && priceTagPhoto ? 1 : 0) + conditionPhotos.length;
  const activeScamHeadline = lang === 'en' ? SCAM_ALERT_HEADLINE_EN : SCAM_ALERT_HEADLINE;

  return (
    <div className="space-y-4 min-w-0 max-w-full">
      {/* Compact Workspace Header Strip */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#BAE6FD] min-w-0">
        <div className="min-w-0">
          <h1 className="font-display text-xl lg:text-2xl font-semibold tracking-tight text-[#0C4A6E]">
            {t(
              'Cek kewajaran harga dengan bukti yang bisa diperiksa',
              'Check whether a price is fair with verifiable market evidence',
            )}
          </h1>
          <p className="text-xs text-[#0369A1] mt-0.5">
            {t(
              'Bandingkan harga di toko online, cek foto barang, dan buat naskah tawar siap kirim.',
              'Compare online store prices, inspect item photos, and draft a ready-to-send bargaining script.',
            )}
          </p>
        </div>

        {/* Two-Sided Role Switcher */}
        {userRolePref === 'both' && (
          <div className="flex items-center border border-[#BAE6FD] bg-white p-0.5 shrink-0 self-start sm:self-center">
            <button
              type="button"
              onClick={() => setMode('buyer')}
              className={`px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'buyer'
                  ? 'bg-[#0284C7] text-white'
                  : 'text-[#0369A1] hover:text-[#0C4A6E]'
              }`}
            >
              {t('Saya mau beli', 'I want to buy')}
            </button>
            <button
              type="button"
              onClick={() => setMode('seller')}
              className={`px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'seller'
                  ? 'bg-[#0284C7] text-white'
                  : 'text-[#0369A1] hover:text-[#0C4A6E]'
              }`}
            >
              {t('Saya mau jual', 'I want to sell')}
            </button>
          </div>
        )}
      </div>

      {/* Main Responsive Split */}
      <div className="flex flex-col md:flex-row md:items-start gap-4 md:gap-5 lg:gap-6 min-w-0 max-w-full">
        <aside
          className={`no-print min-w-0 max-w-full shrink-0 transition-[width] duration-[300ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            isFormMinimized && localizedResult
              ? 'w-full md:w-[228px] lg:w-[248px] md:sticky md:top-20'
              : 'w-full md:w-[390px] lg:w-[440px] xl:w-[470px]'
          }`}
        >
          {/* Minimized Left Panel / Compact Top Bar */}
          <CollapsiblePanel open={Boolean(isFormMinimized && localizedResult)}>
            {localizedResult && (
              <div className="w-full max-w-full bg-white border border-[#BAE6FD] px-3.5 py-3 md:p-4 flex items-center justify-between gap-3 md:flex-col md:items-stretch md:gap-3.5">
                <div className="min-w-0 flex-1 space-y-0.5 md:space-y-1.5">
                  <p className="text-[11px] font-mono text-[#0369A1] truncate">
                    {resultMode === 'seller'
                      ? t('Cek harga jual', 'Selling price check')
                      : t('Cek harga beli', 'Buying price check')}
                  </p>
                  <p className="text-sm font-semibold text-[#0C4A6E] leading-snug truncate md:whitespace-normal md:break-words">
                    {localizedResult.normalizedItemName}
                  </p>
                  <p className="font-mono tabular-nums text-xs md:text-sm font-semibold text-[#0C4A6E] truncate">
                    {resultAskingPrice > 0
                      ? formatRupiah(resultAskingPrice)
                      : t('Hitung otomatis', 'Calculated automatically')}
                  </p>
                  <p className="hidden md:block text-[11px] text-[#0369A1] leading-relaxed pt-0.5 border-t border-[#BAE6FD]">
                    {activeInputSnapshot?.city || city || 'Indonesia'} · {displayChannelLabel}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsFormMinimized(false)}
                  className="min-h-[38px] px-3.5 py-1.5 md:w-full text-xs font-semibold text-[#0C4A6E] border border-[#0284C7] bg-white hover:bg-[#0284C7] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {t('Ubah', 'Edit')}
                </button>
              </div>
            )}
          </CollapsiblePanel>

          {/* Expanded Compact 3-Group Collapsible Form */}
          <CollapsiblePanel open={!(isFormMinimized && localizedResult)}>
            <section className="w-full max-w-full bg-white border border-[#BAE6FD]">
              <div className="px-4 py-3 border-b border-[#BAE6FD] flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-sm font-semibold text-[#0C4A6E]">
                    {mode === 'buyer'
                      ? t(
                          'Cek Harga Barang yang Mau Dibeli',
                          'Check the Price of an Item You Want to Buy',
                        )
                      : t(
                          'Tentukan Harga Jual Barangmu',
                          'Set a Fair Selling Price for Your Item',
                        )}
                  </h2>
                  <p className="text-[11px] text-[#0369A1] mt-0.5">
                    {mode === 'buyer'
                      ? t(
                          'Isi nama barang atau unggah foto label harga, salah satu cukup.',
                          'Enter the item name or upload a price tag photo, either one works.',
                        )
                      : t(
                          'Isi detail barang untuk menghitung kisaran harga jual, harga buka, dan batas bawah otomatis.',
                          'Enter item details to calculate a fair selling price range, opening price, and floor price.',
                        )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer pt-0.5 text-[#0284C7] hover:text-[#0369A1]"
                  title={t('Kosongkan semua isian formulir', 'Clear all form fields')}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset
                </button>
              </div>

              <form onSubmit={handleAnalyzeSubmit} className="p-4 space-y-3">
                {/* Mode-Specific Quick Examples */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-[#0369A1] mr-0.5">
                    {t('Coba contoh:', 'Try an example:')}
                  </span>
                  {visiblePresets.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => applyPreset(preset)}
                      className="px-2 py-0.5 text-[11px] text-[#0C4A6E] bg-[#F0F9FF] hover:bg-[#E0F2FE] border border-[#BAE6FD] transition-colors cursor-pointer text-left"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                {/* 3 COLLAPSIBLE GROUPS */}
                <div className="border border-[#BAE6FD] divide-y divide-[#BAE6FD]">
                  {/* GROUP 1: BARANG / ITEM */}
                  <div>
                    <button
                      type="button"
                      onClick={() => setOpenGroup1((v) => !v)}
                      aria-expanded={openGroup1}
                      className="w-full px-3.5 py-2 bg-[#F0F9FF] hover:bg-[#E0F2FE] flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
                    >
                      <div className="min-w-0">
                        <span className="text-xs font-semibold text-[#0C4A6E]">
                          {t('1. Barang', '1. Item')}
                        </span>
                        {!openGroup1 && (
                          <span className="text-xs text-[#0369A1] ml-2 truncate">
                            {itemName || t('Belum diisi', 'Not filled yet')}
                          </span>
                        )}
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-[#0369A1] shrink-0 transition-transform duration-200 ease-out motion-reduce:transition-none ${
                          openGroup1 ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    <CollapsiblePanel open={openGroup1}>
                      <div className="p-3.5 space-y-3 bg-white">
                        <div>
                          <div className="flex items-baseline justify-between gap-2 mb-0.5">
                            <label htmlFor="itemName" className="text-xs font-semibold text-[#0C4A6E]">
                              {t('Nama barang', 'Item name')}
                            </label>
                            <span className="text-[11px] font-medium text-[#9F1239]">
                              {t('Wajib', 'Required')}
                            </span>
                          </div>
                          <input
                            ref={itemNameInputRef}
                            id="itemName"
                            type="text"
                            value={itemName}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              setItemName(nextVal);
                              if (
                                lastAuditedContextRef.current &&
                                !sellerReasonEditedRef.current &&
                                isDifferentProduct(lastAuditedContextRef.current.itemName, nextVal)
                              ) {
                                if (sellerReason) setSellerReason('');
                                if (priceTagPhoto) setPriceTagPhoto(null);
                                if (conditionPhotos.length > 0) setConditionPhotos([]);
                                if (tagScanInfo) setTagScanInfo(null);
                                lastAuditedContextRef.current = null;
                              }
                            }}
                            maxLength={160}
                            placeholder={t(
                              'Contoh: iPhone 14 Pro 256GB, Toren Penguin 1000L, Semen Tiga Roda 50 kg',
                              'e.g. iPhone 14 Pro 256GB, Penguin Water Tank 1000L, Semen Tiga Roda 50 kg',
                            )}
                            className="w-full px-3 py-1.5 text-sm bg-white border border-[#BAE6FD] focus:border-[#0284C7] focus:outline-none"
                          />
                        </div>

                        <div>
                          <div className="flex items-baseline justify-between gap-2 mb-0.5">
                            <label
                              htmlFor="askingPrice"
                              className="text-xs font-semibold text-[#0C4A6E]"
                            >
                              {mode === 'buyer'
                                ? t(
                                    `Harga ditawarkan (${currencySymbol})`,
                                    `Asking price (${currencySymbol})`,
                                  )
                                : t(
                                    `Harga jual yang diinginkan (${currencySymbol})`,
                                    `Target selling price (${currencySymbol})`,
                                  )}
                            </label>
                            <span
                              className={`text-[11px] font-medium ${
                                mode === 'buyer' ? 'text-[#9F1239]' : 'text-[#0369A1]'
                              }`}
                            >
                              {mode === 'buyer'
                                ? t('Wajib', 'Required')
                                : t('Opsional', 'Optional')}
                            </span>
                          </div>
                          <input
                            id="askingPrice"
                            type="text"
                            inputMode={currency === 'IDR' ? 'numeric' : 'decimal'}
                            pattern={currency === 'IDR' ? '[0-9.]*' : '[0-9.,]*'}
                            autoComplete="off"
                            value={askingPriceText}
                            onChange={(e) => {
                              const sanitized = sanitizePriceInputText(e.target.value, currency);
                              canonicalAskingPriceRpRef.current = sanitized.trim()
                                ? parseRupiahInput(sanitized, currency)
                                : 0;
                              setAskingPriceText(sanitized);
                            }}
                            placeholder={
                              mode === 'buyer'
                                ? getPriceInputPlaceholder(1200000, currency)
                                : t(
                                    'Kosongkan untuk hitung otomatis',
                                    'Leave blank to calculate automatically',
                                  )
                            }
                            className="w-full px-3 py-1.5 text-sm font-mono tabular-nums bg-white border border-[#BAE6FD] focus:border-[#0284C7] focus:outline-none"
                          />
                          {mode === 'seller' && (
                            <p className="text-[11px] text-[#0369A1] mt-0.5 leading-tight">
                              {t(
                                'Kosongkan agar harga buka, target, dan batas bawah dihitung otomatis.',
                                'Leave blank so opening price, target, and floor price are calculated automatically.',
                              )}
                            </p>
                          )}
                        </div>
                      </div>
                    </CollapsiblePanel>
                  </div>

                  {/* GROUP 2: BUKTI FOTO / PHOTO EVIDENCE */}
                  <div>
                    <button
                      type="button"
                      onClick={() => setOpenGroup2((v) => !v)}
                      aria-expanded={openGroup2}
                      className="w-full px-3.5 py-2 bg-[#F0F9FF] hover:bg-[#E0F2FE] flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <span className="text-xs font-semibold text-[#0C4A6E]">
                          {t('2. Bukti foto', '2. Photo evidence')}
                        </span>
                        <span className="text-[11px] text-[#0369A1]">
                          {photoCountSummary > 0
                            ? t(
                                `${photoCountSummary} foto terpasang`,
                                `${photoCountSummary} photo(s) attached`,
                              )
                            : t('Opsional', 'Optional')}
                        </span>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-[#0369A1] shrink-0 transition-transform duration-200 ease-out motion-reduce:transition-none ${
                          openGroup2 ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    <CollapsiblePanel open={openGroup2}>
                      <div className="p-4 space-y-4 bg-white">
                        {mode === 'buyer' && (
                          <div>
                            <div className="flex items-center justify-between mb-1.5">
                              <label className="text-xs font-semibold text-[#0C4A6E]">
                                {t('Foto label harga (Opsional)', 'Price tag photo (Optional)')}
                              </label>
                              {priceTagPhoto && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPriceTagPhoto(null);
                                    setTagScanInfo(null);
                                  }}
                                  className="text-xs text-[#9F1239] hover:underline inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  {t('Hapus', 'Remove')}
                                </button>
                              )}
                            </div>

                            <input
                              ref={priceTagInputRef}
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              onChange={handlePriceTagUpload}
                              className="hidden"
                            />

                            {priceTagPhoto ? (
                              <div className="flex items-start gap-3 p-3 bg-[#F0F9FF] border border-[#BAE6FD]">
                                <img
                                  src={priceTagPhoto.previewUrl}
                                  alt={t('Pratinjau foto label harga', 'Price tag photo preview')}
                                  className="w-16 h-16 object-cover border border-[#BAE6FD] shrink-0"
                                />
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-medium text-[#0C4A6E] truncate">
                                    {priceTagPhoto.payload.label ||
                                      t('Foto label terunggah', 'Uploaded price tag photo')}
                                  </p>
                                  <p className="text-xs text-[#0369A1] mt-1 leading-relaxed">
                                    {isScanningTag
                                      ? t(
                                          'Membaca nama barang dan angka harga dari foto...',
                                          'Reading item name and price from the photo...',
                                        )
                                      : tagScanInfo ||
                                        t(
                                          'Foto siap dipakai untuk cek harga.',
                                          'Photo ready for price check.',
                                        )}
                                  </p>
                                </div>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => priceTagInputRef.current?.click()}
                                onDragOver={(e) => {
                                  e.preventDefault();
                                  setIsDraggingTag(true);
                                }}
                                onDragLeave={() => setIsDraggingTag(false)}
                                onDrop={(e) => {
                                  e.preventDefault();
                                  setIsDraggingTag(false);
                                  const file = e.dataTransfer.files?.[0];
                                  if (file) void processPriceTagFile(file);
                                }}
                                disabled={isScanningTag}
                                className={`w-full py-2.5 px-3 border border-dashed text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                                  isDraggingTag
                                    ? 'border-[#0284C7] bg-[#E0F2FE] text-[#0369A1]'
                                    : 'border-[#7DD3FC] hover:border-[#0284C7] bg-[#F0F9FF] text-[#0C4A6E] hover:text-[#0C4A6E]'
                                }`}
                              >
                                <Camera className="w-4 h-4 shrink-0" />
                                <span>
                                  {t(
                                    'Unggah foto label harga (harga dibaca otomatis dari foto)',
                                    'Upload a price tag photo (reads price automatically)',
                                  )}
                                </span>
                              </button>
                            )}
                          </div>
                        )}

                        {/* Physical Condition Photos */}
                        <div className={mode === 'buyer' ? 'pt-3 border-t border-[#BAE6FD]' : ''}>
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-xs font-semibold text-[#0C4A6E]">
                              {t(
                                'Foto fisik barang (Opsional, maks. 2 foto)',
                                'Item condition photos (Optional, max 2 photos)',
                              )}
                            </label>
                            <span className="text-xs font-mono text-[#0369A1]">
                              {conditionPhotos.length}/2
                            </span>
                          </div>
                          <p className="text-[11px] text-[#0369A1] mb-2">
                            {t(
                              'Unggah foto barang agar sistem melihat goresan, bekas pakai, dan kelengkapan untuk menyesuaikan harga wajarnya.',
                              'Upload item photos so the system checks scratches, wear, and included accessories to adjust the fair price range.',
                            )}
                          </p>

                          <div className="mb-3 px-3 py-2 bg-[#FFF1F2] border border-[#9F1239] text-xs text-[#9F1239] flex items-start gap-2">
                            <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                            <span>
                              {t(
                                'Foto dari penjual bisa diedit. Foto yang kamu ambil sendiri lebih bisa dipercaya.',
                                'Photos from the seller can be edited. Photos you take yourself are more trustworthy.',
                              )}
                            </span>
                          </div>

                          <input
                            ref={conditionCameraInputRef}
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            capture="environment"
                            onChange={(e) => void handleConditionPhotoUpload(e, 'camera')}
                            className="hidden"
                          />
                          <input
                            ref={conditionInputRef}
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            multiple
                            onChange={(e) => void handleConditionPhotoUpload(e, 'gallery')}
                            className="hidden"
                          />

                          <div className="grid grid-cols-2 gap-3">
                            {conditionPhotos.map((photo, idx) => (
                              <div
                                key={idx}
                                className="relative border border-[#BAE6FD] bg-[#F0F9FF] overflow-hidden"
                              >
                                <img
                                  src={photo.previewUrl}
                                  alt={t(
                                    `Foto kondisi barang ${idx + 1}`,
                                    `Item condition photo ${idx + 1}`,
                                  )}
                                  className="w-full h-24 object-cover"
                                />
                                <span
                                  className={`absolute bottom-1.5 left-1.5 px-1.5 py-0.5 text-[10px] font-medium border ${
                                    photo.captureSource === 'camera'
                                      ? 'bg-[#E0F2FE]/95 border-[#7DD3FC] text-[#0369A1]'
                                      : 'bg-[#FFF1F2]/95 border-[#9F1239] text-[#9F1239]'
                                  }`}
                                >
                                  {photo.captureSource === 'camera'
                                    ? t('Foto Sendiri', 'Own Photo')
                                    : t('Galeri (Penjual)', 'Gallery (Seller)')}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConditionPhotos((prev) => prev.filter((_, i) => i !== idx))
                                  }
                                  className="absolute top-1.5 right-1.5 bg-white/95 border border-[#BAE6FD] px-2 py-0.5 text-[11px] font-medium text-[#9F1239] hover:bg-white cursor-pointer"
                                >
                                  {t('Hapus', 'Remove')}
                                </button>
                              </div>
                            ))}

                            {conditionPhotos.length < 2 && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => conditionCameraInputRef.current?.click()}
                                  className="h-24 border border-dashed border-[#0284C7]/50 hover:border-[#0284C7] bg-[#E0F2FE]/60 text-xs text-[#0369A1] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer px-3 text-center"
                                >
                                  <Camera className="w-4 h-4" />
                                  <span className="font-medium">
                                    {t('Ambil Foto Sendiri', 'Take Own Photo')}
                                  </span>
                                  <span className="text-[10px] text-[#0369A1]">
                                    {t('Kamera (Lebih dipercaya)', 'Camera (More trustworthy)')}
                                  </span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => conditionInputRef.current?.click()}
                                  onDragOver={(e) => {
                                    e.preventDefault();
                                    setIsDraggingCondition(true);
                                  }}
                                  onDragLeave={() => setIsDraggingCondition(false)}
                                  onDrop={(e) => {
                                    e.preventDefault();
                                    setIsDraggingCondition(false);
                                    void processConditionFiles(
                                      Array.from(e.dataTransfer.files || []),
                                      'gallery',
                                    );
                                  }}
                                  className={`h-24 border border-dashed text-xs flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer px-3 text-center ${
                                    isDraggingCondition
                                      ? 'border-[#0284C7] bg-[#E0F2FE] text-[#0369A1]'
                                      : 'border-[#7DD3FC] hover:border-[#0284C7] bg-[#F0F9FF] text-[#0C4A6E] hover:text-[#0C4A6E]'
                                  }`}
                                >
                                  <Upload className="w-4 h-4" />
                                  <span>
                                    {t('Unggah foto dari galeri', 'Upload from gallery')}
                                  </span>
                                  <span className="text-[10px] text-[#0369A1]">
                                    {t('Dari galeri / penjual', 'From gallery / seller')}
                                  </span>
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </CollapsiblePanel>
                  </div>

                  {/* GROUP 3: KONTEKS PENJUAL / SELLER CONTEXT */}
                  <div>
                    <button
                      type="button"
                      onClick={() => setOpenGroup3((v) => !v)}
                      aria-expanded={openGroup3}
                      className="w-full px-3.5 py-2 bg-[#F0F9FF] hover:bg-[#E0F2FE] flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <span className="text-xs font-semibold text-[#0C4A6E]">
                          {mode === 'buyer'
                            ? t('3. Konteks penjual', '3. Seller context')
                            : t('3. Konteks barang', '3. Item context')}
                        </span>
                        <span className="text-[11px] text-[#0369A1] truncate">
                          {declaredCondition
                            ? `${translateConditionPreset(declaredCondition, lang)}${city.trim() ? ` · ${city.trim()}` : ''}`
                            : `${t('Pilih kondisi (Wajib)', 'Select condition (Required)')}${city.trim() ? ` · ${city.trim()}` : ''}`}
                        </span>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-[#0369A1] shrink-0 transition-transform duration-200 ease-out motion-reduce:transition-none ${
                          openGroup3 ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    <CollapsiblePanel open={openGroup3}>
                      <div className="p-4 space-y-3.5 bg-white">
                        <div>
                          <div className="flex items-baseline justify-between gap-2 mb-1">
                            <label htmlFor="city" className="text-xs font-semibold text-[#0C4A6E]">
                              {t('Wilayah / Kota', 'City / Region')}
                            </label>
                            <span className="text-[11px] text-[#0369A1]">
                              {t('Opsional', 'Optional')}
                            </span>
                          </div>
                          <div className="flex flex-col sm:flex-row sm:items-stretch gap-2">
                            <input
                              id="city"
                              type="text"
                              value={city}
                              onChange={(e) => {
                                setCity(e.target.value);
                                if (locationNotice) setLocationNotice(null);
                              }}
                              maxLength={80}
                              placeholder={t(
                                'Ketik kota, misal: Bandung, Banjarbaru',
                                'Type city, e.g. Bandung, Banjarbaru',
                              )}
                              className="w-full min-w-0 sm:flex-1 px-3 py-2 text-sm bg-white border border-[#BAE6FD] focus:border-[#0284C7] focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={isDetectingLocation}
                              onClick={handleDetectLocation}
                              className="min-h-[38px] w-full sm:w-auto justify-center px-3 py-2 text-xs font-medium text-[#0C4A6E] bg-[#F0F9FF] hover:bg-[#E0F2FE] border border-[#BAE6FD] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                            >
                              <MapPin className="w-3.5 h-3.5 text-[#0369A1] shrink-0" />
                              <span>
                                {isDetectingLocation
                                  ? t('Mendeteksi...', 'Detecting...')
                                  : t('Deteksi lokasiku', 'Detect my location')}
                              </span>
                            </button>
                          </div>
                          {locationNotice && (
                            <p className="text-[11px] text-[#0369A1] mt-1 leading-relaxed">
                              {locationNotice}
                            </p>
                          )}
                        </div>

                        <div>
                          <div className="flex items-baseline justify-between gap-2 mb-1">
                            <label
                              htmlFor="channel"
                              className="text-xs font-semibold text-[#0C4A6E]"
                            >
                              {t('Di mana transaksinya?', 'Where is the transaction?')}
                            </label>
                            <span className="text-[11px] font-medium text-[#9F1239]">
                              {t('Wajib', 'Required')}
                            </span>
                          </div>
                          <select
                            id="channel"
                            value={channelChoice}
                            onChange={(e) => setChannelChoice(e.target.value as ChannelOption)}
                            className="w-full px-3 py-2 text-sm bg-white border border-[#BAE6FD] focus:border-[#0284C7] focus:outline-none"
                          >
                            <option value="offline_store">
                              {t(
                                'Toko fisik (langsung ke toko)',
                                'Physical store (in-store visit)',
                              )}
                            </option>
                            <option value="offline_cod">
                              {t('Ketemuan langsung / COD', 'In-person meetup / COD')}
                            </option>
                            <option value="offline_market">
                              {t('Pasar tradisional / lapak', 'Traditional market / stall')}
                            </option>
                            <option value="marketplace">
                              Marketplace (Tokopedia, Shopee, Blibli)
                            </option>
                            <option value="online">
                              {t(
                                'Media sosial / chat (OLX, Instagram, WhatsApp)',
                                'Social media / chat (OLX, Instagram, WhatsApp)',
                              )}
                            </option>
                          </select>
                          <p className="text-[11px] text-[#0369A1] mt-1">
                            {t(
                              'Tempat transaksi memengaruhi harga pasar dan cara menawar yang paling pas.',
                              'Where you buy or sell affects fair market pricing and the right bargaining style.',
                            )}
                          </p>
                        </div>

                        <div>
                          <div className="flex items-baseline justify-between gap-2 mb-1">
                            <label
                              htmlFor="condition"
                              className="text-xs font-semibold text-[#0C4A6E]"
                            >
                              {mode === 'buyer'
                                ? t('Kondisi menurut penjual', 'Condition stated by seller')
                                : t('Kondisi barang Anda', 'Your item’s condition')}
                            </label>
                            <span className="text-[11px] font-medium text-[#9F1239]">
                              {t('Wajib', 'Required')}
                            </span>
                          </div>
                          <select
                            id="condition"
                            value={declaredCondition}
                            onChange={(e) => setDeclaredCondition(e.target.value)}
                            className="w-full px-3 py-2 text-sm bg-white border border-[#BAE6FD] focus:border-[#0284C7] focus:outline-none"
                          >
                            <option value="">{t('Pilih kondisi', 'Select condition')}</option>
                            {declaredCondition &&
                              !CONDITION_PRESETS.includes(declaredCondition) &&
                              !CONDITION_PRESETS.some(
                                (preset) =>
                                  translateConditionPreset(preset, lang).toLowerCase() ===
                                  translateConditionPreset(declaredCondition, lang).toLowerCase(),
                              ) && (
                                <option value={declaredCondition}>
                                  {translateConditionPreset(declaredCondition, lang)}
                                </option>
                              )}
                            {CONDITION_PRESETS.map((cond) => (
                              <option key={cond} value={cond}>
                                {translateConditionPreset(cond, lang)}
                              </option>
                            ))}
                          </select>
                          <p className="text-[11px] text-[#0369A1] mt-1">
                            {mode === 'buyer'
                              ? t(
                                  'Kondisi barang menentukan berapa besar potongan harga wajar dari harga barunya.',
                                  'Condition determines how much the fair price should be discounted from brand-new pricing.',
                                )
                              : t(
                                  'Pilih kondisi sebenarnya agar saran harga jual Anda tidak kemahalan atau kemurahan.',
                                  'Pick the true condition so your recommended selling price is neither too high nor too low.',
                                )}
                          </p>
                        </div>

                        <div>
                          <div className="flex items-baseline justify-between gap-2 mb-1">
                            <label
                              htmlFor="sellerReason"
                              className="text-xs font-semibold text-[#0C4A6E]"
                            >
                              {mode === 'buyer'
                                ? t('Alasan/omongan penjual', 'Seller’s claims or pitch')
                                : t(
                                    'Alasan jual & seberapa cepat mau laku',
                                    'Selling notes & how fast you want to sell',
                                  )}
                            </label>
                            <span className="text-[11px] text-[#0369A1]">
                              {t('Opsional', 'Optional')}
                            </span>
                          </div>
                          <textarea
                            id="sellerReason"
                            rows={2}
                            maxLength={300}
                            value={sellerReason}
                            onChange={(e) => {
                              setSellerReason(e.target.value);
                              sellerReasonEditedRef.current = true;
                            }}
                            placeholder={
                              mode === 'buyer'
                                ? t(
                                    'Contoh: Bilang barang langka, garansi resmi, pemakaian 2 bulan, butuh uang cepat...',
                                    'e.g. Says item is rare, official warranty, used 2 months, needs quick cash...',
                                  )
                                : t(
                                    'Contoh: Lengkap nota resmi, ingin laku minggu ini tapi jangan terlalu rendah...',
                                    'e.g. Includes official receipt, want to sell this week without going too low...',
                                  )
                            }
                            className="w-full px-3 py-2 text-sm bg-white border border-[#BAE6FD] focus:border-[#0284C7] focus:outline-none resize-none"
                          />
                        </div>
                      </div>
                    </CollapsiblePanel>
                  </div>
                </div>

                {/* Matched Verified Receipts Preview */}
                {matchedReceipts.length > 0 && (
                  <div className="py-2 px-3 bg-[#E0F2FE] border border-[#7DD3FC] text-xs text-[#0369A1]">
                    <p className="font-semibold">
                      {t(
                        `Ada bukti bayar asli (${matchedReceipts.length} cocok)`,
                        `Matching verified receipts found (${matchedReceipts.length} matched)`,
                      )}
                    </p>
                    <p className="text-[#0369A1] mt-0.5 text-[11px]">
                      {t(
                        'Bukti bayar bersifat opsional dan memberi tambahan bonus +10 poin keyakinan.',
                        'Verified receipts are optional and add a +10 confidence point bonus.',
                      )}
                    </p>
                  </div>
                )}

                {errorMsg && (
                  <div
                    role="alert"
                    className="p-3 bg-[#FFF1F2] border border-[#9F1239] text-xs text-[#9F1239] flex flex-wrap items-center justify-between gap-3"
                  >
                    <span className="leading-relaxed">{errorMsg}</span>
                    <button
                      type="button"
                      disabled={isAnalyzing}
                      onClick={() => void executeAnalyze()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-[#9F1239] text-[#9F1239] font-semibold hover:bg-[#FFE4E6] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>{t('Coba Lagi', 'Try Again')}</span>
                    </button>
                  </div>
                )}

                {/* Sticky Primary CTA Button */}
                <div className="sticky bottom-0 z-20 -mx-4 -mb-4 px-4 py-2.5 bg-white/95 backdrop-blur-sm border-t border-[#BAE6FD]">
                  <button
                    type="submit"
                    disabled={isAnalyzing || isScanningTag}
                    className="min-h-[42px] w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#0284C7] hover:bg-[#0369A1] transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    {isAnalyzing
                      ? t(
                          'Mencari harga di toko online...',
                          'Searching online store prices...',
                        )
                      : mode === 'buyer'
                        ? t(
                            'Cek Harga & Buat Naskah Tawar',
                            'Check Price & Draft a Bargaining Script',
                          )
                        : t(
                            'Hitung Harga Jual yang Wajar',
                            'Calculate a Fair Selling Price',
                          )}
                  </button>
                </div>
              </form>
            </section>
          </CollapsiblePanel>
        </aside>

        {/* RIGHT / BOTTOM COLUMN: Price Check Result */}
        <section
          ref={resultSectionRef}
          className="print-full-width w-full max-w-full flex-1 min-w-0 space-y-6"
        >
          {isAnalyzing ? (
            <div className="bg-white border border-[#BAE6FD] p-5 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-mono tabular-nums text-[#0369A1] mb-1">
                    {t('Sedang Mengecek Harga', 'Checking Market Prices')} ·{' '}
                    {String(Math.floor(elapsedSec / 60)).padStart(2, '0')}:
                    {String(elapsedSec % 60).padStart(2, '0')}
                  </p>
                  <h2 className="font-display text-xl font-semibold text-[#0C4A6E]">
                    {t(
                      'Mengumpulkan harga di toko online, memeriksa kondisi, dan menyiapkan naskah tawar',
                      'Gathering online store prices, checking item condition, and drafting your bargaining script',
                    )}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={cancelRunningAnalysis}
                  className="px-3 py-1.5 text-xs font-medium border border-[#BAE6FD] text-[#0C4A6E] hover:border-[#0284C7] hover:text-[#0C4A6E] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {t('Batalkan', 'Cancel')}
                </button>
              </div>
              <div className="space-y-3 border-t border-[#BAE6FD] pt-5">
                {[
                  {
                    label: t(
                      'Mencari harga barang serupa di toko online Indonesia',
                      'Searching similar listings across Indonesian online stores',
                    ),
                    startAt: 0,
                  },
                  {
                    label: t(
                      'Memeriksa harga wilayah dan ketersediaan barang',
                      'Checking regional pricing and local availability',
                    ),
                    startAt: 4,
                  },
                  {
                    label: t(
                      'Memeriksa kondisi barang & alasan penjual',
                      'Evaluating item condition & seller claims',
                    ),
                    startAt: 9,
                  },
                  {
                    label: t(
                      'Menyusun kisaran harga wajar dan naskah tawar',
                      'Calculating fair price range and bargaining scripts',
                    ),
                    startAt: 14,
                  },
                ].map((step, idx, arr) => {
                  const nextThreshold = arr[idx + 1]?.startAt ?? 999;
                  const isDone = elapsedSec >= nextThreshold;
                  const isRunning = !isDone && elapsedSec >= step.startAt;
                  const stateLabel = isDone
                    ? t('Selesai', 'Done')
                    : isRunning
                      ? t('Berjalan...', 'Running...')
                      : t('Antre', 'Queued');
                  return (
                    <div
                      key={step.label}
                      className="flex items-center justify-between gap-4 text-xs py-1"
                    >
                      <span
                        className={
                          elapsedSec >= step.startAt ? 'text-[#0C4A6E]' : 'text-[#0369A1]'
                        }
                      >
                        {step.label}
                      </span>
                      <span
                        className={`font-mono whitespace-nowrap shrink-0 ${
                          isDone
                            ? 'text-[#0369A1] font-semibold'
                            : isRunning
                              ? 'text-[#0C4A6E]'
                              : 'text-[#0369A1]'
                        }`}
                      >
                        {stateLabel}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : !localizedResult ? (
            <div className="bg-white border border-[#BAE6FD] p-8 lg:p-10">
              <p className="text-xs font-mono text-[#0369A1] mb-2">
                {t('Hasil Cek Harga', 'Price Check Result')}
              </p>
              <h2 className="font-display text-2xl font-semibold text-[#0C4A6E] mb-3">
                {t(
                  'Hasil cek harga akan tampil di sini beserta sumber dan tautannya',
                  'Your price check result will appear here with sources and direct links',
                )}
              </h2>
              <p className="text-sm text-[#0C4A6E] leading-relaxed max-w-xl mb-8">
                {t(
                  'Semua hitungan dibuat terbuka tanpa tebak-tebakan. Anda akan melihat kisaran harga yang wajar, tautan iklan barang di toko online yang bisa dibuka langsung, rincian 6 hal yang memengaruhi harga, serta naskah tawar siap kirim.',
                  'Every calculation is open and transparent. You will see the fair price range, direct links to online store listings you can verify yourself, a breakdown of the 6 price factors, and ready-to-send bargaining scripts.',
                )}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-6 border-t border-[#BAE6FD]">
                <div>
                  <p className="text-xs font-mono text-[#0369A1] mb-1">
                    {t('01. Bukti Terbuka', '01. Open Evidence')}
                  </p>
                  <p className="text-sm font-semibold text-[#0C4A6E] mb-1">
                    {t('Tautan & Tanggal Harga', 'Direct Links & Dates')}
                  </p>
                  <p className="text-xs text-[#0369A1] leading-relaxed">
                    {t(
                      'Daftar harga dari toko online dan bukti bayar asli supaya bisa dicek sendiri.',
                      'Live online store listings and verified receipts you can inspect yourself.',
                    )}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-mono text-[#0369A1] mb-1">
                    {t('02. Transparansi', '02. Full Transparency')}
                  </p>
                  <p className="text-sm font-semibold text-[#0C4A6E] mb-1">
                    {t('6 Hal Penentu Harga', '6 Price Factors')}
                  </p>
                  <p className="text-xs text-[#0369A1] leading-relaxed">
                    {t(
                      'Harga toko online, bukti bayar asli, wilayah, kondisi barang, alasan penjual, dan pasokan.',
                      'Online store prices, verified receipts, city, item condition, seller claims, and local supply.',
                    )}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-mono text-[#0369A1] mb-1">
                    {t('03. Siap Menawar', '03. Ready to Bargain')}
                  </p>
                  <p className="text-sm font-semibold text-[#0C4A6E] mb-1">
                    {t('Naskah & latihan tawar-menawar', 'Bargaining script & practice')}
                  </p>
                  <p className="text-xs text-[#0369A1] leading-relaxed">
                    {t(
                      'Langsung ubah hasil cek harga menjadi latihan tawar-menawar melawan penjual simulasi.',
                      'Copy polite bargaining scripts or rehearse against a simulated seller.',
                    )}
                  </p>
                </div>
              </div>

              <div className="mt-6 pt-5 border-t border-[#BAE6FD] flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[#0369A1]">
                  {t(
                    'Ingin langsung melihat contoh hasil cek harga tanpa memakai kuota AI?',
                    'Want to see an instant sample price check without using AI quota?',
                  )}
                </p>
                <button
                  type="button"
                  onClick={() => void loadInstantOfflineDemo()}
                  className="px-3.5 py-2 text-xs font-medium border border-[#BAE6FD] bg-[#F0F9FF] hover:bg-[#E0F2FE] text-[#0C4A6E] transition-colors cursor-pointer"
                >
                  {t(
                    'Buka Contoh Hasil Instan (Tanpa API)',
                    'Open Instant Sample Result (No API)',
                  )}
                </button>
              </div>
            </div>
          ) : localizedResult.coverageRejection ? (
            <div
              role="status"
              className="bg-white border-2 border-[#9F1239] p-6 sm:p-8 space-y-5 w-full max-w-full min-w-0"
            >
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-6 h-6 text-[#9F1239] shrink-0 mt-0.5" />
                <div className="space-y-1.5 min-w-0">
                  <p className="text-xs font-mono font-semibold text-[#9F1239]">
                    {t('Di Luar Cakupan Penilaian', 'Outside Coverage')} ·{' '}
                    {localizedResult.coverageRejection.categoryLabel}
                  </p>
                  <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#0C4A6E] break-words">
                    {localizedResult.coverageRejection.itemName}
                  </h2>
                </div>
              </div>

              <p className="text-sm text-[#0C4A6E] leading-relaxed">
                {localizedResult.coverageRejection.reason}
              </p>

              {localizedResult.coverageRejection.guidance && (
                <div className="px-4 py-3 bg-[#FFF1F2] border border-[#9F1239] text-xs text-[#9F1239] leading-relaxed">
                  <span className="font-semibold">
                    {t('Saran tempat cek harga: ', 'Where to check instead: ')}
                  </span>
                  <span>{localizedResult.coverageRejection.guidance}</span>
                </div>
              )}

              <div className="pt-2 border-t border-[#BAE6FD] flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[#0369A1]">
                  {t(
                    'Input formulir Anda tidak dihapus. Ubah nama barang lalu coba cek ulang.',
                    'Your form inputs were kept intact. Edit the item name and try again.',
                  )}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setIsFormMinimized(false);
                    setOpenGroup1(true);
                    window.setTimeout(() => {
                      const el = itemNameInputRef.current;
                      if (!el) return;
                      el.scrollIntoView({
                        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
                        block: 'center',
                      });
                      el.focus();
                      el.select();
                    }, 80);
                  }}
                  className="min-h-[40px] px-4 py-2 text-xs font-semibold bg-[#0284C7] text-white hover:bg-[#0369A1] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>
                    {t('Ubah Nama Barang & Coba Lagi', 'Edit Item Name & Try Again')}
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <div
              className={`bg-white border border-t-4 divide-y divide-[#BAE6FD] w-full max-w-full min-w-0 ${
                scamAlert.isScamRisk ||
                !hasVerifiedPrices ||
                effectiveVerdictCode === 'overpriced'
                  ? 'border-[#9F1239] border-t-[#9F1239]'
                  : effectiveVerdictCode === 'underpriced'
                    ? lang === 'en'
                      ? 'border-[#0284C7] border-t-[#0284C7]'
                      : 'border-[#7C3AED] border-t-[#7C3AED]'
                    : 'border-[#0284C7] border-t-[#0284C7]'
              }`}
            >
              {/* Mode-Mismatch Notice */}
              {activeInputSnapshot && activeInputSnapshot.mode !== mode && (
                <div className="px-4 sm:px-6 py-3 bg-[#E0F2FE] text-xs text-[#0369A1] flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {t('Hasil di bawah adalah cek harga untuk ', 'The result below was calculated for ')}
                    <strong>
                      {activeInputSnapshot.mode === 'seller'
                        ? t('Saya mau jual', 'I want to sell')
                        : t('Saya mau beli', 'I want to buy')}
                    </strong>
                    {t(
                      '. Klik tombol hitung di formulir di atas untuk memperbarui ke ',
                      '. Click the submit button in the form to update for ',
                    )}
                    <strong>
                      {mode === 'seller'
                        ? t('Saya mau jual', 'I want to sell')
                        : t('Saya mau beli', 'I want to buy')}
                    </strong>
                    .
                  </span>
                </div>
              )}

              {/* Visible Firestore Archive Error Banner */}
              {archiveError && (
                <div
                  role="alert"
                  className="no-print px-4 sm:px-6 py-3 bg-[#FFF1F2] text-xs text-[#9F1239] flex flex-wrap items-center justify-between gap-3"
                >
                  <span>{archiveError}</span>
                  <button
                    type="button"
                    disabled={isRetryingArchive}
                    onClick={onRetryArchive}
                    className="inline-flex items-center gap-1.5 px-3 py-1 bg-white border border-[#9F1239] text-[#9F1239] font-semibold hover:bg-[#FFE4E6] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>
                      {isRetryingArchive
                        ? t('Menyimpan...', 'Saving...')
                        : t('Coba Simpan Ulang', 'Try Saving Again')}
                    </span>
                  </button>
                </div>
              )}

              {/* Guest Mode Save-to-History Notice */}
              {!isSignedIn && (
                <div className="no-print px-4 sm:px-6 py-3 bg-[#F0F9FF] text-xs text-[#0C4A6E] flex flex-wrap items-center justify-between gap-3">
                  <span>
                    {t(
                      'Mode tamu: hasil ini belum disimpan ke Riwayat. Masuk dengan Google bila ingin menyimpannya.',
                      'Guest mode: this result is not saved to History yet. Sign in with Google to save it.',
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => (onSaveGuestResult ? onSaveGuestResult() : onRequireSignIn())}
                    className="px-3 py-1.5 bg-[#0284C7] text-white font-semibold hover:bg-[#0369A1] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {t('Masuk & Simpan ke Riwayat', 'Sign in & Save to History')}
                  </button>
                </div>
              )}

              {/* BLOCK 1: Verdict Card & Price Scale */}
              <div className="p-4 sm:p-6 lg:p-8 space-y-6 min-w-0">
                {scamAlert.isScamRisk && (
                  <div
                    role="alert"
                    className="p-4 bg-[#FFF1F2] border-2 border-[#9F1239] space-y-2.5"
                  >
                    <div className="flex items-start gap-2.5">
                      <ShieldAlert className="w-5 h-5 text-[#9F1239] shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm font-bold text-[#9F1239]">
                          {scamAlert.headline || activeScamHeadline}
                        </p>
                        <p className="text-xs text-[#9F1239] mt-1 leading-relaxed">
                          {scamAlert.explanation}
                        </p>
                      </div>
                    </div>
                    <ul className="pl-7 space-y-1 text-xs text-[#9F1239] list-disc">
                      {scamAlert.verificationSteps.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {localizedResult.coverageWarnings && localizedResult.coverageWarnings.length > 0 && (
                  <div className="space-y-2.5">
                    {localizedResult.coverageWarnings.map((warn) => (
                      <div
                        key={warn.code}
                        role="alert"
                        className="p-3.5 bg-[#FFF1F2] border border-[#9F1239] flex items-start gap-2.5"
                      >
                        <AlertTriangle className="w-4 h-4 text-[#9F1239] shrink-0 mt-0.5" />
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-xs font-semibold text-[#9F1239]">{warn.title}</p>
                          <p className="text-xs text-[#9F1239] leading-relaxed">{warn.message}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#0369A1]">
                      <span>
                        {resultMode === 'seller'
                          ? t('Saya mau jual', 'I want to sell')
                          : t('Saya mau beli', 'I want to buy')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {t('Kategori:', 'Category:')}{' '}
                        {translateCategoryLabel(localizedResult.category, lang)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{activeInputSnapshot?.city || city || 'Indonesia'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{displayChannelLabel}</span>
                      {photoTrustStatus !== 'none' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-semibold ${
                              photoTrustStatus === 'camera'
                                ? 'text-[#0369A1]'
                                : 'text-[#9F1239]'
                            }`}
                          >
                            {photoTrustStatus === 'camera'
                              ? t(
                                  'Foto diambil sendiri (lebih dipercaya)',
                                  'Photo taken by you (more trustworthy)',
                                )
                              : t(
                                  'Foto dari penjual (belum dicek langsung)',
                                  'Photo from seller (not verified in person)',
                                )}
                          </span>
                        </>
                      )}
                    </div>
                    <h2 className="font-display text-2xl font-semibold text-[#0C4A6E]">
                      {localizedResult.normalizedItemName}
                    </h2>
                  </div>

                  <div className="sm:text-right shrink-0">
                    {!hasVerifiedPrices ? (
                      <p className="inline-block px-2.5 py-1 border text-sm font-semibold bg-[#FFE4E6] text-[#9F1239] border-[#9F1239]">
                        {t('Belum ada bukti harga', 'No price evidence yet')}
                      </p>
                    ) : (
                      <>
                        <p
                          className={`inline-block px-2.5 py-1 border text-sm font-semibold ${
                            scamAlert.isScamRisk
                              ? 'bg-[#FFF1F2] text-[#9F1239] border-[#9F1239]'
                              : verdictMeta(effectiveVerdictCode, lang).badgeBgClass
                          }`}
                        >
                          {effectiveVerdictCode === 'fair' &&
                          !scamAlert.isScamRisk &&
                          localizedResult.verdictEdgeCode === 'upper_edge'
                            ? t(
                                'Dalam Kisaran Wajar (Ujung Atas)',
                                'Within Fair Range (Upper Edge)',
                              )
                            : effectiveVerdictCode === 'fair' &&
                                !scamAlert.isScamRisk &&
                                localizedResult.verdictEdgeCode === 'lower_edge'
                              ? t(
                                  'Dalam Kisaran Wajar (Ujung Bawah)',
                                  'Within Fair Range (Lower Edge)',
                                )
                              : verdictMeta(effectiveVerdictCode, lang).label}
                        </p>
                        {deviationPct !== null && (
                          <p
                            className={`text-xs font-mono tabular-nums mt-0.5 ${
                              scamAlert.isScamRisk || effectiveVerdictCode === 'overpriced'
                                ? 'text-[#9F1239] font-semibold'
                                : effectiveVerdictCode === 'underpriced'
                                  ? lang === 'en'
                                    ? 'text-[#0369A1] font-semibold'
                                    : 'text-[#6D28D9] font-semibold'
                                  : 'text-[#0369A1]'
                            }`}
                          >
                            {formatSignedPct(deviationPct)}{' '}
                            {localizedResult.pihpsInfo
                              ? t('dari harga acuan PIHPS', 'from official PIHPS price')
                              : t('dari harga tengah pasar', 'from middle market price')}
                          </p>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Key Price Metrics Row */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-4 border-t border-[#BAE6FD]">
                  <div>
                    <p className="text-xs text-[#0369A1] mb-1">
                      {(() => {
                        if (localizedResult.pihpsInfo) {
                          return t(
                            'Kisaran acuan pasar (PIHPS)',
                            'Official market band (PIHPS)',
                          );
                        }
                        const activeCond = (
                          activeInputSnapshot?.declaredCondition || declaredCondition
                        ).toLowerCase();
                        if (isBrandNewCondition(activeCond)) {
                          return t('Kisaran harga baru yang wajar', 'Fair brand-new price range');
                        }
                        if (
                          activeCond.includes('tanpa segel') ||
                          activeCond.includes('open box') ||
                          activeCond.includes('display')
                        ) {
                          return t('Kisaran harga baru tanpa segel', 'Fair open-box price range');
                        }
                        return t('Kisaran harga bekas yang wajar', 'Fair used price range');
                      })()}
                    </p>
                    {hasVerifiedPrices ? (
                      <>
                        <p className="font-mono tabular-nums text-lg font-semibold text-[#0C4A6E]">
                          {formatRupiah(localizedResult.fairMin)}
                        </p>
                        <p className="font-mono tabular-nums text-xs text-[#0369A1]">
                          {t('sampai', 'to')} {formatRupiah(localizedResult.fairMax)}
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-sm font-semibold text-[#9F1239]">
                          {t(
                            'Belum ada harga yang bisa dicek',
                            'No verifiable market prices yet',
                          )}
                        </p>
                        {localizedResult.fairMin > 0 && localizedResult.fairMax > 0 && (
                          <p className="font-mono tabular-nums text-[11px] text-[#0369A1] mt-1">
                            {t(
                              `Perkiraan model, belum ada bukti: ${formatRupiah(localizedResult.fairMin)} sampai ${formatRupiah(localizedResult.fairMax)}`,
                              `Model estimate, no verified listings yet: ${formatRupiah(localizedResult.fairMin)} to ${formatRupiah(localizedResult.fairMax)}`,
                            )}
                          </p>
                        )}
                      </>
                    )}
                  </div>

                  <div>
                    <p className="text-xs text-[#0369A1] mb-1">
                      {resultAskingPrice > 0
                        ? t('Harga ditawarkan', 'Asking price')
                        : t('Harga tengah pasar', 'Middle market price')}
                    </p>
                    {resultAskingPrice > 0 ? (
                      <p
                        className={`font-mono tabular-nums text-lg font-semibold ${
                          scamAlert.isScamRisk || effectiveVerdictCode === 'overpriced'
                            ? 'text-[#9F1239]'
                            : effectiveVerdictCode === 'underpriced'
                              ? lang === 'en'
                                ? 'text-[#0369A1]'
                                : 'text-[#6D28D9]'
                              : 'text-[#0C4A6E]'
                        }`}
                      >
                        {formatRupiah(resultAskingPrice)}
                      </p>
                    ) : hasVerifiedPrices ? (
                      <p className="font-mono tabular-nums text-lg font-semibold text-[#0C4A6E]">
                        {formatRupiah(localizedResult.fairMedian)}
                      </p>
                    ) : (
                      <p className="text-sm font-semibold text-[#0369A1]">
                        {t(
                          'Belum ada harga yang bisa dicek',
                          'No verifiable market prices yet',
                        )}
                      </p>
                    )}

                    {hasVerifiedPrices ? (
                      <p className="text-xs text-[#0369A1] leading-snug mt-0.5">
                        <span className="font-mono tabular-nums">
                          {t('Harga tengah pasar', 'Middle market price')}:{' '}
                          {formatRupiah(localizedResult.fairMedian)}
                        </span>
                        <TermHelpButton
                          id="harga-tengah"
                          label={t('Harga tengah pasar', 'Middle market price')}
                          explanation={t(
                            'Harga tengah pasar diambil dari nilai tengah harga yang ditemukan setelah diurutkan, dengan bobot lebih besar untuk iklan yang kondisinya sama lalu disesuaikan kondisi dan faktor.',
                            'The middle market price starts from the middle of all listings found, weights matching-condition listings higher, and applies any condition or factor adjustments.',
                          )}
                          activeId={activeHelpId}
                          onToggle={toggleHelp}
                        />
                        <span className="block text-[11px] text-[#0369A1] mt-0.5">
                          {localizedResult.pricingMethodNote ||
                            t(
                              `Harga tengah pasar dari ${validPriceEvidence.length} iklan yang ditemukan.`,
                              `Middle market price from ${validPriceEvidence.length} online store listings found.`,
                            )}
                        </span>
                      </p>
                    ) : (
                      <p className="text-[11px] text-[#0369A1] mt-0.5">
                        {t(
                          'Harga tengah pasar tidak ditampilkan karena belum ada bukti harga pasar.',
                          'Middle market price is not shown because no market price evidence was found.',
                        )}
                      </p>
                    )}
                  </div>

                  <div>
                    <p className="text-xs text-[#0369A1] mb-1">
                      <span>{t('Seberapa yakin hasil ini', 'How confident is this result')}</span>
                      <TermHelpButton
                        id="seberapa-yakin"
                        label={t('Seberapa yakin hasil ini', 'How confident is this result')}
                        explanation={t(
                          'Dihitung otomatis dari jumlah harga yang bisa dicek (maks. 50), kesegaran data (maks. 25), kecocokan antar sumber (maks. 5), dan jarak harga tawaran dari tepi kisaran (maks. 10). Bukti bayar asli bersifat opsional (+10 bonus).',
                          'Calculated automatically from verifiable prices found (max 50), data freshness (max 25), price agreement across listings (max 5), and how far the asking price is from the range boundary (max 10). Verified receipts add an optional +10 bonus.',
                        )}
                        activeId={activeHelpId}
                        onToggle={toggleHelp}
                      />
                    </p>
                    <p
                      className={`font-mono tabular-nums text-lg font-semibold ${
                        effectiveConfidenceScore >= 40 ? 'text-[#0369A1]' : 'text-[#9F1239]'
                      }`}
                    >
                      {effectiveConfidenceScore}%{' '}
                      <span className="font-sans text-xs font-medium">
                        ({effectiveConfidenceLabel})
                      </span>
                    </p>
                    <div className="mt-1 space-y-1">
                      <p className="text-xs text-[#0369A1]">
                        {localizedResult.pihpsInfo
                          ? t(
                              'Data resmi PIHPS, Bank Indonesia',
                              'Official PIHPS, Bank Indonesia data',
                            )
                          : t(
                              `${validPriceEvidence.length} harga bisa dicek`,
                              `${validPriceEvidence.length} verifiable prices`,
                            )}
                      </p>
                      {confidenceBreakdown?.hasVerifiedReceipt && (
                        <span className="inline-block px-2 py-0.5 text-[11px] font-semibold bg-[#E0F2FE] border border-[#7DD3FC] text-[#0369A1]">
                          {t('Ada bukti bayar asli', 'Includes verified receipt')}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {currency !== 'IDR' && (
                  <p className="text-[11px] font-mono tabular-nums text-[#0369A1]">
                    {exchangeRateNote}
                  </p>
                )}

                {/* Official PIHPS, Bank Indonesia Attribution Strip */}
                {localizedResult.pihpsInfo && (
                  <div className="text-xs bg-[#E0F2FE] border border-[#7DD3FC] px-4 py-3 space-y-1 leading-relaxed text-[#0C4A6E]">
                    <p className="font-semibold text-[#0369A1]">
                      {t('Sumber resmi: PIHPS, Bank Indonesia', 'Official source: PIHPS, Bank Indonesia')}{' '}
                      <span className="font-mono font-normal text-[#0C4A6E]">
                        ({localizedResult.pihpsInfo.observedOn})
                      </span>
                    </p>
                    <p className="text-[#0C4A6E]">
                      {localizedResult.pihpsInfo.usedNationalFallback
                        ? t(
                            `Provinsi ${localizedResult.pihpsInfo.provinceName} belum melapor pada tanggal terbaru, jadi memakai harga rata-rata nasional PIHPS (${localizedResult.pihpsInfo.commodityNameId}).`,
                            `${localizedResult.pihpsInfo.provinceName} did not report on the latest date, so this uses the official PIHPS national average (${localizedResult.pihpsInfo.commodityNameEn}).`,
                          )
                        : t(
                            `Harga survei resmi untuk ${localizedResult.pihpsInfo.provinceName} (${localizedResult.pihpsInfo.market === 'tradisional' ? 'pasar tradisional' : 'pasar modern'}, komoditas: ${localizedResult.pihpsInfo.commodityNameId}).`,
                            `Official survey benchmark for ${localizedResult.pihpsInfo.provinceName} (${localizedResult.pihpsInfo.market === 'tradisional' ? 'traditional market' : 'modern retail'}, commodity: ${localizedResult.pihpsInfo.commodityNameEn}).`,
                          )}
                    </p>
                    {(lang === 'en'
                      ? localizedResult.pihpsInfo.gradeNoteEn
                      : localizedResult.pihpsInfo.gradeNoteId) && (
                      <p className="text-[#0369A1]">
                        {lang === 'en'
                          ? localizedResult.pihpsInfo.gradeNoteEn
                          : localizedResult.pihpsInfo.gradeNoteId}
                      </p>
                    )}
                    {localizedResult.pihpsInfo.isStaleOver10Days && (
                      <p className="text-[#9F1239] font-medium">
                        {t(
                          `Catatan: data PIHPS terbaru sudah berumur ${localizedResult.pihpsInfo.dataAgeDays} hari (${localizedResult.pihpsInfo.observedOn}), harga pasar hari ini bisa sedikit berubah.`,
                          `Note: the latest PIHPS record is ${localizedResult.pihpsInfo.dataAgeDays} days old (${localizedResult.pihpsInfo.observedOn}), so today’s stall price may vary slightly.`,
                        )}
                      </p>
                    )}
                  </div>
                )}

                {/* Transparent Market Basis Notes (Variant Group, Condition Mix, Regional Scope) */}
                {(localizedResult.variantClusterNote ||
                  localizedResult.conditionMixNote ||
                  (!localizedResult.pihpsInfo && localizedResult.regionalScopeNote)) && (
                  <div className="text-xs text-[#0C4A6E] bg-[#F0F9FF] border border-[#BAE6FD] px-4 py-3 space-y-1.5 leading-relaxed">
                    {localizedResult.variantClusterNote && (
                      <p className="text-[#0C4A6E] font-medium">
                        {localizedResult.variantClusterNote}
                      </p>
                    )}
                    {localizedResult.conditionMixNote && (
                      <p>{localizedResult.conditionMixNote}</p>
                    )}
                    {!localizedResult.pihpsInfo && localizedResult.regionalScopeNote && (
                      <p className="text-[#0369A1]">{localizedResult.regionalScopeNote}</p>
                    )}
                  </div>
                )}

                {/* Transparent Confidence Breakdown */}
                {confidenceBreakdown && (
                  <div className="text-xs text-[#0C4A6E] bg-[#F0F9FF] border border-[#BAE6FD] px-4 py-3 space-y-2">
                    {confidenceBreakdown.honestWarning ? (
                      <p className="font-semibold text-[#9F1239]">
                        {confidenceBreakdown.honestWarning}
                      </p>
                    ) : (
                      <p className="text-[#0C4A6E]">
                        {localizedResult.pricingMethodNote ||
                          t(
                            `Harga tengah pasar dihitung dari ${validPriceEvidence.length} harga yang kami temukan.`,
                            `Middle market price calculated from the ${validPriceEvidence.length} market prices we found.`,
                          )}
                      </p>
                    )}

                    <div className="pt-2 border-t border-[#BAE6FD] space-y-1">
                      <p className="text-[11px] font-semibold text-[#0C4A6E]">
                        {t(
                          `Rincian nilai keyakinan (${effectiveConfidenceScore}%):`,
                          `Confidence score breakdown (${effectiveConfidenceScore}%):`,
                        )}
                      </p>
                      {confidenceBreakdown.components.map((comp) => (
                        <div
                          key={comp.key}
                          className="flex items-center justify-between gap-4 text-xs text-[#0C4A6E]"
                        >
                          <span>{comp.label}</span>
                          <span className="font-mono tabular-nums text-[#0C4A6E] whitespace-nowrap">
                            +{comp.points}
                          </span>
                        </div>
                      ))}
                      {confidenceBreakdown.receiptBonus > 0 && (
                        <div className="flex items-center justify-between gap-4 text-xs text-[#0369A1] font-medium pt-1 border-t border-dashed border-[#7DD3FC]">
                          <span>
                            {t('Bonus bukti bayar asli', 'Verified receipt bonus')}
                          </span>
                          <span className="font-mono tabular-nums whitespace-nowrap">
                            +{confidenceBreakdown.receiptBonus}
                          </span>
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-4 text-xs font-semibold text-[#0C4A6E] pt-1.5 border-t border-[#BAE6FD]">
                        <span>
                          Total ({effectiveConfidenceLabel})
                        </span>
                        <span className="font-mono tabular-nums whitespace-nowrap">
                          {effectiveConfidenceScore}%
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Price Band Visual Gauge */}
                {hasVerifiedPrices && scaleStats && (
                  <div className="pt-2 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] font-mono text-[#0369A1]">
                      <span>
                        {t(
                          'Di mana posisi harga ini di kisaran pasar',
                          'Where this price sits within the market range',
                        )}
                      </span>
                      {deviationPct !== null && (
                        <span
                          className={`tabular-nums ${
                            scamAlert.isScamRisk || effectiveVerdictCode === 'overpriced'
                              ? 'text-[#9F1239] font-semibold'
                              : effectiveVerdictCode === 'underpriced'
                                ? lang === 'en'
                                  ? 'text-[#0369A1] font-semibold'
                                  : 'text-[#6D28D9] font-semibold'
                                : ''
                          }`}
                        >
                          {t('Selisih', 'Difference')} {formatSignedPct(deviationPct)}{' '}
                          {t('dari harga tengah pasar', 'from middle market price')}
                        </span>
                      )}
                    </div>
                    <div
                      className="relative h-3.5 bg-[#E0F2FE] w-full"
                      role="img"
                      aria-label={t(
                        `Kisaran harga yang wajar ${formatRupiah(localizedResult.fairMin)} sampai ${formatRupiah(localizedResult.fairMax)}`,
                        `Fair price range ${formatRupiah(localizedResult.fairMin)} to ${formatRupiah(localizedResult.fairMax)}`,
                      )}
                    >
                      <div
                        className="absolute top-0 bottom-0 bg-[#0284C7]/25 border-x border-[#0284C7]"
                        style={{
                          left: `${scaleStats.fairStartPct}%`,
                          width: `${scaleStats.fairWidthPct}%`,
                        }}
                      />
                      <div
                        className="absolute -top-1 -bottom-1 w-0.5 bg-[#0284C7]"
                        style={{ left: `${scaleStats.medianPct}%` }}
                      />
                      {scaleStats.askPct !== null && (
                        <div
                          className={`absolute -top-1.5 w-3 h-6.5 -translate-x-1/2 ${
                            scamAlert.isScamRisk || effectiveVerdictCode === 'overpriced'
                              ? 'bg-[#9F1239]'
                              : effectiveVerdictCode === 'underpriced'
                                ? lang === 'en'
                                  ? 'bg-[#0284C7]'
                                  : 'bg-[#7C3AED]'
                                : 'bg-[#0C4A6E]'
                          }`}
                          style={{ left: `${scaleStats.askPct}%` }}
                        />
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px] font-mono tabular-nums text-[#0369A1]">
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className="inline-block w-3 h-2.5 bg-[#0284C7]/25 border border-[#0284C7]"
                          aria-hidden="true"
                        />
                        <span>
                          {t('Kisaran harga yang wajar', 'Fair price range')}:{' '}
                          {formatRupiah(localizedResult.fairMin)} {t('sampai', 'to')}{' '}
                          {formatRupiah(localizedResult.fairMax)}
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className="inline-block w-0.5 h-3 bg-[#0284C7]"
                          aria-hidden="true"
                        />
                        <span>
                          {t('Harga tengah pasar', 'Middle market price')}:{' '}
                          {formatRupiah(localizedResult.fairMedian)}
                        </span>
                      </span>
                      {resultAskingPrice > 0 && (
                        <span
                          className={`inline-flex items-center gap-1.5 font-medium ${
                            scamAlert.isScamRisk || effectiveVerdictCode === 'overpriced'
                              ? 'text-[#9F1239]'
                              : effectiveVerdictCode === 'underpriced'
                                ? lang === 'en'
                                  ? 'text-[#0369A1]'
                                  : 'text-[#6D28D9]'
                                : 'text-[#0C4A6E]'
                          }`}
                        >
                          <span
                            className={`inline-block w-2 h-3 ${
                              scamAlert.isScamRisk || effectiveVerdictCode === 'overpriced'
                                ? 'bg-[#9F1239]'
                                : effectiveVerdictCode === 'underpriced'
                                  ? lang === 'en'
                                    ? 'bg-[#0284C7]'
                                    : 'bg-[#7C3AED]'
                                  : 'bg-[#0C4A6E]'
                            }`}
                            aria-hidden="true"
                          />
                          <span>
                            {t('Ditawarkan:', 'Asking:')} {formatRupiah(resultAskingPrice)}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* Summary Prose */}
                <div className="pt-2">
                  <p
                    className={`text-sm leading-relaxed ${
                      scamAlert.isScamRisk
                        ? 'text-[#9F1239] font-medium bg-[#FFF1F2] px-4 py-3 border border-[#9F1239]'
                        : 'text-[#0C4A6E]'
                    }`}
                  >
                    {scamAlert.isScamRisk &&
                    !localizedResult.verdictSummary.includes(activeScamHeadline)
                      ? `${activeScamHeadline} ${localizedResult.verdictSummary}`
                      : localizedResult.verdictSummary}
                  </p>
                </div>

                {/* Launch Practice & Export Actions */}
                <div className="no-print flex flex-wrap items-center justify-between gap-3 pt-2">
                  <div className="text-xs text-[#0369A1]">
                    {activeRecordId
                      ? t(
                          'Hasil tersimpan ke riwayat akun Anda.',
                          'Result saved to your account History.',
                        )
                      : archiveError
                        ? t(
                            'Gagal menyimpan ke Riwayat Firebase.',
                            'Failed to save to Firebase History.',
                          )
                        : localizedResult.cached
                          ? t('Contoh', 'Sample')
                          : t(
                              'Masuk Google untuk menyimpan riwayat dan mencatat hasil tawar.',
                              'Sign in with Google to save History and log deal outcomes.',
                            )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void copyAuditBrief()}
                      className="min-h-[36px] px-3 py-1.5 text-xs font-medium border border-[#BAE6FD] bg-white text-[#0C4A6E] hover:bg-[#E0F2FE] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {copiedSummary ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#0369A1]" />
                          <span>{t('Ringkasan Tersalin', 'Summary Copied')}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>{t('Salin Ringkasan', 'Copy Summary')}</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="min-h-[36px] px-3 py-1.5 text-xs font-medium border border-[#BAE6FD] bg-white text-[#0C4A6E] hover:bg-[#E0F2FE] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>{t('Cetak / PDF', 'Print / PDF')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onStartSparringFromResult({
                          analysisId: activeRecordId || '',
                          userRole: activeInputSnapshot?.mode || mode,
                          itemName: localizedResult.normalizedItemName,
                          city: activeInputSnapshot?.city || city,
                          askingPrice: resultAskingPrice || localizedResult.fairMax,
                          fairMin: localizedResult.fairMin,
                          fairMedian: localizedResult.fairMedian,
                          fairMax: localizedResult.fairMax,
                          conditionSummary: `${localizedResult.conditionAudit.grade}. ${localizedResult.conditionAudit.findings}`,
                          sellerReason: activeInputSnapshot?.sellerReason || sellerReason,
                        })
                      }
                      className="min-h-[36px] px-4 py-1.5 text-xs font-semibold bg-[#0284C7] text-white hover:bg-[#0369A1] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>{t('Latih di Simulasi Tawar', 'Practice Bargaining')}</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Hybrid Category Inspection Checklist (Buyer Mode Only) */}
              {resultMode === 'buyer' && inspectionChecklist && (
                <div className="p-4 sm:p-6 lg:p-8 space-y-4 bg-[#F0F9FF] min-w-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-semibold text-[#0C4A6E]">
                        {t('Yang perlu dicek sebelum bayar', 'What to check before you pay')}
                      </h3>
                      <p className="text-xs text-[#0369A1] mt-0.5">
                        {t(
                          'Centang satu per satu saat melihat barang langsung atau lewat panggilan video. Centang tidak mengubah hitungan harga di atas.',
                          'Check off each item when inspecting in person or on a video call. Checking items does not change the price figures above.',
                        )}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-[#0369A1] shrink-0">
                      <span>{inspectionChecklist.categoryLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-[#0C4A6E]">
                        {
                          inspectionChecklist.items.filter((it) =>
                            checkedChecklistIds.includes(it.id),
                          ).length
                        }
                        /{inspectionChecklist.items.length} {t('dicek', 'checked')}
                      </span>
                    </div>
                  </div>

                  <ul className="divide-y divide-[#BAE6FD] border border-[#BAE6FD] bg-white">
                    {inspectionChecklist.items.map((item) => {
                      const isChecked = checkedChecklistIds.includes(item.id);
                      return (
                        <li key={item.id} className="px-3.5 sm:px-4 py-3">
                          <label className="flex items-start gap-3 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleChecklistItem(item.id)}
                              className="mt-0.5 h-4 w-4 accent-[#0284C7] cursor-pointer shrink-0"
                            />
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                <span
                                  className={`text-sm leading-relaxed break-words ${
                                    isChecked
                                      ? 'line-through text-[#0369A1]'
                                      : 'text-[#0C4A6E]'
                                  }`}
                                >
                                  {item.label}
                                </span>
                                {item.source === 'ai_specific' && (
                                  <span className="text-[11px] font-semibold text-[#0369A1] whitespace-nowrap">
                                    · {t('Khusus barang ini', 'Specific to this item')}
                                  </span>
                                )}
                              </div>
                              {item.sellerClaimNotice && (
                                <p className="text-xs font-medium text-[#9F1239] bg-[#FFF1F2] border border-[#9F1239] px-2.5 py-1 inline-block">
                                  {item.sellerClaimNotice}
                                </p>
                              )}
                            </div>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {/* BLOCK 2: Physical Condition */}
              <div className="p-4 sm:p-6 lg:p-8 min-w-0">
                <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
                  <h3 className="font-display text-base font-semibold text-[#0C4A6E]">
                    {t('01. Kondisi Fisik Barang', '01. Item Physical Condition')}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums">
                    <span className="text-[#0C4A6E] font-semibold">
                      {localizedResult.conditionAudit.grade}
                    </span>
                    <span className="text-[#0369A1]">·</span>
                    <span
                      className={
                        localizedResult.conditionAudit.adjustmentPct < 0
                          ? 'text-[#9F1239]'
                          : localizedResult.conditionAudit.adjustmentPct > 0
                            ? 'text-[#0369A1]'
                            : 'text-[#0C4A6E]'
                      }
                    >
                      {t('Penyesuaian', 'Adjustment')}{' '}
                      {formatSignedPct(localizedResult.conditionAudit.adjustmentPct)}
                    </span>
                    <span className="text-[#0369A1]">·</span>
                    <span
                      className={
                        photoTrustStatus === 'camera'
                          ? 'text-[#0369A1] font-semibold'
                          : photoTrustStatus === 'gallery'
                            ? 'text-[#9F1239] font-semibold'
                            : 'text-[#0369A1]'
                      }
                    >
                      {photoTrustStatus === 'camera'
                        ? t(
                            'Foto diambil sendiri (lebih dipercaya)',
                            'Photo taken by you (more trustworthy)',
                          )
                        : photoTrustStatus === 'gallery'
                          ? t(
                              'Foto dari penjual (belum dicek langsung)',
                              'Photo from seller (not verified in person)',
                            )
                          : t('Dari keterangan teks', 'Based on text description')}
                    </span>
                  </div>
                </div>
                <p className="text-sm text-[#0C4A6E] leading-relaxed">
                  {localizedResult.conditionAudit.findings}
                </p>
              </div>

              {/* BLOCK 3: What affects the price */}
              <div className="p-4 sm:p-6 lg:p-8 min-w-0">
                <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
                  <h3 className="font-display text-base font-semibold text-[#0C4A6E]">
                    {t('02. Apa saja yang memengaruhi harga', '02. What affects this price')}
                  </h3>
                  <span className="text-xs font-mono text-[#0369A1]">
                    {t(
                      `${localizedResult.factors.length} hal dihitung`,
                      `${localizedResult.factors.length} factors evaluated`,
                    )}
                  </span>
                </div>

                <div className="overflow-x-auto max-w-full">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#BAE6FD] text-[11px] font-mono text-[#0369A1]">
                        <th className="py-2 pr-4 font-medium">
                          {t(
                            'Yang kami hitung & alasannya',
                            'What we evaluated & why it matters',
                          )}
                        </th>
                        <th className="py-2 px-3 font-medium text-right whitespace-nowrap">
                          {t('Seberapa besar pengaruhnya', 'Weight')}
                        </th>
                        <th className="py-2 pl-3 font-medium text-right whitespace-nowrap">
                          <span>{t('Pengaruhnya ke harga', 'Impact on price')}</span>
                          <TermHelpButton
                            id="pengaruhnya"
                            label={t('Pengaruhnya ke harga', 'Impact on price')}
                            explanation={t(
                              `Menunjukkan berapa banyak tiap hal menaikkan atau menurunkan harga wajar. ${formatRupiah(0)} berarti tidak mengubah harga.`,
                              `Shows how much each factor raises or lowers the fair price. ${formatRupiah(0)} means no price change.`,
                            )}
                            activeId={activeHelpId}
                            onToggle={toggleHelp}
                          />
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#BAE6FD]">
                      {localizedResult.factors.map((factor, idx) => (
                        <tr key={idx} className="align-top">
                          <td className="py-3 pr-4">
                            <p className="text-sm font-medium text-[#0C4A6E]">{factor.name}</p>
                            <p className="text-xs text-[#0369A1] mt-0.5 leading-relaxed">
                              {factor.rationale}
                            </p>
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-[#0369A1] whitespace-nowrap">
                            {factor.weightPct}%
                          </td>
                          <td className="py-3 pl-3 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                            {factor.impactAmount === 0 ? (
                              <span className="text-[#0369A1]">
                                {`${formatRupiah(0)} (${t('tidak mengubah harga', 'no price change')})`}
                              </span>
                            ) : (
                              <>
                                <span
                                  className={
                                    factor.impactAmount < 0
                                      ? 'text-[#9F1239] font-medium'
                                      : 'text-[#0369A1] font-medium'
                                  }
                                >
                                  {formatSignedRupiah(factor.impactAmount)}
                                </span>
                                <div className="text-[11px] text-[#0369A1]">
                                  {formatSignedPct(factor.impactPct)}
                                </div>
                              </>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* BLOCK 4: Market Prices Found & Direct Links */}
              <div className="p-4 sm:p-6 lg:p-8 space-y-5 min-w-0">
                <div>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
                    <h3 className="font-display text-base font-semibold text-[#0C4A6E]">
                      {t(
                        '03. Harga yang Ditemukan, Tanggal, dan Tautannya',
                        '03. Market Prices Found, Dates, and Direct Links',
                      )}
                    </h3>
                    <span className="text-xs font-mono text-[#0369A1]">
                      {t(
                        'Setiap tautan hanya muncul sekali · Tanpa halaman pencarian/kategori',
                        'Every link appears once · Product listings only (no search/category pages)',
                      )}
                    </span>
                  </div>
                  {hasVerifiedPrices ? (
                    <p className="text-xs text-[#0C4A6E]">
                      {t('Kisaran harga yang wajar', 'Fair price range')}{' '}
                      <strong className="font-mono text-[#0C4A6E]">
                        {formatRupiah(localizedResult.fairMin)}
                      </strong>{' '}
                      {t('sampai', 'to')}{' '}
                      <strong className="font-mono text-[#0C4A6E]">
                        {formatRupiah(localizedResult.fairMax)}
                      </strong>{' '}
                      {t('dihitung dari', 'calculated from')}{' '}
                      <strong className="font-mono text-[#0C4A6E]">
                        {validPriceEvidence.length}
                      </strong>{' '}
                      {t('harga yang ditemukan', 'prices found')}
                      {localizedResult.verifiedReceiptCount > 0
                        ? t(
                            ` (termasuk ${localizedResult.verifiedReceiptCount} bukti bayar asli).`,
                            ` (including ${localizedResult.verifiedReceiptCount} verified payment receipt(s)).`,
                          )
                        : '.'}
                    </p>
                  ) : (
                    <p className="text-xs text-[#9F1239]">
                      {t(
                        'Belum ada harga yang bisa dicek untuk pencarian ini. Angka perkiraan model (jika ada) belum didukung bukti.',
                        'No verifiable market prices found for this search yet. Any model estimates are not backed by listing evidence.',
                      )}
                    </p>
                  )}
                </div>

                {validPriceEvidence.length === 0 ? (
                  <p className="text-xs text-[#0369A1] bg-[#F0F9FF] border border-[#BAE6FD] px-4 py-3">
                    {t(
                      'Belum ditemukan tautan iklan barang di toko online yang aktif untuk pencarian ini. Karena 0 harga bisa dicek, nilai keyakinan dibatasi maksimal 10%.',
                      'No active online store product listings were found for this search. Because 0 prices could be verified, the confidence score is capped at 10%.',
                    )}
                  </p>
                ) : (
                  <div className="overflow-x-auto max-w-full">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#BAE6FD] text-[11px] font-mono text-[#0369A1]">
                          <th className="py-2 pr-4 font-medium">
                            {t('Sumber & Iklan Barang', 'Source & Product Listing')}
                          </th>
                          <th className="py-2 px-3 font-medium whitespace-nowrap">
                            {t('Tanggal', 'Date')}
                          </th>
                          <th className="py-2 px-3 font-medium text-right whitespace-nowrap">
                            {t('Harga Jual', 'Listed Price')}
                          </th>
                          <th className="py-2 pl-3 font-medium text-right whitespace-nowrap">
                            {t('Tautan', 'Link')}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#BAE6FD]">
                        {validPriceEvidence.map((ev, idx) => {
                          const stale = isStaleEvidenceDate(ev.date, todayIso);
                          const safeUrl = sanitizeSafeHttpUrl(ev.url, 1000);
                          const listingCond = detectListingCondition(ev);
                          const condBadgeLabel =
                            listingCond === 'used'
                              ? t('Bekas', 'Used')
                              : listingCond === 'new'
                                ? t('Baru', 'New')
                                : t('Kondisi tidak tertulis', 'Condition not listed');
                          const condBadgeTone =
                            listingCond === 'used'
                              ? 'text-[#0369A1] bg-[#E0F2FE] border-[#7DD3FC]'
                              : listingCond === 'new'
                                ? 'text-[#0284C7] bg-[#E0F2FE] border-[#7DD3FC]'
                                : 'text-[#0369A1] bg-[#F0F9FF] border-[#BAE6FD]';
                          return (
                            <tr key={idx} className="align-top hover:bg-[#F0F9FF]">
                              <td className="py-3 pr-4">
                                <p className="text-sm font-medium text-[#0C4A6E] leading-snug">
                                  {localizeEvidenceTitle(ev.title, lang)}
                                </p>
                                <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#0369A1] mt-1">
                                  <span
                                    className={
                                      ev.evidenceType === 'verified_receipt'
                                        ? 'font-semibold text-[#0369A1]'
                                        : ''
                                    }
                                  >
                                    {ev.evidenceType === 'verified_receipt'
                                      ? t('Bukti bayar (nota)', 'Verified receipt')
                                      : t('Iklan toko online', 'Online store listing')}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span>{localizeEvidenceSource(ev.source, lang)}</span>
                                  {ev.evidenceType !== 'verified_receipt' && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span
                                        className={`inline-block px-1.5 py-0.5 text-[10px] font-medium border ${condBadgeTone}`}
                                      >
                                        {condBadgeLabel}
                                      </span>
                                    </>
                                  )}
                                </div>
                              </td>
                              <td className="py-3 px-3 font-mono tabular-nums text-xs text-[#0369A1] max-w-[200px] sm:max-w-[240px]">
                                <div>
                                  {ev.date
                                    ? formatDateId(ev.date, lang)
                                    : ev.evidenceType === 'web_listing'
                                      ? t(
                                          'Diambil live hari ini (tanggal tayang iklan tidak tertera di toko)',
                                          'Fetched live today (listing post date not shown by store)',
                                        )
                                      : t('Tidak tertera', 'Not listed')}
                                </div>
                                {stale && (
                                  <div className="text-[10px] font-sans font-medium text-[#9F1239] mt-0.5">
                                    {t(
                                      'Data lama (pengaruh lebih kecil)',
                                      'Older data (weighted lower)',
                                    )}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-3 text-right font-mono tabular-nums text-xs font-medium text-[#0C4A6E] whitespace-nowrap">
                                {formatEvidencePrice(ev.price)}
                              </td>
                              <td className="py-3 pl-3 text-right whitespace-nowrap">
                                {safeUrl ? (
                                  <a
                                    href={safeUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-xs font-medium hover:underline text-[#0284C7] hover:text-[#0369A1]"
                                  >
                                    <span>{t('Buka', 'Open')}</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                ) : (
                                  <span className="text-xs text-[#0369A1]">
                                    {ev.evidenceType === 'verified_receipt'
                                      ? t('Arsip bukti bayar', 'Receipt ledger')
                                      : '-'}
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {referenceEvidence.length > 0 && (
                  <div className="pt-4 border-t border-[#BAE6FD]">
                    <p className="text-xs font-semibold text-[#0369A1] mb-2">
                      {t(
                        `Referensi tambahan (${referenceEvidence.length} tautan halaman pencarian, tidak dimasukkan ke hitungan harga)`,
                        `Additional references (${referenceEvidence.length} search page link(s), excluded from price calculations)`,
                      )}
                    </p>
                    <ul className="space-y-1.5">
                      {referenceEvidence.map((ref, idx) => {
                        const safeUrl = sanitizeSafeHttpUrl(ref.url, 1000);
                        return (
                          <li
                            key={idx}
                            className="flex items-center justify-between gap-3 text-xs text-[#0369A1]"
                          >
                            <span className="truncate">
                              {localizeEvidenceTitle(ref.title, lang)} ·{' '}
                              <span className="font-mono">
                                {localizeEvidenceSource(ref.source, lang)}
                              </span>
                            </span>
                            {safeUrl && (
                              <a
                                href={safeUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 hover:underline whitespace-nowrap shrink-0 text-[#0284C7] hover:text-[#0369A1]"
                              >
                                <span>{t('Referensi', 'Reference')}</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>

              {/* BLOCK 5: Price Plan & Bargaining Script */}
              <div className="p-4 sm:p-6 lg:p-8 space-y-5 min-w-0">
                <h3 className="font-display text-base font-semibold text-[#0C4A6E]">
                  {scamAlert.isScamRisk
                    ? t(
                        '04. Langkah Pengecekan & Naskah Tanya Penjual (Bukan Penawaran Beli)',
                        '04. Verification Steps & Seller Question Scripts (Not Purchase Offers)',
                      )
                    : t(
                        '04. Rencana Angka & Naskah Tawar Siap Pakai',
                        '04. Target Numbers & Ready-to-Use Bargaining Script',
                      )}
                </h3>

                {scamAlert.isScamRisk ? (
                  <div className="p-4 bg-[#FFF1F2] border border-[#9F1239] text-xs text-[#9F1239] space-y-1.5">
                    <p className="font-semibold">
                      {activeScamHeadline}{' '}
                      {t(
                        'Langkah utama adalah cek dulu, bukan langsung membeli.',
                        'Your priority is to verify first, not rush to buy.',
                      )}
                    </p>
                    <p className="leading-relaxed">
                      {t(
                        'Kami sengaja tidak menyarankan angka tawar agar Anda tidak terjebak harga tidak wajar. Pakai naskah di bawah untuk memastikan keaslian barang dan penjual sebelum mengeluarkan uang.',
                        'We intentionally omit bargaining targets so you do not get lured by an suspiciously low price. Use the scripts below to verify the item and seller before paying anything.',
                      )}
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-y border-[#BAE6FD] py-4 min-w-0">
                    <div className="min-w-0">
                      <p className="text-xs text-[#0369A1]">
                        {resultMode === 'seller'
                          ? t('Harga buka awal', 'Opening asking price')
                          : t('Tawaran pertama', 'Opening offer')}
                      </p>
                      <p className="font-mono tabular-nums text-base font-semibold text-[#0C4A6E] mt-0.5 break-words">
                        {formatRupiah(localizedResult.negotiationPlan.openingPrice)}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs text-[#0369A1]">
                        {resultMode === 'seller'
                          ? t('Harga target jual', 'Target selling price')
                          : t('Harga yang paling mungkin deal', 'Most likely deal price')}
                      </p>
                      <p
                        className={`font-mono tabular-nums text-base font-semibold mt-0.5 break-words ${
                          effectiveVerdictCode === 'underpriced'
                            ? lang === 'en'
                              ? 'text-[#0284C7]'
                              : 'text-[#6D28D9]'
                            : 'text-[#0369A1]'
                        }`}
                      >
                        {formatRupiah(localizedResult.negotiationPlan.targetPrice)}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs text-[#0369A1]">
                        {resultMode === 'seller'
                          ? t(
                              'Harga paling rendah yang masih mau dilepas',
                              'Lowest price you are willing to accept',
                            )
                          : t(
                              'Harga mentok (paling tinggi yang berani dibayar)',
                              'Your max price (highest you are willing to pay)',
                            )}
                      </p>
                      <p className="font-mono tabular-nums text-base font-semibold text-[#9F1239] mt-0.5 break-words">
                        {formatRupiah(localizedResult.negotiationPlan.walkAwayPrice)}
                      </p>
                    </div>
                  </div>
                )}

                <div className="divide-y divide-[#BAE6FD]">
                  {localizedResult.negotiationPlan.scripts.map((script, idx) => (
                    <div key={idx} className="py-4 first:pt-0 last:pb-0">
                      <div className="flex items-center justify-between gap-4 mb-1.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-semibold text-[#0C4A6E]">
                            {t('Naskah tawar', 'Bargaining script')} · {script.label}
                          </span>
                          <span className="text-[#0369A1]">·</span>
                          <span className="text-[#0369A1]">{script.tone}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyScript(script.message, idx)}
                          className={`inline-flex items-center gap-1.5 text-xs font-medium hover:underline whitespace-nowrap shrink-0 cursor-pointer ${
                            scamAlert.isScamRisk
                              ? 'text-[#9F1239]'
                              : 'text-[#0284C7] hover:text-[#0369A1]'
                          }`}
                        >
                          {copiedIdx === idx ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-[#0369A1]" />
                              <span>{t('Tersalin', 'Copied')}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>{t('Salin draf', 'Copy draft')}</span>
                            </>
                          )}
                        </button>
                      </div>
                      <p className="text-sm text-[#0C4A6E] leading-relaxed">
                        &ldquo;{script.message}&rdquo;
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* BLOCK 6: Follow-up "Seller Replied?" (Buyer Mode Only - 4-Step Net Price Protocol) */}
              {resultMode === 'buyer' && (
                <div className="no-print p-4 sm:p-6 lg:p-8 space-y-4 bg-[#F0F9FF] min-w-0">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-display text-base font-semibold text-[#0C4A6E]">
                        {t('Penjual Membalas?', 'Seller Replied?')}
                      </h3>
                      <p className="text-xs text-[#0369A1] mt-1 leading-relaxed">
                        {t(
                          'Tempel balasan penjual di bawah. Jika penjual bilang harga net atau final, Wargain memakai protokol satu tes sopan lalu berhenti. Kisaran harga wajar di atas tetap terkunci.',
                          'Paste the seller’s reply below. If the seller claims a net or final price, Wargain uses a one-polite-test-then-stop protocol. The fair price range above stays locked.',
                        )}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span
                        className={`font-mono tabular-nums text-xs font-semibold px-2.5 py-1 border ${
                          localizedDissectResult?.isPushLocked || dissectPushCount >= 2
                            ? 'bg-[#FFF1F2] text-[#9F1239] border-[#9F1239]'
                            : dissectPushCount > 0
                              ? 'bg-[#E0F2FE] text-[#0369A1] border-[#0284C7]'
                              : 'bg-white text-[#0369A1] border-[#BAE6FD]'
                        }`}
                      >
                        {localizedDissectResult
                          ? localizedDissectResult.counterLabel
                          : dissectPushCount > 0
                            ? t(
                                `Tes ke-${dissectPushCount} dari 2`,
                                `Test ${dissectPushCount} of 2`,
                              )
                            : t('0 dari 2 tes net', '0 of 2 net tests')}
                      </span>
                      {(dissectPushCount > 0 || localizedDissectResult !== null) && (
                        <button
                          type="button"
                          onClick={resetDissectCounter}
                          className="text-xs font-medium underline whitespace-nowrap shrink-0 cursor-pointer text-[#0284C7] hover:text-[#0369A1]"
                        >
                          {t('Ulangi hitungan', 'Reset counter')}
                        </button>
                      )}
                    </div>
                  </div>

                  <form onSubmit={handleDissectReply} className="space-y-3">
                    <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 sm:gap-3 bg-white border border-[#BAE6FD] px-3.5 py-2.5">
                      <label
                        htmlFor="dissectWalkAwayInput"
                        className="text-xs font-semibold text-[#0C4A6E] whitespace-nowrap shrink-0"
                      >
                        {t(
                          `Harga mentok (${currencySymbol})`,
                          `Your max price (${currencySymbol})`,
                        )}
                      </label>
                      <div className="w-full sm:w-64 md:w-72 shrink-0 flex items-center gap-2">
                        <input
                          id="dissectWalkAwayInput"
                          type="text"
                          inputMode={currency === 'IDR' ? 'numeric' : 'decimal'}
                          value={userWalkAwayText}
                          onChange={(e) => {
                            setUserWalkAwayText(sanitizePriceInputText(e.target.value, currency));
                          }}
                          placeholder={t(
                            `Contoh: ${getPriceInputPlaceholder(1400000, currency)} (wajib sebelum tes harga net)`,
                            `e.g. ${getPriceInputPlaceholder(1400000, currency)} (required before a net price test)`,
                          )}
                          className={`w-full min-w-[180px] px-2.5 py-1.5 text-xs font-mono tabular-nums bg-[#F0F9FF] border focus:outline-none ${
                            localizedDissectResult?.protocolMode === 'need_walk_away'
                              ? 'border-[#9F1239] focus:border-[#9F1239]'
                              : 'border-[#BAE6FD] focus:border-[#0284C7]'
                          }`}
                        />
                      </div>
                      <span className="flex-1 min-w-[200px] text-[11px] text-[#0369A1] leading-snug">
                        {t(
                          'Batas atas pribadimu; draf tes menargetkan angka ini.',
                          'Your personal ceiling; test drafts target this number.',
                        )}
                      </span>
                    </div>

                    <div>
                      <label htmlFor="sellerReplyInput" className="sr-only">
                        {t('Balasan penjual', 'Seller reply')}
                      </label>
                      <textarea
                        id="sellerReplyInput"
                        rows={3}
                        maxLength={1200}
                        value={sellerReplyText}
                        onChange={(e) => {
                          setSellerReplyText(e.target.value);
                          if (dissectError) setDissectError(null);
                        }}
                        placeholder={t(
                          "Tempel balasan penjual di sini, misalnya: 'Maaf Kak, 1,5 juta sudah harga net ya...'",
                          "Paste the seller's reply here, e.g.: 'Sorry, 1.5 million is already my final net price...'",
                        )}
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#BAE6FD] focus:border-[#0284C7] focus:outline-none resize-y"
                      />
                    </div>

                    {dissectError && (
                      <p
                        role="alert"
                        className="text-xs text-[#9F1239] bg-[#FFF1F2] border border-[#9F1239] px-3 py-2"
                      >
                        {dissectError}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="submit"
                        disabled={isDissecting}
                        className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-[#0284C7] hover:bg-[#0369A1] transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                      >
                        {isDissecting
                          ? t('Membedah balasan...', 'Analyzing reply...')
                          : t('Bedah balasan ini', 'Analyze this reply')}
                      </button>
                      <span className="text-[11px] text-[#0369A1]">
                        {dissectPushCount >= 2 || localizedDissectResult?.isPushLocked
                          ? t(
                              'Batas 2 dorongan tercapai - tidak ada draf tawar baru.',
                              '2-push limit reached - no more bargaining drafts.',
                            )
                          : t(
                              'Draf tidak pernah dikirim otomatis; kamu bebas pilih atau ubah.',
                              'Drafts are never sent automatically; you choose or edit them.',
                            )}
                      </span>
                    </div>
                  </form>

                  {localizedDissectResult && (
                    <div className="bg-white border border-[#BAE6FD] divide-y divide-[#BAE6FD]">
                      {/* Unsafe payment alert */}
                      {localizedDissectResult.unsafePaymentWarning && (
                        <div
                          role="alert"
                          className="p-4 bg-[#FFF1F2] text-xs font-semibold text-[#9F1239] flex items-start gap-2.5"
                        >
                          <ShieldAlert className="w-4 h-4 text-[#9F1239] shrink-0 mt-0.5" />
                          <span>{localizedDissectResult.unsafePaymentWarning}</span>
                        </div>
                      )}

                      {/* Ethical refusal banner */}
                      {localizedDissectResult.ethicalRefusal && (
                        <div
                          role="alert"
                          className="p-4 bg-[#FFF1F2] text-xs text-[#9F1239] space-y-1"
                        >
                          <p className="font-semibold">
                            {t(
                              'Wargain tidak membuat alasan palsu atau gertakan',
                              'Wargain does not generate fake excuses or bluffing tactics',
                            )}
                          </p>
                          <p className="leading-relaxed">
                            {localizedDissectResult.ethicalRefusal}
                          </p>
                        </div>
                      )}

                      {/* Seller vulnerability reminder */}
                      {localizedDissectResult.vulnerabilityNotice && (
                        <div className="p-4 bg-[#FFF1F2] text-xs text-[#9F1239] space-y-1">
                          <p className="font-semibold">
                            {t('Jaga transaksi tetap adil', 'Keep the transaction fair')}
                          </p>
                          <p className="leading-relaxed">
                            {localizedDissectResult.vulnerabilityNotice}
                          </p>
                        </div>
                      )}

                      {/* Fixed price venue notice */}
                      {localizedDissectResult.fixedPriceNotice && (
                        <div className="p-4 bg-[#F0F9FF] text-xs text-[#0C4A6E] space-y-1">
                          <p className="font-semibold">
                            {localizedDissectResult.fixedPriceNotice}
                          </p>
                          <p className="text-[#0369A1] leading-relaxed">
                            {t(
                              'Tidak ada draf tawar untuk tempat harga pas. Bandingkan dengan harga wajar di atas untuk memutuskan beli atau pindah toko.',
                              'No bargaining drafts are generated for fixed-price stores. Compare against the fair price range above to decide whether to buy here or check another store.',
                            )}
                          </p>
                        </div>
                      )}

                      {/* Step 3: Second Net / Floor Declaration */}
                      {localizedDissectResult.secondNetDeclaration && (
                        <div className="p-4 bg-[#FFF1F2] text-xs text-[#9F1239] space-y-1">
                          <p className="font-semibold">
                            {t(
                              'Langkah 3 - Baca jawaban kedua (berhenti mendorong)',
                              'Step 3 - Read the second reply (stop pushing)',
                            )}
                          </p>
                          <p className="text-sm font-semibold text-[#9F1239] leading-relaxed">
                            {localizedDissectResult.secondNetDeclaration}
                          </p>
                        </div>
                      )}

                      {/* Step 1: Pause & verify */}
                      {localizedDissectResult.verification && (
                        <div className="p-4 space-y-2.5 bg-[#F0F9FF]">
                          <p className="text-xs font-semibold text-[#0C4A6E]">
                            {t(
                              'Langkah 1 - Jeda & verifikasi terhadap harga wajar dan batasmu',
                              'Step 1 - Pause & verify against the fair price range and your max price',
                            )}
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                            <div className="bg-white border border-[#BAE6FD] px-3 py-2">
                              <p className="text-[11px] text-[#0369A1]">
                                {t('Kisaran harga yang wajar', 'Fair price range')}
                              </p>
                              <p className="font-mono tabular-nums font-semibold text-[#0C4A6E] mt-0.5">
                                {hasVerifiedPrices && localizedResult.fairMax > 0
                                  ? `${formatRupiah(localizedResult.fairMin)} – ${formatRupiah(localizedResult.fairMax)}`
                                  : t('Belum terverifikasi', 'Not verified yet')}
                              </p>
                              <p className="text-[11px] text-[#0369A1] mt-0.5 font-mono tabular-nums">
                                {hasVerifiedPrices && localizedResult.fairMedian > 0
                                  ? `${t('Harga tengah pasar', 'Middle market price')} ${formatRupiah(localizedResult.fairMedian)} · ${effectiveConfidenceScore}%`
                                  : `${t('Seberapa yakin hasil ini', 'How confident is this result')}: ${effectiveConfidenceScore}%`}
                              </p>
                            </div>
                            <div className="bg-white border border-[#BAE6FD] px-3 py-2">
                              <p className="text-[11px] text-[#0369A1]">
                                {t('Harga net penjual', 'Seller’s net price')}
                              </p>
                              <p className="font-mono tabular-nums font-semibold text-[#0C4A6E] mt-0.5">
                                {localizedDissectResult.verification.detectedNetPrice > 0
                                  ? formatRupiah(
                                      localizedDissectResult.verification.detectedNetPrice,
                                    )
                                  : t('Mengacu harga terakhir', 'Refers to last price')}
                              </p>
                              <p className="text-[11px] text-[#0369A1] mt-0.5">
                                {localizedDissectResult.verification.rangeRelationLabel}
                              </p>
                            </div>
                            <div className="bg-white border border-[#BAE6FD] px-3 py-2">
                              <p className="text-[11px] text-[#0369A1]">
                                {t('Harga mentok', 'Your max price')}
                              </p>
                              <p className="font-mono tabular-nums font-semibold text-[#0C4A6E] mt-0.5">
                                {localizedDissectResult.verification.walkAwayPrice > 0
                                  ? formatRupiah(localizedDissectResult.verification.walkAwayPrice)
                                  : t('Belum diisi', 'Not set yet')}
                              </p>
                              <p className="text-[11px] text-[#0369A1] mt-0.5 font-mono tabular-nums">
                                {localizedDissectResult.verification.walkAwayPrice > 0 &&
                                localizedDissectResult.verification.detectedNetPrice > 0
                                  ? localizedDissectResult.verification.gapToWalkAway <= 0
                                    ? t('Masuk batas mentok', 'Within your max price')
                                    : `${t('Selisih', 'Gap')} +${formatRupiah(localizedDissectResult.verification.gapToWalkAway)}`
                                  : t('Isi di kolom atas dulu', 'Set in the field above first')}
                              </p>
                            </div>
                          </div>
                          <p className="text-xs text-[#0C4A6E] leading-relaxed">
                            {localizedDissectResult.verification.summaryLine}
                          </p>
                          {localizedDissectResult.acceptRecommendationReason && (
                            <div className="bg-[#E0F2FE] border border-[#7DD3FC] px-3.5 py-2.5 text-xs text-[#0369A1] space-y-0.5">
                              <p className="font-semibold">
                                {t(
                                  'Rekomendasi: TERIMA (tidak perlu tes lagi)',
                                  'Recommendation: ACCEPT (no need to push further)',
                                )}
                              </p>
                              <p className="leading-relaxed">
                                {localizedDissectResult.acceptRecommendationReason}
                              </p>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Dissection: What seller means & is reason valid */}
                      <div className="p-4 space-y-1">
                        <p className="text-xs font-semibold text-[#0C4A6E]">
                          {t('Apa maksud penjual', 'What the seller means')}
                        </p>
                        <p className="text-sm text-[#0C4A6E] leading-relaxed">
                          {localizedDissectResult.whatSellerMeans}
                        </p>
                      </div>

                      <div className="p-4 space-y-2">
                        <p className="text-xs font-semibold text-[#0C4A6E]">
                          {t('Apakah alasannya masuk akal?', 'Does the seller’s reason hold up?')}
                        </p>
                        <p className="text-sm text-[#0C4A6E] leading-relaxed">
                          {localizedDissectResult.isReasonValid}
                        </p>
                        {localizedDissectResult.netClaimAssessment && (
                          <p className="text-xs text-[#0369A1] bg-[#F0F9FF] border border-[#BAE6FD] px-3 py-2 leading-relaxed">
                            {localizedDissectResult.netClaimAssessment}
                          </p>
                        )}
                        {localizedDissectResult.unverifiableClaims.length > 0 && (
                          <div className="pt-1 space-y-1.5">
                            <p className="text-[11px] font-semibold text-[#0369A1]">
                              {t(
                                'Pernyataan yang perlu dicek ulang:',
                                'Claims that cannot be verified from chat alone:',
                              )}
                            </p>
                            <div className="divide-y divide-[#BAE6FD] border border-[#BAE6FD] bg-[#F0F9FF]">
                              {localizedDissectResult.unverifiableClaims.map((item) => (
                                <div
                                  key={item.phrase}
                                  className="px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                                >
                                  <span className="font-medium text-[#0C4A6E]">
                                    &ldquo;{item.phrase}&rdquo;
                                  </span>
                                  <span className="font-mono text-[11px] font-semibold text-[#9F1239]">
                                    {item.label}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Prompt when walk-away price is missing before test */}
                      {localizedDissectResult.protocolMode === 'need_walk_away' && (
                        <div className="p-4 bg-[#FFF1F2] border-y border-[#9F1239] space-y-1.5">
                          <p className="text-xs font-semibold text-[#9F1239]">
                            {t(
                              'Masukkan harga mentokmu dulu sebelum tes sopan',
                              'Enter your max price first before running a polite test',
                            )}
                          </p>
                          <p className="text-xs text-[#9F1239] leading-relaxed">
                            {t(
                              `Supaya kamu tidak ikut terbawa harga penjual, isi dulu kolom “Harga mentok (${currencySymbol})” di atas lalu klik “Bedah balasan ini” lagi.`,
                              `So you do not get anchored by the seller’s price, fill in “Your max price (${currencySymbol})” above and click “Analyze this reply” again.`,
                            )}
                          </p>
                        </div>
                      )}

                      {/* Step 2: One polite test (2 draft choices) */}
                      {!localizedDissectResult.isPushLocked &&
                        localizedDissectResult.politeTestDrafts.length > 0 && (
                          <div className="p-4 space-y-3">
                            <div className="space-y-1">
                              <p className="text-xs font-semibold text-[#0C4A6E]">
                                {t(
                                  'Langkah 2 - Satu tes sopan (pilih salah satu, lalu berhenti bila penjual tetap net)',
                                  'Step 2 - One polite test (choose one option, then stop if the seller holds firm)',
                                )}
                              </p>
                              {localizedDissectResult.walkAwayReminder && (
                                <p className="text-xs font-semibold text-[#0369A1] bg-[#E0F2FE] border border-[#7DD3FC] px-3 py-1.5 font-mono tabular-nums">
                                  {localizedDissectResult.walkAwayReminder}
                                </p>
                              )}
                            </div>

                            <div className="space-y-2.5">
                              {localizedDissectResult.politeTestDrafts.map((draft) => {
                                const key = `test_${draft.id}`;
                                return (
                                  <div
                                    key={draft.id}
                                    className="border border-[#BAE6FD] bg-[#F0F9FF] p-3.5 space-y-2"
                                  >
                                    <div className="flex items-start justify-between gap-3">
                                      <div className="min-w-0">
                                        <p className="text-xs font-semibold text-[#0C4A6E]">
                                          {draft.label}
                                        </p>
                                        <p className="text-[11px] text-[#0369A1] mt-0.5">
                                          {draft.description}
                                        </p>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => void copyDraftText(key, draft.message)}
                                        className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline whitespace-nowrap shrink-0 cursor-pointer text-[#0284C7] hover:text-[#0369A1]"
                                      >
                                        {copiedDraftKey === key ? (
                                          <>
                                            <Check className="w-3.5 h-3.5 text-[#0369A1]" />
                                            <span>{t('Tersalin', 'Copied')}</span>
                                          </>
                                        ) : (
                                          <>
                                            <Copy className="w-3.5 h-3.5" />
                                            <span>{t('Salin draf', 'Copy draft')}</span>
                                          </>
                                        )}
                                      </button>
                                    </div>
                                    <p className="text-sm text-[#0C4A6E] leading-relaxed bg-white border border-[#BAE6FD] px-3 py-2">
                                      &ldquo;{draft.message}&rdquo;
                                    </p>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                      {/* Step 4: Final recommendation (3 options: Accept / Walk away politely / Wait for follow-up) */}
                      {localizedDissectResult.finalOptions.length > 0 && (
                        <div className="p-4 space-y-3">
                          <div>
                            <p className="text-xs font-semibold text-[#0C4A6E]">
                              {localizedDissectResult.protocolMode === 'net_accept'
                                ? t(
                                    'Rekomendasi langsung terima (selisih tipis, tanpa membuang jatah tes)',
                                    'Direct accept recommendation (tiny gap, no test push spent)',
                                  )
                                : t(
                                    'Langkah 4 - Rekomendasi akhir (tanpa dorongan tawar lagi)',
                                    'Step 4 - Final recommendation (no further bargaining push)',
                                  )}
                            </p>
                            <p className="text-[11px] text-[#0369A1] mt-0.5">
                              {t(
                                'Pilih satu keputusan yang paling nyaman untukmu. Tidak ada draf tawar lanjutan setelah tahap ini.',
                                'Pick the decision that works best for you. No further bargaining drafts are generated after this stage.',
                              )}
                            </p>
                          </div>

                          <div className="space-y-2.5">
                            {localizedDissectResult.finalOptions.map((opt) => {
                              const key = `final_${opt.id}`;
                              return (
                                <div
                                  key={opt.id}
                                  className="border border-[#BAE6FD] bg-[#F0F9FF] p-3.5 space-y-2"
                                >
                                  <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                      <p className="text-xs font-semibold text-[#0C4A6E]">
                                        {opt.label}
                                      </p>
                                      <p className="text-[11px] text-[#0369A1] mt-0.5">
                                        {opt.note}
                                      </p>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => void copyDraftText(key, opt.message)}
                                      className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline whitespace-nowrap shrink-0 cursor-pointer text-[#0284C7] hover:text-[#0369A1]"
                                    >
                                      {copiedDraftKey === key ? (
                                        <>
                                          <Check className="w-3.5 h-3.5 text-[#0369A1]" />
                                          <span>{t('Tersalin', 'Copied')}</span>
                                        </>
                                      ) : (
                                        <>
                                          <Copy className="w-3.5 h-3.5" />
                                          <span>{t('Salin draf', 'Copy draft')}</span>
                                        </>
                                      )}
                                    </button>
                                  </div>
                                  <p className="text-sm text-[#0C4A6E] leading-relaxed bg-white border border-[#BAE6FD] px-3 py-2">
                                    &ldquo;{opt.message}&rdquo;
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Normal reply draft OR Ethical honest alternative */}
                      {localizedDissectResult.suggestedReply &&
                        (localizedDissectResult.protocolMode === 'normal' ||
                          localizedDissectResult.protocolMode === 'ethical_refusal') && (
                          <div className="p-4 space-y-2">
                            <div className="flex items-center justify-between gap-3">
                              <p className="text-xs font-semibold text-[#0C4A6E]">
                                {localizedDissectResult.protocolMode === 'ethical_refusal'
                                  ? t('Alternatif balasan yang jujur', 'Honest reply alternative')
                                  : t('Balasan yang bisa dicopas', 'Ready-to-copy reply')}
                              </p>
                              <button
                                type="button"
                                onClick={() =>
                                  void copyDraftText(
                                    'single_reply',
                                    localizedDissectResult.suggestedReply,
                                  )
                                }
                                className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline whitespace-nowrap shrink-0 cursor-pointer text-[#0284C7] hover:text-[#0369A1]"
                              >
                                {copiedDraftKey === 'single_reply' ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-[#0369A1]" />
                                    <span>{t('Tersalin', 'Copied')}</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5" />
                                    <span>{t('Salin balasan', 'Copy reply')}</span>
                                  </>
                                )}
                              </button>
                            </div>
                            <p className="text-sm text-[#0C4A6E] leading-relaxed bg-[#F0F9FF] border border-[#BAE6FD] px-3.5 py-2.5">
                              &ldquo;{localizedDissectResult.suggestedReply}&rdquo;
                            </p>
                          </div>
                        )}

                      {/* Locked Walk-away footer reminder */}
                      <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 bg-[#F0F9FF]">
                        <span className="text-xs font-semibold text-[#0C4A6E]">
                          {t('Ingat harga mentokmu', 'Remember your max price')}
                        </span>
                        {scamAlert.isScamRisk ? (
                          <span className="text-xs font-semibold text-[#9F1239]">
                            {t(
                              'Jangan bayar atau transfer dulu; cek keaslian penjual dan barangnya.',
                              'Do not pay or transfer yet; verify the seller and item first.',
                            )}
                          </span>
                        ) : effectiveWalkAwayNum > 0 ? (
                          <span className="font-mono tabular-nums text-sm font-semibold text-[#9F1239]">
                            {formatRupiah(effectiveWalkAwayNum)}
                          </span>
                        ) : (
                          <span className="text-xs text-[#0369A1]">
                            {t(
                              'Isi harga mentokmu di atas sebelum lanjut menawar.',
                              'Fill in your max price above before continuing to bargain.',
                            )}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Compare with other listings (Buyer Mode Only) */}
              {resultMode === 'buyer' && (
                <div className="no-print p-4 sm:p-6 lg:p-8 space-y-4 bg-white min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-display text-base font-semibold text-[#0C4A6E]">
                        {t('Bandingkan dengan listing lain', 'Compare with other listings')}
                      </h3>
                      <p className="text-xs text-[#0369A1] mt-0.5 leading-relaxed">
                        {t(
                          'Tempel 1 atau 2 listing pembanding (nama, harga, kondisi, penjual) untuk melihat mana yang paling layak dipilih.',
                          'Paste 1 or 2 competitor listings (item name, price, condition, seller) to see which one offers the best value.',
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowCompareBox((prev) => !prev);
                        setCompareError(null);
                      }}
                      className="min-h-[38px] px-4 py-2 text-xs font-semibold border border-[#0284C7] text-[#0C4A6E] bg-white hover:bg-[#0284C7] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {showCompareBox
                        ? t('Tutup perbandingan', 'Close comparison')
                        : t('Bandingkan dengan listing lain', 'Compare with other listings')}
                    </button>
                  </div>

                  {showCompareBox && (
                    <div className="space-y-4 pt-2 border-t border-[#BAE6FD]">
                      <form onSubmit={handleCompareListings} className="space-y-3">
                        <div>
                          <label
                            htmlFor="compareListing1"
                            className="block text-xs font-semibold text-[#0C4A6E] mb-1"
                          >
                            {t('Listing pembanding 1', 'Competitor listing 1')}
                          </label>
                          <textarea
                            id="compareListing1"
                            rows={3}
                            maxLength={1400}
                            value={compareInput1}
                            onChange={(e) => {
                              setCompareInput1(e.target.value);
                              if (compareError) setCompareError(null);
                            }}
                            placeholder={t(
                              'Tempel teks listing 1 (nama barang, harga, kondisi, kelengkapan, lokasi, penjual) atau tautan...',
                              'Paste listing 1 details (item name, price, condition, accessories, city, seller) or link...',
                            )}
                            className="w-full px-3.5 py-2.5 text-sm bg-[#F0F9FF] border border-[#BAE6FD] focus:border-[#0284C7] focus:bg-white focus:outline-none resize-y"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="compareListing2"
                            className="block text-xs font-semibold text-[#0C4A6E] mb-1"
                          >
                            {t('Listing pembanding 2', 'Competitor listing 2')}{' '}
                            <span className="font-normal text-[#0369A1]">
                              ({t('opsional', 'optional')})
                            </span>
                          </label>
                          <textarea
                            id="compareListing2"
                            rows={3}
                            maxLength={1400}
                            value={compareInput2}
                            onChange={(e) => {
                              setCompareInput2(e.target.value);
                              if (compareError) setCompareError(null);
                            }}
                            placeholder={t(
                              'Tempel teks listing 2 bila ingin membandingkan dua pilihan sekaligus...',
                              'Paste listing 2 details if you want to compare two alternatives at once...',
                            )}
                            className="w-full px-3.5 py-2.5 text-sm bg-[#F0F9FF] border border-[#BAE6FD] focus:border-[#0284C7] focus:bg-white focus:outline-none resize-y"
                          />
                        </div>

                        {compareError && (
                          <p
                            role="alert"
                            className="text-xs text-[#9F1239] bg-[#FFF1F2] border border-[#9F1239] px-3 py-2"
                          >
                            {compareError}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <button
                            type="submit"
                            disabled={isComparing}
                            className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-[#0284C7] hover:bg-[#0369A1] transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
                          >
                            {isComparing
                              ? t('Membandingkan listing...', 'Comparing listings...')
                              : t(
                                  'Bandingkan dengan listing lain',
                                  'Compare with other listings',
                                )}
                          </button>
                          <span className="text-[11px] text-[#0369A1]">
                            {t(
                              'Tempel teks lengkap supaya hasilnya akurat; tautan saja tidak bisa dibuka otomatis.',
                              'Paste the full listing text for an accurate comparison; raw links cannot be fetched automatically.',
                            )}
                          </span>
                        </div>
                      </form>

                      {localizedCompareResult && (
                        <div className="border border-[#BAE6FD] bg-[#F0F9FF] divide-y divide-[#BAE6FD]">
                          {localizedCompareResult.needsMoreData ? (
                            <div
                              role="alert"
                              className="p-4 bg-[#FFF1F2] text-xs text-[#9F1239] space-y-1.5"
                            >
                              <p className="font-semibold">
                                {t(
                                  'Butuh data listing sebelum dibandingkan',
                                  'Listing details needed before comparing',
                                )}
                              </p>
                              <p className="leading-relaxed">
                                {localizedCompareResult.missingDataPrompt ||
                                  t(
                                    'Tolong tempel nama barang, harga, dan kondisi dari listing pembanding.',
                                    'Please paste the item name, price, and condition from the competitor listing.',
                                  )}
                              </p>
                            </div>
                          ) : (
                            <>
                              <div className="p-4 bg-[#E0F2FE] space-y-1">
                                <p className="font-display text-sm font-semibold text-[#0369A1]">
                                  {localizedCompareResult.bestChoiceLabel}
                                </p>
                                <p className="text-xs text-[#0369A1] leading-relaxed">
                                  {localizedCompareResult.bestChoiceSummary}
                                </p>
                              </div>

                              {localizedCompareResult.rankings.length > 0 && (
                                <div className="p-4 bg-white space-y-2.5">
                                  <p className="text-xs font-semibold text-[#0C4A6E]">
                                    {t('Urutan nilai terbaik', 'Best value ranking')}
                                  </p>
                                  <ol className="space-y-2">
                                    {localizedCompareResult.rankings.map((rank, idx) => (
                                      <li
                                        key={`${rank.label}_${idx}`}
                                        className="text-xs text-[#0C4A6E] leading-relaxed flex items-start gap-2.5"
                                      >
                                        <span className="font-mono tabular-nums font-semibold text-[#0C4A6E] shrink-0">
                                          #{idx + 1}
                                        </span>
                                        <div className="min-w-0">
                                          <span className="font-semibold text-[#0C4A6E]">
                                            {rank.label}
                                          </span>
                                          {rank.title && rank.title !== rank.label && (
                                            <span className="text-[#0369A1]"> ({rank.title})</span>
                                          )}
                                          {idx === 0 && (
                                            <span className="ml-1.5 px-1.5 py-0.5 text-[10px] font-semibold bg-[#E0F2FE] border border-[#7DD3FC] text-[#0369A1]">
                                              {t('Paling worth it', 'Best value')}
                                            </span>
                                          )}
                                          <span>: {rank.reason}</span>
                                        </div>
                                      </li>
                                    ))}
                                  </ol>
                                </div>
                              )}

                              {localizedCompareResult.tableRows.length > 0 && (
                                <div className="p-3.5 sm:p-4 bg-white min-w-0 max-w-full">
                                  {/* Mobile stacked comparison cards */}
                                  <div className="md:hidden space-y-3">
                                    {localizedCompareResult.tableRows.map((row, idx) => (
                                      <div
                                        key={`card_${row.label}_${idx}`}
                                        className="border border-[#BAE6FD] bg-[#F0F9FF] p-3 space-y-2 text-xs"
                                      >
                                        <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#BAE6FD]">
                                          <div className="min-w-0">
                                            <p className="font-semibold text-[#0C4A6E] break-words">
                                              {row.label}
                                            </p>
                                            <p className="text-[11px] text-[#0369A1] mt-0.5 break-words">
                                              {row.title}
                                            </p>
                                          </div>
                                          <span className="font-mono tabular-nums font-semibold text-[#0C4A6E] whitespace-nowrap shrink-0">
                                            {row.priceText}
                                          </span>
                                        </div>
                                        <dl className="grid grid-cols-1 gap-1.5 text-xs">
                                          <div className="flex items-start justify-between gap-3">
                                            <dt className="text-[#0369A1] shrink-0">
                                              {t('Kondisi', 'Condition')}
                                            </dt>
                                            <dd className="text-[#0C4A6E] text-right break-words min-w-0">
                                              {row.conditionText}
                                            </dd>
                                          </div>
                                          <div className="flex items-start justify-between gap-3">
                                            <dt className="text-[#0369A1] shrink-0">
                                              {t('Kelengkapan', 'Included items')}
                                            </dt>
                                            <dd className="text-[#0C4A6E] text-right break-words min-w-0">
                                              {row.completenessText}
                                            </dd>
                                          </div>
                                          <div className="flex items-start justify-between gap-3">
                                            <dt className="text-[#0369A1] shrink-0">
                                              {t('Lokasi', 'Location')}
                                            </dt>
                                            <dd className="text-[#0C4A6E] text-right break-words min-w-0">
                                              {row.locationText}
                                            </dd>
                                          </div>
                                          <div className="flex items-start justify-between gap-3">
                                            <dt className="text-[#0369A1] shrink-0">
                                              {t('Penjual', 'Seller')}
                                            </dt>
                                            <dd className="text-[#0C4A6E] text-right break-words min-w-0">
                                              {row.sellerTrustText}
                                            </dd>
                                          </div>
                                        </dl>
                                      </div>
                                    ))}
                                  </div>

                                  {/* Desktop / Tablet comparison table */}
                                  <div className="hidden md:block overflow-x-auto max-w-full">
                                    <table className="w-full text-left border-collapse text-xs">
                                      <thead>
                                        <tr className="border-b border-[#BAE6FD] text-[11px] font-mono text-[#0369A1]">
                                          <th className="py-2 pr-3 font-medium">Listing</th>
                                          <th className="py-2 px-3 font-medium whitespace-nowrap">
                                            {t('Harga', 'Price')}
                                          </th>
                                          <th className="py-2 px-3 font-medium">
                                            {t('Kondisi', 'Condition')}
                                          </th>
                                          <th className="py-2 px-3 font-medium">
                                            {t('Kelengkapan', 'Included items')}
                                          </th>
                                          <th className="py-2 px-3 font-medium">
                                            {t('Lokasi', 'Location')}
                                          </th>
                                          <th className="py-2 pl-3 font-medium">
                                            {t('Penjual', 'Seller')}
                                          </th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-[#BAE6FD]">
                                        {localizedCompareResult.tableRows.map((row, idx) => (
                                          <tr key={`${row.label}_${idx}`}>
                                            <td className="py-2.5 pr-3 align-top">
                                              <p className="font-semibold text-[#0C4A6E]">
                                                {row.label}
                                              </p>
                                              <p className="text-[11px] text-[#0369A1] mt-0.5">
                                                {row.title}
                                              </p>
                                            </td>
                                            <td className="py-2.5 px-3 align-top font-mono tabular-nums font-semibold text-[#0C4A6E] whitespace-nowrap">
                                              {row.priceText}
                                            </td>
                                            <td className="py-2.5 px-3 align-top text-[#0C4A6E]">
                                              {row.conditionText}
                                            </td>
                                            <td className="py-2.5 px-3 align-top text-[#0C4A6E]">
                                              {row.completenessText}
                                            </td>
                                            <td className="py-2.5 px-3 align-top text-[#0C4A6E]">
                                              {row.locationText}
                                            </td>
                                            <td className="py-2.5 pl-3 align-top text-[#0C4A6E]">
                                              {row.sellerTrustText}
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                </div>
                              )}

                              {localizedCompareResult.missingInfoNotes.length > 0 && (
                                <div className="p-4 bg-[#F0F9FF] space-y-1">
                                  <p className="text-[11px] font-semibold text-[#0369A1]">
                                    {t(
                                      'Bagian yang belum bisa dicek (datanya tidak tertulis):',
                                      'Details that could not be checked (not stated in the listing):',
                                    )}
                                  </p>
                                  <ul className="list-disc pl-4 space-y-0.5 text-xs text-[#0369A1]">
                                    {localizedCompareResult.missingInfoNotes.map((note, idx) => (
                                      <li key={idx}>{note}</li>
                                    ))}
                                  </ul>
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
