import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Terjadi kesalahan pada aplikasi.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('SOULERA ErrorBoundary:', error);
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      let friendlyMessage = this.state.message;
      if (friendlyMessage.includes('Missing or insufficient permissions')) {
        friendlyMessage = 'Akses ke data ditolak oleh aturan keamanan. Pastikan akun Anda sudah terverifikasi dan memiliki izin yang sesuai.';
      }
      return (
        <div className="min-h-screen bg-[#F6F8F7] flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-white border border-[#DCE3DF] rounded-xl p-6 text-center">
            <div className="w-12 h-12 mx-auto rounded-lg bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-bold text-[#0F1F18]">Terjadi Gangguan</h2>
            <p className="mt-2 text-sm text-[#4A5D54] leading-relaxed break-words">{friendlyMessage}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0D4A35] text-white text-sm font-semibold hover:bg-[#116145] transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
