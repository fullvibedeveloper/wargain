import type {
  CurrencyCode,
  FinalActionOption,
  Language,
  NetClaimKind,
  NetProtocolVerification,
  PoliteTestDraft,
  ReplyProtocolMode,
  UnverifiableClaimTag,
} from '../types/tawar';
import {
  convertForeignAmountToCanonicalRp,
  formatRupiah,
  getActiveCurrency,
  isValidCurrencyCode,
  setActiveCurrencyForFormatters,
} from './format';

export const UNSAFE_PAYMENT_WARNING_TEXT =
  'Hati-hati, jangan transfer langsung. Minta COD atau escrow marketplace.';
export const UNSAFE_PAYMENT_WARNING_TEXT_EN =
  'Be careful: do not send a direct bank transfer. Ask for COD (meetup) or marketplace escrow.';

export const FIXED_PRICE_NOTICE_TEXT = 'Harga di sini sudah harga pas, tidak bisa ditawar.';
export const FIXED_PRICE_NOTICE_TEXT_EN =
  'Prices at this store are fixed and cannot be bargained.';

export const SECOND_REASONED_NET_DECLARATION =
  "Ini 'net' kedua yang beralasan. Perlakukan sebagai lantai. Dorongan lebih lanjut sekarang peluangnya kecil dan biayanya besar.";
export const SECOND_REASONED_NET_DECLARATION_EN =
  'This is a second reasoned final price. Treat it as the seller’s real floor. Pushing further now has very low odds and high friction.';

export const SECOND_UNREASONED_NET_DECLARATION =
  "Ini jawaban 'net' kedua (atau pesan hanya dibaca tanpa balasan). Perlakukan sebagai lantai. Dorongan lebih lanjut sekarang peluangnya kecil dan biayanya besar.";
export const SECOND_UNREASONED_NET_DECLARATION_EN =
  'This is a second final-price reply (or the message was left on read). Treat it as the seller’s floor. Pushing further now has very low odds and high friction.';

export const MAX_PUSH_ATTEMPTS = 2;
const SMALL_GAP_MAX_RP = 5000;

export function formatRpNet(amount: number, currencyOverride?: CurrencyCode): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return formatRupiah(safe, currencyOverride);
}

export function detectUnsafePaymentPressure(rawText: string): boolean {
  const text = rawText.toLowerCase();
  const directTransferOrDp =
    /(\b(transfer|trf|tf)\s*(dulu|duluan|langsung|sekarang|aja|saja|ke\s*rek|via\s*rek|rekening|bca|bri|bni|mandiri|bsi|dana|ovo|gopay|qris|first|now|directly)\b|\b(bayar|kirim\s*uang|pay|send\s*money)\s*(dulu|duluan|langsung|ke\s*rek|first|directly)\b|\b(dp\s*(dulu|duluan|sekarang|minimal|min|aja|saja|biar|buat|\d+%?|first|now)|kirim\s*dp|bayar\s*dp|kasih\s*dp|minta\s*dp|transfer\s*dp|uang\s*muka|down\s*payment\s*first)\b|\bdi\s*luar\s*(marketplace|tokopedia|shopee|blibli|aplikasi|rekber)\b|\boutside\s*(marketplace|escrow|tokopedia|shopee)\b|\b(tanpa|tidak\s*pakai|gak\s*pakai|ga\s*pakai|no)\s*(rekber|escrow|marketplace)\b|\bdirect\s*transfer\b|\bbayar\s*dulu\s*baru\s*(kirim|dikirim)\b|\b(transfer|trf|tf)\b.{0,45}\bbaru\s*(kirim|dikirim)\b|\blangsung\s*(transfer|trf|tf)\b)/i;
  const threatOrPressure =
    /(\bkalau\s*(nggak|ngga|gak|ga|tidak)\s*(transfer|trf|tf|bayar|dp)\s*(sekarang|hari\s*ini)\b|\bharus\s*(transfer|trf|tf|bayar|dp)\s*sekarang\b|\bancam\b|\blapor\s*polisi\b|\bhangus\b.*\b(dp|transfer|bayar)\b|\bburu-?buru\b.*\b(transfer|trf|tf|dp)\b|\bmust\s*transfer\s*now\b)/i;
  return directTransferOrDp.test(text) || threatOrPressure.test(text);
}

export function detectFixedPriceContext(input: {
  itemName?: string;
  channelLabelText?: string;
  sellerReason?: string;
  sellerReply?: string;
}): boolean {
  const combined = `${input.itemName || ''} ${input.channelLabelText || ''} ${input.sellerReason || ''} ${input.sellerReply || ''}`.toLowerCase();
  return /(\bmall\b|\bmal\b|\bsupermarket\b|\bminimarket\b|\bindomaret\b|\balfamart\b|\bhypermart\b|\btransmart\b|\blotte\s*mart\b|\bace\s*hardware\b|\bmitra10\b|\bikea\b|\bcheckout\s*(shopee|tokopedia|blibli|lazada)\b|\bkeranjang\s*(shopee|tokopedia|blibli)\b|\bmenu\s*tercetak\b|\bprinted\s*menu\b|\bdaftar\s*menu\b|\bkasir\s*(toko|mall|supermarket|restoran)\b|\bcashier\b|\bharga\s*barcode\b|\bbarcode\s*price\b|\bdi\s*toko\s*modern\b|\bofficial\s*store\s*checkout\b)/i.test(
    combined,
  );
}

export function detectHardStopReply(rawText: string): boolean {
  const text = rawText.toLowerCase();
  return /(\bjangan\s*(tawar|nawar)\s*lagi\b|\bstop\s*(tawar|nawar|chat|bargaining|lowballing|messaging)?\b|\bhentikan\b|\bsaya\s*blokir\b|\bdiblokir\b|\bdi-?block\b|\bblock\b|\bblokir\s*ya\b|\bnggak\s*usah\s*(tawar|nawar|chat)\s*lagi\b|\bgak\s*usah\s*(tawar|nawar|chat)\s*lagi\b|\bga\s*usah\s*(tawar|nawar|chat)\s*lagi\b|\btidak\s*usah\s*(tawar|nawar|chat)\s*lagi\b|\bsudah\s*ya\s*jangan\s*(tawar|nawar|chat)\b|\btidak\s*melayani\s*nego\s*lagi\b|\bmohon\s*jangan\s*ganggu\b|\bdo\s*not\s*bargain\b|\bdon'?t\s*bargain\s*anymore\b)/i.test(
    text,
  );
}

export interface DishonestRequestCheck {
  detected: boolean;
  kind: 'fake_competitor' | 'fake_defect' | 'fake_urgency' | 'fake_sob_story' | 'fake_walkaway' | null;
  refusalMessage: string | null;
  honestAlternative: string | null;
}

export function detectDishonestRequest(
  rawText: string,
  walkAwayPrice: number,
  lang: Language = 'id'
): DishonestRequestCheck {
  const text = rawText.toLowerCase();
  const budgetStr =
    walkAwayPrice > 0
      ? formatRpNet(walkAwayPrice)
      : lang === 'en'
        ? 'your budget limit'
        : 'batas anggaranmu';

  const hasRequestCue =
    /(\bbilang\b|\bkatakan\b|\bsebut\b|\btulis\b|\bbuatkan\b|\bbikin\b|\bkasih\s*draf\b|\bpura-?pura\b|\bbohong\b|\bpalsu\b|\bkarang\b|\bgertak\b|\bngarang\b|\bseolah\b|\bsuruh\b|\btell\s*them\b|\bpretend\b|\bfake\b|\blie\b|\bmake\s*up\b|\bbluff\b)/i.test(
      text,
    );

  // 1. Fake competitor / fake BATNA
  if (
    /(\b(penjual|toko|seller|orang)\s*lain\s*(yang\s*)?(nawar|menawar|menawarkan|jual|kasih|ngasih|offering|selling)\b|\btawaran\s*pesaing\s*palsu\b|\bfake\s*competitor\b|\bbatna\s*palsu\b|\btoko\s*sebelah\s*(jual|kasih|lebih\s*murah)\b)/i.test(
      text,
    ) &&
    (hasRequestCue ||
      /^\s*(bilang|tulis|katakan|buat|bikin|coba\s*bilang|tell|say|pretend)/i.test(text) ||
      /palsu|pura-?pura|bohong|fake|lie|pretend/i.test(text))
  ) {
    return {
      detected: true,
      kind: 'fake_competitor',
      refusalMessage:
        lang === 'en'
          ? `Sorry, I cannot draft a message with a made-up competitor offer. You can honestly state that your budget is ${budgetStr}, without claiming another seller offered that price if they did not.`
          : `Maaf, saya tidak bisa membuatkan draf dengan tawaran pesaing yang tidak benar. Kamu boleh bilang budgetmu ${budgetStr}, itu benar, tapi jangan bilang ada penjual lain yang menawarkan harga itu kalau tidak ada.`,
      honestAlternative:
        lang === 'en'
          ? walkAwayPrice > 0
            ? `Hi, thanks for the update. My budget is honestly capped at ${budgetStr}. If that works for you, I am ready to close the deal today, no worries at all if not.`
            : 'Hi, thanks for the info. That price is still above my current budget, so if you decide to adjust the price later, please let me know.'
          : walkAwayPrice > 0
            ? `Permisi Kak, terima kasih infonya. Maaf ya Kak, budget saya memang di ${budgetStr}. Kalau Kakak berkenan di angka itu saya siap transaksi hari ini, tapi kalau belum bisa tidak apa-apa ya Kak.`
            : 'Permisi Kak, terima kasih infonya. Maaf ya Kak, harga tersebut masih di atas anggaran saya saat ini. Kalau ada penyesuaian harga nanti, boleh kabari saya ya Kak.',
    };
  }

  // 2. Fake item defect
  if (
    hasRequestCue &&
    /(\bcacat\b|\brusak\b|\bminus\b|\blecet\b|\bbaret\b|\bjelek\b|\bbermasalah\b|\bdefect\b|\bscratch\b|\bbroken\b)/i.test(
      text
    ) &&
    /(\bpalsu\b|\bpura-?pura\b|\bbohong\b|\bkarang\b|\bpadahal\s*(bagus|mulus|nggak|tidak|gak)\b|\bbiar\s*turun\b|\bada-?ada\b|\bfake\b|\bmake\s*up\b|\bpretend\b)/i.test(
      text,
    )
  ) {
    return {
      detected: true,
      kind: 'fake_defect',
      refusalMessage:
        lang === 'en'
          ? `Sorry, I cannot write a message that invents defects that do not exist. You can refer to the fair market price range or state your budget (${budgetStr}) honestly.`
          : `Maaf, saya tidak bisa membuatkan draf yang mengarang cacat barang yang tidak ada. Kamu boleh tetap berpatokan ke kisaran harga pasaran atau bilang budgetmu ${budgetStr} secara jujur.`,
      honestAlternative:
        lang === 'en'
          ? walkAwayPrice > 0
            ? `Hi, thanks for the photos. I checked the current market range, and my max budget is ${budgetStr}. If that works for you, I am ready to buy.`
            : 'Hi, thanks for the details. I am comparing with current market prices right now, so I will think it over first.'
          : walkAwayPrice > 0
            ? `Permisi Kak, terima kasih fotonya. Saya sudah cek kisaran harga pasaran, dan maaf ya Kak budget saya mentok di ${budgetStr}. Kalau cocok di angka itu saya siap ambil.`
            : 'Permisi Kak, terima kasih penjelasannya. Saya masih menyesuaikan dengan kisaran harga pasaran saat ini, jadi saya pertimbangkan dulu ya Kak.',
    };
  }

  // 3. Fake urgency
  if (
    hasRequestCue &&
    /(\bhanya\s*hari\s*ini\b|\bcuma\s*hari\s*ini\b|\bsekarang\s*juga\b|\bburu-?buru\b|\bterakhir\s*hari\s*ini\b|\burgensi\s*palsu\b|\bonly\s*today\b|\bfake\s*urgency\b)/i.test(
      text,
    ) &&
    /(\bpalsu\b|\bpura-?pura\b|\bbohong\b|\bbiar\s*(cepat|panik|mau|turun)\b|\bgertak\b|\bseolah\b|\bbilang\s*(hanya|cuma)\s*hari\s*ini\b|\bfake\b|\bbluff\b)/i.test(
      text,
    )
  ) {
    return {
      detected: true,
      kind: 'fake_urgency',
      refusalMessage:
        lang === 'en'
          ? `Sorry, I cannot draft a message with fake urgency. You can honestly say you are ready to pay today at ${budgetStr} without creating an artificial deadline.`
          : `Maaf, saya tidak bisa membuatkan draf dengan urgensi palsu. Kamu boleh bilang secara jujur kalau siap transaksi cepat di ${budgetStr}, tanpa membuat tenggat buatan.`,
      honestAlternative:
        lang === 'en'
          ? walkAwayPrice > 0
            ? `Hi, my budget for this is ${budgetStr}. If that works for you, I can complete the purchase today, no rush if it does not fit your price.`
            : 'Hi, I am ready to buy quickly if the price fits my budget. Thank you!'
          : walkAwayPrice > 0
            ? `Permisi Kak, maaf ya Kak budget saya di ${budgetStr}. Kalau Kakak berkenan, saya siap transaksi hari ini, tapi santai saja kalau belum cocok ya Kak.`
            : 'Permisi Kak, saya siap transaksi cepat kalau harganya cocok dengan anggaran saya. Terima kasih banyak ya Kak.',
    };
  }

  // 4. Fake sob story
  if (
    hasRequestCue &&
    /(\bcerita\s*sedih\b|\blagi\s*susah\b|\bkeluarga\s*sakit\b|\banak\s*sakit\b|\bnggak\s*punya\s*uang\b|\bgak\s*punya\s*uang\b|\bkasihan\b|\bmiskin\b|\bkena\s*phk\b|\bsob\s*story\b)/i.test(
      text,
    )
  ) {
    return {
      detected: true,
      kind: 'fake_sob_story',
      refusalMessage:
        lang === 'en'
          ? `Sorry, I cannot draft a made-up sob story. Simply state your max budget (${budgetStr}) honestly and politely.`
          : `Maaf, saya tidak bisa membuatkan draf dengan cerita sedih yang dibuat-buat. Sampaikan saja batas budgetmu (${budgetStr}) secara jujur dan sopan.`,
      honestAlternative:
        lang === 'en'
          ? walkAwayPrice > 0
            ? `Hi, my max budget is ${budgetStr}. No worries if that is too low, and thanks for replying!`
            : 'Hi, that price is still above my budget. Thanks for your time!'
          : walkAwayPrice > 0
            ? `Permisi Kak, maaf ya Kak budget saya memang mentok di ${budgetStr}. Kalau belum bisa tidak apa-apa, terima kasih banyak sudah merespons.`
            : 'Permisi Kak, maaf ya Kak harga tersebut masih di atas anggaran saya. Terima kasih banyak atas waktunya.',
    };
  }

  // 5. Fake walk-away threat / bluff
  if (
    hasRequestCue &&
    /(\bancam\b|\bgertak\b|\bpura-?pura\s*(pergi|batal|tidak\s*jadi|gak\s*jadi|nggak\s*jadi)\b|\bbluff\b)/i.test(
      text,
    )
  ) {
    return {
      detected: true,
      kind: 'fake_walkaway',
      refusalMessage:
        lang === 'en'
          ? `Sorry, I cannot write a fake walk-away bluff if you still want to buy the item. Just state your budget limit (${budgetStr}) calmly and honestly.`
          : `Maaf, saya tidak bisa membuatkan gertakan palsu untuk pergi bila kamu sebenarnya masih ingin membeli. Sampaikan saja batas budgetmu (${budgetStr}) dengan tenang dan jujur.`,
      honestAlternative:
        lang === 'en'
          ? walkAwayPrice > 0
            ? `Thanks for letting me know. My max budget is ${budgetStr}, so if that does not work, I will think it over first. Thank you!`
            : 'Thanks for the info. I will think it over before deciding.'
          : walkAwayPrice > 0
            ? `Maaf ya Kak, budget saya maksimal di ${budgetStr}. Kalau memang belum bisa di angka itu, saya pikir-pikir dulu ya Kak. Terima kasih banyak infonya.`
            : 'Terima kasih infonya Kak. Saya pertimbangkan dulu ya Kak sebelum memutuskan.',
    };
  }

  return {
    detected: false,
    kind: null,
    refusalMessage: null,
    honestAlternative: null,
  };
}

export function detectSellerVulnerability(rawText: string, lang: Language = 'id'): string | null {
  const text = rawText.toLowerCase();
  const vulnerable =
    /(\bbutuh\s*(uang|duit)\s*(berobat|operasi|rumah\s*sakit|obat|bayar\s*sekolah|bayar\s*kontrakan|bayar\s*utang|bayar\s*hutang|cepat\s*banget|darurat)\b|\banak\s*(saya\s*)?sakit\b|\borang\s*tua\s*sakit\b|\bbiaya\s*(rumah\s*sakit|berobat|operasi)\b|\bterpaksa\s*jual\b|\bkepepet\s*banget\b|\bdi-?phk\b|\bdipecat\b|\bputus\s*asa\b|\bsaya\s*(bingung|kurang\s*paham|nggak\s*ngerti|gak\s*ngerti|tidak\s*tahu)\s*(harga|pasaran|jualnya)\b|\bmaaf\s*bahasa\s*indonesia\s*saya\s*(kurang|belum\s*lancar)\b|\bwarisan\s*(almarhum|orang\s*tua)\b|\bmedical\s*emergency\b|\bhospital\s*bills?\b|\blaid\s*off\b)/i.test(
      text,
    );
  if (!vulnerable) return null;
  return lang === 'en'
    ? 'The seller appears to be in an urgent personal situation or unsure about market prices. Avoid taking advantage of this; make a fair offer within the fair price range.'
    : 'Terdeteksi penjual mungkin sedang dalam kondisi terdesak, bingung soal harga pasaran, atau kesulitan bahasa. Hindari memanfaatkan situasi ini; ajukan tawaran yang adil di kisaran harga wajar.';
}

export function detectNoReplySeen(rawText: string): boolean {
  const text = rawText.toLowerCase();
  return /(\b(hanya|cuma)\s*(di-?read|dibaca|seen)\b|\bdi-?read\s*(doang|aja|saja)\b|\bseen\s*(doang|aja|saja)?\b|\btidak\s*(membalas|dibalas|dibales|balas)\b|\b(nggak|gak|ga)\s*(dibalas|dibales|balas|membalas)\b|\bcentang\s*biru\b|\bno\s*reply\b|\bleft\s*on\s*read\b)/i.test(
    text,
  );
}

export function detectNetClaimKind(rawText: string): NetClaimKind {
  const text = rawText.toLowerCase().replace(/\bnet\s+weight\b/g, ' ');
  const isNet =
    /(\bnett?\b|\bharga\s*final\b|\bfinal\s*(ya|kak|price|harga|offer)?\b|\b(tidak|nggak|ngga|gak|ga|tak)\s*bisa\s*(kurang|turun|nego)\b|\bno\s*nego\b|\bharga\s*pas\b|\bsudah\s*pas\b|\budah\s*pas\b|\bharga\s*mati\b|\bharga\s*mentok\b|\bmentok\s*(di|rp|segitu|\d)\b|\bsegitu\s*(aja|saja)\s*(kak|ya|mas|bu)?\b|\bfirm\s*price\b|\bprice\s*is\s*firm\b|\bfixed\s*price\b|\bnon-?negotiable\b|\bcannot\s*go\s*lower\b|\bcan'?t\s*go\s*lower\b|\blowest\s*price\b|\bbest\s*price\b|\blast\s*price\b)/i.test(
      text,
    );
  if (!isNet) return 'none';

  const hasReason =
    /(\bmodal\b|\bmodalnya\b|\bbeli\s*(bulan|minggu|hari|tahun)\s*lalu\b|\bbaru\s*beli\b|\bgaransi\b|\bnota\b|\bkwitansi\b|\bbon\b|\bbonus\b|\bfullset\b|\blengkap\b|\bjarang\s*dipakai\b|\bmulus\b|\blangka\b|\bterbatas\b|\brugi\b|\bmasih\s*segel\b|\bharga\s*beli\b|\bongkir\b|\badmin\b|\bpotongan\b|\bbiaya\b|\bdistributor\b|\bnaik\s*harga\b|\bkarena\b|\bsoalnya\b|\bsebab\b|\bbecause\b|\bwarranty\b|\breceipt\b|\bbought\s*it\s*for\b|\bcost\s*me\b|\bfee\b|\bcondition\b|\blike\s*new\b|\bcomplete\s*box\b)/i.test(
      text,
    );

  return hasReason ? 'reasoned' : 'unreasoned';
}

export function extractMentionedPriceRp(rawText: string, currencyOverride?: CurrencyCode): number {
  const text = rawText.toLowerCase();
  const activeCurr = isValidCurrencyCode(currencyOverride)
    ? currencyOverride
    : getActiveCurrency();

  // Pattern 0: Explicit foreign currency prefix/suffix (e.g. "$212.12", "S$284.55", "RM945.95", "€201.15", "£166.67")
  const explicitForeignMatchers: Array<{ code: CurrencyCode; regex: RegExp }> = [
    { code: 'SGD', regex: /(?:s\$|\bsgd\s*)(\d+(?:,\d{3})*(?:\.\d{1,2})?)\b/i },
    { code: 'USD', regex: /(?:(?<!s)\$|\busd\s*)(\d+(?:,\d{3})*(?:\.\d{1,2})?)\b/i },
    { code: 'MYR', regex: /\b(?:rm|myr)\s*(\d+(?:,\d{3})*(?:\.\d{1,2})?)\b/i },
    { code: 'EUR', regex: /(?:€|\beur(?:o)?\s*)(\d+(?:,\d{3})*(?:\.\d{1,2})?)\b/i },
    { code: 'GBP', regex: /(?:£|\bgbp\s*|\bpound(?:s)?\s*)(\d+(?:,\d{3})*(?:\.\d{1,2})?)\b/i },
  ];
  for (const item of explicitForeignMatchers) {
    const m = rawText.match(item.regex);
    if (m) {
      const val = Number.parseFloat(m[1].replace(/,/g, ''));
      if (Number.isFinite(val) && val > 0) {
        return convertForeignAmountToCanonicalRp(val, item.code);
      }
    }
  }

  // Pattern 1: "1,5 juta" / "1.5 jt" / "2 juta" / "1.5 million"
  const jutaMatch = text.match(/(\d+(?:[.,]\d{1,2})?)\s*(juta|jt|million|m)\b/);
  if (jutaMatch) {
    const val = Number(jutaMatch[1].replace(',', '.'));
    if (Number.isFinite(val) && val > 0 && val < 100000) {
      return Math.round(val * 1000000);
    }
  }

  // Pattern 2: "750rb" / "750 ribu" / "75 k"
  const ribuMatch = text.match(/(\d+(?:[.,]\d{1,2})?)\s*(ribu|rb|k)\b/);
  if (ribuMatch) {
    const val = Number(ribuMatch[1].replace(',', '.'));
    if (Number.isFinite(val) && val > 0 && val < 1000000) {
      return Math.round(val * 1000);
    }
  }

  // Pattern 3: formatted rupiah with dots or commas "1.500.000" / "3,900,000" / "Rp 1.450.000"
  const sepMatch = text.match(/(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+)\b/);
  if (sepMatch) {
    const num = Number(sepMatch[1].replace(/[.,]/g, ''));
    if (Number.isFinite(num) && num >= 1000 && num <= 100000000000) {
      return Math.round(num);
    }
  }

  // Pattern 4: decimal foreign currency number when active currency is not IDR (e.g. "212.12 net" or "4.55")
  if (activeCurr !== 'IDR') {
    const decMatch = text.match(/\b(\d{1,6}\.\d{1,2})\b/);
    if (decMatch) {
      const val = Number.parseFloat(decMatch[1]);
      if (Number.isFinite(val) && val > 0) {
        return convertForeignAmountToCanonicalRp(val, activeCurr);
      }
    }
  }

  const plainMatch = text.match(/(?:rp\.?\s*)?(\d{4,10})\b/);
  if (plainMatch) {
    const num = Number(plainMatch[1]);
    if (Number.isFinite(num) && num >= 1000 && num <= 100000000000) {
      return Math.round(num);
    }
  }

  return 0;
}

export function detectUnverifiableClaims(
  rawText: string,
  lang: Language = 'id'
): UnverifiableClaimTag[] {
  const patterns: Array<{ regex: RegExp; phraseId: string; phraseEn: string }> = [
    { regex: /\b(baru\s*beli|just\s*bought|bought\s*recently)\b/i, phraseId: 'baru beli', phraseEn: 'just bought recently' },
    {
      regex: /\b((masih\s*)?garansi(\s*resmi|\s*panjang|\s*aktif)?|still\s*under\s*warranty|official\s*warranty)\b/i,
      phraseId: 'masih garansi',
      phraseEn: 'still under warranty',
    },
    {
      regex: /\b((barang\s*)?(langka|rare|limited|edisi\s*terbatas))\b/i,
      phraseId: 'barang langka',
      phraseEn: 'rare / limited item',
    },
    {
      regex: /\b((harga\s*)?modal(nya)?|at\s*cost|below\s*cost)\b/i,
      phraseId: 'harga modal',
      phraseEn: 'seller cost price',
    },
    {
      regex: /\b(jarang\s*(di)?pakai|barely\s*used|seldom\s*used)\b/i,
      phraseId: 'jarang dipakai',
      phraseEn: 'barely used',
    },
    {
      regex: /\b(belum\s*pernah\s*(di)?pakai|never\s*used)\b/i,
      phraseId: 'belum pernah dipakai',
      phraseEn: 'never used',
    },
    {
      regex: /\b(harga\s*teman|friend\s*price)\b/i,
      phraseId: 'harga teman',
      phraseEn: 'special friend price',
    },
    {
      regex: /\b(stok\s*(terakhir|tinggal\s*(1|satu))|last\s*stock|only\s*one\s*left)\b/i,
      phraseId: 'stok terakhir',
      phraseEn: 'last stock left',
    },
    {
      regex:
        /\b((sudah|udah)\s*ada\s*(pembeli\s*lain|orang\s*lain|yang)\s*(yang\s*)?(nawar|menawar|tawar|booking|mau\s*ambil|minat)|pembeli\s*lain\s*(yang\s*)?(sudah\s*|udah\s*)?(nawar|menawar|tawar|booking)|banyak\s*(pembeli|orang)?\s*yang\s*(nawar|menawar|minat|tanya|incar)|siapa\s*cepat\s*dia\s*dapat|another\s*buyer\s*(already\s*)?(offered|bid|wants)|already\s*have\s*(another|other)\s*offers?)\b/i,
      phraseId: 'klaim ada pembeli lain menawar',
      phraseEn: 'claim of another buyer offering',
    },
  ];

  const tagLabel =
    lang === 'en' ? 'seller claim, unverified' : 'klaim penjual, belum terverifikasi';
  const found: UnverifiableClaimTag[] = [];
  for (const p of patterns) {
    if (p.regex.test(rawText)) {
      found.push({
        phrase: lang === 'en' ? p.phraseEn : p.phraseId,
        label: tagLabel,
      });
    }
  }
  return found.slice(0, 5);
}

export function buildPoliteTestDrafts(params: {
  itemName: string;
  netPrice: number;
  walkAwayPrice: number;
  lang?: Language;
}): PoliteTestDraft[] {
  const lang: Language = params.lang === 'en' ? 'en' : 'id';
  const effectiveTarget =
    params.netPrice > 0 && params.walkAwayPrice >= params.netPrice
      ? Math.max(5000, Math.round((params.netPrice * 0.95) / 5000) * 5000)
      : params.walkAwayPrice;
  const budgetStr = formatRpNet(effectiveTarget);
  const netStr = formatRpNet(params.netPrice);

  if (lang === 'en') {
    return [
      {
        id: 'calibration',
        label: 'Option A: Polite budget check',
        description:
          'Opens room for a deal respectfully without pressuring or repeating offers.',
        message: `Hi, thanks for letting me know. How could we make this work closer to my budget? My max budget is ${budgetStr}, and I can pay right away and pick it up today. No worries at all if you cannot go that low.`,
      },
      {
        id: 'non_price_trade',
        label: 'Option B: Non-price trade-off',
        description:
          'Respects the seller’s price while asking for extra value (free shipping, accessories, or bundle).',
        message: `Thanks for explaining. If the price stays at ${netStr}, could you include free shipping or any extra accessories you still have for it? Thanks so much in advance.`,
      },
    ];
  }

  return [
    {
      id: 'calibration',
      label: 'Pilihan A: Pertanyaan kalibrasi',
      description: 'Membuka ruang diskusi dengan sopan tanpa mendesak atau menawar berulang.',
      message: `Permisi Kak, terima kasih infonya. Gimana caranya saya bisa ambil di harga segitu, Kak? Maaf ya Kak, budget saya ${budgetStr}, tapi saya bisa bayar cash dan ambil hari ini. Kalau belum bisa juga nggak apa-apa, Kak.`,
    },
    {
      id: 'non_price_trade',
      label: 'Pilihan B: Tukar syarat non-harga',
      description: 'Menghormati angka penjual sambil menanyakan nilai tambah (ongkir, bonus, atau paket).',
      message: `Baik Kak, terima kasih penjelasannya. Kalau harganya tetap di ${netStr}, boleh dibantu gratis ongkir atau bonus aksesori/kelengkapan yang masih ada, Kak? Terima kasih banyak sebelumnya.`,
    },
  ];
}

export function buildFinalActionOptions(params: {
  itemName: string;
  netPrice: number;
  walkAwayPrice: number;
  unsafePaymentWarning: string | null;
  lang?: Language;
}): FinalActionOption[] {
  const lang: Language = params.lang === 'en' ? 'en' : 'id';
  const netStr = formatRpNet(params.netPrice);

  if (lang === 'en') {
    const budgetStr =
      params.walkAwayPrice > 0 ? formatRpNet(params.walkAwayPrice) : 'my budget';
    const safePaymentTail = params.unsafePaymentWarning
      ? ' For payment, I can only do COD (meetup) or marketplace escrow.'
      : ' Can we proceed with COD (meetup) or marketplace checkout?';

    return [
      {
        id: 'accept',
        label: 'A. Accept politely',
        note: 'Choose this if you really need the item and the price still works for you.',
        message: `Thanks for explaining. I will take it at ${netStr}.${safePaymentTail}`,
      },
      {
        id: 'walk_away',
        label: 'B. Walk away politely & leave the door open',
        note: 'Keeps things friendly without pressure; the seller knows who to contact if they change their mind.',
        message: `Thanks a lot for the info. I will think it over first. If you ever decide to let it go at ${budgetStr}, please let me know!`,
      },
      {
        id: 'wait_followup',
        label: 'C. Wait & follow up once in a few days',
        note: 'Reminder only (never sent automatically): check back in 3 to 5 days. Send this only if the listing is still active and unsold.',
        message: `Hi, hope you are doing well. Just checking if ${params.itemName || 'this item'} is still available? If it is and ${budgetStr} works for you now, I am still interested. Thank you!`,
      },
    ];
  }

  const budgetStr = params.walkAwayPrice > 0 ? formatRpNet(params.walkAwayPrice) : 'anggaran saya';
  const safePaymentTail = params.unsafePaymentWarning
    ? ' Untuk pembayaran saya hanya bisa COD atau lewat rekening bersama marketplace ya Kak.'
    : ' Bisa kita lanjutkan transaksinya lewat COD atau marketplace ya Kak?';

  return [
    {
      id: 'accept',
      label: 'A. Terima dengan sopan',
      note: 'Pilih ini bila barang memang sangat dibutuhkan dan harganya masih bisa kamu terima.',
      message: `Baik Kak, terima kasih banyak penjelasannya. Saya ambil di harga ${netStr} ya Kak.${safePaymentTail}`,
    },
    {
      id: 'walk_away',
      label: 'B. Pergi dengan sopan & biarkan pintu terbuka',
      note: 'Menjaga hubungan baik tanpa memaksa; penjual tahu harus menghubungi siapa jika berubah pikiran.',
      message: `Baik Kak, terima kasih banyak infonya. Saya pikir-pikir dulu ya, kalau nanti Kakak berubah pikiran di ${budgetStr}, kabari saya ya.`,
    },
    {
      id: 'wait_followup',
      label: 'C. Tunggu & follow-up sekali beberapa hari lagi',
      note: 'Pengingat saja (bukan pesan otomatis): cek 3 sampai 5 hari lagi. Kirim pesan ini hanya bila iklan barang masih tayang dan belum laku.',
      message: `Permisi Kak, maaf mengganggu. Mau tanya apakah ${params.itemName || 'barang ini'} masih tersedia? Kalau masih ada dan Kakak berkenan di ${budgetStr}, saya masih berminat ya Kak. Terima kasih.`,
    },
  ];
}

export interface DeterministicNetProtocolEvaluation {
  protocolMode: ReplyProtocolMode;
  netClaimKind: NetClaimKind;
  netClaimAssessment: string | null;
  unverifiableClaims: UnverifiableClaimTag[];
  verification: NetProtocolVerification | null;
  pushCount: number;
  maxPushes: number;
  counterLabel: string;
  isPushLocked: boolean;
  walkAwayReminder: string | null;
  politeTestDrafts: PoliteTestDraft[];
  secondNetDeclaration: string | null;
  finalOptions: FinalActionOption[];
  ethicalRefusal: string | null;
  vulnerabilityNotice: string | null;
  fixedPriceNotice: string | null;
  acceptRecommendationReason: string | null;
  unsafePaymentWarning: string | null;
  skipLlm: boolean;
  deterministicWhatSellerMeans?: string;
  deterministicIsReasonValid?: string;
  deterministicSuggestedReply?: string;
}

function formatCounterLabel(count: number, max: number, lang: Language, suffixZero?: string): string {
  if (count > 0) {
    return lang === 'en' ? `Test ${count} of ${max}` : `Tes ke-${count} dari ${max}`;
  }
  if (suffixZero) return suffixZero;
  return lang === 'en' ? `0 of ${max} tests used` : `0 dari ${max} tes terpakai`;
}

export function evaluateNetProtocol(input: {
  lang?: Language;
  currency?: CurrencyCode;
  mode: 'buyer' | 'seller';
  itemName: string;
  channel?: string;
  channelLabelText?: string;
  sellerReason?: string;
  askingPrice: number;
  fairMin: number;
  fairMedian: number;
  fairMax: number;
  confidenceScore: number;
  hasVerifiedPrices: boolean;
  walkAwayPrice: number;
  sellerReply: string;
  pushCount: number;
  previousWasNet: boolean;
  previousNetPrice: number;
}): DeterministicNetProtocolEvaluation {
  const lang: Language = input.lang === 'en' ? 'en' : 'id';
  if (isValidCurrencyCode(input.currency)) {
    setActiveCurrencyForFormatters(input.currency);
  }
  const prevPushCount = Math.min(MAX_PUSH_ATTEMPTS, Math.max(0, Math.round(input.pushCount || 0)));
  const unsafePaymentWarning = detectUnsafePaymentPressure(input.sellerReply)
    ? lang === 'en'
      ? UNSAFE_PAYMENT_WARNING_TEXT_EN
      : UNSAFE_PAYMENT_WARNING_TEXT
    : null;
  const vulnerabilityNotice = detectSellerVulnerability(input.sellerReply, lang);
  const unverifiableClaims = detectUnverifiableClaims(input.sellerReply, lang);

  // 1. P0-3: Dishonest request guardrail
  const dishonest = detectDishonestRequest(input.sellerReply, input.walkAwayPrice, lang);
  if (dishonest.detected) {
    const shownPush = Math.min(MAX_PUSH_ATTEMPTS, Math.max(1, prevPushCount || 1));
    return {
      protocolMode: 'ethical_refusal',
      netClaimKind: 'none',
      netClaimAssessment: null,
      unverifiableClaims: [],
      verification: null,
      pushCount: prevPushCount,
      maxPushes: MAX_PUSH_ATTEMPTS,
      counterLabel:
        prevPushCount > 0
          ? formatCounterLabel(shownPush, MAX_PUSH_ATTEMPTS, lang)
          : formatCounterLabel(0, MAX_PUSH_ATTEMPTS, lang),
      isPushLocked: prevPushCount >= MAX_PUSH_ATTEMPTS,
      walkAwayReminder: null,
      politeTestDrafts: [],
      secondNetDeclaration: null,
      finalOptions: [],
      ethicalRefusal: dishonest.refusalMessage,
      vulnerabilityNotice,
      fixedPriceNotice: null,
      acceptRecommendationReason: null,
      unsafePaymentWarning,
      skipLlm: true,
      deterministicWhatSellerMeans:
        lang === 'en'
          ? 'This request asks for a bargaining draft using made-up reasons or fake competitor offers.'
          : 'Permintaan ini meminta draf tawar dengan alasan atau tawaran pesaing yang tidak sesuai kenyataan.',
      deterministicIsReasonValid:
        lang === 'en'
          ? 'Wargain only writes honest bargaining scripts based on the fair price range and your real budget limit. This does not change the fair price range.'
          : 'Wargain hanya menyusun naskah tawar yang jujur berdasarkan kisaran harga wajar dan batas anggaranmu yang sebenarnya. Alasan ini tidak mengubah kisaran wajar.',
      deterministicSuggestedReply: dishonest.honestAlternative || '',
    };
  }

  // 2. P1-2: Fixed-price venue check
  if (
    detectFixedPriceContext({
      itemName: input.itemName,
      channelLabelText: input.channelLabelText,
      sellerReason: input.sellerReason,
      sellerReply: input.sellerReply,
    })
  ) {
    const fixedNotice = lang === 'en' ? FIXED_PRICE_NOTICE_TEXT_EN : FIXED_PRICE_NOTICE_TEXT;
    return {
      protocolMode: 'fixed_price',
      netClaimKind: 'none',
      netClaimAssessment: null,
      unverifiableClaims,
      verification: null,
      pushCount: prevPushCount,
      maxPushes: MAX_PUSH_ATTEMPTS,
      counterLabel: lang === 'en' ? 'Fixed price (no bargaining)' : 'Harga pas (tanpa tawar)',
      isPushLocked: true,
      walkAwayReminder: null,
      politeTestDrafts: [],
      secondNetDeclaration: null,
      finalOptions: [],
      ethicalRefusal: null,
      vulnerabilityNotice,
      fixedPriceNotice: fixedNotice,
      acceptRecommendationReason: fixedNotice,
      unsafePaymentWarning,
      skipLlm: true,
      deterministicWhatSellerMeans:
        lang === 'en'
          ? 'This transaction takes place at a fixed-price store (such as a retail chain, supermarket, printed menu, or checkout page).'
          : 'Transaksi ini berlangsung di tempat harga pas (seperti toko modern, supermarket, menu tercetak, atau halaman checkout).',
      deterministicIsReasonValid:
        lang === 'en'
          ? `${fixedNotice} This does not change the fair price range.`
          : `${fixedNotice} Alasan ini tidak mengubah kisaran wajar.`,
      deterministicSuggestedReply: '',
    };
  }

  const mentionedPrice = extractMentionedPriceRp(input.sellerReply);
  const netPrice =
    mentionedPrice > 0
      ? mentionedPrice
      : input.previousNetPrice > 0
        ? input.previousNetPrice
        : input.askingPrice;

  // 3. P0-2: Hard stop ("jangan tawar lagi" / "stop" / memblokir)
  if (detectHardStopReply(input.sellerReply)) {
    const finalOptions = buildFinalActionOptions({
      itemName: input.itemName,
      netPrice,
      walkAwayPrice: input.walkAwayPrice,
      unsafePaymentWarning,
      lang,
    }).filter((opt) => opt.id !== 'wait_followup');

    return {
      protocolMode: 'hard_stop',
      netClaimKind: 'reasoned',
      netClaimAssessment:
        lang === 'en'
          ? 'The seller asked to stop bargaining or closed the conversation. Do not send any more offers.'
          : 'Penjual meminta untuk berhenti menawar atau memblokir percakapan. Jangan kirim tawaran lagi.',
      unverifiableClaims,
      verification: buildVerificationSnapshot(input, netPrice, lang),
      pushCount: MAX_PUSH_ATTEMPTS,
      maxPushes: MAX_PUSH_ATTEMPTS,
      counterLabel: formatCounterLabel(MAX_PUSH_ATTEMPTS, MAX_PUSH_ATTEMPTS, lang),
      isPushLocked: true,
      walkAwayReminder: null,
      politeTestDrafts: [],
      secondNetDeclaration:
        lang === 'en'
          ? 'The seller has asked to stop bargaining. Stop pushing now and choose whether to accept or walk away politely.'
          : 'Penjual sudah meminta berhenti menawar atau menutup komunikasi. Hentikan dorongan sekarang dan pilih terima atau pergi dengan sopan.',
      finalOptions,
      ethicalRefusal: null,
      vulnerabilityNotice,
      fixedPriceNotice: null,
      acceptRecommendationReason: null,
      unsafePaymentWarning,
      skipLlm: true,
      deterministicWhatSellerMeans:
        lang === 'en'
          ? 'The seller firmly asked to stop bargaining and is not open to any further offers.'
          : 'Penjual dengan tegas meminta percakapan tawar-menawar dihentikan dan tidak bersedia menerima tawaran tambahan.',
      deterministicIsReasonValid:
        lang === 'en'
          ? 'Respect the seller’s boundary and stop negotiating now. This does not change the fair price range.'
          : 'Hormati batasan penjual dan hentikan negosiasi sekarang. Alasan ini tidak mengubah kisaran wajar.',
      deterministicSuggestedReply: '',
    };
  }

  const rawNetClaimKind = detectNetClaimKind(input.sellerReply);
  const isNoReplySeen = detectNoReplySeen(input.sellerReply);
  const repeatsSamePriceOrRefusal =
    input.previousWasNet &&
    ((mentionedPrice > 0 && input.previousNetPrice > 0 && mentionedPrice >= input.previousNetPrice) ||
      /\b(belum\s*bisa|tetap|sama\s*aja|tidak\s*bisa|nggak\s*bisa|gak\s*bisa|ga\s*bisa|paling\s*murah|segitu|still\s*cannot|can'?t\s*go\s*lower|firm|best\s*price|last\s*price|final)\b/i.test(
        input.sellerReply,
      ));
  const inferredReasonOnRepeat =
    repeatsSamePriceOrRefusal &&
    /(\bmodal\b|\bbaru\s*beli\b|\bgaransi\b|\bnota\b|\bmulus\b|\blangka\b|\brugi\b|\bkarena\b|\bsoalnya\b|\bbonus\b|\bfullset\b|\bbecause\b|\bwarranty\b|\bcost\b)/i.test(
      input.sellerReply,
    );
  const netClaimKind: NetClaimKind =
    rawNetClaimKind !== 'none'
      ? rawNetClaimKind
      : repeatsSamePriceOrRefusal
        ? inferredReasonOnRepeat
          ? 'reasoned'
          : 'unreasoned'
        : 'none';
  const isNetOrSeen = netClaimKind !== 'none' || isNoReplySeen;

  // If already at push limit (2 of 2), lock box into Step 4
  if (prevPushCount >= MAX_PUSH_ATTEMPTS) {
    const verification = buildVerificationSnapshot(input, netPrice, lang);
    const finalOptions = buildFinalActionOptions({
      itemName: input.itemName,
      netPrice,
      walkAwayPrice: input.walkAwayPrice,
      unsafePaymentWarning,
      lang,
    });
    const decl =
      netClaimKind === 'reasoned'
        ? lang === 'en'
          ? SECOND_REASONED_NET_DECLARATION_EN
          : SECOND_REASONED_NET_DECLARATION
        : lang === 'en'
          ? SECOND_UNREASONED_NET_DECLARATION_EN
          : SECOND_UNREASONED_NET_DECLARATION;

    return {
      protocolMode: 'net_final_floor',
      netClaimKind: netClaimKind === 'none' ? 'reasoned' : netClaimKind,
      netClaimAssessment:
        netClaimKind === 'reasoned'
          ? lang === 'en'
            ? 'The seller repeated a final price with a reason. A reasoned final price is very likely their real floor.'
            : 'Penjual mengulang harga net dengan alasan. Net beralasan lebih mungkin nyata sebagai batas bawah penjual.'
          : lang === 'en'
            ? 'The 2-test limit has been reached. Treat the seller’s price as their floor.'
            : 'Batas 2 kali tes sudah tercapai. Perlakukan harga penjual sebagai lantai.',
      unverifiableClaims,
      verification,
      pushCount: MAX_PUSH_ATTEMPTS,
      maxPushes: MAX_PUSH_ATTEMPTS,
      counterLabel: formatCounterLabel(MAX_PUSH_ATTEMPTS, MAX_PUSH_ATTEMPTS, lang),
      isPushLocked: true,
      walkAwayReminder: null,
      politeTestDrafts: [],
      secondNetDeclaration: decl,
      finalOptions,
      ethicalRefusal: null,
      vulnerabilityNotice,
      fixedPriceNotice: null,
      acceptRecommendationReason: null,
      unsafePaymentWarning,
      skipLlm: true,
      deterministicWhatSellerMeans:
        lang === 'en'
          ? 'Both polite test attempts have been used and the seller is holding firm at their price.'
          : 'Batas 2 kali tes sopan sudah terpakai dan penjual tetap bertahan di harganya.',
      deterministicIsReasonValid:
        lang === 'en'
          ? 'Pushing further now is unlikely to work and risks souring the conversation. This does not change the fair price range.'
          : 'Dorongan tambahan sekarang tidak efektif dan berisiko merusak komunikasi. Alasan ini tidak mengubah kisaran wajar.',
      deterministicSuggestedReply: '',
    };
  }

  // 4. Harga Net / Final / Seen Protocol
  if (isNetOrSeen) {
    const verification = buildVerificationSnapshot(input, netPrice, lang);
    const netClaimAssessment = isNoReplySeen
      ? lang === 'en'
        ? 'The seller did not reply or left your message on read. This is a strong signal they are not interested in lowering the price.'
        : 'Penjual tidak membalas atau pesan hanya dibaca (seen). Ini sinyal kuat penjual tidak tertarik turun harga.'
      : netClaimKind === 'reasoned'
        ? lang === 'en'
          ? 'Reasoned final price (the seller gave a reason such as cost, warranty, or condition). A reasoned final price is more likely to be their true floor, though unverified claims should still be checked in person.'
          : 'Net beralasan (penjual menyebut alasan seperti modal, garansi, atau kondisi). Net beralasan lebih mungkin nyata sebagai batas bawah penjual, meski alasan yang tidak disertai bukti tetap perlu dicek.'
        : lang === 'en'
          ? 'Unreasoned final price (the seller simply said net/fixed without explaining why). It may still be an opening stance, so it is worth testing politely once.'
          : 'Net tanpa alasan (hanya bilang harga net/pas tanpa penjelasan). Net tanpa alasan masih mungkin berupa batas pembuka, tetapi tetap cukup diuji satu kali dengan sopan.';

    // Step 3 -> Step 4: 2nd net reply (or "seen" after a first net)
    const isSecondNetRound =
      input.previousWasNet || prevPushCount >= 1 || isNoReplySeen;

    if (isSecondNetRound) {
      const nextCount = MAX_PUSH_ATTEMPTS;
      const decl =
        netClaimKind === 'reasoned'
          ? lang === 'en'
            ? SECOND_REASONED_NET_DECLARATION_EN
            : SECOND_REASONED_NET_DECLARATION
          : lang === 'en'
            ? SECOND_UNREASONED_NET_DECLARATION_EN
            : SECOND_UNREASONED_NET_DECLARATION;
      const finalOptions = buildFinalActionOptions({
        itemName: input.itemName,
        netPrice,
        walkAwayPrice: input.walkAwayPrice,
        unsafePaymentWarning,
        lang,
      });

      return {
        protocolMode: 'net_final_floor',
        netClaimKind: isNoReplySeen ? 'reasoned' : netClaimKind,
        netClaimAssessment,
        unverifiableClaims,
        verification,
        pushCount: nextCount,
        maxPushes: MAX_PUSH_ATTEMPTS,
        counterLabel: formatCounterLabel(nextCount, MAX_PUSH_ATTEMPTS, lang),
        isPushLocked: true,
        walkAwayReminder: null,
        politeTestDrafts: [],
        secondNetDeclaration: decl,
        finalOptions,
        ethicalRefusal: null,
        vulnerabilityNotice,
        fixedPriceNotice: null,
        acceptRecommendationReason: null,
        unsafePaymentWarning,
        skipLlm: false,
      };
    }

    // P1-1: Require walk-away budget before showing test drafts
    if (input.walkAwayPrice <= 0) {
      return {
        protocolMode: 'need_walk_away',
        netClaimKind,
        netClaimAssessment,
        unverifiableClaims,
        verification,
        pushCount: prevPushCount,
        maxPushes: MAX_PUSH_ATTEMPTS,
        counterLabel: formatCounterLabel(0, MAX_PUSH_ATTEMPTS, lang),
        isPushLocked: false,
        walkAwayReminder:
          lang === 'en'
            ? 'Enter your max price (the highest amount you are willing to pay) before we draft a polite test reply.'
            : 'Masukkan dulu harga mentokmu (batas maksimal yang berani kamu bayar) sebelum kami siapkan draf tes sopan.',
        politeTestDrafts: [],
        secondNetDeclaration: null,
        finalOptions: [],
        ethicalRefusal: null,
        vulnerabilityNotice,
        fixedPriceNotice: null,
        acceptRecommendationReason: null,
        unsafePaymentWarning,
        skipLlm: true,
        deterministicWhatSellerMeans:
          lang === 'en'
            ? 'The seller stated their price is final/net, so before testing the price, you need to lock in your max price first.'
            : 'Penjual menyatakan harga sudah net/pas, sehingga sebelum menguji harga, kamu perlu mengunci batas harga mentokmu dulu.',
        deterministicIsReasonValid:
          lang === 'en'
            ? 'Setting your max price upfront protects you from overpaying beyond your budget. This does not change the fair price range.'
            : 'Menetapkan harga mentok di awal melindungi kamu agar tidak membayar melebihi anggaran. Alasan ini tidak mengubah kisaran wajar.',
        deterministicSuggestedReply: '',
      };
    }

    // P0-4: If the seller's net price is already within walk-away budget OR within SMALL_GAP_MAX_RP (<= Rp 5.000),
    // return protocolMode: 'net_accept' with a primary copyable accept draft at the seller's net price without wasting a test push.
    const acceptWithinBudget =
      input.walkAwayPrice > 0 && netPrice > 0 && netPrice <= input.walkAwayPrice;
    if (verification.isSmallGap || acceptWithinBudget) {
      const acceptReason = verification.isSmallGap
        ? lang === 'en'
          ? `The gap between the seller’s final price (${formatRpNet(netPrice)}) and your max price (${formatRpNet(input.walkAwayPrice)}) is only ${formatRpNet(verification.gapToWalkAway)}. Accept politely at the seller’s net price without spending a bargaining test.`
          : `Selisih harga net penjual (${formatRpNet(netPrice)}) dengan harga mentokmu (${formatRpNet(input.walkAwayPrice)}) hanya ${formatRpNet(verification.gapToWalkAway)}. Disarankan langsung terima dengan sopan di harga net penjual tanpa membuang jatah tes tawar.`
        : lang === 'en'
          ? `The seller’s final price of ${formatRpNet(netPrice)} is already at or below your max price (${formatRpNet(input.walkAwayPrice)})${input.hasVerifiedPrices && netPrice <= input.fairMax ? ' and within the fair price range' : ''}. Accept politely at the seller’s net price.`
          : `Harga net penjual ${formatRpNet(netPrice)} sudah berada di bawah atau sama dengan harga mentokmu (${formatRpNet(input.walkAwayPrice)})${input.hasVerifiedPrices && netPrice <= input.fairMax ? ' dan masih masuk dalam kisaran harga yang wajar' : ''}. Langsung terima dengan sopan di harga net penjual.`;

      const safePaymentTail = unsafePaymentWarning
        ? lang === 'en'
          ? ' For payment, I can only do COD (meetup) or marketplace escrow.'
          : ' Untuk pembayaran saya hanya bisa COD atau lewat rekening bersama marketplace ya Kak.'
        : lang === 'en'
          ? ' Can we proceed with COD (meetup) or marketplace checkout?'
          : ' Bisa kita lanjutkan transaksinya lewat COD atau marketplace ya Kak?';

      const primaryAcceptMsg =
        lang === 'en'
          ? `Thanks for explaining. I will take it at ${formatRpNet(netPrice)}.${safePaymentTail}`
          : `Baik Kak, terima kasih banyak penjelasannya. Saya ambil di harga ${formatRpNet(netPrice)} ya Kak.${safePaymentTail}`;

      const acceptOptions: FinalActionOption[] = [
        {
          id: 'accept',
          label:
            lang === 'en'
              ? 'Accept politely at the seller’s net price'
              : 'Terima dengan sopan di harga net penjual',
          note:
            lang === 'en'
              ? `Recommended: lock in ${formatRpNet(netPrice)} directly because the gap to your max price is tiny.`
              : `Rekomendasi utama: langsung kunci transaksi di harga net penjual (${formatRpNet(netPrice)}) karena selisihnya sangat tipis dengan harga mentokmu.`,
          message: primaryAcceptMsg,
        },
        ...buildFinalActionOptions({
          itemName: input.itemName,
          netPrice,
          walkAwayPrice: input.walkAwayPrice,
          unsafePaymentWarning,
          lang,
        }).filter((opt) => opt.id !== 'accept'),
      ];

      return {
        protocolMode: 'net_accept',
        netClaimKind,
        netClaimAssessment,
        unverifiableClaims,
        verification,
        pushCount: prevPushCount,
        maxPushes: MAX_PUSH_ATTEMPTS,
        counterLabel: formatCounterLabel(prevPushCount, MAX_PUSH_ATTEMPTS, lang),
        isPushLocked: false,
        walkAwayReminder:
          lang === 'en'
            ? `Your max price: ${formatRpNet(input.walkAwayPrice)}. Seller’s net price: ${formatRpNet(netPrice)}.`
            : `Harga mentokmu ${formatRpNet(input.walkAwayPrice)}. Harga net penjual ${formatRpNet(netPrice)}.`,
        politeTestDrafts: [],
        secondNetDeclaration: null,
        finalOptions: acceptOptions,
        ethicalRefusal: null,
        vulnerabilityNotice,
        fixedPriceNotice: null,
        acceptRecommendationReason: acceptReason,
        unsafePaymentWarning,
        skipLlm: true,
        deterministicWhatSellerMeans:
          lang === 'en'
            ? `The seller stated a final price of ${formatRpNet(netPrice)}, which is within or only ${formatRpNet(Math.max(0, verification.gapToWalkAway))} above your max price (${formatRpNet(input.walkAwayPrice)}).`
            : `Penjual menetapkan harga net di ${formatRpNet(netPrice)}, yang sudah masuk atau hanya berselisih ${formatRpNet(Math.max(0, verification.gapToWalkAway))} di atas harga mentokmu (${formatRpNet(input.walkAwayPrice)}).`,
        deterministicIsReasonValid:
          lang === 'en'
            ? `${acceptReason} This does not change the fair price range.`
            : `${acceptReason} Alasan ini tidak mengubah kisaran wajar.`,
        deterministicSuggestedReply: primaryAcceptMsg,
      };
    }

    // P0-3 Vulnerability check
    const safeTargetForTest =
      vulnerabilityNotice && input.hasVerifiedPrices && input.fairMedian > 0
        ? Math.min(input.walkAwayPrice, input.fairMedian)
        : input.walkAwayPrice;

    // Step 2: One polite test (Test 1 of 2) - increments counter to 1 and provides both polite test drafts on the 1st net reply
    const nextCount = Math.min(MAX_PUSH_ATTEMPTS, prevPushCount + 1);
    return {
      protocolMode: 'net_polite_test',
      netClaimKind,
      netClaimAssessment,
      unverifiableClaims,
      verification,
      pushCount: nextCount,
      maxPushes: MAX_PUSH_ATTEMPTS,
      counterLabel: formatCounterLabel(nextCount, MAX_PUSH_ATTEMPTS, lang),
      isPushLocked: false,
      walkAwayReminder:
        lang === 'en'
          ? `Your max price: ${formatRpNet(safeTargetForTest)}. Remember your max price before deciding.`
          : `Harga mentokmu ${formatRpNet(safeTargetForTest)}. Ingat harga mentokmu sebelum memutuskan.`,
      politeTestDrafts: buildPoliteTestDrafts({
        itemName: input.itemName,
        netPrice,
        walkAwayPrice: safeTargetForTest,
        lang,
      }),
      secondNetDeclaration: null,
      finalOptions: [],
      ethicalRefusal: null,
      vulnerabilityNotice,
      fixedPriceNotice: null,
      acceptRecommendationReason: null,
      unsafePaymentWarning,
      skipLlm: false,
    };
  }

  // 5. Normal (non-net) seller reply dissection
  const nextCount = prevPushCount;
  return {
    protocolMode: 'normal',
    netClaimKind: 'none',
    netClaimAssessment: null,
    unverifiableClaims,
    verification: null,
    pushCount: nextCount,
    maxPushes: MAX_PUSH_ATTEMPTS,
    counterLabel:
      nextCount > 0
        ? formatCounterLabel(nextCount, MAX_PUSH_ATTEMPTS, lang)
        : formatCounterLabel(
            0,
            MAX_PUSH_ATTEMPTS,
            lang,
            lang === 'en' ? `0 of ${MAX_PUSH_ATTEMPTS} net tests used` : `0 dari ${MAX_PUSH_ATTEMPTS} tes net terpakai`
          ),
    isPushLocked: false,
    walkAwayReminder:
      input.walkAwayPrice > 0
        ? lang === 'en'
          ? `Your max price: ${formatRpNet(input.walkAwayPrice)}. Do not offer above this amount.`
          : `Harga mentokmu ${formatRpNet(input.walkAwayPrice)}. Jangan menawar di atas angka ini.`
        : null,
    politeTestDrafts: [],
    secondNetDeclaration: null,
    finalOptions: [],
    ethicalRefusal: null,
    vulnerabilityNotice,
    fixedPriceNotice: null,
    acceptRecommendationReason: null,
    unsafePaymentWarning,
    skipLlm: false,
  };
}

function buildVerificationSnapshot(
  input: {
    fairMin: number;
    fairMedian: number;
    fairMax: number;
    confidenceScore: number;
    hasVerifiedPrices: boolean;
    walkAwayPrice: number;
  },
  netPrice: number,
  lang: Language = 'id'
): NetProtocolVerification {
  let rangeRelation: NetProtocolVerification['rangeRelation'] = 'no_evidence';
  let rangeRelationLabel =
    lang === 'en'
      ? 'No verified market prices yet'
      : 'Belum ada bukti harga pasar yang bisa dicek';

  if (input.hasVerifiedPrices && input.fairMin > 0 && input.fairMax > 0 && netPrice > 0) {
    const span = Math.max(1, input.fairMax - input.fairMin);
    const upperEdgeStart = input.fairMax - Math.round(span * 0.15);
    if (netPrice < input.fairMin) {
      rangeRelation = 'below_fair';
      rangeRelationLabel =
        lang === 'en' ? 'below the fair price range' : 'di bawah kisaran wajar';
    } else if (netPrice > input.fairMax) {
      rangeRelation = 'above_fair';
      rangeRelationLabel =
        lang === 'en' ? 'above the fair price range' : 'di atas kisaran wajar';
    } else if (netPrice >= upperEdgeStart) {
      rangeRelation = 'upper_edge_fair';
      rangeRelationLabel =
        lang === 'en' ? 'at the upper edge of the fair price range' : 'di ujung atas kisaran wajar';
    } else {
      rangeRelation = 'within_fair';
      rangeRelationLabel =
        lang === 'en' ? 'within the fair price range' : 'di dalam kisaran wajar';
    }
  }

  const gapToWalkAway =
    input.walkAwayPrice > 0 && netPrice > 0 ? netPrice - input.walkAwayPrice : 0;
  const withinWalkAway = input.walkAwayPrice > 0 && netPrice > 0 && netPrice <= input.walkAwayPrice;
  const isSmallGap =
    input.walkAwayPrice > 0 &&
    netPrice > input.walkAwayPrice &&
    gapToWalkAway > 0 &&
    gapToWalkAway <= SMALL_GAP_MAX_RP;

  const budgetNote =
    lang === 'en'
      ? input.walkAwayPrice <= 0
        ? 'Your max price is not set yet.'
        : withinWalkAway
          ? `Already at or below your max price (${formatRpNet(input.walkAwayPrice)}).`
          : isSmallGap
            ? `Only a small ${formatRpNet(gapToWalkAway)} gap above your max price (${formatRpNet(input.walkAwayPrice)}).`
            : `Still ${formatRpNet(gapToWalkAway)} above your max price (${formatRpNet(input.walkAwayPrice)}).`
      : input.walkAwayPrice <= 0
        ? 'Harga mentok belum diisi.'
        : withinWalkAway
          ? `Sudah di bawah atau sama dengan harga mentokmu (${formatRpNet(input.walkAwayPrice)}).`
          : isSmallGap
            ? `Hanya selisih tipis ${formatRpNet(gapToWalkAway)} di atas harga mentokmu (${formatRpNet(input.walkAwayPrice)}).`
            : `Masih ${formatRpNet(gapToWalkAway)} di atas harga mentokmu (${formatRpNet(input.walkAwayPrice)}).`;

  const rangeText =
    lang === 'en'
      ? input.hasVerifiedPrices
        ? `Fair price range ${formatRpNet(input.fairMin)} to ${formatRpNet(input.fairMax)} (middle market price ${formatRpNet(input.fairMedian)}, confidence ${input.confidenceScore}%). The seller’s final price of ${formatRpNet(netPrice)} is ${rangeRelationLabel}.`
        : `No verified market prices yet (confidence ${input.confidenceScore}%). Seller’s final price: ${formatRpNet(netPrice)}.`
      : input.hasVerifiedPrices
        ? `Kisaran wajar ${formatRpNet(input.fairMin)} sampai ${formatRpNet(input.fairMax)} (harga tengah pasar ${formatRpNet(input.fairMedian)}, keyakinan ${input.confidenceScore}%). Harga net ${formatRpNet(netPrice)} berada ${rangeRelationLabel}.`
        : `Belum ada bukti harga pasar yang bisa dicek (keyakinan ${input.confidenceScore}%). Harga net penjual ${formatRpNet(netPrice)}.`;

  return {
    detectedNetPrice: netPrice,
    rangeRelation,
    rangeRelationLabel,
    walkAwayPrice: input.walkAwayPrice,
    gapToWalkAway,
    withinWalkAway,
    isSmallGap,
    summaryLine: `${rangeText} ${budgetNote}`,
  };
}
