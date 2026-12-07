import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  AnalysisMode,
  CurrencyCode,
  Language,
  OutcomeStatus,
  PriceAnalysisRecord,
  SparringSessionRecord,
} from '../types/tawar';
import {
  channelLabel,
  convertFromRp,
  downloadCsv,
  formatDateId,
  formatNumericInput,
  formatRupiah,
  parseRupiahInput,
  sanitizePriceInputText,
  scrubProsePriceFormats,
  translateCategoryLabel,
  verdictMeta,
} from '../lib/format';
import { getSavedChecklistDetailForRecord } from '../lib/inspectionChecklist';
import { computeDeviationPct } from '../lib/pricingEngine';
import {
  clearRejectedChecksHistory,
  deleteRejectedCheckHistoryItem,
  loadRejectedChecksHistory,
  type RejectedCheckHistoryItem,
} from '../lib/coverageGate';
import { useLanguage } from '../lib/i18n';

interface HistoryViewProps {
  isSignedIn: boolean;
  analyses: PriceAnalysisRecord[];
  sparringSessions: SparringSessionRecord[];
  isLoading: boolean;
  onRecordOutcome: (
    analysisId: string,
    outcomeStatus: 'deal' | 'walked_away',
    finalDealPrice: number,
    outcomeNotes: string,
  ) => Promise<void>;
  onDeleteAnalysis: (analysisId: string) => Promise<void>;
  onDeleteSparringSession: (sessionId: string) => Promise<void>;
  onOpenAnalysis: (record: PriceAnalysisRecord) => void;
  onReauditRecord: (record: PriceAnalysisRecord) => void;
  onSubmitDealToReceipts: (record: PriceAnalysisRecord) => void;
  onStartSparringFromRecord: (record: PriceAnalysisRecord) => void;
  onRequireSignIn: () => void;
}

function personaLabel(persona: string, lang: Language): string {
  const mapId: Record<string, string> = {
    stubborn: 'Keras Kepala',
    friendly: 'Ramah & Fleksibel',
    sly: 'Licik & Taktis',
    store_clerk: 'Profesional Toko',
  };
  const mapEn: Record<string, string> = {
    stubborn: 'Stubborn',
    friendly: 'Friendly & Flexible',
    sly: 'Sly & Tactical',
    store_clerk: 'Store Clerk',
  };
  return (lang === 'en' ? mapEn[persona] : mapId[persona]) || persona;
}

function localizeHistoryVerdictSummary(
  record: PriceAnalysisRecord,
  lang: Language,
  currency: CurrencyCode,
): string {
  if (record.fairMax <= 0 || record.fairMedian <= 0) {
    return lang === 'en'
      ? `No verified market prices found yet for ${record.itemName} in ${record.city}.`
      : `Belum ditemukan harga pasar yang bisa dicek untuk ${record.itemName} di ${record.city}.`;
  }
  const devPct = computeDeviationPct(record.askingPrice, record.fairMedian);
  const absDevEn = devPct !== null ? Math.abs(devPct).toFixed(1) : '0.0';
  const absDevId = absDevEn.replace('.', ',');

  if (lang === 'en') {
    if (record.askingPrice <= 0) {
      return `For ${record.itemName} in ${record.city}, the fair price range is ${formatRupiah(record.fairMin, currency)} to ${formatRupiah(record.fairMax, currency)} with a middle market price of ${formatRupiah(record.fairMedian, currency)}.`;
    }
    if (record.verdictCode === 'overpriced') {
      return `For ${record.itemName} in ${record.city}, the asking price of ${formatRupiah(record.askingPrice, currency)} is above the fair price range (${formatRupiah(record.fairMin, currency)} to ${formatRupiah(record.fairMax, currency)}, ${absDevEn}% above the middle market price of ${formatRupiah(record.fairMedian, currency)}).`;
    }
    if (record.verdictCode === 'underpriced') {
      return `For ${record.itemName} in ${record.city}, the asking price of ${formatRupiah(record.askingPrice, currency)} is below the fair price range (${formatRupiah(record.fairMin, currency)} to ${formatRupiah(record.fairMax, currency)}, ${absDevEn}% below the middle market price of ${formatRupiah(record.fairMedian, currency)}).`;
    }
    return `For ${record.itemName} in ${record.city}, the asking price of ${formatRupiah(record.askingPrice, currency)} is within the fair price range of ${formatRupiah(record.fairMin, currency)} to ${formatRupiah(record.fairMax, currency)} (middle market price ${formatRupiah(record.fairMedian, currency)}).`;
  }

  if (record.askingPrice <= 0) {
    return `Untuk ${record.itemName} di ${record.city}, kisaran harga yang wajar adalah ${formatRupiah(record.fairMin, currency)} sampai ${formatRupiah(record.fairMax, currency)} dengan harga tengah pasar ${formatRupiah(record.fairMedian, currency)}.`;
  }
  if (record.verdictCode === 'overpriced') {
    return `Untuk ${record.itemName} di ${record.city}, harga tawaran ${formatRupiah(record.askingPrice, currency)} berada di atas kisaran harga yang wajar (${formatRupiah(record.fairMin, currency)} sampai ${formatRupiah(record.fairMax, currency)}, ${absDevId}% di atas harga tengah pasar ${formatRupiah(record.fairMedian, currency)}).`;
  }
  if (record.verdictCode === 'underpriced') {
    return `Untuk ${record.itemName} di ${record.city}, harga tawaran ${formatRupiah(record.askingPrice, currency)} berada di bawah kisaran harga yang wajar (${formatRupiah(record.fairMin, currency)} sampai ${formatRupiah(record.fairMax, currency)}, ${absDevId}% di bawah harga tengah pasar ${formatRupiah(record.fairMedian, currency)}).`;
  }
  return `Untuk ${record.itemName} di ${record.city}, harga tawaran ${formatRupiah(record.askingPrice, currency)} berada di dalam kisaran harga yang wajar ${formatRupiah(record.fairMin, currency)} sampai ${formatRupiah(record.fairMax, currency)} (harga tengah pasar ${formatRupiah(record.fairMedian, currency)}).`;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  isSignedIn,
  analyses,
  sparringSessions,
  isLoading,
  onRecordOutcome,
  onDeleteAnalysis,
  onDeleteSparringSession,
  onOpenAnalysis,
  onReauditRecord,
  onSubmitDealToReceipts,
  onStartSparringFromRecord,
  onRequireSignIn,
}) => {
  const { lang, t, currency, currencySymbol } = useLanguage();
  const [modeFilter, setModeFilter] = useState<'all' | AnalysisMode>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | OutcomeStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmDeleteSparringId, setConfirmDeleteSparringId] = useState<string | null>(null);
  const [expandedSparringId, setExpandedSparringId] = useState<string | null>(null);
  const [expandedChecklistId, setExpandedChecklistId] = useState<string | null>(null);

  const [outcomeChoice, setOutcomeChoice] = useState<'deal' | 'walked_away'>('deal');
  const [dealPriceText, setDealPriceText] = useState('');
  const [outcomeNotes, setOutcomeNotes] = useState('');
  const [outcomeError, setOutcomeError] = useState<string | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const [rejectedChecks, setRejectedChecks] = useState<RejectedCheckHistoryItem[]>(() =>
    loadRejectedChecksHistory(),
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setConfirmDeleteId(null);
        setConfirmDeleteSparringId(null);
        setEditingId(null);
        setOutcomeError(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const metrics = useMemo(() => {
    const totalCount = analyses.length;
    const closedDeals = analyses.filter((a) => a.outcomeStatus === 'deal' && a.finalDealPrice > 0);
    const totalBuyerSavings = closedDeals
      .filter((a) => a.mode === 'buyer' && a.askingPrice > a.finalDealPrice)
      .reduce((sum, a) => sum + (a.askingPrice - a.finalDealPrice), 0);
    const totalSellerOptimization = closedDeals
      .filter((a) => a.mode === 'seller' && a.fairMin > 0 && a.finalDealPrice > a.fairMin)
      .reduce((sum, a) => sum + (a.finalDealPrice - a.fairMin), 0);
    const avgConfidence =
      totalCount > 0
        ? Math.round(analyses.reduce((sum, a) => sum + a.confidenceScore, 0) / totalCount)
        : 0;
    return {
      totalCount,
      closedCount: closedDeals.length,
      totalImpactRp: totalBuyerSavings + totalSellerOptimization,
      avgConfidence,
    };
  }, [analyses]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return analyses.filter((a) => {
      if (modeFilter !== 'all' && a.mode !== modeFilter) return false;
      if (statusFilter !== 'all' && a.outcomeStatus !== statusFilter) return false;
      if (!q) return true;
      return `${a.itemName} ${a.city} ${a.category}`.toLowerCase().includes(q);
    });
  }, [analyses, modeFilter, statusFilter, searchQuery]);

  const hasActiveFilters = Boolean(
    modeFilter !== 'all' || statusFilter !== 'all' || searchQuery.trim(),
  );

  const exportHistoryCsv = () => {
    const includeConv = currency !== 'IDR';
    const headers =
      lang === 'en'
        ? [
            'Date',
            'Role',
            'Item',
            'Category',
            'City',
            'Channel',
            'Asking Price (Rp)',
            ...(includeConv ? [`Asking Price (${currency})`] : []),
            'Fair Min (Rp)',
            ...(includeConv ? [`Fair Min (${currency})`] : []),
            'Median Price (Rp)',
            ...(includeConv ? [`Median Price (${currency})`] : []),
            'Fair Max (Rp)',
            ...(includeConv ? [`Fair Max (${currency})`] : []),
            'Price Verdict',
            'Confidence (%)',
            'Deal Status',
            'Final Price (Rp)',
            ...(includeConv ? [`Final Price (${currency})`] : []),
            'Outcome Notes',
          ]
        : [
            'Tanggal',
            'Peran',
            'Barang',
            'Kategori',
            'Kota',
            'Tempat Transaksi',
            'Harga Awal (Rp)',
            ...(includeConv ? [`Harga Awal (${currency})`] : []),
            'Kisaran Min (Rp)',
            ...(includeConv ? [`Kisaran Min (${currency})`] : []),
            'Harga Tengah (Rp)',
            ...(includeConv ? [`Harga Tengah (${currency})`] : []),
            'Kisaran Maks (Rp)',
            ...(includeConv ? [`Kisaran Maks (${currency})`] : []),
            'Status Harga',
            'Seberapa Yakin (%)',
            'Status Tawar',
            'Harga Akhir (Rp)',
            ...(includeConv ? [`Harga Akhir (${currency})`] : []),
            'Catatan Hasil',
          ];
    downloadCsv(
      `wargain-history-${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      filtered.map((a) => [
        formatDateId(a.createdAtMs, lang),
        a.mode === 'seller' ? t('Penjual', 'Seller') : t('Pembeli', 'Buyer'),
        a.itemName,
        translateCategoryLabel(a.category, lang),
        a.city,
        channelLabel(a.channel, lang),
        a.askingPrice,
        ...(includeConv ? [Number(convertFromRp(a.askingPrice, currency).toFixed(2))] : []),
        a.fairMin,
        ...(includeConv ? [Number(convertFromRp(a.fairMin, currency).toFixed(2))] : []),
        a.fairMedian,
        ...(includeConv ? [Number(convertFromRp(a.fairMedian, currency).toFixed(2))] : []),
        a.fairMax,
        ...(includeConv ? [Number(convertFromRp(a.fairMax, currency).toFixed(2))] : []),
        verdictMeta(a.verdictCode, lang).label,
        a.confidenceScore,
        a.outcomeStatus === 'deal'
          ? t('Jadi Transaksi', 'Deal Closed')
          : a.outcomeStatus === 'walked_away'
            ? t('Batal / Mundur', 'Walked Away')
            : t('Menunggu Hasil', 'Pending'),
        a.finalDealPrice,
        ...(includeConv ? [Number(convertFromRp(a.finalDealPrice, currency).toFixed(2))] : []),
        a.outcomeNotes,
      ]),
    );
  };

  const submitOutcome = async (analysisId: string) => {
    setOutcomeError(null);
    const dealPriceNum =
      outcomeChoice === 'deal' ? parseRupiahInput(dealPriceText, currency) : 0;
    if (outcomeChoice === 'deal' && dealPriceNum <= 0) {
      setOutcomeError(
        t(
          `Masukkan nominal harga deal final yang valid (lebih dari ${formatRupiah(0)}).`,
          `Enter a valid final deal price (greater than ${formatRupiah(0)}).`,
        ),
      );
      return;
    }

    setIsUpdating(true);
    try {
      await onRecordOutcome(analysisId, outcomeChoice, dealPriceNum, outcomeNotes.trim());
      setEditingId(null);
      setDealPriceText('');
      setOutcomeNotes('');
    } catch (err) {
      setOutcomeError(
        err instanceof Error
          ? err.message
          : t(
              'Gagal menyimpan hasil negosiasi. Coba lagi.',
              'Failed to save bargaining outcome. Please try again.',
            ),
      );
    } finally {
      setIsUpdating(false);
    }
  };

  if (!isSignedIn) {
    return (
      <div className="bg-white border border-[#BAE6FD] p-10 max-w-2xl">
        <p className="text-xs font-mono text-[#0369A1] mb-2">
          {t('Riwayat & Optimasi Negosiasi', 'History & Bargaining Tracker')}
        </p>
        <h1 className="font-display text-2xl font-semibold text-[#0C4A6E] mb-3">
          {t(
            'Masuk dengan Google untuk melacak performa tawar-menawar Anda',
            'Sign in with Google to track your bargaining History and savings',
          )}
        </h1>
        <p className="text-sm text-[#0C4A6E] leading-relaxed mb-6">
          {t(
            'Setiap hasil cek harga dan transaksi yang Anda catat tersimpan aman di akun Anda dan membantu mempertajam saran tawar di transaksi berikutnya.',
            'Every price check and deal outcome you log is saved securely to your account and helps sharpen bargaining targets for future checks.',
          )}
        </p>
        <button
          type="button"
          onClick={onRequireSignIn}
          className="px-5 py-2.5 text-sm font-semibold bg-[#0284C7] text-white hover:bg-[#0369A1] cursor-pointer"
        >
          {t('Masuk dengan Google', 'Sign in with Google')}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header & KPI Strip */}
      <div className="pb-6 border-b border-[#BAE6FD] space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-mono text-[#0369A1] mb-2">
              {t(
                'Arsip Terenkripsi Akun · Optimasi Harga Masa Depan',
                'Account History · Saved Price Checks & Deal Outcomes',
              )}
            </p>
            <h1 className="font-display text-3xl lg:text-4xl font-semibold tracking-tight text-[#0C4A6E]">
              {t('Riwayat', 'History')}
            </h1>
          </div>
          {filtered.length > 0 && (
            <button
              type="button"
              onClick={exportHistoryCsv}
              className="min-h-[38px] px-3.5 py-2 text-xs font-medium border border-[#BAE6FD] bg-white text-[#0C4A6E] hover:bg-[#E0F2FE] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>
                {t(`Ekspor CSV (${filtered.length})`, `Export CSV (${filtered.length})`)}
              </span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 pt-4 border-t border-[#BAE6FD]">
          <div>
            <p className="text-xs text-[#0369A1]">
              {t('Total Cek Harga Tersimpan', 'Total Price Checks Saved')}
            </p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-[#0C4A6E] mt-1">
              {metrics.totalCount}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#0369A1]">
              {t('Transaksi Tercatat', 'Recorded Deals')}
            </p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-[#0369A1] mt-1">
              {metrics.closedCount}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#0369A1]">
              {t('Total Penghematan / Selisih', 'Total Savings / Value Gained')}
            </p>
            <p
              className={`font-mono tabular-nums text-2xl font-semibold mt-1 ${
                metrics.totalImpactRp > 0
                  ? 'text-[#0284C7]'
                  : metrics.totalImpactRp < 0
                    ? 'text-[#9F1239]'
                    : 'text-[#0C4A6E]'
              }`}
            >
              {formatRupiah(metrics.totalImpactRp)}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#0369A1]">
              {t('Rata-Rata Seberapa Yakin', 'Average Confidence')}
            </p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-[#0C4A6E] mt-1">
              {metrics.avgConfidence}%
            </p>
          </div>
        </div>
      </div>

      {/* Analyses History Table */}
      <section className="bg-white border border-[#BAE6FD]">
        <div className="px-6 py-4 border-b border-[#BAE6FD] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 border border-[#BAE6FD] p-0.5">
              {(['all', 'buyer', 'seller'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setModeFilter(tab)}
                  className={`px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    modeFilter === tab
                      ? 'bg-[#0284C7] text-white'
                      : 'text-[#0369A1] hover:text-[#0C4A6E]'
                  }`}
                >
                  {tab === 'all'
                    ? t('Semua Peran', 'All Roles')
                    : tab === 'buyer'
                      ? t('Pembeli', 'Buyer')
                      : t('Penjual', 'Seller')}
                </button>
              ))}
            </div>

            <select
              aria-label={t('Filter status negosiasi', 'Filter deal status')}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | OutcomeStatus)}
              className="px-2.5 py-1.5 text-xs border border-[#BAE6FD] bg-white focus:border-[#0284C7] focus:outline-none"
            >
              <option value="all">{t('Semua Status', 'All Statuses')}</option>
              <option value="pending">{t('Menunggu Hasil', 'Pending Outcome')}</option>
              <option value="deal">{t('Jadi Transaksi', 'Deal Closed')}</option>
              <option value="walked_away">{t('Batal / Mundur', 'Walked Away')}</option>
            </select>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#0369A1] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('Cari nama barang atau kota...', 'Search item name or city...')}
              className="pl-8 pr-3 py-1.5 text-xs border border-[#BAE6FD] focus:border-[#0284C7] focus:outline-none w-full sm:w-60"
            />
          </div>
        </div>

        {isLoading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-14 bg-[#F0F9FF] animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-medium text-[#0C4A6E]">
              {hasActiveFilters
                ? t(
                    'Tidak ada riwayat analisis yang cocok dengan filter saat ini',
                    'No saved price checks match the current filters',
                  )
                : t('Belum ada riwayat analisis harga', 'No price check History yet')}
            </p>
            <p className="text-xs text-[#0369A1]">
              {hasActiveFilters
                ? t(
                    'Ubah kata kunci pencarian atau reset filter untuk melihat seluruh arsip Anda.',
                    'Change your search keywords or reset filters to view all saved checks.',
                  )
                : t(
                    'Jalankan cek harga pertama Anda di halaman Cek Harga untuk menyimpan riwayat secara otomatis.',
                    'Run your first price check on the Price Check tab to save it automatically to History.',
                  )}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setModeFilter('all');
                  setStatusFilter('all');
                  setSearchQuery('');
                }}
                className="px-3.5 py-1.5 text-xs font-semibold border border-[#0284C7] text-[#0C4A6E] hover:bg-[#0284C7] hover:text-white cursor-pointer"
              >
                {t('Reset Filter', 'Reset Filters')}
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-[#BAE6FD]">
            {filtered.map((item) => {
              const isEditing = editingId === item.id;
              const isChecklistOpen = expandedChecklistId === item.id;
              const checklistDetail =
                item.mode === 'buyer'
                  ? getSavedChecklistDetailForRecord(
                      item.id,
                      item.itemName,
                      item.category,
                      item.sellerReason,
                      item.askingPrice,
                      lang,
                      item.inspectionExtrasId,
                      item.inspectionExtrasEn,
                      item.checkedChecklistIds,
                      item.declaredCondition,
                    )
                  : null;
              const savedAmount =
                item.outcomeStatus === 'deal' && item.finalDealPrice > 0 && item.askingPrice > 0
                  ? item.mode === 'buyer'
                    ? item.askingPrice - item.finalDealPrice
                    : item.finalDealPrice - item.fairMin
                  : null;

              return (
                <div key={item.id} className="p-6 hover:bg-[#F0F9FF] transition-colors space-y-4">
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#0369A1]">
                        <span className="font-semibold text-[#0C4A6E]">
                          {item.mode === 'seller'
                            ? t('Penjual', 'Seller')
                            : t('Pembeli', 'Buyer')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{item.city}</span>
                        <span aria-hidden="true">·</span>
                        <span>{channelLabel(item.channel, lang)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {formatDateId(item.createdAtMs, lang)}
                        </span>
                        {checklistDetail && checklistDetail.checkedCount > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums text-[#0369A1] font-medium">
                              {t(
                                `${checklistDetail.checkedCount}/${checklistDetail.totalCount} hal dicek`,
                                `${checklistDetail.checkedCount}/${checklistDetail.totalCount} checked`,
                              )}
                            </span>
                          </>
                        )}
                      </div>
                      <h3 className="font-display text-lg font-semibold text-[#0C4A6E]">
                        {item.itemName}
                      </h3>
                      <p className="text-xs text-[#0C4A6E] max-w-2xl leading-relaxed">
                        {localizeHistoryVerdictSummary(item, lang, currency)}
                      </p>
                    </div>

                    <div className="flex flex-wrap lg:flex-nowrap items-start gap-6 shrink-0">
                      <div className="text-left lg:text-right">
                        <p className="text-[11px] font-mono text-[#0369A1]">
                          {t('Kisaran harga yang wajar', 'Fair price range')}
                        </p>
                        <p className="font-mono tabular-nums text-sm font-semibold text-[#0C4A6E]">
                          {formatRupiah(item.fairMin)} {t('sampai', 'to')}{' '}
                          {formatRupiah(item.fairMax)}
                        </p>
                        <p className="text-xs mt-1 flex flex-wrap items-center gap-1.5 lg:justify-end">
                          <span
                            className={`inline-block px-2 py-0.5 border font-semibold ${verdictMeta(item.verdictCode, lang).badgeBgClass}`}
                          >
                            {verdictMeta(item.verdictCode, lang).label}
                          </span>
                          <span className="text-[#0369A1] font-mono tabular-nums">
                            {item.confidenceScore}% {t('yakin', 'confident')}
                          </span>
                        </p>
                      </div>

                      <div className="text-left lg:text-right">
                        <p className="text-[11px] font-mono text-[#0369A1]">
                          {t('Status Tawar', 'Deal Status')}
                        </p>
                        {item.outcomeStatus === 'deal' ? (
                          <>
                            <p className="font-mono tabular-nums text-sm font-semibold text-[#0C4A6E]">
                              {t('Jadi', 'Closed at')} {formatRupiah(item.finalDealPrice)}
                            </p>
                            {savedAmount !== null && savedAmount !== 0 && (
                              <p
                                className={`text-xs font-mono tabular-nums font-semibold ${
                                  savedAmount > 0 ? 'text-[#0284C7]' : 'text-[#9F1239]'
                                }`}
                              >
                                {savedAmount > 0
                                  ? item.mode === 'buyer'
                                    ? t('Hemat ', 'Saved ')
                                    : t('Untung lebih ', 'Gained ')
                                  : t('Selisih lebih ', 'Overpaid ')}
                                {formatRupiah(Math.abs(savedAmount))}
                              </p>
                            )}
                          </>
                        ) : item.outcomeStatus === 'walked_away' ? (
                          <p className="text-sm font-medium text-[#0369A1]">
                            {t('Batal / Mundur', 'Walked Away')}
                          </p>
                        ) : (
                          <p className="text-sm font-medium text-[#0369A1]">
                            {t('Menunggu Hasil', 'Pending Outcome')}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  {item.outcomeNotes && (
                    <p className="text-xs text-[#0369A1] bg-[#F0F9FF] px-3 py-2 border border-[#BAE6FD]">
                      {t('Catatan hasil:', 'Outcome notes:')} {item.outcomeNotes}
                    </p>
                  )}

                  {/* Row Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <div className="flex flex-wrap items-center gap-4 text-xs">
                      <button
                        type="button"
                        onClick={() => onReauditRecord(item)}
                        className="px-2.5 py-1 bg-[#0284C7] text-white font-semibold hover:bg-[#0369A1] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>{t('Cek lagi', 'Check again')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenAnalysis(item)}
                        className="font-semibold underline cursor-pointer text-[#0284C7] hover:text-[#0369A1]"
                      >
                        {t('Buka Detail Hasil', 'Open Full Result')}
                      </button>
                      {checklistDetail && checklistDetail.totalCount > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedChecklistId(isChecklistOpen ? null : item.id)
                          }
                          aria-expanded={isChecklistOpen}
                          className="font-semibold inline-flex items-center gap-1 cursor-pointer text-[#0284C7] hover:text-[#0369A1]"
                        >
                          <span>
                            {t(
                              `Daftar Cek (${checklistDetail.checkedCount}/${checklistDetail.totalCount})`,
                              `Checklist (${checklistDetail.checkedCount}/${checklistDetail.totalCount})`,
                            )}
                          </span>
                          {isChecklistOpen ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onStartSparringFromRecord(item)}
                        className="font-semibold hover:underline inline-flex items-center gap-1 cursor-pointer text-[#0284C7] hover:text-[#0369A1]"
                      >
                        <span>{t('Simulasi Tawar', 'Bargaining Practice')}</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                      {item.outcomeStatus === 'deal' && item.finalDealPrice > 0 && (
                        <button
                          type="button"
                          onClick={() => onSubmitDealToReceipts(item)}
                          className="font-semibold hover:underline cursor-pointer text-[#0284C7] hover:text-[#0369A1]"
                        >
                          {t('Unggah Bukti Bayar Ini', 'Upload Receipt for This Deal')}
                        </button>
                      )}
                      {item.outcomeStatus === 'pending' && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(isEditing ? null : item.id);
                            setOutcomeChoice('deal');
                            setDealPriceText(
                              formatNumericInput(
                                item.negotiationPlan.targetPrice || item.fairMedian,
                                currency,
                              ),
                            );
                            setOutcomeNotes('');
                            setOutcomeError(null);
                          }}
                          className="font-semibold hover:underline cursor-pointer text-[#0284C7] hover:text-[#0369A1]"
                        >
                          {isEditing
                            ? t('Tutup Form Hasil', 'Close Outcome Form')
                            : t('Catat Hasil Deal', 'Record Deal Outcome')}
                        </button>
                      )}
                    </div>

                    {confirmDeleteId === item.id ? (
                      <div className="flex items-center gap-2 text-xs">
                        <span className="text-[#0369A1]">
                          {t('Yakin hapus?', 'Delete this record?')}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            void onDeleteAnalysis(item.id);
                          }}
                          className="px-2.5 py-1 bg-[#9F1239] text-white font-semibold cursor-pointer"
                        >
                          {t('Ya, Hapus', 'Yes, Delete')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-1 border border-[#BAE6FD] text-[#0C4A6E] cursor-pointer"
                        >
                          {t('Batal', 'Cancel')}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        className="text-xs text-[#0369A1] hover:text-[#9F1239] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{t('Hapus', 'Delete')}</span>
                      </button>
                    )}
                  </div>

                  {/* Expandable Saved Checklist Detail */}
                  {checklistDetail && (
                    <div
                      aria-hidden={!isChecklistOpen}
                      className={`grid grid-cols-[minmax(0,1fr)] transition-[grid-template-rows,opacity,visibility] duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                        isChecklistOpen
                          ? 'grid-rows-[1fr] opacity-100 visible'
                          : 'grid-rows-[0fr] opacity-0 invisible pointer-events-none'
                      }`}
                    >
                      <div className="min-h-0 min-w-0 overflow-hidden">
                        <div className="pt-4 border-t border-[#BAE6FD] space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-[#0C4A6E]">
                              {t('Yang perlu dicek sebelum bayar', 'What to check before you pay')}{' '}
                              ({checklistDetail.categoryLabel})
                            </span>
                            <span className="font-mono tabular-nums text-[#0369A1]">
                              {t(
                                `${checklistDetail.checkedCount}/${checklistDetail.totalCount} sudah dicek`,
                                `${checklistDetail.checkedCount}/${checklistDetail.totalCount} checked`,
                              )}
                            </span>
                          </div>
                          <ul className="space-y-1.5">
                            {checklistDetail.items.map((chk) => {
                              const isChecked = checklistDetail.checkedIds.includes(chk.id);
                              return (
                                <li
                                  key={chk.id}
                                  className={`flex items-start gap-2.5 px-3 py-2 border text-xs ${
                                    isChecked
                                      ? 'bg-[#E0F2FE] border-[#7DD3FC] text-[#0369A1]'
                                      : 'bg-[#F0F9FF] border-[#BAE6FD] text-[#0C4A6E]'
                                  }`}
                                >
                                  <span
                                    aria-hidden="true"
                                    className={`mt-0.5 w-4 h-4 shrink-0 border flex items-center justify-center ${
                                      isChecked
                                        ? 'bg-[#0284C7] border-[#0284C7] text-white'
                                        : 'bg-white border-[#7DD3FC]'
                                    }`}
                                  >
                                    {isChecked && <Check className="w-3 h-3" />}
                                  </span>
                                  <div className="min-w-0 flex-1 space-y-0.5">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className={isChecked ? 'line-through opacity-80' : ''}>
                                        {chk.label}
                                      </span>
                                      {chk.source === 'ai_specific' && (
                                        <span className="text-[10px] font-mono text-[#0369A1] border border-[#7DD3FC] bg-white px-1.5 py-0.5 whitespace-nowrap">
                                          {t('Khusus barang ini', 'Specific to this item')}
                                        </span>
                                      )}
                                    </div>
                                    {chk.sellerClaimNotice && (
                                      <p className="text-[11px] text-[#9F1239]">
                                        {chk.sellerClaimNotice}
                                      </p>
                                    )}
                                  </div>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Inline Outcome Recorder */}
                  {isEditing && (
                    <div className="pt-4 border-t border-[#BAE6FD] space-y-3">
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                        <div className="md:col-span-3">
                          <label className="block text-xs font-semibold text-[#0C4A6E] mb-1">
                            {t('Hasil Akhir', 'Final Outcome')}
                          </label>
                          <select
                            value={outcomeChoice}
                            onChange={(e) => {
                              setOutcomeChoice(e.target.value as 'deal' | 'walked_away');
                              setOutcomeError(null);
                            }}
                            className="w-full px-3 py-2 text-xs border border-[#BAE6FD] bg-white focus:border-[#0284C7] focus:outline-none"
                          >
                            <option value="deal">{t('Jadi Transaksi', 'Deal Closed')}</option>
                            <option value="walked_away">
                              {t('Batal / Mundur', 'Walked Away')}
                            </option>
                          </select>
                        </div>

                        {outcomeChoice === 'deal' && (
                          <div className="md:col-span-3">
                            <label className="block text-xs font-semibold text-[#0C4A6E] mb-1">
                              {t(
                                `Harga Akhir (${currencySymbol})`,
                                `Final Price (${currencySymbol})`,
                              )}
                            </label>
                            <input
                              type="text"
                              inputMode={currency === 'IDR' ? 'numeric' : 'decimal'}
                              value={dealPriceText}
                              onChange={(e) => {
                                setDealPriceText(sanitizePriceInputText(e.target.value, currency));
                                setOutcomeError(null);
                              }}
                              className="w-full px-3 py-2 text-xs font-mono tabular-nums border border-[#BAE6FD] focus:border-[#0284C7] focus:outline-none"
                            />
                          </div>
                        )}

                        <div
                          className={
                            outcomeChoice === 'deal' ? 'md:col-span-4' : 'md:col-span-7'
                          }
                        >
                          <label className="block text-xs font-semibold text-[#0C4A6E] mb-1">
                            {t('Catatan Singkat (Opsional)', 'Short Note (Optional)')}
                          </label>
                          <input
                            type="text"
                            maxLength={400}
                            value={outcomeNotes}
                            onChange={(e) => setOutcomeNotes(e.target.value)}
                            placeholder={t(
                              'Misal: Penjual mau turun setelah ditunjukkan 3 harga di Tokopedia',
                              'e.g. Seller lowered price after seeing 3 Tokopedia listings',
                            )}
                            className="w-full px-3 py-2 text-xs border border-[#BAE6FD] focus:border-[#0284C7] focus:outline-none"
                          />
                        </div>

                        <div className="md:col-span-2">
                          <button
                            type="button"
                            disabled={isUpdating}
                            onClick={() => void submitOutcome(item.id)}
                            className="w-full py-2 px-3 text-xs font-semibold bg-[#0284C7] text-white hover:bg-[#0369A1] cursor-pointer disabled:opacity-60"
                          >
                            {isUpdating
                              ? t('Menyimpan...', 'Saving...')
                              : t('Simpan Hasil', 'Save Outcome')}
                          </button>
                        </div>
                      </div>

                      {outcomeError && (
                        <p className="text-xs text-[#9F1239] bg-[#FFF1F2] border border-[#9F1239] px-3 py-2">
                          {outcomeError}
                        </p>
                      )}
                      <p className="text-[11px] text-[#0369A1]">
                        {t(
                          'Pastikan angkanya sudah benar. Setelah disimpan, hasil tawar dikunci di riwayat agar hitungan penghematan tetap akurat.',
                          'Double-check the amount before saving. Once saved, the deal outcome is locked in History so your savings metrics stay accurate.',
                        )}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Saved Sparring Sessions with Expandable Transcript Inspector & Safe Delete */}
      {sparringSessions.length > 0 && (
        <section className="bg-white border border-[#BAE6FD]">
          <div className="px-6 py-4 border-b border-[#BAE6FD] flex items-center justify-between gap-4">
            <h2 className="font-display text-base font-semibold text-[#0C4A6E]">
              {t('Arsip Sesi Latihan Simulasi Tawar', 'Saved Bargaining Practice Sessions')}
            </h2>
            <span className="text-xs font-mono tabular-nums text-[#0369A1]">
              {t(
                `${sparringSessions.length} sesi tersimpan`,
                `${sparringSessions.length} sessions saved`,
              )}
            </span>
          </div>
          <div className="divide-y divide-[#BAE6FD]">
            {sparringSessions.map((s) => {
              const isExpanded = expandedSparringId === s.id;
              return (
                <div key={s.id} className="p-6 space-y-3 hover:bg-[#F0F9FF] transition-colors">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-[#0C4A6E]">{s.itemName}</p>
                      <p className="text-xs text-[#0369A1]">
                        {t('Peran:', 'Role:')}{' '}
                        {s.userRole === 'buyer'
                          ? t('Pembeli', 'Buyer')
                          : t('Penjual', 'Seller')}{' '}
                        · {t('Lawan:', 'Opponent:')}{' '}
                        {personaLabel(s.counterpartyPersona, lang)} ·{' '}
                        <span className="font-mono tabular-nums">
                          {t(`${s.turnCount} pesan`, `${s.turnCount} messages`)}
                        </span>{' '}
                        ·{' '}
                        <span className="font-mono tabular-nums">
                          {formatDateId(s.createdAtMs, lang)}
                        </span>
                      </p>
                      {s.coachSummary && (
                        <p className="text-xs text-[#0C4A6E] max-w-2xl leading-relaxed">
                          {scrubProsePriceFormats(s.coachSummary, currency)}
                        </p>
                      )}
                    </div>

                    <div className="text-left sm:text-right shrink-0">
                      <p className="font-mono tabular-nums text-sm font-semibold text-[#0C4A6E]">
                        {formatRupiah(s.lastOfferPrice)}
                      </p>
                      <p
                        className={`text-xs font-medium mt-0.5 ${
                          s.status === 'deal_reached'
                            ? 'text-[#0369A1]'
                            : s.status === 'walked_away'
                              ? 'text-[#9F1239]'
                              : 'text-[#0369A1]'
                        }`}
                      >
                        {s.status === 'deal_reached'
                          ? t('Deal Tercapai', 'Deal Reached')
                          : s.status === 'walked_away'
                            ? t('Lawan Mundur', 'Opponent Walked Away')
                            : t('Tersimpan', 'Saved')}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setExpandedSparringId(isExpanded ? null : s.id)}
                      className="text-xs font-semibold inline-flex items-center gap-1 cursor-pointer text-[#0284C7] hover:text-[#0369A1]"
                    >
                      {isExpanded ? (
                        <>
                          <span>{t('Tutup Transkrip', 'Hide Transcript')}</span>
                          <ChevronUp className="w-3.5 h-3.5" />
                        </>
                      ) : (
                        <>
                          <span>
                            {t(
                              `Lihat Transkrip (${s.transcript.length} pesan)`,
                              `View Transcript (${s.transcript.length} messages)`,
                            )}
                          </span>
                          <ChevronDown className="w-3.5 h-3.5" />
                        </>
                      )}
                    </button>

                    {confirmDeleteSparringId === s.id ? (
                      <div className="flex items-center gap-2 text-xs">
                        <span className="text-[#0369A1]">
                          {t('Yakin hapus sesi?', 'Delete this session?')}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteSparringId(null);
                            void onDeleteSparringSession(s.id);
                          }}
                          className="px-2.5 py-1 bg-[#9F1239] text-white font-semibold cursor-pointer"
                        >
                          {t('Ya, Hapus', 'Yes, Delete')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSparringId(null)}
                          className="px-2.5 py-1 border border-[#BAE6FD] text-[#0C4A6E] cursor-pointer"
                        >
                          {t('Batal', 'Cancel')}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSparringId(s.id)}
                        className="text-xs text-[#0369A1] hover:text-[#9F1239] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{t('Hapus', 'Delete')}</span>
                      </button>
                    )}
                  </div>

                  {isExpanded && (
                    <div className="pt-3 border-t border-[#BAE6FD] space-y-2.5">
                      {s.transcript.length === 0 ? (
                        <p className="text-xs text-[#0369A1]">
                          {t('Transkrip kosong.', 'Empty transcript.')}
                        </p>
                      ) : (
                        s.transcript.map((msg, idx) => (
                          <div key={idx} className="text-xs leading-relaxed">
                            <span className="font-mono font-semibold text-[#0C4A6E]">
                              {msg.role === 'user'
                                ? t('Anda', 'You')
                                : t('Lawan AI', 'AI Opponent')}
                              {msg.offerAmount > 0 ? ` (${formatRupiah(msg.offerAmount)})` : ''}:
                            </span>{' '}
                            <span className="text-[#0C4A6E]">
                              {scrubProsePriceFormats(msg.text, currency)}
                            </span>
                            {msg.coachNote && (
                              <p className="text-[11px] text-[#0369A1] mt-0.5">
                                {t('Catatan Pelatih:', 'Coach Note:')}{' '}
                                {scrubProsePriceFormats(msg.coachNote, currency)}
                              </p>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Locally recorded Coverage Gate rejected checks (no Firestore schema mutation) */}
      {rejectedChecks.length > 0 && (
        <section className="pt-6 border-t border-[#BAE6FD] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-mono text-[#9F1239] mb-1">
                {t('Catatan Lokal Perangkat · Coverage Gate', 'Local Device Log · Coverage Gate')}
              </p>
              <h2 className="font-display text-xl font-semibold text-[#0C4A6E]">
                {t(
                  `Cek Ditolak di Luar Cakupan (${rejectedChecks.length})`,
                  `Rejected Out-of-Coverage Checks (${rejectedChecks.length})`,
                )}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                clearRejectedChecksHistory();
                setRejectedChecks([]);
              }}
              className="px-3 py-1.5 text-xs font-medium border border-[#BAE6FD] bg-white text-[#0C4A6E] hover:text-[#9F1239] hover:border-[#9F1239] cursor-pointer"
            >
              {t('Bersihkan Semua', 'Clear All')}
            </button>
          </div>
          <div className="divide-y divide-[#BAE6FD] bg-white border border-[#9F1239]">
            {rejectedChecks.map((rej) => (
              <div key={rej.id} className="p-4 flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-semibold text-[#9F1239]">
                      {lang === 'en' ? rej.categoryLabelEn : rej.categoryLabelId}
                    </span>
                    <span aria-hidden="true" className="text-[#0369A1]">·</span>
                    <span className="text-[#0369A1]">
                      {formatDateId(rej.createdAtIso.slice(0, 10), lang)}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-[#0C4A6E] break-words">{rej.itemName}</p>
                  <p className="text-xs text-[#0C4A6E] leading-relaxed">
                    {lang === 'en' ? rej.reasonEn : rej.reasonId}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRejectedChecks(deleteRejectedCheckHistoryItem(rej.id))}
                  className="text-xs text-[#0369A1] hover:text-[#9F1239] inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{t('Hapus', 'Delete')}</span>
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
