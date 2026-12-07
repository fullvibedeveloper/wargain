import fs from 'node:fs';
import {
  canonicalizeUrlForDedup,
  isInternalSearchEngineUrl,
  isNonListingUrl,
  type RawEvidenceCandidate,
} from './pricingEngine.ts';
import { CURRENCY_META } from './format.ts';

export type AggregatorProviderName = 'apish' | 'reefapi' | 'tokopedia_gql' | 'none';
export type AggregatorMarketplace = 'tokopedia' | 'blibli' | 'lazada';

export interface RawAggregatorItem {
  title: string;
  url: string;
  price: number;
  source: string;
  platform: AggregatorMarketplace;
  provider: Exclude<AggregatorProviderName, 'none'>;
  city?: string;
  shopKey?: string;
  conditionTag?: 'new' | 'used';
}

export interface CodePricingStats {
  median: number;
  trimmedMean: number;
  min: number;
  max: number;
  countBySource: Record<string, number>;
}

export interface AggregatorSearchResult {
  providerUsed: AggregatorProviderName;
  marketplacesUsed: AggregatorMarketplace[];
  listings: RawEvidenceCandidate[];
  stats: CodePricingStats;
  rawCount: number;
  keptCount: number;
  queryCount: number;
  errors: string[];
}

export interface ProviderCreditTracker {
  apish: {
    keyConfigured: boolean;
    calls: number;
    creditsUsedReported: number | null;
    creditsRemaining: number | null;
  };
  reefapi: {
    keyConfigured: boolean;
    calls: number;
    creditsUsedReported: number | null;
    creditsRemaining: number | null;
  };
  tokopediaGql: {
    calls: number;
  };
}

const CREDITS_STATE_PATH = '/tmp/wargain-credits.json';

const creditState = {
  apishCalls: 0,
  apishCreditsUsedReported: null as number | null,
  apishCreditsRemaining: null as number | null,
  reefapiCalls: 0,
  reefapiCreditsUsedReported: null as number | null,
  reefapiCreditsRemaining: null as number | null,
  tokopediaGqlCalls: 0,
};

function loadPersistedCreditState(): void {
  try {
    if (!fs.existsSync(CREDITS_STATE_PATH)) return;
    const raw = JSON.parse(fs.readFileSync(CREDITS_STATE_PATH, 'utf8')) as Partial<typeof creditState>;
    if (typeof raw.apishCalls === 'number' && Number.isFinite(raw.apishCalls)) {
      creditState.apishCalls = raw.apishCalls;
    }
    if (typeof raw.apishCreditsUsedReported === 'number' && Number.isFinite(raw.apishCreditsUsedReported)) {
      creditState.apishCreditsUsedReported = raw.apishCreditsUsedReported;
    }
    if (typeof raw.apishCreditsRemaining === 'number' && Number.isFinite(raw.apishCreditsRemaining)) {
      creditState.apishCreditsRemaining = raw.apishCreditsRemaining;
    }
    if (typeof raw.reefapiCalls === 'number' && Number.isFinite(raw.reefapiCalls)) {
      creditState.reefapiCalls = raw.reefapiCalls;
    }
    if (typeof raw.reefapiCreditsUsedReported === 'number' && Number.isFinite(raw.reefapiCreditsUsedReported)) {
      creditState.reefapiCreditsUsedReported = raw.reefapiCreditsUsedReported;
    }
    if (typeof raw.reefapiCreditsRemaining === 'number' && Number.isFinite(raw.reefapiCreditsRemaining)) {
      creditState.reefapiCreditsRemaining = raw.reefapiCreditsRemaining;
    }
    if (typeof raw.tokopediaGqlCalls === 'number' && Number.isFinite(raw.tokopediaGqlCalls)) {
      creditState.tokopediaGqlCalls = raw.tokopediaGqlCalls;
    }
  } catch {
    // ignore corrupt/missing temp state
  }
}

function savePersistedCreditState(): void {
  try {
    fs.writeFileSync(CREDITS_STATE_PATH, JSON.stringify(creditState), 'utf8');
  } catch {
    // ignore disk write error
  }
}

loadPersistedCreditState();

function getApishKey(): string {
  const k = (
    process.env.APISH_KEY ||
    process.env.API_SH_KEY ||
    process.env.APISH_API_KEY ||
    process.env.API_SH_API_KEY ||
    ''
  ).trim();
  return k && k !== 'MY_APISH_KEY' ? k : '';
}

function getReefApiKey(): string {
  const k = (
    process.env.REEFAPI_KEY ||
    process.env.REEF_API_KEY ||
    process.env.REEFAPI_API_KEY ||
    ''
  ).trim();
  return k && k !== 'MY_REEFAPI_KEY' ? k : '';
}

export function getAggregatorStatus(): ProviderCreditTracker {
  return {
    apish: {
      keyConfigured: Boolean(getApishKey()),
      calls: creditState.apishCalls,
      creditsUsedReported: creditState.apishCreditsUsedReported,
      creditsRemaining: creditState.apishCreditsRemaining,
    },
    reefapi: {
      keyConfigured: Boolean(getReefApiKey()),
      calls: creditState.reefapiCalls,
      creditsUsedReported: creditState.reefapiCreditsUsedReported,
      creditsRemaining: creditState.reefapiCreditsRemaining,
    },
    tokopediaGql: {
      calls: creditState.tokopediaGqlCalls,
    },
  };
}

function parseHeaderNumber(resp: globalThis.Response, names: string[]): number | null {
  for (const name of names) {
    const val = resp.headers.get(name);
    if (val !== null && val.trim() !== '') {
      const n = Number(val.trim());
      if (Number.isFinite(n) && n >= 0) return n;
    }
  }
  return null;
}

function parseIdrPrice(raw: unknown, currencyHint?: string): number {
  let amount = 0;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    amount = raw;
  } else if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    const nested = obj.minPrice ?? obj.price ?? obj.number ?? obj.value ?? obj.offerPrice;
    return parseIdrPrice(nested, currencyHint);
  } else if (typeof raw === 'string') {
    const cleaned = raw.trim();
    if (!cleaned) return 0;
    const isForeign =
      currencyHint && !/^(idr|rp)$/i.test(currencyHint.trim())
        ? true
        : /^\s*(?:US\$|\$|S\$|RM|€|£|USD|SGD|MYR|EUR|GBP)/i.test(cleaned);
    if (isForeign) {
      const numStr = cleaned.replace(/[^0-9.,]/g, '');
      const normalized = numStr.includes('.') && numStr.includes(',')
        ? numStr.replace(/,/g, '')
        : numStr.replace(/,/g, '.');
      const parsed = Number(normalized);
      if (Number.isFinite(parsed) && parsed > 0) amount = parsed;
    } else {
      const digits = cleaned.replace(/,\d{1,2}$/, '').replace(/[^\d]/g, '');
      const parsed = Number(digits);
      if (Number.isFinite(parsed) && parsed > 0) amount = parsed;
    }
  }

  if (amount <= 0) return 0;

  const hint = (currencyHint || '').trim().toUpperCase();
  if (hint === 'SGD' || hint === 'S$' || (hint === '$' && amount < 50000)) {
    return Math.round(amount * CURRENCY_META.SGD.rateToRp);
  }
  if (hint === 'MYR' || hint === 'RM') {
    return Math.round(amount * CURRENCY_META.MYR.rateToRp);
  }
  if (hint === 'USD' || hint === 'US$') {
    return Math.round(amount * CURRENCY_META.USD.rateToRp);
  }
  if (hint === 'EUR' || hint === '€') {
    return Math.round(amount * CURRENCY_META.EUR.rateToRp);
  }
  if (hint === 'GBP' || hint === '£') {
    return Math.round(amount * CURRENCY_META.GBP.rateToRp);
  }

  const rounded = Math.round(amount);
  return rounded >= 1000 && rounded <= 100000000000 ? rounded : 0;
}

function normalizeProductUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let s = raw.trim();
  if (!s) return '';
  if (s.startsWith('//')) s = `https:${s}`;
  if (!/^https?:\/\//i.test(s)) return '';
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
    const host = u.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
    const allowed =
      host === 'tokopedia.com' ||
      host.endsWith('.tokopedia.com') ||
      host === 'blibli.com' ||
      host.endsWith('.blibli.com') ||
      host === 'lazada.co.id' ||
      host.endsWith('.lazada.co.id') ||
      host === 'lazada.sg' ||
      host === 'lazada.com.my' ||
      host === 'olx.co.id' ||
      host === 'shopee.co.id';
    if (!allowed) return '';
    // Strip tracking/search query parameters on marketplace product pages so real PDPs pass cleanly
    u.search = '';
    u.hash = '';
    const full = u.toString();
    if (full.length > 1000) return '';
    if (isInternalSearchEngineUrl(full) || isNonListingUrl(full)) return '';
    return full;
  } catch {
    return '';
  }
}

const STOPWORDS = new Set([
  'yang',
  'dan',
  'di',
  'ke',
  'dari',
  'untuk',
  'dengan',
  'murah',
  'original',
  'ori',
  'asli',
  'resmi',
  'baru',
  'bekas',
  'second',
  'seken',
  'preloved',
  'used',
  'new',
  'jual',
  'harga',
  'unit',
  'fullset',
  'fulset',
  'minimalis',
  'klasik',
  'classic',
  'pintu',
  'seater',
  'dudukan',
  'warna',
  'terbaru',
  'segar',
  'fresh',
  'pria',
  'wanita',
  'cowok',
  'cewek',
  'dewasa',
]);

// Measurement / packaging unit tokens stripped from primary relevance scoring (verified separately for unit/weight match)
const UNIT_TOKENS = new Set([
  'kg',
  'kilo',
  'kilogram',
  'gram',
  'gr',
  'mg',
  'liter',
  'ltr',
  'ml',
  'pcs',
  'pasang',
  'pack',
  'pak',
  'bungkus',
  'bks',
  'sak',
  'zak',
  'botol',
  'btl',
  'dus',
  'box',
  'ikat',
  'ekor',
  'buah',
  'butir',
  'papan',
  'tray',
  'krat',
  'lusin',
]);

const FOOD_GROCERY_QUERY_RE =
  /\b(beras|ayam\s*potong|daging\s*(ayam|sapi)|ikan\s*(nila|lele|gurame|patin|kembung|tongkol|bandeng|salmon|tuna|mas|cakalang|kakap)|apel\s*(fuji|malang|merah|hijau)?|brokoli|broccoli|bawang\s*(merah|putih)|telur|telor|gula\s*pasir|minyak\s*goreng|cabai|cabe|tomat|kentang|wortel|bayam|kangkung|sawi|kol|kubis|jeruk|pisang|mangga|anggur|semangka|melon|alpukat|tempe|tahu|udang|cumi)\b/i;

// Cross-category non-food / feed / pesticide / container / snack / wrong-cut rejects for grocery queries
const CROSS_CATEGORY_FOOD_JUNK_RE =
  /\b(pakan|makanan\s*(ikan|ayam|ternak|unggas|hewan|burung|kucing|anjing)|pelet|pellet|pur\s*(ayam|ikan|babi|lele|nila|bebek|\d+)|voer|vor\b|premix|probiotik|vitamin\s*(ternak|ayam|ikan|unggas)|konsentrat|dedak|bekatul|pupuk|pestisida|herbisida|fungisida|insektisida|obat\s*(penyakit|hama|tanaman|jamur|daun|akar|ayam|ikan|ternak)|pembasmi\s*hama|benih|bibit|biji\s*(tanam|sayur|buah|cabai|brokoli|apel)|polybag|polibag|oil\s*pot|saringan\s*minyak|wadah\s*(saringan|minyak)|botol\s*(minyak|kaca\s*kosong)|dispenser\s*minyak|gelas\s*takar|timbangan|kantong\s*plastik|plastik\s*(kemasan|gula|beras|pe\b|pp\b|hd\b|klip)|karung\s*kosong|bak\s*sortir|ember\s*sortir|kolam\s*terpal|aerator|filter\s*kolam|jaring\s*ikan|alat\s*pancing|umpan\s*ikan|baby\s*fish|crispy|krispi|keripik|kripik|kerupuk|krupuk|snack|camilan|cemilan|abon\b|sambal\b|bumbu\s*(instan|masak|tabur|racik)|tepung\s*(bumbu|beras|goreng)|saos\b|saus\b|cuka\s*apel|jus\s*apel|sirup\b|selai\b|parfum|sabun\b|shampoo|lotion|masker\s*wajah|suplemen|kapsul|ekstrak|extract|powder|bubuk\b|boneka|mainan|miniatur|squishy|rak\s*telur|egg\s*tray|mesin\s*tetas|inkubator|kandang\b)\b/i;

const WRONG_MEAT_PARTS_RE =
  /\b(tulang\s*(ayam|sapi|iga)|hati\s*ayam|ati\s*ampela|ampela|ceker|kepala\s*ayam|usus\s*ayam|kulit\s*ayam|brutu|tunggir|kerongkongan|balungan)\b/i;

const BELT_MISMATCH_RE =
  /\b(tas\s*pinggang|waist\s*bag|holster|sarung\s*hp|dompet\s*hp|belt\s*rantai|rantai\s*(celana|pinggang|fashion)|chain\s*belt|kepala\s*(gesper|sabuk|ikat\s*pinggang)|buckle\s*only|gesper\s*only|tali\s*jam|watch\s*strap|sabuk\s*(pengaman|keselamatan|safety|bonceng|haji|umroh|silat|karate|taekwondo|olahraga|gym|pelangsing|korset|terapi|pemanas)|seat\s*belt|v-?belt|fan\s*belt|timing\s*belt)\b/i;

const HARD_ACCESSORY_REJECT_RE =
  /\b(modul\b|copotan\b|pcb\b|kompresor\b|karet\s*pintu|thermostat|timer\s*kulkas|evaporator|dinamo|rak\s*kulkas|pintu\s*kulkas|mesin\s*kulkas|body\s*kulkas|kabel\s*data|kepala\s*charger|kepala\s*cas|adaptor|adapter\b|hybrid\s*case|acrylic\s*(case|bening|clear)|silicone\s*case|clear\s*case|bumper\s*case|casing\b|softcase|hardcase|tempered|anti\s*gores|hydrogel|screen\s*protector|magsafe\s*(case|charger|wallet)|power\s*delivery\s*set|lightning\s*cable|usb\s*fast\s*charging|fast\s*charging\s*2\.\d|charger\s*(iphone|samsung|hp|macbook|laptop|\d+w)|stiker|sticker|decal|skin\b|tali\s*sepatu|shoelace|vertical\s*stand|cooling\s*fan|stand\s*(gitar|ps5|laptop|kamera)|dualsense\s*only|controller\s*only|stik\s*only|thumb\s*grip|hand\s*grip|lens\s*cap|kardus\s*only|box\s*only|dus\s*only|kotak\s*only|sarung\s*sofa|cover\s*sofa|kaki\s*sofa|kaki\s*meja|miniatur|diecast|mainan|keychain|gantungan\s*kunci|kaos\s*kaki|insole|crease\s*protector|shoe\s*cleaner|pembersih\s*sepatu|sparepart|spare\s*part|suku\s*cadang|velg|spion|knalpot|kampas|v-?belt|roller|oli\b|aki\b|busi|striping|tameng|spakbor|behel|speedometer|saklar|stang|jok\s*motor|lampu\s*(depan|belakang|sein)|shockbreaker|karburator|filter\s*(oli|udara)|cover\s*(body|motor|knalpot)|bodi\s*(kasar|halus)|dp\s*motor|uang\s*muka|booking\s*fee|angsuran|cicilan|kredit\s*motor|sewa\b|rental\b|jasa\b|servis\b|service\b|repair\b|kanibalan|mati\s*total|matot|lcd\s*(only|replacement)|backdoor|baterai\s*(replacement|pengganti|tanam)|intelligent\s*flight\s*battery|charging\s*hub|two-?way\s*charging|propeller|baling-?baling|prop\s*guard|nd\s*filter|landing\s*pad|carrying\s*case|sling\s*bag|tas\s*drone|kw\b|premium\s*mirror|clone|replika|replica|grade\s*ori|imitasi|fake\b)\b/i;

const PREFIX_ACCESSORY_RE =
  /^(casing|case|pouch|sleeve|strap|kabel|cable|charger|adaptor|adapter|dock|gigbag|gig\s*bag|senar|strings?|capo|pick|tuner|kaset|game|bd\s*ps5|cd\s*game|stik|stick|dualsense|controller|lens\s*hood|filter\s*uv|bantal|sarung|cover|tas|bag|holder|bracket|kipas|fan|remote|headset|earphone|camera|pelindung|aksesoris|accessories|paket\s*aksesoris|modul|pcb|kompresor|rak|kaki|sparepart|baterai|battery|original\s*baterai|goggles|dji\s*goggles|dji\s*fpv\s*remote|dji\s*remote|fpv\s*remote|paket\s*2\s*pcs|vention|ugreen|anker|baseus|acmic|oceanblue|brooklyn|copper|spigen|ringke|nillkin|otterbox|sunnylife|pgytech|startrc)\b/i;

const COLLECTOR_OR_EXTREME_BUNDLE_RE =
  /\b(100th\s*edition|first\s*100th|limited\s*edition|collector\s*edition|special\s*edition|bonus\s*(bundle\s*)?(ratusan|puluhan|\d{2,}\+?)\s*games?|ratusan\s*games?|500\+?\s*games?)\b/i;

function getCategoryMinUnitPriceFloor(itemName: string): number {
  const lower = itemName.toLowerCase();
  if (/\b(motor|honda\s*beat|vario|nmax|pcx|scoopy|aerox|vespa|klx|crf|cbr|ninja)\b/i.test(lower)) {
    return 3000000;
  }
  if (/\b(x100v|x100vi)\b/i.test(lower)) {
    return 6000000;
  }
  if (/\b(dji\s*avata\s*2|avata\s*2|avata2|mavic\s*3|dji\s*air\s*3|dji\s*fpv)\b/i.test(lower)) {
    return 3500000;
  }
  if (/\b(dji|avata|mavic|drone)\b/i.test(lower)) {
    return 2000000;
  }
  if (/\biphone\s*(11|12|13|14|15|16|17)\b/i.test(lower)) {
    return 2500000;
  }
  if (/\biphone\b/i.test(lower)) {
    return 1200000;
  }
  if (/\b(samsung\s*galaxy\s*s\d|galaxy\s*s\d|galaxy\s*z|z\s*fold|z\s*flip|pixel\s*[6-9]|rog\s*phone|xiaomi\s*1[2-5])\b/i.test(lower)) {
    return 2000000;
  }
  if (/\b(samsung\s*galaxy|galaxy\s*a\d|xiaomi|redmi|poco|oppo|vivo|realme|pixel|oneplus|infinix|tecno|huawei|smartphone|ponsel|handphone|\bhp\b)\b/i.test(lower)) {
    return 800000;
  }
  if (/\bmacbook\b/i.test(lower)) {
    return 3000000;
  }
  if (/\b(laptop|thinkpad|rog|zenbook|vivobook|ideapad|predator|legion)\b/i.test(lower)) {
    return 1500000;
  }
  if (/\b(playstation\s*5|ps\s*5|ps5|xbox\s*series)\b/i.test(lower)) {
    return 3000000;
  }
  if (/\b(kulkas|lemari\s*es|refrigerator|fridge|mesin\s*cuci|washing\s*machine)\b/i.test(lower)) {
    return 1000000;
  }
  if (/\b(kamera|camera|mirrorless|dslr|fujifilm|sony\s*a\d|canon\s*eos|nikon\s*z|leica)\b/i.test(lower)) {
    return 2000000;
  }
  if (/\b(sofa)\b/i.test(lower)) {
    return 700000;
  }
  if (/\b(gitar|guitar|yamaha\s*c40)\b/i.test(lower)) {
    return 400000;
  }
  if (/\b(air\s*jordan|jordan\s*1|nike\s*dunk|yeezy)\b/i.test(lower)) {
    return 600000;
  }
  return 5000;
}

function extractRequestedMeasureGramsOrMl(text: string): number | null {
  const lower = text.toLowerCase();
  if (/\b1\/2\s*(kg|kilo|kilogram|liter|ltr|l)\b/i.test(lower)) return 500;
  if (/\b1\/4\s*(kg|kilo|kilogram|liter|ltr|l)\b/i.test(lower)) return 250;
  const kgL = lower.match(/\b(\d+(?:[.,]\d+)?)\s*(kg|kilo|kilogram|liter|ltr|l)\b/i);
  if (kgL) {
    const val = Number.parseFloat(kgL[1].replace(',', '.'));
    if (Number.isFinite(val) && val > 0 && val <= 100) return Math.round(val * 1000);
  }
  const grMl = lower.match(/\b(\d+(?:[.,]\d+)?)\s*(gram|gr|g|ml)\b/i);
  if (grMl) {
    const val = Number.parseFloat(grMl[1].replace(',', '.'));
    if (Number.isFinite(val) && val >= 20 && val <= 100000) return Math.round(val);
  }
  return null;
}

function isProductTitleMatch(itemName: string, listingTitle: string): boolean {
  const req = itemName.toLowerCase().trim();
  const title = listingTitle.toLowerCase().trim();
  if (!req || !title) return false;

  // 1. Reject accessories / spare parts / DP / fakes unless explicitly requested by user
  const userWantsSocks = /\b(kaos\s*kaki|kaus\s*kaki|socks?)\b/i.test(req);
  const userWantsAccessory =
    !userWantsSocks && (HARD_ACCESSORY_REJECT_RE.test(req) || PREFIX_ACCESSORY_RE.test(req));
  if (!userWantsAccessory && !userWantsSocks && (HARD_ACCESSORY_REJECT_RE.test(title) || PREFIX_ACCESSORY_RE.test(title))) {
    return false;
  }
  if (userWantsSocks) {
    if (!/\b(kaos\s*kaki|kaus\s*kaki|socks?)\b/i.test(title)) return false;
    // Reject multi-pair bulk packs (lusin / 6 pasang / 12 pasang / 3 pasang) unless user asked for multi-pair
    const reqMultiPack = /\b(lusin|dozen|[2-9]\s*pasang|\d{2}\s*pasang|paket|isi\s*[2-9]|isi\s*\d{2})\b/i.test(req);
    if (!reqMultiPack && /\b(lusin|dozen|[3-9]\s*pasang|\d{2}\s*pasang|isi\s*[3-9]|isi\s*\d{2}|paket\s*[3-9]|paket\s*\d{2}|6\s*pcs|12\s*pcs)\b/i.test(title)) {
      return false;
    }
  }
  // Reject collector / extreme game-bundle editions unless explicitly requested
  if (!COLLECTOR_OR_EXTREME_BUNDLE_RE.test(req) && COLLECTOR_OR_EXTREME_BUNDLE_RE.test(title)) {
    return false;
  }

  // 1b. Cross-category food/grocery & unit/weight strict filtering (Fix 1A)
  const isFoodQuery = FOOD_GROCERY_QUERY_RE.test(req);
  if (isFoodQuery) {
    if (!CROSS_CATEGORY_FOOD_JUNK_RE.test(req) && CROSS_CATEGORY_FOOD_JUNK_RE.test(title)) {
      return false;
    }
    if (
      /\b(ayam|daging)\b/i.test(req) &&
      !WRONG_MEAT_PARTS_RE.test(req) &&
      WRONG_MEAT_PARTS_RE.test(title)
    ) {
      return false;
    }
    // Reject obvious multi-unit wholesale cartons/sacks when user asked for 1 kg / 1 liter
    const reqMeasure = extractRequestedMeasureGramsOrMl(req);
    const titleMeasure = extractRequestedMeasureGramsOrMl(title);
    if (reqMeasure !== null && titleMeasure !== null) {
      // Reject e.g. 500gr / 250gr / 1/2 kg or 2kg / 5kg when user specifically asked 1 kg / 1 liter
      if (titleMeasure < reqMeasure * 0.75 || titleMeasure > reqMeasure * 1.35) {
        return false;
      }
    }
    if (
      reqMeasure !== null &&
      reqMeasure <= 1500 &&
      /\b(1\s*dus|1\s*karton|1\s*bal|1\s*karung|1\s*sak|grosir|partai|isi\s*(6|10|12|24))\b/i.test(title)
    ) {
      return false;
    }
    // Core head-noun verification for specific fresh produce / fish
    if (/\bikan\s*nila\b/i.test(req) && !/\bnila\b/i.test(title)) return false;
    if (/\bapel\s*fuji\b/i.test(req) && (!/\bapel\b/i.test(title) || !/\bfuji\b/i.test(title))) return false;
    if (/\bbrokoli\b|\bbroccoli\b/i.test(req) && !/\b(brokoli|broccoli)\b/i.test(title)) return false;
    if (/\bbawang\s*merah\b/i.test(req) && !/\bbawang\s*merah\b/i.test(title)) return false;
    if (/\btelur\s*ayam\b/i.test(req) && !/\b(telur|telor)\b/i.test(title)) return false;
    if (/\bminyak\s*goreng\b/i.test(req) && !/\bminyak\b/i.test(title)) return false;
    if (/\bgula\s*pasir\b/i.test(req) && !/\bgula\b/i.test(title)) return false;
    if (/\bberas\b/i.test(req) && !/\bberas\b/i.test(title)) return false;
    if (/\bcabai\b|\bcabe\b/i.test(req) && !/\b(cabai|cabe|lombok)\b/i.test(title)) return false;
  }

  // 1c. Leather belt / sabuk kulit strict guard (reject phone holsters, chain belts, buckles only, watch straps)
  if (/\b(sabuk|ikat\s*pinggang|gesper|leather\s*belt)\b/i.test(req)) {
    if (!BELT_MISMATCH_RE.test(req) && BELT_MISMATCH_RE.test(title)) {
      return false;
    }
    if (!/\b(sabuk|ikat\s*pinggang|gesper|belt)\b/i.test(title)) {
      return false;
    }
    if (/\b(kulit|leather)\b/i.test(req) && !/\b(kulit|leather)\b/i.test(title)) {
      return false;
    }
  }

  // 1d. Gold bullion / Antam exact gram-weight guard (reject mismatched weights like 0.1g, 0.5g, 2g, 5g, 10g & gold boxes/wallets)
  if (/\b(emas|logam\s*mulia|antam)\b/i.test(req)) {
    if (/\b(dompet\s*emas|kotak\s*emas|box\s*emas|tempat\s*emas|amplop\s*emas|kartu\s*emas|pouch\s*emas|holder\s*emas|kertas\s*emas|stiker\s*emas|emas\s*mainan|emas\s*imitasi|lapis\s*emas|sepuh\s*emas|xuping|titanium)\b/i.test(title)) {
      return false;
    }
    const reqGram = req.match(/\b(\d+(?:[.,]\d+)?)\s*(gram|gr|g)\b/i);
    if (reqGram) {
      const targetG = Number.parseFloat(reqGram[1].replace(',', '.'));
      const titleGrams = Array.from(title.matchAll(/\b(\d+(?:[.,]\d+)?)\s*(gram|gr|g)\b/gi))
        .map((m) => Number.parseFloat(m[1].replace(',', '.')))
        .filter((v) => Number.isFinite(v) && v > 0);
      if (Number.isFinite(targetG) && targetG > 0 && titleGrams.length > 0) {
        const hasExactWeight = titleGrams.some((g) => Math.abs(g - targetG) <= Math.max(0.05, targetG * 0.08));
        if (!hasExactWeight) return false;
      }
    }
  }

  // 1e. Cake / kue guard (reject cake toppers, candles, boxes, molds, turntables, gift boxes, dresses, DIY decor kits)
  if (/\bkue\b/i.test(req)) {
    if (/\b(topper|lilin|candle|dus\s*kue|kotak\s*kue|box\s*kue|alas\s*kue|tatakan\s*kue|cake\s*board|cake\s*box|pisau\s*kue|cetakan|loyang|spatula|mixer|oven|balon|dekorasi\s*kue|hiasan\s*kue|stiker\s*kue|kartu\s*ucapan|kertas\s*kue|paper\s*cup|pita\s*kue|stand\s*kue|rak\s*kue|display\s*kue|dummy\s*cake|kue\s*palsu|mainan\s*kue|meja\s*putar|lazy\s*susan|turntable|rotary|kotak\s*cincin|ring\s*box|gaun|dress|baju\s*ulang\s*tahun|paket\s*hias|dekor\s*your\s*cake|alat\s*hias|spuit|piping\s*bag)\b/i.test(title)) {
      return false;
    }
    if (!/\b(kue|cake|tart|torte|brownies|bolu|cheesecake|cupcake|pastry|roti)\b/i.test(title)) {
      return false;
    }
  }

  // Extra guard: "for <item>" or "untuk <item>" usually denotes an accessory
  if (!userWantsAccessory && /\b(for|untuk|khusus|compatib\w*|kompatib\w*|cocok\s*untuk)\s+(iphone|samsung|macbook|ps5|playstation|fujifilm|x100v|honda\s*beat|kulkas|sofa|gitar|yamaha|dji|avata|mavic)/i.test(title)) {
    return false;
  }
  // Reject SEO spam titles explicitly saying "not <model>" or "bukan <model>" (e.g. "SONY A6300 NOT A6400")
  const modelTokens = req.match(/\b([a-z]+\d+[a-z0-9]*|\d+[a-z]+)\b/gi) || [];
  for (const mt of modelTokens) {
    if (mt.length < 3) continue;
    const escapedMt = mt.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const negRe = new RegExp(`\\b(not|bukan)\\s+(?:[a-z0-9-]+\\s+){0,2}${escapedMt}\\b`, 'i');
    if (negRe.test(title)) {
      return false;
    }
  }
  // Reject multi-generation phone accessory spam (e.g. "iPhone 11 12 13 14 15")
  if (/\biphone\b/i.test(req)) {
    const genMatches = title.match(/\b(1[1-6]|x|xr|xs)\b/g);
    if (genMatches && new Set(genMatches).size >= 3) {
      return false;
    }
    if (/\b(case|casing|charger|kabel|cable|adaptor|adapter|tempered|magsafe)\b/i.test(title) && !/\b(64|128|256|512)\s*gb|\bibox\b|\binter\b|\bsecond\b|\bbekas\b|\bgaransi\s*resmi\b/i.test(title)) {
      return false;
    }
  }
  // Reject drone standalone parts (battery-only, remote-only, goggles-only) unless user specifically asked for that part
  if (/\b(dji|avata|mavic|drone)\b/i.test(req) && !/\b(baterai|battery|remote|controller|goggles|rc\s*[23])\b/i.test(req)) {
    const mentionsDroneUnit = /\b(fly\s*more|flymore|combo|drone\s*only|aircraft|unit\s*drone|fpv\s*drone)\b/i.test(title);
    if (/\b(baterai|battery)\b/i.test(title) && !mentionsDroneUnit) {
      return false;
    }
    if (/\b(remote\s*controller|fpv\s*rc|rc\s*racing|dji\s*rc\s*3|goggles\s*[23]|goggles\s*integra)\b/i.test(title) && !mentionsDroneUnit) {
      return false;
    }
  }
  // Guard kids/toddler sizing on sneakers unless user asked for kids/GS/TD
  if (
    /\b(jordan|nike|adidas|sepatu|sneakers)\b/i.test(req) &&
    !/\b(gs|td|ps|kids|anak|bayi|junior)\b/i.test(req) &&
    /\b(gs|td|toddler|todler|infant|kids|anak|bayi)\b/i.test(title)
  ) {
    return false;
  }

  // 2. Strict model-variant & generation conflict guards
  if (/\bavata\s*2\b|\bavata2\b/i.test(req)) {
    if (!/\b(avata\s*2|avata2)\b/i.test(title)) return false;
    if (/\b(avata\s*1|avata\s*360|360\s*derajat)\b/i.test(title)) return false;
    if (/\bdrone\s*only\b|\baircraft\s*only\b/i.test(req)) {
      if (/\b(fly\s*more|flymore|combo|3\s*batter|3\s*baterai|1\s*batter|1\s*baterai|goggles)\b/i.test(title)) {
        return false;
      }
    }
    if (/\b(fly\s*more|flymore|combo)\b/i.test(req)) {
      if (!/\b(fly\s*more|flymore|combo)\b/i.test(title)) return false;
    }
  }
  const iphoneReqMatch = req.match(/\biphone\s*(1[1-7]|[6-9]|x|xr|xs|se)\b/i);
  if (iphoneReqMatch) {
    const gen = iphoneReqMatch[1].toLowerCase();
    const genRe = new RegExp(`\\biphone\\s*${gen}\\b`, 'i');
    if (!genRe.test(title)) return false;
    if (!/\bpro\s*max\b|\bpromax\b/i.test(req) && /\b(pro\s*max|promax)\b/i.test(title)) return false;
    if (!/\bpro\b/i.test(req) && /\bpro\b/i.test(title)) return false;
    if (!/\bmini\b/i.test(req) && /\bmini\b/i.test(title)) return false;
    if (!/\bplus\b/i.test(req) && /\bplus\b/i.test(title)) return false;
  }
  if (/\bgalaxy\b/i.test(req)) {
    if (!/\bultra\b/i.test(req) && /\bultra\b/i.test(title)) return false;
    if (!/\bplus\b/i.test(req) && /\bplus\b/i.test(title)) return false;
    if (!/\bfe\b/i.test(req) && /\bfe\b/i.test(title)) return false;
  }
  if (/\bmacbook\s*air\b/i.test(req)) {
    if (/\bmacbook\s*pro\b/i.test(title)) return false;
    if (/\bm1\b/i.test(req) && !/\bm1\b/i.test(title)) return false;
    if (/\bm1\b/i.test(req) && /\b(m2|m3|m4)\b/i.test(title) && !/\bm1\b/i.test(title)) return false;
  }
  if (/\bx100v\b/i.test(req)) {
    if (!/\bx100v\b/i.test(title)) return false;
    if (/\bx100vi\b/i.test(title) && !/\bx100v\b(?!i)/i.test(title)) return false;
  }
  if (/\bplaystation\s*5\b|\bps\s*5\b|\bps5\b/i.test(req)) {
    if (!/\b(playstation\s*5|ps\s*5|ps5)\b/i.test(title)) return false;
    // Reject PS5 Pro and custom 2TB/PSVR mega-bundles when user searched plain PlayStation 5
    if (!/\bpro\b/i.test(req) && /\b(ps\s*5\s*pro|playstation\s*5\s*pro|cfi-70\d\d)\b/i.test(title)) {
      return false;
    }
    if (!/\b2\s*tb\b/i.test(req) && /\b(2\s*tb|4\s*tb|psvr\s*2|vr2|portal\s*bundle)\b/i.test(title)) {
      return false;
    }
    // Reject standalone games / VR / Portal / steering wheels / headsets / SSDs / monitors that mention PS5 without being a console
    if (/\b(steering\s*wheel|racing\s*wheel|logitech|thrustmaster|fanatec|arcade\s*stick|fight\s*stick|nvme|m\.2\s*ssd|ssd\s*ps5|monitor\s*gaming|gaming\s*monitor|portable\s*(gaming\s*)?monitor|external\s*(second\s*)?screen|second\s*screen|arzopa|smart\s*tv)\b/i.test(title)) {
      return false;
    }
    if (/\b(bd\s*ps5|cd\s*game|kaset\s*ps5|kaset\s*game|fifa|fc\s*2\d|gta|spider-?man|elden\s*ring|god\s*of\s*war|resident\s*evil|final\s*fantasy|nba\s*2k|wwe|gran\s*turismo|horizon|tlou|last\s*of\s*us|call\s*of\s*duty|cyberpunk|headset|pulse\s*3d|portal|vr2|psvr|media\s*remote|cover\s*plate|faceplate|travel\s*case)\b/i.test(title) && !/\b(console|konsol|mesin|disc\s*(edition|version)|digital\s*(edition|version)|slim|fat|cfi-\d|unit\s*ps5|ps5\s*(disc|digital|slim|fat|bekas|second|baru|garansi))\b/i.test(title)) {
      return false;
    }
  }
  if (/\bhonda\s*beat\b/i.test(req)) {
    if (!/\bbeat\b/i.test(title)) return false;
    if (/\b(vario|scoopy|pcx|nmax|mio|genio)\b/i.test(title) && !/\bhonda\s*beat\b/i.test(title)) return false;
  }
  if (/\bjordan\s*1\s*mid\b/i.test(req)) {
    if (!/\bjordan\b/i.test(title) || !/\bmid\b/i.test(title)) return false;
    if (/\bjordan\s*1\s*low\b/i.test(title) && !/\bjordan\s*1\s*mid\b/i.test(title)) return false;
  }
  if (/\bkulkas\b/i.test(req)) {
    if (!/\b(kulkas|lemari\s*es|refrigerator|fridge)\b/i.test(title)) return false;
    if (/\b2\s*pintu\b/i.test(req) && /\b(1\s*pintu|satu\s*pintu|mini\s*bar|portable|side\s*by\s*side|4\s*pintu)\b/i.test(title)) {
      return false;
    }
  }
  if (/\bsofa\b/i.test(req)) {
    if (!/\bsofa\b/i.test(title)) return false;
    if (/\b3\s*seater\b/i.test(req) && /\b(1\s*seater|2\s*seater|single\s*seater)\b/i.test(title) && !/\b3\s*seater\b/i.test(title)) {
      return false;
    }
  }
  if (/\byamaha\s*c40\b/i.test(req) || (/\bgitar\b/i.test(req) && /\bc40\b/i.test(req))) {
    if (!/\bc-?40\b/i.test(title)) return false;
    if (!/\byamaha\b/i.test(title)) return false;
  }

  // 3. General keyword token coverage check (strip unit tokens & pure numbers so "kg"/"liter" never inflate score)
  const rawTokens = req
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(
      (w) =>
        w.length >= 2 &&
        !STOPWORDS.has(w) &&
        !UNIT_TOKENS.has(w) &&
        !/^(19|20)\d\d$/.test(w) &&
        !/^\d+$/.test(w),
    );

  if (rawTokens.length === 0) return true;

  const tokenMatches = (tok: string): boolean => {
    const escaped = tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (tok.length <= 3) {
      if (new RegExp(`\\b${escaped}\\b`, 'i').test(title)) return true;
    } else if (title.includes(tok)) {
      return true;
    }
    if (tok === 'playstation' && /\bps\s*5\b|\bps5\b/i.test(title)) return true;
    if (tok === 'fujifilm' && /\bfuji\b/i.test(title)) return true;
    if (tok === 'kulkas' && /\b(lemari\s*es|refrigerator|fridge)\b/i.test(title)) return true;
    if (tok === 'gitar' && /\bguitar\b/i.test(title)) return true;
    if (tok === 'c40' && /\bc-?40\b/i.test(title)) return true;
    if (tok === 'avata' && /\bavata2\b/i.test(title)) return true;
    if (tok === 'fly' && /\bflymore\b/i.test(title)) return true;
    if (tok === 'more' && /\bflymore\b/i.test(title)) return true;
    if (tok === 'sabuk' && /\b(ikat\s*pinggang|gesper|belt)\b/i.test(title)) return true;
    if (tok === 'kulit' && /\bleather\b/i.test(title)) return true;
    if (tok === 'brokoli' && /\bbroccoli\b/i.test(title)) return true;
    if (tok === 'kaki' && /\bsocks?\b/i.test(title)) return true;
    return false;
  };

  let matchedCount = 0;
  for (const tok of rawTokens) {
    if (tokenMatches(tok)) matchedCount += 1;
  }

  const requiredCount =
    rawTokens.length === 1
      ? 1
      : rawTokens.length === 2
        ? 2
        : Math.max(2, Math.ceil(rawTokens.length * 0.7));

  return matchedCount >= requiredCount;
}

function isExplicitUsedTitle(title: string): boolean {
  return /\b(bekas|second|seken|used|preloved|2nd|ex\s*display|like\s*new|minus\s*pemakaian)\b/i.test(title);
}

function isExplicitNewTitle(title: string): boolean {
  return (
    !isExplicitUsedTitle(title) &&
    /\b(baru|bnib|segel|sealed|brand\s*new|official\s*store|garansi\s*resmi)\b/i.test(title)
  );
}

function percentileSorted(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  const frac = idx - lo;
  return Math.round(sorted[lo] * (1 - frac) + sorted[hi] * frac);
}

export function filterAndComputeCodeStats(
  rawItems: RawAggregatorItem[],
  itemName: string,
  isUsed: boolean,
  todayIso: string,
): {
  kept: RawEvidenceCandidate[];
  stats: CodePricingStats;
} {
  const minFloor = getCategoryMinUnitPriceFloor(itemName);
  const dedupByCanon = new Map<string, RawAggregatorItem>();

  const extractShopKey = (item: RawAggregatorItem): string => {
    if (item.shopKey) return `${item.platform}:${item.shopKey.toLowerCase().trim()}`;
    try {
      const u = new URL(item.url);
      if (u.hostname.includes('tokopedia.com')) {
        const seg = u.pathname.split('/').filter(Boolean)[0];
        if (seg && seg !== 'p' && seg !== 'find' && seg !== 'search') {
          return `tokopedia:${seg.toLowerCase()}`;
        }
      }
    } catch {
      // ignore
    }
    return '';
  };

  const normalizeTitleForDedup = (t: string): string =>
    t
      .toLowerCase()
      .replace(/\((bekas|baru|used|new)\)/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
      .slice(0, 72);

  const dedupByShopTitlePrice = new Set<string>();
  const dedupByPlatformTitlePrice = new Set<string>();

  for (const item of rawItems) {
    const cleanUrl = normalizeProductUrl(item.url);
    if (!cleanUrl) continue;
    if (!Number.isFinite(item.price) || item.price < minFloor || item.price > 100000000000) continue;
    if (!isProductTitleMatch(itemName, item.title)) continue;

    const canon = canonicalizeUrlForDedup(cleanUrl);
    if (!canon) continue;
    if (dedupByCanon.has(canon)) continue;

    // Cross-URL dedup: prevent same seller posting identical title+price under two URLs
    const shopSig = extractShopKey(item) || item.platform;
    const titleSig = normalizeTitleForDedup(item.title);
    const crossUrlKey = `${shopSig}|${titleSig}|${item.price}`;
    if (dedupByShopTitlePrice.has(crossUrlKey)) continue;

    // Cross-shop duplicate dedup (Fix 8): collapse mirrored storefronts posting identical long title + exact price (e.g. joelcamera-1 & joeljkt)
    const crossShopKey = titleSig.length >= 24 ? `${item.platform}|${titleSig}|${item.price}` : '';
    if (crossShopKey && dedupByPlatformTitlePrice.has(crossShopKey)) continue;

    dedupByCanon.set(canon, { ...item, url: cleanUrl });
    dedupByShopTitlePrice.add(crossUrlKey);
    if (crossShopKey) dedupByPlatformTitlePrice.add(crossShopKey);
  }

  let candidates = Array.from(dedupByCanon.values());
  // For fresh produce / groceries, require >= 2 strict-matched listings so a single stray unrelated listing never drives a fake verdict
  if (candidates.length === 0 || (FOOD_GROCERY_QUERY_RE.test(itemName) && candidates.length < 2)) {
    return {
      kept: [],
      stats: { median: 0, trimmedMean: 0, min: 0, max: 0, countBySource: {} },
    };
  }

  // Condition matching in code
  if (!isUsed) {
    const nonUsed = candidates.filter((c) => c.conditionTag !== 'used' && !isExplicitUsedTitle(c.title));
    if (nonUsed.length > 0) {
      candidates = nonUsed;
    }
  } else {
    const explicitUsed = candidates.filter(
      (c) => c.conditionTag === 'used' || isExplicitUsedTitle(c.title),
    );
    if (explicitUsed.length >= 4) {
      candidates = explicitUsed;
    } else if (explicitUsed.length >= 1) {
      // Keep explicit used listings plus non-official general listings so pricingEngine can anchor
      const notOfficialNew = candidates.filter((c) => !isExplicitNewTitle(c.title));
      if (notOfficialNew.length >= 2) {
        candidates = notOfficialNew;
      }
    }
  }

  // Prevent a single spammy seller shop from flooding the distribution (max 2 listings per shop)
  if (candidates.length >= 4) {
    const byShop = new Map<string, RawAggregatorItem[]>();
    const noShop: RawAggregatorItem[] = [];
    for (const c of candidates) {
      const sk = extractShopKey(c);
      if (!sk) {
        noShop.push(c);
      } else {
        const arr = byShop.get(sk) || [];
        arr.push(c);
        byShop.set(sk, arr);
      }
    }
    const capped: RawAggregatorItem[] = [...noShop];
    for (const arr of byShop.values()) {
      arr.sort((a, b) => a.price - b.price);
      capped.push(...arr.slice(0, 2));
    }
    if (capped.length >= 2) {
      candidates = capped;
    }
  }

  // IQR outlier filter in code
  candidates.sort((a, b) => a.price - b.price);

  if (candidates.length >= 4) {
    let working = candidates;
    const prices0 = working.map((c) => c.price);
    const q1Init = percentileSorted(prices0, 0.25);
    const q3Init = percentileSorted(prices0, 0.75);

    // Protect against low-end accessory clusters dragging Q1 down
    if (q1Init > 0 && q3Init > q1Init * 4) {
      const p60 = percentileSorted(prices0, 0.6);
      const upperCluster = working.filter((c) => c.price >= p60 * 0.35);
      if (upperCluster.length >= 3) {
        working = upperCluster;
      }
    }

    const prices = working.map((c) => c.price);
    const q1 = percentileSorted(prices, 0.25);
    const q3 = percentileSorted(prices, 0.75);
    const iqr = q3 - q1;
    const lowerFence = Math.max(minFloor, q1 - 1.5 * iqr);
    const upperFence = q3 + 1.5 * iqr;
    const iqrFiltered = working.filter((c) => c.price >= lowerFence && c.price <= upperFence);
    if (iqrFiltered.length >= 2) {
      candidates = iqrFiltered;
    } else {
      candidates = working;
    }
  }

  // Compute deterministic statistics in code: median, trimmed mean, min, max, count per source
  const sortedPrices = candidates.map((c) => c.price).sort((a, b) => a - b);
  const median = percentileSorted(sortedPrices, 0.5);
  const min = sortedPrices[0] ?? 0;
  const max = sortedPrices[sortedPrices.length - 1] ?? 0;

  let trimmedSlice = sortedPrices;
  if (sortedPrices.length >= 5) {
    const trimCount = Math.max(1, Math.floor(sortedPrices.length * 0.1));
    trimmedSlice = sortedPrices.slice(trimCount, sortedPrices.length - trimCount);
  }
  const trimmedMean =
    trimmedSlice.length > 0
      ? Math.round(trimmedSlice.reduce((acc, v) => acc + v, 0) / trimmedSlice.length)
      : 0;

  const countBySource: Record<string, number> = {};
  for (const c of candidates) {
    countBySource[c.source] = (countBySource[c.source] || 0) + 1;
  }

  // Select up to 18 representative listings across the IQR-clean distribution so 1D variant clustering has rich coverage
  let selected = candidates;
  if (candidates.length > 18) {
    selected = [];
    for (let i = 0; i < 18; i += 1) {
      const idx = Math.round((i * (candidates.length - 1)) / 17);
      if (!selected.includes(candidates[idx])) {
        selected.push(candidates[idx]);
      }
    }
  }

  // Fix 5: Truncate title BEFORE appending condition suffix so long titles never lose their (Bekas)/(Baru) tag
  const kept: RawEvidenceCandidate[] = selected.map((c) => {
    const explicitUsed = c.conditionTag === 'used' || isExplicitUsedTitle(c.title);
    const explicitNew = !explicitUsed && (c.conditionTag === 'new' || isExplicitNewTitle(c.title));
    let finalTitle = c.title.trim();
    if (c.conditionTag === 'used' && !isExplicitUsedTitle(finalTitle)) {
      finalTitle = `${finalTitle.slice(0, 170).trim()} (Bekas)`;
    } else if (c.conditionTag === 'new' && !isExplicitNewTitle(finalTitle) && !isExplicitUsedTitle(finalTitle)) {
      finalTitle = `${finalTitle.slice(0, 171).trim()} (Baru)`;
    } else {
      finalTitle = finalTitle.slice(0, 180);
    }
    return {
      title: finalTitle.slice(0, 180),
      source: c.source,
      price: c.price,
      date: todayIso,
      url: c.url,
      evidenceType: 'web_listing',
      listingCondition: explicitUsed ? 'used' : explicitNew ? 'new' : 'unknown',
    };
  });

  return {
    kept,
    stats: {
      median,
      trimmedMean,
      min,
      max,
      countBySource,
    },
  };
}

// ============================================================================
// Provider 1: API.SH (Tokopedia, Blibli, Lazada)
// ============================================================================

async function fetchApishMarketplace(
  platform: AggregatorMarketplace,
  query: string,
  isUsed: boolean,
  useConditionParam = true,
): Promise<{ items: RawAggregatorItem[]; ok: boolean; error?: string }> {
  const apiKey = getApishKey();
  if (!apiKey) {
    return { items: [], ok: false, error: 'APISH_KEY not configured' };
  }

  let endpoint = '';
  if (platform === 'tokopedia') {
    const u = new URL('https://api.api.sh/tokopedia/v1/search');
    u.searchParams.set('q', query);
    u.searchParams.set('sort', 'relevance');
    if (useConditionParam) {
      u.searchParams.set('condition', isUsed ? 'used' : 'new');
    }
    endpoint = u.toString();
  } else if (platform === 'blibli') {
    const u = new URL('https://api.api.sh/blibli/v1/search');
    u.searchParams.set('keyword', query);
    u.searchParams.set('sort', 'relevance');
    endpoint = u.toString();
  } else {
    const u = new URL('https://api.api.sh/lazada/v1/search');
    u.searchParams.set('q', query);
    u.searchParams.set('country', 'id');
    u.searchParams.set('sort', 'popularity');
    endpoint = u.toString();
  }

  try {
    const resp = await fetch(endpoint, {
      method: 'GET',
      headers: {
        'x-api-key': apiKey,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(18000),
    });

    creditState.apishCalls += 1;
    const rem = parseHeaderNumber(resp, [
      'x-credits-remaining',
      'x-api-credits-remaining',
      'x-ratelimit-remaining',
    ]);
    if (rem !== null) creditState.apishCreditsRemaining = rem;
    const used = parseHeaderNumber(resp, ['x-credits-used', 'x-credit-cost']);
    if (used !== null) {
      creditState.apishCreditsUsedReported = (creditState.apishCreditsUsedReported || 0) + used;
    }
    savePersistedCreditState();

    if (!resp.ok) {
      return { items: [], ok: false, error: `apish:${platform} HTTP ${resp.status}` };
    }

    const json = (await resp.json().catch(() => null)) as Record<string, unknown> | null;
    if (!json || typeof json !== 'object') {
      return { items: [], ok: false, error: `apish:${platform} invalid JSON` };
    }

    const rawList = Array.isArray(json.items)
      ? json.items
      : Array.isArray(json.products)
        ? json.products
        : Array.isArray((json.data as Record<string, unknown> | undefined)?.items)
          ? ((json.data as Record<string, unknown>).items as unknown[])
          : Array.isArray((json.data as Record<string, unknown> | undefined)?.products)
            ? ((json.data as Record<string, unknown>).products as unknown[])
            : [];

    const respCurrency = typeof json.currency === 'string' ? json.currency : 'IDR';
    const sourceLabel =
      platform === 'tokopedia' ? 'Tokopedia' : platform === 'blibli' ? 'Blibli' : 'Lazada';

    const items: RawAggregatorItem[] = [];
    for (const raw of rawList) {
      if (!raw || typeof raw !== 'object') continue;
      const rec = raw as Record<string, unknown>;
      const title = String(rec.name || rec.title || '').trim();
      const url = String(rec.url || rec.productUrl || rec.link || '').trim();
      const price =
        parseIdrPrice(rec.price, respCurrency) ||
        parseIdrPrice(rec.price_label || rec.price_text || rec.priceDisplay, respCurrency);
      if (!title || !url || price <= 0) continue;

      const shopObj = rec.shop && typeof rec.shop === 'object' ? (rec.shop as Record<string, unknown>) : null;
      const shopCity = typeof shopObj?.city === 'string' ? shopObj.city : typeof rec.location === 'string' ? rec.location : '';
      const shopKey =
        typeof shopObj?.name === 'string'
          ? shopObj.name
          : typeof rec.merchantName === 'string'
            ? rec.merchantName
            : typeof rec.sellerName === 'string'
              ? rec.sellerName
              : '';

      items.push({
        title,
        url,
        price,
        source: sourceLabel,
        platform,
        provider: 'apish',
        city: shopCity,
        shopKey: shopKey || undefined,
        conditionTag:
          platform === 'tokopedia' && useConditionParam
            ? isUsed
              ? 'used'
              : 'new'
            : undefined,
      });
    }

    return { items, ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { items: [], ok: false, error: `apish:${platform} ${msg}` };
  }
}

// ============================================================================
// Provider 2: ReefAPI (Tokopedia POST /tokopedia/v1/search)
// ============================================================================

async function fetchReefApiTokopedia(
  query: string,
  isUsed: boolean,
): Promise<{ items: RawAggregatorItem[]; ok: boolean; error?: string }> {
  const apiKey = getReefApiKey();
  if (!apiKey) {
    return { items: [], ok: false, error: 'REEFAPI_KEY not configured' };
  }

  const effectiveQuery = isUsed && !/\bbekas\b/i.test(query) ? `${query} bekas` : query;

  try {
    const resp = await fetch('https://api.reefapi.com/tokopedia/v1/search', {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ q: effectiveQuery }),
      signal: AbortSignal.timeout(22000),
    });

    const remHeader = parseHeaderNumber(resp, [
      'x-credits-remaining',
      'x-api-credits-remaining',
      'x-ratelimit-remaining',
    ]);
    if (remHeader !== null) creditState.reefapiCreditsRemaining = remHeader;

    const json = (await resp.json().catch(() => null)) as Record<string, unknown> | null;
    if (!resp.ok || !json || json.ok === false) {
      const errObj = json?.error;
      const errText =
        typeof errObj === 'string'
          ? errObj
          : errObj && typeof errObj === 'object' && typeof (errObj as Record<string, unknown>).message === 'string'
            ? String((errObj as Record<string, unknown>).message)
            : `HTTP ${resp.status}`;
      return { items: [], ok: false, error: `reefapi:tokopedia ${errText}` };
    }

    creditState.reefapiCalls += 1;
    const meta = json.meta && typeof json.meta === 'object' ? (json.meta as Record<string, unknown>) : null;
    if (meta) {
      if (typeof meta.credits_remaining === 'number' && Number.isFinite(meta.credits_remaining)) {
        creditState.reefapiCreditsRemaining = meta.credits_remaining;
      }
      if (typeof meta.credits_used === 'number' && Number.isFinite(meta.credits_used)) {
        creditState.reefapiCreditsUsedReported =
          (creditState.reefapiCreditsUsedReported || 0) + meta.credits_used;
      } else if (typeof meta.credit_cost === 'number' && Number.isFinite(meta.credit_cost)) {
        creditState.reefapiCreditsUsedReported =
          (creditState.reefapiCreditsUsedReported || 0) + meta.credit_cost;
      }
    }
    savePersistedCreditState();

    const dataObj = json.data && typeof json.data === 'object' ? (json.data as Record<string, unknown>) : null;
    const rawList = Array.isArray(dataObj?.products)
      ? dataObj.products
      : Array.isArray(dataObj?.items)
        ? dataObj.items
        : Array.isArray(json.data)
          ? json.data
          : [];

    const items: RawAggregatorItem[] = [];
    for (const raw of rawList) {
      if (!raw || typeof raw !== 'object') continue;
      const rec = raw as Record<string, unknown>;
      const title = String(rec.name || rec.title || '').trim();
      const url = String(rec.url || rec.link || '').trim();
      const price =
        parseIdrPrice(rec.price, 'IDR') ||
        parseIdrPrice(rec.price_label || rec.price_text, 'IDR');
      if (!title || !url || price <= 0) continue;

      const shopObj = rec.shop && typeof rec.shop === 'object' ? (rec.shop as Record<string, unknown>) : null;
      const shopCity = typeof shopObj?.city === 'string' ? shopObj.city : '';
      const shopKey = typeof shopObj?.name === 'string' ? shopObj.name : '';

      items.push({
        title,
        url,
        price,
        source: 'Tokopedia',
        platform: 'tokopedia',
        provider: 'reefapi',
        city: shopCity,
        shopKey: shopKey || undefined,
      });
    }

    return { items, ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { items: [], ok: false, error: `reefapi:tokopedia ${msg}` };
  }
}

// ============================================================================
// Provider 3: Tokopedia GraphQL direct fallback (searchProductV5, no key)
// ============================================================================

async function fetchTokopediaGraphQLDirect(
  query: string,
  isUsed: boolean,
): Promise<{ items: RawAggregatorItem[]; ok: boolean; error?: string }> {
  creditState.tokopediaGqlCalls += 1;
  const condCode = isUsed ? '2' : '1';
  const paramsStr = `device=desktop&navsource=&ob=23&page=1&q=${encodeURIComponent(query)}&related=true&rows=20&safe_search=false&scheme=https&shipping=&source=search&srp_component_id=02.01.00.00&st=product&start=0&topads_bucket=true&unique_id=&user_addressId=&user_cityId=176&user_districtId=2274&user_id=&user_lat=&user_long=&user_postCode=&variants=&condition=${condCode}`;

  const gqlBody = [
    {
      operationName: 'SearchProductV5Query',
      variables: { params: paramsStr },
      query:
        'query SearchProductV5Query($params: String!) { searchProductV5(params: $params) { data { products { id name url price { text number } shop { name city } } } } }',
    },
  ];

  try {
    const resp = await fetch('https://gql.tokopedia.com/graphql/SearchProductV5Query', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Origin: 'https://www.tokopedia.com',
        Referer: `https://www.tokopedia.com/search?q=${encodeURIComponent(query)}`,
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'X-Source': 'tokopedia-lite',
      },
      body: JSON.stringify(gqlBody),
      signal: AbortSignal.timeout(4500),
    });

    if (!resp.ok) {
      return { items: [], ok: false, error: `tokopedia_gql HTTP ${resp.status}` };
    }

    const json = (await resp.json().catch(() => null)) as Array<Record<string, unknown>> | Record<string, unknown> | null;
    const first = Array.isArray(json) ? json[0] : json;
    const products = (
      ((first?.data as Record<string, unknown> | undefined)?.searchProductV5 as Record<string, unknown> | undefined)
        ?.data as Record<string, unknown> | undefined
    )?.products;

    if (!Array.isArray(products)) {
      return { items: [], ok: false, error: 'tokopedia_gql empty products' };
    }

    const items: RawAggregatorItem[] = [];
    for (const raw of products) {
      if (!raw || typeof raw !== 'object') continue;
      const rec = raw as Record<string, unknown>;
      const title = String(rec.name || '').trim();
      const url = String(rec.url || '').trim();
      const price = parseIdrPrice(rec.price, 'IDR');
      if (!title || !url || price <= 0) continue;
      const shopObj = rec.shop && typeof rec.shop === 'object' ? (rec.shop as Record<string, unknown>) : null;
      items.push({
        title,
        url,
        price,
        source: 'Tokopedia',
        platform: 'tokopedia',
        provider: 'tokopedia_gql',
        city: typeof shopObj?.city === 'string' ? shopObj.city : '',
        conditionTag: isUsed ? 'used' : 'new',
      });
    }

    return { items, ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { items: [], ok: false, error: `tokopedia_gql ${msg}` };
  }
}

// ============================================================================
// Orchestrator: API.SH -> ReefAPI -> Tokopedia GQL (with code-only filtering)
// ============================================================================

function deriveMarketplacesUsed(kept: RawEvidenceCandidate[]): AggregatorMarketplace[] {
  const seen = new Set<AggregatorMarketplace>();
  const out: AggregatorMarketplace[] = [];
  for (const item of kept) {
    const s = String(item.source || '').toLowerCase();
    let mp: AggregatorMarketplace | null = null;
    if (s.includes('tokopedia')) mp = 'tokopedia';
    else if (s.includes('blibli')) mp = 'blibli';
    else if (s.includes('lazada')) mp = 'lazada';
    if (mp && !seen.has(mp)) {
      seen.add(mp);
      out.push(mp);
    }
  }
  return out;
}

export async function searchMarketplaceAggregators(params: {
  itemName: string;
  city: string;
  regionKey: string;
  isUsed: boolean;
  todayIso: string;
  forceProvider?: 'reefapi' | 'tokopedia_gql';
}): Promise<AggregatorSearchResult> {
  const { itemName, isUsed, todayIso, forceProvider } = params;
  const cleanQuery = itemName.trim();
  const errors: string[] = [];

  const emptyResult = (): AggregatorSearchResult => ({
    providerUsed: 'none',
    marketplacesUsed: [],
    listings: [],
    stats: { median: 0, trimmedMean: 0, min: 0, max: 0, countBySource: {} },
    rawCount: 0,
    keptCount: 0,
    queryCount: 0,
    errors,
  });

  if (!cleanQuery) return emptyResult();

  // Provider 1: API.SH (Tokopedia -> Blibli -> Lazada, up to 3 marketplaces)
  if (!forceProvider && getApishKey()) {
    const collected: RawAggregatorItem[] = [];
    let queriesMade = 0;

    // Step 1a: Tokopedia (with native condition=used|new)
    const tokResp = await fetchApishMarketplace('tokopedia', cleanQuery, isUsed, true);
    queriesMade += 1;
    if (tokResp.ok) {
      collected.push(...tokResp.items);
    } else if (tokResp.error) {
      errors.push(tokResp.error);
    }

    let evaluated = filterAndComputeCodeStats(collected, cleanQuery, isUsed, todayIso);

    // Step 1a-ps5: Always combine "PlayStation 5" + "PS5" + targeted used queries (+ ReefAPI supplement if needed)
    // so standard used PS5 consoles (Rp 6.5M-9.5M) are captured instead of only expensive Rp 11M-12M listings (Fix 6)
    let queriedPs5Alias = false;
    if (/\b(playstation\s*5|ps\s*5|ps5)\b/i.test(cleanQuery) && tokResp.ok) {
      const ps5Query = cleanQuery.replace(/\bplaystation\s*5\b/gi, 'PS5');
      if (ps5Query.toLowerCase() !== cleanQuery.toLowerCase()) {
        const ps5TokResp = await fetchApishMarketplace('tokopedia', ps5Query, isUsed, true);
        queriesMade += 1;
        if (ps5TokResp.ok && ps5TokResp.items.length > 0) {
          collected.push(...ps5TokResp.items);
          evaluated = filterAndComputeCodeStats(collected, cleanQuery, isUsed, todayIso);
        } else if (ps5TokResp.error) {
          errors.push(ps5TokResp.error);
        }
      }
      if (isUsed && (evaluated.kept.length < 5 || evaluated.stats.median > 10000000)) {
        const usedPs5Queries = [`${ps5Query} second`, `${ps5Query} disc bekas`, `${ps5Query} bekas`];
        queriedPs5Alias = true;
        for (const uq of usedPs5Queries) {
          if (evaluated.kept.length >= 6 && evaluated.stats.median <= 9500000) break;
          const respU = await fetchApishMarketplace('tokopedia', uq, true, false);
          queriesMade += 1;
          if (respU.ok && respU.items.length > 0) {
            collected.push(...respU.items);
            evaluated = filterAndComputeCodeStats(collected, cleanQuery, isUsed, todayIso);
          } else if (respU.error) {
            errors.push(respU.error);
          }
        }
        // Supplement with ReefAPI Tokopedia if API.SH still returned too few standard used units or median > Rp 10M
        if ((evaluated.kept.length < 4 || evaluated.stats.median > 10000000) && getReefApiKey()) {
          const reefPs5 = await fetchReefApiTokopedia(`${ps5Query} second`, true);
          queriesMade += 1;
          if (reefPs5.ok && reefPs5.items.length > 0) {
            collected.push(...reefPs5.items);
            evaluated = filterAndComputeCodeStats(collected, cleanQuery, isUsed, todayIso);
          } else if (reefPs5.error) {
            errors.push(reefPs5.error);
          }
        }
      }
    }

    // Step 1a-drone: For generic "DJI Avata 2" without bundle specifier, also query Fly More Combo
    // when combo-tier listings (>= Rp 11M) are missing so 1D variant clustering has both Drone Only & Combo tiers.
    if (
      /\bavata\s*2\b/i.test(cleanQuery) &&
      !/\b(drone\s*only|fly\s*more|combo)\b/i.test(cleanQuery) &&
      tokResp.ok
    ) {
      const hasComboTier = evaluated.kept.filter((x) => x.price >= 11000000).length >= 2;
      if (!hasComboTier || evaluated.kept.length < 5) {
        const comboResp = await fetchApishMarketplace(
          'tokopedia',
          `${cleanQuery} Fly More Combo`,
          isUsed,
          true,
        );
        queriesMade += 1;
        if (comboResp.ok && comboResp.items.length > 0) {
          collected.push(...comboResp.items);
          evaluated = filterAndComputeCodeStats(collected, cleanQuery, isUsed, todayIso);
        } else if (comboResp.error) {
          errors.push(comboResp.error);
        }
      }
    }

    // Step 1a-phone: Generic smartphone queries like "iPhone 13" (especially brand new) are flooded with cases/cables.
    // Query with common base storage "128GB" when < 5 real phone units survived.
    if (
      /\b(iphone\s*\d+|samsung\s+galaxy|google\s+pixel)\b/i.test(cleanQuery) &&
      !/\b(64|128|256|512)\s*gb\b|\b1\s*tb\b/i.test(cleanQuery) &&
      evaluated.kept.length < 5 &&
      tokResp.ok
    ) {
      const phoneSpecResp = await fetchApishMarketplace(
        'tokopedia',
        `${cleanQuery} 128GB`,
        isUsed,
        true,
      );
      queriesMade += 1;
      if (phoneSpecResp.ok && phoneSpecResp.items.length > 0) {
        collected.push(...phoneSpecResp.items);
        evaluated = filterAndComputeCodeStats(collected, cleanQuery, isUsed, todayIso);
      } else if (phoneSpecResp.error) {
        errors.push(phoneSpecResp.error);
      }
    }

    // Step 1b: If used item had < 5 clean listings on condition=used, try keyword "bekas"
    if (isUsed && evaluated.kept.length < 5 && tokResp.ok && !queriedPs5Alias) {
      const usedKwBase = /^playstation\s*5$/i.test(cleanQuery) ? 'PS5' : cleanQuery;
      const tokUsedKwResp = await fetchApishMarketplace(
        'tokopedia',
        /\bbekas\b/i.test(usedKwBase) ? usedKwBase : `${usedKwBase} bekas`,
        true,
        false,
      );
      queriesMade += 1;
      if (tokUsedKwResp.ok && tokUsedKwResp.items.length > 0) {
        collected.push(...tokUsedKwResp.items);
        evaluated = filterAndComputeCodeStats(collected, cleanQuery, isUsed, todayIso);
      } else if (tokUsedKwResp.error) {
        errors.push(tokUsedKwResp.error);
      }
    }

    // Step 1c: If still too few usable listings (< 5), expand to Blibli
    const minDesired = 5;
    if (evaluated.kept.length < minDesired) {
      const blibliQuery =
        !isUsed &&
        /\biphone\s*\d+\b/i.test(cleanQuery) &&
        !/\b(64|128|256|512)\s*gb\b|\b1\s*tb\b/i.test(cleanQuery)
          ? `${cleanQuery} 128GB`
          : cleanQuery;
      const blibliResp = await fetchApishMarketplace('blibli', blibliQuery, isUsed, false);
      queriesMade += 1;
      if (blibliResp.ok && blibliResp.items.length > 0) {
        collected.push(...blibliResp.items);
        evaluated = filterAndComputeCodeStats(collected, cleanQuery, isUsed, todayIso);
      } else if (blibliResp.error) {
        errors.push(blibliResp.error);
      }
    }

    // Step 1d: If still too few usable listings, expand to Lazada (Indonesia)
    if (evaluated.kept.length < minDesired) {
      const lazadaQuery =
        !isUsed &&
        /\biphone\s*\d+\b/i.test(cleanQuery) &&
        !/\b(64|128|256|512)\s*gb\b|\b1\s*tb\b/i.test(cleanQuery)
          ? `${cleanQuery} 128GB`
          : cleanQuery;
      const lazadaResp = await fetchApishMarketplace('lazada', lazadaQuery, isUsed, false);
      queriesMade += 1;
      if (lazadaResp.ok && lazadaResp.items.length > 0) {
        collected.push(...lazadaResp.items);
        evaluated = filterAndComputeCodeStats(collected, cleanQuery, isUsed, todayIso);
      } else if (lazadaResp.error) {
        errors.push(lazadaResp.error);
      }
    }

    if (evaluated.kept.length > 0) {
      const survivingMarketplaces = deriveMarketplacesUsed(evaluated.kept);
      console.log(
        `[SearchProvider] provider=apish marketplaces=${survivingMarketplaces.join(',')} raw=${collected.length} kept=${evaluated.kept.length} median=${evaluated.stats.median} trimmedMean=${evaluated.stats.trimmedMean} query="${cleanQuery}"`,
      );
      return {
        providerUsed: 'apish',
        marketplacesUsed: survivingMarketplaces,
        listings: evaluated.kept,
        stats: evaluated.stats,
        rawCount: collected.length,
        keptCount: evaluated.kept.length,
        queryCount: queriesMade,
        errors,
      };
    }
    console.log(
      `[SearchProvider] provider=apish returned 0 usable listings (raw=${collected.length}) for "${cleanQuery}", falling back to ReefAPI.`,
    );
  }

  // Provider 2: ReefAPI (Tokopedia POST /tokopedia/v1/search)
  if ((!forceProvider || forceProvider === 'reefapi') && getReefApiKey()) {
    const reefResp = await fetchReefApiTokopedia(cleanQuery, isUsed);
    if (reefResp.ok && reefResp.items.length > 0) {
      const evaluated = filterAndComputeCodeStats(reefResp.items, cleanQuery, isUsed, todayIso);
      if (evaluated.kept.length > 0) {
        const survivingMarketplaces = deriveMarketplacesUsed(evaluated.kept);
        console.log(
          `[SearchProvider] provider=reefapi marketplaces=${survivingMarketplaces.join(',')} raw=${reefResp.items.length} kept=${evaluated.kept.length} median=${evaluated.stats.median} trimmedMean=${evaluated.stats.trimmedMean} query="${cleanQuery}"`,
        );
        return {
          providerUsed: 'reefapi',
          marketplacesUsed: survivingMarketplaces,
          listings: evaluated.kept,
          stats: evaluated.stats,
          rawCount: reefResp.items.length,
          keptCount: evaluated.kept.length,
          queryCount: 1,
          errors,
        };
      }
      // If used query with "bekas" suffix returned 0 matching listings, retry base query once
      if (isUsed) {
        const reefBaseResp = await fetchReefApiTokopedia(cleanQuery, false);
        if (reefBaseResp.ok && reefBaseResp.items.length > 0) {
          const evalBase = filterAndComputeCodeStats(reefBaseResp.items, cleanQuery, isUsed, todayIso);
          if (evalBase.kept.length > 0) {
            const survivingMarketplaces = deriveMarketplacesUsed(evalBase.kept);
            console.log(
              `[SearchProvider] provider=reefapi marketplaces=${survivingMarketplaces.join(',')} raw=${reefBaseResp.items.length} kept=${evalBase.kept.length} median=${evalBase.stats.median} trimmedMean=${evalBase.stats.trimmedMean} query="${cleanQuery}"`,
            );
            return {
              providerUsed: 'reefapi',
              marketplacesUsed: survivingMarketplaces,
              listings: evalBase.kept,
              stats: evalBase.stats,
              rawCount: reefBaseResp.items.length,
              keptCount: evalBase.kept.length,
              queryCount: 2,
              errors,
            };
          }
        }
      }
    } else if (reefResp.error) {
      errors.push(reefResp.error);
    }
    console.log(
      `[SearchProvider] provider=reefapi returned 0 usable listings for "${cleanQuery}", falling back to Tokopedia GQL.`,
    );
  }

  // Provider 3: Tokopedia GraphQL direct (fragile, no key, fallback only)
  if (!forceProvider || forceProvider === 'tokopedia_gql') {
    const gqlResp = await fetchTokopediaGraphQLDirect(cleanQuery, isUsed);
    if (gqlResp.ok && gqlResp.items.length > 0) {
      const evaluated = filterAndComputeCodeStats(gqlResp.items, cleanQuery, isUsed, todayIso);
      if (evaluated.kept.length > 0) {
        const survivingMarketplaces = deriveMarketplacesUsed(evaluated.kept);
        console.log(
          `[SearchProvider] provider=tokopedia_gql marketplaces=${survivingMarketplaces.join(',')} raw=${gqlResp.items.length} kept=${evaluated.kept.length} median=${evaluated.stats.median} trimmedMean=${evaluated.stats.trimmedMean} query="${cleanQuery}"`,
        );
        return {
          providerUsed: 'tokopedia_gql',
          marketplacesUsed: survivingMarketplaces,
          listings: evaluated.kept,
          stats: evaluated.stats,
          rawCount: gqlResp.items.length,
          keptCount: evaluated.kept.length,
          queryCount: 1,
          errors,
        };
      }
    } else if (gqlResp.error) {
      errors.push(gqlResp.error);
    }
  }

  return emptyResult();
}
