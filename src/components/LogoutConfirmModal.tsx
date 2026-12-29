import React, { useState } from 'react';
import { LogOut } from 'lucide-react';
import { Modal } from './Modal';
import { useToast } from './Toast';

interface LogoutConfirmModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
  isAdmin?: boolean;
}

export const LogoutConfirmModal: React.FC<LogoutConfirmModalProps> = ({
  open,
  onClose,
  onConfirm,
  isAdmin = false,
}) => {
  const { showToast } = useToast();
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleConfirm = async () => {
    if (processing) return;
    setErrorMsg('');
    setProcessing(true);
    try {
      await onConfirm();
      showToast('Kamu berhasil logout.');
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal keluar dari akun. Silakan coba lagi.';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!processing) {
          setErrorMsg('');
          onClose();
        }
      }}
      title={isAdmin ? 'Konfirmasi Logout Dev Admin' : 'Konfirmasi Logout'}
      maxWidth="max-w-sm"
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center shrink-0">
            <LogOut className="w-5 h-5" />
          </div>
          <div className="space-y-1 text-sm text-[#0F1F18]">
            <p className="font-semibold leading-snug">
              Apakah kamu yakin ingin keluar dari akun SOULERA?
            </p>
            <p className="text-xs text-[#4A5D54] leading-relaxed">
              {isAdmin
                ? 'Sesi Developer Admin akan diakhiri dan halaman terproteksi tidak dapat diakses sebelum login kembali.'
                : 'Data profil, toko, produk, transaksi POS, langganan, dan website kamu tetap tersimpan aman di cloud.'}
            </p>
          </div>
        </div>

        {errorMsg && (
          <div className="p-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
            {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            disabled={processing}
            onClick={() => {
              setErrorMsg('');
              onClose();
            }}
            className="py-2.5 rounded-xl border border-[#DCE3DF] bg-white text-xs font-semibold text-[#0F1F18] hover:bg-[#F6F8F7] disabled:opacity-50 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={processing}
            onClick={handleConfirm}
            className="py-2.5 rounded-xl bg-[#DC2626] text-white text-xs font-semibold hover:bg-[#B91C1C] disabled:opacity-60 cursor-pointer"
          >
            {processing ? 'Keluar...' : 'Ya, Logout'}
          </button>
        </div>
      </div>
    </Modal>
  );
};
