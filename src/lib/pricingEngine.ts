import type {
  AnalysisMode,
  ChannelOption,
  ConfidenceBreakdown,
  ConfidenceComponent,
  CurrencyCode,
  EvidenceItem,
  FactorBreakdown,
  Language,
  NegotiationPlan,
  NegotiationScript,
  PhotoCaptureSource,
  PihpsBenchmarkMeta,
  ScamAlertInfo,
  VariantClusterInfo,
  VerdictCode,
} from '../types/tawar.ts';
import {
  formatRupiah,
  isValidCurrencyCode,
  scrubProsePriceFormats,
  setActiveCurrencyForFormatters,
} from './format.ts';

export const SCAM_ALERT_HEADLINE = 'Harga ini jauh di bawah pasar. Waspada penipuan.';
export const SCAM_ALERT_HEADLINE_EN =
  'This price is far below market. Watch out for scams.';

export function getScamAlertHeadline(lang: Language = 'id'): string {
  return lang === 'en' ? SCAM_ALERT_HEADLINE_EN : SCAM_ALERT_HEADLINE;
}

export const SCAM_VERIFICATION_STEPS: string[] = [
  'Cek reputasi, ulasan pembeli sebelumnya, dan usia akun atau toko penjual.',
  'Jangan transfer langsung, jangan kirim DP, dan jangan bayar di luar rekening bersama marketplace.',
  'Utamakan COD atau ketemuan langsung di tempat umum agar fisik barang dapat diperiksa sebelum membayar.',
  'Minta foto real-time dengan tulisan tanggal hari ini, video kondisi fisik, serta bukti pembelian atau garansi asli.',
];

export const SCAM_VERIFICATION_STEPS_EN: string[] = [
  'Check the seller’s reputation, past buyer reviews, and how long their account or store has been active.',
  'Never send a direct bank transfer, never pay a down payment (DP), and never pay outside marketplace escrow.',
  'Prefer COD (meeting in person at a public place) so you can inspect the physical item before paying.',
  'Ask for a real-time photo with today’s date written on paper, a short condition video, and the original receipt or warranty card.',
];

const TRACKING_QUERY_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'fbclid',
  'gclid',
  'msclkid',
  'srsltid',
  'ref',
  'src',
  'extparam',
  'xclientid',
  'sp_atk',
  'xptdk',
  'aff_fcid',
  'aff_fsk',
  'aff_platform',
  'sk',
  'aff_trace_key',
  'terminal_id',
  'whid',
]);

const INTERNAL_SEARCH_ENGINE_HOSTS = new Set([
  'exa.ai',
  'api.exa.ai',
  'google.com',
  'google.co.id',
  'bing.com',
  'duckduckgo.com',
  'html.duckduckgo.com',
  'lite.duckduckgo.com',
  'yahoo.com',
  'search.yahoo.com',
  'tavily.com',
  'serper.dev',
]);

export function isInternalSearchEngineUrl(rawUrl: string): boolean {
  const clean = sanitizeUrlBounded(rawUrl, 1000);
  if (!clean) return true;
  try {
    const u = new URL(clean);
    const host = u.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
    if (INTERNAL_SEARCH_ENGINE_HOSTS.has(host)) return true;
    for (const blocked of INTERNAL_SEARCH_ENGINE_HOSTS) {
      if (host.endsWith(`.${blocked}`)) return true;
    }
    if (
      (host.startsWith('google.') || host.includes('.google.')) &&
      (u.pathname.startsWith('/search') || u.pathname.startsWith('/url'))
    ) {
      return true;
    }
    return false;
  } catch {
    return true;
  }
}

const NON_LISTING_HOSTS = new Set([
  'exa.ai',
  'api.exa.ai',
  'google.com',
  'google.co.id',
  'bing.com',
  'duckduckgo.com',
  'yahoo.com',
  'wikipedia.org',
  'id.wikipedia.org',
  'en.wikipedia.org',
  'siplah.kemdikbud.go.id',
  'e-katalog.lkpp.go.id',
  'mateerial.com',
  'pricebook.co.id',
  'iprice.co.id',
  'harga.web.id',
  'hargamaterial.com',
  'hargabahanbangunan.co',
  'youtube.com',
  'youtu.be',
  'tiktok.com',
  'instagram.com',
  'reddit.com',
  'quora.com',
  'pinterest.com',
  'threads.com',
  'threads.net',
  'x.com',
  'twitter.com',
  'linkedin.com',
  'medium.com',
]);

const NON_LISTING_PATH_SEGMENTS = new Set([
  'search',
  'find',
  'cari',
  'katalog',
  'catalog',
  'category',
  'kategori',
  'categories',
  'collection',
  'collections',
  'tag',
  'tags',
  'brand',
  'brands',
  'promo',
  'discovery',
  'explore',
  'blog',
  'artikel',
  'article',
  'news',
  'berita',
  'help',
  'rekomendasi',
  'daftar-harga',
  'tips',
  'guide',
  'panduan',
  'review',
  'ulasan',
  'eorder',
  'ekatalog',
  'e-katalog',
]);

const NON_LISTING_QUERY_KEYS = new Set(['q', 'query', 'keyword', 'keywords', 'search', 's', 'st']);

export function formatRpEngine(amount: number, currencyOverride?: CurrencyCode): string {
  const num = Number.isFinite(amount) ? Math.round(amount) : 0;
  return formatRupiah(num, currencyOverride);
}

export function roundRupiahStep(amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  if (amount >= 1000000) return Math.round(amount / 5000) * 5000;
  if (amount >= 100000) return Math.round(amount / 1000) * 1000;
  if (amount >= 10000) return Math.round(amount / 500) * 500;
  return Math.round(amount / 100) * 100;
}

export function sanitizeUrlBounded(raw: unknown, maxLen = 1000): string {
  if (typeof raw !== 'string') return '';
  const trimmed = rawUrlTrim(raw);
  if (!trimmed || trimmed.length > maxLen) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      const normalized = parsed.toString();
      return normalized.length <= maxLen ? normalized : '';
    }
    return '';
  } catch {
    return '';
  }
}

function rawUrlTrim(raw: string): string {
  return raw.trim();
}

export function canonicalizeUrlForDedup(rawUrl: string): string {
  const clean = sanitizeUrlBounded(rawUrl, 1000);
  if (!clean) return '';
  try {
    const u = new URL(clean);
    const host = u.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
    const pathname = u.pathname.replace(/\/+$/, '') || '/';
    const keptParams: Array<[string, string]> = [];
    u.searchParams.forEach((val, key) => {
      const lower = key.toLowerCase();
      if (!TRACKING_QUERY_PARAMS.has(lower) && !lower.startsWith('utm_')) {
        keptParams.push([lower, val]);
      }
    });
    keptParams.sort((a, b) => a[0].localeCompare(b[0]));
    const isMarketplaceProduct =
      host.endsWith('tokopedia.com') ||
      host.includes('shopee.') ||
      host.endsWith('blibli.com') ||
      host.endsWith('bukalapak.com') ||
      host.includes('lazada.') ||
      host.endsWith('olx.co.id') ||
      host.includes('carousell.') ||
      host.includes('ebay.') ||
      host.endsWith('gumtree.com') ||
      host.endsWith('kleinanzeigen.de') ||
      host.endsWith('leboncoin.fr') ||
      host.endsWith('wallapop.com') ||
      host.includes('mercadolibre.') ||
      host.includes('mercadolivre.') ||
      host.endsWith('mercari.com') ||
      host.endsWith('bunjang.co.kr') ||
      host.endsWith('karrotmarket.com') ||
      host.endsWith('dubizzle.com');
    const queryStr =
      !isMarketplaceProduct && keptParams.length > 0
        ? `?${keptParams.map(([k, v]) => `${k}=${v}`).join('&')}`
        : '';
    return `${host}${pathname.toLowerCase()}${queryStr}`;
  } catch {
    return clean.toLowerCase();
  }
}

/**
 * Determines whether a URL is a search, category, homepage, or aggregator page
 * rather than an individual product listing page.
 */
export function isNonListingUrl(rawUrl: string): boolean {
  const clean = sanitizeUrlBounded(rawUrl, 1000);
  if (!clean) return true;
  try {
    const u = new URL(clean);
    const host = u.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
    if (host === 'bi.go.id' && u.pathname.toLowerCase().startsWith('/hargapangan')) {
      return false;
    }
    if (host.endsWith('.go.id')) return true;
    if (NON_LISTING_HOSTS.has(host)) return true;
    for (const blocked of NON_LISTING_HOSTS) {
      if (host.endsWith(`.${blocked}`)) return true;
    }

    const segments = u.pathname
      .toLowerCase()
      .split('/')
      .filter((seg) => seg.length > 0);
    if (segments.length === 0) return true;

    const lowerPath = u.pathname.toLowerCase();

    if (host === 'facebook.com' || host.endsWith('.facebook.com')) {
      return !lowerPath.startsWith('/marketplace/item/');
    }

    const isCatalogDetailProduct =
      lowerPath.includes('/catalog/detail/') || lowerPath.includes('/katalog/detail/');
    if (
      segments.some(
        (seg) =>
          NON_LISTING_PATH_SEGMENTS.has(seg) &&
          !(isCatalogDetailProduct && (seg === 'catalog' || seg === 'katalog')),
      )
    ) {
      return true;
    }
    if (
      lowerPath.includes('/daftar-harga') ||
      (lowerPath.includes('/harga-') && !lowerPath.includes('/produk/') && !lowerPath.includes('/product/'))
    ) {
      return true;
    }

    for (const key of u.searchParams.keys()) {
      if (NON_LISTING_QUERY_KEYS.has(key.toLowerCase())) return true;
    }

    if (host.endsWith('tokopedia.com')) {
      if (segments[0] === 'p' || segments[0] === 'official-store' || segments[0] === 'ta') return true;
      if (segments.length < 2) return true;
    }
    if (host.includes('shopee.')) {
      if (!lowerPath.includes('-i.') && !lowerPath.includes('/product/')) return true;
    }
    if (host.endsWith('blibli.com')) {
      const isStandardBlibliProduct =
        (lowerPath.startsWith('/p/') || lowerPath.startsWith('/produk/')) && segments.length >= 2;
      const isSiplahBlibliProduct =
        host === 'siplah.blibli.com' && lowerPath.startsWith('/product/') && segments.length >= 3;
      if (!isStandardBlibliProduct && !isSiplahBlibliProduct) {
        return true;
      }
    }
    if (host.endsWith('mitra10.com')) {
      if (!lowerPath.includes('/product/')) return true;
    }
    if (host.endsWith('olx.co.id')) {
      if (!lowerPath.includes('/item/')) return true;
    }
    if (host.includes('lazada.')) {
      if (!lowerPath.includes('/products/')) return true;
    }
    if (host.includes('carousell.')) {
      if (!lowerPath.startsWith('/p/')) return true;
    }
    if (host.includes('ebay.')) {
      if (!lowerPath.startsWith('/itm/') && !lowerPath.startsWith('/p/')) return true;
    }
    if (host.endsWith('gumtree.com')) {
      if (!lowerPath.startsWith('/p/')) return true;
    }
    if (host.endsWith('kleinanzeigen.de')) {
      if (!lowerPath.startsWith('/s-anzeige/')) return true;
    }
    if (host.endsWith('leboncoin.fr')) {
      if (!lowerPath.startsWith('/ad/') && !lowerPath.startsWith('/offre/') && segments.length < 2) return true;
    }
    if (host.endsWith('wallapop.com')) {
      if (!lowerPath.includes('/item/')) return true;
    }
    if (host.includes('mercadolibre.') || host.includes('mercadolivre.')) {
      if (!lowerPath.includes('/p/') && !/ml[a-z]-?\d{5,}/i.test(lowerPath) && segments.length < 2) return true;
    }
    if (host.endsWith('mercari.com')) {
      if (!lowerPath.includes('/item/')) return true;
    }
    if (host.endsWith('auctions.yahoo.co.jp')) {
      if (!lowerPath.includes('/auction/')) return true;
    }
    if (host.endsWith('bunjang.co.kr')) {
      if (!lowerPath.includes('/products/')) return true;
    }
    if (host.endsWith('karrotmarket.com') || host.endsWith('daangn.com')) {
      if (!lowerPath.includes('/articles/') && !lowerPath.includes('/buy-sell/')) return true;
    }
    if (host.endsWith('craigslist.org')) {
      if (!lowerPath.endsWith('.html')) return true;
    }

    return false;
  } catch {
    return true;
  }
}

export function isValidIsoDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const d = new Date(`${dateStr}T00:00:00Z`);
  return !Number.isNaN(d.getTime());
}

export function computeEvidenceAgeDays(dateStr: string, todayIso: string): number | null {
  if (!isValidIsoDate(dateStr) || !isValidIsoDate(todayIso)) return null;
  const evTime = Date.parse(`${dateStr}T00:00:00Z`);
  const todayTime = Date.parse(`${todayIso}T00:00:00Z`);
  if (!Number.isFinite(evTime) || !Number.isFinite(todayTime)) return null;
  return Math.max(0, Math.floor((todayTime - evTime) / (24 * 60 * 60 * 1000)));
}

export function isStaleEvidenceDate(dateStr: string, todayIso: string): boolean {
  const age = computeEvidenceAgeDays(dateStr, todayIso);
  if (age === null) return false;
  return age > 30;
}

export function isValidPriceEvidenceItem(item: EvidenceItem): boolean {
  if (!item || item.price <= 0) return false;
  if (item.evidenceType === 'verified_receipt') return true;
  if (item.evidenceType === 'web_listing') {
    return Boolean(sanitizeUrlBounded(item.url, 1000)) && !isNonListingUrl(item.url);
  }
  return false;
}

export function canonicalStoreProductKey(rawUrl: string): string {
  const clean = sanitizeUrlBounded(rawUrl, 1000);
  if (!clean) return '';
  try {
    const u = new URL(clean);
    const host = u.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
    const segments = u.pathname.split('/').filter(Boolean);
    if (host.endsWith('tokopedia.com') && segments.length >= 2) {
      const storeSlug = segments[0].toLowerCase();
      const baseProductSlug = segments[1]
        .toLowerCase()
        .replace(/(?:-\d{10,22})+$/g, '')
        .replace(/-(?:xxs|xs|s|m|l|xl|xxl|xxxl|all-size|allsize|jumbo|standar|standard)$/g, '');
      return `tokopedia.com/${storeSlug}/${baseProductSlug.slice(0, 42)}`;
    }
    return canonicalizeUrlForDedup(clean);
  } catch {
    return canonicalizeUrlForDedup(clean);
  }
}

export function isRelevantListingTitle(
  listingTitle: string,
  listingUrl: string,
  requestedItemName = '',
): boolean {
  if ((listingUrl || '').toLowerCase().includes('bi.go.id/hargapangan')) return true;
  const req = requestedItemName.trim().toLowerCase();
  if (!req) return true;
  const target = `${listingTitle} ${listingUrl}`.toLowerCase();

  const manualWords = /\b(buku|manual|panduan|guide|handbook|modul|katalog|ebook|dokumen|servis\s*manual|service\s*manual|user\s*manual)\b/i;
  if (/^\s*(buku|manual|panduan|guide|handbook|modul|katalog)\b/i.test(req) || /\b(buku\s+manual|service\s+manual|user\s+manual|buku\s+panduan)\b/i.test(req)) {
    if (!manualWords.test(target)) return false;
  }

  const caseWords = /\b(casing|case|softcase|hardcase|silikon|silicon|cover|sarung|tempered\s*glass|hydrogel|anti\s*gores|screen\s*protector)\b/i;
  if (/^\s*(casing|case|softcase|hardcase|tempered\s*glass|hydrogel|anti\s*gores)\b/i.test(req)) {
    if (!caseWords.test(target)) return false;
  } else if (!caseWords.test(req) && /^\s*(jual\s+)?(casing|softcase|hardcase|tempered\s*glass|hydrogel|anti\s*gores)\b/i.test(listingTitle.trim())) {
    return false;
  }

  const boxWords = /\b(dus|kotak|box\s*kosong|dusbook)\b/i;
  if (/^\s*(dus|kotak|box\s*kosong|dusbook)\b/i.test(req)) {
    if (!boxWords.test(target)) return false;
  }

  const chargerWords = /\b(charger|casan|adaptor|adapter|kabel|cable)\b/i;
  if (/^\s*(charger|casan|adaptor|adapter|kabel|cable)\b/i.test(req)) {
    if (!chargerWords.test(target)) return false;
  }

  return true;
}

export function splitEvidenceLists(
  evidence: EvidenceItem[],
  requestedItemName = '',
  askingPrice = 0,
): {
  validPriceEvidence: EvidenceItem[];
  references: EvidenceItem[];
} {
  const rawValid: EvidenceItem[] = [];
  const references: EvidenceItem[] = [];
  const seenStoreKeys = new Set<string>();

  for (const item of evidence) {
    if (
      isValidPriceEvidenceItem(item) &&
      (item.evidenceType === 'verified_receipt' ||
        isRelevantListingTitle(item.title, item.url, requestedItemName))
    ) {
      if (item.evidenceType === 'web_listing') {
        const storeKey = canonicalStoreProductKey(item.url);
        if (storeKey && seenStoreKeys.has(storeKey)) {
          references.push({ ...item, price: 0, evidenceType: 'market_reference' });
          continue;
        }
        if (storeKey) seenStoreKeys.add(storeKey);
      }
      rawValid.push(item);
    } else {
      references.push(item.price > 0 ? { ...item, price: 0, evidenceType: 'market_reference' } : item);
    }
  }

  let validPriceEvidence = rawValid;
  const webOnly = rawValid.filter((e) => e.evidenceType === 'web_listing');
  if (webOnly.length === 2) {
    const sorted = [...webOnly].sort((a, b) => a.price - b.price);
    const low = sorted[0];
    const high = sorted[1];
    if (high.price > low.price * 4.5) {
      const dropHigh =
        askingPrice > 0
          ? Math.max(high.price / askingPrice, askingPrice / high.price) >
            Math.max(low.price / askingPrice, askingPrice / low.price) * 3
          : true;
      const dropped = dropHigh ? high : low;
      validPriceEvidence = rawValid.filter((item) => item !== dropped);
      references.push({ ...dropped, price: 0, evidenceType: 'market_reference' });
    }
  }

  return { validPriceEvidence, references };
}

export interface RawEvidenceCandidate {
  title: string;
  source: string;
  price: number;
  date: string;
  url: string;
  evidenceType: 'verified_receipt' | 'web_listing' | 'market_reference';
  isSignedReceipt?: boolean;
  listingCondition?: 'used' | 'new' | 'unknown';
}

export type ListingConditionKind = 'used' | 'new' | 'unknown';

export function detectListingCondition(ev: {
  title: string;
  url?: string;
  listingCondition?: ListingConditionKind;
}): ListingConditionKind {
  if (ev.listingCondition === 'used' || ev.listingCondition === 'new') {
    return ev.listingCondition;
  }
  const title = (ev.title || '').trim();
  if (/\(bekas\)\s*$/i.test(title)) return 'used';
  if (/\(baru\)\s*$/i.test(title)) return 'new';

  const url = (ev.url || '').toLowerCase();
  const textAndUrl = `${title} ${url}`.toLowerCase();
  if (
    /\b(bekas|second|seken|used|preloved|2nd|ex\s*display|like\s*new|ex\s*pemakaian)\b/i.test(textAndUrl) ||
    url.includes('olx.co.id') ||
    url.includes('carousell.') ||
    url.includes('kleinanzeigen.de') ||
    url.includes('leboncoin.fr') ||
    url.includes('wallapop.com') ||
    url.includes('gumtree.com')
  ) {
    return 'used';
  }
  if (
    /\b(baru|new|bnib|segel|sealed|official\s*store|official\s*guarantee|official\s*distributor|garansi\s*(resmi|distributor|tam|ibox|sein|sony|fujifilm|canon|nikon))\b/i.test(
      textAndUrl,
    )
  ) {
    return 'new';
  }
  return 'unknown';
}

function inferClusterTierLabels(
  cluster: EvidenceItem[],
  clusterIndex: number,
  totalClusters: number,
): { id: string; en: string } {
  const titles = cluster.map((c) => c.title.toLowerCase());
  const n = titles.length;

  // Drone bundles
  const comboHits = titles.filter((t) => /\b(fly\s*more|combo|3\s*baterai|3\s*battery)\b/i.test(t)).length;
  const droneOnlyHits = titles.filter((t) => /\b(drone\s*only|unit\s*only)\b/i.test(t)).length;
  if (comboHits >= Math.ceil(n * 0.5) && comboHits >= 1) {
    return { id: 'paket Fly More Combo', en: 'Fly More Combo bundle' };
  }
  if (droneOnlyHits >= Math.ceil(n * 0.5) && droneOnlyHits >= 1) {
    return { id: 'varian Drone Only', en: 'Drone Only tier' };
  }

  // Appliance / refrigerator capacities (liters)
  const literMatches: number[] = [];
  for (const t of titles) {
    const m = t.match(/\b(\d{3})\s*(?:l|liter|ltr)\b/i);
    if (m) {
      const val = Number(m[1]);
      if (val >= 100 && val <= 800) literMatches.push(val);
    }
  }
  if (literMatches.length >= 2) {
    const minL = Math.min(...literMatches);
    const maxL = Math.max(...literMatches);
    const span = minL === maxL ? `${minL}L` : `${minL}L-${maxL}L`;
    return { id: `kapasitas sekitar ${span}`, en: `around ${span} capacity` };
  }

  // Storage tiers (64GB / 128GB / 256GB / 512GB / 1TB)
  const storageCounts = new Map<string, number>();
  for (const t of titles) {
    const m = t.match(/\b(64|128|256|512)\s*gb\b|\b(1)\s*tb\b/i);
    if (m) {
      const label = m[1] ? `${m[1]}GB` : '1TB';
      storageCounts.set(label, (storageCounts.get(label) || 0) + 1);
    }
  }
  let topStorage = '';
  let topStorageCount = 0;
  for (const [k, v] of storageCounts.entries()) {
    if (v > topStorageCount) {
      topStorage = k;
      topStorageCount = v;
    }
  }
  if (topStorage && topStorageCount >= Math.ceil(n * 0.5)) {
    return { id: `varian ${topStorage}`, en: `${topStorage} tier` };
  }

  if (totalClusters === 2) {
    return clusterIndex === 0
      ? { id: 'varian dasar', en: 'base tier' }
      : { id: 'varian lebih tinggi', en: 'higher tier' };
  }
  if (clusterIndex === 0) return { id: 'varian dasar', en: 'base tier' };
  if (clusterIndex === totalClusters - 1) return { id: 'varian atas', en: 'higher tier' };
  return { id: 'varian menengah', en: 'mid tier' };
}

function logClusterSse(logPrices: number[]): number {
  if (logPrices.length <= 1) return 0;
  const mean = logPrices.reduce((a, b) => a + b, 0) / logPrices.length;
  return logPrices.reduce((acc, x) => acc + (x - mean) * (x - mean), 0);
}

function medianOfSortedNumbers(nums: number[]): number {
  if (nums.length === 0) return 0;
  const mid = Math.floor(nums.length / 2);
  return nums.length % 2 === 1 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
}

/**
 * 1D price clustering for multi-variant / multi-bundle items (e.g. Samsung 2-door fridges
 * 200L vs 350L+, or DJI Avata 2 Drone Only vs Fly More Combo).
 * When listings naturally separate into 2-3 distinct price tiers and askingPrice > 0,
 * selects the tier whose middle price is closest to askingPrice without asking the user for extra specs.
 */
export function selectVariantPriceCluster(
  sortedListings: EvidenceItem[],
  askingPrice: number,
): {
  selected: EvidenceItem[];
  clusterInfo?: VariantClusterInfo;
} {
  if (sortedListings.length < 4 || askingPrice <= 0) {
    return { selected: sortedListings };
  }
  const prices = sortedListings.map((x) => x.price);
  const allMin = prices[0];
  const allMax = prices[prices.length - 1];
  if (allMin <= 0 || allMax / allMin < 1.48) {
    return { selected: sortedListings };
  }

  const logPrices = prices.map((p) => Math.log(p));
  const totalSse = logClusterSse(logPrices);
  if (totalSse <= 0.01) return { selected: sortedListings };

  const n = sortedListings.length;
  // Best 2-cluster split (each cluster >= 2 items, adjacent cluster medians >= 1.32x apart)
  let best2Sse = Infinity;
  let best2Split = -1;
  for (let i = 2; i <= n - 2; i += 1) {
    const leftPrices = prices.slice(0, i);
    const rightPrices = prices.slice(i);
    const leftMed = medianOfSortedNumbers(leftPrices);
    const rightMed = medianOfSortedNumbers(rightPrices);
    if (rightMed / leftMed < 1.32) continue;
    const sse = logClusterSse(logPrices.slice(0, i)) + logClusterSse(logPrices.slice(i));
    if (sse < best2Sse) {
      best2Sse = sse;
      best2Split = i;
    }
  }

  if (best2Split < 0 || best2Sse > totalSse * 0.48) {
    return { selected: sortedListings };
  }

  // Optional 3-cluster split when n >= 6 and it strongly improves fit
  let chosenClusters: EvidenceItem[][] = [
    sortedListings.slice(0, best2Split),
    sortedListings.slice(best2Split),
  ];
  if (n >= 6) {
    let best3Sse = Infinity;
    let best3Pair: [number, number] | null = null;
    for (let i = 2; i <= n - 4; i += 1) {
      for (let j = i + 2; j <= n - 2; j += 1) {
        const m1 = medianOfSortedNumbers(prices.slice(0, i));
        const m2 = medianOfSortedNumbers(prices.slice(i, j));
        const m3 = medianOfSortedNumbers(prices.slice(j));
        if (m2 / m1 < 1.28 || m3 / m2 < 1.28) continue;
        const sse =
          logClusterSse(logPrices.slice(0, i)) +
          logClusterSse(logPrices.slice(i, j)) +
          logClusterSse(logPrices.slice(j));
        if (sse < best3Sse) {
          best3Sse = sse;
          best3Pair = [i, j];
        }
      }
    }
    if (best3Pair && best3Sse < best2Sse * 0.52) {
      chosenClusters = [
        sortedListings.slice(0, best3Pair[0]),
        sortedListings.slice(best3Pair[0], best3Pair[1]),
        sortedListings.slice(best3Pair[1]),
      ];
    }
  }

  // Select cluster whose middle price is closest to askingPrice in log-ratio space
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let idx = 0; idx < chosenClusters.length; idx += 1) {
    const med = medianOfSortedNumbers(chosenClusters[idx].map((x) => x.price));
    const dist = Math.abs(Math.log(askingPrice / med));
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = idx;
    }
  }

  const selected = chosenClusters[bestIdx];
  const labels = inferClusterTierLabels(selected, bestIdx, chosenClusters.length);
  const selectedMin = selected[0].price;
  const selectedMax = selected[selected.length - 1].price;

  return {
    selected,
    clusterInfo: {
      active: true,
      selectedLabelId: labels.id,
      selectedLabelEn: labels.en,
      selectedCount: selected.length,
      totalCount: sortedListings.length,
      selectedMin,
      selectedMax,
      allMin,
      allMax,
    },
  };
}

export function formatVariantClusterNote(
  info: VariantClusterInfo | undefined,
  itemName: string,
  askingPrice: number,
  lang: Language = 'id',
  currency?: CurrencyCode,
): string {
  if (!info || !info.active) return '';
  if (isValidCurrencyCode(currency)) {
    setActiveCurrencyForFormatters(currency);
  }
  if (lang === 'en') {
    return `Prices for ${itemName} vary widely by variant or bundle (${formatRpEngine(info.allMin, currency)} to ${formatRpEngine(info.allMax, currency)} across ${info.totalCount} listings). Because your asking price is ${formatRpEngine(askingPrice, currency)}, Wargain compares it against the closest matching group: ${info.selectedLabelEn} (${info.selectedCount} listings, ${formatRpEngine(info.selectedMin, currency)} to ${formatRpEngine(info.selectedMax, currency)}).`;
  }
  return `Harga ${itemName} cukup beragam tergantung varian atau paket (${formatRpEngine(info.allMin, currency)} sampai ${formatRpEngine(info.allMax, currency)} dari ${info.totalCount} iklan). Karena harga yang dicek ${formatRpEngine(askingPrice, currency)}, Wargain membandingkannya dengan kelompok varian terdekat: ${info.selectedLabelId} (${info.selectedCount} iklan, ${formatRpEngine(info.selectedMin, currency)} sampai ${formatRpEngine(info.selectedMax, currency)}).`;
}

function isBulkOrMultiVariantListing(title: string, url: string, requestedItemName = ''): boolean {
  const reqLower = requestedItemName.toLowerCase();
  const userWantsBulk = /\b(do|grosir|partai|truk|pallet|palet|koli|dus|box|100\s*sak)\b/i.test(reqLower);
  const text = `${title} ${url}`.toLowerCase();
  if (!userWantsBulk) {
    if (
      /\b(1[\s/-]*2[\s/-]*do|1[\s/-]+do|per[\s/-]+do|100[\s/-]*sak|150[\s/-]*sak|200[\s/-]*sak|1[\s/-]+truk|partai[\s/-]+besar)\b/i.test(
        text,
      )
    ) {
      return true;
    }
  }
  if (/semua[\s/-]+ukuran|all[\s/-]+size|berbagai[\s/-]+ukuran/i.test(text)) {
    return true;
  }
  return false;
}

export function sanitizeAndDeduplicateEvidence(
  receiptCandidates: RawEvidenceCandidate[],
  modelCandidates: RawEvidenceCandidate[],
  groundingLinks: Array<{ uri: string; title: string }>,
  requestedItemName = '',
  askingPrice = 0,
): {
  validPriceEvidence: Array<EvidenceItem & { isSignedReceipt?: boolean }>;
  references: EvidenceItem[];
  combinedForStorage: EvidenceItem[];
  variantClusterInfo?: VariantClusterInfo;
} {
  const validReceipts: Array<EvidenceItem & { isSignedReceipt?: boolean }> = [];
  for (const r of receiptCandidates) {
    if (r.price > 0) {
      validReceipts.push({
        title: r.title.trim().slice(0, 180) || 'Verified Receipt Transaction',
        source: r.source.trim().slice(0, 100) || 'Verified Receipt',
        price: Math.min(100000000000, Math.max(1, Math.round(r.price))),
        date: isValidIsoDate(r.date) ? r.date : '',
        url: '',
        evidenceType: 'verified_receipt',
        isSignedReceipt: Boolean(r.isSignedReceipt),
      });
    }
  }

  const listingByCanonicalUrl = new Map<string, EvidenceItem>();
  const listingKeyByStoreProduct = new Map<string, string>();
  const refByCanonicalUrl = new Map<string, EvidenceItem>();

  for (const raw of modelCandidates) {
    const cleanUrl = sanitizeUrlBounded(raw.url, 1000);
    if (cleanUrl && isInternalSearchEngineUrl(cleanUrl)) {
      continue;
    }
    const canon = canonicalizeUrlForDedup(cleanUrl);
    const storeProductKey = canonicalStoreProductKey(cleanUrl);
    const cleanPrice = Number.isFinite(raw.price) ? Math.min(100000000000, Math.max(0, Math.round(raw.price))) : 0;
    const cleanDate = isValidIsoDate(raw.date) ? raw.date : '';
    const cleanTitle = (raw.title || 'Online Store Listing').trim().slice(0, 180);
    let cleanSource = (raw.source || '').trim().slice(0, 100);
    if (!cleanSource && cleanUrl) {
      try {
        cleanSource = new URL(cleanUrl).hostname.replace(/^www\./, '');
      } catch {
        cleanSource = 'Market Source';
      }
    }
    if (!cleanSource) cleanSource = 'Market Source';

    if (
      raw.evidenceType === 'web_listing' &&
      cleanPrice > 0 &&
      cleanUrl &&
      canon &&
      !isNonListingUrl(cleanUrl) &&
      !isBulkOrMultiVariantListing(cleanTitle, cleanUrl, requestedItemName) &&
      isRelevantListingTitle(cleanTitle, cleanUrl, requestedItemName)
    ) {
      const existingCanonForStore = storeProductKey ? listingKeyByStoreProduct.get(storeProductKey) : undefined;
      const targetCanon = existingCanonForStore || canon;
      const existing = listingByCanonicalUrl.get(targetCanon);
      if (!existing) {
        listingByCanonicalUrl.set(canon, {
          title: cleanTitle,
          source: cleanSource,
          price: cleanPrice,
          date: cleanDate,
          url: cleanUrl,
          evidenceType: 'web_listing',
        });
        if (storeProductKey) {
          listingKeyByStoreProduct.set(storeProductKey, canon);
        }
      } else if (cleanPrice < existing.price) {
        listingByCanonicalUrl.set(targetCanon, {
          ...existing,
          price: cleanPrice,
          title: cleanTitle || existing.title,
          date: cleanDate || existing.date,
        });
      }
    } else if (cleanUrl && canon && !listingByCanonicalUrl.has(canon) && !refByCanonicalUrl.has(canon)) {
      refByCanonicalUrl.set(canon, {
        title: cleanTitle,
        source: cleanSource,
        price: 0,
        date: cleanDate,
        url: cleanUrl,
        evidenceType: 'market_reference',
      });
    }
  }

  for (const g of groundingLinks) {
    const cleanUrl = sanitizeUrlBounded(g.uri, 1000);
    if (!cleanUrl || isInternalSearchEngineUrl(cleanUrl)) continue;
    const canon = canonicalizeUrlForDedup(cleanUrl);
    if (!canon) continue;
    if (listingByCanonicalUrl.has(canon) || refByCanonicalUrl.has(canon)) continue;
    let host = 'Web Reference';
    try {
      host = new URL(cleanUrl).hostname.replace(/^www\./, '');
    } catch {
      // keep default
    }
    refByCanonicalUrl.set(canon, {
      title: (g.title || host).trim().slice(0, 180),
      source: host.slice(0, 100),
      price: 0,
      date: '',
      url: cleanUrl,
      evidenceType: 'market_reference',
    });
  }

  let validListings = Array.from(listingByCanonicalUrl.values()).sort(
    (a, b) => a.price - b.price || a.url.localeCompare(b.url),
  );

  // Step A: Wide extreme-outlier guard before variant clustering (never drops valid combo tiers at ~2x)
  if (validListings.length === 2) {
    const low = validListings[0];
    const high = validListings[1];
    if (high.price > low.price * 4.5) {
      const dropHigh =
        askingPrice > 0
          ? Math.max(high.price / askingPrice, askingPrice / high.price) >
            Math.max(low.price / askingPrice, askingPrice / low.price) * 3
          : true;
      const dropped = dropHigh ? high : low;
      const keptItem = dropHigh ? low : high;
      const droppedCanon = canonicalizeUrlForDedup(dropped.url);
      if (droppedCanon && !refByCanonicalUrl.has(droppedCanon)) {
        refByCanonicalUrl.set(droppedCanon, { ...dropped, price: 0, evidenceType: 'market_reference' });
      }
      validListings = [keptItem];
    }
  } else if (validListings.length >= 3) {
    const mid = validListings[Math.floor(validListings.length / 2)].price;
    const wideKept = validListings.filter(
      (item) => item.price >= mid * 0.18 && item.price <= mid * 4.5,
    );
    if (wideKept.length >= 2) {
      validListings = wideKept;
    }
  }

  // Step B: 1D Price Clustering / Variant Grouping (Fix 2)
  let variantClusterInfo: VariantClusterInfo | undefined;
  if (validListings.length >= 4 && askingPrice > 0) {
    const clustered = selectVariantPriceCluster(validListings, askingPrice);
    if (clustered.clusterInfo?.active && clustered.selected.length >= 2) {
      validListings = clustered.selected;
      variantClusterInfo = clustered.clusterInfo;
    }
  }

  // Step C: Standard tight-cluster outlier trim when no multi-variant split occurred
  if (!variantClusterInfo && validListings.length >= 3) {
    const mid = validListings[Math.floor(validListings.length / 2)].price;
    const tightClusterCount = validListings.filter(
      (item) => item.price >= mid * 0.7 && item.price <= mid * 1.3,
    ).length;
    const upperMult =
      validListings.length >= 5 && tightClusterCount >= Math.ceil(validListings.length * 0.75)
        ? 1.4
        : 3.5;
    const kept: EvidenceItem[] = [];
    for (const item of validListings) {
      if (item.price > mid * upperMult || item.price < mid * 0.2) {
        const canon = canonicalizeUrlForDedup(item.url);
        if (canon && !refByCanonicalUrl.has(canon)) {
          refByCanonicalUrl.set(canon, { ...item, price: 0, evidenceType: 'market_reference' });
        }
      } else {
        kept.push(item);
      }
    }
    if (kept.length >= 2) {
      validListings = kept;
    }
  }

  const references = Array.from(refByCanonicalUrl.values()).sort((a, b) =>
    a.url.localeCompare(b.url),
  );

  const cappedReceipts = validReceipts.slice(0, 4);
  const cappedListings = validListings.slice(0, Math.max(0, 10 - cappedReceipts.length));
  const validPriceEvidence: Array<EvidenceItem & { isSignedReceipt?: boolean }> = [
    ...cappedReceipts,
    ...cappedListings,
  ];
  const remainingRefSlots = Math.max(0, 12 - validPriceEvidence.length);
  const cappedReferences = references.slice(0, remainingRefSlots);

  const combinedForStorage: EvidenceItem[] = [
    ...validPriceEvidence.map((item) => ({
      title: item.title,
      source: item.source,
      price: item.price,
      date: item.date,
      url: item.url,
      evidenceType: item.evidenceType,
    })),
    ...cappedReferences,
  ];

  return {
    validPriceEvidence,
    references: cappedReferences,
    combinedForStorage,
    variantClusterInfo,
  };
}

function weightedPercentile(points: Array<{ price: number; weight: number }>, q: number): number {
  if (points.length === 0) return 0;
  const sorted = [...points].sort((a, b) => a.price - b.price);
  if (sorted.length === 1) return sorted[0].price;
  const totalWeight = sorted.reduce((acc, p) => acc + p.weight, 0);
  if (totalWeight <= 0) return sorted[Math.floor(sorted.length / 2)].price;

  const target = q * totalWeight;
  let cum = 0;
  const mids: Array<{ price: number; mid: number }> = sorted.map((p) => {
    const mid = cum + p.weight / 2;
    cum += p.weight;
    return { price: p.price, mid };
  });

  if (target <= mids[0].mid) return mids[0].price;
  if (target >= mids[mids.length - 1].mid) return mids[mids.length - 1].price;

  for (let i = 1; i < mids.length; i += 1) {
    if (mids[i].mid >= target) {
      const prev = mids[i - 1];
      const curr = mids[i];
      const span = Math.max(0.0001, curr.mid - prev.mid);
      const frac = Math.max(0, Math.min(1, (target - prev.mid) / span));
      return prev.price + (curr.price - prev.price) * frac;
    }
  }
  return sorted[sorted.length - 1].price;
}

export function computeDeviationPct(askingPrice: number, fairMedian: number): number | null {
  if (!Number.isFinite(askingPrice) || !Number.isFinite(fairMedian) || askingPrice <= 0 || fairMedian <= 0) {
    return null;
  }
  return Math.round(((askingPrice - fairMedian) / fairMedian) * 1000) / 10;
}

/**
 * Deterministic Verdict Code strictly computed from numeric comparison against fair range & median.
 */
export function computeDeterministicVerdictCode(
  mode: AnalysisMode,
  askingPrice: number,
  fairMin: number,
  fairMedian: number,
  fairMax: number,
): VerdictCode {
  if (mode === 'seller') {
    if (askingPrice <= 0) return 'recommended_pricing';
    if (fairMax > 0 && askingPrice > fairMax) return 'overpriced';
    if (fairMin > 0 && askingPrice < fairMin) return 'underpriced';
    return 'fair';
  }
  if (askingPrice <= 0 || fairMedian <= 0) return 'fair';
  if (askingPrice > fairMax) return 'overpriced';
  if (askingPrice < fairMin) return 'underpriced';
  return 'fair';
}

/**
 * Deterministic Scam Alert evaluation (P0-2).
 */
export function evaluateScamAlert(
  mode: AnalysisMode,
  askingPrice: number,
  fairMin: number,
  fairMedian: number,
  lang: Language = 'id',
  verdictCode?: VerdictCode,
  hasVerifiedPrices = true,
): ScamAlertInfo {
  if (verdictCode === 'fair' || (fairMin > 0 && askingPrice >= fairMin)) {
    return {
      isScamRisk: false,
      headline: '',
      explanation: '',
      verificationSteps: [],
    };
  }
  const devPct = computeDeviationPct(askingPrice, fairMedian);
  const farBelowMedian = devPct !== null && devPct <= -40;
  const farBelowRange = fairMin > 0 && askingPrice > 0 && askingPrice < fairMin * 0.6;
  const isScamRisk = mode === 'buyer' && askingPrice > 0 && fairMedian > 0 && (farBelowMedian || farBelowRange);

  if (!isScamRisk) {
    return {
      isScamRisk: false,
      headline: '',
      explanation: '',
      verificationSteps: [],
    };
  }

  if (lang === 'en') {
    const pctAbsEn = devPct !== null ? Math.abs(devPct).toFixed(1) : '40+';
    const refBasisEn = hasVerifiedPrices
      ? `the middle market price (${formatRpEngine(fairMedian)}) and far below the fair price range (${formatRpEngine(fairMin)})`
      : `the estimated middle price (${formatRpEngine(fairMedian)}) and far below the estimated range (${formatRpEngine(fairMin)})`;
    return {
      isScamRisk: true,
      headline: SCAM_ALERT_HEADLINE_EN,
      explanation: `The asking price of ${formatRpEngine(askingPrice)} is ${pctAbsEn}% below ${refBasisEn}. The safest step is to check that the seller and item are real first, do not pay a deposit or transfer right away.`,
      verificationSteps: SCAM_VERIFICATION_STEPS_EN,
    };
  }

  const pctAbs = devPct !== null ? Math.abs(devPct).toFixed(1).replace('.', ',') : '40+';
  const refBasisId = hasVerifiedPrices
    ? `harga tengah pasar (${formatRpEngine(fairMedian)}) dan jauh di bawah batas wajar (${formatRpEngine(fairMin)})`
    : `tengah perkiraan harga (${formatRpEngine(fairMedian)}) dan jauh di bawah batas perkiraan wajar (${formatRpEngine(fairMin)})`;
  return {
    isScamRisk: true,
    headline: SCAM_ALERT_HEADLINE,
    explanation: `Harga tawaran ${formatRpEngine(askingPrice)} berada ${pctAbs}% di bawah ${refBasisId}. Langkah paling aman adalah cek keaslian penjual dan barang dulu, jangan DP atau langsung transfer.`,
    verificationSteps: SCAM_VERIFICATION_STEPS,
  };
}

/**
 * Deterministic Negotiation Plan & Scripts (P0-1, P0-2, P0-3).
 * Hard invariant for buyer mode (non-scam): 0 < openingPrice < targetPrice < walkAwayPrice < askingPrice.
 */
export function buildDeterministicNegotiationPlan(params: {
  mode: AnalysisMode;
  itemName: string;
  askingPrice: number;
  fairMin: number;
  fairMedian: number;
  fairMax: number;
  validSourceCount: number;
  scamAlert: ScamAlertInfo;
  channelChoice?: ChannelOption;
  pihpsInfo?: PihpsBenchmarkMeta;
  lang?: Language;
}): NegotiationPlan {
  const {
    mode,
    itemName,
    askingPrice,
    fairMin,
    fairMedian,
    fairMax,
    validSourceCount,
    scamAlert,
    channelChoice,
    pihpsInfo,
  } = params;
  const lang: Language = params.lang === 'en' ? 'en' : 'id';
  const cleanItem = itemName || (lang === 'en' ? 'this item' : 'barang ini');
  const isOfflineMarket = channelChoice === 'offline_market';

  // P0-2: Scam risk -> DO NOT suggest buy numbers; verification strategy only
  if (scamAlert.isScamRisk) {
    const scripts: NegotiationScript[] =
      lang === 'en'
        ? [
            {
              tone: 'Check first before paying',
              label: '1. Ask for fresh photos & video (no down payment)',
              message: `Hi, I saw ${cleanItem} listed at ${formatRpEngine(askingPrice)}. Since this price is well below the usual online store range (${formatRpEngine(fairMin)} to ${formatRpEngine(fairMax)}), could you share a fresh photo holding a note with today’s date and a short video showing its physical condition?`,
            },
            {
              tone: 'Safe payment only',
              label: '2. Refuse direct transfer, require COD or escrow',
              message: `For everyone’s safety, I cannot send a down payment or direct bank transfer upfront. Could we do COD (meet in person at a busy public spot) or checkout through official marketplace escrow so I can inspect ${cleanItem} directly?`,
            },
            {
              tone: 'Check receipt & history',
              label: '3. Ask for original receipt & item history',
              message: `Could you let me know why ${cleanItem} is priced at ${formatRpEngine(askingPrice)} and share a photo of the original purchase receipt or warranty card along with its usage history? I want to make sure everything is genuine and complete before proceeding.`,
            },
          ]
        : [
            {
              tone: 'Wajib cek dulu',
              label: '1. Cek fisik & foto terbaru (tanpa DP)',
              message: `Halo Pak/Bu, saya lihat ${cleanItem} ditawarkan ${formatRpEngine(askingPrice)}. Karena harga ini jauh di bawah kisaran harga di toko online (${formatRpEngine(fairMin)} sampai ${formatRpEngine(fairMax)}), boleh kirim foto barang terbaru sambil memegang kertas bertuliskan tanggal hari ini dan video singkat kondisi fisiknya?`,
            },
            {
              tone: 'Keamanan transaksi',
              label: '2. Tolak transfer langsung, wajib ketemuan atau rekber',
              message: `Untuk keamanan bersama, saya belum bisa kirim DP atau transfer langsung di awal. Apakah bisa transaksi via ketemuan langsung (COD) di tempat ramai atau melalui rekening bersama marketplace resmi supaya kondisi ${cleanItem} bisa dicek langsung?`,
            },
            {
              tone: 'Cek penjual & bukti',
              label: '3. Minta bukti bayar asli & riwayat barang',
              message: `Boleh dibantu informasi alasan harga ${cleanItem} di ${formatRpEngine(askingPrice)} beserta foto bukti bayar (nota) atau kartu garansi dan riwayat pemakaiannya? Saya perlu memastikan keaslian dan kelengkapan sebelum memutuskan lanjut.`,
            },
          ];
    return {
      openingPrice: 0,
      targetPrice: 0,
      walkAwayPrice: 0,
      scripts,
    };
  }

  // Seller Mode: openingPrice > targetPrice > walkAwayPrice > 0
  if (mode === 'seller') {
    const step = fairMedian >= 1000000 ? 5000 : fairMedian >= 100000 ? 1000 : 500;
    const walkAwayPrice = Math.max(step, roundRupiahStep(fairMin));
    const targetPrice = Math.max(walkAwayPrice + step, roundRupiahStep(fairMedian));
    const openingPrice = Math.max(targetPrice + step, roundRupiahStep(fairMax));

    if (lang === 'en') {
      const evidenceNoteEn =
        validSourceCount > 0
          ? `in line with ${validSourceCount} online store prices ranging from ${formatRpEngine(fairMin)} to ${formatRpEngine(fairMax)}`
          : `in line with the current market range of around ${formatRpEngine(fairMin)} to ${formatRpEngine(fairMax)}`;

      const scriptsEn: NegotiationScript[] = [
        {
          tone: 'Clear opening price',
          label: '1. Opening reply defending your asking price',
          message: `Hi, I am listing ${cleanItem} at ${formatRpEngine(openingPrice)}, ${evidenceNoteEn}. The condition matches the description and you are welcome to check it in person. If you are ready to buy today, I have a little room to negotiate.`,
        },
        {
          tone: 'Fair middle ground',
          label: '2. Come down slightly to your target price',
          message: `I cannot go that low yet since the current middle market price is around ${formatRpEngine(fairMedian)}. To make it fair for both of us, I can let it go at ${formatRpEngine(targetPrice)} if we close the deal today.`,
        },
        {
          tone: 'Lowest price you will accept',
          label: '3. Final floor price before declining',
          message: `Sorry, the lowest price I can accept for ${cleanItem} is ${formatRpEngine(walkAwayPrice)}. I cannot let it go below that amount. Thanks for your offer!`,
        },
      ];

      return {
        openingPrice,
        targetPrice,
        walkAwayPrice,
        scripts: scriptsEn,
      };
    }

    const evidenceNote =
      validSourceCount > 0
        ? `sesuai ${validSourceCount} harga di toko online di kisaran ${formatRpEngine(fairMin)} sampai ${formatRpEngine(fairMax)}`
        : `sesuai kisaran harga pasar saat ini sekitar ${formatRpEngine(fairMin)} sampai ${formatRpEngine(fairMax)}`;

    const scripts: NegotiationScript[] = [
      {
        tone: 'Harga buka yang jelas',
        label: '1. Balasan awal menjaga harga jual',
        message: `Halo Kak, untuk ${cleanItem} saya buka di ${formatRpEngine(openingPrice)} ${evidenceNote}. Kondisi barang sesuai keterangan dan siap dicek langsung. Kalau serius beli hari ini masih bisa tawar tipis.`,
      },
      {
        tone: 'Tawaran tengah yang masuk akal',
        label: '2. Turun sedikit ke harga target',
        message: `Kalau di tawaran tersebut belum bisa masuk Kak, karena harga tengah pasar saat ini sekitar ${formatRpEngine(fairMedian)}. Supaya sama-sama enak, saya bisa lepas di ${formatRpEngine(targetPrice)} untuk transaksi hari ini.`,
      },
      {
        tone: 'Harga paling rendah yang masih mau dilepas',
        label: '3. Harga terakhir sebelum menolak',
        message: `Mohon maaf Kak, harga paling rendah yang masih masuk untuk ${cleanItem} adalah ${formatRpEngine(walkAwayPrice)}. Di bawah angka tersebut saya belum bisa lepas, terima kasih sudah menawar.`,
      },
    ];

    return {
      openingPrice,
      targetPrice,
      walkAwayPrice,
      scripts,
    };
  }

  // Buyer Mode (Non-Scam)
  const step =
    (askingPrice > 0 ? askingPrice : fairMedian) >= 1000000
      ? 5000
      : (askingPrice > 0 ? askingPrice : fairMedian) >= 100000
        ? 1000
        : 500;

  let walkAwayPrice: number;
  let targetPrice: number;
  let openingPrice: number;

  if (askingPrice > 0) {
    const maxAllowedWalkAway = Math.max(step, roundRupiahStep(askingPrice * 0.96));
    const strictlyBelowAsk = askingPrice > step ? askingPrice - step : Math.max(1, askingPrice - 1);

    if (askingPrice > fairMax && fairMax > 0) {
      walkAwayPrice = Math.min(roundRupiahStep(fairMax), maxAllowedWalkAway, strictlyBelowAsk);
    } else if (askingPrice > fairMedian && fairMedian > 0) {
      const midAskMedian = roundRupiahStep((askingPrice + fairMedian) / 2);
      walkAwayPrice = Math.min(midAskMedian, maxAllowedWalkAway, strictlyBelowAsk);
    } else {
      walkAwayPrice = Math.min(maxAllowedWalkAway, strictlyBelowAsk);
    }

    const rawTarget =
      fairMedian > 0 && fairMedian < walkAwayPrice
        ? Math.max(roundRupiahStep(walkAwayPrice * 0.9), roundRupiahStep(fairMedian))
        : roundRupiahStep(walkAwayPrice * 0.94);
    targetPrice = Math.min(rawTarget, walkAwayPrice - step);

    const rawOpening =
      fairMin > 0 && fairMin < targetPrice
        ? Math.max(roundRupiahStep(targetPrice * 0.88), roundRupiahStep(fairMin))
        : roundRupiahStep(targetPrice * 0.92);
    openingPrice = Math.min(rawOpening, targetPrice - step);

    if (walkAwayPrice >= askingPrice) {
      walkAwayPrice = Math.max(1, Math.floor(askingPrice * 0.96));
    }
    if (targetPrice >= walkAwayPrice || targetPrice <= 0) {
      targetPrice = Math.max(1, Math.floor(walkAwayPrice * 0.94));
    }
    if (openingPrice >= targetPrice || openingPrice <= 0) {
      openingPrice = Math.max(1, Math.floor(targetPrice * 0.92));
    }
    if (walkAwayPrice >= askingPrice && askingPrice > 3) walkAwayPrice = askingPrice - 1;
    if (targetPrice >= walkAwayPrice && walkAwayPrice > 2) targetPrice = walkAwayPrice - 1;
    if (openingPrice >= targetPrice && targetPrice > 1) openingPrice = targetPrice - 1;
  } else {
    walkAwayPrice = Math.max(step * 3, roundRupiahStep(fairMax));
    targetPrice = Math.max(step * 2, Math.min(roundRupiahStep(fairMedian), walkAwayPrice - step));
    openingPrice = Math.max(step, Math.min(roundRupiahStep(fairMin), targetPrice - step));
  }

  if (isOfflineMarket) {
    const shouldCiteBenchmark = askingPrice > fairMedian;
    if (lang === 'en') {
      const marketBasisEn = !shouldCiteBenchmark
        ? ''
        : pihpsInfo
          ? `The official local market price (${pihpsInfo.usedNationalFallback ? 'national average' : pihpsInfo.provinceName}) from PIHPS, Bank Indonesia is around ${formatRpEngine(fairMedian)}. `
          : validSourceCount > 0
            ? `The usual market range is around ${formatRpEngine(fairMin)} to ${formatRpEngine(fairMax)}. `
            : '';
      return {
        openingPrice,
        targetPrice,
        walkAwayPrice,
        scripts: [
          {
            tone: 'Friendly in-person opener',
            label: '1. Opening offer at the stall',
            message: `Hi, could you do ${formatRpEngine(openingPrice)} for this ${cleanItem}? ${marketBasisEn}If that works, I can take it right now and pay cash.`,
          },
          {
            tone: 'Meet in the middle',
            label: '2. Step up to your target offer',
            message: `How about ${formatRpEngine(targetPrice)}? If you can give me that price, I can buy now and come back to your stall regularly.`,
          },
          {
            tone: 'Your max price (highest you are willing to pay)',
            label: '3. Final offer before checking another stall',
            message: `My budget for ${cleanItem} tops out at ${formatRpEngine(walkAwayPrice)}. No worries at all if that is too low, I will check a couple of other stalls first. Thank you!`,
          },
        ],
      };
    }

    const marketBasisId = !shouldCiteBenchmark
      ? ''
      : pihpsInfo
        ? `Soalnya acuan harga pasar ${pihpsInfo.usedNationalFallback ? 'nasional' : pihpsInfo.provinceName} dari PIHPS, Bank Indonesia sekitar ${formatRpEngine(fairMedian)}. `
        : validSourceCount > 0
          ? `Soalnya kisaran harga pasarnya sekitar ${formatRpEngine(fairMin)} sampai ${formatRpEngine(fairMax)}. `
          : '';
    return {
      openingPrice,
      targetPrice,
      walkAwayPrice,
      scripts: [
        {
          tone: 'Tawar sopan langsung di lapak',
          label: '1. Tawaran pembuka langsung ke penjual',
          message: `Permisi Bu/Pak, untuk ${cleanItem} boleh di ${formatRpEngine(openingPrice)}? ${marketBasisId}Kalau cocok, saya langsung ambil sekarang bayar tunai pas.`,
        },
        {
          tone: 'Tawaran tengah sambil langganan',
          label: '2. Naik tipis ke tawaran tengah',
          message: `Bagaimana kalau ${formatRpEngine(targetPrice)} Bu/Pak? Kalau bisa di harga segitu, saya langsung ambil sekarang dan insyaallah jadi langganan di lapak ini.`,
        },
        {
          tone: 'Harga mentok (paling tinggi yang siap dibayar)',
          label: '3. Tawaran terakhir sebelum lihat lapak lain',
          message: `Anggaran saya untuk ${cleanItem} paling mentok di ${formatRpEngine(walkAwayPrice)} Bu/Pak. Kalau belum masuk tidak apa-apa, saya izin lihat lapak sebelah dulu ya, terima kasih.`,
        },
      ],
    };
  }

  if (lang === 'en') {
    const evidenceClauseEn = pihpsInfo
      ? `based on the official PIHPS, Bank Indonesia benchmark (${pihpsInfo.usedNationalFallback ? 'national average' : pihpsInfo.provinceName}, ${pihpsInfo.observedOn}) around ${formatRpEngine(fairMedian)}`
      : validSourceCount > 0
        ? `based on ${validSourceCount} online store listings in the ${formatRpEngine(fairMin)} to ${formatRpEngine(fairMax)} range`
        : `seeing that current market prices sit around ${formatRpEngine(fairMin)} to ${formatRpEngine(fairMax)}`;

    const scriptsEn: NegotiationScript[] = [
      {
        tone: 'Polite data-backed opener',
        label: '1. Opening offer',
        message: pihpsInfo
          ? `Hi, I am interested in ${cleanItem}. I checked the official local food price benchmark, ${evidenceClauseEn}. Would you consider ${formatRpEngine(openingPrice)} if I complete the purchase today?`
          : `Hi, I am interested in ${cleanItem}. I checked current online store prices, ${evidenceClauseEn}. Would you consider ${formatRpEngine(openingPrice)} if I complete the purchase today?`,
      },
      {
        tone: 'Reasonable middle offer',
        label: '2. Step up to your target offer',
        message: `Got it, thanks for explaining the condition. I can come up a bit to ${formatRpEngine(targetPrice)}, which is right around the current middle market price. If that works for you, I am ready to pay today.`,
      },
      {
        tone: 'Your max price (highest you are willing to pay)',
        label: '3. Final offer before walking away',
        message: `My max budget for ${cleanItem} is ${formatRpEngine(walkAwayPrice)}. If you cannot go that low, no worries at all, I will look at other options first. Thank you!`,
      },
    ];

    return {
      openingPrice,
      targetPrice,
      walkAwayPrice,
      scripts: scriptsEn,
    };
  }

  const evidenceClause = pihpsInfo
    ? `berdasarkan data resmi PIHPS, Bank Indonesia (${pihpsInfo.usedNationalFallback ? 'rata-rata nasional' : pihpsInfo.provinceName}, ${pihpsInfo.observedOn}) sekitar ${formatRpEngine(fairMedian)}`
    : validSourceCount > 0
      ? `berdasarkan ${validSourceCount} harga di toko online di kisaran ${formatRpEngine(fairMin)} sampai ${formatRpEngine(fairMax)}`
      : `melihat kisaran harga pasar saat ini sekitar ${formatRpEngine(fairMin)} sampai ${formatRpEngine(fairMax)}`;

  const scripts: NegotiationScript[] = [
    {
      tone: 'Pembuka sopan pakai data harga',
      label: '1. Tawaran pertama',
      message: pihpsInfo
        ? `Halo Pak/Bu, saya tertarik dengan ${cleanItem}. Saya sudah cek harga acuan pangan resmi ${evidenceClause}. Kalau saya ajukan di ${formatRpEngine(openingPrice)} untuk transaksi langsung hari ini, apakah bisa dipertimbangkan?`
        : `Halo Pak/Bu, saya tertarik dengan ${cleanItem}. Saya sudah cek harga di toko online saat ini ${evidenceClause}. Kalau saya ajukan di ${formatRpEngine(openingPrice)} untuk transaksi langsung hari ini, apakah bisa dipertimbangkan?`,
    },
    {
      tone: 'Tawaran tengah yang masuk akal',
      label: '2. Naik ke tawaran tengah',
      message: `Baik Pak/Bu, saya paham kondisinya. Saya bisa naik sedikit ke ${formatRpEngine(targetPrice)} karena itu paling dekat dengan harga tengah pasar. Jika cocok, saya siap proses pembayaran hari ini juga.`,
    },
    {
      tone: 'Harga mentok (paling tinggi yang berani dibayar)',
      label: '3. Tawaran terakhir sebelum mundur',
      message: `Anggaran maksimal saya untuk ${cleanItem} mentok di ${formatRpEngine(walkAwayPrice)} Pak/Bu. Kalau memang belum bisa di angka tersebut, tidak apa-apa, saya izin cari opsi lain dulu. Terima kasih ya.`,
    },
  ];

  return {
    openingPrice,
    targetPrice,
    walkAwayPrice,
    scripts,
  };
}

export interface DeterministicAuditInputs {
  lang?: Language;
  currency?: CurrencyCode;
  mode: AnalysisMode;
  itemName: string;
  category: string;
  city: string;
  declaredCondition: string;
  sellerReason: string;
  askingPrice: number;
  todayIso: string;
  photoSource: PhotoCaptureSource;
  photoInspected: boolean;
  visualConditionGrade: string;
  visualConditionAdjustmentPct: number;
  visualConditionFindings: string;
  sellerClaimAssessment: 'justified' | 'unverified' | 'neutral';
  sellerClaimReasonNote: string;
  fallbackFairMin: number;
  fallbackFairMedian: number;
  fallbackFairMax: number;
  validPriceEvidence: Array<EvidenceItem & { isSignedReceipt?: boolean }>;
  references: EvidenceItem[];
  combinedEvidence: EvidenceItem[];
  groundingQueryCount: number;
  channelChoice?: ChannelOption;
  pihpsInfo?: PihpsBenchmarkMeta;
}

export interface DeterministicAuditResult {
  fairMin: number;
  fairMedian: number;
  fairMax: number;
  verdictCode: VerdictCode;
  verdictEdgeCode: 'upper_edge' | 'lower_edge' | null;
  verdictSummary: string;
  confidenceScore: number;
  confidenceExplanation: string;
  confidenceBreakdown: ConfidenceBreakdown;
  hasVerifiedPrices: boolean;
  conditionGrade: string;
  conditionAdjustmentPct: number;
  conditionFindings: string;
  factors: FactorBreakdown[];
  negotiationPlan: NegotiationPlan;
  scamAlert: ScamAlertInfo;
  validPriceSourceCount: number;
  verifiedReceiptCount: number;
  conditionMixNote: string;
  pricingMethodNote: string;
  regionalScopeNote: string;
}

export interface ConfidenceBreakdownInputs {
  lang?: Language;
  validWebListings: EvidenceItem[];
  verifiedReceiptCount: number;
  askingPrice: number;
  fairMin: number;
  fairMax: number;
  todayIso: string;
  pihpsInfo?: PihpsBenchmarkMeta;
}

export function computeConfidenceBreakdown(
  inputs: ConfidenceBreakdownInputs,
): ConfidenceBreakdown {
  const {
    validWebListings,
    verifiedReceiptCount,
    askingPrice,
    fairMin,
    fairMax,
    todayIso,
    pihpsInfo,
  } = inputs;
  const lang: Language = inputs.lang === 'en' ? 'en' : 'id';

  const n = validWebListings.length;
  const hasVerifiedReceipt = verifiedReceiptCount > 0;
  const hasVerifiedPrices = n > 0 || hasVerifiedReceipt || Boolean(pihpsInfo);

  // Official PIHPS, Bank Indonesia multi-market survey scoring path
  if (pihpsInfo) {
    const countPoints = pihpsInfo.usedNationalFallback ? 35 : 45;
    const countLabel =
      lang === 'en'
        ? pihpsInfo.usedNationalFallback
          ? 'Official PIHPS, Bank Indonesia (national average)'
          : `Official PIHPS, Bank Indonesia (${pihpsInfo.provinceName})`
        : pihpsInfo.usedNationalFallback
          ? 'Data resmi PIHPS, Bank Indonesia (rata-rata nasional)'
          : `Data resmi PIHPS, Bank Indonesia (${pihpsInfo.provinceName})`;

    const freshnessPoints = pihpsInfo.isStaleOver10Days ? 10 : 25;
    const freshnessLabel =
      lang === 'en'
        ? pihpsInfo.isStaleOver10Days
          ? `Older official survey data (${pihpsInfo.observedOn}, ${pihpsInfo.dataAgeDays} days ago)`
          : `Recent official survey (${pihpsInfo.observedOn})`
        : pihpsInfo.isStaleOver10Days
          ? `Data resmi sudah agak lama (${pihpsInfo.observedOn}, ${pihpsInfo.dataAgeDays} hari lalu)`
          : `Data resmi terbaru (${pihpsInfo.observedOn})`;

    const agreementPoints = pihpsInfo.usedNationalFallback ? 2 : 5;
    const agreementLabel =
      lang === 'en'
        ? pihpsInfo.usedNationalFallback
          ? 'National average across reporting provinces'
          : 'Official Bank Indonesia provincial market survey'
        : pihpsInfo.usedNationalFallback
          ? 'Rata-rata nasional dari provinsi yang melapor'
          : 'Survei resmi banyak pasar oleh Bank Indonesia';

    let verdictClarityPoints = 0;
    let verdictClarityLabel =
      lang === 'en' ? 'No asking price compared yet' : 'Belum ada harga tawaran dibandingkan';
    if (askingPrice > 0 && fairMin > 0 && fairMax > 0) {
      let edgePct = 0;
      if (askingPrice < fairMin) {
        edgePct = (fairMin - askingPrice) / fairMin;
      } else if (askingPrice > fairMax) {
        edgePct = (askingPrice - fairMax) / fairMax;
      } else {
        const distMin = (askingPrice - fairMin) / fairMin;
        const distMax = (fairMax - askingPrice) / fairMax;
        edgePct = Math.min(distMin, distMax);
      }
      if (edgePct <= 0.03) {
        verdictClarityPoints = 2;
        verdictClarityLabel =
          lang === 'en'
            ? 'Asking price is very close to official benchmark'
            : 'Harga tawaran sangat dekat dengan acuan resmi';
      } else if (edgePct >= 0.15) {
        verdictClarityPoints = 10;
        verdictClarityLabel =
          lang === 'en'
            ? 'Asking price is clearly away from the official range'
            : 'Harga tawaran jauh dari tepi kisaran resmi';
      } else {
        verdictClarityPoints = Math.max(
          3,
          Math.min(9, Math.round(((edgePct - 0.03) / 0.12) * 8) + 2),
        );
        verdictClarityLabel =
          lang === 'en'
            ? 'Clear gap from official benchmark'
            : 'Selisih cukup jelas dari acuan resmi';
      }
    }

    const components: ConfidenceComponent[] = [
      { key: 'sources', label: countLabel, points: countPoints, maxPoints: 50 },
      { key: 'freshness', label: freshnessLabel, points: freshnessPoints, maxPoints: 25 },
      { key: 'agreement', label: agreementLabel, points: agreementPoints, maxPoints: 5 },
      {
        key: 'verdict_clarity',
        label: verdictClarityLabel,
        points: verdictClarityPoints,
        maxPoints: 10,
      },
    ];
    const baseScore = countPoints + freshnessPoints + agreementPoints + verdictClarityPoints;
    const receiptBonus = hasVerifiedReceipt ? 10 : 0;
    const totalScore = Math.min(100, baseScore + receiptBonus);
    const label: ConfidenceBreakdown['label'] =
      lang === 'en'
        ? totalScore < 40
          ? 'Not very confident'
          : totalScore < 70
            ? 'Fairly confident'
            : 'Confident'
        : totalScore < 40
          ? 'Kurang yakin'
          : totalScore < 70
            ? 'Cukup yakin'
            : 'Yakin';

    const partsText = components.map((c) => `${c.label} (+${c.points})`);
    if (receiptBonus > 0) {
      partsText.push(
        lang === 'en'
          ? `Verified receipt bonus (+${receiptBonus})`
          : `Bonus bukti bayar asli (+${receiptBonus})`,
      );
    }

    const honestWarning = pihpsInfo.isStaleOver10Days
      ? lang === 'en'
        ? `Latest PIHPS, Bank Indonesia data is from ${pihpsInfo.observedOn} (${pihpsInfo.dataAgeDays} days ago). Local market prices today may have shifted slightly.`
        : `Data terbaru PIHPS, Bank Indonesia tercatat pada ${pihpsInfo.observedOn} (${pihpsInfo.dataAgeDays} hari lalu). Harga pasar lokal hari ini bisa sedikit berubah.`
      : undefined;

    return {
      baseScore,
      receiptBonus,
      totalScore,
      label,
      hasVerifiedPrices: true,
      hasVerifiedReceipt,
      components,
      summaryLine: `${partsText.join(', ')}, total ${totalScore}%.`,
      honestWarning,
    };
  }

  // Component 1: Number of verifiable prices (max +50)
  const countPoints =
    n === 0 ? 0 : n === 1 ? 15 : n === 2 ? 30 : n === 3 ? 40 : n === 4 ? 45 : 50;
  const countLabel =
    lang === 'en'
      ? `${n} verifiable price${n === 1 ? '' : 's'}`
      : `${n} harga bisa dicek`;

  // Component 2: Freshness (max +25)
  let freshCount = 0;
  let staleCount = 0;
  for (const ev of validWebListings) {
    const ageDays = computeEvidenceAgeDays(ev.date, todayIso);
    if (ageDays !== null && ageDays > 30) staleCount += 1;
    else if (ageDays !== null && ageDays <= 30) freshCount += 1;
  }

  let freshnessPoints = 0;
  let freshnessLabel = lang === 'en' ? 'No date data yet' : 'Belum ada data tanggal';
  if (n === 0) {
    freshnessPoints = 0;
    freshnessLabel = lang === 'en' ? 'No date data yet' : 'Belum ada data tanggal';
  } else if (staleCount === n) {
    freshnessPoints = 0;
    freshnessLabel =
      lang === 'en' ? 'All data is older (>30 days)' : 'Semua data lama (>30 hari)';
  } else if (freshCount === n) {
    freshnessPoints = 25;
    freshnessLabel = lang === 'en' ? 'Fresh price data' : 'Data segar';
  } else if (freshCount > 0 && staleCount === 0) {
    freshnessPoints = 18;
    freshnessLabel =
      lang === 'en' ? 'Mostly fresh price data' : 'Sebagian besar data segar';
  } else if (freshCount > 0 && staleCount > 0) {
    freshnessPoints = 12;
    freshnessLabel =
      lang === 'en' ? 'Mixed fresh & older data' : 'Data campuran (baru & lama)';
  } else if (staleCount === 0) {
    freshnessPoints = 10;
    freshnessLabel =
      lang === 'en' ? 'Listing dates not shown' : 'Tanggal harga tidak tertera';
  } else {
    freshnessPoints = 5;
    freshnessLabel = lang === 'en' ? 'Some data is older' : 'Sebagian data sudah lama';
  }

  if (n === 1) {
    freshnessPoints = Math.min(15, freshnessPoints);
  }

  // Component 3: Agreement across sources (max +5)
  let agreementPoints = 0;
  let agreementLabel =
    lang === 'en'
      ? n === 0
        ? 'No price comparison yet'
        : 'Needs at least 2 prices to check agreement'
      : n === 0
        ? 'Belum ada perbandingan harga'
        : 'Perlu minimal 2 harga untuk cek kecocokan';
  if (n >= 2) {
    const prices = validWebListings
      .map((e) => e.price)
      .filter((p) => Number.isFinite(p) && p > 0)
      .sort((a, b) => a - b);
    if (prices.length >= 2) {
      const minP = prices[0];
      const maxP = prices[prices.length - 1];
      const medP = prices[Math.floor(prices.length / 2)];
      const spreadRatio = medP > 0 ? (maxP - minP) / medP : 1;
      if (spreadRatio <= 0.35) {
        agreementPoints = 5;
        agreementLabel =
          lang === 'en'
            ? 'Prices across sources are close together'
            : 'Harga antar sumber berdekatan';
      } else if (spreadRatio <= 0.7) {
        agreementPoints = 2;
        agreementLabel =
          lang === 'en'
            ? 'Prices across sources vary moderately'
            : 'Harga antar sumber cukup beragam';
      } else {
        agreementPoints = 0;
        agreementLabel =
          lang === 'en'
            ? 'Prices across sources are far apart'
            : 'Harga antar sumber saling berjauhan';
      }
    }
  }

  // Component 4: Verdict clarity from distance to range edge (max +10)
  let verdictClarityPoints = 0;
  let verdictClarityLabel =
    lang === 'en'
      ? 'No price range from evidence yet'
      : 'Belum ada kisaran dari bukti harga';
  if (n >= 1) {
    if (askingPrice > 0 && fairMin > 0 && fairMax > 0) {
      let edgePct = 0;
      if (askingPrice < fairMin) {
        edgePct = (fairMin - askingPrice) / fairMin;
      } else if (askingPrice > fairMax) {
        edgePct = (askingPrice - fairMax) / fairMax;
      } else {
        const distMin = (askingPrice - fairMin) / fairMin;
        const distMax = (fairMax - askingPrice) / fairMax;
        edgePct = Math.min(distMin, distMax);
      }
      if (edgePct <= 0.05) {
        verdictClarityPoints = 0;
        verdictClarityLabel =
          lang === 'en'
            ? 'Asking price sits right on the range edge'
            : 'Harga tawaran menempel di tepi kisaran';
      } else if (edgePct >= 0.2) {
        verdictClarityPoints = 10;
        verdictClarityLabel =
          lang === 'en'
            ? 'Asking price is clearly away from the range edge'
            : 'Harga tawaran jauh dari tepi kisaran';
      } else {
        verdictClarityPoints = Math.max(
          1,
          Math.min(9, Math.round(((edgePct - 0.05) / 0.15) * 10)),
        );
        verdictClarityLabel =
          lang === 'en'
            ? 'Distance of asking price from range edge'
            : 'Jarak harga tawaran dari tepi kisaran';
      }
    } else {
      verdictClarityPoints = 0;
      verdictClarityLabel =
        lang === 'en'
          ? 'No asking price compared yet'
          : 'Belum ada harga tawaran dibandingkan';
    }
  }

  const components: ConfidenceComponent[] = [
    { key: 'sources', label: countLabel, points: countPoints, maxPoints: 50 },
    { key: 'freshness', label: freshnessLabel, points: freshnessPoints, maxPoints: 25 },
    { key: 'agreement', label: agreementLabel, points: agreementPoints, maxPoints: 5 },
    {
      key: 'verdict_clarity',
      label: verdictClarityLabel,
      points: verdictClarityPoints,
      maxPoints: 10,
    },
  ];

  const baseScore = countPoints + freshnessPoints + agreementPoints + verdictClarityPoints;
  const receiptBonus = hasVerifiedReceipt ? 10 : 0;
  const uncappedScore = Math.min(100, baseScore + receiptBonus);
  const totalScore =
    n === 0 ? Math.min(10, uncappedScore) : n === 1 ? Math.min(50, uncappedScore) : uncappedScore;
  const label: ConfidenceBreakdown['label'] =
    lang === 'en'
      ? totalScore < 40
        ? 'Not very confident'
        : totalScore < 70
          ? 'Fairly confident'
          : 'Confident'
      : totalScore < 40
        ? 'Kurang yakin'
        : totalScore < 70
          ? 'Cukup yakin'
          : 'Yakin';

  const partsText = components.map((c) => `${c.label} (+${c.points})`);
  if (receiptBonus > 0) {
    partsText.push(
      lang === 'en'
        ? `Verified receipt bonus (+${receiptBonus})`
        : `Bonus bukti bayar asli (+${receiptBonus})`
    );
  }

  const noPriceMsg =
    lang === 'en'
      ? 'No verifiable prices found yet, so this result cannot be trusted yet.'
      : 'Belum ada harga yang bisa dicek, hasil ini belum bisa dipercaya.';

  const honestWarning = !hasVerifiedPrices ? noPriceMsg : undefined;

  const summaryLine = !hasVerifiedPrices
    ? noPriceMsg
    : `${partsText.join(', ')}, total ${totalScore}%.`;

  return {
    baseScore,
    receiptBonus,
    totalScore,
    label,
    hasVerifiedPrices,
    hasVerifiedReceipt,
    components,
    summaryLine,
    honestWarning,
  };
}

function defaultConditionAdjustmentFromText(
  declaredCondition: string,
  lang: Language = 'id'
): {
  grade: string;
  adjustmentPct: number;
  findings: string;
} {
  const lower = declaredCondition.toLowerCase();
  const isUsed =
    lower.includes('bekas') ||
    lower.includes('second') ||
    lower.includes('seken') ||
    lower.includes('seperti baru') ||
    lower.includes('used') ||
    lower.includes('like new') ||
    lower.includes('normal wear') ||
    lower.includes('with defects');

  if (!isUsed && (lower.includes('display') || lower.includes('tanpa segel') || lower.includes('open box'))) {
    return {
      grade: lang === 'en' ? 'New Open Box' : 'Baru Tanpa Segel',
      adjustmentPct: -5,
      findings:
        lang === 'en'
          ? 'Open-box or store-display items typically sell for about 5% less than brand-new sealed items.'
          : 'Barang baru tanpa segel atau pajangan toko biasanya turun sekitar 5% dibanding barang baru tersegel.',
    };
  }
  if (!isUsed && (lower.includes('baru') || lower.includes('bnib') || lower.includes('new') || lower.includes('sealed'))) {
    const isSealed = lower.includes('tersegel') || lower.includes('bnib') || lower.includes('sealed');
    return {
      grade: lang === 'en' ? (isSealed ? 'Brand New Sealed' : 'Brand New') : isSealed ? 'Baru Tersegel' : 'Baru',
      adjustmentPct: 0,
      findings:
        lang === 'en'
          ? 'Brand-new condition. No price deduction (0%) because it matches new items sold in online stores.'
          : 'Kondisi barang baru. Tidak ada potongan harga (0%) karena setara dengan barang baru di toko online.',
    };
  }
  if (lower.includes('minus') || lower.includes('rusak') || lower.includes('defect')) {
    return {
      grade: lang === 'en' ? 'Used - With Defects (Text)' : 'Bekas Ada Minus (Teks)',
      adjustmentPct: -20,
      findings:
        lang === 'en'
          ? 'The item is described as having physical or functional defects, lowering the fair price by 20%. Inspect all defects in person.'
          : 'Barang disebut memiliki kekurangan fisik atau fungsi sehingga harga wajar diturunkan 20%. Periksa detail cacat secara langsung.',
    };
  }
  if (lower.includes('mulus') || lower.includes('seperti baru') || lower.includes('like new')) {
    return {
      grade: lang === 'en' ? 'Used - Like New (Text)' : 'Bekas Mulus (Teks)',
      adjustmentPct: -5,
      findings:
        lang === 'en'
          ? 'Condition is based on your text description (used - like new), applying a 5% deduction. Upload a photo of the actual item for a closer physical check.'
          : 'Kondisi dinilai dari keterangan teks (bekas mulus), dengan potongan wajar 5%. Unggah foto barang langsung untuk pengecekan fisik lebih teliti.',
    };
  }
  return {
    grade: lang === 'en' ? 'Used - Normal Wear (Text)' : 'Bekas Normal (Teks)',
    adjustmentPct: -10,
    findings:
      lang === 'en'
        ? 'Condition is based on your text description (used - normal wear), applying a 10% deduction. Upload a photo of the actual item for a closer physical check.'
        : 'Kondisi dinilai dari keterangan teks (bekas pemakaian normal), dengan potongan wajar 10%. Unggah foto barang langsung untuk pengecekan fisik lebih teliti.',
  };
}

function isLikelyIndonesianProse(text: string): boolean {
  return /\b(penjual|harga|alasan|toko|tidak|belum|karena|garansi|modal|kondisi|barang|terlihat|potongan|sesuai|dengan|yang|dan)\b/i.test(
    text
  );
}

export function computeDeterministicAudit(inputs: DeterministicAuditInputs): DeterministicAuditResult {
  const {
    mode,
    itemName,
    city,
    declaredCondition,
    sellerReason,
    askingPrice,
    todayIso,
    photoSource,
    photoInspected,
    visualConditionGrade,
    visualConditionAdjustmentPct,
    visualConditionFindings,
    sellerClaimAssessment,
    sellerClaimReasonNote,
    fallbackFairMin,
    fallbackFairMedian,
    fallbackFairMax,
    validPriceEvidence,
  } = inputs;
  const lang: Language = inputs.lang === 'en' ? 'en' : 'id';
  if (isValidCurrencyCode(inputs.currency)) {
    setActiveCurrencyForFormatters(inputs.currency);
  }

  const pihpsInfo = inputs.pihpsInfo;
  const channelChoice = inputs.channelChoice;

  const verifiedReceipts = validPriceEvidence.filter((e) => e.evidenceType === 'verified_receipt');
  const validWebListings = validPriceEvidence.filter((e) => e.evidenceType === 'web_listing');
  const validPriceSourceCount = validPriceEvidence.length;
  const verifiedReceiptCount = verifiedReceipts.length;

  const lowerCondEarly = declaredCondition.toLowerCase();
  const isNewDeclaredEarly =
    !lowerCondEarly.includes('bekas') &&
    !lowerCondEarly.includes('second') &&
    !lowerCondEarly.includes('seken') &&
    !lowerCondEarly.includes('seperti baru') &&
    !lowerCondEarly.includes('used') &&
    !lowerCondEarly.includes('like new') &&
    !lowerCondEarly.includes('normal wear') &&
    !lowerCondEarly.includes('with defects') &&
    !lowerCondEarly.includes('display') &&
    !lowerCondEarly.includes('tanpa segel') &&
    !lowerCondEarly.includes('open box') &&
    (lowerCondEarly.includes('baru') ||
      lowerCondEarly.includes('bnib') ||
      lowerCondEarly.includes('new') ||
      lowerCondEarly.includes('sealed'));

  let usedListingCount = 0;
  let newListingCount = 0;
  let unknownListingCount = 0;

  for (const ev of validWebListings) {
    const c = detectListingCondition(ev);
    if (c === 'used') usedListingCount += 1;
    else if (c === 'new') newListingCount += 1;
    else unknownListingCount += 1;
  }

  const hasExplicitUsedListings = usedListingCount > 0;
  const hasExplicitNewListings = newListingCount > 0;

  const weightedPoints: Array<{ price: number; weight: number }> = [];
  let totalWebWeight = 0;
  let usedWebWeight = 0;

  for (const ev of validPriceEvidence) {
    const ageDays = computeEvidenceAgeDays(ev.date, todayIso);
    const stale = ageDays !== null && ageDays > 30;

    let weight = 1.0;
    const effectivePrice = ev.price;
    if (ev.evidenceType === 'verified_receipt') {
      weight = ev.isSignedReceipt ? (stale ? 2.0 : 3.0) : stale ? 1.5 : 2.0;
    } else {
      const condKind = detectListingCondition(ev);
      if (!isNewDeclaredEarly) {
        if (condKind === 'used') {
          weight = stale ? 1.5 : 2.5;
          usedWebWeight += weight;
        } else if (condKind === 'new') {
          weight = hasExplicitUsedListings ? (stale ? 0.2 : 0.35) : stale ? 0.5 : 1.0;
        } else {
          weight = stale ? 0.5 : 1.0;
        }
      } else if (usedListingCount === 0) {
        // When checking a brand-new item and no used listings are mixed in, treat new & unlabeled store listings equally
        // so the middle price matches the exact median of Section 03 listings (Fix 5).
        weight = stale ? 0.5 : 1.0;
      } else {
        if (condKind === 'new') {
          weight = stale ? 1.5 : 2.5;
        } else if (condKind === 'used') {
          weight = hasExplicitNewListings ? (stale ? 0.2 : 0.3) : stale ? 0.5 : 1.0;
        } else {
          weight = stale ? 0.5 : 1.0;
        }
      }
      totalWebWeight += weight;
    }
    weightedPoints.push({ price: effectivePrice, weight });
  }
  const usedWeightShare = totalWebWeight > 0 ? usedWebWeight / totalWebWeight : 0;
  const hasNonUniformWeights =
    weightedPoints.length >= 2 &&
    weightedPoints.some((p) => Math.abs(p.weight - weightedPoints[0].weight) > 0.01);

  // Fix 5: Do NOT silently drop listings shown in Section 03. Every listing passed in validPriceEvidence
  // participates in the middle-price calculation so Section 03 and the verdict math always match.
  const cleanPoints = weightedPoints;

  // Step 1: Deterministic Base Market Range
  let baseMin = 0;
  let baseMedian = 0;
  let baseMax = 0;

  if (pihpsInfo && pihpsInfo.totalPriceIdr > 0) {
    baseMedian = Math.round(pihpsInfo.totalPriceIdr);
    baseMin = Math.max(50, Math.round((baseMedian * 0.975) / 50) * 50);
    baseMax = Math.max(baseMedian + 50, Math.round((baseMedian * 1.025) / 50) * 50);
  } else if (cleanPoints.length >= 5) {
    baseMin = roundRupiahStep(weightedPercentile(cleanPoints, 0.1));
    baseMedian = roundRupiahStep(weightedPercentile(cleanPoints, 0.5));
    baseMax = roundRupiahStep(weightedPercentile(cleanPoints, 0.9));
  } else if (cleanPoints.length >= 2) {
    const sorted = [...cleanPoints].sort((a, b) => a.price - b.price);
    baseMin = roundRupiahStep(sorted[0].price);
    baseMax = roundRupiahStep(sorted[sorted.length - 1].price);
    baseMedian = roundRupiahStep(weightedPercentile(sorted, 0.5));
  } else if (cleanPoints.length === 1) {
    const single = cleanPoints[0].price;
    baseMedian = roundRupiahStep(single);
    baseMin = roundRupiahStep(single * 0.88);
    baseMax = roundRupiahStep(single * 1.12);
  } else {
    const fMin = Math.max(0, Math.round(fallbackFairMin));
    const fMax = Math.max(fMin, Math.round(fallbackFairMax));
    const fMed =
      fallbackFairMedian > 0
        ? Math.max(fMin, Math.min(fMax, Math.round(fallbackFairMedian)))
        : Math.round((fMin + fMax) / 2);
    baseMin = roundRupiahStep(fMin);
    baseMedian = roundRupiahStep(fMed);
    baseMax = roundRupiahStep(fMax);
  }

  if (baseMedian <= 0 && askingPrice > 0) {
    baseMedian = roundRupiahStep(askingPrice);
    baseMin = roundRupiahStep(askingPrice * 0.85);
    baseMax = roundRupiahStep(askingPrice * 1.15);
  }

  // Step 2: Regional Data Check
  const cityToken = city.trim().toLowerCase();
  const localEvidence =
    cityToken.length >= 3
      ? validPriceEvidence.filter((ev) => `${ev.title} ${ev.source}`.toLowerCase().includes(cityToken))
      : [];

  let regionalPct = 0;
  let regionalAmount = 0;
  let regionalRationale =
    lang === 'en'
      ? `No local price listings were found specifically in ${city}, so the regional adjustment is set to ${formatRpEngine(0)} (does not change the price).`
      : `Belum ada data harga khusus di wilayah ${city}, jadi angka wilayah dibuat ${formatRpEngine(0)} (tidak mengubah harga).`;

  if (pihpsInfo) {
    regionalPct = 0;
    regionalAmount = 0;
    regionalRationale = pihpsInfo.usedNationalFallback
      ? lang === 'en'
        ? `${pihpsInfo.provinceName} did not report this commodity to PIHPS, Bank Indonesia on ${pihpsInfo.observedOn}, so the official PIHPS national average is used directly.`
        : `${pihpsInfo.provinceName} belum melaporkan harga komoditas ini di PIHPS, Bank Indonesia pada ${pihpsInfo.observedOn}, jadi dipakai harga rata-rata nasional PIHPS.`
      : lang === 'en'
        ? `Using official PIHPS, Bank Indonesia price data directly for ${pihpsInfo.provinceName} (${pihpsInfo.observedOn}), so the local regional price level is already built into the baseline.`
        : `Memakai harga resmi PIHPS, Bank Indonesia khusus Provinsi ${pihpsInfo.provinceName} (${pihpsInfo.observedOn}), jadi perbedaan harga wilayah sudah masuk langsung ke harga acuan.`;
  } else if (localEvidence.length > 0 && baseMedian > 0) {
    const localMed = weightedPercentile(
      localEvidence.map((e) => ({ price: e.price, weight: 1 })),
      0.5,
    );
    const rawPct = Math.round(((localMed - baseMedian) / baseMedian) * 1000) / 10;
    regionalPct = Math.max(-25, Math.min(25, rawPct));
    regionalAmount = roundRupiahStep(Math.abs(baseMedian * (regionalPct / 100))) * Math.sign(regionalPct);
    if (lang === 'en') {
      const directionEn =
        regionalPct > 0 ? 'higher than' : regionalPct < 0 ? 'lower than' : 'equal to';
      regionalRationale = `Found ${localEvidence.length} local price${localEvidence.length === 1 ? '' : 's'} in ${city} with a middle market price of ${formatRpEngine(localMed)} (${directionEn} the national average).`;
    } else {
      const direction =
        regionalPct > 0 ? 'lebih tinggi' : regionalPct < 0 ? 'lebih rendah' : 'sama';
      regionalRationale = `Ditemukan ${localEvidence.length} harga lokal di ${city} dengan harga tengah pasar ${formatRpEngine(localMed)} (${direction} dibanding harga nasional).`;
    }
  }

  const regionalScopeNote = pihpsInfo
    ? pihpsInfo.usedNationalFallback
      ? lang === 'en'
        ? `PIHPS, Bank Indonesia did not have a latest provincial report for ${pihpsInfo.provinceName} on ${pihpsInfo.observedOn}, so this uses the official PIHPS national average.`
        : `Provinsi ${pihpsInfo.provinceName} belum melapor di PIHPS, Bank Indonesia pada ${pihpsInfo.observedOn}, jadi memakai harga rata-rata nasional PIHPS.`
      : lang === 'en'
        ? `Official PIHPS, Bank Indonesia provincial benchmark for ${pihpsInfo.provinceName} (${pihpsInfo.market === 'tradisional' ? 'traditional market' : 'modern retail'}, ${pihpsInfo.observedOn}).`
        : `Harga acuan resmi PIHPS, Bank Indonesia untuk ${pihpsInfo.provinceName} (${pihpsInfo.market === 'tradisional' ? 'pasar tradisional' : 'pasar modern'}, tanggal ${pihpsInfo.observedOn}).`
    : validPriceSourceCount > 0 && localEvidence.length === 0 && city.trim().length > 0
      ? lang === 'en'
        ? `Using national online store prices because no listings specifically in ${city} were found.`
        : `Memakai harga toko online nasional karena belum ada iklan khusus di ${city}.`
      : '';

  // Step 3: Condition Adjustment (identical across ID and EN)
  const textDefaultCond = defaultConditionAdjustmentFromText(declaredCondition, lang);
  const rawCondPct = photoInspected
    ? Math.max(-60, Math.min(10, Math.round(visualConditionAdjustmentPct)))
    : textDefaultCond.adjustmentPct;
  const lowerCond = declaredCondition.toLowerCase();
  const isNewDeclared =
    !lowerCond.includes('bekas') &&
    !lowerCond.includes('second') &&
    !lowerCond.includes('seken') &&
    !lowerCond.includes('seperti baru') &&
    !lowerCond.includes('used') &&
    !lowerCond.includes('like new') &&
    !lowerCond.includes('normal wear') &&
    !lowerCond.includes('with defects') &&
    !lowerCond.includes('display') &&
    !lowerCond.includes('tanpa segel') &&
    !lowerCond.includes('open box') &&
    (lowerCond.includes('baru') ||
      lowerCond.includes('bnib') ||
      lowerCond.includes('new') ||
      lowerCond.includes('sealed'));
  let conditionAdjustmentPct =
    pihpsInfo || (!photoInspected && isNewDeclared) ? 0 : rawCondPct;
  // Avoid double-discounting used items when the weighted market baseline already comes mostly from used listings
  if (!pihpsInfo && !photoInspected && !isNewDeclared && cleanPoints.length > 0 && usedWeightShare >= 0.5) {
    if (
      lowerCond.includes('minus') ||
      lowerCond.includes('rusak') ||
      lowerCond.includes('cacat') ||
      lowerCond.includes('defect') ||
      lowerCond.includes('flaw')
    ) {
      conditionAdjustmentPct = -15;
    } else if (
      lowerCond.includes('mulus') ||
      lowerCond.includes('seperti baru') ||
      lowerCond.includes('like new') ||
      lowerCond.includes('mint')
    ) {
      conditionAdjustmentPct = 3;
    } else {
      conditionAdjustmentPct = 0;
    }
  }
  const conditionImpactAmount =
    baseMedian > 0 && conditionAdjustmentPct !== 0
      ? roundRupiahStep(Math.abs(baseMedian * (conditionAdjustmentPct / 100))) *
        Math.sign(conditionAdjustmentPct)
      : 0;

  const provenanceSuffix =
    photoSource === 'camera'
      ? lang === 'en'
        ? 'Your Photo'
        : 'Foto Sendiri'
      : photoSource === 'gallery'
        ? lang === 'en'
          ? 'Seller Photo'
          : 'Foto Penjual'
        : '';

  const useVisualText =
    photoInspected &&
    !(lang === 'en' && isLikelyIndonesianProse(`${visualConditionGrade} ${visualConditionFindings}`));

  const baseGrade = (useVisualText ? visualConditionGrade : textDefaultCond.grade)
    .replace(/\s*·\s*(Foto Sendiri|Foto Penjual|Your Photo|Seller Photo)$/i, '')
    .trim();
  const conditionGrade = provenanceSuffix
    ? `${baseGrade.slice(0, 24)} · ${provenanceSuffix}`.slice(0, 40)
    : baseGrade.slice(0, 40);

  const conditionDisplayLabel =
    lang === 'en'
      ? declaredCondition === 'Baru Tersegel'
        ? 'Brand New Sealed'
        : declaredCondition === 'Baru Tanpa Segel / Display'
          ? 'New Open Box / Display'
          : declaredCondition === 'Bekas Mulus (Seperti Baru)'
            ? 'Used - Like New'
            : declaredCondition === 'Bekas Pemakaian Normal'
              ? 'Used - Normal Wear'
              : declaredCondition === 'Bekas Ada Minus Fisik / Fungsi'
                ? 'Used - With Defects'
                : declaredCondition
      : declaredCondition;

  const alignedTextFindings = (() => {
    if (isNewDeclared) return textDefaultCond.findings;
    if (conditionAdjustmentPct === 0) {
      return lang === 'en'
        ? `Condition is based on your text description (${conditionDisplayLabel}). No extra deduction (0%) is applied because the market baseline already comes from used listings. Upload a photo of the actual item for a closer physical check.`
        : `Kondisi dinilai dari keterangan teks (${declaredCondition}). Tidak ada potongan tambahan (0%) karena patokan harga pasar sudah berasal dari iklan barang bekas. Unggah foto barang langsung untuk pengecekan fisik lebih teliti.`;
    }
    if (conditionAdjustmentPct > 0) {
      return lang === 'en'
        ? `Condition is based on your text description (${conditionDisplayLabel}), adding +${conditionAdjustmentPct}% compared with typical used listings. Upload a photo of the actual item for a closer physical check.`
        : `Kondisi dinilai dari keterangan teks (${declaredCondition}), menambah +${conditionAdjustmentPct}% dibanding rata-rata barang bekas biasa. Unggah foto barang langsung untuk pengecekan fisik lebih teliti.`;
    }
    return lang === 'en'
      ? `Condition is based on your text description (${conditionDisplayLabel}), applying a ${Math.abs(conditionAdjustmentPct)}% deduction. Upload a photo of the actual item for a closer physical check.`
      : `Kondisi dinilai dari keterangan teks (${declaredCondition}), dengan potongan wajar ${Math.abs(conditionAdjustmentPct)}%. Unggah foto barang langsung untuk pengecekan fisik lebih teliti.`;
  })();

  const conditionFindingsBase =
    useVisualText && visualConditionFindings.trim()
      ? visualConditionFindings.trim()
      : alignedTextFindings;
  const provenanceNote =
    photoSource === 'camera'
      ? lang === 'en'
        ? 'Photo source: taken directly with your own camera (higher trust).'
        : 'Sumber foto: diambil langsung dari kamera Anda sendiri (lebih bisa dipercaya).'
      : photoSource === 'gallery'
        ? lang === 'en'
          ? 'Photo source: uploaded from gallery (treated as seller photo; still inspect the item in person).'
          : 'Sumber foto: diunggah dari galeri (dianggap foto dari penjual, tetap perlu cek barang langsung).'
        : '';
  const conditionFindings = `${conditionFindingsBase}${provenanceNote ? ` ${provenanceNote}` : ''}`.slice(0, 700);

  let conditionMixNote = '';
  if (validWebListings.length > 0 && !pihpsInfo) {
    const buildMixParts = (isEn: boolean): string => {
      const parts: string[] = [];
      if (usedListingCount > 0) {
        parts.push(
          isEn
            ? `${usedListingCount} used`
            : `${usedListingCount} iklan bekas`,
        );
      }
      if (newListingCount > 0) {
        parts.push(
          isEn
            ? `${newListingCount} brand-new`
            : `${newListingCount} iklan baru`,
        );
      }
      if (unknownListingCount > 0) {
        parts.push(
          isEn
            ? `${unknownListingCount} with unspecified condition`
            : `${unknownListingCount} iklan tanpa keterangan kondisi`,
        );
      }
      if (parts.length <= 1) return parts[0] || '';
      if (parts.length === 2) return isEn ? `${parts[0]} and ${parts[1]}` : `${parts[0]} dan ${parts[1]}`;
      return isEn
        ? `${parts[0]}, ${parts[1]}, and ${parts[2]}`
        : `${parts[0]}, ${parts[1]}, dan ${parts[2]}`;
    };

    const nonZeroBuckets =
      (usedListingCount > 0 ? 1 : 0) +
      (newListingCount > 0 ? 1 : 0) +
      (unknownListingCount > 0 ? 1 : 0);

    if (!isNewDeclared) {
      if (usedListingCount > 0 && nonZeroBuckets >= 2) {
        conditionMixNote =
          lang === 'en'
            ? `Sources include ${buildMixParts(true)} (${validWebListings.length} total). Used listings carry more weight so the range stays close to real used prices.`
            : `Sumber terdiri dari ${buildMixParts(false)} (total ${validWebListings.length}). Iklan bekas diberi bobot lebih besar agar kisaran tetap dekat dengan harga bekas nyata.`;
      } else if (usedListingCount === 0 && newListingCount > 0 && unknownListingCount > 0) {
        conditionMixNote =
          lang === 'en'
            ? `Used listings were scarce online, so this fair used range starts from ${buildMixParts(true)} (${validWebListings.length} total) with a ${Math.abs(conditionAdjustmentPct)}% used-condition deduction.`
            : `Iklan bekas masih jarang ditemukan, jadi kisaran bekas ini mulai dari ${buildMixParts(false)} (total ${validWebListings.length}) lalu dipotong ${Math.abs(conditionAdjustmentPct)}% sesuai kondisi bekas.`;
      } else if (usedListingCount === 0 && newListingCount > 0) {
        conditionMixNote =
          lang === 'en'
            ? `Used listings were scarce online, so this fair used range starts from ${newListingCount} brand-new store price${newListingCount === 1 ? '' : 's'} with a ${Math.abs(conditionAdjustmentPct)}% used-condition deduction.`
            : `Iklan bekas masih jarang ditemukan, jadi kisaran bekas ini mulai dari ${newListingCount} harga baru di toko online lalu dipotong ${Math.abs(conditionAdjustmentPct)}% sesuai kondisi bekas.`;
      } else if (usedListingCount === 0 && unknownListingCount > 0 && conditionAdjustmentPct < 0) {
        conditionMixNote =
          lang === 'en'
            ? `All ${unknownListingCount} online listings did not state whether the item is new or used, so a ${Math.abs(conditionAdjustmentPct)}% used-condition deduction is applied.`
            : `Semua ${unknownListingCount} iklan tidak mencantumkan kondisi baru atau bekas, jadi diterapkan potongan kondisi bekas ${Math.abs(conditionAdjustmentPct)}%.`;
      }
    } else if (usedListingCount > 0 && nonZeroBuckets >= 2) {
      conditionMixNote =
        lang === 'en'
          ? `Sources include ${buildMixParts(true)} (${validWebListings.length} total). Brand-new listings carry more weight for your brand-new check.`
          : `Sumber terdiri dari ${buildMixParts(false)} (total ${validWebListings.length}). Iklan baru diberi bobot lebih besar untuk cek barang baru Anda.`;
    }
  }

  const conditionDirectionText =
    lang === 'en'
      ? conditionAdjustmentPct < 0
        ? `Lowers the fair price by ${Math.abs(conditionAdjustmentPct)}% (${formatRpEngine(conditionImpactAmount)}) based on condition "${conditionDisplayLabel}".`
        : conditionAdjustmentPct > 0
          ? `Adds +${conditionAdjustmentPct}% (+${formatRpEngine(conditionImpactAmount)}) to the fair price because the condition is better than typical listings.`
          : `Condition "${conditionDisplayLabel}" matches most online store listings, so it does not change the price.`
      : conditionAdjustmentPct < 0
        ? `Mengurangi harga wajar sebesar ${Math.abs(conditionAdjustmentPct)}% (${formatRpEngine(conditionImpactAmount)}) sesuai kondisi "${declaredCondition}".`
        : conditionAdjustmentPct > 0
          ? `Menambah harga wajar sebesar +${conditionAdjustmentPct}% (+${formatRpEngine(conditionImpactAmount)}) karena kondisi lebih bagus dari rata-rata barang serupa.`
          : `Kondisi "${declaredCondition}" sama dengan kebanyakan iklan barang di toko online, jadi tidak mengubah harga.`;

  // Step 4: Seller Claim / Reason Check
  let claimPct = 0;
  let claimAmount = 0;
  let claimRationale =
    lang === 'en'
      ? 'No specific seller reason was provided, so it does not change the price.'
      : 'Tidak ada alasan khusus penjual yang dicantumkan, jadi tidak mengubah harga.';

  if (sellerReason.trim()) {
    const cleanReasonNote =
      lang === 'en'
        ? isLikelyIndonesianProse(sellerClaimReasonNote)
          ? ''
          : sellerClaimReasonNote.trim().replace(/\u2014/g, ', ')
        : sellerClaimReasonNote
            .trim()
            .replace(/\u2014/g, ', ')
            .replace(/\bmengklaim\b/gi, 'bilang')
            .replace(/\bdiklaim\b/gi, 'disebut')
            .replace(/\bklaimnya\b/gi, 'alasannya')
            .replace(/\bklaim\s+penjual\b/gi, 'alasan penjual')
            .replace(/\bklaim\b/gi, 'alasan penjual')
            .replace(/\b[a-z]*klaim[a-z]*\b/gi, 'bilang')
            .replace(/\blisting\b/gi, 'iklan toko online')
            .replace(/\bdaring\b/gi, 'online')
            .replace(/\bstruk\b/gi, 'bukti bayar')
            .replace(/\bmedian\b/gi, 'harga tengah')
            .replace(/\bs\.d\.(?=\s|$|[,;)])/gi, 'sampai');

    const reasonLower = sellerReason.toLowerCase();
    const isUnverifiedFomoExcuse =
      /(dolar|dollar|kurs|stok terakhir|tinggal 1|tinggal satu|harga naik|besok naik|butuh uang|cepat laku|promo hari ini|siapa cepat|banyak yang nawar|terakhir|last stock|price going up|exchange rate)/i.test(
        reasonLower,
      );
    const hasConcreteValueAdd =
      /(garansi resmi|garansi aktif|garansi panjang|garansi ibox|garansi sein|garansi tam|garansi sony|garansi\s+\d+\s*(bulan|tahun)|bonus|gratis pasang|free ongkir|plumbing kit|pelampung|radar|fullset resmi|official warranty|active warranty|warranty\s+\d+\s*(month|year)|free shipping|free installation|extra battery|baterai tambahan|applecare)/i.test(
        reasonLower,
      );
    const effectiveClaimAssessment =
      isUnverifiedFomoExcuse && !hasConcreteValueAdd
        ? 'unverified'
        : hasConcreteValueAdd && !isUnverifiedFomoExcuse
          ? 'justified'
          : sellerClaimAssessment;

    if (effectiveClaimAssessment === 'justified') {
      claimPct = 3;
      claimAmount = baseMedian > 0 ? roundRupiahStep(baseMedian * 0.03) : 0;
      claimRationale =
        lang === 'en'
          ? cleanReasonNote
            ? `The seller’s reason includes real added value (+3%): ${cleanReasonNote}`
            : 'The seller’s reason includes real added value (accessories or official warranty), adding +3% to the fair price.'
          : cleanReasonNote
            ? `Alasan penjual disertai nilai tambah nyata (+3%): ${cleanReasonNote}`
            : 'Alasan penjual disertai nilai tambah nyata (kelengkapan atau garansi resmi), menambah harga wajar +3%.';
    } else if (effectiveClaimAssessment === 'unverified') {
      claimPct = 0;
      claimAmount = 0;
      claimRationale =
        lang === 'en'
          ? cleanReasonNote
            ? `The seller’s reason is not backed by current market prices, so it does not change the price: ${cleanReasonNote}`
            : 'The seller’s reason is not supported by online store price evidence, so it does not change the price.'
          : cleanReasonNote
            ? `Alasan penjual belum terbukti di harga pasar saat ini, jadi tidak mengubah harga: ${cleanReasonNote}`
            : 'Alasan penjual tidak didukung bukti kenaikan harga di toko online, jadi tidak mengubah harga.';
    } else {
      claimPct = 0;
      claimAmount = 0;
      claimRationale =
        lang === 'en'
          ? cleanReasonNote
            ? `The seller’s reason is neutral and does not change the price: ${cleanReasonNote}`
            : 'The seller’s reason is noted as context for bargaining and does not change the price.'
          : cleanReasonNote
            ? `Alasan penjual bersifat netral dan tidak mengubah harga: ${cleanReasonNote}`
            : 'Alasan penjual dicatat sebagai bahan pertimbangan saat menawar, jadi tidak mengubah harga.';
    }
  }

  // Step 5: Verified Receipt Factor
  let receiptPct = 0;
  let receiptAmount = 0;
  let receiptRationale =
    lang === 'en'
      ? 'Payment receipts are optional. No receipts were found for this item, which does not lower confidence and does not change the price.'
      : 'Bukti bayar bersifat opsional. Belum ada bukti bayar untuk barang ini, tidak mengurangi nilai keyakinan dan tidak mengubah harga.';

  if (verifiedReceiptCount > 0 && baseMedian > 0) {
    const recMed = weightedPercentile(
      verifiedReceipts.map((r) => ({ price: r.price, weight: r.isSignedReceipt ? 2 : 1 })),
      0.5,
    );
    const webMed =
      validWebListings.length > 0
        ? weightedPercentile(
            validWebListings.map((w) => ({ price: w.price, weight: 1 })),
            0.5,
          )
        : baseMedian;
    if (webMed > 0) {
      const diffPct = Math.round(((recMed - webMed) / webMed) * 1000) / 10;
      receiptPct = Math.max(-40, Math.min(40, diffPct));
      receiptAmount = roundRupiahStep(Math.abs(webMed * (receiptPct / 100))) * Math.sign(receiptPct);
    }
    receiptRationale =
      lang === 'en'
        ? `${verifiedReceiptCount} verified payment receipt${verifiedReceiptCount === 1 ? '' : 's'} with a middle market price of ${formatRpEngine(recMed)} were included to strengthen the fair price calculation.`
        : `${verifiedReceiptCount} bukti bayar (nota) asli dengan harga tengah pasar ${formatRpEngine(recMed)} ikut dipakai untuk memperkuat hitungan harga wajar.`;
  }

  // Step 6: Compute Final Fair Band cleanly & deterministically
  const netAdjustmentPct = Math.max(-60, Math.min(35, regionalPct + conditionAdjustmentPct + claimPct));
  const multiplier = cleanPoints.length > 0 || pihpsInfo ? 1 + netAdjustmentPct / 100 : 1;

  let fairMin = pihpsInfo
    ? Math.max(50, Math.round((baseMin * multiplier) / 50) * 50)
    : Math.max(0, roundRupiahStep(baseMin * multiplier));
  const fairMedian = pihpsInfo
    ? Math.max(fairMin, Math.round(baseMedian * multiplier))
    : Math.max(fairMin, roundRupiahStep(baseMedian * multiplier));
  let fairMax = pihpsInfo
    ? Math.max(fairMedian + 50, Math.round((baseMax * multiplier) / 50) * 50)
    : Math.max(fairMedian, roundRupiahStep(baseMax * multiplier));

  if (fairMedian > 0 && !pihpsInfo) {
    if (cleanPoints.length > 0 && cleanPoints.length <= 3) {
      fairMin = Math.min(fairMin, roundRupiahStep(fairMedian * 0.9));
      fairMax = Math.max(fairMax, roundRupiahStep(fairMedian * 1.1));
    }
    if (fairMin >= fairMedian) {
      fairMin = roundRupiahStep(fairMedian * 0.9);
    }
    if (fairMax <= fairMedian) {
      fairMax = roundRupiahStep(Math.max(baseMax, fairMedian * 1.1));
    }
  }

  // Step 7: Factor Table in plain language
  const supplyRationale = pihpsInfo
    ? lang === 'en'
      ? `Staple food benchmark tracked daily by PIHPS, Bank Indonesia (${pihpsInfo.observedOn}), so no scarcity markup is added.`
      : `Bahan pangan pokok dipantau rutin oleh PIHPS, Bank Indonesia (${pihpsInfo.observedOn}), jadi tidak ada tambahan biaya barang langka.`
    : lang === 'en'
      ? validWebListings.length >= 4
        ? `This item is easy to find (${validWebListings.length} online store listings), so there is no scarcity markup.`
        : validWebListings.length > 0
          ? `Only ${validWebListings.length} online store listing${validWebListings.length === 1 ? ' was' : 's were'} found. No artificial scarcity markup is added, and this limited sample is reflected in the confidence score.`
          : 'Online store listing data is limited, so no scarcity markup is added.'
      : validWebListings.length >= 4
        ? `Barang ini mudah ditemukan (${validWebListings.length} iklan barang di toko online), jadi tidak ada tambahan biaya barang langka.`
        : validWebListings.length > 0
          ? `Baru ditemukan ${validWebListings.length} iklan barang di toko online. Tidak ada tambahan harga langka buatan, dan keterbatasan ini sudah dicatat di tingkat keyakinan.`
          : 'Data iklan barang di toko online masih terbatas, jadi tidak ada tambahan harga barang langka.';

  const receiptWeight = verifiedReceiptCount > 0 ? 15 : 0;
  const regionalWeight = localEvidence.length > 0 || (pihpsInfo && !pihpsInfo.usedNationalFallback) ? 15 : 10;
  const conditionWeight = 15;
  const claimWeight = 10;
  const supplyWeight = 10;
  const baseMarketWeight =
    100 - (receiptWeight + regionalWeight + conditionWeight + claimWeight + supplyWeight);

  const pihpsGradeSuffixEn = pihpsInfo?.gradeNoteEn ? ` ${pihpsInfo.gradeNoteEn}` : '';
  const pihpsGradeSuffixId = pihpsInfo?.gradeNoteId ? ` ${pihpsInfo.gradeNoteId}` : '';

  const factors: FactorBreakdown[] = [
    {
      name: pihpsInfo
        ? lang === 'en'
          ? 'Official PIHPS Benchmark'
          : 'Harga Acuan Resmi PIHPS'
        : lang === 'en'
          ? 'Online store prices'
          : 'Harga di toko online',
      impactAmount: 0,
      impactPct: 0,
      weightPct: baseMarketWeight,
      rationale: pihpsInfo
        ? lang === 'en'
          ? `Official starting baseline from PIHPS, Bank Indonesia (${pihpsInfo.commodityNameEn}, ${pihpsInfo.usedNationalFallback ? 'national average' : pihpsInfo.provinceName}, ${pihpsInfo.market === 'tradisional' ? 'traditional market' : 'modern retail'}, ${pihpsInfo.observedOn}): ${formatRpEngine(baseMedian)} (fair band ${formatRpEngine(baseMin)} to ${formatRpEngine(baseMax)}).${pihpsGradeSuffixEn} Shown as ${formatRpEngine(0)} because it is the starting point.`
          : `Patokan awal resmi dari PIHPS, Bank Indonesia (${pihpsInfo.commodityNameId}, ${pihpsInfo.usedNationalFallback ? 'rata-rata nasional' : pihpsInfo.provinceName}, ${pihpsInfo.market === 'tradisional' ? 'pasar tradisional' : 'pasar modern'}, tanggal ${pihpsInfo.observedOn}): ${formatRpEngine(baseMedian)} (kisaran wajar ${formatRpEngine(baseMin)} sampai ${formatRpEngine(baseMax)}).${pihpsGradeSuffixId} Nilainya ${formatRpEngine(0)} karena menjadi titik mulai hitungan.`
        : lang === 'en'
          ? validWebListings.length > 0
            ? `This is the starting baseline from ${validWebListings.length} online store listing${validWebListings.length === 1 ? '' : 's'} (middle market price ${formatRpEngine(baseMedian)}, fair range ${formatRpEngine(baseMin)} to ${formatRpEngine(baseMax)}). Shown as ${formatRpEngine(0)} because it is the starting point of the calculation.`
            : 'No verifiable online store prices were found yet. Any model estimate is not backed by evidence.'
          : validWebListings.length > 0
            ? `Ini patokan awal dari ${validWebListings.length} iklan barang di toko online (harga tengah pasar ${formatRpEngine(baseMedian)}, kisaran ${formatRpEngine(baseMin)} sampai ${formatRpEngine(baseMax)}). Nilainya ${formatRpEngine(0)} karena menjadi titik mulai hitungan.`
            : 'Belum ada harga di toko online yang bisa dicek. Angka perkiraan model belum didukung bukti.',
    },
    {
      name: lang === 'en' ? 'Prices from verified receipts' : 'Harga dari bukti bayar asli',
      impactAmount: receiptAmount,
      impactPct: receiptPct,
      weightPct: receiptWeight,
      rationale: receiptRationale,
    },
    {
      name:
        lang === 'en'
          ? `Regional price difference in ${city}`
          : `Perbedaan harga di wilayah ${city}`,
      impactAmount: regionalAmount,
      impactPct: regionalPct,
      weightPct: regionalWeight,
      rationale: regionalRationale,
    },
    {
      name:
        lang === 'en'
          ? 'Physical condition & included accessories'
          : 'Kondisi fisik & kelengkapan barang',
      impactAmount: conditionImpactAmount,
      impactPct: conditionAdjustmentPct,
      weightPct: conditionWeight,
      rationale: pihpsInfo
        ? lang === 'en'
          ? 'Fresh staple food benchmark from PIHPS, Bank Indonesia already reflects standard market quality, so no used-goods deduction (0%) is applied.'
          : 'Acuan bahan pangan resmi PIHPS, Bank Indonesia sudah mencerminkan kualitas standar pasar, jadi tidak ada potongan kondisi bekas (0%).'
        : conditionDirectionText,
    },
    {
      name: lang === 'en' ? 'Seller’s reason or pitch' : 'Alasan/omongan penjual',
      impactAmount: claimAmount,
      impactPct: claimPct,
      weightPct: claimWeight,
      rationale: claimRationale,
    },
    {
      name:
        lang === 'en'
          ? 'How easy it is to find on the market'
          : 'Banyak sedikitnya barang di pasaran',
      impactAmount: 0,
      impactPct: 0,
      weightPct: supplyWeight,
      rationale: supplyRationale,
    },
  ];

  // Step 8: Transparent Deterministic Confidence Breakdown
  const hasVerifiedPrices = validPriceSourceCount > 0 || Boolean(pihpsInfo);
  const confidenceBreakdown = computeConfidenceBreakdown({
    lang,
    validWebListings,
    verifiedReceiptCount,
    askingPrice,
    fairMin: hasVerifiedPrices ? fairMin : 0,
    fairMax: hasVerifiedPrices ? fairMax : 0,
    todayIso,
    pihpsInfo,
  });
  const confidenceScore = confidenceBreakdown.totalScore;
  const confidenceExplanation = confidenceBreakdown.summaryLine.slice(0, 700);

  // Step 9: Deterministic Verdict Code, Range-Edge Flag & Scam Alert
  const verdictCode = computeDeterministicVerdictCode(mode, askingPrice, fairMin, fairMedian, fairMax);
  const scamAlert =
    verdictCode === 'fair'
      ? { isScamRisk: false, headline: '', explanation: '', verificationSteps: [] }
      : evaluateScamAlert(mode, askingPrice, fairMin, fairMedian, lang, verdictCode, hasVerifiedPrices);
  const devPct = fairMedian > 0 ? computeDeviationPct(askingPrice, fairMedian) : null;

  let verdictEdgeCode: 'upper_edge' | 'lower_edge' | null = null;
  if (
    verdictCode === 'fair' &&
    askingPrice > 0 &&
    fairMin > 0 &&
    fairMax > 0 &&
    !pihpsInfo &&
    hasVerifiedPrices
  ) {
    if (askingPrice >= fairMax * 0.95 || (devPct !== null && devPct >= 20)) {
      verdictEdgeCode = 'upper_edge';
    } else if (askingPrice <= fairMin * 1.05 || (devPct !== null && devPct <= -20)) {
      verdictEdgeCode = 'lower_edge';
    }
  }

  // Step 10: Plain-language Verdict Summary & Pricing Method Note
  const pricingMethodNote = pihpsInfo
    ? lang === 'en'
      ? `Official PIHPS, Bank Indonesia benchmark (${pihpsInfo.commodityNameEn}, ${pihpsInfo.usedNationalFallback ? 'national average' : pihpsInfo.provinceName}, ${pihpsInfo.observedOn})${pihpsInfo.gradeNoteEn ? `. ${pihpsInfo.gradeNoteEn}` : '.'}`
      : `Acuan resmi PIHPS, Bank Indonesia (${pihpsInfo.commodityNameId}, ${pihpsInfo.usedNationalFallback ? 'rata-rata nasional' : pihpsInfo.provinceName}, tanggal ${pihpsInfo.observedOn})${pihpsInfo.gradeNoteId ? `. ${pihpsInfo.gradeNoteId}` : '.'}`
    : validPriceSourceCount > 0
      ? lang === 'en'
        ? `Middle market price from ${validPriceSourceCount} online store listing${validPriceSourceCount === 1 ? '' : 's'}${netAdjustmentPct !== 0 ? `, adjusted ${netAdjustmentPct > 0 ? `+${netAdjustmentPct}%` : `${netAdjustmentPct}%`} for condition and factors` : hasNonUniformWeights ? ', giving more weight to listings that match your condition or are newer' : ''}.`
        : `Harga tengah pasar dari ${validPriceSourceCount} iklan toko online${netAdjustmentPct !== 0 ? `, disesuaikan ${netAdjustmentPct > 0 ? `+${netAdjustmentPct}%` : `${netAdjustmentPct}%`} sesuai kondisi dan faktor` : hasNonUniformWeights ? ', dengan bobot lebih besar untuk iklan yang kondisinya sama atau datanya lebih baru' : ''}.`
      : '';

  const pihpsSourceLabelEn = pihpsInfo
    ? `official PIHPS, Bank Indonesia data (${pihpsInfo.usedNationalFallback ? 'national average' : pihpsInfo.provinceName}, ${pihpsInfo.observedOn})`
    : '';
  const pihpsSourceLabelId = pihpsInfo
    ? `data resmi PIHPS, Bank Indonesia (${pihpsInfo.usedNationalFallback ? 'rata-rata nasional' : pihpsInfo.provinceName}, tanggal ${pihpsInfo.observedOn})`
    : '';

  let verdictSummary = '';
  if (lang === 'en') {
    if (!hasVerifiedPrices && scamAlert.isScamRisk) {
      const absPctEn = devPct !== null ? Math.abs(devPct).toFixed(1) : '40+';
      verdictSummary = `${SCAM_ALERT_HEADLINE_EN} The asking price of ${formatRpEngine(askingPrice)} is ${absPctEn}% below the estimated middle price (${formatRpEngine(fairMedian)}), with an estimated range of ${formatRpEngine(fairMin)} to ${formatRpEngine(fairMax)} (model estimate without verified online store links yet). Do not pay a down payment or send a direct bank transfer; check the seller, prefer COD (meetup), and ask for fresh photos and proof first.`;
    } else if (!hasVerifiedPrices) {
      verdictSummary =
        fairMin > 0 && fairMax > 0
          ? `No verifiable prices were found for ${itemName} yet, so this result cannot be trusted yet. The ${formatRpEngine(fairMin)} to ${formatRpEngine(fairMax)} range is only a model estimate without evidence.`
          : `No verifiable prices were found for ${itemName} yet, so this result cannot be trusted yet. Try entering a more specific item name or checking online stores directly.`;
    } else if (scamAlert.isScamRisk) {
      const absPctEn = devPct !== null ? Math.abs(devPct).toFixed(1) : '40+';
      verdictSummary = `${SCAM_ALERT_HEADLINE_EN} The asking price of ${formatRpEngine(askingPrice)} is ${absPctEn}% below the middle market price (${formatRpEngine(fairMedian)}) with a fair price range of ${formatRpEngine(fairMin)} to ${formatRpEngine(fairMax)}. Do not pay a down payment or send a direct bank transfer; check the seller, prefer COD (meetup), and ask for fresh photos and proof first.`;
    } else if (pihpsInfo && mode === 'buyer' && askingPrice > 0 && devPct !== null) {
      const absPctEn = Math.abs(devPct).toFixed(1);
      const staleNoteEn = pihpsInfo.isStaleOver10Days
        ? ` Note: the latest PIHPS record is from ${pihpsInfo.observedOn} (${pihpsInfo.dataAgeDays} days ago).`
        : '';
      if (verdictCode === 'overpriced') {
        verdictSummary = `The asking price of ${formatRpEngine(askingPrice)} is ${absPctEn}% above the ${pihpsSourceLabelEn} benchmark of ${formatRpEngine(fairMedian)} (fair band ${formatRpEngine(fairMin)} to ${formatRpEngine(fairMax)}). You have room to bargain closer to the official local price.${staleNoteEn}`;
      } else if (verdictCode === 'underpriced') {
        verdictSummary = `The asking price of ${formatRpEngine(askingPrice)} is ${absPctEn}% below the ${pihpsSourceLabelEn} benchmark of ${formatRpEngine(fairMedian)} (fair band ${formatRpEngine(fairMin)} to ${formatRpEngine(fairMax)}). This is a good price, just check freshness and net weight directly on the scale.${staleNoteEn}`;
      } else {
        verdictSummary = `The asking price of ${formatRpEngine(askingPrice)} is right in line with the ${pihpsSourceLabelEn} benchmark of ${formatRpEngine(fairMedian)} (fair band ${formatRpEngine(fairMin)} to ${formatRpEngine(fairMax)}). Check freshness and scale weight before paying.${staleNoteEn}`;
      }
    } else if (mode === 'seller') {
      verdictSummary =
        askingPrice > 0
          ? `The fair selling price range for ${itemName} is ${formatRpEngine(fairMin)} to ${formatRpEngine(fairMax)} (middle market price ${formatRpEngine(fairMedian)}) based on ${pihpsInfo ? pihpsSourceLabelEn : `${validPriceSourceCount} price${validPriceSourceCount === 1 ? '' : 's'} found`}. Your planned price (${formatRpEngine(askingPrice)}) is ${verdictCode === 'overpriced' ? 'above market price' : verdictCode === 'underpriced' ? 'below market price' : 'within the fair range'}.`
          : `The recommended selling price range for ${itemName} is ${formatRpEngine(fairMin)} to ${formatRpEngine(fairMax)} with a middle market price of ${formatRpEngine(fairMedian)} based on ${pihpsInfo ? pihpsSourceLabelEn : `${validPriceSourceCount} price${validPriceSourceCount === 1 ? '' : 's'} found`}.`;
    } else if (askingPrice > 0 && devPct !== null) {
      const absPctEn = Math.abs(devPct).toFixed(1);
      if (verdictCode === 'overpriced') {
        verdictSummary = `The asking price of ${formatRpEngine(askingPrice)} is above the fair price range (${formatRpEngine(fairMin)} to ${formatRpEngine(fairMax)}), sitting ${absPctEn}% higher than the middle market price of ${formatRpEngine(fairMedian)} across ${validPriceSourceCount} price${validPriceSourceCount === 1 ? '' : 's'} found. You have solid room to bargain down.`;
      } else if (verdictCode === 'underpriced') {
        verdictSummary = `The asking price of ${formatRpEngine(askingPrice)} is below the fair price range (${formatRpEngine(fairMin)} to ${formatRpEngine(fairMax)}), sitting ${absPctEn}% lower than the middle market price of ${formatRpEngine(fairMedian)} across ${validPriceSourceCount} price${validPriceSourceCount === 1 ? '' : 's'} found. Make sure the physical condition and included items match before paying.`;
      } else if (verdictEdgeCode === 'upper_edge') {
        verdictSummary = `The asking price of ${formatRpEngine(askingPrice)} is still within the fair range (${formatRpEngine(fairMin)} to ${formatRpEngine(fairMax)}), but sits right at the upper edge (+${absPctEn}% above the middle market price of ${formatRpEngine(fairMedian)} across ${validPriceSourceCount} price${validPriceSourceCount === 1 ? '' : 's'} found). You have solid room to negotiate closer to the middle price.`;
      } else if (verdictEdgeCode === 'lower_edge') {
        verdictSummary = `The asking price of ${formatRpEngine(askingPrice)} is within the fair range (${formatRpEngine(fairMin)} to ${formatRpEngine(fairMax)}), sitting near the lower edge (${absPctEn}% below the middle market price of ${formatRpEngine(fairMedian)} across ${validPriceSourceCount} price${validPriceSourceCount === 1 ? '' : 's'} found). Double-check physical condition and included items before paying.`;
      } else {
        verdictSummary = `The asking price of ${formatRpEngine(askingPrice)} is within the fair price range (${formatRpEngine(fairMin)} to ${formatRpEngine(fairMax)}, middle market price ${formatRpEngine(fairMedian)}) across ${validPriceSourceCount} price${validPriceSourceCount === 1 ? '' : 's'} found. You can still negotiate slightly below the asking price.`;
      }
    } else {
      verdictSummary = `The fair price range for ${itemName} is ${formatRpEngine(fairMin)} to ${formatRpEngine(fairMax)} with a middle market price of ${formatRpEngine(fairMedian)} across ${pihpsInfo ? pihpsSourceLabelEn : `${validPriceSourceCount} price${validPriceSourceCount === 1 ? '' : 's'} found`}.`;
    }
  } else {
    if (!hasVerifiedPrices && scamAlert.isScamRisk) {
      const absPct = devPct !== null ? Math.abs(devPct).toFixed(1).replace('.', ',') : '40+';
      verdictSummary = `${SCAM_ALERT_HEADLINE} Harga tawaran ${formatRpEngine(askingPrice)} berada ${absPct}% di bawah tengah perkiraan harga (${formatRpEngine(fairMedian)}), dengan kisaran perkiraan ${formatRpEngine(fairMin)} sampai ${formatRpEngine(fairMax)} (perkiraan model, belum ada bukti harga toko online). Jangan DP atau transfer langsung; cek penjual, utamakan ketemuan (COD), dan minta foto serta bukti tambahan dulu.`;
    } else if (!hasVerifiedPrices) {
      verdictSummary =
        fairMin > 0 && fairMax > 0
          ? `Belum ada harga yang bisa dicek untuk ${itemName}, jadi hasil ini belum bisa dipercaya. Kisaran ${formatRpEngine(fairMin)} sampai ${formatRpEngine(fairMax)} hanyalah perkiraan model dan belum ada bukti.`
          : `Belum ada harga yang bisa dicek untuk ${itemName}, jadi hasil ini belum bisa dipercaya. Coba tulis nama barang lebih lengkap atau cek langsung di toko online.`;
    } else if (scamAlert.isScamRisk) {
      const absPct = devPct !== null ? Math.abs(devPct).toFixed(1).replace('.', ',') : '40+';
      verdictSummary = `${SCAM_ALERT_HEADLINE} Harga tawaran ${formatRpEngine(askingPrice)} berada ${absPct}% di bawah harga tengah pasar (${formatRpEngine(fairMedian)}) dengan kisaran harga yang wajar ${formatRpEngine(fairMin)} sampai ${formatRpEngine(fairMax)}. Jangan DP atau transfer langsung; cek penjual, utamakan ketemuan (COD), dan minta foto serta bukti tambahan dulu.`;
    } else if (pihpsInfo && mode === 'buyer' && askingPrice > 0 && devPct !== null) {
      const absPct = Math.abs(devPct).toFixed(1).replace('.', ',');
      const staleNoteId = pihpsInfo.isStaleOver10Days
        ? ` Catatan: data terbaru PIHPS tercatat pada ${pihpsInfo.observedOn} (${pihpsInfo.dataAgeDays} hari lalu).`
        : '';
      if (verdictCode === 'overpriced') {
        verdictSummary = `Harga tawaran ${formatRpEngine(askingPrice)} berada ${absPct}% di atas harga acuan ${pihpsSourceLabelId} sebesar ${formatRpEngine(fairMedian)} (kisaran wajar ${formatRpEngine(fairMin)} sampai ${formatRpEngine(fairMax)}). Anda masih punya ruang untuk menawar mendekati harga acuan resmi.${staleNoteId}`;
      } else if (verdictCode === 'underpriced') {
        verdictSummary = `Harga tawaran ${formatRpEngine(askingPrice)} berada ${absPct}% lebih murah dari harga acuan ${pihpsSourceLabelId} sebesar ${formatRpEngine(fairMedian)} (kisaran wajar ${formatRpEngine(fairMin)} sampai ${formatRpEngine(fairMax)}). Harganya tergolong murah, tetap cek kesegaran dan timbangan langsung di tempat.${staleNoteId}`;
      } else {
        verdictSummary = `Harga tawaran ${formatRpEngine(askingPrice)} sudah pas dengan harga acuan ${pihpsSourceLabelId} sebesar ${formatRpEngine(fairMedian)} (kisaran wajar ${formatRpEngine(fairMin)} sampai ${formatRpEngine(fairMax)}). Tetap cek kesegaran dan berat timbangan sebelum membayar.${staleNoteId}`;
      }
    } else if (mode === 'seller') {
      verdictSummary =
        askingPrice > 0
          ? `Kisaran harga jual yang wajar untuk ${itemName} adalah ${formatRpEngine(fairMin)} sampai ${formatRpEngine(fairMax)} (harga tengah pasar ${formatRpEngine(fairMedian)}) dari ${pihpsInfo ? pihpsSourceLabelId : `${validPriceSourceCount} harga yang ditemukan`}. Harga rencana Anda (${formatRpEngine(askingPrice)}) tergolong ${verdictCode === 'overpriced' ? 'di atas harga pasar' : verdictCode === 'underpriced' ? 'di bawah harga pasar' : 'pas dengan harga pasar'}.`
          : `Kisaran harga jual yang disarankan untuk ${itemName} adalah ${formatRpEngine(fairMin)} sampai ${formatRpEngine(fairMax)} dengan harga tengah pasar ${formatRpEngine(fairMedian)} dari ${pihpsInfo ? pihpsSourceLabelId : `${validPriceSourceCount} harga yang ditemukan`}.`;
    } else if (askingPrice > 0 && devPct !== null) {
      const absPct = Math.abs(devPct).toFixed(1).replace('.', ',');
      if (verdictCode === 'overpriced') {
        verdictSummary = `Harga tawaran ${formatRpEngine(askingPrice)} berada di atas kisaran harga yang wajar (${formatRpEngine(fairMin)} sampai ${formatRpEngine(fairMax)}), yaitu ${absPct}% lebih tinggi dari harga tengah pasar ${formatRpEngine(fairMedian)} dari ${validPriceSourceCount} harga yang ditemukan. Masih ada ruang untuk menawar turun.`;
      } else if (verdictCode === 'underpriced') {
        verdictSummary = `Harga tawaran ${formatRpEngine(askingPrice)} berada di bawah kisaran harga yang wajar (${formatRpEngine(fairMin)} sampai ${formatRpEngine(fairMax)}), yaitu ${absPct}% lebih murah dari harga tengah pasar ${formatRpEngine(fairMedian)} dari ${validPriceSourceCount} harga yang ditemukan. Pastikan kondisi fisik dan kelengkapan barang benar-benar sesuai sebelum membeli.`;
      } else if (verdictEdgeCode === 'upper_edge') {
        verdictSummary = `Harga tawaran ${formatRpEngine(askingPrice)} masih masuk kisaran harga wajar (${formatRpEngine(fairMin)} sampai ${formatRpEngine(fairMax)}), tetapi sudah berada di ujung atas kisaran (+${absPct}% di atas harga tengah pasar ${formatRpEngine(fairMedian)} dari ${validPriceSourceCount} harga yang ditemukan). Masih ada ruang cukup lega untuk menawar turun mendekati harga tengah.`;
      } else if (verdictEdgeCode === 'lower_edge') {
        verdictSummary = `Harga tawaran ${formatRpEngine(askingPrice)} masuk dalam kisaran harga wajar (${formatRpEngine(fairMin)} sampai ${formatRpEngine(fairMax)}), berada dekat batas bawah (${absPct}% di bawah harga tengah pasar ${formatRpEngine(fairMedian)} dari ${validPriceSourceCount} harga yang ditemukan). Tetap cek fisik dan kelengkapan barang sebelum membayar.`;
      } else {
        verdictSummary = `Harga tawaran ${formatRpEngine(askingPrice)} masuk dalam kisaran harga yang wajar (${formatRpEngine(fairMin)} sampai ${formatRpEngine(fairMax)}, harga tengah pasar ${formatRpEngine(fairMedian)}) dari ${validPriceSourceCount} harga yang ditemukan. Anda tetap dapat menawar tipis di bawah harga tawaran.`;
      }
    } else {
      verdictSummary = `Kisaran harga yang wajar untuk ${itemName} adalah ${formatRpEngine(fairMin)} sampai ${formatRpEngine(fairMax)} dengan harga tengah pasar ${formatRpEngine(fairMedian)} dari ${pihpsInfo ? pihpsSourceLabelId : `${validPriceSourceCount} harga yang ditemukan`}.`;
    }
  }

  // Step 11: Deterministic Negotiation Plan & Scripts
  const negotiationPlan = buildDeterministicNegotiationPlan({
    mode,
    itemName,
    askingPrice,
    fairMin,
    fairMedian,
    fairMax,
    validSourceCount: validPriceSourceCount,
    scamAlert,
    channelChoice,
    pihpsInfo,
    lang,
  });

  return {
    fairMin,
    fairMedian,
    fairMax,
    verdictCode,
    verdictEdgeCode,
    verdictSummary: scrubProsePriceFormats(verdictSummary, inputs.currency).slice(0, 700),
    confidenceScore,
    confidenceExplanation,
    confidenceBreakdown,
    hasVerifiedPrices,
    conditionGrade,
    conditionAdjustmentPct,
    conditionFindings: scrubProsePriceFormats(conditionFindings, inputs.currency),
    factors: factors.map((f) => ({
      ...f,
      rationale: scrubProsePriceFormats(f.rationale, inputs.currency),
    })),
    negotiationPlan: {
      ...negotiationPlan,
      scripts: negotiationPlan.scripts.map((s) => ({
        ...s,
        message: scrubProsePriceFormats(s.message, inputs.currency),
      })),
    },
    scamAlert: {
      ...scamAlert,
      explanation: scrubProsePriceFormats(scamAlert.explanation, inputs.currency),
    },
    validPriceSourceCount,
    verifiedReceiptCount,
    conditionMixNote: scrubProsePriceFormats(conditionMixNote, inputs.currency),
    pricingMethodNote: scrubProsePriceFormats(pricingMethodNote, inputs.currency),
    regionalScopeNote: scrubProsePriceFormats(regionalScopeNote, inputs.currency),
  };
}
