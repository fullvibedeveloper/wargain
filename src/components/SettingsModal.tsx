import React from 'react';
import { X } from 'lucide-react';
import { UserRolePreference } from '../types/tawar';
import { CurrencySelector, useLanguage } from '../lib/i18n';
import { WargainWordmark } from './WargainWordmark';

interface SettingsModalProps {
  open: boolean;
  isSignedIn?: boolean;
  userEmail?: string | null;
  currentRole: UserRolePreference;
  onSelectRole: (role: UserRolePreference) => void;
  onClose: () => void;
  onSignIn?: () => void;
}

const ROLE_OPTIONS: Array<{
  value: UserRolePreference;
  titleId: string;
  titleEn: string;
  subtitleId: string;
  subtitleEn: string;
}> = [
  {
    value: 'buyer',
    titleId: 'Saya mau beli',
    titleEn: 'I want to buy',
    subtitleId:
      'Form fokus ke cek harga penjual, membuat naskah tawar, checklist fisik, dan membandingkan listing.',
    subtitleEn:
      'Focuses the form on checking seller asking prices, drafting bargaining scripts, inspection checklists, and comparing listings.',
  },
  {
    value: 'seller',
    titleId: 'Saya mau jual',
    titleEn: 'I want to sell',
    subtitleId:
      'Form fokus ke hitung harga buka, target jual, batas bawah, dan jawaban saat ditawar pembeli.',
    subtitleEn:
      'Focuses the form on calculating your opening price, target selling price, floor price, and replies to buyer offers.',
  },
  {
    value: 'both',
    titleId: 'Keduanya (beli & jual)',
    titleEn: 'Both (buy & sell)',
    subtitleId:
      'Tampilkan tombol ganti cepat Saya mau beli / Saya mau jual di atas form supaya mudah berpindah kapan saja.',
    subtitleEn:
      'Shows quick switch buttons for I want to buy / I want to sell above the form so you can switch anytime.',
  },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  currentRole,
  onSelectRole,
  onClose,
}) => {
  const { lang, setLang, exchangeRateNote, t } = useLanguage();

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      className="fixed inset-0 z-50 bg-[#0C4A6E]/55 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="w-full max-w-lg bg-white border border-[#0284C7] shadow-lg">
        <div className="px-5 py-4 border-b border-[#BAE6FD] bg-[#F0F9FF] flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-mono text-[#0369A1] mb-0.5">
              {lang === 'en' ? (
                <>
                  <WargainWordmark className="font-semibold" /> Settings
                </>
              ) : (
                <>
                  Pengaturan <WargainWordmark className="font-semibold" />
                </>
              )}
            </p>
            <h2
              id="settings-modal-title"
              className="font-display text-lg font-semibold text-[#0C4A6E]"
            >
              {t('Preferensi Akun, Bahasa & Mata Uang', 'Account, Language & Currency Preferences')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Tutup pengaturan', 'Close settings')}
            className="p-1 text-[#0369A1] hover:text-[#0C4A6E] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Language Selector */}
          <div>
            <p className="text-xs font-semibold text-[#0C4A6E] mb-1">
              {t('Bahasa tampilan (ID / EN)', 'Display language (ID / EN)')}
            </p>
            <p className="text-xs text-[#0369A1] mb-2.5 leading-relaxed">
              {t(
                'Mengganti seluruh teks aplikasi seketika tanpa perlu memuat ulang halaman.',
                'Switches all interface text immediately without reloading the page.',
              )}
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setLang('id')}
                className={`px-3.5 py-2.5 text-left border text-xs transition-colors cursor-pointer ${
                  lang === 'id'
                    ? 'border-[#0284C7] bg-[#0284C7] text-white font-semibold'
                    : 'border-[#BAE6FD] bg-white hover:bg-[#F0F9FF] text-[#0C4A6E]'
                }`}
              >
                ID - Bahasa Indonesia
              </button>
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`px-3.5 py-2.5 text-left border text-xs transition-colors cursor-pointer ${
                  lang === 'en'
                    ? 'border-[#0284C7] bg-[#0284C7] text-white font-semibold'
                    : 'border-[#BAE6FD] bg-white hover:bg-[#F0F9FF] text-[#0C4A6E]'
                }`}
              >
                EN - Plain English
              </button>
            </div>
          </div>

          {/* Currency Selector (P0-1 & P0-3) */}
          <div className="pt-4 border-t border-[#BAE6FD]">
            <label
              htmlFor="settingsCurrencySelector"
              className="block text-xs font-semibold text-[#0C4A6E] mb-1"
            >
              {t(
                'Mata uang tampilan (IDR / USD / SGD / MYR / EUR / GBP)',
                'Display currency (IDR / USD / SGD / MYR / EUR / GBP)',
              )}
            </label>
            <p className="text-xs text-[#0369A1] mb-2.5 leading-relaxed">
              {t(
                'Mengonversi tampilan semua harga di aplikasi dari data pasar Rupiah. Pilihan ini tersinkron dengan pemilih mata uang di header.',
                'Converts all displayed prices across the app from Rupiah market data. Syncs automatically with the header currency selector.',
              )}
            </p>
            <CurrencySelector variant="full" id="settingsCurrencySelector" />
            <p className="text-[11px] font-mono text-[#0369A1] mt-1.5 leading-relaxed">
              {exchangeRateNote}
            </p>
          </div>

          {/* Role Preference */}
          <div className="pt-4 border-t border-[#BAE6FD]">
            <p className="text-xs font-semibold text-[#0C4A6E] mb-1">
              {t('Peran utama di Wargain', 'Primary role in Wargain')}
            </p>
            <p className="text-xs text-[#0369A1] mb-3 leading-relaxed">
              {t(
                'Pilihan ini menentukan mode bawaan saat Anda membuka halaman Cek Harga. Anda tetap bisa menggantinya kapan saja.',
                'This sets the default mode when you open Price Check. You can switch it anytime.',
              )}
            </p>

            <div className="space-y-2.5">
              {ROLE_OPTIONS.map((opt) => {
                const isSelected = currentRole === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onSelectRole(opt.value)}
                    className={`w-full text-left p-3.5 border transition-colors cursor-pointer flex items-start justify-between gap-3 ${
                      isSelected
                        ? 'border-[#0284C7] bg-[#E0F2FE]'
                        : 'border-[#BAE6FD] bg-white hover:border-[#0284C7] hover:bg-[#F0F9FF]'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-[#0C4A6E]">
                          {lang === 'en' ? opt.titleEn : opt.titleId}
                        </span>
                        {isSelected && (
                          <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-[#0284C7] text-white">
                            {t('Aktif', 'Active')}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#0369A1] leading-relaxed">
                        {lang === 'en' ? opt.subtitleEn : opt.subtitleId}
                      </p>
                    </div>
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 w-4 h-4 border flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'border-[#0284C7] bg-[#0284C7] text-white'
                          : 'border-[#7DD3FC] bg-white'
                      }`}
                    >
                      {isSelected ? '✓' : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-[#BAE6FD] flex items-center justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0284C7] hover:bg-[#0369A1] transition-colors cursor-pointer"
            >
              {t('Selesai', 'Done')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
