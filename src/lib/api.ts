import {
  AnalyzeRequest,
  AnalyzeResponse,
  CurrencyCode,
  ImageUploadPayload,
  Language,
  ListingComparisonRequest,
  ListingComparisonResponse,
  ReceiptVerifyResponse,
  ReplyDissectRequest,
  ReplyDissectResponse,
  SparringTurnRequest,
  SparringTurnResponse,
  TagScanResponse,
} from '../types/tawar';
import { getActiveCurrency, isValidCurrencyCode } from './format';
import { LANGUAGE_STORAGE_KEY } from './i18n';

import { auth } from './firebase';

function getActiveLanguage(): Language {
  if (typeof window === 'undefined') return 'id';
  try {
    const raw = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return raw === 'en' ? 'en' : 'id';
  } catch {
    return 'id';
  }
}

function resolvePayloadCurrency(raw?: CurrencyCode): CurrencyCode {
  return isValidCurrencyCode(raw) ? raw : getActiveCurrency();
}

export class AuthRequiredError extends Error {
  constructor(message = 'Authentication required') {
    super(message);
    this.name = 'AuthRequiredError';
  }
}

export class RequestCancelledError extends Error {
  constructor(message = 'Request cancelled') {
    super(message);
    this.name = 'RequestCancelledError';
  }
}

export class ApiRequestError extends Error {
  status: number;
  retryAfterSec?: number;

  constructor(message: string, status: number, retryAfterSec?: number) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.retryAfterSec = retryAfterSec;
  }
}

async function postJson<TResponse>(
  url: string,
  body: unknown,
  options?: { signal?: AbortSignal; timeoutMs?: number; requireAuth?: boolean },
): Promise<TResponse> {
  const timeoutMs = options?.timeoutMs ?? 70_000;
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => {
    controller.abort();
  };

  if (options?.signal) {
    if (options.signal.aborted) {
      throw new RequestCancelledError();
    } else {
      options.signal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const lang = getActiveLanguage();
  let idToken: string | null = null;
  try {
    if (auth.currentUser) {
      idToken = await auth.currentUser.getIdToken();
    }
  } catch {
    idToken = null;
  }

  if (options?.requireAuth && !idToken && !auth.currentUser) {
    throw new AuthRequiredError(
      lang === 'en'
        ? 'Please sign in with Google first.'
        : 'Silakan masuk dengan Google terlebih dahulu.',
    );
  }

  const enrichedBody =
    body && typeof body === 'object' && !Array.isArray(body)
      ? {
          ...(body as Record<string, unknown>),
          lang:
            (body as Record<string, unknown>).lang === 'en' ||
            (body as Record<string, unknown>).lang === 'id'
              ? (body as Record<string, unknown>).lang
              : lang,
          currency: resolvePayloadCurrency(
            (body as Record<string, unknown>).currency as CurrencyCode | undefined,
          ),
        }
      : body;

  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  let response: Response;
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (idToken) {
      headers.Authorization = `Bearer ${idToken}`;
    }
    response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(enrichedBody),
      signal: controller.signal,
    });
  } catch (err) {
    if (options?.signal?.aborted) {
      throw new RequestCancelledError();
    }
    if (timedOut) {
      throw new ApiRequestError(
        lang === 'en'
          ? 'The price check took too long (>70 seconds). Click Try Again for a faster retry.'
          : 'Waktu pencarian harga habis (>70 detik). Klik Coba Lagi untuk mengulang dengan pencarian lebih cepat.',
        408,
      );
    }
    throw new ApiRequestError(
      err instanceof Error && err.message
        ? `${lang === 'en' ? 'Failed to connect to the server' : 'Gagal terhubung ke server'}: ${err.message}`
        : lang === 'en'
          ? 'Failed to connect to the server. Check your internet connection and try again.'
          : 'Gagal terhubung ke server. Periksa koneksi internet lalu coba lagi.',
      0,
    );
  } finally {
    window.clearTimeout(timer);
    if (options?.signal) {
      options.signal.removeEventListener('abort', onExternalAbort);
    }
  }

  const rawText = await response.text();
  let parsed: Record<string, unknown> | null = null;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      parsed = null;
    }
  }

  if (response.status === 401 && options?.requireAuth) {
    throw new AuthRequiredError(
      (parsed && typeof parsed.error === 'string' && parsed.error) ||
        (lang === 'en' ? 'Please sign in with Google.' : 'Silakan masuk dengan Google.'),
    );
  }

  if (!response.ok) {
    const retryAfterSec =
      parsed && typeof parsed.retryAfterSec === 'number' ? parsed.retryAfterSec : undefined;
    const message =
      (parsed && typeof parsed.error === 'string' && parsed.error) ||
      (response.status === 429
        ? lang === 'en'
          ? 'AI quota is temporarily full. Please wait about 30 seconds and click Try Again.'
          : 'Kuota analisis AI sedang penuh. Tunggu sekitar 30 detik lalu klik Coba Lagi.'
        : lang === 'en'
          ? `Request failed (HTTP ${response.status}). Please click Try Again.`
          : `Permintaan gagal diproses (HTTP ${response.status}). Silakan klik Coba Lagi.`);
    throw new ApiRequestError(message, response.status, retryAfterSec);
  }

  if (!parsed) {
    throw new ApiRequestError(
      lang === 'en'
        ? 'The server returned an empty or invalid response. Please click Try Again.'
        : 'Server mengembalikan respons kosong atau tidak valid. Silakan klik Coba Lagi.',
      502,
    );
  }

  return parsed as unknown as TResponse;
}

export function postOptionalAuthJson<TResponse>(
  url: string,
  body: unknown,
  options?: { signal?: AbortSignal; timeoutMs?: number },
): Promise<TResponse> {
  return postJson<TResponse>(url, body, { ...options, requireAuth: false });
}

export function postAuthenticatedJson<TResponse>(
  url: string,
  body: unknown,
  options?: { signal?: AbortSignal; timeoutMs?: number },
): Promise<TResponse> {
  return postJson<TResponse>(url, body, { ...options, requireAuth: true });
}

export function scanPriceTag(image: ImageUploadPayload): Promise<TagScanResponse> {
  return postJson<TagScanResponse>(
    '/api/ai/scan-tag',
    { image, lang: getActiveLanguage() },
    { timeoutMs: 35_000 },
  );
}

export function analyzePrice(
  payload: AnalyzeRequest,
  options?: { signal?: AbortSignal },
): Promise<AnalyzeResponse> {
  return postJson<AnalyzeResponse>(
    '/api/ai/analyze',
    {
      ...payload,
      lang: payload.lang || getActiveLanguage(),
      currency: resolvePayloadCurrency(payload.currency),
    },
    {
      signal: options?.signal,
      timeoutMs: 68_000,
    },
  );
}

export function verifyReceiptImage(image: ImageUploadPayload): Promise<ReceiptVerifyResponse> {
  return postJson<ReceiptVerifyResponse>(
    '/api/ai/verify-receipt',
    { image, lang: getActiveLanguage() },
    {
      timeoutMs: 40_000,
    },
  );
}

export function runSparringTurn(payload: SparringTurnRequest): Promise<SparringTurnResponse> {
  return postJson<SparringTurnResponse>(
    '/api/ai/sparring',
    {
      ...payload,
      lang: payload.lang || getActiveLanguage(),
      currency: resolvePayloadCurrency(payload.currency),
    },
    {
      timeoutMs: 35_000,
    },
  );
}

export function dissectSellerReply(payload: ReplyDissectRequest): Promise<ReplyDissectResponse> {
  return postJson<ReplyDissectResponse>(
    '/api/ai/dissect-reply',
    {
      ...payload,
      lang: payload.lang || getActiveLanguage(),
      currency: resolvePayloadCurrency(payload.currency),
    },
    {
      timeoutMs: 35_000,
    },
  );
}

export function compareListings(
  payload: ListingComparisonRequest,
): Promise<ListingComparisonResponse> {
  return postJson<ListingComparisonResponse>(
    '/api/ai/compare-listings',
    {
      ...payload,
      lang: payload.lang || getActiveLanguage(),
      currency: resolvePayloadCurrency(payload.currency),
    },
    {
      timeoutMs: 40_000,
    },
  );
}
