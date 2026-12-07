import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, RotateCcw, Send } from 'lucide-react';
import type {
  AnalysisMode,
  CounterpartyPersona,
  SparringMessage,
  SparringStatus,
  SparringTurnResponse,
} from '../types/tawar';
import {
  copyTextReliable,
  formatNumericInput,
  formatRupiah,
  parseRupiahInput,
  sanitizePriceInputText,
  scrubProsePriceFormats,
} from '../lib/format';
import { AuthRequiredError, postOptionalAuthJson } from '../lib/api';
import { useLanguage } from '../lib/i18n';

export interface SparringSeedConfig {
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
}

interface SparringViewProps {
  seedConfig: SparringSeedConfig | null;
  defaultCity: string;
  isSignedIn: boolean;
  onSaveSession: (input: {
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
  }) => Promise<void>;
  onRequireSignIn: () => void;
}

export const SparringView: React.FC<SparringViewProps> = ({
  seedConfig,
  defaultCity,
  isSignedIn,
  onSaveSession,
  onRequireSignIn,
}) => {
  const { lang, t, currency, currencySymbol } = useLanguage();
  const [userRole, setUserRole] = useState<AnalysisMode>(seedConfig?.userRole || 'buyer');
  const [persona, setPersona] = useState<CounterpartyPersona>('stubborn');
  const [itemName, setItemName] = useState(
    seedConfig?.itemName || 'Sony Alpha A6400 Body + 16-50mm Kit Lens',
  );
  const [city, setCity] = useState(seedConfig?.city || defaultCity || 'Bandung');
  const [askingPriceText, setAskingPriceText] = useState(
    formatNumericInput(seedConfig?.askingPrice || 12200000, currency),
  );
  const [fairMedianText, setFairMedianText] = useState(
    formatNumericInput(seedConfig?.fairMedian || 10400000, currency),
  );
  const [conditionSummary, setConditionSummary] = useState(
    seedConfig?.conditionSummary ||
      (lang === 'en'
        ? 'Used for 1 year, light scratch on bottom body, works normally'
        : 'Bekas pemakaian 1 tahun, ada baret tipis di bodi bawah, fungsi normal'),
  );
  const [sellerReason, setSellerReason] = useState(
    seedConfig?.sellerReason ||
      (lang === 'en'
        ? 'Selling because rarely used, official warranty expired'
        : 'Jual santai karena jarang dipakai, garansi resmi habis'),
  );

  const [sessionActive, setSessionActive] = useState(Boolean(seedConfig));
  const [messages, setMessages] = useState<SparringMessage[]>([]);
  const [currentOfferOnTable, setCurrentOfferOnTable] = useState<number>(
    seedConfig?.askingPrice || 12200000,
  );
  const [dealStatus, setDealStatus] = useState<SparringStatus>('active');
  const [willingnessScore, setWillingnessScore] = useState<number>(35);
  const [latestCoachFeedback, setLatestCoachFeedback] = useState<string>('');
  const [latestNextMove, setLatestNextMove] = useState<string>('');

  const [userInput, setUserInput] = useState('');
  const [userOfferText, setUserOfferText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedMsgIdx, setCopiedMsgIdx] = useState<number | null>(null);

  const chatEndRef = useRef<HTMLDivElement>(null);

  const personas: Array<{
    id: CounterpartyPersona;
    title: string;
    description: string;
  }> = [
    {
      id: 'stubborn',
      title: t('Keras Kepala', 'Stubborn'),
      description: t(
        'Sulit turun harga tanpa ditunjukkan harga di toko online dan alasan kondisi fisik.',
        'Hard to move on price unless you cite online store listings and physical condition.',
      ),
    },
    {
      id: 'friendly',
      title: t('Ramah & Fleksibel', 'Friendly & Flexible'),
      description: t(
        'Terbuka diajak tawar bila pendekatan sopan dan siap transaksi cepat.',
        'Open to bargaining when approached politely and ready to close quickly.',
      ),
    },
    {
      id: 'sly',
      title: t('Licik & Taktis', 'Sly & Tactical'),
      description: t(
        'Suka mendesak seolah banyak yang mau beli, dan mengalihkan kekurangan barang.',
        'Uses urgency tactics claiming many other buyers are waiting and downplays flaws.',
      ),
    },
    {
      id: 'store_clerk',
      title: t('Profesional Toko', 'Store Clerk'),
      description: t(
        'Untungnya tipis, lebih suka memberi bonus aksesori dibanding potongan besar.',
        'Thin margins; prefers throwing in free accessories over big price cuts.',
      ),
    },
  ];

  const prevCurrencyRef = useRef(currency);

  useEffect(() => {
    const prevCurr = prevCurrencyRef.current;
    if (prevCurr === currency) return;
    prevCurrencyRef.current = currency;
    setAskingPriceText((prev) => {
      if (!prev.trim()) return prev;
      const rp = parseRupiahInput(prev, prevCurr);
      return rp > 0 ? formatNumericInput(rp, currency) : '';
    });
    setFairMedianText((prev) => {
      if (!prev.trim()) return prev;
      const rp = parseRupiahInput(prev, prevCurr);
      return rp > 0 ? formatNumericInput(rp, currency) : '';
    });
    setUserOfferText((prev) => {
      if (!prev.trim()) return prev;
      const rp = parseRupiahInput(prev, prevCurr);
      return rp > 0 ? formatNumericInput(rp, currency) : '';
    });
  }, [currency]);

  useEffect(() => {
    if (seedConfig) {
      setUserRole(seedConfig.userRole);
      setItemName(seedConfig.itemName);
      setCity(seedConfig.city);
      setAskingPriceText(formatNumericInput(seedConfig.askingPrice, currency));
      setFairMedianText(formatNumericInput(seedConfig.fairMedian, currency));
      setConditionSummary(seedConfig.conditionSummary);
      setSellerReason(seedConfig.sellerReason);
      setCurrentOfferOnTable(seedConfig.askingPrice);
      setMessages([]);
      setDealStatus('active');
      setWillingnessScore(35);
      setLatestCoachFeedback('');
      setLatestNextMove('');
      setSavedNotice(null);
      setSessionActive(true);
    }
  }, [seedConfig, currency]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const askingPriceNum = parseRupiahInput(askingPriceText, currency) || 1000000;
  const fairMedianNum =
    parseRupiahInput(fairMedianText, currency) || Math.round(askingPriceNum * 0.88);
  const fairMinNum = seedConfig?.fairMin || Math.round(fairMedianNum * 0.92);
  const fairMaxNum = seedConfig?.fairMax || Math.round(fairMedianNum * 1.08);

  const defaultCoachFeedback = t(
    'Mulai dengan menyapa wajar dan menyebutkan harga di toko online agar lawan tidak langsung menolak.',
    'Start with a polite greeting and mention online store prices so the other side takes your offer seriously.',
  );
  const defaultNextMove = t(
    'Ajukan tawaran pertama sedikit di bawah harga target Anda sambil menyebut kondisi atau harga pasar.',
    'Make an opening offer slightly below your target price while pointing to condition or market prices.',
  );

  const startFreshSession = () => {
    const parsedAsking = parseRupiahInput(askingPriceText, currency);
    const parsedMedian = parseRupiahInput(fairMedianText, currency);
    if (!itemName.trim()) {
      setErrorMsg(
        t(
          'Nama barang tidak boleh kosong sebelum memulai sesi latihan.',
          'Item name cannot be empty before starting a practice session.',
        ),
      );
      return;
    }
    if (parsedAsking <= 0 || parsedMedian <= 0) {
      setErrorMsg(
        t(
          `Harga buka awal dan harga tengah pasar harus lebih dari ${formatRupiah(0)}.`,
          `Opening price and middle market price must be greater than ${formatRupiah(0)}.`,
        ),
      );
      return;
    }
    setMessages([]);
    setCurrentOfferOnTable(parsedAsking);
    setDealStatus('active');
    setWillingnessScore(persona === 'friendly' ? 55 : persona === 'stubborn' ? 25 : 35);
    setLatestCoachFeedback(
      userRole === 'buyer'
        ? t(
            'Sesi latihan siap. Mulai dengan menanyakan detail atau langsung ajukan tawaran pertama pakai data harga.',
            'Practice session ready. Start by asking a quick question or make your opening offer backed by market prices.',
          )
        : t(
            'Sesi latihan sebagai penjual siap. Lawan akan berperan sebagai pembeli yang mencoba menawar turun.',
            'Seller practice session ready. Your opponent will act as a buyer trying to bargain your price down.',
          ),
    );
    const buyerFloor = Math.min(fairMinNum, Math.max(1000, Math.round(parsedAsking * 0.88)));
    const buyerTarget = Math.min(parsedMedian, Math.max(buyerFloor, Math.round(parsedAsking * 0.94)));
    setLatestNextMove(
      userRole === 'buyer'
        ? t(
            `Target ideal Anda di kisaran ${formatRupiah(buyerFloor)} sampai ${formatRupiah(buyerTarget)}.`,
            `Your ideal target is around ${formatRupiah(buyerFloor)} to ${formatRupiah(buyerTarget)}.`,
          )
        : t(
            `Pertahankan harga di atas batas wajar bawah ${formatRupiah(fairMinNum)} dengan menonjolkan kondisi barang.`,
            `Hold your price above the fair range floor of ${formatRupiah(fairMinNum)} by highlighting item condition.`,
          ),
    );
    setSavedNotice(null);
    setErrorMsg(null);
    setSessionActive(true);
  };

  const handleSendTurn = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = userInput.trim();
    if (!trimmed || isSending || dealStatus !== 'active') return;

    setErrorMsg(null);
    const offerNum = parseRupiahInput(userOfferText, currency);
    const prevMessages = messages;
    const prevInput = userInput;
    const prevOfferText = userOfferText;
    const userTurn: SparringMessage = {
      role: 'user',
      text: trimmed,
      offerAmount: offerNum,
      coachNote: '',
    };

    const nextHistory = [...prevMessages, userTurn];
    setMessages(nextHistory);
    setUserInput('');
    setUserOfferText('');
    setIsSending(true);

    try {
      const turn = await postOptionalAuthJson<SparringTurnResponse>(
        '/api/ai/sparring',
        {
          lang,
          currency,
          userRole,
          counterpartyPersona: persona,
          itemName,
          city,
          askingPrice: askingPriceNum,
          fairMin: fairMinNum,
          fairMedian: fairMedianNum,
          fairMax: fairMaxNum,
          conditionSummary,
          sellerReason,
          history: prevMessages,
          userMessage: trimmed,
          userOfferAmount: offerNum > 0 ? offerNum : undefined,
        },
        { timeoutMs: 30000 },
      );
      const aiTurn: SparringMessage = {
        role: 'counterparty',
        text: turn.counterpartyReply,
        offerAmount: turn.counterpartyOffer,
        coachNote: turn.coachFeedback,
      };
      setMessages([...nextHistory, aiTurn]);
      if (turn.counterpartyOffer > 0) setCurrentOfferOnTable(turn.counterpartyOffer);
      setDealStatus(turn.dealStatus);
      setWillingnessScore(turn.willingnessScore);
      setLatestCoachFeedback(turn.coachFeedback);
      setLatestNextMove(turn.suggestedNextMove);
    } catch (err) {
      setMessages(prevMessages);
      setUserInput(prevInput);
      setUserOfferText(prevOfferText);
      if (err instanceof AuthRequiredError) {
        onRequireSignIn();
      }
      setErrorMsg(
        err instanceof Error
          ? err.message
          : t(
              'Gagal menghubungi lawan latihan tawar.',
              'Failed to reach the bargaining practice opponent.',
            ),
      );
    } finally {
      setIsSending(false);
    }
  };

  const handleCopyMessage = async (text: string, idx: number) => {
    const ok = await copyTextReliable(text);
    if (ok) {
      setCopiedMsgIdx(idx);
      window.setTimeout(() => setCopiedMsgIdx(null), 1600);
    }
  };

  const handleSaveTranscript = async () => {
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    if (messages.length === 0) return;
    setIsSaving(true);
    setErrorMsg(null);
    try {
      await onSaveSession({
        analysisId: seedConfig?.analysisId || '',
        itemName,
        userRole,
        counterpartyPersona: persona,
        askingPrice: askingPriceNum,
        fairMedian: fairMedianNum,
        lastOfferPrice: currentOfferOnTable,
        status: dealStatus,
        coachSummary: `${latestCoachFeedback || defaultCoachFeedback} ${latestNextMove || defaultNextMove}`.slice(
          0,
          600,
        ),
        transcript: messages,
      });
      setSavedNotice(
        t(
          'Transkrip latihan dan evaluasi pelatih tersimpan ke Riwayat Firebase.',
          'Practice transcript and coach notes saved to Firebase History.',
        ),
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : t('Gagal menyimpan sesi latihan.', 'Failed to save practice session.'),
      );
    } finally {
      setIsSaving(false);
    }
  };

  const gapToMedian = currentOfferOnTable - fairMedianNum;
  const isOfferFavorable = userRole === 'seller' ? gapToMedian >= 0 : gapToMedian <= 0;
  const offerPositionLabel =
    gapToMedian === 0
      ? t('Tepat di harga tengah pasar', 'Right at the middle market price')
      : userRole === 'buyer'
        ? gapToMedian < 0
          ? t(
              `Menguntungkan pembeli (-${formatRupiah(Math.abs(gapToMedian))} dari harga tengah pasar)`,
              `Favorable to buyer (-${formatRupiah(Math.abs(gapToMedian))} below middle market price)`,
            )
          : t(
              `Di atas harga tengah pasar (+${formatRupiah(gapToMedian)})`,
              `Above middle market price (+${formatRupiah(gapToMedian)})`,
            )
        : gapToMedian > 0
          ? t(
              `Menguntungkan penjual (+${formatRupiah(gapToMedian)} di atas harga tengah pasar)`,
              `Favorable to seller (+${formatRupiah(gapToMedian)} above middle market price)`,
            )
          : t(
              `Di bawah harga tengah pasar (-${formatRupiah(Math.abs(gapToMedian))})`,
              `Below middle market price (-${formatRupiah(Math.abs(gapToMedian))})`,
            );

  return (
    <div className="space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-[#BAE6FD]">
        <div className="max-w-2xl">
          <p className="text-xs font-mono text-[#0369A1] mb-2">
            {t(
              'Ruang Latihan Interaktif · Empat Karakter Lawan Nyata',
              'Interactive Practice Room · Four Realistic Opponent Personas',
            )}
          </p>
          <h1 className="font-display text-3xl lg:text-4xl font-semibold tracking-tight text-[#0C4A6E]">
            {t(
              'Simulasi tawar-menawar sebelum percakapan asli',
              'Practice bargaining before the real conversation',
            )}
          </h1>
        </div>

        <button
          type="button"
          onClick={() => setSessionActive((v) => !v)}
          className="px-4 py-2 text-xs font-semibold border border-[#0284C7] text-[#0C4A6E] hover:bg-[#0284C7] hover:text-white transition-colors self-start lg:self-end whitespace-nowrap shrink-0 cursor-pointer"
        >
          {sessionActive
            ? t('Ubah Skenario & Karakter', 'Change Scenario & Persona')
            : t('Kembali ke Ruang Chat', 'Back to Practice Chat')}
        </button>
      </div>

      {/* Scenario Setup Drawer/Panel */}
      {!sessionActive && (
        <section className="bg-white border border-[#BAE6FD] p-6 lg:p-8 space-y-6">
          <h2 className="font-display text-lg font-semibold text-[#0C4A6E]">
            {t('Atur Skenario Latihan Negosiasi', 'Configure Bargaining Practice Scenario')}
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#0C4A6E] mb-1.5">
                  {t('Peran Anda dalam Latihan', 'Your Role in Practice')}
                </label>
                <div className="flex border border-[#BAE6FD] p-1">
                  <button
                    type="button"
                    onClick={() => setUserRole('buyer')}
                    className={`flex-1 py-2 text-xs font-semibold cursor-pointer ${
                      userRole === 'buyer' ? 'bg-[#0284C7] text-white' : 'text-[#0369A1]'
                    }`}
                  >
                    {t('Latihan sebagai Pembeli', 'Practice as Buyer')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setUserRole('seller')}
                    className={`flex-1 py-2 text-xs font-semibold cursor-pointer ${
                      userRole === 'seller' ? 'bg-[#0284C7] text-white' : 'text-[#0369A1]'
                    }`}
                  >
                    {t('Latihan sebagai Penjual', 'Practice as Seller')}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0C4A6E] mb-1">
                  {t('Nama Barang', 'Item Name')}
                </label>
                <input
                  type="text"
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#BAE6FD] focus:border-[#0284C7] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0C4A6E] mb-1">
                    {t(
                      `Harga Buka Awal (${currencySymbol})`,
                      `Opening Asking Price (${currencySymbol})`,
                    )}
                  </label>
                  <input
                    type="text"
                    inputMode={currency === 'IDR' ? 'numeric' : 'decimal'}
                    value={askingPriceText}
                    onChange={(e) =>
                      setAskingPriceText(sanitizePriceInputText(e.target.value, currency))
                    }
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#BAE6FD] focus:border-[#0284C7] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0C4A6E] mb-1">
                    {t(
                      `Harga tengah pasar (${currencySymbol})`,
                      `Middle market price (${currencySymbol})`,
                    )}
                  </label>
                  <input
                    type="text"
                    inputMode={currency === 'IDR' ? 'numeric' : 'decimal'}
                    value={fairMedianText}
                    onChange={(e) =>
                      setFairMedianText(sanitizePriceInputText(e.target.value, currency))
                    }
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#BAE6FD] focus:border-[#0284C7] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0C4A6E] mb-1">
                  {t('Ringkasan Kondisi & Alasan Penjual', 'Condition & Seller Notes')}
                </label>
                <input
                  type="text"
                  value={conditionSummary}
                  onChange={(e) => setConditionSummary(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#BAE6FD] focus:border-[#0284C7] focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-3">
              <label className="block text-xs font-semibold text-[#0C4A6E]">
                {t(
                  `Pilih Karakter Lawan (${userRole === 'buyer' ? 'Penjual AI' : 'Pembeli AI'})`,
                  `Choose Opponent Persona (${userRole === 'buyer' ? 'AI Seller' : 'AI Buyer'})`,
                )}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {personas.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPersona(p.id)}
                    className={`p-4 text-left border transition-colors cursor-pointer ${
                      persona === p.id
                        ? 'border-[#0284C7] bg-[#F0F9FF]'
                        : 'border-[#BAE6FD] bg-white hover:border-[#7DD3FC]'
                    }`}
                  >
                    <p className="text-sm font-semibold text-[#0C4A6E]">{p.title}</p>
                    <p className="text-xs text-[#0369A1] mt-1 leading-relaxed">
                      {p.description}
                    </p>
                  </button>
                ))}
              </div>

              {errorMsg && (
                <div className="p-2.5 bg-[#FFF1F2] border border-[#9F1239] text-xs text-[#9F1239]">
                  {errorMsg}
                </div>
              )}

              <div className="pt-3">
                <button
                  type="button"
                  onClick={startFreshSession}
                  className="w-full py-3 px-4 text-sm font-semibold bg-[#0284C7] text-white hover:bg-[#0369A1] transition-colors cursor-pointer"
                >
                  {t('Mulai Latihan Tawar', 'Start Bargaining Practice')}
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Active Sparring Arena */}
      {sessionActive && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* LEFT 8 COLS: Live Chat Thread */}
          <section className="lg:col-span-8 bg-white border border-[#BAE6FD] flex flex-col min-h-[580px]">
            {/* Arena Top Strip */}
            <div className="px-6 py-4 border-b border-[#BAE6FD] flex flex-wrap items-center justify-between gap-3 bg-[#F0F9FF]">
              <div>
                <p className="text-xs text-[#0369A1]">
                  {t('Lawan:', 'Opponent:')}{' '}
                  {userRole === 'buyer' ? t('Penjual', 'Seller') : t('Pembeli', 'Buyer')} ·{' '}
                  {t('Karakter', 'Persona')}{' '}
                  <span className="font-semibold text-[#0C4A6E]">
                    {personas.find((p) => p.id === persona)?.title}
                  </span>{' '}
                  · {city}
                </p>
                <h2 className="font-display text-base font-semibold text-[#0C4A6E] mt-0.5">
                  {itemName}
                </h2>
              </div>

              <div className="flex items-center gap-3">
                <select
                  value={persona}
                  disabled={messages.length > 0}
                  onChange={(e) => setPersona(e.target.value as CounterpartyPersona)}
                  className="px-2.5 py-1.5 text-xs border border-[#BAE6FD] bg-white focus:border-[#0284C7] focus:outline-none disabled:bg-[#E0F2FE] disabled:text-[#0369A1]"
                  aria-label={t('Ganti karakter lawan', 'Switch opponent persona')}
                  title={
                    messages.length > 0
                      ? t(
                          'Klik Ulangi untuk mengganti karakter lawan',
                          'Click Restart to switch opponent persona',
                        )
                      : t('Pilih karakter lawan', 'Choose opponent persona')
                  }
                >
                  {personas.map((p) => (
                    <option key={p.id} value={p.id}>
                      {t('Lawan:', 'Opponent:')} {p.title}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={startFreshSession}
                  className="min-h-[36px] px-2 text-xs font-medium inline-flex items-center gap-1 cursor-pointer text-[#0284C7] hover:text-[#0369A1]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {t('Ulangi', 'Restart')}
                </button>
              </div>
            </div>

            {/* Message Feed */}
            <div className="flex-1 p-6 space-y-5 overflow-y-auto max-h-[430px]">
              {/* Opening Context Line */}
              <div className="pb-4 border-b border-[#BAE6FD] text-xs text-[#0369A1] flex flex-wrap items-center justify-between gap-2">
                <span>
                  {t('Harga buka:', 'Opening price:')}{' '}
                  <strong className="font-mono text-[#0C4A6E]">
                    {formatRupiah(askingPriceNum)}
                  </strong>
                </span>
                <span>
                  {t('Harga tengah pasar:', 'Middle market price:')}{' '}
                  <strong className="font-mono text-[#0369A1]">
                    {formatRupiah(fairMedianNum)}
                  </strong>
                </span>
              </div>

              {messages.length === 0 ? (
                <div className="py-10 text-center space-y-3">
                  <p className="text-sm font-medium text-[#0C4A6E]">
                    {userRole === 'buyer'
                      ? t(
                          'Kirim pesan pembuka Anda kepada penjual',
                          'Send your opening message to the seller',
                        )
                      : t(
                          'Tawarkan barang Anda atau respon pertanyaan pembeli',
                          'Pitch your item or respond to the buyer',
                        )}
                  </p>
                  <div className="flex flex-wrap justify-center gap-2 max-w-xl mx-auto">
                    {(userRole === 'buyer'
                      ? lang === 'en'
                        ? [
                            `Hi, is this item still available? I checked listings in ${city} around ${formatRupiah(fairMedianNum)}. Would you take ${formatRupiah(Math.min(Math.round(fairMinNum * 0.96), Math.max(1000, Math.round(askingPriceNum * 0.88))))} if I pick it up today?`,
                            `Hello, are there any other flaws besides what's mentioned? If everything checks out, my budget maxes out at ${formatRupiah(Math.min(fairMinNum, Math.max(1000, Math.round(askingPriceNum * 0.93))))}.`,
                          ]
                        : [
                            `Halo kak, barangnya masih ada? Saya lihat pasaran di ${city} sekitar ${formatRupiah(fairMedianNum)}, boleh di ${formatRupiah(Math.min(Math.round(fairMinNum * 0.96), Math.max(1000, Math.round(askingPriceNum * 0.88))))} langsung ambil hari ini?`,
                            `Siang kak, kondisinya ada minus lain selain yang disebutkan? Kalau oke semua, budget saya mentok di ${formatRupiah(Math.min(fairMinNum, Math.max(1000, Math.round(askingPriceNum * 0.93))))}.`,
                          ]
                      : lang === 'en'
                        ? [
                            `Hi! Yes, the unit is available and matches the description. My asking price of ${formatRupiah(askingPriceNum)} is slightly negotiable for a deal today.`,
                          ]
                        : [
                            `Halo kak, unit masih tersedia dan kondisi sesuai deskripsi. Harga buka ${formatRupiah(askingPriceNum)} masih bisa nego tipis untuk transaksi hari ini.`,
                          ]
                    ).map((starter, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setUserInput(starter)}
                        className="px-3 py-2 text-xs text-left text-[#0C4A6E] bg-[#F0F9FF] hover:bg-[#E0F2FE] border border-[#BAE6FD] transition-colors cursor-pointer"
                      >
                        &ldquo;{starter}&rdquo;
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg, idx) => (
                  <div
                    key={idx}
                    className={`flex flex-col ${
                      msg.role === 'user' ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-[11px] font-mono text-[#0369A1] mb-1">
                      <span>
                        {msg.role === 'user'
                          ? userRole === 'buyer'
                            ? t('Anda (Pembeli)', 'You (Buyer)')
                            : t('Anda (Penjual)', 'You (Seller)')
                          : userRole === 'buyer'
                            ? t('Penjual AI', 'AI Seller')
                            : t('Pembeli AI', 'AI Buyer')}
                      </span>
                      {msg.offerAmount > 0 && (
                        <>
                          <span>·</span>
                          <span className="text-[#0C4A6E] font-semibold">
                            {formatRupiah(msg.offerAmount)}
                          </span>
                        </>
                      )}
                      <span>·</span>
                      <button
                        type="button"
                        onClick={() => void handleCopyMessage(msg.text, idx)}
                        className="inline-flex items-center gap-1 cursor-pointer text-[#0284C7] hover:text-[#0369A1]"
                        title={t('Salin pesan ini', 'Copy this message')}
                      >
                        {copiedMsgIdx === idx ? (
                          <>
                            <Check className="w-3 h-3 text-[#0369A1]" />
                            <span className="text-[#0369A1]">{t('Tersalin', 'Copied')}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>{t('Salin', 'Copy')}</span>
                          </>
                        )}
                      </button>
                    </div>
                    <div
                      className={`max-w-[85%] px-4 py-3 text-sm leading-relaxed border ${
                        msg.role === 'user'
                          ? 'bg-[#0284C7] text-white border-[#0284C7]'
                          : 'bg-[#F0F9FF] text-[#0C4A6E] border-[#BAE6FD]'
                      }`}
                    >
                      {scrubProsePriceFormats(msg.text, currency)}
                    </div>
                  </div>
                ))
              )}

              {isSending && (
                <div className="text-xs font-mono text-[#0369A1]">
                  {t(
                    'Lawan sedang mengetik balasan...',
                    'Opponent is typing a reply...',
                  )}
                </div>
              )}

              {dealStatus !== 'active' && (
                <div
                  className={`p-4 border text-xs ${
                    dealStatus === 'deal_reached'
                      ? 'bg-[#E0F2FE] border-[#7DD3FC] text-[#0369A1]'
                      : 'bg-[#FFF1F2] border-[#FECDD3] text-[#9F1239]'
                  }`}
                >
                  <p className="font-semibold">
                    {dealStatus === 'deal_reached'
                      ? t(
                          `Kesepakatan Tercapai di ${formatRupiah(currentOfferOnTable)}`,
                          `Deal Reached at ${formatRupiah(currentOfferOnTable)}`,
                        )
                      : t(
                          'Negosiasi Berakhir (Lawan Memilih Mundur)',
                          'Negotiation Ended (Opponent Walked Away)',
                        )}
                  </p>
                  <p className="mt-1">
                    {t(
                      'Simpan sesi ini ke riwayat Anda atau klik Ulangi untuk mencoba pendekatan berbeda.',
                      'Save this session to your History or click Restart to try a different approach.',
                    )}
                  </p>
                </div>
              )}

              <div ref={chatEndRef} />
            </div>

            {/* Composer */}
            <form
              onSubmit={handleSendTurn}
              className="p-4 border-t border-[#BAE6FD] bg-[#F0F9FF] space-y-2.5"
            >
              {!isSignedIn && (
                <div className="px-3 py-2 bg-white border border-[#BAE6FD] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-[#0C4A6E]">
                    {t(
                      'Mode tamu aktif: Anda bebas berlatih tawar-menawar langsung. Masuk Google hanya diperlukan bila ingin menyimpan transkrip ke Riwayat.',
                      'Guest mode active: you can practice live bargaining freely. Sign in with Google only if you want to save the transcript to History.',
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={onRequireSignIn}
                    className="px-2.5 py-1 font-semibold border border-[#0284C7] text-[#0C4A6E] hover:bg-[#0284C7] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {t('Masuk dengan Google', 'Sign in with Google')}
                  </button>
                </div>
              )}
              {errorMsg && (
                <div className="p-2.5 bg-[#FFF1F2] border border-[#9F1239] text-xs text-[#9F1239]">
                  {errorMsg}
                </div>
              )}
              {dealStatus === 'active' && (
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#0369A1]">
                  <span>{t('Isi cepat nominal:', 'Quick fill offer:')}</span>
                  <button
                    type="button"
                    onClick={() => setUserOfferText(formatNumericInput(fairMinNum, currency))}
                    className="px-2 py-0.5 bg-white border border-[#BAE6FD] hover:border-[#0284C7] font-mono tabular-nums text-[#0C4A6E] cursor-pointer"
                  >
                    {t('Batas Bawah', 'Fair Floor')} ({formatRupiah(fairMinNum)})
                  </button>
                  <button
                    type="button"
                    onClick={() => setUserOfferText(formatNumericInput(fairMedianNum, currency))}
                    className="px-2 py-0.5 bg-white border border-[#BAE6FD] hover:border-[#0284C7] font-mono tabular-nums text-[#0C4A6E] cursor-pointer"
                  >
                    {t('Harga tengah pasar', 'Middle market price')} ({formatRupiah(fairMedianNum)})
                  </button>
                  {userRole === 'seller' && (
                    <button
                      type="button"
                      onClick={() => setUserOfferText(formatNumericInput(fairMaxNum, currency))}
                      className="px-2 py-0.5 bg-white border border-[#BAE6FD] hover:border-[#0284C7] font-mono tabular-nums text-[#0C4A6E] cursor-pointer"
                    >
                      {t('Atas Wajar', 'Fair Ceiling')} ({formatRupiah(fairMaxNum)})
                    </button>
                  )}
                </div>
              )}
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  inputMode={currency === 'IDR' ? 'numeric' : 'decimal'}
                  value={userOfferText}
                  onChange={(e) =>
                    setUserOfferText(sanitizePriceInputText(e.target.value, currency))
                  }
                  disabled={dealStatus !== 'active' || isSending}
                  placeholder={t(
                    `Nominal tawaran (${currencySymbol}, opsional)`,
                    `Offer amount (${currencySymbol}, optional)`,
                  )}
                  className="sm:w-44 px-3 py-2 text-xs font-mono tabular-nums bg-white border border-[#BAE6FD] focus:border-[#0284C7] focus:outline-none disabled:bg-[#E0F2FE]"
                />
                <input
                  type="text"
                  maxLength={500}
                  value={userInput}
                  onChange={(e) => setUserInput(e.target.value)}
                  disabled={dealStatus !== 'active' || isSending}
                  placeholder={
                    dealStatus === 'active'
                      ? t(
                          'Tulis balasan tawar-menawar Anda...',
                          'Write your bargaining message...',
                        )
                      : t(
                          'Sesi selesai. Klik Ulangi untuk latihan baru.',
                          'Session ended. Click Restart for a new practice round.',
                        )
                  }
                  className="flex-1 px-3 py-2 text-sm bg-white border border-[#BAE6FD] focus:border-[#0284C7] focus:outline-none disabled:bg-[#E0F2FE]"
                />
                <button
                  type="submit"
                  disabled={!userInput.trim() || isSending || dealStatus !== 'active'}
                  className="min-h-[40px] px-4 py-2 text-xs font-semibold bg-[#0284C7] text-white hover:bg-[#0369A1] inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <span>{t('Kirim', 'Send')}</span>
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>
          </section>

          {/* RIGHT 4 COLS: Live Tactical Coach Panel */}
          <aside className="lg:col-span-4 bg-white border border-[#BAE6FD] divide-y divide-[#BAE6FD]">
            <div className="p-6 space-y-4">
              <p className="text-xs font-mono text-[#0369A1]">
                {t('Panel Pelatih Real-Time', 'Real-Time Coach Panel')}
              </p>

              <div>
                <p className="text-xs text-[#0369A1]">
                  {t('Harga di Meja Saat Ini', 'Current Offer on the Table')}
                </p>
                <p className="font-mono tabular-nums text-2xl font-semibold text-[#0C4A6E] mt-0.5">
                  {formatRupiah(currentOfferOnTable)}
                </p>
                <p
                  className={`text-xs font-mono tabular-nums mt-1 ${
                    isOfferFavorable ? 'text-[#0369A1]' : 'text-[#9F1239]'
                  }`}
                >
                  {offerPositionLabel}
                </p>
                <p className="text-[11px] font-mono tabular-nums text-[#0369A1] mt-1">
                  {t('Kisaran harga yang wajar:', 'Fair price range:')}{' '}
                  {formatRupiah(fairMinNum)} {t('sampai', 'to')} {formatRupiah(fairMaxNum)}
                </p>
              </div>

              <div className="pt-2 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#0369A1]">
                    {t('Kesiapan Lawan Sepakat', 'Opponent Readiness to Deal')}
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-[#0C4A6E]">
                    {willingnessScore}%
                  </span>
                </div>
                <div className="h-2 bg-[#E0F2FE] w-full">
                  <div
                    className="h-full bg-[#0284C7] transition-all duration-300"
                    style={{ width: `${Math.min(100, Math.max(0, willingnessScore))}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <p className="text-xs font-semibold text-[#0C4A6E] mb-1">
                  {t('Evaluasi Langkah Terakhir', 'Last Turn Feedback')}
                </p>
                <p className="text-xs text-[#0C4A6E] leading-relaxed">
                  {scrubProsePriceFormats(
                    latestCoachFeedback || defaultCoachFeedback,
                    currency,
                  )}
                </p>
              </div>

              <div className="pt-3 border-t border-[#BAE6FD]">
                <p className="text-xs font-semibold text-[#0369A1] mb-1">
                  {t('Saran Gerakan Berikutnya', 'Suggested Next Move')}
                </p>
                <p className="text-xs text-[#0C4A6E] leading-relaxed">
                  {scrubProsePriceFormats(latestNextMove || defaultNextMove, currency)}
                </p>
              </div>
            </div>

            <div className="p-6 space-y-3">
              {savedNotice && (
                <p className="text-xs text-[#0369A1] bg-[#E0F2FE] border border-[#7DD3FC] p-2.5">
                  {savedNotice}
                </p>
              )}
              <button
                type="button"
                disabled={messages.length === 0 || isSaving}
                onClick={() => void handleSaveTranscript()}
                className="w-full py-2.5 px-4 text-xs font-semibold bg-[#0284C7] text-white hover:bg-[#0369A1] transition-colors cursor-pointer disabled:opacity-50"
              >
                {isSaving
                  ? t('Menyimpan sesi...', 'Saving session...')
                  : isSignedIn
                    ? t('Simpan Transkrip ke Riwayat', 'Save Transcript to History')
                    : t('Masuk Google untuk Simpan Transkrip', 'Sign in with Google to Save Transcript')}
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};
