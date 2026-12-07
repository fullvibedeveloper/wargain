import React from 'react';
import { ArrowRight, ArrowUpRight, Landmark, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useLanguage } from '../lib/i18n';
import { formatRupiah, formatSignedRupiah } from '../lib/format';
import { SCAM_VERIFICATION_STEPS, SCAM_VERIFICATION_STEPS_EN } from '../lib/pricingEngine';
import { WargainWordmark } from './WargainWordmark';

interface LandingPageProps {
  isSigningIn: boolean;
  onSignIn: () => void;
  onTryGuest: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({ isSigningIn, onSignIn, onTryGuest }) => {
  const { lang, t } = useLanguage();

  return (
    <div className="space-y-20 lg:space-y-24 pb-8">
      {/* SECTION 1: HERO - Asymmetric 2-Column Editorial Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch pt-2 lg:pt-6">
        <div className="lg:col-span-7 flex flex-col justify-between space-y-8">
          <div className="space-y-5">
            <p
              data-testid="hero-eyebrow"
              className="text-xs font-mono text-[#0369A1]"
            >
              <WargainWordmark className="font-semibold" />
              {' · '}
              {lang === 'en' ? (
                <>
                  <span className="font-semibold text-[#0C4A6E]">The</span>{' '}
                  <span className="font-semibold text-[#9F1239]">war</span>{' '}
                  <span className="font-semibold text-[#0C4A6E]">of</span>{' '}
                  <span className="font-semibold text-[#0284C7]">bargaining</span>
                  {' · Buyer & Seller · Online & Offline'}
                </>
              ) : (
                <>
                  <span className="font-semibold text-[#9F1239]">Tawar</span>{' '}
                  <span className="font-semibold text-[#0284C7]">Harga</span>{' '}
                  <span className="font-semibold text-[#7C3AED]">Instan</span>
                  {' · Pembeli & Penjual · Online & Offline'}
                </>
              )}
            </p>
            <h1 className="font-display text-[clamp(1.85rem,3.3vw,2.75rem)] leading-[1.12] font-semibold tracking-tight text-[#0C4A6E]">
              {t(
                'Cek harga pasar sebelum menawar — dari toko online dan harga resmi — lalu siapkan naskah tawarmu.',
                'Check the market price before you bargain — from online stores and official prices — then prepare your bargaining script.',
              )}
            </h1>
            <p className="text-base sm:text-lg font-display font-medium text-[#0369A1] leading-snug max-w-xl">
              {t(
                'Tawar-menawar itu perang psikologis. Menangkan dengan data, secara sopan.',
                'Bargaining is a psychological war. Win it with data, politely.',
              )}
            </p>
            <p className="text-sm sm:text-base text-[#0C4A6E] leading-relaxed max-w-xl">
              {t(
                'Wargain membaca foto label harga, mengecek kondisi fisik barang bekas, membandingkan harga langsung di Tokopedia, Blibli, harga resmi PIHPS Bank Indonesia, dan bukti bayar asli, lalu menyiapkan naskah tawar siap kirim untuk pembeli maupun penjual.',
                'Wargain reads price tag photos, inspects used item condition, compares live listings from Tokopedia, Blibli, official PIHPS Bank Indonesia prices, and verified payment receipts, and drafts ready-to-send bargaining scripts for buyers and sellers.',
              )}
            </p>
          </div>

          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onTryGuest}
                className="min-h-[44px] px-6 py-3 text-sm font-semibold bg-[#0284C7] text-white hover:bg-[#0369A1] transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{t('Coba Cek Harga Tanpa Login', 'Try a Price Check Without Logging In')}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={isSigningIn}
                onClick={onSignIn}
                className="min-h-[44px] px-5 py-3 text-sm font-semibold border border-[#0284C7] bg-white text-[#0C4A6E] hover:bg-[#E0F2FE] transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <span>
                  {isSigningIn
                    ? t('Menghubungkan Google...', 'Connecting to Google...')
                    : t('Masuk dengan Google', 'Sign in with Google')}
                </span>
              </button>
            </div>

            <div className="space-y-4 pt-6 border-t border-[#BAE6FD] max-w-xl">
              <div className="grid grid-cols-3 gap-6">
                <div>
                  <p className="font-mono tabular-nums text-lg font-semibold text-[#0C4A6E]">
                    {t('6 Hal', '6 Factors')}
                  </p>
                  <p className="text-xs text-[#0369A1] mt-0.5">
                    {t('Rincian penentu harga', 'Clear price breakdown')}
                  </p>
                </div>
                <div>
                  <p className="font-mono tabular-nums text-lg font-semibold text-[#0369A1]">
                    {t('2 Sisi', '2 Sides')}
                  </p>
                  <p className="text-xs text-[#0369A1] mt-0.5">
                    {t('Saya mau beli & jual', 'I want to buy & sell')}
                  </p>
                </div>
                <div>
                  <p className="font-mono tabular-nums text-lg font-semibold text-[#0C4A6E]">
                    {t('4 Karakter', '4 Personas')}
                  </p>
                  <p className="text-xs text-[#0369A1] mt-0.5">
                    {t('Latihan tawar-menawar', 'Bargaining practice')}
                  </p>
                </div>
              </div>

              <div
                data-testid="coverage-honesty-line"
                className="flex items-start gap-2.5 px-3.5 py-2.5 bg-white border border-[#BAE6FD] text-xs font-medium text-[#0C4A6E]"
              >
                <ShieldCheck className="w-4 h-4 text-[#0284C7] shrink-0 mt-0.5" />
                <span>
                  {t(
                    "Di luar cakupan? Kami bilang 'tidak bisa dinilai' — bukan menebak.",
                    "Out of coverage? We say 'cannot be assessed' — we don't guess.",
                  )}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Static Product Architecture Specimen */}
        <aside
          id="contoh-hasil"
          aria-label={t(
            'Ilustrasi contoh hasil cek harga Wargain',
            'Sample Wargain price check result',
          )}
          className="lg:col-span-5 bg-white border border-[#9F1239] border-t-4 border-t-[#9F1239] flex flex-col justify-between"
        >
          <div className="px-6 py-4 border-b border-[#BAE6FD] flex items-center justify-between gap-2 bg-[#F0F9FF]">
            <span className="text-xs font-mono text-[#0369A1]">
              {t('Contoh Hasil Cek Harga', 'Sample Price Check Result')}
            </span>
            <span className="text-xs font-mono text-[#0369A1] font-semibold">
              {t('84% yakin', '84% confident')}
            </span>
          </div>

          <div className="p-6 space-y-5 flex-1">
            <div>
              <p className="text-xs text-[#0369A1]">
                {t(
                  'Saya mau beli · Bandung · Ketemuan / COD',
                  'I want to buy · Bandung · In-person / COD',
                )}
              </p>
              <p className="font-display text-lg font-semibold text-[#0C4A6E] mt-1">
                {t(
                  'Sony Alpha A6400 + Lensa Kit 16-50mm',
                  'Sony Alpha A6400 + 16-50mm Kit Lens',
                )}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4 py-4 border-y border-[#BAE6FD]">
              <div>
                <p className="text-[11px] font-mono text-[#0369A1]">
                  {t('Kisaran harga yang wajar', 'Fair price range')}
                </p>
                <p className="font-mono tabular-nums text-sm font-semibold text-[#0C4A6E] mt-1">
                  {t(
                    `${formatRupiah(9600000)} sampai ${formatRupiah(10850000)}`,
                    `${formatRupiah(9600000)} to ${formatRupiah(10850000)}`,
                  )}
                </p>
                <p className="text-[11px] font-mono tabular-nums text-[#0369A1] mt-0.5">
                  {t('Harga tengah pasar:', 'Middle market price:')} {formatRupiah(10300000)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-mono text-[#0369A1]">
                  {t('Harga ditawarkan', 'Asking price')}
                </p>
                <p className="font-mono tabular-nums text-sm font-semibold text-[#9F1239] mt-1">
                  {formatRupiah(12200000)}
                </p>
                <p className="inline-block mt-1 px-2 py-0.5 bg-[#FFE4E6] border border-[#9F1239] text-[11px] font-mono font-semibold text-[#9F1239]">
                  {t('Di atas harga pasar +18,4%', 'Above market range +18.4%')}
                </p>
              </div>
            </div>

            <div className="space-y-2.5 text-xs">
              <p className="font-mono text-[11px] text-[#0369A1]">
                {t('Apa saja yang memengaruhi harga', 'What affects this price')}
              </p>
              <div className="flex items-center justify-between gap-3 py-1 border-b border-[#E0F2FE]">
                <span className="text-[#0C4A6E]">
                  {t(
                    'Harga acuan toko online (5 iklan + 2 bukti bayar)',
                    'Online store baseline (5 listings + 2 receipts)',
                  )}
                </span>
                <span className="font-mono tabular-nums text-[#0C4A6E]">
                  {formatRupiah(10950000)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 py-1 border-b border-[#E0F2FE]">
                <span className="text-[#0C4A6E]">
                  {t(
                    'Cek foto fisik (bekas mulus, baret halus)',
                    'Photo check (clean used, light scratches)',
                  )}
                </span>
                <span className="font-mono tabular-nums text-[#0369A1]">
                  {formatSignedRupiah(-450000)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 py-1 border-b border-[#E0F2FE]">
                <span className="text-[#0C4A6E]">
                  {t(
                    'Harga wilayah Bandung & garansi habis',
                    'Bandung regional pricing & expired warranty',
                  )}
                </span>
                <span className="font-mono tabular-nums text-[#0369A1]">
                  {formatSignedRupiah(-200000)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 py-1 border-b border-[#E0F2FE]">
                <span className="font-semibold text-[#0C4A6E]">
                  {t('Harga tengah pasar setelah penyesuaian', 'Adjusted middle market price')}
                </span>
                <span className="font-mono tabular-nums font-semibold text-[#0C4A6E]">
                  {formatRupiah(10300000)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 py-1">
                <span className="text-[#0C4A6E]">
                  {t('Tawaran pertama / Harga target', 'Opening offer / Target price')}
                </span>
                <span className="font-mono tabular-nums font-semibold text-[#0369A1]">
                  {formatRupiah(9400000)} / {formatRupiah(9950000)}
                </span>
              </div>
            </div>
          </div>

          <div className="px-6 py-4 border-t border-[#BAE6FD] bg-[#F0F9FF] text-xs text-[#0369A1]">
            {t(
              'Langsung coba cek harga tanpa login, atau masuk dengan Google untuk menyimpan Riwayat tawar-menawar Anda.',
              'Try a price check right away without logging in, or sign in with Google to save your bargaining History.',
            )}
          </div>
        </aside>
      </section>

      {/* SECTION 2: CORE CAPABILITIES */}
      <section id="fitur" className="space-y-8 scroll-mt-24">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#BAE6FD]">
          <div className="max-w-2xl">
            <p className="text-xs font-mono text-[#0369A1] mb-2">
              {t('Sembilan Kemampuan Utama', 'Nine Core Capabilities')}
            </p>
            <h2 className="font-display text-2xl lg:text-3xl font-semibold tracking-tight text-[#0C4A6E]">
              {t(
                'Semua angka dijelaskan terbuka, bukan sekadar tebakan',
                'Every number explained openly, never a black-box guess',
              )}
            </h2>
          </div>
          <p className="text-xs text-[#0369A1] max-w-sm">
            {t(
              'Cek Harga, Penjual Membalas, Bandingkan Listing, Daftar Cek Fisik, dan Simulasi Tawar langsung aktif tanpa login. Masuk Google untuk menyimpan Riwayat dan Bukti Bayar.',
              'Price Check, Seller Replies, Compare Listings, Physical Checklist, and Bargaining Practice work right away without logging in. Sign in with Google to save History and Payment Receipts.',
            )}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 border-t border-l border-[#BAE6FD] bg-white">
          <article className="lg:col-span-2 p-7 lg:p-8 border-r border-b border-[#BAE6FD] space-y-3">
            <p className="text-xs font-mono text-[#0369A1]">
              {t('01. Sumber Harga & Tautan Langsung', '01. Price Sources & Direct Links')}
            </p>
            <h3 className="font-display text-xl font-semibold text-[#0C4A6E]">
              {t(
                'Tampilkan bukti harga, bukan sekadar bilang mahal atau murah',
                'Show real price evidence, not just a vague cheap-or-expensive label',
              )}
            </h3>
            <p className="text-sm text-[#0C4A6E] leading-relaxed max-w-2xl">
              {t(
                'Setiap pengecekan mencari harga langsung di Tokopedia, Blibli, dan toko online Indonesia lainnya serta menampilkan daftar iklan barang lengkap dengan nama toko, harga, tanggal, dan tautan yang bisa Anda buka dan periksa sendiri.',
                'Every price check searches live listings on Tokopedia, Blibli, and other Indonesian online stores, showing actual product ads with store name, price, date, and direct links you can open and verify yourself.',
              )}
            </p>
          </article>

          <article className="p-7 lg:p-8 border-r border-b border-[#BAE6FD] space-y-3">
            <p className="text-xs font-mono text-[#0369A1]">
              {t('02. Harga dari Bukti Bayar Asli', '02. Prices from Verified Receipts')}
            </p>
            <h3 className="font-display text-xl font-semibold text-[#0C4A6E]">
              {t(
                'Lebih diutamakan karena transaksi sudah benar-benar terjadi',
                'Weighted higher because the transaction actually happened',
              )}
            </h3>
            <p className="text-sm text-[#0C4A6E] leading-relaxed">
              {t(
                'Unggah foto bukti bayar (nota) kasir atau tangkapan layar pesanan selesai. Server memeriksa keasliannya tanpa menyimpan data pribadi, lalu menjadikannya acuan yang lebih kuat dibanding harga iklan biasa.',
                'Upload a receipt photo or completed order screenshot. The server checks authenticity without storing personal data, using it as a stronger benchmark than asking prices alone.',
              )}
            </p>
          </article>

          <article className="p-7 lg:p-8 border-r border-b border-[#BAE6FD] space-y-3">
            <p className="text-xs font-mono text-[#0369A1]">
              {t('03. Seberapa Yakin & 6 Hal Penentu', '03. How Confident Is This Result & 6 Factors')}
            </p>
            <h3 className="font-display text-xl font-semibold text-[#0C4A6E]">
              {t(
                'Rincian hitungan yang jujur dan mudah dibaca',
                'Honest, plain-language breakdown of every calculation',
              )}
            </h3>
            <p className="text-sm text-[#0C4A6E] leading-relaxed">
              {t(
                'Setiap hasil memecah pengaruh harga toko online, bukti bayar asli, wilayah, kondisi barang, alasan penjual, dan pasokan barang beserta penjelasan seberapa yakin datanya.',
                'Every result breaks down the impact of online store prices, verified receipts, city, item condition, seller claims, and local supply along with a transparent confidence score.',
              )}
            </p>
          </article>

          <article className="lg:col-span-2 p-7 lg:p-8 border-r border-b border-[#BAE6FD] space-y-3">
            <p className="text-xs font-mono text-[#0369A1]">
              {t(
                '04. Baca Foto Label Harga & Cek Kondisi Fisik',
                '04. Read Price Tag Photos & Inspect Physical Condition',
              )}
            </p>
            <h3 className="font-display text-xl font-semibold text-[#0C4A6E]">
              {t(
                'Foto label harga dibaca otomatis dan kondisi fisik dicek langsung',
                'Price tag photos are read automatically and physical wear is checked directly',
              )}
            </h3>
            <p className="text-sm text-[#0C4A6E] leading-relaxed max-w-2xl">
              {t(
                'Foto label etalase toko atau tangkapan layar toko online langsung mengisi nama barang dan harganya secara otomatis. Untuk barang bekas, unggah foto fisik barang agar sistem melihat goresan, bekas pakai, dan kelengkapannya.',
                'A photo of a store price tag or marketplace screenshot fills in the item name and price automatically. For used goods, upload item photos so the system checks scratches, wear, and included accessories.',
              )}
            </p>
          </article>

          <article className="lg:col-span-2 p-7 lg:p-8 border-r border-b border-[#BAE6FD] space-y-3">
            <p className="text-xs font-mono text-[#0369A1]">
              {t('05. Naskah & Latihan Tawar-Menawar', '05. Bargaining Scripts & Practice Simulator')}
            </p>
            <h3 className="font-display text-xl font-semibold text-[#0C4A6E]">
              {t(
                'Latihan menawar dulu sebelum chat atau ketemuan langsung',
                'Practice bargaining before you chat or meet in person',
              )}
            </h3>
            <p className="text-sm text-[#0C4A6E] leading-relaxed max-w-2xl">
              {t(
                'Ubah hasil cek harga menjadi latihan tawar-menawar melawan penjual atau pembeli simulasi dengan 4 karakter nyata: Keras Kepala, Ramah, Licik, atau Profesional Toko. Panel pelatih langsung menilai setiap balasan dan memberi saran langkah berikutnya.',
                'Turn any price check into a live bargaining rehearsal against a simulated seller or buyer with 4 realistic personas: Stubborn, Friendly, Sly, or Store Clerk. A real-time coach scores every reply and suggests your next move.',
              )}
            </p>
          </article>

          <article className="p-7 lg:p-8 border-r border-b border-[#BAE6FD] space-y-3">
            <p className="text-xs font-mono text-[#0369A1]">
              {t('06. Riwayat & Ekspor', '06. History & Export')}
            </p>
            <h3 className="font-display text-xl font-semibold text-[#0C4A6E]">
              {t(
                'Riwayat 50 pengecekan terakhir, PDF, CSV & 6 mata uang',
                'History of your last 50 checks, PDF, CSV & 6 currencies',
              )}
            </h3>
            <p className="text-sm text-[#0C4A6E] leading-relaxed">
              {t(
                'Simpan Riwayat 50 pengecekan terakhir dan catat hasil tawar untuk menghitung total penghematan. Ringkasan hasil bisa disalin ke chat, dicetak jadi PDF, atau diekspor ke CSV, dengan dukungan 6 mata uang: IDR, USD, SGD, MYR, EUR, GBP.',
                'Keep a History of your last 50 checks and log final deal prices to track total savings. Copy summaries to chat, print clean PDFs, or export to CSV, with automatic conversion across 6 currencies: IDR, USD, SGD, MYR, EUR, GBP.',
              )}
            </p>
          </article>

          <article className="p-7 lg:p-8 border-r border-b border-[#BAE6FD] space-y-3">
            <p className="text-xs font-mono text-[#0369A1]">
              {t('07. Bandingkan Listing', '07. Compare Listings')}
            </p>
            <h3 className="font-display text-xl font-semibold text-[#0C4A6E]">
              {t(
                'Pilih tawaran terbaik tanpa tertipu varian beda atau aksesoris',
                'Pick the best offer without variant or accessory distortion',
              )}
            </h3>
            <p className="text-sm text-[#0C4A6E] leading-relaxed">
              {t(
                'Tempel hingga 2 listing pembanding terhadap hasil utama. Wargain menerapkan pengelompokan varian agar spesifikasi setara, filter aksesoris atau barang cacat, serta penghapusan tautan ganda lintas toko.',
                'Paste up to 2 competing listings against your main check. Wargain applies variant grouping to match specs, filters out accessories or broken units, and removes cross-store duplicate listings.',
              )}
            </p>
          </article>

          <article className="p-7 lg:p-8 border-r border-b border-[#BAE6FD] space-y-3">
            <p className="text-xs font-mono text-[#0369A1]">
              {t('08. Daftar Cek Fisik', '08. Physical Checklist')}
            </p>
            <h3 className="font-display text-xl font-semibold text-[#0C4A6E]">
              {t(
                'Panduan cek kondisi Baru vs Bekas plus daftar cek belanja',
                'New vs Used inspection steps plus a tailored shopping checklist',
              )}
            </h3>
            <p className="text-sm text-[#0C4A6E] leading-relaxed">
              {t(
                'Daftar cek otomatis menyesuaikan kondisi barang (Baru vs Bekas), mulai dari keutuhan segel pabrik dan garansi hingga kondisi fisik dan fungsi utama, dilengkapi daftar cek belanja khusus per kategori barang.',
                'Checklists adapt automatically to New vs Used condition, covering factory seals and warranty or physical wear and core functions, paired with a shopping checklist tailored to the item category.',
              )}
            </p>
          </article>

          <article className="p-7 lg:p-8 border-r border-b border-[#BAE6FD] space-y-3">
            <p className="text-xs font-mono text-[#0369A1]">
              {t('09. Penjual Membalas', '09. Seller Replies')}
            </p>
            <h3 className="font-display text-xl font-semibold text-[#0C4A6E]">
              {t(
                'Tempel balasan penjual untuk strategi lanjutan yang terkontrol',
                'Paste the seller’s reply for disciplined next-step scripts',
              )}
            </h3>
            <p className="text-sm text-[#0C4A6E] leading-relaxed">
              {t(
                'Tempel balasan penjual ke panel Penjual Membalas untuk membaca posisi penjual dan menyiapkan balasan sopan. Jika penjual menyatakan harga net, protokol net berjalan dengan maksimal 2 tes sopan lalu berhenti.',
                'Paste the seller’s reply into Seller Replies to read their stance and draft a calm counter. When a seller states a net or final price, Wargain runs the net protocol with a maximum of 2 polite tests then stops.',
              )}
            </p>
          </article>
        </div>
      </section>

      {/* SECTION 2B: OFFICIAL PIHPS DATA & SCAM ALERT GUARDRAILS */}
      <section id="acuan-keamanan" className="grid grid-cols-1 lg:grid-cols-2 gap-8 scroll-mt-24">
        <article
          data-testid="pihps-section"
          className="bg-white border border-[#BAE6FD] border-t-4 border-t-[#0284C7] p-7 lg:p-8 space-y-4 flex flex-col justify-between"
        >
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-mono text-[#0369A1]">
              <Landmark className="w-4 h-4 text-[#0284C7] shrink-0" />
              <span>{t('Acuan Pangan Tradisional', 'Traditional Market Benchmark')}</span>
            </div>
            <h2 className="font-display text-xl lg:text-2xl font-semibold tracking-tight text-[#0C4A6E]">
              {t('Harga Resmi PIHPS — Bank Indonesia', 'Official PIHPS Prices — Bank Indonesia')}
            </h2>
            <p className="text-sm text-[#0C4A6E] leading-relaxed">
              {t(
                'Untuk bahan pokok dan pangan strategis, Wargain membandingkan harga dengan data resmi PIHPS (Bank Indonesia) per provinsi sebagai acuan pasar tradisional, bukan hanya harga iklan toko online.',
                'For food staples and essential groceries, Wargain checks official PIHPS (Bank Indonesia) prices per province as the traditional-market reference rather than relying only on online store listings.',
              )}
            </p>
          </div>

          <div className="bg-[#F0F9FF] border border-[#BAE6FD] p-4 space-y-2 text-xs">
            <p className="font-mono font-semibold text-[#0369A1]">
              {t('Contoh Data Resmi PIHPS di Aplikasi', 'Real PIHPS App Data Example')}
            </p>
            <p className="font-semibold text-[#0C4A6E]">
              {t(
                'Beras premium 5 kg · DKI Jakarta · Observasi 4 Des 2026',
                'Premium rice 5 kg · DKI Jakarta · Observation Dec 4, 2026',
              )}
            </p>
            <p className="font-mono tabular-nums font-semibold text-[#0284C7]">
              {t(
                'Kisaran acuan PIHPS: Rp 104.800 sampai Rp 110.200',
                'PIHPS reference range: Rp 104.800 to Rp 110.200',
              )}
            </p>
          </div>
        </article>

        <article
          data-testid="scam-alert-section"
          className="bg-[#FFF1F2] border-2 border-[#9F1239] p-7 lg:p-8 space-y-4 text-[#9F1239]"
        >
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-mono font-semibold text-[#9F1239]">
              <ShieldAlert className="w-4 h-4 text-[#9F1239] shrink-0" />
              <span>{t('Perlindungan Pembeli', 'Buyer Protection')}</span>
            </div>
            <h2 className="font-display text-xl lg:text-2xl font-semibold tracking-tight text-[#9F1239]">
              Scam Alert
            </h2>
            <p className="text-sm text-[#9F1239] leading-relaxed">
              {t(
                'Jika harga tawaran terlalu jauh di bawah pasar hingga tampak mencurigakan (lebih dari 40% di bawah harga tengah atau di bawah 60% batas wajar), Wargain otomatis menandainya dan menyarankan langkah verifikasi sebelum Anda mengirim uang:',
                'When an asking price sits suspiciously far below market (over 40% below the middle market price or under 60% of the fair range minimum), Wargain automatically flags it and surfaces these verification steps before you pay:',
              )}
            </p>
          </div>

          <ul className="pl-5 space-y-1.5 text-xs sm:text-sm text-[#9F1239] list-disc leading-relaxed">
            {(lang === 'en' ? SCAM_VERIFICATION_STEPS_EN : SCAM_VERIFICATION_STEPS).map(
              (step, idx) => (
                <li key={idx}>{step}</li>
              ),
            )}
          </ul>
        </article>
      </section>

      {/* SECTION 3: TWO-SIDED */}
      <section id="dua-sisi" className="space-y-8 scroll-mt-24">
        <div className="pb-6 border-b border-[#BAE6FD]">
          <p className="text-xs font-mono text-[#0369A1] mb-2">
            {t('Untuk Dua Sisi Transaksi', 'Built for Both Sides of the Deal')}
          </p>
          <h2 className="font-display text-2xl lg:text-3xl font-semibold tracking-tight text-[#0C4A6E]">
            {t(
              'Satu alat yang adil untuk pembeli maupun penjual',
              'One fair tool for both buyers and sellers',
            )}
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="bg-white border border-[#BAE6FD] p-7 lg:p-8 space-y-5">
            <div className="pb-4 border-b border-[#BAE6FD]">
              <p className="text-xs font-mono text-[#0369A1]">
                {t('Saya mau beli', 'I want to buy')}
              </p>
              <h3 className="font-display text-xl font-semibold text-[#0C4A6E] mt-1">
                {t(
                  'Cegah bayar kemahalan di toko fisik maupun online',
                  'Avoid overpaying in physical stores or online chats',
                )}
              </h3>
            </div>
            <ul className="space-y-3 text-sm text-[#0C4A6E] leading-relaxed">
              <li className="pb-3 border-b border-[#E0F2FE]">
                {t(
                  'Periksa apakah alasan penjual seperti barang langka, garansi resmi, atau kondisi mulus memang sepadan dengan harga yang diminta.',
                  'Check whether seller claims like rare stock, official warranty, or mint condition actually justify the asking price.',
                )}
              </li>
              <li className="pb-3 border-b border-[#E0F2FE]">
                {t(
                  'Dapatkan urutan angka tawar: Tawaran pertama, Harga yang paling mungkin deal, dan Harga mentok (paling tinggi yang berani dibayar).',
                  'Get a clear price ladder: Opening offer, Target deal price, and Your max price (the highest you should pay).',
                )}
              </li>
              <li className="pb-3 border-b border-[#E0F2FE]">
                {t(
                  'Salin 3 naskah pesan tawar Bahasa Indonesia yang sopan dan langsung mengacu pada harga di toko online.',
                  'Copy 3 polite bargaining scripts backed directly by online store market prices.',
                )}
              </li>
              <li data-testid="net-protocol-line">
                {t(
                  'Kalau penjual bilang harga net atau final, Wargain memakai protokol net — maksimal 2 tes sopan.',
                  'If the seller says the price is net or final, Wargain uses the net protocol — max 2 polite tests.',
                )}
              </li>
            </ul>
          </div>

          <div className="bg-white border border-[#BAE6FD] p-7 lg:p-8 space-y-5">
            <div className="pb-4 border-b border-[#BAE6FD]">
              <p className="text-xs font-mono text-[#0369A1]">
                {t('Saya mau jual', 'I want to sell')}
              </p>
              <h3 className="font-display text-xl font-semibold text-[#0C4A6E] mt-1">
                {t(
                  'Pasang harga jual yang pas dan tetap untung',
                  'Set a fair selling price that sells fast without losing value',
                )}
              </h3>
            </div>
            <ul className="space-y-3 text-sm text-[#0C4A6E] leading-relaxed">
              <li className="pb-3 border-b border-[#E0F2FE]">
                {t(
                  'Hitung harga buka awal, harga target jual, dan harga paling rendah yang masih mau dilepas agar barang cepat laku tanpa rugi.',
                  'Calculate your opening asking price, target selling price, and lowest acceptable price so your item sells smoothly.',
                )}
              </li>
              <li className="pb-3 border-b border-[#E0F2FE]">
                {t(
                  'Tunjukkan rincian kondisi dan perbandingan harga toko online saat menghadapi calon pembeli yang menawar terlalu rendah.',
                  'Share condition details and online store comparisons when responding to lowball offers from buyers.',
                )}
              </li>
              <li>
                {t(
                  'Latih jawaban Anda di Simulasi Tawar sebelum memasang iklan barang.',
                  'Practice your replies in Bargaining Practice before posting your listing.',
                )}
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* SECTION 4: WORKFLOW */}
      <section id="cara-kerja" className="space-y-8 scroll-mt-24">
        <div className="pb-6 border-b border-[#BAE6FD]">
          <p className="text-xs font-mono text-[#0369A1] mb-2">
            {t('Cara Memakainya', 'How It Works')}
          </p>
          <h2 className="font-display text-2xl lg:text-3xl font-semibold tracking-tight text-[#0C4A6E]">
            {t(
              'Tiga langkah mudah dari cek harga sampai sepakat',
              'Three simple steps from price check to deal',
            )}
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="space-y-2">
            <p className="text-xs font-mono text-[#0369A1]">
              {t('01. Masuk & Isi Detail Barang', '01. Enter Item Details')}
            </p>
            <h3 className="font-display text-lg font-semibold text-[#0C4A6E]">
              {t('Pilih Saya mau beli atau Saya mau jual', 'Choose I want to buy or I want to sell')}
            </h3>
            <p className="text-sm text-[#0C4A6E] leading-relaxed">
              {t(
                'Ketik nama barang dan harganya, atau unggah foto label harga agar dibaca otomatis, lalu tambahkan foto barang jika ada.',
                'Type the item name and price, or upload a price tag photo to fill it automatically, and add item photos if available.',
              )}
            </p>
          </div>
          <div className="space-y-2">
            <p className="text-xs font-mono text-[#0369A1]">
              {t('02. Baca Hasil Cek Harga', '02. Review the Price Check')}
            </p>
            <h3 className="font-display text-lg font-semibold text-[#0C4A6E]">
              {t(
                'Periksa Tautan, 6 Hal Penentu, & Naskah',
                'Inspect Links, 6 Price Factors, & Scripts',
              )}
            </h3>
            <p className="text-sm text-[#0C4A6E] leading-relaxed">
              {t(
                'Lihat kisaran harga yang wajar, harga tengah pasar, tautan iklan barang di toko online, bukti bayar asli yang cocok, dan naskah tawar siap salin.',
                'See the fair price range, middle market price, live online store listing links, matching payment receipts, and ready-to-copy bargaining scripts.',
              )}
            </p>
          </div>
          <div className="space-y-2">
            <p className="text-xs font-mono text-[#0369A1]">
              {t('03. Latih Tawar & Catat Hasil', '03. Practice & Log the Deal')}
            </p>
            <h3 className="font-display text-lg font-semibold text-[#0C4A6E]">
              {t('Latihan Sebelum Chat Asli', 'Rehearse Before the Real Chat')}
            </h3>
            <p className="text-sm text-[#0C4A6E] leading-relaxed">
              {t(
                'Coba dulu di Simulasi Tawar, catat harga akhir di Riwayat, lalu bagikan bukti bayarnya supaya membantu pengguna lain.',
                'Test your approach in Bargaining Practice, record your final deal price in History, and share verified receipts to help others.',
              )}
            </p>
          </div>
        </div>
      </section>

      {/* SECTION 5: FINAL CONVERSION CALLOUT */}
      <section className="bg-white border border-[#BAE6FD] p-8 lg:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-mono text-[#0369A1]">
            {t('Mulai Sekarang', 'Get Started')}
          </p>
          <h2 className="font-display text-2xl lg:text-3xl font-semibold tracking-tight text-[#0C4A6E]">
            {t(
              'Buka ruang Cek Harga & Simulasi Tawar Anda',
              'Open your Price Check & Bargaining Practice workspace',
            )}
          </h2>
          <p className="text-sm text-[#0C4A6E] leading-relaxed">
            {t(
              'Masuk dengan akun Google untuk mulai mengecek harga pasar, menyimpan riwayat tawar-menawar di akun Anda, dan melihat kumpulan bukti bayar asli.',
              'Sign in with Google to check market prices, save your bargaining History to your account, and browse verified payment receipts.',
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 self-start lg:self-center shrink-0">
          <button
            type="button"
            onClick={onTryGuest}
            className="min-h-[44px] px-5 py-3 text-sm font-semibold bg-[#0284C7] text-white hover:bg-[#0369A1] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{t('Coba Cek Harga Tanpa Login', 'Try a Price Check Without Logging In')}</span>
            <ArrowUpRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={isSigningIn}
            onClick={onSignIn}
            className="min-h-[44px] px-5 py-3 text-sm font-semibold border border-[#0284C7] bg-white text-[#0C4A6E] hover:bg-[#E0F2FE] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <span>
              {isSigningIn
                ? t('Menghubungkan...', 'Connecting...')
                : t('Masuk dengan Google', 'Sign in with Google')}
            </span>
          </button>
        </div>
      </section>
    </div>
  );
};
