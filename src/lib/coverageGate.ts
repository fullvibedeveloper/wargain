import type {
  CoverageRejectionCategory,
  CoverageRejectionInfo,
  CoverageWarningItem,
  Language,
} from '../types/tawar';

/**
 * Single source of truth for Wargain HYBRID Coverage Gate.
 *
 * Design principles:
 * 1. Runs BEFORE any external API call (API.SH, ReefAPI, PIHPS, Groq) so rejected items spend 0 credits and 0 tokens.
 * 2. Evaluates ONLY the item name typed by the user (never price or city).
 * 3. Every keyword rule strictly uses word boundaries (\b) on both sides so substrings inside other words never trigger.
 * 4. Conservative: when ambiguous, ALLOW and try (never reject legitimate consumer goods).
 * 5. Short or ambiguous words (service, les, hire, partai, supplier, listrik, rumah, tanah, travel, solar, fuel, diesel)
 *    only reject when paired with category markers or guarded against consumer-goods contexts.
 * 6. Gold ("emas", "emas Antam 1 gram") and cake ("kue ulang tahun") are NEVER rejected upfront.
 */

interface CategoryDefinition {
  category: CoverageRejectionCategory;
  categoryLabelId: string;
  categoryLabelEn: string;
  reasonId: string;
  reasonEn: string;
  guidanceId: string;
  guidanceEn: string;
}

export const COVERAGE_REJECTION_DEFINITIONS: Record<CoverageRejectionCategory, CategoryDefinition> = {
  service: {
    category: 'service',
    categoryLabelId: 'Jasa',
    categoryLabelEn: 'Services',
    reasonId:
      'Wargain menilai harga barang dari listing marketplace. Jasa tidak punya listing barang, jadi harga jasa tidak bisa dinilai di sini.',
    reasonEn:
      'Wargain judges the price of goods from marketplace listings. A service has no goods listing, so a service price cannot be judged here.',
    guidanceId: '',
    guidanceEn: '',
  },
  property: {
    category: 'property',
    categoryLabelId: 'Properti',
    categoryLabelEn: 'Property',
    reasonId:
      'Properti tidak dijual di marketplace barang. Cek situs properti seperti Rumah123 atau OLX Properti untuk membandingkan harga properti.',
    reasonEn:
      'Property is not sold on goods marketplaces. Check a property site such as Rumah123 or OLX Properti to compare property prices.',
    guidanceId: 'Cek situs properti seperti Rumah123 atau OLX Properti.',
    guidanceEn: 'Check property sites such as Rumah123 or OLX Properti.',
  },
  tickets_travel: {
    category: 'tickets_travel',
    categoryLabelId: 'Tiket dan Travel',
    categoryLabelEn: 'Tickets and Travel',
    reasonId:
      'Tiket dan paket travel harganya berubah tiap hari dan dijual di situs travel, bukan di marketplace barang, jadi tidak bisa dinilai di sini.',
    reasonEn:
      'Tickets and travel packages change price every day and are sold on travel sites, not goods marketplaces, so they cannot be judged here.',
    guidanceId: 'Bandingkan harga langsung di situs pemesanan travel.',
    guidanceEn: 'Compare prices directly on travel booking sites.',
  },
  ready_made_food: {
    category: 'ready_made_food',
    categoryLabelId: 'Makanan Jadi',
    categoryLabelEn: 'Ready-Made Food',
    reasonId:
      'Makanan jadi tidak punya listing barang yang bisa dibandingkan. Harganya tergantung porsi dan penjualnya.',
    reasonEn:
      'Ready-made food has no goods listing to compare against. Its price depends on the portion and the seller.',
    guidanceId: '',
    guidanceEn: '',
  },
  wholesale_b2b: {
    category: 'wholesale_b2b',
    categoryLabelId: 'Grosir dan B2B',
    categoryLabelEn: 'Wholesale and B2B',
    reasonId:
      'Harga grosir dan distributor tergantung jumlah dan kesepakatan, bukan harga eceran di marketplace, jadi tidak bisa dinilai di sini.',
    reasonEn:
      'Wholesale and distributor prices depend on volume and the deal, not on retail marketplace prices, so they cannot be judged here.',
    guidanceId: '',
    guidanceEn: '',
  },
  regulated_price: {
    category: 'regulated_price',
    categoryLabelId: 'Harga Diatur Pemerintah',
    categoryLabelEn: 'Government-Regulated Prices',
    reasonId:
      'Harga BBM, gas, dan tarif listrik diatur pemerintah dan sama di mana-mana, jadi tidak perlu ditawar atau dinilai.',
    reasonEn:
      'Fuel, gas, and electricity prices are set by the government and are the same everywhere, so there is nothing to bargain or judge.',
    guidanceId: '',
    guidanceEn: '',
  },
};

function escapeRegex(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Compiles a list of plain phrases into a single regex with strict \b word boundaries
 * on both ends of every phrase (spaces allow flexible whitespace).
 */
function buildWordBoundaryRegex(phrases: string[]): RegExp {
  const alts = phrases.map((p) =>
    p
      .trim()
      .split(/\s+/)
      .map(escapeRegex)
      .join('\\s+'),
  );
  return new RegExp(`\\b(?:${alts.join('|')})\\b`, 'i');
}

// 1. SERVICES (Jasa)
const SERVICE_UNAMBIGUOUS_RE = buildWordBoundaryRegex([
  // ID
  'jasa',
  'les privat',
  'les matematika',
  'les bahasa',
  'les inggris',
  'les mandarin',
  'les jepang',
  'les piano',
  'les gitar',
  'les biola',
  'les vokal',
  'les musik',
  'les renang',
  'les mengemudi',
  'les setir',
  'les stir',
  'les mobil',
  'les ngaji',
  'les mengaji',
  'les sd',
  'les smp',
  'les sma',
  'les utbk',
  'les snbt',
  'les cpns',
  'les toefl',
  'les ielts',
  'les calistung',
  'les fisika',
  'les kimia',
  'les biologi',
  'les akuntansi',
  'les coding',
  'les komputer',
  'kursus',
  'bimbel',
  'bimbingan belajar',
  'tukang',
  'sewa',
  'rental',
  'katering',
  'catering',
  'fotografi',
  'fotografer',
  'photographer',
  'videografer',
  'pijat',
  'massage',
  'cuci mobil',
  'cuci motor',
  'cuci ac',
  'cuci sofa',
  'cuci karpet',
  'cuci springbed',
  'car wash',
  'potong rambut',
  'cukur rambut',
  'barbershop',
  'haircut',
  'salon',
  'laundry',
  'antar jemput',
  'ojek',
  'supir',
  'sopir',
  'pembantu',
  'asisten rumah tangga',
  'babysitter',
  'baby sitter',
  'konsultan',
  'consultant',
  'tutor',
  'tutoring',
  'private lesson',
  'private lessons',
  'handyman',
  'sedot wc',
  'bongkar pasang',
  'cleaning service',
  'home cleaning',
  'makeup artist',
  'make up artist',
  'rias pengantin',
  'wedding organizer',
  'event organizer',
]);

// Paired service/repair phrases: bare "service" or "repair" alone does NOT reject
const SERVICE_PAIRED_RE = buildWordBoundaryRegex([
  'service ac',
  'servis ac',
  'repair ac',
  'ac repair',
  'ac service',
  'ac servicing',
  'ac maintenance',
  'ac cleaning',
  'air conditioner repair',
  'repair service',
  'maintenance service',
  'installation service',
  'delivery service',
  'moving service',
  'plumbing service',
  'electrical service',
  'service mesin',
  'servis mesin',
  'service mobil',
  'servis mobil',
  'car service',
  'car repair',
  'service motor',
  'servis motor',
  'service kulkas',
  'servis kulkas',
  'fridge repair',
  'service tv',
  'servis tv',
  'tv repair',
  'service hp',
  'servis hp',
  'phone repair',
  'service laptop',
  'servis laptop',
  'laptop repair',
  'service komputer',
  'servis komputer',
  'computer repair',
  'service printer',
  'servis printer',
  'service pompa',
  'servis pompa',
  'service kompor',
  'servis kompor',
  'service sofa',
  'servis sofa',
  'service jam',
  'servis jam',
  'service elektronik',
  'servis elektronik',
  'service panggilan',
  'servis panggilan',
  'home service',
  'perbaikan ac',
  'perbaikan atap',
  'perbaikan pipa',
  'perbaikan mobil',
  'perbaikan motor',
  'perbaikan mesin',
  'perbaikan kulkas',
  'perbaikan rumah',
  'reparasi',
  'private driver',
  'personal driver',
  'driver harian',
  'hire driver',
  'hire photographer',
  'hire tutor',
  'hire handyman',
  'hire cleaner',
  'car hire',
  'bus hire',
  'for hire',
  'daily rental',
  'car rental',
  'bike rental',
  'motorcycle rental',
]);

// Safe goods guard for "driver" (e.g. "speaker driver", "screwdriver", "golf driver")
const DRIVER_SERVICE_RE = /\b(?:supir|sopir|driver\s*(harian|pribadi|bulanan|mobil|travel|ojol)|private\s*driver|personal\s*driver|chauffeur)\b/i;

// 2. PROPERTY (Properti)
const PROPERTY_UNAMBIGUOUS_RE = buildWordBoundaryRegex([
  'apartemen',
  'apartment',
  'apartments',
  'kos',
  'kost',
  'kosan',
  'kostan',
  'indekos',
  'kontrakan',
  'ruko',
  'rukan',
  'villa',
  'vila',
  'kavling',
  'tanah kavling',
  'gudang',
  'warehouse',
  'property',
  'real estate',
  'boarding house',
  'townhouse',
  'condominium',
  'condo',
  'land plot',
  'plot of land',
  'sawah',
  'kios',
  'losmen',
  'homestay',
]);

// Guarded property nouns ("rumah", "tanah", "house", "land")
const RUMAH_GOODS_EXCLUSION_RE =
  /\b(?:perabot|peralatan|perlengkapan|alat|dekorasi|aksesoris|lampu|cat|bel|gembok|kunci|cctv|mainan|miniatur|model|baju|daster|sandal|sepatu|celana|kaos|kue|makanan|masakan|bumbu|sambal|keripik|kopi|teh|sabun|karpet|keset|tirai|gorden|sprei|pompa|filter|wifi|router)\s+rumah\b|\brumah\s+(?:tangga|lampu|kunci|kopling|roller|sekring|makan|sakit)\b/i;
const TANAH_GOODS_EXCLUSION_RE =
  /\b(?:kacang|minyak|pot|pupuk|cat|warna|bumbu|saus|selai|kerajinan|tembikar|gerabah)\s+tanah\b|\btanah\s+liat\b/i;
const HOUSE_GOODS_EXCLUSION_RE =
  /\b(?:bird|dog|cat|doll|play|tree|coffee|light|full|in|toy|miniature|doll's|pet|hamster|rabbit)\s+house\b|\bhouse\s+(?:plant|plants|slippers|shoes|coat|dress|speaker|music)\b/i;
const LAND_GOODS_EXCLUSION_RE =
  /\b(?:land\s*(?:rover|cruiser|line)|landing\s*pad|no\s*man'?s\s*land)\b/i;

// 3. TICKETS AND TRAVEL (Tiket dan travel)
const TICKETS_TRAVEL_UNAMBIGUOUS_RE = buildWordBoundaryRegex([
  'tiket',
  'ticket',
  'tickets',
  'flight',
  'flights',
  'tiket pesawat',
  'flight ticket',
  'plane ticket',
  'airline ticket',
  'tiket kereta',
  'train ticket',
  'kereta api',
  'hotel',
  'kamar hotel',
  'hotel room',
  'booking hotel',
  'voucher hotel',
  'staycation',
  'konser',
  'concert',
  'wisata',
  'paket wisata',
  'tour',
  'tour package',
  'travel package',
  'paket travel',
  'umroh',
  'umrah',
  'haji',
  'paket umroh',
  'paket umrah',
  'paket haji',
  'kapal pesiar',
  'cruise',
  'boarding pass',
]);

// Guarded travel/transport words ("pesawat", "kereta", "train", "travel")
const PESAWAT_GOODS_EXCLUSION_RE =
  /\b(?:mainan|rc|miniatur|diecast|lego|model|kit|baling)\s+pesawat\b|\bpesawat\s+(?:mainan|rc|miniatur|kertas|telepon|telpon)\b/i;
const KERETA_GOODS_EXCLUSION_RE =
  /\b(?:mainan|miniatur|diecast|lego)\s+kereta\b|\bkereta\s+(?:mainan|dorong|bayi|belanja)\b/i;
const TRAIN_GOODS_EXCLUSION_RE =
  /\b(?:toy|miniature|model|lego|wooden)\s+train\b|\btrain\s+(?:set|toy|track)\b/i;
const TRAVEL_GOODS_EXCLUSION_RE =
  /\btravel\s+(?:bag|bags|adapter|adaptor|charger|case|pillow|mug|bottle|size|kit|pack|pouch|iron|steamer|hair\s*dryer|tripod|backpack|luggage|suitcase|guitar|mat|towel|blanket|kettle|flask|tumbler|organizer|wallet)\b|\b(?:tas|koper|bantal|setrika|adaptor|charger|botol|gitar|mukena|sajadah)\s+travel\b/i;

// 4. READY-MADE FOOD (Makanan jadi)
// NOTE: "kue" alone and "nasi" alone are NEVER included here so packaged cakes/birthday cakes & rice stay allowed.
const READY_MADE_FOOD_RE = buildWordBoundaryRegex([
  'makanan jadi',
  'ready meal',
  'ready meals',
  'ready-made food',
  'ready made food',
  'street food',
  'nasi goreng',
  'nasi padang',
  'nasi uduk',
  'nasi kuning',
  'nasi pecel',
  'nasi campur',
  'nasi rames',
  'nasi bakar',
  'nasi kotak',
  'nasi box',
  'nasi bungkus',
  'nasi tumpeng',
  'tumpeng',
  'warteg',
  'prasmanan',
  'buffet',
  'ayam geprek',
  'ayam penyet',
  'pecel lele',
  'gado gado',
  'soto ayam',
  'soto betawi',
  'soto lamongan',
  'mie ayam',
  'bakso porsi',
  'sate ayam',
  'sate kambing',
  'martabak manis',
  'martabak telur',
  'ketoprak',
  'bubur ayam',
  'lontong sayur',
  'rawon',
  'gudeg',
]);
// Guard packaged/instant seasonings that name a dish (e.g. "bumbu nasi goreng", "kecap", "tepung")
const PACKAGED_SEASONING_EXCLUSION_RE =
  /\b(?:bumbu|bumbu\s*instan|saos|saus|kecap|tepung|kerupuk|sambal\s*botol|frozen|beku|instan|instant|sachet|kemasan|kaleng|botol|pack)\b/i;

// 5. WHOLESALE AND B2B (Grosir dan B2B)
// NOTE: bare "partai" and bare "supplier" are NOT included; only explicit wholesale phrases.
const WHOLESALE_UNAMBIGUOUS_RE = buildWordBoundaryRegex([
  'grosir',
  'grosiran',
  'wholesale',
  'partai besar',
  'partai grosir',
  'harga partai',
  'beli partai',
  'distributor',
  'bahan baku',
  'raw material',
  'raw materials',
  'b2b',
  'borongan',
  'kulakan',
  'bulk order',
  'bulk buy',
  'bulk purchase',
  'bulk wholesale',
  'bulk lot',
  'in bulk',
  'harga pabrik',
  'langsung pabrik',
  'order pabrik',
  'beli pabrik',
  'stok pabrik',
  'grosir pabrik',
  'supplier grosir',
  'supplier pabrik',
  'supplier bahan baku',
  'supplier partai besar',
  'harga supplier',
  'container load',
  'kontainer',
]);

// 6. GOVERNMENT-REGULATED PRICES (Harga diatur pemerintah)
// NOTE: bare "listrik" is NOT included so "lampu listrik", "kompor listrik", "sepeda listrik" pass through cleanly.
const REGULATED_UNAMBIGUOUS_RE = buildWordBoundaryRegex([
  'bbm',
  'bensin',
  'pertalite',
  'pertamax',
  'pertamax turbo',
  'pertamax green',
  'dexlite',
  'pertamina dex',
  'biosolar',
  'gas lpg',
  'gas elpiji',
  'elpiji',
  'lpg',
  'tabung lpg',
  'isi ulang gas',
  'tarif listrik',
  'token listrik',
  'pulsa listrik',
  'tagihan listrik',
  'biaya listrik',
  'pasang listrik',
  'tambah daya listrik',
  'electricity tariff',
  'electricity rate',
  'electricity bill',
  'pdam',
  'air pdam',
  'tagihan pdam',
  'petrol',
  'gasoline',
  'subsidized fuel',
]);

// Guarded regulated fuel terms ("solar", "fuel", "diesel")
const SOLAR_GOODS_EXCLUSION_RE =
  /\b(?:panel\s*surya|solar\s*(?:panel|cell|light|lamp|charger|powerbank|watch|inverter|battery|controller|fan|water\s*heater)|lampu\s*solar|jam\s*(?:tangan\s*)?solar|casio|seiko|citizen|garmin)\b/i;
const FUEL_GOODS_EXCLUSION_RE =
  /\b(?:fuel\s*(?:pump|injector|filter|tank|cap|gauge|hose|line|rail|regulator|additive|cleaner)|pompa\s*fuel|filter\s*fuel)\b/i;
const DIESEL_GOODS_EXCLUSION_RE =
  /\b(?:jam\s*(?:tangan\s*)?diesel|diesel\s*(?:watch|jeans|perfume|parfum|shirt|jacket|bag|shoes|belt)|parfum\s*diesel|jeans\s*diesel|mesin\s*diesel|engine\s*diesel|genset\s*diesel|generator\s*diesel|oli\s*diesel|filter\s*diesel|pompa\s*diesel)\b/i;

function detectRejectionCategory(itemName: string): CoverageRejectionCategory | null {
  const clean = (itemName || '').trim();
  if (!clean) return null;

  // 1. Regulated prices (check early so "BBM Pertalite 1 liter" / "Pertalite fuel 1 liter" is unambiguous)
  if (REGULATED_UNAMBIGUOUS_RE.test(clean)) {
    return 'regulated_price';
  }
  if (/\bsolar\b/i.test(clean) && !SOLAR_GOODS_EXCLUSION_RE.test(clean)) {
    return 'regulated_price';
  }
  if (/\bfuel\b/i.test(clean) && !FUEL_GOODS_EXCLUSION_RE.test(clean)) {
    return 'regulated_price';
  }
  if (/\bdiesel\b/i.test(clean) && !DIESEL_GOODS_EXCLUSION_RE.test(clean)) {
    return 'regulated_price';
  }

  // 2. Services (Jasa) - includes "jasa service AC", "AC repair service", "les privat matematika", "private math tutoring", "katering pernikahan", "wedding catering", "sewa mobil harian", "daily car rental"
  if (SERVICE_UNAMBIGUOUS_RE.test(clean) || SERVICE_PAIRED_RE.test(clean) || DRIVER_SERVICE_RE.test(clean)) {
    return 'service';
  }

  // 3. Tickets and Travel
  if (TICKETS_TRAVEL_UNAMBIGUOUS_RE.test(clean)) {
    return 'tickets_travel';
  }
  if (/\bpesawat\b/i.test(clean) && !PESAWAT_GOODS_EXCLUSION_RE.test(clean)) {
    return 'tickets_travel';
  }
  if (/\bkereta\b/i.test(clean) && !KERETA_GOODS_EXCLUSION_RE.test(clean)) {
    return 'tickets_travel';
  }
  if (/\btrain\b/i.test(clean) && !TRAIN_GOODS_EXCLUSION_RE.test(clean)) {
    return 'tickets_travel';
  }
  if (/\btravel\b/i.test(clean) && !TRAVEL_GOODS_EXCLUSION_RE.test(clean)) {
    return 'tickets_travel';
  }

  // 4. Property
  if (PROPERTY_UNAMBIGUOUS_RE.test(clean)) {
    return 'property';
  }
  if (/\brumah\b/i.test(clean) && !RUMAH_GOODS_EXCLUSION_RE.test(clean)) {
    return 'property';
  }
  if (/\btanah\b/i.test(clean) && !TANAH_GOODS_EXCLUSION_RE.test(clean)) {
    return 'property';
  }
  if (/\bhouse\b/i.test(clean) && !HOUSE_GOODS_EXCLUSION_RE.test(clean)) {
    return 'property';
  }
  if (/\bland\b/i.test(clean) && !LAND_GOODS_EXCLUSION_RE.test(clean)) {
    return 'property';
  }

  // 5. Ready-made food (excluding packaged seasonings/instant mixes; never rejecting bare "kue" or bare "nasi")
  if (READY_MADE_FOOD_RE.test(clean) && !PACKAGED_SEASONING_EXCLUSION_RE.test(clean)) {
    return 'ready_made_food';
  }

  // 6. Wholesale and B2B
  if (WHOLESALE_UNAMBIGUOUS_RE.test(clean)) {
    return 'wholesale_b2b';
  }

  return null;
}

/**
 * Evaluates whether an item name should be rejected upfront before any external search or AI call.
 * Returns null if the item should be tried normally (or tried with warnings).
 */
export function evaluateCoverageGate(
  itemName: string,
  lang: Language = 'id',
): CoverageRejectionInfo | null {
  const category = detectRejectionCategory(itemName);
  if (!category) return null;
  const def = COVERAGE_REJECTION_DEFINITIONS[category];
  return {
    rejected: true,
    itemName: (itemName || '').trim(),
    category: def.category,
    categoryLabel: lang === 'en' ? def.categoryLabelEn : def.categoryLabelId,
    categoryLabelId: def.categoryLabelId,
    categoryLabelEn: def.categoryLabelEn,
    reason: lang === 'en' ? def.reasonEn : def.reasonId,
    reasonId: def.reasonId,
    reasonEn: def.reasonEn,
    guidance: lang === 'en' ? def.guidanceEn : def.guidanceId,
    guidanceId: def.guidanceId,
    guidanceEn: def.guidanceEn,
  };
}

/**
 * Re-localizes a CoverageRejectionInfo cleanly when the user toggles ID <-> EN without making a new API call.
 */
export function localizeCoverageRejection(
  rejection: CoverageRejectionInfo,
  lang: Language,
): CoverageRejectionInfo {
  const def = COVERAGE_REJECTION_DEFINITIONS[rejection.category];
  if (!def) return rejection;
  return {
    ...rejection,
    categoryLabel: lang === 'en' ? def.categoryLabelEn : def.categoryLabelId,
    reason: lang === 'en' ? def.reasonEn : def.reasonId,
    guidance: lang === 'en' ? def.guidanceEn : def.guidanceId,
  };
}

// --- Try-With-Warning Detectors (Gold, Used Vehicles, Thin Evidence) ---

const GOLD_EXPLICIT_RE =
  /\b(?:emas|logam\s*mulia|antam|ubs\s*gold|galeri\s*24|lotus\s*archi|minigold|baby\s*gold|perhiasan\s*emas|cincin\s*emas|kalung\s*emas|gelang\s*emas|anting\s*emas|liontin\s*emas|gold\s*(?:bar|bullion|coin|ingot|ring|necklace|bracelet|earring|pendant|jewelry|jewellery|chain|gram|1g|2g|5g|10g))\b/i;

const COLOR_GOLD_EXCLUSION_RE =
  /\b(?:iphone|ipad|macbook|samsung|galaxy|xiaomi|redmi|poco|oppo|vivo|realme|pixel|laptop|hp|ponsel|smartphone|sepatu|sneakers?|jam\s*tangan|rolex|casio|seiko|gitar|kamera|fujifilm|sony|canon|nikon|ps5|playstation|kulkas|sofa|honda|yamaha|vespa|mobil|motor)\b/i;

export function isGoldItemName(itemName: string): boolean {
  const clean = (itemName || '').trim();
  if (!clean) return false;
  if (GOLD_EXPLICIT_RE.test(clean)) return true;
  if (/\bgold\b/i.test(clean) && !COLOR_GOLD_EXCLUSION_RE.test(clean)) {
    return true;
  }
  return false;
}

const VEHICLE_ITEM_RE =
  /\b(?:sepeda\s*motor|motor\s*(?:bekas|matic|bebek|sport|honda|yamaha|suzuki|kawasaki|vespa)?|mobil\s*(?:bekas|honda|toyota|daihatsu|suzuki|mitsubishi|hyundai|wuling|nissan|mazda)?|vespa|nmax|pcx|vario|beat|scoopy|aerox|stylo|adv\s*1\d\d|klx|crf|cbr|ninja\s*\d|r15|r25|mt-?15|mt-?25|xmax|lexi|filano|fazzio|genio|mio|satria|gsx|avanza|xenia|brio|agya|ayla|calya|sigra|innova|fortuner|pajero|hr-?v|cr-?v|br-?v|wr-?v|xpander|terios|rush|jazz|yaris|raize|rocky|ertiga|xl7|stargazer|creta|ioniq|mobilio|livina|civic|accord|camry|corolla|civic|baleno|ignis|jimny|suv|mpv|sedan|hatchback|motorcycle|scooter|used\s*car)\b/i;

const VEHICLE_PART_EXCLUSION_RE =
  /\b(?:helm|helmet|jaket|sarung\s*tangan|ban\s*(?:luar|dalam|motor|mobil)|velg|spion|knalpot|oli|aki|busi|kampas|shockbreaker|lampu|cover\s*motor|cover\s*mobil|karpet\s*mobil|dashcam|tape\s*mobil|head\s*unit|speaker\s*mobil|stiker|holder\s*hp|gembok|jas\s*hujan|miniatur|diecast|hot\s*wheels)\b/i;

export function isUsedVehicleItem(itemName: string, declaredCondition: string): boolean {
  const clean = (itemName || '').trim();
  if (!clean) return false;
  if (!VEHICLE_ITEM_RE.test(clean) || VEHICLE_PART_EXCLUSION_RE.test(clean)) {
    return false;
  }
  const cond = (declaredCondition || '').toLowerCase();
  const isExplicitlyNew =
    /\b(baru|tersegel|bnib|brand\s*new|factory\s*sealed|new\s*sealed|open\s*box)\b/i.test(cond) &&
    !/\b(bekas|second|seken|used|preloved|like\s*new|seperti\s*baru)\b/i.test(cond);
  return !isExplicitlyNew;
}

export function buildCoverageWarnings(params: {
  itemName: string;
  declaredCondition: string;
  validPriceSourceCount: number;
  hasPihpsBenchmark: boolean;
  lang?: Language;
}): CoverageWarningItem[] {
  const { itemName, declaredCondition, validPriceSourceCount, hasPihpsBenchmark } = params;
  const lang: Language = params.lang === 'en' ? 'en' : 'id';
  const warnings: CoverageWarningItem[] = [];

  // 1. Gold warning (always visible for gold items)
  if (isGoldItemName(itemName)) {
    const messageId =
      'Harga emas mengacu pada harga emas harian, bukan pada listing marketplace. Perhiasan bisa lebih mahal karena ongkos buat.';
    const messageEn =
      'Gold prices follow the daily gold price, not marketplace listings. Jewellery can cost more because of making charges.';
    warnings.push({
      code: 'gold_benchmark',
      title: lang === 'en' ? 'Gold price benchmark notice' : 'Catatan harga emas',
      titleId: 'Catatan harga emas',
      titleEn: 'Gold price benchmark notice',
      message: lang === 'en' ? messageEn : messageId,
      messageId,
      messageEn,
    });
  }

  // 2. Used vehicle warning (OLX & Facebook Marketplace not covered yet)
  if (isUsedVehicleItem(itemName, declaredCondition)) {
    const messageId =
      'Sumber utama kendaraan bekas (OLX dan Facebook Marketplace) belum dicakup, jadi vonis ini hanya dari listing Tokopedia.';
    const messageEn =
      'The main sources for used vehicles (OLX and Facebook Marketplace) are not covered yet, so this verdict uses Tokopedia listings only.';
    warnings.push({
      code: 'used_vehicle_sources',
      title: lang === 'en' ? 'Incomplete used vehicle sources' : 'Sumber kendaraan bekas belum lengkap',
      titleId: 'Sumber kendaraan bekas belum lengkap',
      titleEn: 'Incomplete used vehicle sources',
      message: lang === 'en' ? messageEn : messageId,
      messageId,
      messageEn,
    });
  }

  // 3. Thin evidence warning (whenever non-PIHPS matching sources are fewer than 5 and > 0)
  if (!hasPihpsBenchmark && validPriceSourceCount > 0 && validPriceSourceCount < 5) {
    const n = validPriceSourceCount;
    const messageId = `Bukti tipis: hanya ${n} sumber yang cocok, jadi vonis ini kurang bisa diandalkan.`;
    const messageEn =
      n === 1
        ? 'Thin evidence: only 1 matching source, so treat this verdict with caution.'
        : `Thin evidence: only ${n} matching sources, so treat this verdict with caution.`;
    warnings.push({
      code: 'thin_evidence',
      title: lang === 'en' ? 'Thin evidence warning' : 'Peringatan bukti tipis',
      titleId: 'Peringatan bukti tipis',
      titleEn: 'Thin evidence warning',
      message: lang === 'en' ? messageEn : messageId,
      messageId,
      messageEn,
      sourceCount: n,
    });
  }

  return warnings;
}

export function localizeCoverageWarnings(
  warnings: CoverageWarningItem[] | undefined,
  lang: Language,
): CoverageWarningItem[] {
  if (!Array.isArray(warnings) || warnings.length === 0) return [];
  return warnings.map((w) => ({
    ...w,
    title: lang === 'en' ? w.titleEn : w.titleId,
    message: lang === 'en' ? w.messageEn : w.messageId,
  }));
}

// Lightweight local storage for rejected checks so History can display them without altering Firestore rules
const REJECTED_HISTORY_STORAGE_KEY = 'wargain_rejected_checks_v1';
const MAX_REJECTED_HISTORY_ITEMS = 30;

export interface RejectedCheckHistoryItem {
  id: string;
  itemName: string;
  category: CoverageRejectionCategory;
  categoryLabelId: string;
  categoryLabelEn: string;
  reasonId: string;
  reasonEn: string;
  guidanceId: string;
  guidanceEn: string;
  createdAtIso: string;
}

export function loadRejectedChecksHistory(): RejectedCheckHistoryItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(REJECTED_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RejectedCheckHistoryItem =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as RejectedCheckHistoryItem).id === 'string' &&
        typeof (item as RejectedCheckHistoryItem).itemName === 'string' &&
        typeof (item as RejectedCheckHistoryItem).category === 'string',
    );
  } catch {
    return [];
  }
}

export function recordRejectedCheckHistory(rejection: CoverageRejectionInfo): RejectedCheckHistoryItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const existing = loadRejectedChecksHistory();
    const entry: RejectedCheckHistoryItem = {
      id: `rej_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      itemName: rejection.itemName.slice(0, 160),
      category: rejection.category,
      categoryLabelId: rejection.categoryLabelId,
      categoryLabelEn: rejection.categoryLabelEn,
      reasonId: rejection.reasonId,
      reasonEn: rejection.reasonEn,
      guidanceId: rejection.guidanceId,
      guidanceEn: rejection.guidanceEn,
      createdAtIso: new Date().toISOString(),
    };
    const next = [entry, ...existing].slice(0, MAX_REJECTED_HISTORY_ITEMS);
    window.localStorage.setItem(REJECTED_HISTORY_STORAGE_KEY, JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}

export function deleteRejectedCheckHistoryItem(id: string): RejectedCheckHistoryItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const next = loadRejectedChecksHistory().filter((item) => item.id !== id);
    window.localStorage.setItem(REJECTED_HISTORY_STORAGE_KEY, JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}

export function clearRejectedChecksHistory(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(REJECTED_HISTORY_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}
