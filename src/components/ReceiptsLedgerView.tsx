import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Download, Search, Trash2 } from 'lucide-react';
import type {
  Language,
  ReceiptEvidenceType,
  ReceiptVerifyResponse,
  SalesChannel,
  VerifiedReceiptRecord,
} from '../types/tawar';
import {
  channelLabel,
  compressImageFile,
  convertFromRp,
  downloadCsv,
  formatDateId,
  formatNumericInput,
  formatRupiah,
  getPriceInputPlaceholder,
  parseRupiahInput,
  sanitizePriceInputText,
  translateCategoryLabel,
  translateConditionPreset,
} from '../lib/format';
import { AuthRequiredError, postAuthenticatedJson } from '../lib/api';
import { useLanguage } from '../lib/i18n';

type ReceiptSortOption = 'newest' | 'price_asc' | 'price_desc' | 'confidence_desc';

export interface ReceiptPrefillSeed {
  itemName: string;
  category: string;
  finalPrice: number;
  city: string;
  channel: SalesChannel;
  condition: string;
  transactionDate: string;
}

interface ReceiptsLedgerViewProps {
  currentUserId: string | null;
  defaultCity: string;
  prefillSeed?: ReceiptPrefillSeed | null;
  receipts: VerifiedReceiptRecord[];
  isLoading: boolean;
  onSaveReceipt: (input: {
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
  }) => Promise<void>;
  onDeleteReceipt: (receiptId: string) => Promise<void>;
  onRequireSignIn: () => void;
}

function evidenceTypeLabel(type: ReceiptEvidenceType, lang: Language): string {
  const mapId: Record<ReceiptEvidenceType, string> = {
    physical_receipt: 'Bukti bayar (nota) fisik',
    marketplace_completed: 'Transaksi selesai marketplace',
    transfer_proof: 'Bukti transfer / nota tagihan',
  };
  const mapEn: Record<ReceiptEvidenceType, string> = {
    physical_receipt: 'Physical store receipt',
    marketplace_completed: 'Completed marketplace order',
    transfer_proof: 'Transfer proof / paid invoice',
  };
  return lang === 'en' ? mapEn[type] : mapId[type];
}

export const ReceiptsLedgerView: React.FC<ReceiptsLedgerViewProps> = ({
  currentUserId,
  defaultCity,
  prefillSeed,
  receipts,
  isLoading,
  onSaveReceipt,
  onDeleteReceipt,
  onRequireSignIn,
}) => {
  const { lang, t, currency, currencySymbol } = useLanguage();
  const [searchQuery, setSearchQuery] = useState('');
  const [channelFilter, setChannelFilter] = useState<'all' | SalesChannel>('all');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [sortBy, setSortBy] = useState<ReceiptSortOption>('newest');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isDraggingReceipt, setIsDraggingReceipt] = useState(false);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState('Elektronik & Gadget');
  const [finalPriceText, setFinalPriceText] = useState('');
  const [city, setCity] = useState(defaultCity || 'Jakarta Selatan');
  const [channel, setChannel] = useState<SalesChannel>('offline');
  const [merchantOrPlatform, setMerchantOrPlatform] = useState('');
  const [condition, setCondition] = useState('Baru');
  const [transactionDate, setTransactionDate] = useState(new Date().toISOString().slice(0, 10));
  const [receiptEvidenceType, setReceiptEvidenceType] =
    useState<ReceiptEvidenceType>('physical_receipt');
  const [verificationConfidence, setVerificationConfidence] = useState(85);
  const [verificationNotes, setVerificationNotes] = useState('');
  const [verificationSignature, setVerificationSignature] = useState('');
  const [verifiedSnapshot, setVerifiedSnapshot] = useState<{
    itemName: string;
    finalPrice: number;
    city: string;
    transactionDate: string;
  } | null>(null);
  const [isAuthentic, setIsAuthentic] = useState<boolean | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const prevCurrencyRef = useRef(currency);

  useEffect(() => {
    const prevCurr = prevCurrencyRef.current;
    if (prevCurr === currency) return;
    prevCurrencyRef.current = currency;
    setFinalPriceText((prev) => {
      if (!prev.trim()) return prev;
      const rp = parseRupiahInput(prev, prevCurr);
      return rp > 0 ? formatNumericInput(rp, currency) : '';
    });
  }, [currency]);

  useEffect(() => {
    if (prefillSeed) {
      setItemName(prefillSeed.itemName);
      setCategory(prefillSeed.category);
      setFinalPriceText(formatNumericInput(prefillSeed.finalPrice, currency));
      setCity(prefillSeed.city);
      setChannel(prefillSeed.channel);
      setCondition(prefillSeed.condition);
      setTransactionDate(prefillSeed.transactionDate);
      setVerificationSignature('');
      setVerifiedSnapshot(null);
      setSuccessMsg(
        t(
          'Detail transaksi dari Riwayat sudah diisi. Unggah foto bukti bayar (nota) atau tangkapan layar pesanan selesai agar lebih diutamakan.',
          'Deal details filled from History. Upload a receipt photo or completed order screenshot to verify it.',
        ),
      );
    }
  }, [prefillSeed, t, currency]);

  const isSignatureInvalidatedByEdit = useMemo(() => {
    if (!verifiedSnapshot || !verificationSignature) return false;
    return (
      itemName.trim().toLowerCase() !== verifiedSnapshot.itemName.trim().toLowerCase() ||
      parseRupiahInput(finalPriceText, currency) !== verifiedSnapshot.finalPrice ||
      city.trim().toLowerCase() !== verifiedSnapshot.city.trim().toLowerCase() ||
      transactionDate !== verifiedSnapshot.transactionDate
    );
  }, [
    verifiedSnapshot,
    verificationSignature,
    itemName,
    finalPriceText,
    currency,
    city,
    transactionDate,
  ]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmDeleteId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const processReceiptFile = async (file: File) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!currentUserId) {
      onRequireSignIn();
      return;
    }
    try {
      const compressed = await compressImageFile(file);
      setPreviewUrl(compressed.previewUrl);
      setIsVerifying(true);

      const verified = await postAuthenticatedJson<ReceiptVerifyResponse>(
        '/api/ai/verify-receipt',
        {
          lang,
          image: compressed.payload,
          hintCity: city,
        },
        { timeoutMs: 35000 },
      );
      setIsAuthentic(verified.isAuthenticReceipt);
      setVerificationConfidence(verified.verificationConfidence);
      setVerificationNotes(verified.verificationNotes);
      setVerificationSignature(verified.verificationSignature || '');
      setVerifiedSnapshot(
        verified.verificationSignature
          ? {
              itemName: verified.itemName,
              finalPrice: verified.finalPrice,
              city: verified.city,
              transactionDate: verified.transactionDate,
            }
          : null,
      );
      if (verified.itemName) setItemName(verified.itemName);
      if (verified.category) setCategory(verified.category);
      if (verified.finalPrice > 0)
        setFinalPriceText(formatNumericInput(verified.finalPrice, currency));
      if (verified.merchantOrPlatform) setMerchantOrPlatform(verified.merchantOrPlatform);
      if (verified.transactionDate) setTransactionDate(verified.transactionDate);
      if (verified.city) setCity(verified.city);
      setChannel(verified.channel);
      if (verified.condition) setCondition(verified.condition);
      setReceiptEvidenceType(verified.receiptEvidenceType);
    } catch (err) {
      if (err instanceof AuthRequiredError) {
        onRequireSignIn();
      }
      setErrorMsg(
        err instanceof Error
          ? err.message
          : t('Gagal membaca foto bukti bayar.', 'Failed to read the receipt photo.'),
      );
    } finally {
      setIsVerifying(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleReceiptPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processReceiptFile(file);
  };

  const handleSubmitReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!currentUserId) {
      onRequireSignIn();
      return;
    }

    const finalPrice = parseRupiahInput(finalPriceText, currency);
    if (!itemName.trim() || finalPrice <= 0) {
      setErrorMsg(
        t(
          `Isi nama barang dan harga transaksi final (lebih dari ${formatRupiah(0)}).`,
          `Enter the item name and final transaction price (greater than ${formatRupiah(0)}).`,
        ),
      );
      return;
    }

    setIsSaving(true);
    try {
      await onSaveReceipt({
        itemName: itemName.trim(),
        category: category.trim() || 'Umum',
        finalPrice,
        city: city.trim() || 'Jakarta',
        channel,
        merchantOrPlatform: merchantOrPlatform.trim() || t('Toko / Platform', 'Store / Platform'),
        condition: condition.trim() || 'Baru',
        transactionDate,
        verificationConfidence: previewUrl
          ? verificationConfidence
          : Math.min(verificationConfidence, 65),
        verificationNotes:
          verificationNotes.trim() ||
          (previewUrl
            ? t(
                'Diekstrak dan diverifikasi dari bukti transaksi terunggah.',
                'Extracted and verified from uploaded receipt.',
              )
            : t(
                'Dicatat manual oleh pengguna setelah transaksi selesai.',
                'Logged manually by user after completed deal.',
              )),
        receiptEvidenceType,
        verificationSignature: isSignatureInvalidatedByEdit ? '' : verificationSignature,
      });

      setSuccessMsg(
        t(
          'Harga dari bukti bayar berhasil disimpan dan siap dipakai untuk cek harga berikutnya.',
          'Verified receipt price saved and ready to inform future price checks.',
        ),
      );
      setPreviewUrl(null);
      setItemName('');
      setFinalPriceText('');
      setMerchantOrPlatform('');
      setVerificationNotes('');
      setVerificationSignature('');
      setVerifiedSnapshot(null);
      setIsAuthentic(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : t('Gagal menyimpan bukti bayar.', 'Failed to save payment receipt.'),
      );
    } finally {
      setIsSaving(false);
    }
  };

  const filteredReceipts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = receipts.filter((r) => {
      if (channelFilter !== 'all' && r.channel !== channelFilter) return false;
      if (verifiedOnly && !r.verificationSignature) return false;
      if (!q) return true;
      return `${r.itemName} ${r.city} ${r.merchantOrPlatform} ${r.category}`
        .toLowerCase()
        .includes(q);
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'price_asc') return a.finalPrice - b.finalPrice;
      if (sortBy === 'price_desc') return b.finalPrice - a.finalPrice;
      if (sortBy === 'confidence_desc')
        return b.verificationConfidence - a.verificationConfidence;
      return b.createdAtMs - a.createdAtMs;
    });
  }, [receipts, searchQuery, channelFilter, verifiedOnly, sortBy]);

  const hasActiveFilters = Boolean(searchQuery.trim() || channelFilter !== 'all' || verifiedOnly);

  const exportReceiptsCsv = () => {
    const includeConv = currency !== 'IDR';
    const headers =
      lang === 'en'
        ? [
            'Item Name',
            'Category',
            'Final Price (Rp)',
            ...(includeConv ? [`Final Price (${currency})`] : []),
            'City',
            'Channel',
            'Store/Platform',
            'Condition',
            'Transaction Date',
            'Confidence (%)',
            'Server Verification',
          ]
        : [
            'Nama Barang',
            'Kategori',
            'Harga Akhir (Rp)',
            ...(includeConv ? [`Harga Akhir (${currency})`] : []),
            'Kota',
            'Tempat Transaksi',
            'Toko/Platform',
            'Kondisi',
            'Tanggal Transaksi',
            'Keyakinan (%)',
            'Status Verifikasi Server',
          ];
    downloadCsv(
      `wargain-receipts-${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      filteredReceipts.map((r) => [
        r.itemName,
        translateCategoryLabel(r.category, lang),
        r.finalPrice,
        ...(includeConv ? [Number(convertFromRp(r.finalPrice, currency).toFixed(2))] : []),
        r.city,
        channelLabel(r.channel, lang),
        r.merchantOrPlatform,
        translateConditionPreset(r.condition, lang),
        r.transactionDate,
        r.verificationConfidence,
        r.verificationSignature
          ? t('Terverifikasi Server', 'Server Verified')
          : t('Catatan Manual', 'Manual Entry'),
      ]),
    );
  };

  return (
    <div className="space-y-8">
      <div className="pb-6 border-b border-[#BAE6FD]">
        <p className="text-xs font-mono text-[#0369A1] mb-2">
          {t(
            'Opsional · Bonus +10 Poin Keyakinan Bila Tersedia',
            'Optional · +10 Confidence Point Bonus When Available',
          )}
        </p>
        <h1 className="font-display text-3xl lg:text-4xl font-semibold tracking-tight text-[#0C4A6E]">
          {t(
            'Harga asli dari bukti bayar (nota) transaksi selesai',
            'Real transaction prices from verified payment receipts',
          )}
        </h1>
        <p className="text-sm text-[#0C4A6E] mt-2 max-w-2xl leading-relaxed">
          {t(
            'Bukti bayar bersifat opsional dan tidak wajib untuk cek harga. Jika Anda ingin berbagi nota transaksi yang sudah selesai, data harganya bisa memberi tambahan bonus keyakinan maksimal +10 poin bagi pembeli lain tanpa menyimpan data pribadi Anda.',
            'Payment receipts are optional and not required for price checks. If you share a receipt from a completed purchase, its final price adds up to a +10 confidence bonus for matching items without storing your personal details.',
          )}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* LEFT: Upload & Verification Form */}
        <section className="lg:col-span-5 bg-white border border-[#BAE6FD]">
          <div className="px-6 py-4 border-b border-[#BAE6FD]">
            <h2 className="font-display text-base font-semibold text-[#0C4A6E]">
              {t('Unggah & Cek Bukti Bayar (Nota)', 'Upload & Verify Payment Receipt')}
            </h2>
            <p className="text-xs text-[#0369A1] mt-0.5">
              {t(
                'Foto tidak disimpan, hanya angka harga, tanggal, kota, dan nama barang.',
                'Photos are not stored, only the final price, date, city, and item name.',
              )}
            </p>
          </div>

          <form onSubmit={handleSubmitReceipt} className="p-6 space-y-4">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleReceiptPhotoUpload}
              className="hidden"
            />

            {previewUrl ? (
              <div className="flex items-start gap-3 p-3 bg-[#F0F9FF] border border-[#BAE6FD]">
                <img
                  src={previewUrl}
                  alt={t('Pratinjau bukti transaksi', 'Receipt preview')}
                  className="w-16 h-20 object-cover border border-[#BAE6FD] shrink-0"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-xs font-semibold ${
                        isAuthentic === false ? 'text-[#9F1239]' : 'text-[#0369A1]'
                      }`}
                    >
                      {isVerifying
                        ? t(
                            'Memeriksa keaslian bukti bayar...',
                            'Checking receipt authenticity...',
                          )
                        : isAuthentic === false
                          ? t('Perlu Cek Manual', 'Manual Check Needed')
                          : t(
                              `Terverifikasi (${verificationConfidence}%)`,
                              `Verified (${verificationConfidence}%)`,
                            )}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewUrl(null);
                        setIsAuthentic(null);
                      }}
                      className="text-xs underline cursor-pointer text-[#0284C7] hover:text-[#0369A1]"
                    >
                      {t('Ganti', 'Replace')}
                    </button>
                  </div>
                  <p className="text-xs text-[#0369A1] leading-relaxed">
                    {verificationNotes ||
                      t(
                        'Membaca angka transaksi dari gambar...',
                        'Reading transaction figures from image...',
                      )}
                  </p>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingReceipt(true);
                }}
                onDragLeave={() => setIsDraggingReceipt(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingReceipt(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) void processReceiptFile(file);
                }}
                disabled={isVerifying}
                className={`w-full py-5 px-4 border border-dashed text-xs flex flex-col items-center justify-center gap-2 transition-colors cursor-pointer ${
                  isDraggingReceipt
                    ? 'border-[#0284C7] bg-[#E0F2FE] text-[#0369A1]'
                    : 'border-[#7DD3FC] hover:border-[#0284C7] bg-[#F0F9FF] text-[#0C4A6E] hover:text-[#0C4A6E]'
                }`}
              >
                <Camera className="w-5 h-5" />
                <span className="font-medium">
                  {t(
                    'Unggah foto bukti bayar (nota) atau tangkapan layar pesanan selesai',
                    'Upload a receipt photo or completed order screenshot',
                  )}
                </span>
                <span className="text-[11px] text-[#0369A1]">
                  {t(
                    'Nama barang, harga akhir, toko, dan tanggal dibaca otomatis dari foto',
                    'Item name, final price, store, and date are read automatically from the photo',
                  )}
                </span>
              </button>
            )}

            <div>
              <label htmlFor="rcpItem" className="block text-xs font-semibold text-[#0C4A6E] mb-1">
                {t('Nama Barang', 'Item Name')}
              </label>
              <input
                id="rcpItem"
                type="text"
                maxLength={160}
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder={t('Contoh: Sony A6400 Body Only', 'e.g. Sony A6400 Body Only')}
                className="w-full px-3 py-2 text-sm border border-[#BAE6FD] focus:border-[#0284C7] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="rcpPrice"
                  className="block text-xs font-semibold text-[#0C4A6E] mb-1"
                >
                  {t(
                    `Harga Deal Final (${currencySymbol})`,
                    `Final Paid Price (${currencySymbol})`,
                  )}
                </label>
                <input
                  id="rcpPrice"
                  type="text"
                  inputMode={currency === 'IDR' ? 'numeric' : 'decimal'}
                  value={finalPriceText}
                  onChange={(e) =>
                    setFinalPriceText(sanitizePriceInputText(e.target.value, currency))
                  }
                  placeholder={getPriceInputPlaceholder(9850000, currency)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#BAE6FD] focus:border-[#0284C7] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="rcpDate"
                  className="block text-xs font-semibold text-[#0C4A6E] mb-1"
                >
                  {t('Tanggal Transaksi', 'Transaction Date')}
                </label>
                <input
                  id="rcpDate"
                  type="date"
                  value={transactionDate}
                  onChange={(e) => setTransactionDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#BAE6FD] focus:border-[#0284C7] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="rcpCity"
                  className="block text-xs font-semibold text-[#0C4A6E] mb-1"
                >
                  {t('Kota', 'City')}
                </label>
                <input
                  id="rcpCity"
                  type="text"
                  maxLength={80}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#BAE6FD] focus:border-[#0284C7] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="rcpChannel"
                  className="block text-xs font-semibold text-[#0C4A6E] mb-1"
                >
                  {t('Di mana transaksinya?', 'Where was the transaction?')}
                </label>
                <select
                  id="rcpChannel"
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as SalesChannel)}
                  className="w-full px-3 py-2 text-sm border border-[#BAE6FD] focus:border-[#0284C7] focus:outline-none bg-white"
                >
                  <option value="offline">{t('Toko Fisik', 'Physical Store')}</option>
                  <option value="marketplace">Marketplace</option>
                  <option value="online">{t('Media sosial / chat', 'Social Media / Chat')}</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="rcpMerchant"
                  className="block text-xs font-semibold text-[#0C4A6E] mb-1"
                >
                  {t('Nama Toko / Platform', 'Store / Platform Name')}
                </label>
                <input
                  id="rcpMerchant"
                  type="text"
                  maxLength={120}
                  value={merchantOrPlatform}
                  onChange={(e) => setMerchantOrPlatform(e.target.value)}
                  placeholder={t(
                    'Contoh: BEC Bandung / Tokopedia',
                    'e.g. BEC Bandung / Tokopedia',
                  )}
                  className="w-full px-3 py-2 text-sm border border-[#BAE6FD] focus:border-[#0284C7] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="rcpCond"
                  className="block text-xs font-semibold text-[#0C4A6E] mb-1"
                >
                  {t('Kondisi Barang', 'Item Condition')}
                </label>
                <input
                  id="rcpCond"
                  type="text"
                  maxLength={60}
                  value={condition}
                  onChange={(e) => setCondition(e.target.value)}
                  placeholder={t('Baru / Bekas Mulus', 'New / Like-New Used')}
                  className="w-full px-3 py-2 text-sm border border-[#BAE6FD] focus:border-[#0284C7] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="rcpType"
                className="block text-xs font-semibold text-[#0C4A6E] mb-1"
              >
                {t('Jenis Bukti Transaksi', 'Receipt Evidence Type')}
              </label>
              <select
                id="rcpType"
                value={receiptEvidenceType}
                onChange={(e) => setReceiptEvidenceType(e.target.value as ReceiptEvidenceType)}
                className="w-full px-3 py-2 text-sm border border-[#BAE6FD] focus:border-[#0284C7] focus:outline-none bg-white"
              >
                <option value="physical_receipt">
                  {t('Bukti bayar (nota) fisik', 'Physical store receipt')}
                </option>
                <option value="marketplace_completed">
                  {t(
                    'Tangkapan layar pesanan selesai marketplace',
                    'Completed marketplace order screenshot',
                  )}
                </option>
                <option value="transfer_proof">
                  {t(
                    'Bukti transfer / nota tagihan selesai',
                    'Transfer proof / paid invoice',
                  )}
                </option>
              </select>
            </div>

            {isSignatureInvalidatedByEdit && (
              <div className="p-3 bg-[#FFF1F2] border border-[#9F1239] text-xs text-[#9F1239] leading-relaxed">
                {t(
                  'Data utama diubah manual setelah foto dibaca. Catatan tetap tersimpan, namun tanda cek otomatis server dinonaktifkan agar data tetap jujur.',
                  'Core fields were edited manually after reading the photo. The entry will still be saved, but the automatic server-verified badge is removed to keep data honest.',
                )}
              </div>
            )}

            {errorMsg && (
              <div className="p-3 bg-[#FFF1F2] border border-[#9F1239] text-xs text-[#9F1239]">
                {errorMsg}
              </div>
            )}

            {successMsg && (
              <div className="p-3 bg-[#E0F2FE] border border-[#7DD3FC] text-xs text-[#0369A1]">
                {successMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={isSaving || isVerifying}
              className="w-full py-2.5 px-4 text-sm font-semibold bg-[#0284C7] text-white hover:bg-[#0369A1] transition-colors cursor-pointer disabled:opacity-60"
            >
              {isSaving
                ? t('Menyimpan ke buku besar...', 'Saving to receipt ledger...')
                : currentUserId
                  ? t('Simpan Harga Terverifikasi', 'Save Verified Price')
                  : t('Masuk dengan Google', 'Sign in with Google')}
            </button>
          </form>
        </section>

        {/* RIGHT: Verified Market Price Ledger Table */}
        <section className="lg:col-span-7 bg-white border border-[#BAE6FD]">
          <div className="px-6 py-4 border-b border-[#BAE6FD] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-[#0C4A6E]">
                  {t('Buku Besar Harga Terverifikasi', 'Verified Price Ledger')}
                </h2>
                <p className="text-xs font-mono tabular-nums text-[#0369A1] mt-0.5">
                  {t(
                    `${filteredReceipts.length} dari ${receipts.length} catatan transaksi nyata`,
                    `${filteredReceipts.length} of ${receipts.length} real transaction records`,
                  )}
                </p>
              </div>
              {currentUserId && filteredReceipts.length > 0 && (
                <button
                  type="button"
                  onClick={exportReceiptsCsv}
                  className="min-h-[34px] px-3 py-1.5 text-xs font-medium border border-[#BAE6FD] bg-white text-[#0C4A6E] hover:bg-[#E0F2FE] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t('Ekspor CSV', 'Export CSV')}</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-[#0369A1] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t(
                    'Cari barang, toko, atau kota...',
                    'Search item, store, or city...',
                  )}
                  className="pl-8 pr-3 py-1.5 text-xs border border-[#BAE6FD] focus:border-[#0284C7] focus:outline-none w-full"
                />
              </div>
              <select
                aria-label={t('Filter tempat transaksi', 'Filter transaction channel')}
                value={channelFilter}
                onChange={(e) => setChannelFilter(e.target.value as 'all' | SalesChannel)}
                className="px-2.5 py-1.5 text-xs border border-[#BAE6FD] bg-white focus:border-[#0284C7] focus:outline-none"
              >
                <option value="all">{t('Semua Tempat', 'All Channels')}</option>
                <option value="offline">{t('Toko Fisik', 'Physical Store')}</option>
                <option value="marketplace">Marketplace</option>
                <option value="online">{t('Media Sosial / Chat', 'Social Media / Chat')}</option>
              </select>
              <select
                aria-label={t('Urutkan bukti bayar', 'Sort receipts')}
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as ReceiptSortOption)}
                className="px-2.5 py-1.5 text-xs border border-[#BAE6FD] bg-white focus:border-[#0284C7] focus:outline-none"
              >
                <option value="newest">{t('Terbaru', 'Newest')}</option>
                <option value="price_asc">{t('Harga Terendah', 'Lowest Price')}</option>
                <option value="price_desc">{t('Harga Tertinggi', 'Highest Price')}</option>
                <option value="confidence_desc">
                  {t('Keyakinan Tertinggi', 'Highest Confidence')}
                </option>
              </select>
              <button
                type="button"
                onClick={() => setVerifiedOnly((v) => !v)}
                className={`px-2.5 py-1.5 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  verifiedOnly
                    ? 'bg-[#0284C7] text-white border-[#0284C7]'
                    : 'bg-white text-[#0C4A6E] border-[#BAE6FD] hover:border-[#0284C7]'
                }`}
              >
                {t('Terverifikasi Server', 'Server Verified')}
              </button>
            </div>
          </div>

          {!currentUserId ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-sm font-medium text-[#0C4A6E]">
                {t(
                  'Masuk dengan Google untuk melihat daftar harga dari bukti bayar asli',
                  'Sign in with Google to browse verified payment receipt prices',
                )}
              </p>
              <p className="text-xs text-[#0369A1] max-w-md mx-auto leading-relaxed">
                {t(
                  'Akun yang masuk menjaga data harga asli bebas dari spam dan memastikan setiap bukti bayar tetap bisa diperiksa.',
                  'Signed-in accounts keep the receipt ledger free of spam and ensure every price record remains auditable.',
                )}
              </p>
              <button
                type="button"
                onClick={onRequireSignIn}
                className="mt-2 px-4 py-2 text-xs font-semibold bg-[#0284C7] text-white hover:bg-[#0369A1] cursor-pointer"
              >
                {t('Masuk dengan Google', 'Sign in with Google')}
              </button>
            </div>
          ) : isLoading ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3, 4].map((row) => (
                <div key={row} className="h-12 bg-[#F0F9FF] animate-pulse" />
              ))}
            </div>
          ) : filteredReceipts.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-sm font-medium text-[#0C4A6E]">
                {hasActiveFilters
                  ? t(
                      'Tidak ada bukti bayar yang cocok dengan filter saat ini',
                      'No payment receipts match the current filters',
                    )
                  : t(
                      'Belum ada bukti bayar asli yang tersimpan',
                      'No verified payment receipts saved yet',
                    )}
              </p>
              <p className="text-xs text-[#0369A1] max-w-md mx-auto">
                {hasActiveFilters
                  ? t(
                      'Ubah kata kunci pencarian atau reset filter untuk melihat semua data harga asli.',
                      'Change your search keywords or reset filters to view all receipt records.',
                    )
                  : t(
                      'Unggah foto bukti bayar pertama Anda di formulir sebelah untuk mulai mengumpulkan patokan harga transaksi nyata.',
                      'Upload your first receipt photo in the form on the left to start building real transaction price benchmarks.',
                    )}
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setChannelFilter('all');
                    setVerifiedOnly(false);
                  }}
                  className="px-3.5 py-1.5 text-xs font-semibold border border-[#0284C7] text-[#0C4A6E] hover:bg-[#0284C7] hover:text-white cursor-pointer"
                >
                  {t('Reset Filter', 'Reset Filters')}
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#BAE6FD] text-[11px] font-mono text-[#0369A1] bg-[#F0F9FF]">
                    <th className="py-2.5 px-6 font-medium">
                      {t('Barang & Sumber', 'Item & Source')}
                    </th>
                    <th className="py-2.5 px-3 font-medium whitespace-nowrap">
                      {t('Kota / Tanggal', 'City / Date')}
                    </th>
                    <th className="py-2.5 px-3 font-medium text-right whitespace-nowrap">
                      {t('Harga Final', 'Final Price')}
                    </th>
                    <th className="py-2.5 px-4 font-medium text-right whitespace-nowrap">
                      {t('Verifikasi', 'Verification')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#BAE6FD]">
                  {filteredReceipts.map((r) => (
                    <tr key={r.id} className="align-top hover:bg-[#F0F9FF]">
                      <td className="py-3.5 px-6">
                        <p className="text-sm font-medium text-[#0C4A6E]">{r.itemName}</p>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#0369A1] mt-0.5">
                          <span>{r.merchantOrPlatform}</span>
                          <span aria-hidden="true">·</span>
                          <span>{channelLabel(r.channel, lang)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{translateConditionPreset(r.condition, lang)}</span>
                        </div>
                        <p className="text-[11px] text-[#0369A1] mt-1">
                          {evidenceTypeLabel(r.receiptEvidenceType, lang)}
                          <span aria-hidden="true"> · </span>
                          <span
                            className={
                              r.verificationSignature
                                ? 'font-semibold text-[#0369A1]'
                                : 'text-[#0369A1]'
                            }
                          >
                            {r.verificationSignature
                              ? t('Terverifikasi Server', 'Server Verified')
                              : t('Catatan Manual', 'Manual Entry')}
                          </span>
                        </p>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <p className="text-xs text-[#0C4A6E]">{r.city}</p>
                        <p className="text-xs font-mono tabular-nums text-[#0369A1] mt-0.5">
                          {formatDateId(r.transactionDate, lang)}
                        </p>
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-sm font-semibold text-[#0369A1] whitespace-nowrap">
                        {formatRupiah(r.finalPrice)}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-2">
                          <span className="font-mono tabular-nums text-xs text-[#0C4A6E]">
                            {r.verificationConfidence}%
                          </span>
                          {r.contributorUid === currentUserId &&
                            (confirmDeleteId === r.id ? (
                              <span className="inline-flex items-center gap-1.5 text-[11px]">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmDeleteId(null);
                                    void onDeleteReceipt(r.id);
                                  }}
                                  className="px-2 py-1 bg-[#9F1239] text-white font-semibold cursor-pointer"
                                >
                                  {t('Hapus', 'Delete')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1 border border-[#BAE6FD] text-[#0C4A6E] cursor-pointer"
                                >
                                  {t('Batal', 'Cancel')}
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(r.id)}
                                className="text-[#0369A1] hover:text-[#9F1239] p-1.5 cursor-pointer"
                                title={t('Hapus bukti bayar saya', 'Delete my receipt')}
                                aria-label={t(
                                  `Hapus bukti bayar ${r.itemName}`,
                                  `Delete receipt for ${r.itemName}`,
                                )}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
