import fs from 'node:fs';

const REFNUSA_BASE_URL = 'https://refnusa.dev/v1/food-prices';
const PIHPS_CACHE_PATH = '/tmp/wargain-pihps-cache.json';
const PIHPS_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const PIHPS_STALE_WARNING_DAYS = 10;

export type PihpsMarketType = 'tradisional' | 'modern';

export interface PihpsProvincePriceRow {
  province_code: string;
  province_name: string;
  commodity: string;
  market: PihpsMarketType;
  period: string;
  observed_on: string;
  price_idr_per_kg: number;
  unit: string;
}

export interface PihpsNationalRow {
  commodity: string;
  market: PihpsMarketType;
  price_idr_per_kg: number;
  observed_on: string;
}

export interface PihpsCommoditySnapshot {
  commodity: string;
  market: PihpsMarketType;
  source: string;
  sourceUrl: string;
  unit: string;
  observedOnMax: string;
  fetchedAtMs: number;
  expiresAtMs: number;
  national: PihpsNationalRow | null;
  pricesByProvince: Record<string, PihpsProvincePriceRow>;
}

export interface PihpsMatchInfo {
  commodityCode: string;
  commodityNameId: string;
  commodityNameEn: string;
  quantityMultiplier: number;
  unitLabel: string;
  gradeNoteId?: string;
  gradeNoteEn?: string;
}

export interface PihpsLookupResult {
  matched: boolean;
  status: 'ok' | 'not_covered' | 'unavailable';
  commodityCode: string;
  commodityNameId: string;
  commodityNameEn: string;
  market: PihpsMarketType;
  unitPriceIdr: number;
  totalPriceIdr: number;
  quantityMultiplier: number;
  unitLabel: string;
  provinceCode: string | null;
  provinceName: string;
  usedNationalFallback: boolean;
  provinceDidNotReport: boolean;
  nationalPriceIdr: number;
  provinceMinIdr: number;
  provinceMaxIdr: number;
  observedOn: string;
  dataAgeDays: number | null;
  isStaleOver10Days: boolean;
  usedStaleCacheFallback: boolean;
  fromCache: boolean;
  sourceAttribution: string;
  sourceUrl: string;
  gradeNoteId?: string;
  gradeNoteEn?: string;
  error?: string;
}

interface PihpsDiskCacheFile {
  version: 1;
  savedAtMs: number;
  entries: Record<string, PihpsCommoditySnapshot>;
}

const pihpsCache = new Map<string, PihpsCommoditySnapshot>();
let pihpsRateLimitedUntilMs = 0;

const pihpsStats = {
  refnusaCalls: 0,
  cacheHits: 0,
  staleFallbacks: 0,
  lastError: null as string | null,
};

function loadPihpsDiskCache(): void {
  try {
    if (!fs.existsSync(PIHPS_CACHE_PATH)) return;
    const raw = JSON.parse(fs.readFileSync(PIHPS_CACHE_PATH, 'utf8')) as Partial<PihpsDiskCacheFile>;
    if (!raw || raw.version !== 1 || !raw.entries || typeof raw.entries !== 'object') return;
    for (const [k, snap] of Object.entries(raw.entries)) {
      if (snap && typeof snap === 'object' && typeof snap.commodity === 'string') {
        pihpsCache.set(k, snap);
      }
    }
  } catch {
    // ignore corrupt/missing temp cache; will repopulate on next call
  }
}

function savePihpsDiskCache(): void {
  try {
    const entries: Record<string, PihpsCommoditySnapshot> = {};
    for (const [k, snap] of pihpsCache.entries()) {
      entries[k] = snap;
    }
    const payload: PihpsDiskCacheFile = {
      version: 1,
      savedAtMs: Date.now(),
      entries,
    };
    fs.writeFileSync(PIHPS_CACHE_PATH, JSON.stringify(payload), 'utf8');
  } catch {
    // ignore disk write error
  }
}

loadPihpsDiskCache();

export function getPihpsStatus(): {
  cachePath: string;
  cacheFileExists: boolean;
  cachedEntries: number;
  refnusaCalls: number;
  cacheHits: number;
  staleFallbacks: number;
  lastError: string | null;
} {
  return {
    cachePath: PIHPS_CACHE_PATH,
    cacheFileExists: fs.existsSync(PIHPS_CACHE_PATH),
    cachedEntries: pihpsCache.size,
    refnusaCalls: pihpsStats.refnusaCalls,
    cacheHits: pihpsStats.cacheHits,
    staleFallbacks: pihpsStats.staleFallbacks,
    lastError: pihpsStats.lastError,
  };
}

// All 34 pre-2022 BPS province codes supported by PIHPS Nasional (Bank Indonesia)
const PROVINCE_NAMES: Record<string, string> = {
  '11': 'Aceh',
  '12': 'Sumatera Utara',
  '13': 'Sumatera Barat',
  '14': 'Riau',
  '15': 'Jambi',
  '16': 'Sumatera Selatan',
  '17': 'Bengkulu',
  '18': 'Lampung',
  '19': 'Kepulauan Bangka Belitung',
  '21': 'Kepulauan Riau',
  '31': 'DKI Jakarta',
  '32': 'Jawa Barat',
  '33': 'Jawa Tengah',
  '34': 'DI Yogyakarta',
  '35': 'Jawa Timur',
  '36': 'Banten',
  '51': 'Bali',
  '52': 'Nusa Tenggara Barat',
  '53': 'Nusa Tenggara Timur',
  '61': 'Kalimantan Barat',
  '62': 'Kalimantan Tengah',
  '63': 'Kalimantan Selatan',
  '64': 'Kalimantan Timur',
  '65': 'Kalimantan Utara',
  '71': 'Sulawesi Utara',
  '72': 'Sulawesi Tengah',
  '73': 'Sulawesi Selatan',
  '74': 'Sulawesi Tenggara',
  '75': 'Gorontalo',
  '76': 'Sulawesi Barat',
  '81': 'Maluku',
  '82': 'Maluku Utara',
  '91': 'Papua',
  '92': 'Papua Barat',
};

const CITY_TO_PROVINCE_PATTERNS: Array<{ code: string; re: RegExp }> = [
  { code: '11', re: /\b(aceh|banda\s*aceh|lhokseumawe|langsa|sabang|meulaboh)\b/i },
  { code: '12', re: /\b(sumatera\s*utara|sumut|medan|binjai|pematang\s*siantar|siantar|deli\s*serdang|tebing\s*tinggi|sibolga|padang\s*sidimpuan)\b/i },
  { code: '13', re: /\b(sumatera\s*barat|sumbar|padang(?!\s*sidimpuan)|bukittinggi|payakumbuh|solok|pariaman)\b/i },
  { code: '14', re: /\b(riau(?!\s*islands)|pekanbaru|dumai|bengkalis|kampar|siak)\b/i },
  { code: '15', re: /\b(jambi|sungai\s*penuh|muaro\s*jambi)\b/i },
  { code: '16', re: /\b(sumatera\s*selatan|sumsel|palembang|lubuklinggau|prabumulih|pagar\s*alam|muara\s*enim)\b/i },
  { code: '17', re: /\b(bengkulu|curup)\b/i },
  { code: '18', re: /\b(lampung|bandar\s*lampung|metro\s*lampung|kotabumi)\b/i },
  { code: '19', re: /\b(bangka|belitung|pangkal\s*pinang|pangkalpinang|tanjung\s*pandan)\b/i },
  { code: '21', re: /\b(kepulauan\s*riau|kepri|batam|tanjung\s*pinang|tanjungpinang|bintan|karimun)\b/i },
  { code: '31', re: /\b(dki\s*jakarta|jakarta|jaksel|jakpus|jakbar|jaktim|jakut|kepulauan\s*seribu)\b/i },
  { code: '32', re: /\b(jawa\s*barat|jabar|bandung|bekasi|bogor|depok|cimahi|cirebon|tasikmalaya|sukabumi|garut|karawang|cikarang|purwakarta|subang|sumedang|majalengka|indramayu|cianjur|banjar\s*jabar)\b/i },
  { code: '33', re: /\b(jawa\s*tengah|jateng|semarang|solo|surakarta|magelang|salatiga|tegal|pekalongan|purwokerto|banyumas|cilacap|kebumen|kudus|jepara|klaten|karanganyar|sragen|wonogiri|boyolali|sukoharjo|pati|rembang|demak|kendal|brebes|pemalang)\b/i },
  { code: '34', re: /\b(di\s*yogyakarta|diy|yogyakarta|jogja|jogjakarta|sleman|bantul|kulon\s*progo|gunungkidul)\b/i },
  { code: '35', re: /\b(jawa\s*timur|jatim|surabaya|malang|batu|sidoarjo|gresik|kediri|blitar|madiun|mojokerto|pasuruan|probolinggo|jember|banyuwangi|madura|bangkalan|pamekasan|sumenep|lamongan|tuban|bojonegoro|jombang|tulungagung|nganjuk)\b/i },
  { code: '36', re: /\b(banten|tangerang|tangsel|serang|cilegon|pandeglang|lebak|bsd|bintaro)\b/i },
  { code: '51', re: /\b(bali|denpasar|badung|kuta|seminyak|ubud|gianyar|tabanan|singaraja|buleleng)\b/i },
  { code: '52', re: /\b(nusa\s*tenggara\s*barat|ntb|mataram|lombok|bima|sumbawa|dompu)\b/i },
  { code: '53', re: /\b(nusa\s*tenggara\s*timur|ntt|kupang|labuan\s*bajo|maumere|ende|flores|sumba|waingapu)\b/i },
  { code: '61', re: /\b(kalimantan\s*barat|kalbar|pontianak|singkawang|ketapang|sintang|sambas)\b/i },
  { code: '62', re: /\b(kalimantan\s*tengah|kalteng|palangkaraya|palangka\s*raya|sampit|pangkalan\s*bun)\b/i },
  { code: '63', re: /\b(kalimantan\s*selatan|kalsel|banjarbaru|banjarmasin|martapura|pelaihari|barabai|kandangan|amuntai|tanjung\s*tabalong|batulicin|kotabaru)\b/i },
  { code: '64', re: /\b(kalimantan\s*timur|kaltim|samarinda|balikpapan|bontang|tenggarong|sangatta|berau)\b/i },
  { code: '65', re: /\b(kalimantan\s*utara|kaltara|tarakan|tanjung\s*selor|nunukan|malinau)\b/i },
  { code: '71', re: /\b(sulawesi\s*utara|sulut|manado|bitung|tomohon|kotamobagu|minahasa)\b/i },
  { code: '72', re: /\b(sulawesi\s*tengah|sulteng|palu|luwuk|poso|donggala)\b/i },
  { code: '73', re: /\b(sulawesi\s*selatan|sulsel|makassar|parepare|palopo|gowa|maros|bone|bulukumba)\b/i },
  { code: '74', re: /\b(sulawesi\s*tenggara|sultra|kendari|baubau|kolaka|konawe)\b/i },
  { code: '75', re: /\b(gorontalo)\b/i },
  { code: '76', re: /\b(sulawesi\s*barat|sulbar|mamuju|majene|polewali)\b/i },
  { code: '81', re: /\b(maluku(?!\s*utara)|ambon|tual|masohi)\b/i },
  { code: '82', re: /\b(maluku\s*utara|malut|ternate|tidore|sofifi|tobelo)\b/i },
  { code: '91', re: /\b(papua(?!\s*barat)|jayapura|merauke|timika|mimika|biak|nabire|wamena)\b/i },
  { code: '92', re: /\b(papua\s*barat|manokwari|sorong|fakfak|kaimana|raja\s*ampat)\b/i },
];

export function resolveProvinceCodeFromCity(city: string): { code: string | null; name: string } {
  const clean = (city || '').trim();
  if (!clean) return { code: null, name: 'Nasional' };
  const exactCode = clean.match(/^\d{2}$/)?.[0];
  if (exactCode && PROVINCE_NAMES[exactCode]) {
    return { code: exactCode, name: PROVINCE_NAMES[exactCode] };
  }
  for (const entry of CITY_TO_PROVINCE_PATTERNS) {
    if (entry.re.test(clean)) {
      return { code: entry.code, name: PROVINCE_NAMES[entry.code] || clean };
    }
  }
  return { code: null, name: 'Nasional' };
}

// Exclusions so processed food, cookware, animal feed, seeds, or appliances NEVER route to PIHPS raw staples
const NON_STAPLE_DISQUALIFIER_RE =
  /\b(pakan|pelet|pur\b|voe?r|premix|probiotik|pupuk|pestisida|herbisida|fungisida|insektisida|obat\s*(hama|penyakit|tanaman|ayam|ikan)|benih|bibit|biji\s*tanam|oil\s*pot|saringan|wadah|botol|jerigen|dispenser|kompor|wajan|teflon|panci|rice\s*cooker|magic\s*com|blender|kulkas|freezer|timbangan|kantong\s*plastik|plastik\s*kemasan|karung\s*kosong|rak\s*telur|egg\s*tray|mesin|gilingan|bumbu|sambal|saus|kecap|saos|kerupuk|keripik|kripik|crispy|snack|camilan|abon|kornet|bakso|sosis|nugget|dendeng|rendang|soto|sop|mie\b|mi\b|nasi\s*(goreng|uduk|padang|kuning|box|kotak)|ayam\s*(goreng|bakar|geprek|penyet|suwir|pop|rica|ungkep|fillet|dada|paha|sayap|ceker|ati|ampela|kampung|hidup|hias|petelur)|telur\s*(asin|bebek|puyuh|kampung|omega|rebus|balado|dadar|ceplok)|bawang\s*(goreng|bubuk|powder)|cabai\s*(bubuk|kering|powder)|cabe\s*(bubuk|kering|powder)|gula\s*(merah|aren|jawa|halus|batu|cair|donat|semut|tropicanaslim|diabetasol|stevia)|minyak\s*(wangi|parfum|rambut|telon|kayu\s*putih|angin|gosok|pijat|rem|mesin|oli|zaitun|olive|wijen|kelapa\s*murni|vco|ikan|atsiri|esensial)|beras\s*(merah|hitam|ketan|basmati|shirataki|porang|kencur|organik\s*bayi))\b/i;

function extractQuantityMultiplier(itemName: string): { multiplier: number; unitLabel: string } {
  const lower = itemName.toLowerCase();
  // Match fractional kg like "1/2 kg" or "0,5 kg" or "500 gr"
  if (/\b1\/2\s*(kg|kilo|kilogram|l|liter|ltr)\b/i.test(lower)) {
    const isLiter = /\b1\/2\s*(l|liter|ltr)\b/i.test(lower);
    return { multiplier: 0.5, unitLabel: isLiter ? '0,5 liter' : '0,5 kg' };
  }
  if (/\b1\/4\s*(kg|kilo|kilogram|l|liter|ltr)\b/i.test(lower)) {
    const isLiter = /\b1\/4\s*(l|liter|ltr)\b/i.test(lower);
    return { multiplier: 0.25, unitLabel: isLiter ? '0,25 liter' : '0,25 kg' };
  }
  const kgMatch = lower.match(/\b(\d+(?:[.,]\d+)?)\s*(kg|kilo|kilogram)\b/i);
  if (kgMatch) {
    const val = Number.parseFloat(kgMatch[1].replace(',', '.'));
    if (Number.isFinite(val) && val > 0 && val <= 100) {
      return { multiplier: val, unitLabel: `${kgMatch[1]} kg` };
    }
  }
  const literMatch = lower.match(/\b(\d+(?:[.,]\d+)?)\s*(liter|ltr|l)\b/i);
  if (literMatch) {
    const val = Number.parseFloat(literMatch[1].replace(',', '.'));
    if (Number.isFinite(val) && val > 0 && val <= 100) {
      return { multiplier: val, unitLabel: `${literMatch[1]} liter` };
    }
  }
  const gramMatch = lower.match(/\b(\d+(?:[.,]\d+)?)\s*(gram|gr|g|ml)\b/i);
  if (gramMatch) {
    const val = Number.parseFloat(gramMatch[1].replace(',', '.'));
    if (Number.isFinite(val) && val >= 50 && val <= 50000) {
      return { multiplier: val / 1000, unitLabel: `${gramMatch[1]} ${gramMatch[2]}` };
    }
  }
  return { multiplier: 1, unitLabel: '1 kg' };
}

/**
 * Deterministically maps an Indonesian staple food item name to one of PIHPS's 10 commodity groups / 21 items.
 * Returns null for non-PIHPS foods (e.g., ikan nila, apel Fuji, brokoli) and non-food items.
 */
export function matchPihpsCommodity(itemName: string): PihpsMatchInfo | null {
  const lower = (itemName || '').trim().toLowerCase();
  if (!lower) return null;
  if (NON_STAPLE_DISQUALIFIER_RE.test(lower)) return null;

  const { multiplier, unitLabel } = extractQuantityMultiplier(lower);

  // 1. Beras (Rice) -> 6 grades; default beras_medium_1 for plain "Beras 1 kg"
  if (/\b(beras|rice)\b/i.test(lower)) {
    if (/\b(bawah\s*(2|ii))\b/i.test(lower)) {
      return {
        commodityCode: 'beras_bawah_2',
        commodityNameId: 'Beras Kualitas Bawah II',
        commodityNameEn: 'Rice (Lower Quality II)',
        quantityMultiplier: multiplier,
        unitLabel,
      };
    }
    if (/\b(bawah\s*(1|i)?|sphp|bulog)\b/i.test(lower)) {
      return {
        commodityCode: 'beras_bawah_1',
        commodityNameId: 'Beras Kualitas Bawah I',
        commodityNameEn: 'Rice (Lower Quality I)',
        quantityMultiplier: multiplier,
        unitLabel,
      };
    }
    if (/\b(super\s*(2|ii))\b/i.test(lower)) {
      return {
        commodityCode: 'beras_super_2',
        commodityNameId: 'Beras Kualitas Super II',
        commodityNameEn: 'Rice (Super Quality II)',
        quantityMultiplier: multiplier,
        unitLabel,
      };
    }
    if (/\b(super(\s*(1|i))?|premium|pandan\s*wangi|rojolele|mentik\s*wangi|setra\s*ramos)\b/i.test(lower)) {
      return {
        commodityCode: 'beras_super_1',
        commodityNameId: 'Beras Kualitas Super I',
        commodityNameEn: 'Rice (Super Quality I)',
        quantityMultiplier: multiplier,
        unitLabel,
      };
    }
    if (/\b(medium\s*(2|ii))\b/i.test(lower)) {
      return {
        commodityCode: 'beras_medium_2',
        commodityNameId: 'Beras Kualitas Medium II',
        commodityNameEn: 'Rice (Medium Quality II)',
        quantityMultiplier: multiplier,
        unitLabel,
      };
    }
    return {
      commodityCode: 'beras_medium_1',
      commodityNameId: 'Beras Kualitas Medium I',
      commodityNameEn: 'Rice (Medium Quality I)',
      quantityMultiplier: multiplier,
      unitLabel,
      gradeNoteId: 'Memakai acuan Beras Kualitas Medium I sebagai mutu beras harian standar di PIHPS.',
      gradeNoteEn: 'Uses Rice (Medium Quality I) as the standard everyday household rice grade in PIHPS.',
    };
  }

  // 2. Daging Ayam Ras (Broiler Chicken)
  if (/\b(ayam\s*potong|daging\s*ayam|ayam\s*ras|ayam\s*broiler|ayam\s*negeri|ayam\s*segar|chicken\s*meat|broiler\s*chicken)\b/i.test(lower)) {
    return {
      commodityCode: 'daging_ayam_ras',
      commodityNameId: 'Daging Ayam Ras Segar',
      commodityNameEn: 'Fresh Broiler Chicken',
      quantityMultiplier: multiplier,
      unitLabel,
    };
  }

  // 3. Daging Sapi (Beef)
  if (/\b(daging\s*sapi|beef)\b/i.test(lower)) {
    const isGrade2 = /\b(kualitas\s*(2|ii)|grade\s*2|sapi\s*2|sandung\s*lamur|tetelan)\b/i.test(lower);
    return {
      commodityCode: isGrade2 ? 'daging_sapi_2' : 'daging_sapi_1',
      commodityNameId: isGrade2 ? 'Daging Sapi Kualitas 2' : 'Daging Sapi Kualitas 1',
      commodityNameEn: isGrade2 ? 'Beef (Quality II)' : 'Beef (Quality I)',
      quantityMultiplier: multiplier,
      unitLabel,
    };
  }

  // 4. Telur Ayam Ras (Chicken Eggs)
  if (/\b(telur\s*ayam|telor\s*ayam|telur\s*ras|telur\s*negeri|chicken\s*eggs?)\b/i.test(lower) || /^\s*telur(\s+\d|\s*$)/i.test(lower)) {
    return {
      commodityCode: 'telur_ayam_ras',
      commodityNameId: 'Telur Ayam Ras Segar',
      commodityNameEn: 'Fresh Chicken Eggs',
      quantityMultiplier: multiplier,
      unitLabel,
    };
  }

  // 5. Bawang Merah (Shallots)
  if (/\b(bawang\s*merah|brambang|shallots?)\b/i.test(lower)) {
    return {
      commodityCode: 'bawang_merah_sedang',
      commodityNameId: 'Bawang Merah Ukuran Sedang',
      commodityNameEn: 'Medium Shallots',
      quantityMultiplier: multiplier,
      unitLabel,
    };
  }

  // 6. Bawang Putih (Garlic)
  if (/\b(bawang\s*putih|garlic)\b/i.test(lower)) {
    return {
      commodityCode: 'bawang_putih_sedang',
      commodityNameId: 'Bawang Putih Ukuran Sedang',
      commodityNameEn: 'Medium Garlic',
      quantityMultiplier: multiplier,
      unitLabel,
    };
  }

  // 7. Cabai Rawit (Bird's Eye Chili) - check before generic cabai merah
  if (/\b(cabai\s*rawit|cabe\s*rawit|lombok\s*rawit|bird'?s\s*eye\s*chili)\b/i.test(lower)) {
    const isGreen = /\b(hijau|ijo|green)\b/i.test(lower);
    return {
      commodityCode: isGreen ? 'cabai_rawit_hijau' : 'cabai_rawit_merah',
      commodityNameId: isGreen ? 'Cabai Rawit Hijau' : 'Cabai Rawit Merah',
      commodityNameEn: isGreen ? 'Green Bird’s Eye Chili' : 'Red Bird’s Eye Chili',
      quantityMultiplier: multiplier,
      unitLabel,
    };
  }

  // 8. Cabai Merah (Red Chili)
  if (/\b(cabai\s*merah|cabe\s*merah|lombok\s*merah|red\s*chili)\b/i.test(lower)) {
    const isKeriting = /\b(keriting|kriting|curly)\b/i.test(lower);
    return {
      commodityCode: isKeriting ? 'cabai_merah_keriting' : 'cabai_merah_besar',
      commodityNameId: isKeriting ? 'Cabai Merah Keriting' : 'Cabai Merah Besar',
      commodityNameEn: isKeriting ? 'Curly Red Chili' : 'Large Red Chili',
      quantityMultiplier: multiplier,
      unitLabel,
    };
  }

  // 9. Minyak Goreng (Cooking Oil)
  if (/\b(minyak\s*goreng|minyakita|minyak\s*sawit|cooking\s*oil)\b/i.test(lower)) {
    const oilUnit = /\b(l|liter|ltr)\b/i.test(lower) ? unitLabel : `${multiplier} liter`;
    if (/\b(curah|kiloan)\b/i.test(lower)) {
      return {
        commodityCode: 'minyak_goreng_curah',
        commodityNameId: 'Minyak Goreng Curah',
        commodityNameEn: 'Bulk Cooking Oil',
        quantityMultiplier: multiplier,
        unitLabel: oilUnit,
      };
    }
    if (/\b(kemasan\s*(2|ii)|minyakita|sederhana)\b/i.test(lower)) {
      return {
        commodityCode: 'minyak_goreng_kemasan_2',
        commodityNameId: 'Minyak Goreng Kemasan Bermerk 2',
        commodityNameEn: 'Packaged Cooking Oil (Tier 2)',
        quantityMultiplier: multiplier,
        unitLabel: oilUnit,
      };
    }
    if (/\b(kemasan|bimoli|filma|tropical|sunco|sania|fortune|sovia|rose\s*brand|bermerk)\b/i.test(lower)) {
      return {
        commodityCode: 'minyak_goreng_kemasan_1',
        commodityNameId: 'Minyak Goreng Kemasan Bermerk 1',
        commodityNameEn: 'Packaged Cooking Oil (Tier 1)',
        quantityMultiplier: multiplier,
        unitLabel: oilUnit,
      };
    }
    // Generic "minyak goreng 1 liter": use PIHPS group code `minyak_goreng` (composite of curah & packaged oil)
    return {
      commodityCode: 'minyak_goreng',
      commodityNameId: 'Minyak Goreng (Rata-rata Curah & Kemasan)',
      commodityNameEn: 'Cooking Oil (Bulk & Packaged Average)',
      quantityMultiplier: multiplier,
      unitLabel: oilUnit,
      gradeNoteId: 'Memakai acuan gabungan Minyak Goreng PIHPS (curah dan kemasan) karena jenis kemasan tidak disebutkan.',
      gradeNoteEn: 'Uses the PIHPS composite Cooking Oil index (bulk and packaged) because the exact oil type was not specified.',
    };
  }

  // 10. Gula Pasir (Granulated Sugar)
  if (/\b(gula\s*pasir|granulated\s*sugar|white\s*sugar)\b/i.test(lower) || /^\s*gula(\s+\d|\s*$)/i.test(lower)) {
    const isPremium = /\b(premium|gulaku|rose\s*brand|kualitas\s*premium)\b/i.test(lower);
    return {
      commodityCode: isPremium ? 'gula_pasir_premium' : 'gula_pasir_lokal',
      commodityNameId: isPremium ? 'Gula Pasir Kualitas Premium' : 'Gula Pasir Lokal',
      commodityNameEn: isPremium ? 'Premium Granulated Sugar' : 'Local Granulated Sugar',
      quantityMultiplier: multiplier,
      unitLabel,
      gradeNoteId: isPremium
        ? undefined
        : 'Memakai acuan Gula Pasir Lokal sebagai gula konsumsi harian standar di PIHPS.',
      gradeNoteEn: isPremium
        ? undefined
        : 'Uses Local Granulated Sugar as the standard everyday sugar benchmark in PIHPS.',
    };
  }

  return null;
}

function computeAgeDays(observedOn: string, todayIso: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(observedOn) || !/^\d{4}-\d{2}-\d{2}$/.test(todayIso)) {
    return null;
  }
  const obsMs = Date.parse(`${observedOn}T00:00:00Z`);
  const todayMs = Date.parse(`${todayIso}T00:00:00Z`);
  if (!Number.isFinite(obsMs) || !Number.isFinite(todayMs)) return null;
  return Math.max(0, Math.floor((todayMs - obsMs) / (24 * 60 * 60 * 1000)));
}

async function fetchPihpsCommoditySnapshot(
  commodityCode: string,
  market: PihpsMarketType,
): Promise<{
  snapshot: PihpsCommoditySnapshot | null;
  status: 'ok' | 'not_covered' | 'unavailable';
  fromCache: boolean;
  usedStaleCacheFallback: boolean;
  error?: string;
}> {
  const cacheKey = `${commodityCode}:${market}`;
  const cached = pihpsCache.get(cacheKey);
  const now = Date.now();

  if (cached && cached.expiresAtMs > now) {
    pihpsStats.cacheHits += 1;
    return {
      snapshot: cached,
      status: 'ok',
      fromCache: true,
      usedStaleCacheFallback: false,
    };
  }

  // If currently inside a Retry-After rate-limit window, serve stale cache immediately if available
  if (now < pihpsRateLimitedUntilMs) {
    if (cached) {
      pihpsStats.staleFallbacks += 1;
      return {
        snapshot: cached,
        status: 'ok',
        fromCache: true,
        usedStaleCacheFallback: true,
        error: 'Refnusa rate-limit cooldown active, serving cached PIHPS snapshot',
      };
    }
    return {
      snapshot: null,
      status: 'unavailable',
      fromCache: false,
      usedStaleCacheFallback: false,
      error: 'Refnusa rate-limit cooldown active and no cached snapshot exists',
    };
  }

  const url = `${REFNUSA_BASE_URL}/latest?commodity=${encodeURIComponent(commodityCode)}&market=${encodeURIComponent(market)}`;

  try {
    pihpsStats.refnusaCalls += 1;
    const resp = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Wargain/1.0 (PIHPS Food Price Benchmark)',
      },
      signal: AbortSignal.timeout(10000),
    });

    if (resp.status === 400) {
      // Commodity not covered by PIHPS - clean non-error outcome
      return {
        snapshot: null,
        status: 'not_covered',
        fromCache: false,
        usedStaleCacheFallback: false,
        error: `PIHPS commodity not covered (${commodityCode})`,
      };
    }

    if (resp.status === 429) {
      const retryAfterSec = Number(resp.headers.get('retry-after') || '60');
      const waitSec = Number.isFinite(retryAfterSec) && retryAfterSec > 0 ? Math.min(300, retryAfterSec) : 60;
      pihpsRateLimitedUntilMs = Date.now() + waitSec * 1000;
      pihpsStats.lastError = `Refnusa HTTP 429 (Retry-After ${waitSec}s)`;
      if (cached) {
        pihpsStats.staleFallbacks += 1;
        return {
          snapshot: cached,
          status: 'ok',
          fromCache: true,
          usedStaleCacheFallback: true,
          error: pihpsStats.lastError,
        };
      }
      return {
        snapshot: null,
        status: 'unavailable',
        fromCache: false,
        usedStaleCacheFallback: false,
        error: pihpsStats.lastError,
      };
    }

    if (!resp.ok) {
      pihpsStats.lastError = `Refnusa HTTP ${resp.status}`;
      if (cached) {
        pihpsStats.staleFallbacks += 1;
        return {
          snapshot: cached,
          status: 'ok',
          fromCache: true,
          usedStaleCacheFallback: true,
          error: pihpsStats.lastError,
        };
      }
      return {
        snapshot: null,
        status: 'unavailable',
        fromCache: false,
        usedStaleCacheFallback: false,
        error: pihpsStats.lastError,
      };
    }

    const json = (await resp.json().catch(() => null)) as {
      source?: string;
      source_url?: string;
      unit?: string;
      observed_on_max?: string;
      national?: PihpsNationalRow[];
      prices?: PihpsProvincePriceRow[];
    } | null;

    if (!json || (!Array.isArray(json.prices) && !Array.isArray(json.national))) {
      pihpsStats.lastError = 'Refnusa invalid JSON payload';
      if (cached) {
        pihpsStats.staleFallbacks += 1;
        return {
          snapshot: cached,
          status: 'ok',
          fromCache: true,
          usedStaleCacheFallback: true,
          error: pihpsStats.lastError,
        };
      }
      return {
        snapshot: null,
        status: 'unavailable',
        fromCache: false,
        usedStaleCacheFallback: false,
        error: pihpsStats.lastError,
      };
    }

    const pricesByProvince: Record<string, PihpsProvincePriceRow> = {};
    for (const row of Array.isArray(json.prices) ? json.prices : []) {
      if (
        row &&
        typeof row.province_code === 'string' &&
        typeof row.price_idr_per_kg === 'number' &&
        Number.isFinite(row.price_idr_per_kg) &&
        row.price_idr_per_kg > 0
      ) {
        pricesByProvince[row.province_code] = row;
      }
    }

    const nationalRow =
      Array.isArray(json.national) &&
      json.national[0] &&
      typeof json.national[0].price_idr_per_kg === 'number' &&
      json.national[0].price_idr_per_kg > 0
        ? json.national[0]
        : null;

    const snapshot: PihpsCommoditySnapshot = {
      commodity: commodityCode,
      market,
      source: 'PIHPS, Bank Indonesia',
      sourceUrl:
        typeof json.source_url === 'string' && /^https?:\/\//i.test(json.source_url)
          ? json.source_url
          : 'https://www.bi.go.id/hargapangan',
      unit: typeof json.unit === 'string' ? json.unit : 'Rp/kg',
      observedOnMax:
        typeof json.observed_on_max === 'string'
          ? json.observed_on_max
          : nationalRow?.observed_on || '',
      fetchedAtMs: now,
      expiresAtMs: now + PIHPS_CACHE_TTL_MS,
      national: nationalRow,
      pricesByProvince,
    };

    pihpsCache.set(cacheKey, snapshot);
    savePihpsDiskCache();
    pihpsStats.lastError = null;

    return {
      snapshot,
      status: 'ok',
      fromCache: false,
      usedStaleCacheFallback: false,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    pihpsStats.lastError = `Refnusa fetch error: ${msg}`;
    if (cached) {
      pihpsStats.staleFallbacks += 1;
      return {
        snapshot: cached,
        status: 'ok',
        fromCache: true,
        usedStaleCacheFallback: true,
        error: pihpsStats.lastError,
      };
    }
    return {
      snapshot: null,
      status: 'unavailable',
      fromCache: false,
      usedStaleCacheFallback: false,
      error: pihpsStats.lastError,
    };
  }
}

export async function lookupPihpsStaplePrice(params: {
  itemName: string;
  city: string;
  market?: PihpsMarketType;
  todayIso: string;
}): Promise<PihpsLookupResult | null> {
  const match = matchPihpsCommodity(params.itemName);
  if (!match) return null;

  const market: PihpsMarketType = params.market === 'modern' ? 'modern' : 'tradisional';
  const fetched = await fetchPihpsCommoditySnapshot(match.commodityCode, market);

  if (fetched.status !== 'ok' || !fetched.snapshot) {
    return {
      matched: true,
      status: fetched.status,
      commodityCode: match.commodityCode,
      commodityNameId: match.commodityNameId,
      commodityNameEn: match.commodityNameEn,
      market,
      unitPriceIdr: 0,
      totalPriceIdr: 0,
      quantityMultiplier: match.quantityMultiplier,
      unitLabel: match.unitLabel,
      provinceCode: null,
      provinceName: 'Nasional',
      usedNationalFallback: false,
      provinceDidNotReport: false,
      nationalPriceIdr: 0,
      provinceMinIdr: 0,
      provinceMaxIdr: 0,
      observedOn: '',
      dataAgeDays: null,
      isStaleOver10Days: false,
      usedStaleCacheFallback: false,
      fromCache: fetched.fromCache,
      sourceAttribution: 'PIHPS, Bank Indonesia',
      sourceUrl: 'https://www.bi.go.id/hargapangan',
      gradeNoteId: match.gradeNoteId,
      gradeNoteEn: match.gradeNoteEn,
      error: fetched.error,
    };
  }

  const snap = fetched.snapshot;
  const provInfo = resolveProvinceCodeFromCity(params.city);
  const provRow = provInfo.code ? snap.pricesByProvince[provInfo.code] : undefined;
  const nationalRow = snap.national;

  const allProvPrices = Object.values(snap.pricesByProvince)
    .map((r) => r.price_idr_per_kg)
    .filter((p) => Number.isFinite(p) && p > 0)
    .sort((a, b) => a - b);

  const provinceMinIdr = allProvPrices[0] ?? 0;
  const provinceMaxIdr = allProvPrices[allProvPrices.length - 1] ?? 0;
  const nationalPriceIdr =
    nationalRow?.price_idr_per_kg ??
    (allProvPrices.length > 0 ? allProvPrices[Math.floor(allProvPrices.length / 2)] : 0);

  let unitPriceIdr = 0;
  let observedOn = snap.observedOnMax || '';
  let usedNationalFallback = false;
  let provinceDidNotReport = false;
  let provinceName = provInfo.name;

  if (provRow && provRow.price_idr_per_kg > 0) {
    unitPriceIdr = provRow.price_idr_per_kg;
    observedOn = provRow.observed_on || observedOn;
    provinceName = provRow.province_name || provInfo.name;
  } else if (nationalPriceIdr > 0) {
    unitPriceIdr = nationalPriceIdr;
    observedOn = nationalRow?.observed_on || observedOn;
    usedNationalFallback = true;
    provinceDidNotReport = Boolean(provInfo.code);
  }

  if (unitPriceIdr <= 0) {
    return {
      matched: true,
      status: 'unavailable',
      commodityCode: match.commodityCode,
      commodityNameId: match.commodityNameId,
      commodityNameEn: match.commodityNameEn,
      market,
      unitPriceIdr: 0,
      totalPriceIdr: 0,
      quantityMultiplier: match.quantityMultiplier,
      unitLabel: match.unitLabel,
      provinceCode: provInfo.code,
      provinceName,
      usedNationalFallback,
      provinceDidNotReport,
      nationalPriceIdr,
      provinceMinIdr,
      provinceMaxIdr,
      observedOn,
      dataAgeDays: null,
      isStaleOver10Days: false,
      usedStaleCacheFallback: fetched.usedStaleCacheFallback,
      fromCache: fetched.fromCache,
      sourceAttribution: snap.source,
      sourceUrl: snap.sourceUrl,
      gradeNoteId: match.gradeNoteId,
      gradeNoteEn: match.gradeNoteEn,
      error: 'No valid PIHPS price value returned',
    };
  }

  const totalPriceIdr = Math.round(unitPriceIdr * match.quantityMultiplier);
  const dataAgeDays = computeAgeDays(observedOn, params.todayIso);
  const isStaleOver10Days = dataAgeDays !== null && dataAgeDays > PIHPS_STALE_WARNING_DAYS;

  console.log(
    `[PIHPS] commodity=${match.commodityCode} market=${market} province=${provInfo.code || 'national'}(${provinceName}) fallback=${usedNationalFallback} unitPrice=${unitPriceIdr} total=${totalPriceIdr} observed=${observedOn} cache=${fetched.fromCache ? 'HIT' : 'MISS'}`,
  );

  return {
    matched: true,
    status: 'ok',
    commodityCode: match.commodityCode,
    commodityNameId: match.commodityNameId,
    commodityNameEn: match.commodityNameEn,
    market,
    unitPriceIdr,
    totalPriceIdr,
    quantityMultiplier: match.quantityMultiplier,
    unitLabel: match.unitLabel,
    provinceCode: provInfo.code,
    provinceName,
    usedNationalFallback,
    provinceDidNotReport,
    nationalPriceIdr,
    provinceMinIdr,
    provinceMaxIdr,
    observedOn,
    dataAgeDays,
    isStaleOver10Days,
    usedStaleCacheFallback: fetched.usedStaleCacheFallback,
    fromCache: fetched.fromCache,
    sourceAttribution: snap.source,
    sourceUrl: snap.sourceUrl,
    gradeNoteId: match.gradeNoteId,
    gradeNoteEn: match.gradeNoteEn,
  };
}
