import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

function isEnglishSaved(): boolean {
  try {
    const saved = window.localStorage.getItem('tawarlab_lang_v1');
    if (saved === 'en') return true;
    if (saved === 'id') return false;
    return typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('en');
  } catch {
    return false;
  }
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    const en = isEnglishSaved();
    let readable =
      error.message ||
      (en ? 'An unexpected error occurred.' : 'Terjadi kesalahan yang tidak terduga.');
    try {
      const parsed = JSON.parse(readable);
      if (parsed && typeof parsed.error === 'string') {
        readable = en
          ? `Data access issue (${parsed.operationType || 'operation'}): ${parsed.error}`
          : `Kendala akses data (${parsed.operationType || 'operasi'}): ${parsed.error}`;
      }
    } catch {
      // keep raw message
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('ErrorBoundary caught error:', error, info);
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      const en = isEnglishSaved();
      return (
        <div className="min-h-screen bg-[#F0F9FF] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-[#BAE6FD] p-8">
            <p className="text-xs font-mono text-[#9F1239] tracking-wide mb-2">
              {en ? 'System Error' : 'Gangguan Sistem'}
            </p>
            <h1 className="font-display text-2xl font-semibold text-[#0C4A6E] mb-3">
              {en ? 'Page failed to load data' : 'Halaman gagal memuat data'}
            </h1>
            <p className="text-sm text-[#0C4A6E] leading-relaxed mb-6">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="px-4 py-2 text-sm font-medium bg-[#0284C7] text-white hover:bg-[#0369A1] transition-colors cursor-pointer"
            >
              {en ? 'Reload App' : 'Muat Ulang Aplikasi'}
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
