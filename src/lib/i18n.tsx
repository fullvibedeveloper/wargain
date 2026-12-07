import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  CURRENCY_EXPLICIT_STORAGE_KEY,
  CURRENCY_META,
  CURRENCY_ORDER,
  CURRENCY_STORAGE_KEY,
  CURRENCY_USER_EXPLICIT_PREFIX,
  CURRENCY_USER_PREFIX,
  defaultCurrencyForLanguage,
  formatExchangeRateNote,
  isValidCurrencyCode,
  setActiveCurrencyForFormatters,
} from './format';
import { CurrencyCode } from '../types/tawar';

export type AppLanguage = 'id' | 'en';

export const LANGUAGE_STORAGE_KEY = 'tawarlab_lang_v1';
const USER_LANGUAGE_PREFIX = 'tawarlab_lang_user_v1_';

interface LanguageContextValue {
  lang: AppLanguage;
  setLang: (next: AppLanguage) => void;
  currency: CurrencyCode;
  setCurrency: (next: CurrencyCode) => void;
  currencySymbol: string;
  exchangeRateNote: string;
  syncAccountLanguage: (uid: string | null) => void;
  t: (idText: string, enText: string) => string;
}

export function detectBrowserDefaultLanguage(): AppLanguage {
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
    if (primary.toLowerCase().startsWith('id')) {
      return 'id';
    }
    return 'en';
  } catch {
    return 'id';
  }
}

function readStoredLanguage(): AppLanguage {
  if (typeof window === 'undefined') return 'id';
  try {
    const raw = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (raw === 'en' || raw === 'id') return raw;
  } catch {
    // ignore storage errors
  }
  return detectBrowserDefaultLanguage();
}

function readStoredExplicitFlag(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(CURRENCY_EXPLICIT_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function readStoredCurrency(initialLang: AppLanguage): CurrencyCode {
  if (typeof window === 'undefined') return defaultCurrencyForLanguage(initialLang);
  try {
    const isExplicit = window.localStorage.getItem(CURRENCY_EXPLICIT_STORAGE_KEY) === 'true';
    const raw = window.localStorage.getItem(CURRENCY_STORAGE_KEY);
    if (isExplicit && isValidCurrencyCode(raw)) {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return defaultCurrencyForLanguage(initialLang);
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'id',
  setLang: () => {},
  currency: 'IDR',
  setCurrency: () => {},
  currencySymbol: 'Rp',
  exchangeRateNote: formatExchangeRateNote('IDR', 'id'),
  syncAccountLanguage: () => {},
  t: (idText) => idText,
});

export const LanguageProvider: React.FC<{
  uid?: string | null;
  children: React.ReactNode;
}> = ({ uid, children }) => {
  const [lang, setLangState] = useState<AppLanguage>(() => readStoredLanguage());
  const [hasExplicitCurrency, setHasExplicitCurrency] = useState<boolean>(() =>
    readStoredExplicitFlag(),
  );
  const [currency, setCurrencyState] = useState<CurrencyCode>(() => {
    const initial = readStoredCurrency(readStoredLanguage());
    setActiveCurrencyForFormatters(initial);
    return initial;
  });
  const [activeUid, setActiveUid] = useState<string | null>(uid || null);

  // Keep format.ts module state synchronized before and after renders
  setActiveCurrencyForFormatters(currency);

  const persistCurrency = useCallback(
    (nextCurrency: CurrencyCode, explicit: boolean, uidOverride?: string | null) => {
      setActiveCurrencyForFormatters(nextCurrency);
      if (typeof window === 'undefined') return;
      try {
        window.localStorage.setItem(CURRENCY_STORAGE_KEY, nextCurrency);
        window.localStorage.setItem(CURRENCY_EXPLICIT_STORAGE_KEY, explicit ? 'true' : 'false');
        const targetUid = uidOverride !== undefined ? uidOverride : activeUid;
        if (targetUid) {
          window.localStorage.setItem(`${CURRENCY_USER_PREFIX}${targetUid}`, nextCurrency);
          window.localStorage.setItem(
            `${CURRENCY_USER_EXPLICIT_PREFIX}${targetUid}`,
            explicit ? 'true' : 'false',
          );
        }
      } catch {
        // ignore storage errors
      }
    },
    [activeUid],
  );

  const setLang = useCallback(
    (next: AppLanguage) => {
      const normalized: AppLanguage = next === 'en' ? 'en' : 'id';
      setLangState(normalized);
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(LANGUAGE_STORAGE_KEY, normalized);
          if (activeUid) {
            window.localStorage.setItem(`${USER_LANGUAGE_PREFIX}${activeUid}`, normalized);
          }
        } catch {
          // ignore storage errors
        }
      }
      // P0-1 rule: Default currency follows language ONLY if the user has never explicitly chosen a currency
      if (!hasExplicitCurrency) {
        const autoCurrency = defaultCurrencyForLanguage(normalized);
        setCurrencyState(autoCurrency);
        persistCurrency(autoCurrency, false);
      }
    },
    [activeUid, hasExplicitCurrency, persistCurrency],
  );

  const setCurrency = useCallback(
    (next: CurrencyCode) => {
      if (!isValidCurrencyCode(next)) return;
      setHasExplicitCurrency(true);
      setCurrencyState(next);
      persistCurrency(next, true);
    },
    [persistCurrency],
  );

  const syncAccountLanguage = useCallback((nextUid: string | null) => {
    setActiveUid(nextUid);
    if (!nextUid || typeof window === 'undefined') return;
    try {
      const globalSavedLang = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
      const userSavedLang = window.localStorage.getItem(`${USER_LANGUAGE_PREFIX}${nextUid}`);
      let resolvedLang: AppLanguage = detectBrowserDefaultLanguage();
      if (globalSavedLang === 'en' || globalSavedLang === 'id') {
        resolvedLang = globalSavedLang;
        window.localStorage.setItem(`${USER_LANGUAGE_PREFIX}${nextUid}`, resolvedLang);
      } else if (userSavedLang === 'en' || userSavedLang === 'id') {
        resolvedLang = userSavedLang;
        window.localStorage.setItem(LANGUAGE_STORAGE_KEY, resolvedLang);
      }
      setLangState(resolvedLang);

      const globalExplicit =
        window.localStorage.getItem(CURRENCY_EXPLICIT_STORAGE_KEY) === 'true';
      const globalCurrency = window.localStorage.getItem(CURRENCY_STORAGE_KEY);
      const userExplicit =
        window.localStorage.getItem(`${CURRENCY_USER_EXPLICIT_PREFIX}${nextUid}`) === 'true';
      const userCurrency = window.localStorage.getItem(`${CURRENCY_USER_PREFIX}${nextUid}`);

      if (globalExplicit && isValidCurrencyCode(globalCurrency)) {
        setHasExplicitCurrency(true);
        setCurrencyState(globalCurrency);
        setActiveCurrencyForFormatters(globalCurrency);
        window.localStorage.setItem(`${CURRENCY_USER_PREFIX}${nextUid}`, globalCurrency);
        window.localStorage.setItem(`${CURRENCY_USER_EXPLICIT_PREFIX}${nextUid}`, 'true');
      } else if (userExplicit && isValidCurrencyCode(userCurrency)) {
        setHasExplicitCurrency(true);
        setCurrencyState(userCurrency);
        setActiveCurrencyForFormatters(userCurrency);
        window.localStorage.setItem(CURRENCY_STORAGE_KEY, userCurrency);
        window.localStorage.setItem(CURRENCY_EXPLICIT_STORAGE_KEY, 'true');
      } else {
        const autoCurrency = defaultCurrencyForLanguage(resolvedLang);
        setHasExplicitCurrency(false);
        setCurrencyState(autoCurrency);
        setActiveCurrencyForFormatters(autoCurrency);
        window.localStorage.setItem(CURRENCY_STORAGE_KEY, autoCurrency);
        window.localStorage.setItem(CURRENCY_EXPLICIT_STORAGE_KEY, 'false');
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    syncAccountLanguage(uid || null);
  }, [uid, syncAccountLanguage]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
    }
  }, [lang]);

  const t = useCallback(
    (idText: string, enText: string) => (lang === 'en' ? enText : idText),
    [lang],
  );

  const currencySymbol = CURRENCY_META[currency]?.symbol || 'Rp';
  const exchangeRateNote = formatExchangeRateNote(currency, lang);

  return (
    <LanguageContext.Provider
      value={{
        lang,
        setLang,
        currency,
        setCurrency,
        currencySymbol,
        exchangeRateNote,
        syncAccountLanguage,
        t,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
};

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}

export const LanguageToggle: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { lang, setLang, t } = useLanguage();
  return (
    <div
      role="group"
      aria-label={t('Pilih bahasa tampilan', 'Select display language')}
      className={`inline-flex items-center border border-[#BAE6FD] bg-[#F0F9FF] text-xs font-mono shrink-0 ${className}`}
    >
      <button
        type="button"
        onClick={() => setLang('id')}
        aria-pressed={lang === 'id'}
        className={`px-1.5 sm:px-2 py-1 transition-colors cursor-pointer ${
          lang === 'id'
            ? 'bg-[#0284C7] text-white font-semibold'
            : 'text-[#0369A1] hover:text-[#0C4A6E]'
        }`}
      >
        ID
      </button>
      <span className="text-[#7DD3FC] select-none" aria-hidden="true">
        |
      </span>
      <button
        type="button"
        onClick={() => setLang('en')}
        aria-pressed={lang === 'en'}
        className={`px-1.5 sm:px-2 py-1 transition-colors cursor-pointer ${
          lang === 'en'
            ? 'bg-[#0284C7] text-white font-semibold'
            : 'text-[#0369A1] hover:text-[#0C4A6E]'
        }`}
      >
        EN
      </button>
    </div>
  );
};

export const CurrencySelector: React.FC<{
  variant?: 'compact' | 'full';
  className?: string;
  id?: string;
}> = ({ variant = 'compact', className = '', id }) => {
  const { currency, setCurrency, currencySymbol, exchangeRateNote, t } = useLanguage();

  if (variant === 'full') {
    return (
      <select
        id={id}
        aria-label={t('Pilih mata uang tampilan', 'Select display currency')}
        value={currency}
        onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
        className={`w-full px-3 py-2 text-sm font-mono bg-white border border-[#BAE6FD] text-[#0C4A6E] focus:border-[#0284C7] focus:outline-none cursor-pointer ${className}`}
      >
        {CURRENCY_ORDER.map((code) => (
          <option key={code} value={code}>
            {CURRENCY_META[code].optionLabel}
          </option>
        ))}
      </select>
    );
  }

  return (
    <div
      title={exchangeRateNote}
      className={`relative inline-flex items-center border border-[#BAE6FD] bg-[#F0F9FF] hover:border-[#0284C7] text-xs font-mono text-[#0C4A6E] shrink-0 transition-colors ${className}`}
    >
      <span
        aria-hidden="true"
        className="px-1.5 sm:px-2 py-1 inline-flex items-center gap-1 font-semibold pointer-events-none select-none"
      >
        <span>{currencySymbol}</span>
        <span className="text-[10px] text-[#0369A1]">▾</span>
      </span>
      <select
        id={id}
        aria-label={t('Pilih mata uang tampilan', 'Select display currency')}
        value={currency}
        onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
      >
        {CURRENCY_ORDER.map((code) => (
          <option key={code} value={code}>
            {CURRENCY_META[code].optionLabel}
          </option>
        ))}
      </select>
    </div>
  );
};
