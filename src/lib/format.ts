import {
  CurrencyCode,
  ImageUploadPayload,
  Language,
  SalesChannel,
  VerdictCode,
} from '../types/tawar';

export interface CurrencyMeta {
  code: CurrencyCode;
  symbol: string;
  optionLabel: string;
  rateToRp: number;
  decimals: number;
}

export const CURRENCY_META: Record<CurrencyCode, CurrencyMeta> = {
  IDR: {
    code: 'IDR',
    symbol: 'Rp',
    optionLabel: 'IDR (Rp)',
    rateToRp: 1,
    decimals: 0,
  },
  USD: {
    code: 'USD',
    symbol: '$',
    optionLabel: 'USD ($)',
    rateToRp: 16500,
    decimals: 2,
  },
  SGD: {
    code: 'SGD',
    symbol: 'S$',
    optionLabel: 'SGD (S$)',
    rateToRp: 12300,
    decimals: 2,
  },
  MYR: {
    code: 'MYR',
    symbol: 'RM',
    optionLabel: 'MYR (RM)',
    rateToRp: 3700,
    decimals: 2,
  },
  EUR: {
    code: 'EUR',
    symbol: '€',
    optionLabel: 'EUR (Euro)',
    rateToRp: 17400,
    decimals: 2,
  },
  GBP: {
    code: 'GBP',
    symbol: '£',
    optionLabel: 'GBP (Pound)',
    rateToRp: 21000,
    decimals: 2,
  },
};

export const CURRENCY_ORDER: CurrencyCode[] = ['IDR', 'USD', 'SGD', 'MYR', 'EUR', 'GBP'];

export const CURRENCY_STORAGE_KEY = 'tawarlab_currency_v1';
export const CURRENCY_EXPLICIT_STORAGE_KEY = 'tawarlab_currency_explicit_v1';
export const CURRENCY_USER_PREFIX = 'tawarlab_currency_user_v1_';
export const CURRENCY_USER_EXPLICIT_PREFIX = 'tawarlab_currency_user_explicit_v1_';

export function isValidCurrencyCode(raw: unknown): raw is CurrencyCode {
  return (
    raw === 'IDR' ||
    raw === 'USD' ||
    raw === 'SGD' ||
    raw === 'MYR' ||
    raw === 'EUR' ||
    raw === 'GBP'
  );
}

export function defaultCurrencyForLanguage(lang: Language): CurrencyCode {
  return lang === 'en' ? 'USD' : 'IDR';
}

function detectInitialBrowserLang(): Language {
  if (typeof window === 'undefined' || typeof window.navigator === 'undefined') {
    return 'id';
  }
  try {
    const primary =
      (typeof window.navigator.language === 'string' && window.navigator.language.trim()) ||
      (Array.isArray(window.navigator.languages) &&
        typeof window.navigator.languages[0] === 'string' &&
        window.navigator.languages[0].trim()) ||
      '';
    return primary.toLowerCase().startsWith('id') ? 'id' : 'en';
  } catch {
    return 'id';
  }
}

function readInitialCurrencyFromStorage(): CurrencyCode {
  if (typeof window === 'undefined') return 'IDR';
  try {
    const explicit = window.localStorage.getItem(CURRENCY_EXPLICIT_STORAGE_KEY);
    const saved = window.localStorage.getItem(CURRENCY_STORAGE_KEY);
    if (explicit === 'true' && isValidCurrencyCode(saved)) {
      return saved;
    }
    const savedLang = window.localStorage.getItem('tawarlab_lang_v1');
    if (savedLang === 'en') {
      return 'USD';
    }
    if (savedLang === 'id') {
      return 'IDR';
    }
    return defaultCurrencyForLanguage(detectInitialBrowserLang());
  } catch {
    // Ignore storage read errors
  }
  return defaultCurrencyForLanguage(detectInitialBrowserLang());
}

let activeCurrencyState: CurrencyCode = readInitialCurrencyFromStorage();

export function getActiveCurrency(): CurrencyCode {
  return activeCurrencyState;
}

export function setActiveCurrencyForFormatters(code: CurrencyCode): void {
  if (isValidCurrencyCode(code)) {
    activeCurrencyState = code;
  }
}

export function getCurrencyMeta(currencyOverride?: CurrencyCode): CurrencyMeta {
  const code = isValidCurrencyCode(currencyOverride) ? currencyOverride : activeCurrencyState;
  return CURRENCY_META[code] || CURRENCY_META.IDR;
}

export function formatOriginalRupiah(amountRp: number): string {
  const safe = Number.isFinite(amountRp) ? Math.round(amountRp) : 0;
  if (safe < 0) {
    return `-Rp ${Math.abs(safe).toLocaleString('id-ID')}`;
  }
  return `Rp ${safe.toLocaleString('id-ID')}`;
}

export function convertFromRp(amountRp: number, currencyOverride?: CurrencyCode): number {
  const code = isValidCurrencyCode(currencyOverride) ? currencyOverride : activeCurrencyState;
  const safe = Number.isFinite(amountRp) ? Math.round(amountRp) : 0;
  if (code === 'IDR') return safe;
  const meta = CURRENCY_META[code] || CURRENCY_META.IDR;
  return safe / meta.rateToRp;
}

export function formatRupiah(amount: number, currencyOverride?: CurrencyCode): string {
  const code = isValidCurrencyCode(currencyOverride) ? currencyOverride : activeCurrencyState;
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  if (code === 'IDR') {
    return formatOriginalRupiah(safe);
  }
  const meta = CURRENCY_META[code] || CURRENCY_META.IDR;
  const sign = safe < 0 ? '-' : '';
  const converted = Math.abs(safe) / meta.rateToRp;
  const formatted = converted.toLocaleString('en-US', {
    minimumFractionDigits: meta.decimals,
    maximumFractionDigits: meta.decimals,
  });
  return `${sign}${meta.symbol}${formatted}`;
}

export function formatSignedRupiah(amount: number, currencyOverride?: CurrencyCode): string {
  const code = isValidCurrencyCode(currencyOverride) ? currencyOverride : activeCurrencyState;
  if (!Number.isFinite(amount) || amount === 0) {
    return code === 'IDR' ? 'Rp 0' : `${CURRENCY_META[code].symbol}0.00`;
  }
  const sign = amount > 0 ? '+' : '-';
  return `${sign}${formatRupiah(Math.abs(amount), code)}`;
}

/**
 * Formats an evidence price in the selected currency AND shows the original Rp
 * price in parentheses when the selected currency is not IDR (P0-2).
 * Example in USD: "$5.52 (Rp 91.000)"
 */
export function formatEvidencePrice(amountRp: number, currencyOverride?: CurrencyCode): string {
  const code = isValidCurrencyCode(currencyOverride) ? currencyOverride : activeCurrencyState;
  const safe = Number.isFinite(amountRp) ? Math.max(0, Math.round(amountRp)) : 0;
  if (code === 'IDR') {
    return formatOriginalRupiah(safe);
  }
  return `${formatRupiah(safe, code)} (${formatOriginalRupiah(safe)})`;
}

/**
 * Returns the transparent exchange rate label computed from CURRENCY_META without a static date.
 * Example: "Kurs perkiraan: 1 USD = Rp 16.500" / "Approx. rate: 1 USD = Rp 16.500"
 */
export function formatExchangeRateNote(
  currencyOverride?: CurrencyCode,
  lang: Language = 'id',
): string {
  const code = isValidCurrencyCode(currencyOverride) ? currencyOverride : activeCurrencyState;
  if (code === 'IDR') {
    const usdRateRp = CURRENCY_META.USD.rateToRp.toLocaleString('id-ID');
    return lang === 'en'
      ? `Approx. rate: 1 USD = Rp ${usdRateRp} · Display: IDR (Rp)`
      : `Kurs perkiraan: 1 USD = Rp ${usdRateRp} · Tampilan: IDR (Rp)`;
  }
  const meta = CURRENCY_META[code] || CURRENCY_META.USD;
  const rateRp = meta.rateToRp.toLocaleString('id-ID');
  return lang === 'en'
    ? `Approx. rate: 1 ${meta.code} = Rp ${rateRp}`
    : `Kurs perkiraan: 1 ${meta.code} = Rp ${rateRp}`;
}

export function formatSignedPct(pct: number): string {
  if (!Number.isFinite(pct) || pct === 0) return '0%';
  const rounded = Math.round(pct * 10) / 10;
  const sign = rounded > 0 ? '+' : '';
  return `${sign}${rounded}%`;
}

/**
 * Converts a foreign-currency amount typed by the user into a canonical Rupiah integer.
 * If a clean multiple of Rp 10.000 / 5.000 / 1.000 / 500 within the half-cent rounding band
 * formats back to the exact same 2-decimal value, snaps to that clean Rupiah figure so
 * equivalent inputs in IDR (e.g. Rp 75.000) and USD ($4.55) produce identical calculations (P0-5).
 */
export function convertForeignAmountToCanonicalRp(
  amountInCurrency: number,
  currency: CurrencyCode,
): number {
  if (!Number.isFinite(amountInCurrency) || amountInCurrency <= 0) return 0;
  if (currency === 'IDR') return Math.round(amountInCurrency);
  const meta = CURRENCY_META[currency] || CURRENCY_META.IDR;
  const rawRp = amountInCurrency * meta.rateToRp;
  const targetFixed = Number(amountInCurrency.toFixed(2));
  const halfCentBand = meta.rateToRp * 0.005 + 2;
  const minRp = Math.max(1, Math.floor(rawRp - halfCentBand));
  const maxRp = Math.ceil(rawRp + halfCentBand);

  for (const step of [10000, 5000, 1000]) {
    const firstCandidate = Math.ceil(minRp / step) * step;
    let bestCandidate: number | null = null;
    let bestDist = Infinity;
    for (let cand = firstCandidate; cand <= maxRp; cand += step) {
      const candFixed = Number((cand / meta.rateToRp).toFixed(2));
      if (candFixed === targetFixed) {
        const dist = Math.abs(cand - rawRp);
        if (dist < bestDist) {
          bestDist = dist;
          bestCandidate = cand;
        }
      }
    }
    if (bestCandidate !== null) {
      return bestCandidate;
    }
  }

  return Math.round(rawRp);
}

/**
 * Parses a user-typed price input string in the active currency and returns the canonical Rp amount (P0-5 & P0-1).
 */
export function parseRupiahInput(raw: string, currencyOverride?: CurrencyCode): number {
  const code = isValidCurrencyCode(currencyOverride) ? currencyOverride : activeCurrencyState;
  const text = String(raw || '').trim();
  if (!text) return 0;

  if (code === 'IDR') {
    const digits = text.replace(/[^\d]/g, '');
    return Number(digits) || 0;
  }

  // Foreign currency with up to 2 decimals (e.g., "4.55", "212.12", "1,250.50", "4,55")
  let cleaned = text.replace(/[^0-9.,]/g, '');
  if (!cleaned) return 0;

  // Legacy Indonesian thousand-grouped Rupiah format (e.g. "3.500.000", "1.200.000", "75.000"):
  // Foreign currency inputs from formatNumericInput never use 3-digit dot grouping, so any
  // string matching one or more ".DDD" groups is unambiguously an old Rp value (P0-1).
  if (/^\d{1,3}(?:\.\d{3})+$/.test(cleaned)) {
    return Number(cleaned.replace(/\./g, '')) || 0;
  }

  if (cleaned.includes(',') && cleaned.includes('.')) {
    const lastComma = cleaned.lastIndexOf(',');
    const lastDot = cleaned.lastIndexOf('.');
    if (lastDot > lastComma) {
      cleaned = cleaned.replace(/,/g, '');
    } else {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    }
  } else if (cleaned.includes(',')) {
    const parts = cleaned.split(',');
    if (parts.length === 2 && parts[1].length <= 2) {
      cleaned = `${parts[0]}.${parts[1]}`;
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  }

  const dotParts = cleaned.split('.');
  const normalized =
    dotParts.length > 1
      ? `${dotParts[0] || '0'}.${dotParts.slice(1).join('').slice(0, 2)}`
      : dotParts[0];

  const parsed = Number.parseFloat(normalized);
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  return convertForeignAmountToCanonicalRp(parsed, code);
}

/**
 * Sanitizes live keystrokes inside a price `<input>` so that:
 * - In IDR mode, digits are grouped with Indonesian dots ("75000" -> "75.000").
 * - In USD/SGD/MYR/EUR/GBP mode, decimal typing ("4.", "4.5", "4.55") is preserved without losing the decimal point mid-keystroke.
 */
export function sanitizePriceInputText(raw: string, currencyOverride?: CurrencyCode): string {
  const code = isValidCurrencyCode(currencyOverride) ? currencyOverride : activeCurrencyState;
  const text = String(raw || '');
  if (!text.trim()) return '';

  if (code === 'IDR') {
    const num = parseRupiahInput(text, 'IDR');
    return num > 0 ? formatNumericInput(num, 'IDR') : '';
  }

  const normalized = text.replace(/,/g, '.').replace(/[^0-9.]/g, '');
  if (!normalized) return '';
  const firstDotIdx = normalized.indexOf('.');
  if (firstDotIdx === -1) {
    const intPart = normalized.replace(/^0+(?=\d)/, '');
    return intPart;
  }
  const intPart = normalized.slice(0, firstDotIdx).replace(/^0+(?=\d)/, '') || '0';
  const decPart = normalized
    .slice(firstDotIdx + 1)
    .replace(/\./g, '')
    .slice(0, 2);
  return `${intPart}.${decPart}`;
}

/**
 * Formats a canonical Rp amount into a string suitable for an input box in the active currency.
 * - IDR: "75.000"
 * - USD: "4.55"
 */
export function formatNumericInput(amountRp: number, currencyOverride?: CurrencyCode): string {
  const code = isValidCurrencyCode(currencyOverride) ? currencyOverride : activeCurrencyState;
  if (!Number.isFinite(amountRp) || amountRp <= 0) return '';
  if (code === 'IDR') {
    return Math.round(amountRp).toLocaleString('id-ID');
  }
  const meta = CURRENCY_META[code] || CURRENCY_META.USD;
  const converted = amountRp / meta.rateToRp;
  return converted.toFixed(meta.decimals);
}

export function getPriceInputPlaceholder(
  defaultRpExample: number,
  currencyOverride?: CurrencyCode,
): string {
  const code = isValidCurrencyCode(currencyOverride) ? currencyOverride : activeCurrencyState;
  return formatNumericInput(defaultRpExample, code);
}

/**
 * Converts and normalizes any price mentions in prose sentences into the active currency format (P0-4 & P0-7).
 * - Fixes "3,900,000 rupiah", "3.900.000 rupiah", "3,900,000 Rp", "3,900,000 IDR" -> "Rp 3.900.000" (in IDR) or "$236.36" (in USD).
 * - Fixes range patterns like "3,420,000 to 3,750,000 rupiah" -> "Rp 3.420.000 to Rp 3.750.000" (in IDR) or "$207.27 to $227.27" (in USD).
 * - Fixes accidental "Rp 4.55" or "4,55 Rp" in foreign currency modes -> "$4.55".
 */
export function scrubProsePriceFormats(
  rawText: string,
  currencyOverride?: CurrencyCode,
): string {
  const text = String(rawText || '');
  if (!text) return text;
  const code = isValidCurrencyCode(currencyOverride) ? currencyOverride : activeCurrencyState;
  const meta = CURRENCY_META[code] || CURRENCY_META.IDR;

  let out = text;

  // 1. Range patterns where Rp/IDR is at start and/or rupiah/Rp/IDR is at the end:
  //    e.g. "3,420,000 to 3,750,000 rupiah", "3.420.000 sampai 3.750.000 rupiah", "Rp 3,420,000 - Rp 3,750,000"
  out = out.replace(
    /\b(?:Rp\.?\s*|IDR\s*)?(\d{1,3}(?:[.,]\d{3})+)\s*(to|sampai|hingga|s\/d|-|\u2013|\u2014)\s*(?:Rp\.?\s*|IDR\s*)?(\d{1,3}(?:[.,]\d{3})+)\s*(?:rupiah|idr|rp\.?)\b/gi,
    (_match, g1: string, conn: string, g2: string) => {
      const n1 = Number(g1.replace(/[.,]/g, ''));
      const n2 = Number(g2.replace(/[.,]/g, ''));
      if (!Number.isFinite(n1) || !Number.isFinite(n2)) return _match;
      return `${formatRupiah(n1, code)} ${conn} ${formatRupiah(n2, code)}`;
    },
  );

  // Also range where Rp/IDR is at the start of the first number and second number has no prefix:
  // e.g. "Rp 3,420,000 to 3,750,000" or "Rp 3.420.000 sampai 3.750.000"
  out = out.replace(
    /\b(?:Rp\.?|IDR)\s*(\d{1,3}(?:[.,]\d{3})+)\s*(to|sampai|hingga|s\/d|-|\u2013|\u2014)\s*(?:Rp\.?\s*|IDR\s*)?(\d{1,3}(?:[.,]\d{3})+)(?:\s*(?:rupiah|idr|rp\.?))?/gi,
    (_match, g1: string, conn: string, g2: string) => {
      const n1 = Number(g1.replace(/[.,]/g, ''));
      const n2 = Number(g2.replace(/[.,]/g, ''));
      if (!Number.isFinite(n1) || !Number.isFinite(n2)) return _match;
      return `${formatRupiah(n1, code)} ${conn} ${formatRupiah(n2, code)}`;
    },
  );

  // 2. Shorthand juta / ribu with Rp prefix or rupiah/Rp suffix:
  //    e.g. "Rp 3,5 juta", "3.5 juta rupiah", "Rp 750 ribu"
  out = out.replace(
    /\b(?:Rp\.?|IDR)\s*(\d+(?:[.,]\d+)?)\s*(juta|jt|million|ribu|rb)\b(?:\s*(?:rupiah|rp\.?|idr))?/gi,
    (_match, numStr: string, unit: string) => {
      const val = Number.parseFloat(numStr.replace(',', '.'));
      if (!Number.isFinite(val) || val <= 0) return _match;
      const mult = /^(juta|jt|million)$/i.test(unit) ? 1_000_000 : 1_000;
      return formatRupiah(Math.round(val * mult), code);
    },
  );
  out = out.replace(
    /\b(\d+(?:[.,]\d+)?)\s*(juta|jt|million|ribu|rb)\s*(?:rupiah|rp\.?|idr)\b/gi,
    (_match, numStr: string, unit: string) => {
      const val = Number.parseFloat(numStr.replace(',', '.'));
      if (!Number.isFinite(val) || val <= 0) return _match;
      const mult = /^(juta|jt|million)$/i.test(unit) ? 1_000_000 : 1_000;
      return formatRupiah(Math.round(val * mult), code);
    },
  );

  // 3. When in non-IDR currency, fix accidental "Rp 4.55", "4,55 Rp", "4.55 rupiah", "$4.55 rupiah"
  //    where the number has 1 or 2 decimal places (already converted to foreign amount):
  if (code !== 'IDR') {
    out = out.replace(
      /\b(?:Rp\.?|IDR)\s*(\d+[.,]\d{1,2})\b(?![.,]\d)/gi,
      (_match, decStr: string) => {
        const val = Number.parseFloat(decStr.replace(',', '.'));
        if (!Number.isFinite(val)) return _match;
        return `${meta.symbol}${val.toLocaleString('en-US', {
          minimumFractionDigits: meta.decimals,
          maximumFractionDigits: meta.decimals,
        })}`;
      },
    );
    out = out.replace(
      /\b(\d+[.,]\d{1,2})\s*(?:rupiah|rp\.?|idr)\b(?![.,]\d)/gi,
      (_match, decStr: string) => {
        const val = Number.parseFloat(decStr.replace(',', '.'));
        if (!Number.isFinite(val)) return _match;
        return `${meta.symbol}${val.toLocaleString('en-US', {
          minimumFractionDigits: meta.decimals,
          maximumFractionDigits: meta.decimals,
        })}`;
      },
    );
    out = out.replace(
      /(\$|S\$|RM|€|£)\s*(\d+(?:,\d{3})*(?:\.\d{1,2})?)\s*(?:rupiah|rp\.?|idr)\b/gi,
      '$1$2',
    );
  }

  // 4. Standard thousand-grouped Rupiah or >=4 digit integer with prefix Rp/IDR:
  //    e.g. "Rp 3.900.000", "Rp3,900,000", "IDR 75.000", "Rp 75000"
  //    Note: Skip if immediately inside "(Rp 91.000)" evidence source parentheses.
  out = out.replace(
    /(^|[^(])\b(?:Rp\.?|IDR)\s*(\d{1,3}(?:[.,]\d{3})+|\d{4,})\b(?:\s*(?:rupiah|rp\.?|idr))?/gi,
    (fullMatch, lead: string, numStr: string) => {
      const rp = Number(numStr.replace(/[.,]/g, ''));
      if (!Number.isFinite(rp)) return fullMatch;
      return `${lead}${formatRupiah(rp, code)}`;
    },
  );

  // 5. Reversed / suffix Rupiah on thousand-grouped numbers or >=4 digit integers:
  //    e.g. "3,900,000 rupiah", "3.900.000 rupiah", "3,900,000 Rp", "3.900.000 IDR"
  out = out.replace(
    /\b(\d{1,3}(?:[.,]\d{3})+|\d{4,})\s*(?:rupiah|rp\.?|idr)\b/gi,
    (fullMatch, numStr: string) => {
      const rp = Number(numStr.replace(/[.,]/g, ''));
      if (!Number.isFinite(rp)) return fullMatch;
      return formatRupiah(rp, code);
    },
  );

  // 6. Zero Rupiah mentions ("Rp 0" or "0 rupiah" or "0 Rp"):
  out = out.replace(/\b(?:Rp\.?|IDR)\s*0\b(?![.,]\d)/gi, () =>
    code === 'IDR' ? 'Rp 0' : `${meta.symbol}0.00`,
  );
  out = out.replace(/\b0\s*(?:rupiah|rp\.?|idr)\b/gi, () =>
    code === 'IDR' ? 'Rp 0' : `${meta.symbol}0.00`,
  );

  // 7. Convert foreign-currency price mentions (S$, $, RM, €, £, USD, SGD, MYR, EUR, GBP) when active currency differs (P0-2 & P0-5):
  out = out.replace(
    /(^|[^\wS])(S\$|\$|RM|€|£)\s*(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)\b/g,
    (fullMatch, lead: string, sym: string, numStr: string) => {
      const tokenCurr: CurrencyCode =
        sym === 'S$'
          ? 'SGD'
          : sym === '$'
            ? 'USD'
            : sym === 'RM'
              ? 'MYR'
              : sym === '€'
                ? 'EUR'
                : 'GBP';
      if (tokenCurr === code) return fullMatch;
      const val = Number.parseFloat(numStr.replace(/,/g, ''));
      if (!Number.isFinite(val)) return fullMatch;
      if (val === 0) {
        return `${lead}${code === 'IDR' ? 'Rp 0' : `${meta.symbol}0.00`}`;
      }
      const rp = convertForeignAmountToCanonicalRp(val, tokenCurr);
      return `${lead}${formatRupiah(rp, code)}`;
    },
  );

  out = out.replace(
    /\b(USD|SGD|MYR|EUR|GBP)\s*(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)\b/gi,
    (fullMatch, codeStr: string, numStr: string) => {
      const tokenCurr = codeStr.toUpperCase() as CurrencyCode;
      if (tokenCurr === code) return fullMatch;
      const val = Number.parseFloat(numStr.replace(/,/g, ''));
      if (!Number.isFinite(val)) return fullMatch;
      if (val === 0) {
        return code === 'IDR' ? 'Rp 0' : `${meta.symbol}0.00`;
      }
      const rp = convertForeignAmountToCanonicalRp(val, tokenCurr);
      return formatRupiah(rp, code);
    },
  );

  out = out.replace(
    /\b(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+\.\d{1,2})\s*(USD|SGD|MYR|EUR|GBP)\b/gi,
    (fullMatch, numStr: string, codeStr: string) => {
      const tokenCurr = codeStr.toUpperCase() as CurrencyCode;
      if (tokenCurr === code) return fullMatch;
      const val = Number.parseFloat(numStr.replace(/,/g, ''));
      if (!Number.isFinite(val)) return fullMatch;
      if (val === 0) {
        return code === 'IDR' ? 'Rp 0' : `${meta.symbol}0.00`;
      }
      const rp = convertForeignAmountToCanonicalRp(val, tokenCurr);
      return formatRupiah(rp, code);
    },
  );

  // Strip any em-dash characters from prose outputs
  out = out.replace(/\s*\u2014\s*/g, ', ');

  return out;
}

const MONTHS_SHORT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const MONTHS_SHORT_EN = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function formatDateId(isoDate: string | number, lang: Language = 'id'): string {
  if (isoDate === undefined || isoDate === null || isoDate === '') return '-';
  const months = lang === 'en' ? MONTHS_SHORT_EN : MONTHS_SHORT_ID;
  if (typeof isoDate === 'number') {
    if (!Number.isFinite(isoDate) || isoDate <= 0) return '-';
    const d = new Date(isoDate);
    if (Number.isNaN(d.getTime())) return '-';
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
  }
  const match = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    const year = Number(match[1]);
    const monthIndex = Number(match[2]) - 1;
    const day = Number(match[3]);
    if (monthIndex >= 0 && monthIndex < 12 && day >= 1 && day <= 31) {
      return `${day} ${months[monthIndex]} ${year}`;
    }
  }
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return `${parsed.getDate()} ${months[parsed.getMonth()]} ${parsed.getFullYear()}`;
}

export function formatDateTimeId(epochMs: number, lang: Language = 'id'): string {
  if (!Number.isFinite(epochMs) || epochMs <= 0) return '-';
  const months = lang === 'en' ? MONTHS_SHORT_EN : MONTHS_SHORT_ID;
  const d = new Date(epochMs);
  if (Number.isNaN(d.getTime())) return '-';
  const day = d.getDate();
  const month = months[d.getMonth()];
  const year = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${day} ${month} ${year}, ${hh}.${mm}`;
}

export function verdictMeta(
  code: VerdictCode,
  lang: Language = 'id',
): {
  label: string;
  toneClass: string;
  badgeBgClass: string;
} {
  if (lang === 'en') {
    switch (code) {
      case 'overpriced':
        return {
          label: 'Above Market Range',
          toneClass: 'text-[#9F1239]',
          badgeBgClass: 'bg-[#FFE4E6] text-[#9F1239] border-[#9F1239]',
        };
      case 'underpriced':
        return {
          label: 'Below Market Range',
          toneClass: 'text-[#0369A1]',
          badgeBgClass: 'bg-[#E0F2FE] text-[#0369A1] border-[#0284C7]',
        };
      case 'recommended_pricing':
        return {
          label: 'Recommended Selling Price',
          toneClass: 'text-[#0284C7]',
          badgeBgClass: 'bg-[#E0F2FE] text-[#0C4A6E] border-[#0284C7]',
        };
      case 'fair':
      default:
        return {
          label: 'Within Fair Range',
          toneClass: 'text-[#0369A1]',
          badgeBgClass: 'bg-[#E0F2FE] text-[#0369A1] border-[#0284C7]',
        };
    }
  }

  switch (code) {
    case 'overpriced':
      return {
        label: 'Di Atas Harga Pasar',
        toneClass: 'text-[#9F1239]',
        badgeBgClass: 'bg-[#FFE4E6] text-[#9F1239] border-[#9F1239]',
      };
    case 'underpriced':
      return {
        label: 'Di Bawah Harga Pasar',
        toneClass: 'text-[#6D28D9]',
        badgeBgClass: 'bg-[#EDE9FE] text-[#6D28D9] border-[#7C3AED]',
      };
    case 'recommended_pricing':
      return {
        label: 'Rekomendasi Harga Jual',
        toneClass: 'text-[#0284C7]',
        badgeBgClass: 'bg-[#E0F2FE] text-[#0C4A6E] border-[#0284C7]',
      };
    case 'fair':
    default:
      return {
        label: 'Dalam Kisaran Wajar',
        toneClass: 'text-[#0369A1]',
        badgeBgClass: 'bg-[#E0F2FE] text-[#0369A1] border-[#0284C7]',
      };
  }
}

export function translateConditionPreset(raw: string, lang: Language): string {
  const text = (raw || '').trim();
  if (!text) return '';
  const mapIdToEn: Record<string, string> = {
    'Baru Tersegel': 'Brand New / Factory Sealed',
    'Baru / Segel Pabrik': 'Brand New / Factory Sealed',
    'Baru Tanpa Segel / Display': 'New Open Box / Display Unit',
    'Bekas Mulus (Seperti Baru)': 'Used - Mint (Like New)',
    'Bekas Pemakaian Normal': 'Used - Good (Normal Wear)',
    'Bekas Normal (Pemakaian Wajar)': 'Used - Good (Normal Wear)',
    'Bekas Ada Minus Fisik / Fungsi': 'Used - With Flaws / Scratches',
    'Bekas Ada Minus / Lecet': 'Used - With Flaws / Scratches',
    'Butuh Servis / Perbaikan': 'Needs Repair / Servicing',
  };
  const mapEnToId: Record<string, string> = {
    'Brand New / Factory Sealed': 'Baru Tersegel',
    'New Open Box / Display Unit': 'Baru Tanpa Segel / Display',
    'Used - Mint (Like New)': 'Bekas Mulus (Seperti Baru)',
    'Used - Good (Normal Wear)': 'Bekas Pemakaian Normal',
    'Used - With Flaws / Scratches': 'Bekas Ada Minus Fisik / Fungsi',
    'Needs Repair / Servicing': 'Butuh Servis / Perbaikan',
  };
  if (lang === 'en') {
    if (mapIdToEn[text]) return mapIdToEn[text];
    const lower = text.toLowerCase();
    if (lower.includes('tanpa segel') || lower.includes('display') || lower.includes('open box')) {
      return 'New Open Box / Display Unit';
    }
    if (lower.includes('segel') || lower.includes('baru')) return 'Brand New / Factory Sealed';
    if (lower.includes('mulus')) return 'Used - Mint (Like New)';
    if (lower.includes('minus') || lower.includes('lecet'))
      return 'Used - With Flaws / Scratches';
    if (lower.includes('servis') || lower.includes('rusak')) return 'Needs Repair / Servicing';
    if (lower.includes('bekas') || lower.includes('normal'))
      return 'Used - Good (Normal Wear)';
    return text.replace(/\s*\u2014\s*/g, ' - ');
  }
  const normalizedKey = text.replace(/\s*\u2014\s*/g, ' - ');
  return mapEnToId[normalizedKey] || mapEnToId[text] || text;
}

export function translateConditionGrade(raw: string, lang: Language): string {
  const text = (raw || '').trim();
  if (!text) return lang === 'en' ? 'Standard' : 'Standar';
  const mapIdToEn: Record<string, string> = {
    'Baru / Segel': 'Brand New / Sealed',
    'Bekas Mulus': 'Used - Mint',
    'Bekas Normal': 'Used - Normal Wear',
    'Ada Minus Fisik': 'Visible Wear / Flaws',
    'Butuh Perbaikan': 'Needs Repair',
    Standar: 'Standard',
  };
  const mapEnToId: Record<string, string> = Object.fromEntries(
    Object.entries(mapIdToEn).map(([k, v]) => [v, k]),
  );
  if (lang === 'en') {
    if (mapIdToEn[text]) return mapIdToEn[text];
    const lower = text.toLowerCase();
    if (lower.includes('baru') || lower.includes('segel')) return 'Brand New / Sealed';
    if (lower.includes('mulus')) return 'Used - Mint';
    if (lower.includes('minus') || lower.includes('lecet')) return 'Visible Wear / Flaws';
    if (lower.includes('perbaikan') || lower.includes('servis')) return 'Needs Repair';
    if (lower.includes('normal') || lower.includes('bekas')) return 'Used - Normal Wear';
    if (lower.includes('standar')) return 'Standard';
    return text.replace(/\s*\u2014\s*/g, ' - ');
  }
  const normalizedKey = text.replace(/\s*\u2014\s*/g, ' - ');
  return mapEnToId[normalizedKey] || mapEnToId[text] || text;
}

export function translateCategoryLabel(raw: string, lang: Language): string {
  const text = (raw || '').trim();
  if (!text) return lang === 'en' ? 'General' : 'Umum';
  const mapIdToEn: Record<string, string> = {
    'Semua Kategori (Deteksi Otomatis)': 'All Categories (Auto-Detect)',
    'Elektronik & Gadget': 'Electronics & Gadgets',
    'HP & Ponsel': 'Phones & Smartphones',
    'HP & Smartphone': 'Phones & Smartphones',
    'Smartphones & Gadgets': 'Phones & Smartphones',
    'Peralatan Rumah Tangga': 'Home Appliances',
    'Home Appliances': 'Home Appliances',
    'Konsol Game': 'Gaming Consoles',
    'Gaming Consoles': 'Gaming Consoles',
    'Laptop & Komputer': 'Laptops & Computers',
    'Laptops & Computers': 'Laptops & Computers',
    'Kamera & Audio': 'Cameras & Audio',
    'Cameras & Audio': 'Cameras & Audio',
    'Otomotif & Kendaraan': 'Vehicles & Automotive',
    Vehicles: 'Vehicles & Automotive',
    'Bahan Bangunan & Material': 'Building Materials & Hardware',
    'Building Materials': 'Building Materials & Hardware',
    'Sembako & Kebutuhan Pokok': 'Groceries & Daily Essentials',
    'Bahan Pangan & Belanjaan': 'Groceries & Fresh Produce',
    'Groceries & Fresh Produce': 'Groceries & Fresh Produce',
    'Kuliner & Jajanan': 'Food & Beverages',
    'Jasa, Tukang & Servis': 'Services & Repairs',
    'Sewa & Kos-kosan': 'Rentals & Boarding Rooms',
    'Rumah Tangga & Furnitur': 'Home & Furniture',
    Furniture: 'Home & Furniture',
    'Fesyen, Pakaian & Sepatu': 'Fashion, Apparel & Shoes',
    'Fashion & Accessories': 'Fashion, Apparel & Shoes',
    'Hobi, Koleksi & Olahraga': 'Hobbies, Collectibles & Sports',
    'Alat Musik & Hobi': 'Musical Instruments & Hobbies',
    'Musical Instruments': 'Musical Instruments & Hobbies',
    Umum: 'General',
    General: 'General',
  };
  const mapEnToId: Record<string, string> = {
    'All Categories (Auto-Detect)': 'Semua Kategori (Deteksi Otomatis)',
    'Electronics & Gadgets': 'Elektronik & Gadget',
    'Phones & Smartphones': 'HP & Ponsel',
    'Smartphones & Gadgets': 'HP & Ponsel',
    'Home Appliances': 'Peralatan Rumah Tangga',
    'Gaming Consoles': 'Konsol Game',
    'Laptops & Computers': 'Laptop & Komputer',
    'Cameras & Audio': 'Kamera & Audio',
    'Vehicles & Automotive': 'Otomotif & Kendaraan',
    Vehicles: 'Otomotif & Kendaraan',
    'Building Materials & Hardware': 'Bahan Bangunan & Material',
    'Building Materials': 'Bahan Bangunan & Material',
    'Groceries & Daily Essentials': 'Sembako & Kebutuhan Pokok',
    'Groceries & Fresh Produce': 'Bahan Pangan & Belanjaan',
    'Bahan Pangan & Belanjaan': 'Bahan Pangan & Belanjaan',
    'Food & Beverages': 'Kuliner & Jajanan',
    'Services & Repairs': 'Jasa, Tukang & Servis',
    'Rentals & Boarding Rooms': 'Sewa & Kos-kosan',
    'Home & Furniture': 'Rumah Tangga & Furnitur',
    Furniture: 'Rumah Tangga & Furnitur',
    'Fashion, Apparel & Shoes': 'Fesyen, Pakaian & Sepatu',
    'Fashion & Accessories': 'Fesyen, Pakaian & Sepatu',
    'Hobbies, Collectibles & Sports': 'Hobi, Koleksi & Olahraga',
    'Musical Instruments & Hobbies': 'Alat Musik & Hobi',
    'Musical Instruments': 'Alat Musik & Hobi',
    General: 'Umum',
    Umum: 'Umum',
  };
  if (lang === 'en') {
    return mapIdToEn[text] || text;
  }
  return mapEnToId[text] || text;
}

export function translateFactorName(raw: string, lang: Language): string {
  const text = (raw || '').trim();
  const mapIdToEn: Record<string, string> = {
    'Harga Toko Online': 'Online Store Prices',
    'Harga Acuan Resmi PIHPS': 'Official PIHPS Benchmark',
    'Bukti Bayar Asli': 'Verified Payment Receipts',
    'Penyesuaian Wilayah': 'Regional Price Adjustment',
    'Kondisi Fisik Barang': 'Item Physical Condition',
    'Alasan Penjual &Tempat Transaksi': 'Seller Claims & Transaction Venue',
    'Alasan Penjual & Tempat Transaksi': 'Seller Claims & Transaction Venue',
    'Ketersediaan Barang': 'Market Supply & Availability',
  };
  const mapEnToId: Record<string, string> = {
    'Online Store Prices': 'Harga Toko Online',
    'Official PIHPS Benchmark': 'Harga Acuan Resmi PIHPS',
    'Verified Payment Receipts': 'Bukti Bayar Asli',
    'Regional Price Adjustment': 'Penyesuaian Wilayah',
    'Item Physical Condition': 'Kondisi Fisik Barang',
    'Seller Claims & Transaction Venue': 'Alasan Penjual & Tempat Transaksi',
    'Market Supply & Availability': 'Ketersediaan Barang',
  };
  if (lang === 'en') return mapIdToEn[text] || text;
  return mapEnToId[text] || text;
}

export function localizeEvidenceTitle(raw: string, lang: Language): string {
  const text = (raw || '').trim();
  if (!text) return '';
  if (lang === 'en') {
    return text
      .replace(/^Bukti Bayar Asli:\s*/i, 'Verified Receipt: ')
      .replace(/^Iklan Toko Online:\s*/i, 'Online Listing: ');
  }
  return text
    .replace(/^Verified Receipt:\s*/i, 'Bukti Bayar Asli: ')
    .replace(/^Online Listing:\s*/i, 'Iklan Toko Online: ');
}

export function localizeEvidenceSource(raw: string, lang: Language): string {
  const text = (raw || '').trim();
  if (!text) return '';
  if (lang === 'en') {
    return text
      .replace(/Toko fisik/gi, 'Physical store')
      .replace(/Ketemuan \/ COD/gi, 'In-person / COD');
  }
  return text
    .replace(/Physical store/gi, 'Toko fisik')
    .replace(/In-person \/ COD/gi, 'Ketemuan / COD');
}

export function channelLabel(channel: SalesChannel, lang: Language = 'id'): string {
  if (lang === 'en') {
    if (channel === 'marketplace') return 'Marketplace';
    if (channel === 'online') return 'Social Media / Chat';
    return 'Physical Store / In-Person';
  }
  if (channel === 'marketplace') return 'Marketplace';
  if (channel === 'online') return 'Media Sosial / Chat';
  return 'Toko Fisik / Tatap Muka';
}

export function channelOptionLabel(
  choice: string,
  channel: SalesChannel,
  lang: Language = 'id',
): string {
  if (lang === 'en') {
    if (choice === 'offline_cod') return 'In-person meetup / COD';
    if (choice === 'offline_market') return 'Traditional market / stall';
    if (choice === 'offline_store') return 'Physical store';
    if (choice === 'marketplace') return 'Marketplace (Tokopedia, Shopee, Blibli)';
    if (choice === 'online') return 'Social media / chat (OLX, Instagram, WhatsApp)';
    return channelLabel(channel, 'en');
  }
  if (choice === 'offline_cod') return 'Ketemuan langsung / COD';
  if (choice === 'offline_market') return 'Pasar tradisional / lapak';
  if (choice === 'offline_store') return 'Toko fisik';
  if (choice === 'marketplace') return 'Marketplace (Tokopedia, Shopee, Blibli)';
  if (choice === 'online') return 'Media sosial / chat (OLX, Instagram, WhatsApp)';
  return channelLabel(channel, 'id');
}

export function confidenceLabelText(
  score: number,
  lang: Language = 'id',
):
  | 'Kurang yakin'
  | 'Cukup yakin'
  | 'Yakin'
  | 'Not very confident'
  | 'Fairly confident'
  | 'Confident' {
  const safe = Number.isFinite(score) ? score : 0;
  if (lang === 'en') {
    if (safe >= 70) return 'Confident';
    if (safe >= 40) return 'Fairly confident';
    return 'Not very confident';
  }
  if (safe >= 70) return 'Yakin';
  if (safe >= 40) return 'Cukup yakin';
  return 'Kurang yakin';
}

export function sanitizeSafeHttpUrl(rawUrl: unknown, maxLen = 1000): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed || trimmed.length > maxLen) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

export async function copyTextReliable(text: string): Promise<boolean> {
  const value = String(text || '');
  if (!value) return false;
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // Fallback to textarea copy
  }
  try {
    if (typeof document === 'undefined') return false;
    const ta = document.createElement('textarea');
    ta.value = value;
    ta.setAttribute('readonly', 'true');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export async function compressImageFile(
  file: File,
  maxDimension = 1280,
  quality = 0.82,
): Promise<{ payload: ImageUploadPayload; previewUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image format.'));
      img.onload = () => {
        let width = img.width;
        let height = img.height;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          const base64Fallback = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
          resolve({
            payload: {
              base64: base64Fallback,
              mimeType: file.type || 'image/jpeg',
              label: file.name,
            },
            previewUrl: dataUrl,
          });
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
        const base64Data = compressedDataUrl.includes(',')
          ? compressedDataUrl.split(',')[1]
          : compressedDataUrl;
        resolve({
          payload: {
            base64: base64Data,
            mimeType: 'image/jpeg',
            label: file.name,
          },
          previewUrl: compressedDataUrl,
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number>>,
): void {
  if (typeof document === 'undefined') return;
  const escapeCell = (val: string | number): string => {
    const str = String(val ?? '');
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const lines = [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ];
  const csvContent = `\uFEFF${lines.join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

