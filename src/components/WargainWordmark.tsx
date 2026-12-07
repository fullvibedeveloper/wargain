import React from 'react';
import { useLanguage } from '../lib/i18n';

interface WargainWordmarkProps {
  className?: string;
}

export const WargainWordmark: React.FC<WargainWordmarkProps> = ({ className = '' }) => {
  const { lang } = useLanguage();

  if (lang === 'en') {
    return (
      <span className={className}>
        <span className="text-[#9F1239]">War</span>
        <span className="text-[#0284C7]">gain</span>
      </span>
    );
  }

  return (
    <span className={className}>
      <span className="text-[#9F1239]">War</span>
      <span className="text-[#0284C7]">ga</span>
      <span className="text-[#7C3AED]">in</span>
    </span>
  );
};
