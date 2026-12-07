import type { InspectionCategoryKey, InspectionChecklistItem, Language } from '../types/tawar';

export const SELLER_CLAIM_CHECK_NOTICE = 'Penjual bilang ini bagus, tetap dicek sendiri.';
export const SELLER_CLAIM_CHECK_NOTICE_EN =
  'The seller says this is fine, check it yourself anyway.';

export function getSellerClaimCheckNotice(lang: Language = 'id'): string {
  return lang === 'en' ? SELLER_CLAIM_CHECK_NOTICE_EN : SELLER_CLAIM_CHECK_NOTICE;
}

interface TemplateItemDef {
  id: string;
  label: string;
  labelEn: string;
  claimKeywords: RegExp;
}

const CATEGORY_LABELS: Record<InspectionCategoryKey, { id: string; en: string }> = {
  kamera: { id: 'Kamera & Lensa', en: 'Cameras & Lenses' },
  hp: { id: 'HP & Ponsel', en: 'Phones & Smartphones' },
  laptop: { id: 'Laptop', en: 'Laptop' },
  elektronik_rumah: { id: 'Peralatan Rumah Tangga', en: 'Home Appliances' },
  konsol_game: { id: 'Konsol Game', en: 'Gaming Consoles' },
  kendaraan: { id: 'Motor / Mobil', en: 'Motorcycles / Cars' },
  sepeda: { id: 'Sepeda', en: 'Bicycles' },
  furnitur: { id: 'Furnitur', en: 'Furniture' },
  bahan_pangan: { id: 'Bahan Pangan & Belanjaan', en: 'Groceries & Fresh Produce' },
  umum: { id: 'Umum', en: 'General' },
};

export function isBrandNewCondition(declaredCondition?: string): boolean {
  const lower = (declaredCondition || '').trim().toLowerCase();
  if (!lower) return false;
  if (
    lower.includes('bekas') ||
    lower.includes('second') ||
    lower.includes('seken') ||
    lower.includes('seperti baru') ||
    lower.includes('used') ||
    lower.includes('like new') ||
    lower.includes('normal wear') ||
    lower.includes('with defects') ||
    lower.includes('minus') ||
    lower.includes('display') ||
    lower.includes('tanpa segel') ||
    lower.includes('open box')
  ) {
    return false;
  }
  return (
    lower.includes('baru') ||
    lower.includes('bnib') ||
    lower.includes('new') ||
    lower.includes('sealed')
  );
}

const USED_ONLY_EXTRA_RE =
  /\b(battery\s*health|kesehatan\s*baterai|bh\s*\d+|cycle\s*count|siklus\s*baterai|riwayat\s*komponen|parts\s*history|pemilik\s*lama|previous\s*owner|find\s*my|shutter\s*count|jumlah\s*jepretan|bekas\s*jatuh|keausan|odometer|reset\s*pabrik|factory\s*reset)\b/i;

const CATEGORY_TEMPLATES: Record<InspectionCategoryKey, TemplateItemDef[]> = {
  kamera: [
    {
      id: 'cam_shutter',
      label: 'Cek shutter count (jumlah jepretan) lewat menu kamera atau foto tes terakhir.',
      labelEn: 'Check the shutter count via the camera menu or a fresh test photo.',
      claimKeywords:
        /\b(shutter\s*count|sc\s*(rendah|kecil|minim|masih|sedikit|low|\d+)|jarang\s*dipakai|jepretan\s*sedikit|low\s*shutter|barely\s*used)\b/i,
    },
    {
      id: 'cam_lens',
      label: 'Lihat kaca lensa di bawah lampu untuk cek jamur, kabut, atau debu di dalam.',
      labelEn: 'Hold the lens glass under a light to check for fungus, haze, or dust inside.',
      claimKeywords:
        /\b(lensa\s*(bening|bersih|mulus|aman)|bebas\s*jamur|no\s*jamur|tidak\s*berjamur|tanpa\s*jamur|no\s*fog|bebas\s*debu|optik\s*bersih|no\s*fungus|clean\s*glass|clear\s*lens|no\s*haze)\b/i,
    },
    {
      id: 'cam_af',
      label: 'Coba fungsi autofocus di jarak dekat dan jauh, pastikan cepat dan tidak bunyi aneh.',
      labelEn: 'Test autofocus at close and far distances to make sure it locks quickly without strange noises.',
      claimKeywords:
        /\b(autofocus|auto\s*focus|af\s*(lancar|normal|cepat|ngebut|aman|tajam|fast|smooth|works)|fokus\s*(lancar|normal|aman))\b/i,
    },
    {
      id: 'cam_battery',
      label: 'Cek kondisi baterai (tidak kembung, isi daya lancar, dan tidak cepat habis).',
      labelEn: 'Check the battery condition (not swollen, charges smoothly, and holds a charge).',
      claimKeywords:
        /\b(baterai|batre|batere|battery)\b.{0,30}\b(sehat|awet|bagus|normal|aman|ori|original|masih\s*kuat|tidak\s*kembung|gak\s*kembung|good|healthy|strong|holds\s*charge)\b|\b(sehat|awet|bagus|normal|good|healthy)\b.{0,20}\b(baterai|batre|battery)\b/i,
    },
    {
      id: 'cam_slot',
      label: 'Coba slot kartu memori dengan kartu sendiri, pastikan foto terbaca dan tersimpan normal.',
      labelEn: 'Test the memory card slot with your own card to make sure photos save and read normally.',
      claimKeywords:
        /\b(slot\s*(memori|sd|kartu|card)|memori\s*card|sd\s*card)\b.{0,25}\b(normal|lancar|aman|bisa|works|fine)\b/i,
    },
    {
      id: 'cam_lcd',
      label: 'Lihat layar LCD dan jendela bidik: cek bintik mati, garis, atau layar menguning.',
      labelEn: 'Inspect the LCD screen and viewfinder for dead pixels, lines, or yellowing.',
      claimKeywords:
        /\b(lcd|layar|viewfinder|screen)\b.{0,30}\b(bening|mulus|normal|aman|no\s*vignette|tidak\s*menguning|bebas\s*garis|clean|clear|no\s*dead\s*pixel)\b/i,
    },
  ],
  hp: [
    {
      id: 'hp_battery',
      label: 'Cek battery health di pengaturan dan lihat bodi belakang agar tidak menggembung.',
      labelEn: 'Check battery health in settings and inspect the back cover to make sure it is not swollen.',
      claimKeywords:
        /\b(baterai|batre|batere|battery\s*health|bh\s*\d+|bh\s*tinggi|bh\s*aman)\b/i,
    },
    {
      id: 'hp_screen',
      label: 'Lihat layar dengan latar putih dan hitam polos untuk cek titik mati (dead pixel) atau bayangan (burn-in).',
      labelEn: 'View the screen on plain white and black backgrounds to check for dead pixels or burn-in.',
      claimKeywords:
        /\b(layar|lcd|oled|amoled|screen)\b.{0,30}\b(mulus|bening|ori|original|aman|no\s*burn|bebas\s*shadow|no\s*shadow|no\s*dead|clean|flawless)\b|\b(no\s*shadow|no\s*burn\s*in|tanpa\s*shadow|no\s*dead\s*pixel)\b/i,
    },
    {
      id: 'hp_camera',
      label: 'Coba kamera depan dan belakang untuk foto, video, fokus, serta lampu kilat.',
      labelEn: 'Test both front and rear cameras for photos, video, focus, and flash.',
      claimKeywords:
        /\b(kamera\s*(bening|jernih|normal|aman|bagus)|camera\s*(normal|ok|bagus|clear|works|great))\b/i,
    },
    {
      id: 'hp_audio',
      label: 'Coba speaker atas-bawah dan rekam suara singkat untuk cek mikrofon.',
      labelEn: 'Test the top and bottom speakers and record a short voice clip to check the microphone.',
      claimKeywords:
        /\b(speaker|mikrofon|mic|suara|audio)\b.{0,25}\b(jernih|normal|aman|bagus|kencang|lancar|clear|loud|works)\b/i,
    },
    {
      id: 'hp_charging',
      label: 'Coba colok kabel di port charging, pastikan tidak longgar dan langsung mengisi daya.',
      labelEn: 'Plug a cable into the charging port to make sure it fits snugly and charges right away.',
      claimKeywords:
        /\b(port|charging|cas|charger|fast\s*charging|casan)\b.{0,25}\b(normal|lancar|aman|ngecas|cepat|bagus|works|tight)\b/i,
    },
    {
      id: 'hp_imei',
      label: 'Cek sinyal kartu SIM dan cocokkan nomor IMEI di pengaturan dengan kotak atau laman resmi.',
      labelEn: 'Test SIM card signal and match the IMEI number in settings with the box or official registry.',
      claimKeywords:
        /\b(imei\s*(resmi|aman|terdaftar|kemenperin|beacukai|bea\s*cukai|all\s*operator|registered|clean|unlocked)|sinyal\s*(aman|all\s*operator|on|lancar)|ibox|sein|tam\s*resmi)\b/i,
    },
  ],
  laptop: [
    {
      id: 'lap_battery',
      label: 'Cek battery health dan coba pakai tanpa colokan beberapa menit untuk lihat daya tahannya.',
      labelEn: 'Check battery health and run the laptop unplugged for a few minutes to see how well it holds charge.',
      claimKeywords:
        /\b(baterai|batre|batere|battery\s*health|cc\s*rendah|cycle\s*count|low\s*cycle)\b/i,
    },
    {
      id: 'lap_keyboard',
      label: 'Coba tekan semua tombol keyboard satu per satu serta coba trackpad di seluruh area.',
      labelEn: 'Press every keyboard key one by one and test the trackpad across its entire surface.',
      claimKeywords:
        /\b(keyboard|tombol|trackpad|touchpad)\b.{0,25}\b(empuk|normal|aman|lancar|semua\s*fungsi|works|responsive)\b/i,
    },
    {
      id: 'lap_screen',
      label: 'Lihat layar dari beberapa sudut untuk cek titik mati, noda putih, dan engsel yang longgar.',
      labelEn: 'Look at the screen from several angles to check for dead pixels, white spots, and loose hinges.',
      claimKeywords:
        /\b(layar|lcd|display|engsel|screen|hinge)\b.{0,30}\b(mulus|bening|normal|aman|no\s*white\s*spot|kokoh|kencang|tight|clean)\b/i,
    },
    {
      id: 'lap_ports',
      label: 'Coba semua port (USB, pengisi daya, HDMI, audio) dengan kabel atau perangkat langsung.',
      labelEn: 'Test all ports (USB, charger, HDMI, audio) with actual cables or devices.',
      claimKeywords:
        /\b(port|usb|hdmi|thunderbolt|type\s*c)\b.{0,25}\b(normal|aman|lancar|semua\s*jalan|fungsi|works)\b/i,
    },
    {
      id: 'lap_fan',
      label: 'Dengarkan suara kipas dan rasakan suhu bodi saat membuka beberapa aplikasi sekaligus.',
      labelEn: 'Listen to the fan noise and feel the body temperature while opening several apps at once.',
      claimKeywords:
        /\b(kipas|fan|suhu|adem|tidak\s*panas|gak\s*panas|overheat|quiet|cool)\b/i,
    },
    {
      id: 'lap_storage',
      label: 'Cek kapasitas serta kondisi SSD dan RAM di pengaturan sistem agar cocok dengan keterangan penjual.',
      labelEn: 'Check SSD and RAM capacity and health in system settings to make sure they match the listing.',
      claimKeywords:
        /\b(ssd|ram|storage|penyimpanan)\b.{0,25}\b(sehat|normal|aman|ori|upgrade|kencang|100%|healthy|fast)\b/i,
    },
  ],
  kendaraan: [
    {
      id: 'veh_odo',
      label: 'Lihat angka odometer dan bandingkan keausan setir, pedal, atau grip dengan jarak tempuhnya.',
      labelEn: 'Check the odometer reading and compare wear on the steering wheel, pedals, or grips against the mileage.',
      claimKeywords:
        /\b(odometer|km\s*(rendah|asli|ori|minim|jarang\s*pakai|low)|kilometer\s*(rendah|asli)|low\s*mileage)\b/i,
    },
    {
      id: 'veh_oil',
      label: 'Cek kondisi oli mesin dan lihat bagian bawah mesin untuk cek apakah ada rembesan.',
      labelEn: 'Check the engine oil condition and look underneath the engine for any oil leaks or seepage.',
      claimKeywords:
        /\b(oli\s*(baru|rutin|aman)|mesin\s*(kering|halus|sehat|terawat|no\s*rembes)|bebas\s*rembes|tidak\s*rembes|no\s*leak|dry\s*engine|smooth\s*engine)\b/i,
    },
    {
      id: 'veh_tires',
      label: 'Lihat kondisi ban: ketebalan alur, retak halus, dan tahun produksi di dinding ban.',
      labelEn: 'Inspect the tires: tread depth, fine cracks, and the production year stamped on the sidewall.',
      claimKeywords:
        /\b(ban\s*(tebal|baru|bagus|aman|masih\s*tebal|90%|95%)|tires?\s*(new|thick|good))\b/i,
    },
    {
      id: 'veh_lights',
      label: 'Coba semua lampu (dekat, jauh, sein, rem) dan bunyikan klakson.',
      labelEn: 'Test all lights (low beam, high beam, turn signals, brake light) and sound the horn.',
      claimKeywords:
        /\b(lampu|kelistrikan|klakson|lights?|horn)\b.{0,25}\b(nyala|normal|aman|semua\s*hidup|berfungsi|works)\b/i,
    },
    {
      id: 'veh_docs',
      label: 'Cek surat-surat (STNK, BPKB, faktur) serta cocokkan nomor rangka dan nomor mesin.',
      labelEn: 'Check all vehicle papers (registration, title, invoice) and match the frame and engine numbers.',
      claimKeywords:
        /\b(surat|stnk|bpkb|pajak\s*(hidup|panjang|taat|on)|surat\s*lengkap|dokumen\s*lengkap|complete\s*papers|tax\s*active)\b/i,
    },
    {
      id: 'veh_service',
      label: 'Lihat buku atau catatan riwayat servis berkala di bengkel.',
      labelEn: 'Review the service book or regular maintenance records from the workshop.',
      claimKeywords:
        /\b(servis\s*(rutin|resmi|berkala|teratur)|service\s*record|record\s*bengkel\s*resmi|terawat|well\s*maintained)\b/i,
    },
  ],
  sepeda: [
    {
      id: 'bike_brake',
      label: 'Coba rem depan dan belakang sambil didorong, pastikan pakem dan tidak berdecit keras.',
      labelEn: 'Test front and rear brakes while rolling the bike to make sure they grip firmly without loud squealing.',
      claimKeywords:
        /\b(rem\s*(pakem|normal|aman|baru|bagus|hidrolik\s*aman)|brakes?\s*(sharp|good|normal))\b/i,
    },
    {
      id: 'bike_chain',
      label: 'Lihat rantai dan gir: cek apakah berkarat, aus, atau melompat saat dikayuh.',
      labelEn: 'Inspect the chain and gears for rust, wear, or skipping when pedaling.',
      claimKeywords:
        /\b(rantai|gir|gear|sprocket|drivetrain|chain)\b.{0,25}\b(bersih|baru|aman|halus|normal|tidak\s*karat|clean|smooth|no\s*rust)\b/i,
    },
    {
      id: 'bike_tires',
      label: 'Cek kondisi ban luar dan dalam, serta putar roda untuk lihat velg tidak peyang.',
      labelEn: 'Check the tires and tubes, and spin the wheels to make sure the rims are straight and true.',
      claimKeywords:
        /\b(ban\s*(tebal|baru|bagus|aman)|velg\s*(lurus|aman|tidak\s*peyang)|rims?\s*true)\b/i,
    },
    {
      id: 'bike_frame',
      label: 'Lihat rangka (frame) terutama di sambungan las untuk cek retak atau penyok.',
      labelEn: 'Inspect the frame, especially around weld joints, for cracks or dents.',
      claimKeywords:
        /\b(frame|rangka)\b.{0,25}\b(mulus|aman|no\s*retak|tidak\s*retak|kokoh|tanpa\s*penyok|no\s*crack|no\s*dent)\b/i,
    },
    {
      id: 'bike_shifter',
      label: 'Coba pindah semua gigi (shifter) dari ringan ke berat, pastikan halus dan tidak tersangkut.',
      labelEn: 'Shift through all gears from lowest to highest to make sure shifting is smooth and does not jam.',
      claimKeywords:
        /\b(shifter|operan|gigi|rd|fd|groupset)\b.{0,25}\b(halus|normal|lancar|aman|akurat|smooth|crisp)\b/i,
    },
  ],
  furnitur: [
    {
      id: 'fur_stability',
      label: 'Coba goyangkan barang untuk cek kestabilan kaki dan rangkanya agar tidak goyang.',
      labelEn: 'Gently rock the piece to check that the legs and frame are stable and do not wobble.',
      claimKeywords:
        /\b(kokoh|kuat|stabil|tidak\s*goyang|gak\s*goyang|kayu\s*solid|sturdy|solid|stable|no\s*wobble)\b/i,
    },
    {
      id: 'fur_joints',
      label: 'Lihat setiap sambungan, baut, engsel, atau rel laci apakah masih rapat dan lancar dibuka.',
      labelEn: 'Check all joints, bolts, hinges, and drawer rails to make sure they are tight and open smoothly.',
      claimKeywords:
        /\b(sambungan|engsel|laci|baut|pintu|hinges?|drawers?|joints?)\b.{0,25}\b(rapat|lancar|aman|bagus|normal|smooth|tight)\b/i,
    },
    {
      id: 'fur_surface',
      label: 'Lihat seluruh permukaan untuk cek noda membandel, goresan, atau lapisan mengelupas.',
      labelEn: 'Inspect all surfaces for stubborn stains, deep scratches, or peeling finish.',
      claimKeywords:
        /\b(mulus|bersih|tanpa\s*noda|no\s*noda|tidak\s*baret|bebas\s*gores|seperti\s*baru|no\s*stain|no\s*scratch|like\s*new)\b/i,
    },
    {
      id: 'fur_odor',
      label: 'Cium bagian dalam laci, kain, atau busa untuk cek bau apek, lembap, atau jamur.',
      labelEn: 'Check inside drawers, fabric, or foam for musty odors, dampness, or mold.',
      claimKeywords:
        /\b(tidak\s*bau|wangi|bersih|bebas\s*jamur|kering|terawat|bebas\s*asap|odor\s*free|smoke\s*free|clean)\b/i,
    },
  ],
  elektronik_rumah: [
    {
      id: 'app_compressor',
      label: 'Nyalakan unit dan dengar suara kompresor atau mesin utama, pastikan halus dan suhu dingin/panas tercapai normal.',
      labelEn: 'Turn on the unit and listen to the compressor or main motor to make sure it runs quietly and reaches the target temperature.',
      claimKeywords:
        /\b(dingin|cepat\s*dingin|kompresor|mesin\s*(halus|sehat|normal|aman)|beku|fungsi\s*normal|cools\s*well|compressor|quiet)\b/i,
    },
    {
      id: 'app_seal',
      label: 'Periksa karet pintu atau penutup di seluruh tepi, pastikan menempel rapat, tidak getas, dan tidak bocor.',
      labelEn: 'Inspect the door rubber gasket or seal around all edges to make sure it closes tightly without cracks or leaks.',
      claimKeywords:
        /\b(karet\s*(rapat|bagus|aman|utuh)|pintu\s*rapat|tidak\s*bocor|bebas\s*bocor|seal|gasket|tight)\b/i,
    },
    {
      id: 'app_interior',
      label: 'Cek rak dalam, laci, dan dinding bagian dalam untuk memastikan tidak ada retak, karat, atau bau menyengat.',
      labelEn: 'Check the interior shelves, drawers, and inner walls to make sure there are no cracks, rust, or strong odors.',
      claimKeywords:
        /\b(rak\s*lengkap|bersih|mulus|tidak\s*karat|bebas\s*karat|tidak\s*bau|clean|complete\s*shelves|rust\s*free)\b/i,
    },
    {
      id: 'app_power',
      label: 'Coba semua tombol panel pengaturan, lampu indikator, dan kabel listrik agar berfungsi stabil tanpa kedip error.',
      labelEn: 'Test all control panel buttons, indicator lights, and the power cord to make sure everything works steadily without error blinks.',
      claimKeywords:
        /\b(tombol\s*normal|panel\s*normal|listrik\s*aman|hemat\s*listrik|inverter|works\s*perfectly)\b/i,
    },
  ],
  konsol_game: [
    {
      id: 'con_fan',
      label: 'Jalankan game berat beberapa menit untuk cek suara kipas pendingin tidak menderu kasar dan mesin tidak overheat.',
      labelEn: 'Run a demanding game for a few minutes to make sure the cooling fan does not roar loudly and the console does not overheat.',
      claimKeywords:
        /\b(adem|tidak\s*overheat|kipas\s*(halus|aman|normal)|suhu\s*aman|no\s*overheat|quiet\s*fan|runs\s*cool)\b/i,
    },
    {
      id: 'con_ports',
      label: 'Goyangkan pelan kabel di port HDMI, port USB, dan kabel power untuk memastikan gambar di TV tidak berkedip atau putus.',
      labelEn: 'Check the HDMI port, USB ports, and power connector to make sure they sit tight and the TV picture does not flicker or drop.',
      claimKeywords:
        /\b(hdmi\s*(normal|aman)|port\s*(aman|normal|lengkap)|tampil\s*normal|no\s*flicker)\b/i,
    },
    {
      id: 'con_controller',
      label: 'Coba semua tombol dan gerakan analog stik (controller) untuk memastikan tidak jalan sendiri (analog drift).',
      labelEn: 'Test all buttons and controller thumbsticks to make sure there is zero analog stick drift.',
      claimKeywords:
        /\b(stik\s*(normal|ori|original|aman|mulus)|no\s*drift|bebas\s*drift|analog\s*(aman|normal)|controller\s*ori)\b/i,
    },
    {
      id: 'con_online',
      label: 'Pastikan konsol bisa masuk ke layanan akun online resmi (PSN / Nintendo / Xbox) dan tidak terkena banned mesin.',
      labelEn: 'Confirm the console can sign in to official online services (PSN / Nintendo / Xbox) and is not hardware-banned.',
      claimKeywords:
        /\b(online\s*(aman|lancar)|bisa\s*online|tidak\s*banned|no\s*banned|aman\s*psn|original\s*firmware|ofw)\b/i,
    },
    {
      id: 'con_drive',
      label: 'Cek segel baut bodi masih utuh (belum pernah bongkar servis mesin) dan coba slot kaset/disc bila ada.',
      labelEn: 'Check that the factory warranty seal over the screw is intact and test the disc drive or cartridge slot if equipped.',
      claimKeywords:
        /\b(segel\s*(utuh|ori|resmi|sony)|belum\s*pernah\s*(bongkar|servis)|disc\s*lancar|kaset\s*lancar|factory\s*seal)\b/i,
    },
  ],
  bahan_pangan: [
    {
      id: 'food_freshness',
      label: 'Cek kesegaran langsung: warna cerah alami, tekstur masih kencang atau kering sesuai jenisnya, tidak layu, memar, atau berjamur.',
      labelEn: 'Check freshness in person: natural bright color, firm or dry texture for the item type, with no wilting, bruising, or mold.',
      claimKeywords: /\b(segar|fresh|baru\s*panen|baru\s*potong|baru\s*datang|pulen|bagus|super|grade\s*a)\b/i,
    },
    {
      id: 'food_odor',
      label: 'Cium aromanya dari dekat: pastikan bau masih segar alami, tidak amis menyengat, tengik, asam, atau apek.',
      labelEn: 'Smell it up close: make sure the aroma is naturally fresh, with no strong sour, rancid, fishy, or musty odor.',
      claimKeywords: /\b(tidak\s*bau|harum|wangi|segar|fresh|tidak\s*tengik|tidak\s*apek|no\s*odor)\b/i,
    },
    {
      id: 'food_weight',
      label: 'Perhatikan jarum atau angka timbangan saat penjual menimbang agar berat bersih sesuai pesanan dan tidak dicampur air atau es berlebih.',
      labelEn: 'Watch the scale reading while the seller weighs your order to make sure the net weight is honest without excess water or ice.',
      claimKeywords: /\b(timbangan\s*(pas|jujur|akurat)|berat\s*(pas|penuh|bersih)|full\s*weight|accurate\s*scale)\b/i,
    },
    {
      id: 'food_packaging',
      label: 'Untuk barang kemasan atau curah (beras, gula, minyak, telur), cek kemasan utuh tidak bocor, bebas kutu atau kotoran, serta cek tanggal kedaluwarsa bila ada.',
      labelEn: 'For packaged or bulk staples (rice, sugar, oil, eggs), check for intact non-leaking packaging, no pests or debris, and check the expiry date if labeled.',
      claimKeywords: /\b(bersih|tanpa\s*kutu|bebas\s*kutu|expired\s*panjang|stok\s*baru|utuh|tidak\s*pecah|tidak\s*bocor|fresh\s*stock)\b/i,
    },
  ],
  umum: [
    {
      id: 'gen_physical',
      label: 'Lihat kondisi fisik menyeluruh dari semua sisi untuk cek goresan, retak, atau penyok.',
      labelEn: 'Inspect the overall physical condition from all sides for scratches, cracks, or dents.',
      claimKeywords:
        /\b(mulus|like\s*new|seperti\s*baru|tanpa\s*cacat|no\s*minus|fisik\s*(bagus|aman|9\d%)|terawat|mint\s*condition|good\s*condition|flawless)\b/i,
    },
    {
      id: 'gen_completeness',
      label: 'Cek kelengkapan barang sesuai keterangan penjual, seperti dus asli, label, atau perlengkapan bawaan.',
      labelEn: 'Check that everything promised by the seller is included, such as the original box, tags, or included accessories.',
      claimKeywords:
        /\b(fullset|full\s*set|lengkap|komplit|dus\s*ada|box\s*ada|kotak\s*asli|complete\s*box|original\s*accessories)\b/i,
    },
    {
      id: 'gen_function',
      label: 'Coba langsung fungsi utama barang beberapa menit sebelum membayar.',
      labelEn: 'Test the item’s main functions yourself for a few minutes before paying.',
      claimKeywords:
        /\b(fungsi\s*(normal|lancar|aman|100%)|normal\s*semua|lancar\s*jaya|siap\s*pakai|no\s*kendala|works\s*perfectly|100%\s*working|fully\s*functional)\b/i,
    },
    {
      id: 'gen_receipt',
      label: 'Lihat bukti pembelian, nota toko, atau kartu garansi bila penjual menyebut masih bergaransi.',
      labelEn: 'Ask to see the purchase receipt, store invoice, or warranty card if the seller claims it is under warranty.',
      claimKeywords:
        /\b(garansi|nota|struk|invoice|baru\s*beli|resmi|kartu\s*garansi|warranty|receipt)\b/i,
    },
  ],
};

const CATEGORY_TEMPLATES_NEW: Record<InspectionCategoryKey, TemplateItemDef[]> = {
  hp: [
    {
      id: 'hp_new_seal',
      label: 'Periksa segel pabrik di kotak masih utuh, rapi, tidak sobek, dan bukan segel tempelan ulang (repack).',
      labelEn: 'Check that the factory box seal is completely intact, neat, and not tampered with or repackaged.',
      claimKeywords: /\b(segel|sealed|bnib|segel\s*utuh|green\s*peel|ori\s*segel|factory\s*seal)\b/i,
    },
    {
      id: 'hp_new_imei',
      label: 'Cocokkan nomor IMEI dan nomor seri di kotak dengan situs resmi merek/Kemenperin untuk memastikan asli dan belum aktif.',
      labelEn: 'Check the IMEI and serial number on the box on the official brand warranty site to confirm it is genuine and not yet activated.',
      claimKeywords: /\b(imei\s*(resmi|terdaftar|kemenperin|aman|registered)|nomor\s*seri|serial\s*number|belum\s*aktif)\b/i,
    },
    {
      id: 'hp_new_warranty',
      label: 'Pastikan ada stiker/kartu garansi distributor resmi (seperti iBox, SEIN, TAM, atau garansi resmi merek) serta nota pembelian.',
      labelEn: 'Confirm an official warranty card or distributor sticker and official store invoice are included.',
      claimKeywords: /\b(garansi\s*resmi|ibox|sein|tam|official\s*warranty|kartu\s*garansi|nota\s*resmi)\b/i,
    },
    {
      id: 'hp_new_authenticity',
      label: 'Periksa cetakan label, logo merek, warna, dan spesifikasi kapasitas (GB) di kotak agar 100% asli dan sesuai pesanan.',
      labelEn: 'Check the box printing, brand logo, color, and storage capacity label to confirm it is genuine and matches your order.',
      claimKeywords: /\b(asli|original|ori|authentic|genuine|resmi)\b/i,
    },
    {
      id: 'hp_new_accessories',
      label: 'Saat kotak dibuka (video unboxing), pastikan seluruh kelengkapan bawaan pabrik (kabel, buku panduan, SIM ejector) lengkap tanpa ditukar.',
      labelEn: 'When opening the box (record an unboxing video), check that all factory-included accessories (cable, manuals, SIM tool) are complete and original.',
      claimKeywords: /\b(kelengkapan|fullset|kabel\s*ori|complete\s*box|factory\s*accessories)\b/i,
    },
  ],
  kamera: [
    {
      id: 'cam_new_seal',
      label: 'Periksa segel pabrik di kotak kamera/lensa masih utuh dan belum pernah dibuka atau dikemas ulang.',
      labelEn: 'Check that the factory seal on the camera or lens box is intact and has not been opened or repackaged.',
      claimKeywords: /\b(segel|sealed|bnib|factory\s*seal|baru\s*segel)\b/i,
    },
    {
      id: 'cam_new_warranty',
      label: 'Pastikan kartu garansi resmi distributor (seperti Sony Indonesia, Fujifilm Indonesia, atau Canon Datascrip) dan nota toko tersedia.',
      labelEn: 'Confirm the official distributor warranty card and store purchase invoice are included.',
      claimKeywords: /\b(garansi\s*resmi|kartu\s*garansi|official\s*warranty|distributor\s*resmi)\b/i,
    },
    {
      id: 'cam_new_serial',
      label: 'Cocokkan nomor seri pada kotak, kartu garansi, dan bodi unit saat unboxing agar sama persis.',
      labelEn: 'Match the serial number on the box, warranty card, and camera body during unboxing.',
      claimKeywords: /\b(nomor\s*seri|serial\s*number|tembus|matching\s*serial)\b/i,
    },
    {
      id: 'cam_new_accessories',
      label: 'Pastikan seluruh kelengkapan pabrik (baterai asli, strap, tutup bodi/lensa, kabel, buku panduan) lengkap dalam bungkus baru.',
      labelEn: 'Check that all factory accessories (original battery, strap, body/lens caps, cables, manuals) are complete in new wrapping.',
      claimKeywords: /\b(fullset|lengkap|baterai\s*ori|complete\s*box|accessories)\b/i,
    },
    {
      id: 'cam_new_box',
      label: 'Periksa kondisi dus luar dan unit saat dibuka tidak ada penyok akibat pengiriman serta lensa bebas debu/cacat pabrik.',
      labelEn: 'Inspect the outer box and unit upon unboxing for any shipping dents or factory defects.',
      claimKeywords: /\b(mulus|tanpa\s*cacat|dus\s*mulus|no\s*defect)\b/i,
    },
  ],
  laptop: [
    {
      id: 'lap_new_seal',
      label: 'Periksa segel pabrik asli di kotak laptop masih utuh dan bukan barang display atau bungkus ulang.',
      labelEn: 'Check that the factory seal on the laptop box is intact and it is not a store display or repackaged unit.',
      claimKeywords: /\b(segel|sealed|bnib|factory\s*seal|bukan\s*display)\b/i,
    },
    {
      id: 'lap_new_serial',
      label: 'Cek nomor seri di label kotak lewat situs garansi resmi merek untuk memastikan garansi belum berjalan.',
      labelEn: 'Check the serial number on the box label on the brand’s official warranty site to confirm coverage has not started early.',
      claimKeywords: /\b(nomor\s*seri|serial\s*number|belum\s*aktif|garansi\s*resmi|official\s*warranty)\b/i,
    },
    {
      id: 'lap_new_spec',
      label: 'Cocokkan label spesifikasi kotak (prosesor, RAM, SSD, ukuran layar, dan kode model) dengan pesanan Anda.',
      labelEn: 'Match the box spec sticker (processor, RAM, SSD, screen size, and model code) with your exact order.',
      claimKeywords: /\b(spek|spesifikasi|ram|ssd|model\s*resmi|specs)\b/i,
    },
    {
      id: 'lap_new_accessories',
      label: 'Pastikan adaptor charger asli pabrik, kabel daya, kartu garansi resmi, dan nota pembelian lengkap di dalam kotak.',
      labelEn: 'Confirm the original factory charger, power cord, official warranty card, and store invoice are complete inside the box.',
      claimKeywords: /\b(charger\s*ori|kelengkapan|kartu\s*garansi|nota|invoice|complete)\b/i,
    },
  ],
  elektronik_rumah: [
    {
      id: 'app_new_seal',
      label: 'Periksa kemasan dus, tali pengikat pabrik, dan segel plastik masih utuh serta unit belum pernah dipakai atau dipajang.',
      labelEn: 'Check that the outer box, factory strapping, and protective seals are intact and the unit is not a used or display model.',
      claimKeywords: /\b(segel|baru\s*dus|bukan\s*display|sealed|bnib|factory\s*seal)\b/i,
    },
    {
      id: 'app_new_warranty',
      label: 'Pastikan kartu garansi resmi (termasuk garansi kompresor/motor) dan nota toko resmi terlampir untuk klaim servis.',
      labelEn: 'Confirm the official warranty card (including compressor or motor warranty) and store receipt are included.',
      claimKeywords: /\b(garansi\s*resmi|garansi\s*kompresor|kartu\s*garansi|official\s*warranty)\b/i,
    },
    {
      id: 'app_new_model',
      label: 'Cocokkan kode model, kapasitas (liter/PK/kg), dan label SNI pada kardus serta bodi unit dengan pesanan.',
      labelEn: 'Match the model code, capacity, and official safety label on the box and unit with your order.',
      claimKeywords: /\b(model|kapasitas|sni|resmi|kapasitas\s*sesuai)\b/i,
    },
    {
      id: 'app_new_delivery',
      label: 'Cek bodi luar dan rak/aksesoris bawaan saat barang tiba agar tidak ada penyok pengiriman atau bagian yang kurang.',
      labelEn: 'Inspect the exterior body and included shelves or accessories on delivery to make sure there are no shipping dents or missing parts.',
      claimKeywords: /\b(mulus|tidak\s*penyok|rak\s*lengkap|no\s*dent|complete)\b/i,
    },
  ],
  konsol_game: [
    {
      id: 'con_new_seal',
      label: 'Periksa segel pabrik asli pada kotak konsol masih utuh, rapi, dan belum pernah dibuka atau dikemas ulang.',
      labelEn: 'Check that the original factory seal on the console box is intact and has not been opened or repackaged.',
      claimKeywords: /\b(segel|sealed|bnib|segel\s*sony|factory\s*seal)\b/i,
    },
    {
      id: 'con_new_region',
      label: 'Pastikan kode wilayah (region resmi Indonesia/Asia) dan kartu garansi resmi distributor sesuai dengan keterangan penjual.',
      labelEn: 'Confirm the official region code and official distributor warranty card match the seller’s listing.',
      claimKeywords: /\b(garansi\s*resmi|garansi\s*sony|region\s*3|reg\s*3|official\s*warranty)\b/i,
    },
    {
      id: 'con_new_serial',
      label: 'Cocokkan nomor seri di dus luar dengan nomor seri pada bodi konsol dan nota pembelian saat unboxing.',
      labelEn: 'Match the serial number on the outer box with the console body and purchase invoice during unboxing.',
      claimKeywords: /\b(nomor\s*seri|serial\s*number|nota|invoice)\b/i,
    },
    {
      id: 'con_new_accessories',
      label: 'Pastikan semua perlengkapan pabrik baru lengkap (stik/controller asli, kabel HDMI, kabel power, kabel USB, dudukan/stand).',
      labelEn: 'Confirm all brand-new factory accessories are included (original controller, HDMI cable, power cord, USB cable, stand).',
      claimKeywords: /\b(lengkap|fullset|stik\s*ori|complete\s*box|accessories)\b/i,
    },
  ],
  kendaraan: [
    {
      id: 'veh_new_dealer',
      label: 'Pastikan pembelian melalui dealer resmi dengan surat pemesanan kendaraan (SPK), faktur resmi, dan buku garansi pabrik.',
      labelEn: 'Confirm the purchase is through an authorized dealer with official order papers, invoice, and factory warranty book.',
      claimKeywords: /\b(dealer\s*resmi|garansi\s*resmi|faktur|spk|official\s*dealer)\b/i,
    },
    {
      id: 'veh_new_vin',
      label: 'Cocokkan nomor rangka, nomor mesin, dan tahun perakitan (NIK) dengan faktur resmi sebelum serah terima.',
      labelEn: 'Match the frame number, engine number, and production year with the official invoice before handover.',
      claimKeywords: /\b(nik|tahun\s*rakit|nomor\s*rangka|nomor\s*mesin|vin)\b/i,
    },
    {
      id: 'veh_new_pdi',
      label: 'Periksa bodi cat, lampu, kelengkapan kunci cadangan, toolkit, dan dokumen pengurusan STNK/BPKB.',
      labelEn: 'Inspect the paint finish, lights, spare keys, toolkit, and registration paperwork.',
      claimKeywords: /\b(mulus|kunci\s*cadangan|stnk|bpkb|lengkap)\b/i,
    },
  ],
  sepeda: [
    {
      id: 'bike_new_seal',
      label: 'Pastikan sepeda baru masih dalam kardus pabrik atau dirakit resmi dengan kartu garansi rangka (frame) asli.',
      labelEn: 'Confirm the brand-new bike is factory-boxed or officially assembled with the original frame warranty card.',
      claimKeywords: /\b(garansi\s*resmi|baru\s*dus|cardus|warranty|sealed)\b/i,
    },
    {
      id: 'bike_new_spec',
      label: 'Cocokkan ukuran rangka (size), warna, dan spesifikasi groupset/komponen bawaan dengan brosur resmi pabrik.',
      labelEn: 'Match the frame size, color, and factory groupset specs against the official manufacturer spec sheet.',
      claimKeywords: /\b(size|ukuran|groupset|asli|original|resmi)\b/i,
    },
    {
      id: 'bike_new_parts',
      label: 'Periksa tidak ada lecet pengiriman pada rangka dan semua kelengkapan bawaan (pedal, reflektor, buku panduan) lengkap.',
      labelEn: 'Check the frame for shipping scratches and make sure all factory accessories (pedals, reflectors, manual) are included.',
      claimKeywords: /\b(mulus|lengkap|tanpa\s*lecet|complete)\b/i,
    },
  ],
  furnitur: [
    {
      id: 'fur_new_packaging',
      label: 'Periksa kemasan pabrik masih rapi, belum pernah dipakai/dipajang, dan bebas penyok atau sobek akibat pengiriman.',
      labelEn: 'Check that the factory packaging is neat, never used or displayed, and free of shipping dents or tears.',
      claimKeywords: /\b(baru|segel|bukan\s*display|sealed|new\s*in\s*box)\b/i,
    },
    {
      id: 'fur_new_parts',
      label: 'Cek kelengkapan semua panel, baut, engsel, panduan perakitan, dan ukuran dimensi sesuai spesifikasi katalog.',
      labelEn: 'Check that all panels, bolts, hinges, assembly instructions, and dimensions match the catalog specs.',
      claimKeywords: /\b(lengkap|baut|dimensi|ukuran|complete)\b/i,
    },
    {
      id: 'fur_new_warranty',
      label: 'Pastikan nota pembelian dan ketentuan garansi atau tukar barang rusak saat pengiriman tertulis jelas.',
      labelEn: 'Confirm the purchase receipt and warranty or transit-damage replacement policy are clearly stated.',
      claimKeywords: /\b(garansi|nota|invoice|warranty|receipt)\b/i,
    },
  ],
  bahan_pangan: [
    {
      id: 'food_new_freshness',
      label: 'Cek kesegaran barang langsung di tempat: warna cerah alami, tekstur baik (tidak layu, lembek, memar, atau berjamur), dan bersih.',
      labelEn: 'Check freshness in person: natural bright color, good texture (no wilting, mushiness, bruising, or mold), and clean appearance.',
      claimKeywords: /\b(segar|fresh|baru\s*panen|baru\s*potong|baru\s*datang|pulen|super|grade\s*a)\b/i,
    },
    {
      id: 'food_new_odor',
      label: 'Cium aromanya untuk memastikan masih segar dan layak konsumsi, tidak tengik, asam, apek, atau amis menyengat.',
      labelEn: 'Smell the item to make sure it is fresh and fit to eat, with no rancid, sour, musty, or overly fishy odor.',
      claimKeywords: /\b(tidak\s*bau|harum|wangi|segar|fresh|tidak\s*tengik|tidak\s*apek|no\s*odor)\b/i,
    },
    {
      id: 'food_new_weight',
      label: 'Amati timbangan dan ukuran satuan secara langsung agar berat bersih sesuai (misalnya pas 1 kg atau 1 liter) tanpa tambahan air atau potongan tidak layak.',
      labelEn: 'Watch the scale or volume measure directly so you get the full net weight or volume without extra water or waste trimmings.',
      claimKeywords: /\b(timbangan\s*(pas|jujur|akurat)|berat\s*(pas|penuh|bersih)|full\s*weight|accurate\s*scale)\b/i,
    },
    {
      id: 'food_new_expiry',
      label: 'Untuk bahan pangan kemasan (minyak, gula, beras, telur), cek kemasan bersih tidak bocor, tidak ada kutu atau cangkang retak, serta periksa tanggal kedaluwarsa.',
      labelEn: 'For packaged or bulk groceries (oil, sugar, rice, eggs), check that the pack is clean and leak-free, with no pests or cracked shells, and check any expiry date.',
      claimKeywords: /\b(bersih|tanpa\s*kutu|bebas\s*kutu|expired\s*panjang|stok\s*baru|utuh|tidak\s*pecah|tidak\s*bocor|fresh\s*stock)\b/i,
    },
  ],
  umum: [
    {
      id: 'gen_new_seal',
      label: 'Periksa segel pabrik dan kemasan luar masih utuh, rapi, tidak sobek, dan bukan barang kemas ulang (repack).',
      labelEn: 'Check that the factory seal and outer packaging are intact, neat, and not tampered with or repackaged.',
      claimKeywords: /\b(segel|sealed|bnib|factory\s*seal|utuh)\b/i,
    },
    {
      id: 'gen_new_authenticity',
      label: 'Pastikan keaslian produk lewat label merek, nomor seri/kode produksi, atau stiker hologram resmi.',
      labelEn: 'Check product authenticity via brand labels, serial or batch codes, or official hologram stickers.',
      claimKeywords: /\b(asli|ori|original|authentic|genuine|resmi)\b/i,
    },
    {
      id: 'gen_new_warranty',
      label: 'Pastikan kartu garansi resmi dan nota pembelian dari toko tersedia untuk kemudahan klaim bila ada cacat pabrik.',
      labelEn: 'Confirm an official warranty card and store invoice are included in case of any factory defect.',
      claimKeywords: /\b(garansi|nota|struk|invoice|kartu\s*garansi|warranty|receipt)\b/i,
    },
    {
      id: 'gen_new_completeness',
      label: 'Saat unboxing (rekam video), cek seluruh isi dan aksesoris bawaan pabrik lengkap serta tidak ada kerusakan pengiriman.',
      labelEn: 'When unboxing (record a video), confirm all factory accessories are complete and there is no shipping damage.',
      claimKeywords: /\b(lengkap|fullset|complete\s*box|accessories|mulus)\b/i,
    },
  ],
};

/**
 * Deterministically maps item name + category into one of the checklist categories.
 * Checks itemName first (appliances and gaming consoles BEFORE phones so brand names like
 * "Samsung" or "Sony" never misclassify refrigerators or PlayStations as phones).
 * Unrecognized items always fall back to 'umum' (General), NEVER to 'hp' (Phones & Smartphones).
 */
export function detectInspectionCategory(itemName: string, category?: string): InspectionCategoryKey {
  const name = (itemName || '').toLowerCase();
  const cat = (category || '').toLowerCase();

  const isConsole = (text: string) =>
    /(\bplaystation\b|\bps\s*[345]\b|\bps5\b|\bps4\b|\bps3\b|\bxbox\b|\bnintendo\b|\bswitch\s*(oled|lite|v1|v2)?\b|\bsteam\s*deck\b|\brog\s*ally\b|\bdualsense\b|\bdualshock\b|\bkonsol\s*game\b|\bgaming\s*console\b)/i.test(
      text,
    );
  const isAppliance = (text: string) =>
    /(\bkulkas\b|\blemari\s*es\b|\brefrigerator\b|\bfridge\b|\bfreezer\b|\bmesin\s*cuci\b|\bwashing\s*machine\b|\bair\s*conditioner\b|\bac\s*(split|inverter|\d\s*pk|1\/2\s*pk)\b|\bmicrowave\b|\bdispenser\b|\brice\s*cooker\b|\bmagic\s*com\b|\bair\s*fryer\b|\bvacuum\s*cleaner\b|\bair\s*purifier\b|\bwater\s*heater\b|\bsmart\s*tv\b|\btelevisi\b|\btv\s*(led|oled|qled|\d{2}\s*inch)\b|\bperalatan\s*rumah\b|\bhome\s*appliance)/i.test(
      text,
    );
  const isCamera = (text: string) =>
    /(\bkamera\b|\bcamera\b|\bmirrorless\b|\bdslr\b|\bsony\s*a\d{3,4}\b|\bsony\s*zv|\bsony\s*fx|\bcanon\s*eos\b|\bfujifilm\b|\bfuji\s*x-?[a-z0-9]+\b|\bx100v\b|\bx100vi\b|\bnikon\s*[zd]\d|\blumix\b|\bleica\b|\bgopro\b|\binsta360\b|\blensa\s*(sony|canon|nikon|fuji|sigma|tamron|kamera)\b)/i.test(
      text,
    );
  const isPhone = (text: string) =>
    /(\biphone\b|\bsmartphone\b|\bhandphone\b|\bhape\b|\bhp\b(?!\s*(pavilion|envy|spectre|omen|victus|elitebook|probook|laptop))|\bsamsung\s*galaxy\s*[samz]|\bgalaxy\s*[samz]\d|\bxiaomi\b|\bredmi\b|\bpoco\b|\boppo\b|\bvivo\b|\brealme\b|\bpixel\s*\d|\boneplus\b|\binfinix\b|\btecno\b|\bitel\b|\bhuawei\s*(p|mate|nova)|\bipad\b)/i.test(
      text,
    );
  const isLaptop = (text: string) =>
    /(\blaptop\b|\bmacbook\b|\bnotebook\b|\bthinkpad\b|\bideapad\b|\byoga\s*slim\b|\bzenbook\b|\bvivobook\b|\brog\s*(strix|zephyrus|flow)\b|\btuf\s*gaming\b|\basus\s*rog\b|\bacer\s*(aspire|nitro|swift|predator)\b|\bmsi\s*(modern|katana|gf|stealth|cyborg)\b|\bdell\s*(xps|inspiron|latitude|vostro)\b|\bhp\s*(pavilion|envy|spectre|omen|victus|elitebook|probook)\b|\blenovo\s*(legion|loq|thinkpad|ideapad)\b)/i.test(
      text,
    );
  const isBicycle = (text: string) =>
    /(\bsepeda\b|\bbicycle\b|\bmtb\b|\broadbike\b|\broad\s*bike\b|\bseli\b|\bfolding\s*bike\b|\bpolygon\b|\bbrompton\b|\bthrill\b|\bunited\s*bike\b|\bpacific\s*bike\b|\belement\s*(bike|troy|pikes)\b|\bstrattos\b|\bsiskiu\b|\bfixie\b|\bsepeda\s*lipat\b|\bsepeda\s*gunung\b|\bsepeda\s*listrik\b)/i.test(
      text,
    );
  const isVehicle = (text: string) =>
    /(\bsepeda\s*motor\b|\bmotor\b|\bmobil\b|\bvespa\b|\bnmax\b|\bpcx\b|\bvario\b|\bbeat\b|\bscoopy\b|\baerox\b|\bklx\b|\bcrf\b|\bcbr\b|\bninja\s*\d|\bavanza\b|\bxenia\b|\bbrio\b|\bagya\b|\bayla\b|\bcalya\b|\bsigra\b|\binnova\b|\bfortuner\b|\bpajero\b|\bhr-?v\b|\bcr-?v\b|\bbr-?v\b|\bxpander\b|\bterios\b|\brush\b|\bjazz\b|\byaris\b|\braize\b|\brockey\b|\bsuv\b|\bmpv\b|\bsedan\b|\bhatchback\b)/i.test(
      text,
    );
  const isFurniture = (text: string) =>
    /(\bsofa\b|\bmeja\b|\bkursi\b|\blemari(?!\s*es)\b|\bkasur\b|\bspring\s*bed\b|\bspringbed\b|\bdipan\b|\branjang\b|\brak\s*(buku|sepatu|tv|baju|dapur|piring)\b|\bbufet\b|\bkabinet\b|\bnakas\b|\bcredenza\b|\bfurnitur\b|\bfurniture\b|\bmebel\b)/i.test(
      text,
    );
  const isGrocery = (text: string) =>
    /(\bberas\b|\bgabah\b|\bayam\s*(potong|broiler|kampung|negeri|ras|segar|fillet|dada|paha)?\b|\bdaging\s*(sapi|ayam|kambing|kerbau|segar|giling)?\b|\bikan\s*(nila|lele|patin|gurame|kembung|tongkol|tuna|salmon|bandeng|kakap|teri|segar|asin)?\b|\budang\b|\bcumi\b|\btelur\s*(ayam|bebek|puyuh|omega|negeri|kampung)?\b|\bbawang\s*(merah|putih|bombay|daun)?\b|\bcabai\b|\bcabe\b|\bminyak\s*goreng\b|\bgula\s*(pasir|merah|aren|jawa)?\b|\btepung\s*(terigu|beras|tapioka|maizena)?\b|\bapel\b|\bjeruk\b|\bmangga\b|\bpisang\b|\banggur\b|\bsemangka\b|\bmelon\b|\bpepaya\b|\balpukat\b|\bbrokoli\b|\bwortel\b|\bkentang\b|\btomat\b|\bbayam\b|\bkangkung\b|\bsawi\b|\bkol\b|\bkubis\b|\bbuncis\b|\bkacang\s*(panjang|tanah|hijau|kedelai)\b|\btempe\b|\btahu\b|\bsayur(an)?\b|\bbuah(-?buahan)?\b|\bsembako\b|\bbahan\s*pangan\b|\bbahan\s*pokok\b|\bgrocer(y|ies)\b|\bfresh\s*produce\b)/i.test(
      text,
    );

  // Item name takes priority; check console, appliance, and groceries BEFORE phone/vehicle/furniture
  if (isConsole(name)) return 'konsol_game';
  if (isAppliance(name)) return 'elektronik_rumah';
  if (isCamera(name)) return 'kamera';
  if (isBicycle(name)) return 'sepeda';
  if (isLaptop(name)) return 'laptop';
  if (isPhone(name)) return 'hp';
  if (isGrocery(name)) return 'bahan_pangan';
  if (isVehicle(name)) return 'kendaraan';
  if (isFurniture(name)) return 'furnitur';

  // Fallback to category hint ONLY if specific (never match generic "gadget" or "electronics" to 'hp')
  if (/(konsol|console)/i.test(cat)) return 'konsol_game';
  if (/(peralatan rumah|home appliance|elektronik rumah)/i.test(cat)) return 'elektronik_rumah';
  if (/(kamera|lensa|camera|lens)/i.test(cat)) return 'kamera';
  if (/(laptop|komputer|computer)/i.test(cat)) return 'laptop';
  if (/(sepeda|bicycle)/i.test(cat)) return 'sepeda';
  if (/(sembako|bahan\s*pangan|bahan\s*pokok|grocer|produce|sayur|buah|kuliner)/i.test(cat)) {
    return 'bahan_pangan';
  }
  if (/(otomotif|motor|mobil|vehicle|motorcycle)/i.test(cat)) return 'kendaraan';
  if (/(furnitur|mebel|furniture)/i.test(cat)) return 'furnitur';
  if (/(hp|ponsel|smartphone|phones)/i.test(cat) && !/gadget|elektronik|electronic/i.test(cat)) return 'hp';

  return 'umum';
}

export function inspectionCategoryLabel(
  key: InspectionCategoryKey,
  lang: Language = 'id'
): string {
  return lang === 'en' ? CATEGORY_LABELS[key].en : CATEGORY_LABELS[key].id;
}

/**
 * Removes banned jargon words ("verifikasi", "inspeksi", "autentikasi") from AI-generated extra checklist items
 * and replaces them with plain everyday Indonesian ("cek", "lihat", "coba") or plain English.
 */
export function sanitizeChecklistText(raw: string, lang: Language = 'id'): string {
  if (lang === 'en') {
    return (raw || '')
      .replace(/\u2014|\u2013/g, ', ')
      .replace(/\bverifying\b/gi, (m) => (m[0] === 'V' ? 'Checking' : 'checking'))
      .replace(/\bverified\b/gi, (m) => (m[0] === 'V' ? 'Checked' : 'checked'))
      .replace(/\bverify\b/gi, (m) => (m[0] === 'V' ? 'Check' : 'check'))
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 180);
  }
  return (raw || '')
    .replace(/\u2014|\u2013/g, ', ')
    .replace(/\bmemverifikasi\b/gi, 'mengecek')
    .replace(/\bdiverifikasi\b/gi, 'dicek')
    .replace(/\bverifikasi\b/gi, 'cek')
    .replace(/\bmenginspeksi\b/gi, 'melihat')
    .replace(/\binspeksi\b/gi, 'cek fisik')
    .replace(/\bautentikasi\b/gi, 'cek keaslian')
    .replace(/\bmengecek\b/gi, 'cek')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180);
}

/**
 * Detects whether a checklist extra string contains Indonesian words vs English words.
 */
const INDONESIAN_MARKER_REGEX =
  /\b(cek|periksa|lihat|coba|pastikan|tanyakan|minta|apakah|kondisi|barang|bagian|dengan|untuk|yang|dan|atau|tidak|tanpa|masih|sebelum|penjual|harga|beli|jual|kemasan|segel|garansi|fungsi|fisik|layar|baterai|sak|menggumpal|mengeras|kering|sobek|bocor|lensa|kamera|belakang|depan|mesin|suara|tombol|kabel|kotak|dus|nota|asli|resmi|normal|mulus|lecet|gores|goresan|baret|retak|jamur|karat|sidik|jari|sinyal|jaringan|sentuh|bodi|engsel|baut|getar|lubang|cas|casan|pengisi|daya|kelengkapan|pemakaian|wajar|minus|penyok|bayangan|bercak|nyala|mati|lancar|aman|bagus)\b/gi;

function countIndonesianMarkers(text: string): number {
  const matches = text.match(INDONESIAN_MARKER_REGEX);
  return matches ? matches.length : 0;
}

export function hasAnyIndonesianWord(text: string): boolean {
  return countIndonesianMarkers(text) > 0;
}

function countEnglishMarkers(text: string): number {
  const matches = text.match(
    /\b(check|verify|inspect|make\s+sure|ensure|confirm|test|look\s+for|whether|before|paying|buying|moisture|content|cement|integrity|packaging|sealed|bag|lumps|dry|screen|display|battery|camera|lens|sensor|shutter|buttons|ports|charger|warranty|receipt|original|scratches|cracks|dent|damage|working|properly|condition|Ask\s+for|serial\s+number|production\s+date|rear|front|autofocus|touchscreen|fingerprint)\b/gi,
  );
  return matches ? matches.length : 0;
}

export function isIndonesianChecklistText(text: string): boolean {
  const idCount = countIndonesianMarkers(text);
  const enCount = countEnglishMarkers(text);
  return idCount > 0 && idCount >= enCount;
}

export function isEnglishChecklistText(text: string): boolean {
  const idCount = countIndonesianMarkers(text);
  const enCount = countEnglishMarkers(text);
  return enCount > 0 && enCount > idCount && idCount === 0;
}

/**
 * Deterministic phrase & word translator for English checklist extras -> plain everyday Indonesian,
 * used when an existing/cached record only stored English extras and the user switches or re-audits in ID.
 */
export function translateChecklistEnToId(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();

  // Common whole-topic matches for cement, phones, cameras, laptops, watches, etc.
  if (/\b(moisture|lump|clump|hardened|dry|damp|wet)\b/i.test(lower) && /\b(cement|bag|sack|powder)\b/i.test(lower)) {
    return 'Cek apakah semen di dalam sak masih kering, gembur, dan tidak menggumpal atau mengeras karena lembap';
  }
  if (/\b(integrity|packaging|sack|bag|seal|tear|torn|leak|stitching)\b/i.test(lower) && /\b(cement|packaging|bag|sack|weight|50\s*kg|40\s*kg)\b/i.test(lower)) {
    return 'Cek keutuhan kemasan sak semen, pastikan jahitan segel pabrik masih rapat dan tidak sobek atau bocor';
  }
  if (/\b(production\s*date|manufacturing\s*date|expiry|expiration|batch\s*code|fresh\s*stock)\b/i.test(lower)) {
    return 'Cek kode atau tanggal produksi pada kemasan untuk memastikan stok masih baru dan belum terlalu lama disimpan';
  }
  if (/\b(sni|standard\s*mark|brand\s*logo|counterfeit|authentic\s*bag)\b/i.test(lower)) {
    return 'Pastikan logo merek, tulisan berat bersih, dan tanda SNI tercetak jelas di kemasan asli';
  }
  if (/\b(screen|display|glass|amoled)\b/i.test(lower) && /\b(scratch|scratches|gores|crack|dead\s*pixel|burn-?in)\b/i.test(lower)) {
    return 'Cek kondisi kaca layar secara langsung, pastikan mulus tanpa goresan, retak, atau bayangan layar (burn-in)';
  }
  if (/\b(rear\s+and\s+front\s+camera|rear\s+camera|front\s+camera|camera\s+function|autofocus|kamera\s+belakang)\b/i.test(lower)) {
    return 'Coba tes fungsi kamera belakang dan depan, termasuk autofokus, zoom, dan perekaman video agar hasilnya jernih';
  }

  let out = trimmed
    .replace(/\u2014|\u2013/g, ', ')
    .replace(/^check\s+the\s+moisture\s+content\s+of\s+the\s+cement/i, 'Cek apakah semen masih kering dan tidak lembap')
    .replace(/^verify\s+the\s+integrity\s+of\s+the\s+packaging/i, 'Cek keutuhan kemasan dan jahitan segel')
    .replace(/^(check|verify|inspect|confirm|ensure|make\s+sure)\s+(that\s+|whether\s+|if\s+|the\s+)?/i, 'Cek apakah ')
    .replace(/^test\s+(that\s+|whether\s+|if\s+|the\s+)?/i, 'Coba tes ')
    .replace(/^ask\s+(the\s+seller\s+)?(for|to\s+show|about)\s+/i, 'Minta penjual menunjukkan ')
    .replace(/^look\s+(closely\s+)?(for|at)\s+/i, 'Lihat dengan teliti ')
    .replace(/\bmoisture\s+content\s+of\s+the\s+cement\b/gi, 'kondisi semen apakah masih kering dan tidak menggumpal')
    .replace(/\bmoisture\s+content\b/gi, 'kondisi kelembapan')
    .replace(/\bintegrity\s+of\s+the\s+packaging\b/gi, 'keutuhan kemasan dan segel')
    .replace(/\bpackaging\s+integrity\b/gi, 'keutuhan kemasan')
    .replace(/\bbefore\s+(you\s+)?(pay|paying|buying|completing\s+the\s+purchase)\b/gi, 'sebelum membayar')
    .replace(/\bin\s+person\b/gi, 'secara langsung')
    .replace(/\bno\s+hard\s+lumps\s+or\s+clumps\b/gi, 'tidak ada gumpalan keras')
    .replace(/\blumps\s+or\s+clumps\b/gi, 'gumpalan')
    .replace(/\bhard\s+lumps\b/gi, 'gumpalan keras')
    .replace(/\bcement\s+bag\b/gi, 'sak semen')
    .replace(/\bcement\b/gi, 'semen')
    .replace(/\bpackaging\b/gi, 'kemasan')
    .replace(/\bfactory\s+seal\b/gi, 'segel pabrik')
    .replace(/\bsealed\b/gi, 'tersegel rapat')
    .replace(/\btorn\s+or\s+leaking\b/gi, 'sobek atau bocor')
    .replace(/\bdry\s+and\s+powdery\b/gi, 'kering dan tidak menggumpal')
    .replace(/\bproduction\s+date\b/gi, 'tanggal produksi')
    .replace(/\bserial\s+number\b/gi, 'nomor seri')
    .replace(/\bofficial\s+warranty\b/gi, 'garansi resmi')
    .replace(/\bwarranty\s+card\b/gi, 'kartu garansi')
    .replace(/\bpurchase\s+receipt\b/gi, 'nota pembelian')
    .replace(/\bbattery\s+health\b/gi, 'kesehatan baterai')
    .replace(/\bcharging\s+port\b/gi, 'lubang cas')
    .replace(/\boriginal\s+charger\b/gi, 'pengisi daya asli')
    .replace(/\boriginal\s+box\b/gi, 'kotak asli')
    .replace(/\brear\s+and\s+front\s+cameras?\b/gi, 'kamera belakang dan depan')
    .replace(/\brear\s+camera\b/gi, 'kamera belakang')
    .replace(/\bfront\s+camera\b/gi, 'kamera depan')
    .replace(/\bcamera\s+lens\b/gi, 'lensa kamera')
    .replace(/\bshutter\s+count\b/gi, 'jumlah jepretan (shutter count)')
    .replace(/\btouch\s*screen\b/gi, 'layar sentuh')
    .replace(/\bdead\s+pixels?\b/gi, 'titik mati di layar')
    .replace(/\bscreen\s+burn-?in\b/gi, 'bayangan layar (burn-in)')
    .replace(/\bwater\s+damage\b/gi, 'bekas terkena air')
    .replace(/\bscratches\s+or\s+dents\b/gi, 'lecet atau penyok')
    .replace(/\bscratches\b/gi, 'goresan')
    .replace(/\bdents\b/gi, 'penyok')
    .replace(/\bcracks\b/gi, 'retakan')
    .replace(/\brust\b/gi, 'karat')
    .replace(/\bmold\s+or\s+fungus\b/gi, 'jamur')
    .replace(/\bfungus\b/gi, 'jamur')
    .replace(/\bworking\s+properly\b/gi, 'berfungsi normal')
    .replace(/\bworks\s+properly\b/gi, 'berfungsi normal')
    .replace(/\ball\s+buttons\b/gi, 'semua tombol')
    .replace(/\band\s+make\s+sure\b/gi, 'dan pastikan')
    .replace(/\bmake\s+sure\b/gi, 'pastikan')
    .replace(/\bto\s+ensure\b/gi, 'untuk memastikan')
    .replace(/\bfor\s+any\s+signs\s+of\b/gi, 'apakah ada tanda')
    .replace(/\bsigns\s+of\s+damage\b/gi, 'tanda kerusakan')
    .replace(/\bdamage\b/gi, 'kerusakan')
    .replace(/\bcondition\b/gi, 'kondisi')
    .replace(/\bwhether\b/gi, 'apakah')
    .replace(/\bwithout\b/gi, 'tanpa')
    .replace(/\band\b/gi, 'dan')
    .replace(/\bor\b/gi, 'atau');

  out = sanitizeChecklistText(out, 'id');
  if (out.length > 0) {
    out = out.charAt(0).toUpperCase() + out.slice(1);
  }
  return out;
}

/**
 * Deterministic phrase & word translator for Indonesian or mixed-language checklist extras -> plain everyday English,
 * guaranteeing 100% English output with zero residual Indonesian words (P0-6).
 */
export function translateChecklistIdToEn(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();

  // 1. Cement / building materials topics
  if (/\b(menggumpal|mengeras|lembap|kering|gembur)\b/i.test(lower) && /\b(semen|sak|kemasan|cement)\b/i.test(lower)) {
    return 'Check that the cement inside the bag is still dry, powdery, and has no hard lumps from moisture';
  }
  if (/\b(jahitan|sobek|bocor|rapat|segel|kemasan|keutuhan)\b/i.test(lower) && /\b(semen|sak|50\s*kg|40\s*kg|berat|cement)\b/i.test(lower)) {
    return 'Check the cement bag packaging and factory stitching to make sure it is tightly sealed with no tears or leaks';
  }
  if (/\b(tanggal\s*produksi|kode\s*produksi|kedaluwarsa|stok\s*lama|stok\s*baru)\b/i.test(lower)) {
    return 'Check the production date or batch code on the package to make sure it is fresh stock';
  }

  // 2. Smartphone / gadget / screen / camera / biometric / sensor topics (including Samsung A54 5G extras)
  if (
    /\b(layar|screen|display|amoled|glass|kaca)\b/i.test(lower) &&
    /\b(gores|goresan|baret|lecet|retak|mulus|scratch|scratches|burn-?in|bayangan|bercak|dead\s*pixel|shadow|kondisi|condition)\b/i.test(lower)
  ) {
    return 'Check that the screen glass is clean and free of scratches, cracks, dead pixels, or screen burn-in';
  }
  if (
    /\b(layar\s*sentuh|touch\s*screen|touchscreen|responsif|sentuhan)\b/i.test(lower)
  ) {
    return 'Test the touchscreen responsiveness across the entire display and make sure there are no dead zones';
  }
  if (
    /\b(kamera\s*belakang|kamera\s*depan|kamera\s*utama|fungsi\s*kamera|rear\s*camera|front\s*camera|ultrawide|makro|macro|autofokus|autofocus|ois|rekam\s*video)\b/i.test(
      lower,
    )
  ) {
    return 'Test the rear and front camera functions, including autofocus, zoom, and video recording, to make sure everything works clearly';
  }
  if (/\b(sidik\s*jari|fingerprint|face\s*unlock|face\s*id|pemindai\s*wajah|biometrik)\b/i.test(lower)) {
    return 'Test the fingerprint scanner and face unlock to make sure biometric login responds quickly and accurately';
  }
  if (/\b(sinyal|jaringan|5g|4g|sim\s*card|kartu\s*sim|imei|wifi|wi-fi|bluetooth|nfc)\b/i.test(lower)) {
    return 'Insert a SIM card to test 4G/5G mobile signal, Wi-Fi, Bluetooth, and NFC connectivity';
  }
  if (/\b(speaker|suara|mikrofon|mic|earpiece|getar|audio)\b/i.test(lower)) {
    return 'Test the speakers, microphone, and vibration motor by playing audio and making a quick test call';
  }
  if (/\b(lubang\s*cas|port\s*usb|fast\s*charging|pengisian\s*daya|casan|charger|baterai\s*bocor|kesehatan\s*baterai)\b/i.test(lower)) {
    return 'Plug in a charger to check that the charging port fits snugly and fast charging works without overheating';
  }
  if (/\b(shutter\s*count|jumlah\s*jepretan|sensor\s*cmos|jamur\s*lensa|bebas\s*jamur|viewfinder|hot\s*shoe|dial\s*mode)\b/i.test(lower)) {
    return 'Inspect the camera sensor and lens glass under bright light to make sure there is no fungus, fog, or dust';
  }
  if (/\b(engsel|keyboard|trackpad|touchpad|kipas\s*pendingin|port\s*hdmi|layar\s*laptop)\b/i.test(lower)) {
    return 'Test all keyboard keys, trackpad clicks, screen hinges, and USB/HDMI ports to make sure everything works smoothly';
  }

  let out = trimmed
    .replace(/\u2014|\u2013/g, ', ')
    .replace(/^check\s+that\s+condition\s+the\s+/i, 'Check the condition of the ')
    .replace(/^check\s+that\s+fungsi\s+/i, 'Check the function of ')
    .replace(/^(cek|periksa|lihat|pastikan)\s+kondisi\s+/i, 'Check the condition of ')
    .replace(/^(cek|periksa|lihat|pastikan)\s+fungsi\s+/i, 'Test the function of ')
    .replace(/^(cek|periksa|lihat|pastikan)\s+(apakah\s+|kalau\s+|bahwa\s+)?/i, 'Check that ')
    .replace(/^coba\s+(tes\s+|nyalakan\s+|jalankan\s+)?/i, 'Test ')
    .replace(/^minta\s+(penjual\s+)?(menunjukkan|memperlihatkan|foto|video)\s+/i, 'Ask the seller to show ')
    .replace(/^tanyakan\s+(ke\s+penjual\s+)?(apakah\s+)?/i, 'Ask the seller whether ')
    .replace(/\bsebelum\s+(kamu\s+|anda\s+)?(bayar|membayar|transaksi|beli|membeli)\b/gi, 'before you pay')
    .replace(/\bsecara\s+langsung\b/gi, 'in person')
    .replace(/\btidak\s+menggumpal\s+atau\s+mengeras\b/gi, 'has no hard lumps or clumps')
    .replace(/\btidak\s+menggumpal\b/gi, 'has no hard lumps')
    .replace(/\bmenggumpal\b/gi, 'clumped')
    .replace(/\bmengeras\b/gi, 'hardened')
    .replace(/\bkarena\s+lembap\b/gi, 'from moisture')
    .replace(/\blembap\b/gi, 'damp')
    .replace(/\bsak\s+semen\b/gi, 'the cement bag')
    .replace(/\bsemen\b/gi, 'the cement')
    .replace(/\bkeutuhan\s+kemasan\b/gi, 'the packaging condition')
    .replace(/\bjahitan\s+segel\s+pabrik\b/gi, 'the factory seal stitching')
    .replace(/\bsegel\s+pabrik\b/gi, 'the factory seal')
    .replace(/\bsegel\s+resmi\b/gi, 'the official seal')
    .replace(/\bmasih\s+tersegel\s+rapat\b/gi, 'is still tightly sealed')
    .replace(/\bmasih\s+rapat\b/gi, 'is still tightly sealed')
    .replace(/\btidak\s+sobek\s+atau\s+bocor\b/gi, 'is not torn or leaking')
    .replace(/\bsobek\s+atau\s+bocor\b/gi, 'torn or leaking')
    .replace(/\btanggal\s+produksi\b/gi, 'the production date')
    .replace(/\bkode\s+produksi\b/gi, 'the production code')
    .replace(/\bberat\s+bersih\b/gi, 'the net weight')
    .replace(/\bkartu\s+garansi\b/gi, 'the warranty card')
    .replace(/\bgaransi\s+resmi\b/gi, 'the official warranty')
    .replace(/\bgaransi\b/gi, 'warranty')
    .replace(/\bnota\s+pembelian\s+asli\b/gi, 'the original purchase receipt')
    .replace(/\bnota\s+pembelian\b/gi, 'the purchase receipt')
    .replace(/\bnota\s+asli\b/gi, 'the original receipt')
    .replace(/\bnomor\s+seri\b/gi, 'the serial number')
    .replace(/\bkesehatan\s+baterai\b/gi, 'battery health')
    .replace(/\bbaterai\b/gi, 'the battery')
    .replace(/\blayar\s+sentuh\b/gi, 'the touchscreen')
    .replace(/\blayar\b/gi, 'the screen')
    .replace(/\bfungsi\s+kamera\s+belakang\s+dan\s+depan\b/gi, 'the rear and front camera functions')
    .replace(/\bfungsi\s+kamera\s+belakang\b/gi, 'the rear camera function')
    .replace(/\bfungsi\s+kamera\s+depan\b/gi, 'the front camera function')
    .replace(/\bkamera\s+depan\s+dan\s+belakang\b/gi, 'the front and rear cameras')
    .replace(/\bkamera\s+belakang\s+dan\s+depan\b/gi, 'the rear and front cameras')
    .replace(/\bkamera\s+belakang\b/gi, 'the rear camera')
    .replace(/\bkamera\s+depan\b/gi, 'the front camera')
    .replace(/\blensa\s+kamera\b/gi, 'the camera lens')
    .replace(/\bsensor\s+kamera\b/gi, 'the camera sensor')
    .replace(/\bkamera\b/gi, 'the camera')
    .replace(/\bsidik\s+jari\b/gi, 'the fingerprint scanner')
    .replace(/\bsinyal\b/gi, 'the mobile signal')
    .replace(/\bjaringan\b/gi, 'the network connection')
    .replace(/\bsuara\b/gi, 'the sound and speaker')
    .replace(/\bbodi\b/gi, 'the body and frame')
    .replace(/\bbebas\s+jamur\b/gi, 'is free of fungus')
    .replace(/\bjamur\b/gi, 'fungus')
    .replace(/\bsemua\s+tombol\b/gi, 'all buttons')
    .replace(/\btombol\b/gi, 'buttons')
    .replace(/\blubang\s+cas\b/gi, 'the charging port')
    .replace(/\bpengisi\s+daya\s+asli\b/gi, 'the original charger')
    .replace(/\bpengisi\s+daya\b/gi, 'the charger')
    .replace(/\bkabel\s+cas\b/gi, 'the charging cable')
    .replace(/\bcasan\b/gi, 'the charger')
    .replace(/\bkotak\s+asli\b/gi, 'the original box')
    .replace(/\bdus\b/gi, 'the box')
    .replace(/\bkelengkapan\b/gi, 'included accessories')
    .replace(/\bberfungsi\s+dengan\s+baik\b/gi, 'works properly')
    .replace(/\bberfungsi\s+normal\b/gi, 'works normally')
    .replace(/\bmasih\s+normal\b/gi, 'is still working normally')
    .replace(/\bnormal\b/gi, 'working normally')
    .replace(/\btidak\s+ada\s+minus\b/gi, 'has no hidden defects')
    .replace(/\btidak\s+ada\b/gi, 'there is no')
    .replace(/\btanpa\s+gores(an)?\b/gi, 'with no scratches')
    .replace(/\btanpa\s+cacat\b/gi, 'with no defects')
    .replace(/\btanpa\b/gi, 'without')
    .replace(/\bgoresan\s+atau\s+lecet\b/gi, 'scratches or scuffs')
    .replace(/\blecet\s+atau\s+penyok\b/gi, 'scratches or dents')
    .replace(/\bgores(an)?\b/gi, 'scratches')
    .replace(/\bbaret\b/gi, 'scratches')
    .replace(/\bmulus\b/gi, 'in clean condition')
    .replace(/\blecet\b/gi, 'scuffs')
    .replace(/\bpenyok\b/gi, 'dents')
    .replace(/\bretak\b/gi, 'cracks')
    .replace(/\bkarat\b/gi, 'rust')
    .replace(/\bkerusakan\b/gi, 'damage')
    .replace(/\bkemasan\b/gi, 'packaging')
    .replace(/\bkondisi\s+fisik\b/gi, 'physical condition')
    .replace(/\bkondisi\b/gi, 'condition')
    .replace(/\bfungsi\b/gi, 'function')
    .replace(/\bbelakang\b/gi, 'rear')
    .replace(/\bdepan\b/gi, 'front')
    .replace(/\bbarang\b/gi, 'item')
    .replace(/\bbagian\b/gi, 'part')
    .replace(/\bmasih\s+kering\b/gi, 'is still dry')
    .replace(/\bmasih\s+asli\b/gi, 'is still original')
    .replace(/\bmasih\s+ada\b/gi, 'is still included')
    .replace(/\bmasih\b/gi, 'is still')
    .replace(/\bpastikan\b/gi, 'make sure')
    .replace(/\bapakah\b/gi, 'whether')
    .replace(/\bdengan\s+teliti\b/gi, 'carefully')
    .replace(/\bdengan\s+baik\b/gi, 'properly')
    .replace(/\bdengan\b/gi, 'with')
    .replace(/\buntuk\s+memastikan\b/gi, 'to make sure')
    .replace(/\buntuk\b/gi, 'for')
    .replace(/\byang\b/gi, 'that')
    .replace(/\bdan\b/gi, 'and')
    .replace(/\batau\b/gi, 'or')
    .replace(/\btidak\b/gi, 'not')
    .replace(/\bpenjual\b/gi, 'seller')
    .replace(/\bharga\b/gi, 'price')
    .replace(/\bbeli\b/gi, 'buy')
    .replace(/\bjual\b/gi, 'sell')
    .replace(/\bcek\b/gi, 'check')
    .replace(/\bperiksa\b/gi, 'inspect')
    .replace(/\blihat\b/gi, 'inspect')
    .replace(/\bcoba\b/gi, 'test');

  // If any residual Indonesian word still remains, replace with a clean 100% English fallback
  if (hasAnyIndonesianWord(out)) {
    return 'Check the item’s physical condition, key functions, and included accessories in person before paying';
  }

  out = sanitizeChecklistText(out, 'en');
  if (out.length > 0) {
    out = out.charAt(0).toUpperCase() + out.slice(1);
  }
  return out;
}

/**
 * Ensures an extra checklist string is in the requested targetLang ('id' or 'en') without ever dropping it
 * and without ever leaving mixed Indonesian/English fragments (P0-6).
 */
export function ensureChecklistExtraLanguage(raw: string, targetLang: Language): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (targetLang === 'en') {
    if (
      isIndonesianChecklistText(trimmed) ||
      hasAnyIndonesianWord(trimmed) ||
      /^check\s+that\s+condition\s+the\b/i.test(trimmed)
    ) {
      return translateChecklistIdToEn(trimmed);
    }
    return sanitizeChecklistText(trimmed, 'en');
  }
  if (isEnglishChecklistText(trimmed)) {
    return translateChecklistEnToId(trimmed);
  }
  return sanitizeChecklistText(trimmed, 'id');
}

const INCOMPATIBLE_EXTRA_PATTERNS: Record<InspectionCategoryKey, RegExp | null> = {
  kamera:
    /\b(icloud|apple\s*id|imei|sim\s*card|kartu\s*sim|sinyal\s*seluler|all\s*operator|beacukai|bea\s*cukai|kemenperin|ibox|bloatware|battery\s*health|bh\s*\d+|face\s*id|true\s*tone|touch\s*id|fingerprint|sidik\s*jari|layar\s*sentuh\s*hp|android|ios|akun\s*google|google\s*account|trackpad|keyboard|engsel\s*laptop|ssd\s*nvme|odometer|stnk|bpkb|oli\s*mesin|rantai\s*sepeda|shifter)\b/i,
  hp:
    /\b(shutter\s*count|tombol\s*shutter|jumlah\s*jepretan|dial\s*mode|mode\s*dial|sensor\s*(kamera|cmos|aps-?c|full\s*frame|bebas\s*jamur|bersih|debu)|jamur\s*(di\s*)?(lensa|sensor)|lensa\s*(kit|\d+-\d+mm|\d+mm|kamera)|viewfinder|jendela\s*bidik|hot\s*shoe|mount\s*lensa|e-?mount|rf-?mount|x-?mount|autofocus\s*lensa|kartu\s*sd|sd\s*card|karet\s*grip|keyboard|trackpad|touchpad|engsel\s*laptop|kipas\s*laptop|ssd|odometer|stnk|bpkb|oli\s*mesin|rantai\s*sepeda|shifter)\b/i,
  laptop:
    /\b(shutter\s*count|tombol\s*shutter|dial\s*mode|sensor\s*(kamera|cmos|bebas\s*jamur)|jamur\s*(di\s*)?(lensa|sensor)|viewfinder|jendela\s*bidik|imei|sim\s*card|kartu\s*sim|face\s*id|icloud|odometer|stnk|bpkb|oli\s*mesin|rantai\s*sepeda|shifter)\b/i,
  elektronik_rumah:
    /\b(shutter\s*count|tombol\s*shutter|sensor\s*(kamera|cmos)|icloud|imei|sim\s*card|kartu\s*sim|battery\s*health|kesehatan\s*baterai|dead\s*pixel|face\s*id|true\s*tone|keyboard|trackpad|odometer|stnk|bpkb|oli\s*mesin|rantai\s*sepeda)\b/i,
  konsol_game:
    /\b(shutter\s*count|tombol\s*shutter|sensor\s*(kamera|cmos)|icloud|imei|sim\s*card|kartu\s*sim|battery\s*health|kesehatan\s*baterai|dead\s*pixel|face\s*id|true\s*tone|odometer|stnk|bpkb|oli\s*mesin|rantai\s*sepeda|kompresor\s*kulkas)\b/i,
  kendaraan:
    /\b(shutter\s*count|tombol\s*shutter|sensor\s*(kamera|cmos|bebas\s*jamur)|jamur\s*(di\s*)?(lensa|sensor)|icloud|imei|battery\s*health|bloatware|keyboard|trackpad|ssd|rantai\s*sepeda|shifter)\b/i,
  sepeda:
    /\b(shutter\s*count|tombol\s*shutter|sensor\s*(kamera|cmos|bebas\s*jamur)|icloud|imei|battery\s*health|bloatware|keyboard|trackpad|stnk|bpkb|oli\s*mesin|odometer)\b/i,
  furnitur:
    /\b(shutter\s*count|tombol\s*shutter|sensor\s*(kamera|cmos|bebas\s*jamur)|icloud|imei|battery\s*health|bloatware|keyboard|trackpad|odometer|stnk|bpkb|oli\s*mesin)\b/i,
  bahan_pangan:
    /\b(segel\s*pabrik|factory\s*seal|kartu\s*garansi|garansi\s*resmi|official\s*warranty|video\s*unboxing|unboxing\s*video|nomor\s*seri|serial\s*number|icloud|imei|sim\s*card|battery\s*health|dead\s*pixel|shutter\s*count|stnk|bpkb|odometer|keyboard|trackpad)\b/i,
  umum:
    /\b(icloud|imei|sim\s*card|kartu\s*sim|battery\s*health|kesehatan\s*baterai|dead\s*pixel|face\s*id|true\s*tone|shutter\s*count|stnk|bpkb)\b/i,
};

/**
 * Drops AI-generated checklist extras that clearly belong to a different product category
 * (e.g. iCloud/battery health on a camera, or shutter count/sensor jamur on a smartphone)
 * and ensures each extra is rendered in the requested language without dropping items by language.
 */
export function filterCategoryCompatibleExtras(
  itemName: string,
  category: string | undefined,
  rawExtras: string[] | undefined,
  lang: Language = 'id'
): string[] {
  if (!Array.isArray(rawExtras) || rawExtras.length === 0) return [];
  const categoryKey = detectInspectionCategory(itemName, category);
  const incompatibleRe = INCOMPATIBLE_EXTRA_PATTERNS[categoryKey];
  const result: string[] = [];
  for (const raw of rawExtras) {
    if (typeof raw !== 'string') continue;
    const cleaned = ensureChecklistExtraLanguage(raw, lang);
    if (cleaned.length < 10) continue;
    if (incompatibleRe && incompatibleRe.test(cleaned)) continue;
    result.push(cleaned);
    if (result.length >= 2) break;
  }
  return result;
}

function isNearDuplicate(candidate: string, existingLabels: string[]): boolean {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4);
  const candWords = new Set(norm(candidate));
  if (candWords.size < 2) return true;
  for (const label of existingLabels) {
    const labelWords = norm(label);
    let overlap = 0;
    for (const w of labelWords) {
      if (candWords.has(w)) overlap += 1;
    }
    if (overlap >= 3 || overlap / candWords.size >= 0.6) {
      return true;
    }
  }
  return false;
}

export interface BilingualChecklistExtraPair {
  idText: string;
  enText: string;
}

/**
 * Generates 2 deterministic, item-specific bilingual inspection bullets based on itemName and category
 * whenever AI extras were not saved on a legacy Firestore record or were empty.
 */
export function generateDeterministicItemExtras(
  itemName: string,
  category?: string,
  declaredCondition?: string,
): { idExtras: string[]; enExtras: string[] } {
  const lower = `${itemName || ''} ${category || ''}`.toLowerCase();
  const isNew = isBrandNewCondition(declaredCondition);

  if (/\b(dji|avata|mavic|drone|quadcopter|fpv)\b/i.test(lower)) {
    if (isNew) {
      return {
        idExtras: [
          'Cek nomor seri pada kotak di situs resmi DJI untuk memastikan unit belum pernah diaktivasi dan paket sesuai pesanan (Drone Only atau Fly More Combo).',
          'Pastikan segel plastik kotak pabrik masih utuh serta seluruh isi paket baru (baterai, baling-baling cadangan, kabel, dan kartu garansi resmi) lengkap.',
        ],
        enExtras: [
          'Check the serial number on the box on DJI’s official site to confirm the unit has never been activated and matches the exact bundle (Drone Only or Fly More Combo).',
          'Make sure the factory box seal is intact and all brand-new bundle items (batteries, spare propellers, cables, and official warranty card) are complete.',
        ],
      };
    }
    return {
      idExtras: [
        'Cek bodi, lengan baling-baling, dan pelindung gimbal dari bekas jatuh atau retak halus, lalu lihat jumlah siklus cas tiap baterai di aplikasi DJI.',
        'Lakukan uji terbang singkat untuk memastikan koneksi remote/goggles stabil, gambar kamera jernih, dan akun DJI pemilik lama sudah dilepas (unbound).',
      ],
      enExtras: [
        'Inspect the body, propeller arms, and gimbal guard for crash marks or hairline cracks, and check each battery’s charge cycle count in the DJI app.',
        'Run a short test flight to make sure the remote/goggles link is stable, camera feed is clear, and the previous owner’s DJI account is completely unbound.',
      ],
    };
  }

  if (/\b(semen|cement|tiga\s*roda|gresik|dynamix|holcim|conch|mortar|acian)\b/i.test(lower)) {
    return {
      idExtras: [
        'Tekan permukaan sak untuk mengecek apakah bubuk semen di dalam masih gembur dan tidak menggumpal atau mengeras karena lembap.',
        'Periksa kode tanggal produksi di sisi kantong semen serta jahitan bawah sak agar bukan stok gudang lama yang bocor halus.',
      ],
      enExtras: [
        'Press the bag surface to check that the cement powder inside is still loose and has no hard lumps from moisture.',
        'Check the production date code on the side of the cement bag and the bottom stitching so it is not old leaking warehouse stock.',
      ],
    };
  }

  if (/\b(toren|tangki\s*air|water\s*tank|penguin|tedmond|profil\s*tank|mpoin)\b/i.test(lower)) {
    return {
      idExtras: [
        'Cek dinding luar dan dalam toren untuk memastikan tidak ada retak rambut, bekas tambalan, atau bagian melengkung.',
        'Pastikan tutup atas toren serta drat lubang pipa masuk dan keluar masih utuh dan tidak aus.',
      ],
      enExtras: [
        'Check the inner and outer walls of the water tank to make sure there are no hairline cracks, patches, or warped spots.',
        'Make sure the top lid and the inlet and outlet pipe threads are intact and not stripped.',
      ],
    };
  }

  if (
    !/\bgula\s*pasir\b/i.test(lower) &&
    /\b(bahan\s*bangunan|building\s*material|cat\b|keramik|granit|pipa|besi|baja|kayu|triplek|gypsum|atap|genteng|pasir|bata|batako)\b/i.test(
      lower,
    )
  ) {
    return {
      idExtras: [
        'Periksa kode batch produksi pada label material untuk memastikan warna, ketebalan, dan spesifikasi ukurannya seragam.',
        'Hitung jumlah unit atau timbang berat bersih secara langsung sebelum bongkar muat agar sesuai pesanan.',
      ],
      enExtras: [
        'Check the production batch code on the material label to make sure the color, thickness, and size specs are uniform.',
        'Count the units or weigh the net load in person before unloading to make sure it matches your order.',
      ],
    };
  }

  const catKey = detectInspectionCategory(itemName, category);
  if (catKey === 'hp') {
    if (isNew) {
      if (/\b(iphone|ios|ipad)\b/i.test(lower)) {
        return {
          idExtras: [
            'Cek nomor seri atau IMEI di sisi kotak lewat checkcoverage.apple.com untuk memastikan unit belum pernah diaktivasi dan garansi resmi valid.',
            'Periksa segel tarik kertas (pull-tab) asli Apple di belakang kotak masih utuh, bukan tempelan ulang (repack), dan pastikan kode wilayah resmi (seperti PA/A atau ID/A).',
          ],
          enExtras: [
            'Check the serial number or IMEI on the box at checkcoverage.apple.com to confirm the device has never been activated and official coverage is valid.',
            'Inspect the Apple paper pull-tab seals on the back of the box to make sure they are intact and not repackaged, and confirm the official region code on the label.',
          ],
        };
      }
      return {
        idExtras: [
          'Cek nomor IMEI di kotak lewat situs resmi merek/Kemenperin dan pastikan stiker distributor resmi (seperti SEIN atau TAM) masih tersegel utuh.',
          'Periksa stiker segel anti-buka di kotak agar bukan barang repack, lalu minta nota pembelian resmi dari toko untuk klaim garansi.',
        ],
        enExtras: [
          'Check the IMEI printed on the box against the official brand or registry site and confirm the official distributor seal is intact.',
          'Inspect the box tamper seals to make sure it is not repackaged, and ask for an official store invoice for warranty claims.',
        ],
      };
    }
    if (/\b(iphone|ios|ipad)\b/i.test(lower)) {
      return {
        idExtras: [
          'Buka Pengaturan > Umum > Mengenai untuk melihat riwayat komponen serta pastikan True Tone dan Face ID aktif normal.',
          'Pastikan akun iCloud pemilik lama sudah keluar sepenuhnya (Find My iPhone mati) sebelum reset pabrik.',
        ],
        enExtras: [
          'Open Settings > General > About to check parts history, and make sure True Tone and Face ID work properly.',
          'Make sure the previous owner’s iCloud account is completely signed out (Find My iPhone off) before factory resetting.',
        ],
      };
    }
    return {
      idExtras: [
        'Coba tes sensor layar sentuh, warna layar, getar, dan pastikan pemindai sidik jari merespons dengan cepat.',
        'Pastikan akun Google dan akun merek (seperti Samsung Account atau Mi Account) sudah keluar sepenuhnya sebelum reset pabrik.',
      ],
      enExtras: [
        'Test the touchscreen, display colors, vibration, and make sure the fingerprint scanner responds quickly.',
        'Make sure the Google account and brand account (such as Samsung Account or Mi Account) are completely signed out before factory resetting.',
      ],
    };
  }

  if (catKey === 'kamera') {
    if (isNew) {
      return {
        idExtras: [
          'Cocokkan nomor seri di kotak luar, kartu garansi resmi, dan stiker bawah kamera saat membuka segel.',
          'Pastikan segel pabrik utuh dan tidak ada debu atau bekas sidik jari pada kaca lensa maupun bodi kamera baru.',
        ],
        enExtras: [
          'Match the serial number on the outer box, official warranty card, and camera base label when breaking the seal.',
          'Confirm the factory seal is intact and there is no dust or fingerprints on the brand-new lens glass or camera body.',
        ],
      };
    }
    return {
      idExtras: [
        'Arahkan kamera ke bidang putih terang dengan bukaan sempit untuk melihat apakah ada bintik debu di sensor.',
        'Putar semua roda dial mode, tombol shutter, dan cincin lensa untuk memastikan putarannya mulus dan tidak macet.',
      ],
      enExtras: [
        'Take a test shot of a bright white surface at a narrow aperture to check for dust spots on the sensor.',
        'Turn all mode dials, the shutter button, and the lens rings to make sure they rotate smoothly without sticking.',
      ],
    };
  }

  if (catKey === 'laptop') {
    if (isNew) {
      return {
        idExtras: [
          'Cek nomor seri di label kotak pada situs resmi merek untuk memastikan garansi pabrik belum aktif sebelum tanggal beli.',
          'Cocokkan kode model, RAM, SSD, dan kelengkapan pengisi daya asli di dalam kotak saat video unboxing.',
        ],
        enExtras: [
          'Check the serial number on the box label on the official brand site to confirm factory warranty has not started early.',
          'Match the exact model code, RAM, SSD, and original factory charger inside the box while recording an unboxing video.',
        ],
      };
    }
    return {
      idExtras: [
        'Cek jumlah siklus baterai (cycle count) di informasi sistem dan pastikan pengisi daya bawaan mengisi secara stabil.',
        'Pastikan tidak ada kata sandi BIOS/firmware atau kunci akun iCloud/BitLocker yang masih mengunci perangkat.',
      ],
      enExtras: [
        'Check the battery cycle count in system information and make sure the included charger delivers power steadily.',
        'Make sure there is no active BIOS/firmware password or iCloud/BitLocker account lock on the device.',
      ],
    };
  }

  if (catKey === 'kendaraan') {
    if (isNew) {
      return {
        idExtras: [
          'Cocokkan nomor rangka, nomor mesin, dan tahun perakitan (NIK) di faktur dealer resmi sebelum menandatangani berita acara serah terima.',
          'Pastikan buku servis gratis berkala, kartu garansi resmi, kunci cadangan, dan toolkit bawaan pabrik diterima lengkap.',
        ],
        enExtras: [
          'Match the frame number, engine number, and production year on the official dealer invoice before signing handover.',
          'Confirm the free periodic service book, official warranty card, spare keys, and factory toolkit are all included.',
        ],
      };
    }
    return {
      idExtras: [
        'Nyalakan mesin dari kondisi dingin untuk mendengar suara tarikan awal dan pastikan tidak ada asap pekat dari knalpot.',
        'Cek masa berlaku pajak tahunan dan lima tahunan di STNK serta pastikan tidak ada blokir tilang elektronik.',
      ],
      enExtras: [
        'Start the engine from cold to listen to the idle sound and make sure there is no thick smoke from the exhaust.',
        'Check the annual and five-year tax dates on the registration papers and make sure there are no ticket blocks.',
      ],
    };
  }

  if (catKey === 'sepeda') {
    if (isNew) {
      return {
        idExtras: [
          'Cocokkan nomor seri rangka di bagian bawah sepeda dengan kartu garansi resmi pabrik.',
          'Pastikan ukuran frame dan spesifikasi komponen bawaan pabrik sesuai dengan katalog resmi tanpa ada bagian yang diganti.',
        ],
        enExtras: [
          'Match the frame serial number under the bottom bracket with the official factory warranty card.',
          'Confirm the frame size and factory component specs match the official catalog with no swapped parts.',
        ],
      };
    }
    return {
      idExtras: [
        'Lihat dudukan RD (rear derailleur hanger) dari belakang sepeda untuk memastikan posisinya lurus dan tidak bengkok.',
        'Tekan bagian depan sepeda sambil menahan rem depan untuk memastikan komstir (headset) dan fork tidak oblak.',
      ],
      enExtras: [
        'Look at the rear derailleur hanger from behind the bike to make sure it sits straight and is not bent.',
        'Rock the handlebars while holding the front brake to make sure the headset and fork have no loose play.',
      ],
    };
  }

  if (catKey === 'elektronik_rumah') {
    if (isNew) {
      return {
        idExtras: [
          'Cocokkan kode model, kapasitas (liter/PK), dan kartu garansi resmi kompresor/motor pada dus dan bodi unit.',
          'Periksa bodi luar dan seluruh rak atau aksesoris bawaan saat barang tiba agar bebas penyok pengiriman.',
        ],
        enExtras: [
          'Match the model code, capacity, and official compressor or motor warranty card on the box and unit.',
          'Inspect the exterior body and all factory shelves or accessories upon delivery to ensure zero transit damage.',
        ],
      };
    }
    return {
      idExtras: [
        'Cek suara kompresor saat menyala (tidak berdengung kasar) dan pastikan bagian dalam cepat dingin atau bekerja merata.',
        'Periksa karet pintu di seluruh tepi bodi untuk memastikan menempel rapat dan tidak bocor udara atau air.',
      ],
      enExtras: [
        'Check the compressor sound while running (no loud knocking) and make sure the interior cools or operates evenly.',
        'Inspect the door rubber gasket all around the edge to make sure it seals tightly without air or water leaks.',
      ],
    };
  }

  if (catKey === 'konsol_game') {
    if (isNew) {
      return {
        idExtras: [
          'Pastikan segel pabrik kotak konsol utuh dan kode wilayah (region) serta kartu garansi resmi sesuai keterangan toko.',
          'Cocokkan nomor seri pada dus luar dengan unit konsol saat video unboxing dan pastikan stik serta kabel asli lengkap.',
        ],
        enExtras: [
          'Confirm the console box factory seal is intact and the region code and official warranty card match the store listing.',
          'Match the outer box serial number with the console unit during unboxing video and confirm the original controller and cables are complete.',
        ],
      };
    }
    return {
      idExtras: [
        'Uji kipas pendingin saat menjalankan game berat untuk memastikan tidak menderu kasar atau memicu overheat.',
        'Periksa port HDMI dan semua port USB di konsol agar tidak longgar atau putus-nyambung di layar TV.',
      ],
      enExtras: [
        'Test the cooling fan while running a demanding game to make sure it does not roar loudly or trigger an overheat warning.',
        'Inspect the HDMI port and all USB ports on the console so they do not wiggle or drop the signal on the TV screen.',
      ],
    };
  }

  if (catKey === 'furnitur') {
    if (isNew) {
      return {
        idExtras: [
          'Ukur dimensi produk di spesifikasi kotak agar sesuai dengan ruangan dan akses pintu rumah Anda.',
          'Periksa semua panel, baut, dan engsel baru di dalam kemasan lengkap serta bebas cacat pengiriman sebelum dirakit.',
        ],
        enExtras: [
          'Check the product dimensions on the box specs to make sure it fits your room and doorway.',
          'Inspect all new panels, bolts, and hinges inside the box to make sure everything is complete and undamaged before assembly.',
        ],
      };
    }
    return {
      idExtras: [
        'Ukur panjang, lebar, dan tinggi barang secara langsung agar sesuai dengan ruang dan akses pintu di tempatmu.',
        'Lihat bagian bawah dan sudut tersembunyi untuk memastikan tidak ada bekas rayap, kayu lapuk, atau karat.',
      ],
      enExtras: [
        'Measure the length, width, and height in person to make sure it fits your room and doorway access.',
        'Inspect the underside and hidden corners to make sure there are no signs of termites, wood rot, or rust.',
      ],
    };
  }

  if (/\b(sepatu|sneakers?|jordan|nike|adidas|new\s*balance|converse|vans|puma|asics|running\s*shoe)\b/i.test((itemName || '').toLowerCase())) {
    if (isNew) {
      return {
        idExtras: [
          'Cocokkan kode ukuran, barcode, dan kode SKU di lidah sepatu dengan label di dus asli, serta cek kerapian jahitan dan lem sol.',
          'Pastikan kotak asli, kertas pembungkus, tag resmi, dan tali sepatu cadangan bawaan pabrik masih lengkap dan belum pernah dipakai.',
        ],
        enExtras: [
          'Match the size tag, barcode, and SKU code inside the tongue with the box label, and inspect the stitching and sole glue lines.',
          'Confirm the original box, tissue paper, official tags, and spare factory laces are complete and completely unworn.',
        ],
      };
    }
    return {
      idExtras: [
        'Cek kode ukuran dan kode SKU di lidah sepatu apakah sama dengan label di dus, serta periksa kerapian jahitan dan lem sol.',
        'Periksa bagian tumit, outsole bawah, dan lipatan depan (crease) untuk memastikan keausan sesuai kondisi yang disebut penjual.',
      ],
      enExtras: [
        'Check that the size tag and SKU code inside the tongue match the box label, and inspect the stitching and sole glue lines.',
        'Inspect the heel lining, bottom outsole wear, and toe-box creases to confirm they match the seller’s stated condition.',
      ],
    };
  }

  if (catKey === 'bahan_pangan') {
    if (/\b(beras|gabah)\b/i.test(lower)) {
      return {
        idExtras: [
          'Ambil segenggam beras untuk cek bulirnya utuh, tidak terlalu banyak patah (menir), bebas kutu atau kerikil, dan tidak berbau apek.',
          'Tanyakan jenis beras (pulen atau pera) dan bandingkan kualitasnya dengan harga beras medium atau premium di lapak sebelah.',
        ],
        enExtras: [
          'Grab a handful of rice to check that the grains are mostly whole, free of weevils or grit, and do not smell musty.',
          'Ask whether the rice is soft or firm-cooking and compare grain quality against nearby stalls.',
        ],
      };
    }
    if (/\b(ikan|nila|lele|patin|gurame|kembung|tongkol|tuna|salmon|bandeng|kakap|udang|cumi)\b/i.test(lower)) {
      return {
        idExtras: [
          'Cek mata ikan masih jernih menonjol (tidak keruh cekung), insang berwarna merah segar, dan dagingnya kembali membal saat ditekan pelan.',
          'Periksa bagian perut tidak lembek atau pecah serta minta ditimbang sebelum atau sesudah dibersihkan sesuai kesepakatan.',
        ],
        enExtras: [
          'Check that the fish eyes are clear and slightly bulging (not cloudy), the gills are bright red, and the flesh springs back when pressed.',
          'Check that the belly is firm and intact, and clarify whether the agreed weight is before or after cleaning.',
        ],
      };
    }
    if (/\b(telur)\b/i.test(lower)) {
      return {
        idExtras: [
          'Periksa setiap cangkang telur masih utuh tanpa retak rambut, bersih, dan terasa berat penuh saat digenggam.',
          'Goyangkan pelan dekat telinga: telur segar tidak berbunyi kocak di dalam, dan pastikan tidak tercampur telur stok lama.',
        ],
        enExtras: [
          'Inspect each eggshell for hairline cracks, cleanliness, and a solid full weight in your hand.',
          'Shake gently: a fresh egg does not slosh inside, and make sure older stock is not mixed into the tray.',
        ],
      };
    }
    if (/\b(ayam|daging|sapi|kambing)\b/i.test(lower)) {
      return {
        idExtras: [
          'Pastikan warna daging cerah alami (tidak pucat kebiruan), permukaan tidak berlendir licin, dan tidak ada bau asam atau menyengat.',
          'Cek apakah daging masih kenyal saat ditekan dan tidak terlalu banyak air atau lemak berlebih yang menambah berat timbangan.',
        ],
        enExtras: [
          'Check that the meat has a natural bright color (not pale or grayish), is not slimy, and has no sour or strong odor.',
          'Press gently to make sure it feels firm and does not contain excess water or heavy fat trimmings inflating the weight.',
        ],
      };
    }
    if (/\b(minyak\s*goreng|gula)\b/i.test(lower)) {
      return {
        idExtras: [
          'Cek kejernihan warna (minyak jernih tidak keruh atau tengik; gula kering tidak menggumpal basah) serta pastikan takaran liter atau kg sesuai.',
          'Bila membeli kemasan, periksa sambungan plastik atau tutup botol tidak rembes dan tanggal kedaluwarsa masih panjang.',
        ],
        enExtras: [
          'Check clarity and texture (oil should be clear with no rancid smell; sugar should be dry with no damp clumps) and confirm the full liter or kg measure.',
          'If buying packaged stock, inspect the pouch seams or bottle cap for leaks and check the expiry date.',
        ],
      };
    }
    if (/\b(bawang|cabai|cabe|brokoli|sayur|apel|jeruk|buah|wortel|tomat|kentang)\b/i.test(lower)) {
      return {
        idExtras: [
          'Pilih yang kulit atau kuntumnya masih kencang, kering, tidak lembek, tidak busuk di bagian bawah, dan bebas bercak jamur.',
          'Cek isi bagian bawah kantong atau tumpukan agar tidak tercampur barang yang layu, memar, atau berlubang ulat.',
        ],
        enExtras: [
          'Pick pieces that feel firm and dry with no soft spots, rot at the base, or mold marks.',
          'Check the bottom of the bag or pile so wilted, bruised, or insect-damaged pieces are not mixed in.',
        ],
      };
    }
    return {
      idExtras: [
        'Cek langsung warna, tekstur, dan aroma bahan pangan di tempat agar benar-benar segar dan layak konsumsi.',
        'Amati timbangan saat penjual menakar serta cek bagian bawah kantong agar tidak tercampur barang yang kurang bagus.',
      ],
      enExtras: [
        'Check the color, texture, and smell directly at the stall so the food is genuinely fresh and good to eat.',
        'Watch the scale while the seller weighs your order and check the bottom of the bag so poorer pieces are not mixed in.',
      ],
    };
  }

  if (/\b(kaos\s*kaki|kaus\s*kaki|socks?|sabuk|ikat\s*pinggang|belt|dompet|wallet|topi|cap|baju|kemeja|kaos|celana|jaket|tas\s*(kulit|pria|wanita))\b/i.test(lower)) {
    return {
      idExtras: [
        'Periksa bahan, jahitan, elastisitas, atau kepala gesper/resleting secara langsung agar rapi, kuat, dan sesuai ukuran yang dibutuhkan.',
        'Bandingkan kualitas bahan dan kerapian finishing dengan lapak sekitar sebelum sepakat harga.',
      ],
      enExtras: [
        'Inspect the material, stitching, stretch, or buckle/zipper in person so it feels sturdy and matches the size you need.',
        'Compare material feel and finish quality with nearby stalls before agreeing on the price.',
      ],
    };
  }

  if (/\b(gitar|guitar|yamaha\s*c40|ukulele|bass\s*gitar|biola|violin)\b/i.test(lower)) {
    return {
      idExtras: [
        'Lihat kelurusan leher gitar (neck) dari ujung kepala ke bodi, dan petik tiap senar di beberapa fret untuk cek apakah ada bunyi sember (fret buzz).',
        'Periksa bagian bridge (dudukan senar) tidak terangkat dari bodi, putaran tuning peg lancar, dan tidak ada retak pada kayu bodi.',
      ],
      enExtras: [
        'Sight down the guitar neck to check it is straight, and pluck each string across multiple frets to test for fret buzz.',
        'Check that the bridge is glued flat to the body, the tuning pegs turn smoothly, and the wood body has no hairline cracks.',
      ],
    };
  }

  if (isNew) {
    return {
      idExtras: [
        'Cocokkan merek, kode tipe, dan spesifikasi varian pada label kotak dengan pesanan agar tidak salah barang.',
        'Pastikan segel pabrik masih utuh dan simpan nota pembelian resmi sebagai syarat klaim garansi.',
      ],
      enExtras: [
        'Match the exact brand, model code, and variant specs on the box label with your order so you get the right item.',
        'Make sure the factory seal is intact and keep the official store receipt for any warranty claim.',
      ],
    };
  }

  return {
    idExtras: [
      'Cocokkan merek, tipe, dan ukuran barang secara langsung dengan keterangan penjual agar tidak salah varian.',
      'Periksa apakah ada bekas bongkaran atau perbaikan tersembunyi sebelum kamu melunasi pembayaran.',
    ],
    enExtras: [
      'Match the exact brand, model, and size in person against the seller’s description so you do not get the wrong variant.',
      'Check for any signs of tampering or hidden repairs before completing your payment.',
    ],
  };
}

/**
 * Builds 0-2 canonical bilingual extra pairs `{ idText, enText }` where category compatibility
 * and duplicate filtering are evaluated once across the pair, guaranteeing that the number of extras
 * is 100% identical in ID and EN modes for the same audit.
 */
export function buildPairedInspectionExtras(params: {
  itemName: string;
  category?: string;
  declaredCondition?: string;
  aiExtras?: string[];
  aiExtrasId?: string[];
  aiExtrasEn?: string[];
}): BilingualChecklistExtraPair[] {
  const categoryKey = detectInspectionCategory(params.itemName, params.category);
  const isNew = isBrandNewCondition(params.declaredCondition);
  const incompatibleRe = INCOMPATIBLE_EXTRA_PATTERNS[categoryKey];
  const templateDefs = isNew ? CATEGORY_TEMPLATES_NEW[categoryKey] : CATEGORY_TEMPLATES[categoryKey];
  const existingLabelsId = templateDefs.map((d) => d.label);
  const existingLabelsEn = templateDefs.map((d) => d.labelEn);

  let listId = Array.isArray(params.aiExtrasId) ? params.aiExtrasId : [];
  let listEn = Array.isArray(params.aiExtrasEn) ? params.aiExtrasEn : [];
  const listFallback = Array.isArray(params.aiExtras) ? params.aiExtras : [];

  if (listId.length === 0 && listEn.length === 0 && listFallback.length === 0 && (params.itemName || '').trim().length > 0) {
    const det = generateDeterministicItemExtras(params.itemName, params.category, params.declaredCondition);
    listId = det.idExtras;
    listEn = det.enExtras;
  }

  const maxLen = Math.max(listId.length, listEn.length, listFallback.length);

  const pairs: BilingualChecklistExtraPair[] = [];
  for (let i = 0; i < maxLen && pairs.length < 2; i += 1) {
    const rawId = listId[i] || listFallback[i] || listEn[i] || '';
    const rawEn = listEn[i] || listFallback[i] || listId[i] || '';
    const idText = ensureChecklistExtraLanguage(rawId, 'id');
    const enText = ensureChecklistExtraLanguage(rawEn, 'en');
    if (idText.length < 10 || enText.length < 10) continue;
    if (incompatibleRe && (incompatibleRe.test(idText) || incompatibleRe.test(enText))) continue;
    if (isNew && (USED_ONLY_EXTRA_RE.test(idText) || USED_ONLY_EXTRA_RE.test(enText))) continue;
    // Language-invariant duplicate check: evaluate against canonical ID labels so ID and EN always keep the exact same pairs
    if (isNearDuplicate(idText, existingLabelsId) && isNearDuplicate(enText, existingLabelsEn)) {
      continue;
    }
    if (isNearDuplicate(idText, pairs.map((p) => p.idText))) continue;

    pairs.push({ idText, enText });
    existingLabelsId.push(idText);
    existingLabelsEn.push(enText);
  }

  if (pairs.length < 2 && (params.itemName || '').trim().length > 0) {
    const det = generateDeterministicItemExtras(params.itemName, params.category, params.declaredCondition);
    for (let i = 0; i < det.idExtras.length && pairs.length < 2; i += 1) {
      const candId = det.idExtras[i];
      const candEn = det.enExtras[i] || det.idExtras[i];
      if (!pairs.some((p) => p.idText === candId)) {
        pairs.push({ idText: candId, enText: candEn });
      }
    }
  }

  return pairs;
}

/**
 * Builds the hybrid checklist:
 * 1) Deterministic hardcoded category backbone (4-6 items), adapted for Brand New vs Used condition
 * 2) Up to 2 AI-generated item-specific extras (bilingual paired so item count is identical in ID & EN)
 * 3) Live claim matching against seller's reason + seller's pasted reply
 */
export function buildHybridInspectionChecklist(params: {
  itemName: string;
  category?: string;
  declaredCondition?: string;
  aiExtras?: string[];
  aiExtrasId?: string[];
  aiExtrasEn?: string[];
  sellerTexts?: string[];
  lang?: Language;
}): {
  categoryKey: InspectionCategoryKey;
  categoryLabel: string;
  items: InspectionChecklistItem[];
} {
  const lang: Language = params.lang === 'en' ? 'en' : 'id';
  const categoryKey = detectInspectionCategory(params.itemName, params.category);
  const isNew = isBrandNewCondition(params.declaredCondition);
  const templateDefs = isNew ? CATEGORY_TEMPLATES_NEW[categoryKey] : CATEGORY_TEMPLATES[categoryKey];
  const combinedSellerText = (params.sellerTexts || []).filter(Boolean).join(' . ');
  const claimNotice = getSellerClaimCheckNotice(lang);

  const items: InspectionChecklistItem[] = templateDefs.map((def) => {
    const claimed =
      combinedSellerText.trim().length > 0 && def.claimKeywords.test(combinedSellerText);
    return {
      id: def.id,
      label: lang === 'en' ? def.labelEn : def.label,
      source: 'template',
      sellerClaimNotice: claimed ? claimNotice : null,
    };
  });

  const pairedExtras = buildPairedInspectionExtras({
    itemName: params.itemName,
    category: params.category,
    declaredCondition: params.declaredCondition,
    aiExtras: params.aiExtras,
    aiExtrasId: params.aiExtrasId,
    aiExtrasEn: params.aiExtrasEn,
  });

  for (let i = 0; i < pairedExtras.length; i += 1) {
    const pair = pairedExtras[i];
    const activeLabel = lang === 'en' ? pair.enText : pair.idText;
    const combinedPairText = `${pair.idText} ${pair.enText}`;
    const extraKeywords = combinedPairText
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(
        (w) =>
          w.length >= 5 &&
          ![
            'lihat',
            'untuk',
            'apakah',
            'pastikan',
            'dengan',
            'sebelum',
            'barang',
            'masih',
            'tidak',
            'bagian',
            'kondisi',
            'check',
            'before',
            'paying',
            'inspect',
            'verify',
            'whether',
          ].includes(w),
      );
    const sellerLower = combinedSellerText.toLowerCase();
    const extraClaimed =
      sellerLower.length > 0 &&
      extraKeywords.some((kw) => sellerLower.includes(kw)) &&
      /(bagus|mulus|sehat|normal|aman|lancar|awet|baru|resmi|ori|original|terawat|no\s*minus|good|clean|healthy|works|fine|great|new)/i.test(
        sellerLower,
      );

    items.push({
      id: `ai_extra_${i + 1}`,
      label: activeLabel,
      source: 'ai_specific',
      sellerClaimNotice: extraClaimed ? claimNotice : null,
    });
  }

  return {
    categoryKey,
    categoryLabel: inspectionCategoryLabel(categoryKey, lang),
    items,
  };
}

// Local persistence for P0-1 & P1-1 (keyed by Firestore recordId or fallback item signature)
const CHECKLIST_STORAGE_PREFIX = 'tawarlab_checklist_v1_';

export interface SavedChecklistSnapshot {
  itemName?: string;
  checkedIds: string[];
  aiExtras: string[];
  aiExtrasId?: string[];
  aiExtrasEn?: string[];
}

export function buildChecklistFallbackKey(itemName: string, askingPrice: number): string {
  const norm = (itemName || 'item')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .slice(0, 64);
  return `item_${norm}_${Math.max(0, Math.round(askingPrice || 0))}`;
}

export function isSnapshotForSameItem(
  snapshotItemName: string | undefined,
  targetItemName: string,
  targetCategory?: string,
): boolean {
  if (!snapshotItemName || !snapshotItemName.trim()) return true;
  const a = snapshotItemName.trim().toLowerCase();
  const b = (targetItemName || '').trim().toLowerCase();
  if (!b) return true;
  if (a === b || a.includes(b) || b.includes(a)) return true;
  const catA = detectInspectionCategory(a);
  const catB = detectInspectionCategory(b, targetCategory);
  if (catA !== catB) return false;
  const tokensA = a.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((t) => t.length >= 3);
  const tokensB = new Set(b.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((t) => t.length >= 3));
  return tokensA.some((t) => tokensB.has(t));
}

export function loadChecklistSnapshot(storageKey: string): SavedChecklistSnapshot {
  if (typeof window === 'undefined' || !storageKey) {
    return { checkedIds: [], aiExtras: [], aiExtrasId: [], aiExtrasEn: [] };
  }
  try {
    const raw = window.localStorage.getItem(`${CHECKLIST_STORAGE_PREFIX}${storageKey}`);
    if (!raw) return { checkedIds: [], aiExtras: [], aiExtrasId: [], aiExtrasEn: [] };
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      return {
        checkedIds: parsed.filter(
          (v): v is string => typeof v === 'string' && v.length > 0 && v.length <= 64,
        ),
        aiExtras: [],
        aiExtrasId: [],
        aiExtrasEn: [],
      };
    }
    if (parsed && typeof parsed === 'object') {
      const obj = parsed as {
        itemName?: unknown;
        checkedIds?: unknown;
        aiExtras?: unknown;
        aiExtrasId?: unknown;
        aiExtrasEn?: unknown;
      };
      const itemName = typeof obj.itemName === 'string' ? obj.itemName.slice(0, 160) : undefined;
      const checkedIds = Array.isArray(obj.checkedIds)
        ? obj.checkedIds.filter(
            (v): v is string => typeof v === 'string' && v.length > 0 && v.length <= 64,
          )
        : [];
      const aiExtras = Array.isArray(obj.aiExtras)
        ? obj.aiExtras
            .filter((v): v is string => typeof v === 'string' && v.trim().length >= 10)
            .map((v) => sanitizeChecklistText(v))
            .slice(0, 2)
        : [];
      const aiExtrasId = Array.isArray(obj.aiExtrasId)
        ? obj.aiExtrasId
            .filter((v): v is string => typeof v === 'string' && v.trim().length >= 10)
            .map((v) => ensureChecklistExtraLanguage(v, 'id'))
            .slice(0, 2)
        : aiExtras.map((v) => ensureChecklistExtraLanguage(v, 'id'));
      const aiExtrasEn = Array.isArray(obj.aiExtrasEn)
        ? obj.aiExtrasEn
            .filter((v): v is string => typeof v === 'string' && v.trim().length >= 10)
            .map((v) => ensureChecklistExtraLanguage(v, 'en'))
            .slice(0, 2)
        : aiExtras.map((v) => ensureChecklistExtraLanguage(v, 'en'));
      return { itemName, checkedIds, aiExtras, aiExtrasId, aiExtrasEn };
    }
    return { checkedIds: [], aiExtras: [], aiExtrasId: [], aiExtrasEn: [] };
  } catch {
    return { checkedIds: [], aiExtras: [], aiExtrasId: [], aiExtrasEn: [] };
  }
}

export function saveChecklistSnapshot(
  storageKey: string,
  snapshot: SavedChecklistSnapshot,
): void {
  if (typeof window === 'undefined' || !storageKey) return;
  try {
    const cleanIds = Array.from(
      new Set(
        snapshot.checkedIds.filter(
          (v) => typeof v === 'string' && v.length > 0 && v.length <= 64,
        ),
      ),
    );
    const rawFallback = snapshot.aiExtras || [];
    const rawId = snapshot.aiExtrasId && snapshot.aiExtrasId.length > 0 ? snapshot.aiExtrasId : rawFallback;
    const rawEn = snapshot.aiExtrasEn && snapshot.aiExtrasEn.length > 0 ? snapshot.aiExtrasEn : rawFallback;

    const cleanExtrasId = Array.from(
      new Set(
        rawId
          .map((v) => ensureChecklistExtraLanguage(v, 'id'))
          .filter((v) => v.length >= 10),
      ),
    ).slice(0, 2);
    const cleanExtrasEn = Array.from(
      new Set(
        rawEn
          .map((v) => ensureChecklistExtraLanguage(v, 'en'))
          .filter((v) => v.length >= 10),
      ),
    ).slice(0, 2);
    const cleanExtras = cleanExtrasId.length > 0 ? cleanExtrasId : cleanExtrasEn;

    if (cleanIds.length === 0 && cleanExtras.length === 0) {
      window.localStorage.removeItem(`${CHECKLIST_STORAGE_PREFIX}${storageKey}`);
    } else {
      window.localStorage.setItem(
        `${CHECKLIST_STORAGE_PREFIX}${storageKey}`,
        JSON.stringify({
          itemName: snapshot.itemName ? snapshot.itemName.slice(0, 160) : undefined,
          checkedIds: cleanIds,
          aiExtras: cleanExtras,
          aiExtrasId: cleanExtrasId,
          aiExtrasEn: cleanExtrasEn,
        }),
      );
    }
  } catch {
    // ignore storage quota failures
  }
}

export function loadCheckedChecklistIds(storageKey: string): string[] {
  return loadChecklistSnapshot(storageKey).checkedIds;
}

export function saveCheckedChecklistIds(
  storageKey: string,
  checkedIds: string[],
  aiExtras?: string[],
  itemName?: string,
  aiExtrasId?: string[],
  aiExtrasEn?: string[],
): void {
  const existing = loadChecklistSnapshot(storageKey);
  saveChecklistSnapshot(storageKey, {
    itemName: itemName || existing.itemName,
    checkedIds,
    aiExtras: aiExtras !== undefined ? aiExtras : existing.aiExtras,
    aiExtrasId: aiExtrasId !== undefined ? aiExtrasId : existing.aiExtrasId,
    aiExtrasEn: aiExtrasEn !== undefined ? aiExtrasEn : existing.aiExtrasEn,
  });
}

export function getSavedChecklistDetailForRecord(
  recordId: string,
  itemName: string,
  category: string,
  sellerReason?: string,
  askingPrice?: number,
  lang: Language = 'id',
  firestoreExtrasId?: string[],
  firestoreExtrasEn?: string[],
  firestoreCheckedIds?: string[],
  declaredCondition?: string,
): {
  categoryLabel: string;
  items: InspectionChecklistItem[];
  checkedIds: string[];
  checkedCount: number;
  totalCount: number;
} {
  const rawFromRecord = loadChecklistSnapshot(recordId);
  const recordMatches = isSnapshotForSameItem(rawFromRecord.itemName, itemName, category);
  const fromRecord = recordMatches
    ? rawFromRecord
    : { checkedIds: [], aiExtras: [], aiExtrasId: [], aiExtrasEn: [] };

  const fallbackKey =
    typeof askingPrice === 'number' ? buildChecklistFallbackKey(itemName, askingPrice) : '';
  const rawFromFallback = fallbackKey
    ? loadChecklistSnapshot(fallbackKey)
    : { checkedIds: [], aiExtras: [], aiExtrasId: [], aiExtrasEn: [] };
  const fallbackMatches = isSnapshotForSameItem(rawFromFallback.itemName, itemName, category);
  const fromFallback = fallbackMatches
    ? rawFromFallback
    : { checkedIds: [], aiExtras: [], aiExtrasId: [], aiExtrasEn: [] };

  const chosenSnap =
    (fromRecord.aiExtras && fromRecord.aiExtras.length > 0) ||
    (fromRecord.aiExtrasId && fromRecord.aiExtrasId.length > 0)
      ? fromRecord
      : (firestoreExtrasId && firestoreExtrasId.length > 0) ||
          (firestoreExtrasEn && firestoreExtrasEn.length > 0)
        ? {
            checkedIds: Array.isArray(firestoreCheckedIds) ? firestoreCheckedIds : [],
            aiExtras: firestoreExtrasId || firestoreExtrasEn || [],
            aiExtrasId: firestoreExtrasId || [],
            aiExtrasEn: firestoreExtrasEn || [],
          }
        : fromFallback;

  const checkedIds =
    fromRecord.checkedIds.length > 0
      ? fromRecord.checkedIds
      : Array.isArray(firestoreCheckedIds) && firestoreCheckedIds.length > 0
        ? firestoreCheckedIds
        : Array.from(new Set([...fromRecord.checkedIds, ...fromFallback.checkedIds]));

  const built = buildHybridInspectionChecklist({
    itemName,
    category,
    declaredCondition,
    aiExtras: chosenSnap.aiExtras,
    aiExtrasId: chosenSnap.aiExtrasId,
    aiExtrasEn: chosenSnap.aiExtrasEn,
    sellerTexts: sellerReason ? [sellerReason] : [],
    lang,
  });
  const validItemIds = new Set(built.items.map((it) => it.id));
  const validChecked = checkedIds.filter((id) => validItemIds.has(id));

  return {
    categoryLabel: built.categoryLabel,
    items: built.items,
    checkedIds: validChecked,
    checkedCount: validChecked.length,
    totalCount: built.items.length,
  };
}

export function getSavedChecklistProgressForRecord(
  recordId: string,
  itemName: string,
  category: string,
  askingPrice?: number,
  lang: Language = 'id',
  firestoreExtrasId?: string[],
  firestoreExtrasEn?: string[],
  firestoreCheckedIds?: string[],
  declaredCondition?: string,
): { checkedCount: number; totalTemplateCount: number } {
  const detail = getSavedChecklistDetailForRecord(
    recordId,
    itemName,
    category,
    '',
    askingPrice,
    lang,
    firestoreExtrasId,
    firestoreExtrasEn,
    firestoreCheckedIds,
    declaredCondition,
  );
  return {
    checkedCount: detail.checkedCount,
    totalTemplateCount: detail.totalCount,
  };
}
