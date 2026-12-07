import React, { useEffect } from 'react';
import { Check, X } from 'lucide-react';
import type { UserRolePreference } from '../types/tawar';
import { useLanguage } from '../lib/i18n';
import { WargainWordmark } from './WargainWordmark';

interface RolePickerModalProps {
  open: boolean;
  isFirstLoginPrompt: boolean;
  currentRole: UserRolePreference;
  onSelectRole: (role: UserRolePreference) => void;
  onSkipOrClose: () => void;
}

export const RolePickerModal: React.FC<RolePickerModalProps> = ({
  open,
  isFirstLoginPrompt,
  currentRole,
  onSelectRole,
  onSkipOrClose,
}) => {
  const { lang, t } = useLanguage();

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onSkipOrClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onSkipOrClose]);

  if (!open) return null;

  const options: Array<{
    value: UserRolePreference;
    title: string;
    description: string;
  }> = [
    {
      value: 'buyer',
      title: t('Saya mau beli', 'I want to buy'),
      description: t(
        'Langsung buka cek harga barang yang mau dibeli, daftar hal yang perlu dicek sebelum bayar, dan panduan menawar.',
        'Jump straight into checking the price of an item you want to buy, what to check before you pay, and bargaining guidance.',
      ),
    },
    {
      value: 'seller',
      title: t('Saya mau jual', 'I want to sell'),
      description: t(
        'Langsung buka hitung harga jual yang pas, harga buka, dan batas bawah tanpa tampilan khusus pembeli.',
        'Jump straight into calculating a fair selling price, opening price, and floor price without buyer-only panels.',
      ),
    },
    {
      value: 'both',
      title: t('Dua-duanya', 'Both'),
      description: t(
        'Tampilkan pilihan Saya mau beli dan Saya mau jual agar kamu bisa berpindah kapan saja.',
        'Show both I want to buy and I want to sell options so you can switch at any time.',
      ),
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="role-picker-title"
      className="no-print fixed inset-0 z-50 bg-[#0C4A6E]/50 flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onSkipOrClose();
        }
      }}
    >
      <div className="w-full max-w-lg bg-white border border-[#0284C7] p-6 sm:p-8 space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1.5">
            <h2
              id="role-picker-title"
              className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-[#0C4A6E]"
            >
              {lang === 'en' ? (
                <>
                  What do you want to use <WargainWordmark /> for?
                </>
              ) : (
                <>
                  Mau pakai <WargainWordmark /> untuk apa?
                </>
              )}
            </h2>
            <p className="text-xs sm:text-sm text-[#0369A1] leading-relaxed">
              {t(
                'Pilih supaya tampilan layar lebih ringkas dan langsung sesuai kebutuhanmu. Pilihan ini bisa diganti kapan saja di Pengaturan.',
                'Choose one to keep the screen focused on what you need. You can change this anytime in Settings.',
              )}
            </p>
          </div>
          {!isFirstLoginPrompt && (
            <button
              type="button"
              onClick={onSkipOrClose}
              aria-label={t('Tutup pilihan', 'Close role picker')}
              className="p-1.5 text-[#0369A1] hover:text-[#0C4A6E] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="space-y-2.5">
          {options.map((opt) => {
            const isSelected = !isFirstLoginPrompt && currentRole === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onSelectRole(opt.value)}
                className={`w-full text-left p-4 border transition-colors cursor-pointer flex items-start justify-between gap-3 ${
                  isSelected
                    ? 'border-[#0284C7] bg-[#F0F9FF]'
                    : 'border-[#BAE6FD] bg-white hover:border-[#0284C7] hover:bg-[#F0F9FF]'
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <p className="text-sm font-semibold text-[#0C4A6E]">{opt.title}</p>
                  <p className="text-xs text-[#0369A1] leading-relaxed">{opt.description}</p>
                </div>
                {isSelected && (
                  <Check className="w-4 h-4 text-[#0369A1] shrink-0 mt-0.5" />
                )}
              </button>
            );
          })}
        </div>

        <div className="pt-2 border-t border-[#BAE6FD] flex items-center justify-between gap-3">
          <p className="text-[11px] text-[#0369A1]">
            {isFirstLoginPrompt
              ? t(
                  'Kalau dilewati, keduanya akan tetap ditampilkan.',
                  'If you skip, both options will remain visible.',
                )
              : t(
                  'Perubahan langsung berlaku tanpa perlu masuk ulang.',
                  'Changes take effect immediately without signing in again.',
                )}
          </p>
          <button
            type="button"
            onClick={onSkipOrClose}
            className="min-h-[40px] px-4 py-2 text-xs font-medium text-[#0369A1] hover:text-[#0C4A6E] border border-[#BAE6FD] bg-white hover:bg-[#E0F2FE] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isFirstLoginPrompt ? t('Lewati dulu', 'Skip for now') : t('Tutup', 'Close')}
          </button>
        </div>
      </div>
    </div>
  );
};
