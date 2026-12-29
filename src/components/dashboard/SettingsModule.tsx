import React, { useState } from 'react';
import { sendEmailVerification } from 'firebase/auth';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { useAuth } from '../../context/AuthContext';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { BUSINESS_CATEGORIES } from '../../lib/defaultCatalog';
import { slugify } from '../../lib/utils';
import { ImagePickerField } from '../ImagePickerField';
import { LogoutConfirmModal } from '../LogoutConfirmModal';
import { PWAInstallButton } from '../PWAInstall';
import { useToast } from '../Toast';

interface SettingsModuleProps {
  onAfterLogout?: () => void;
}

export const SettingsModule: React.FC<SettingsModuleProps> = ({ onAfterLogout }) => {
  const { firebaseUser, workspace, getLimits, refreshUserData, logout } = useAuth();
  const { showToast } = useToast();
  const [name, setName] = useState(workspace?.name || '');
  const [slug, setSlug] = useState(workspace?.slug || '');
  const [category, setCategory] = useState(workspace?.category || BUSINESS_CATEGORIES[0]);
  const [whatsapp, setWhatsapp] = useState(workspace?.whatsapp || '');
  const [address, setAddress] = useState(workspace?.address || '');
  const [logoUrl, setLogoUrl] = useState(workspace?.logoUrl || '');
  const [saving, setSaving] = useState(false);
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);

  const limits = getLimits();

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace) return;
    setSaving(true);
    try {
      await updateDoc(doc(db, 'workspaces', workspace.id), {
        name: name.trim(),
        slug: slugify(slug) || workspace.slug,
        category,
        whatsapp: whatsapp.trim(),
        address: address.trim(),
        logoUrl,
        updatedAt: serverTimestamp(),
      });
      await refreshUserData();
      showToast('Pengaturan bisnis berhasil disimpan.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `workspaces/${workspace.id}`);
    } finally {
      setSaving(false);
    }
  };

  const resendVerification = async () => {
    if (!firebaseUser) return;
    try {
      await sendEmailVerification(firebaseUser);
      showToast('Email verifikasi berhasil dikirim ulang.');
    } catch {
      showToast('Tunggu beberapa saat sebelum mengirim ulang.', 'error');
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-[#0B2B20]">Pengaturan Bisnis</h1>
        <p className="text-sm text-[#4A5D54]">Kelola profil usaha, verifikasi akun, dan aplikasi PWA.</p>
      </div>

      <form onSubmit={saveSettings} className="bg-white border border-[#DCE3DF] rounded-2xl p-6 space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold mb-1">Nama Bisnis</label>
            <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Subdomain Slug</label>
            <input type="text" value={slug} onChange={(e) => setSlug(slugify(e.target.value))} className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm font-mono" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Kategori</label>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full rounded-xl border border-[#DCE3DF] bg-white px-3 py-2 text-sm">
              {BUSINESS_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">WhatsApp Bisnis</label>
            <input type="text" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Alamat</label>
            <input type="text" value={address} onChange={(e) => setAddress(e.target.value)} className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm" />
          </div>
          <div className="sm:col-span-2">
            <ImagePickerField label="Logo Bisnis" value={logoUrl} onChange={setLogoUrl} maxDim={400} />
          </div>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 rounded-xl bg-[#0D4A35] text-white text-sm font-semibold hover:bg-[#116145] cursor-pointer"
        >
          {saving ? 'Menyimpan...' : 'Simpan Profil Bisnis'}
        </button>
      </form>

      <div className="bg-white border border-[#DCE3DF] rounded-2xl p-6 space-y-3 text-sm">
        <h2 className="text-base font-bold text-[#0F1F18]">Batas Paket Aktif</h2>
        <p className="text-xs text-[#4A5D54]">
          Produk, kategori & varian: <strong>Unlimited</strong> · Maks. Staf: <strong>{limits.maxStaff}</strong> · Maks. Outlet: <strong>{limits.maxOutlets}</strong> · Maks. Website: <strong>{limits.maxWebsites}</strong>
        </p>
      </div>

      <div className="bg-white border border-[#DCE3DF] rounded-2xl p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-[#0F1F18]">Akun & Keamanan</h2>
          <p className="text-xs text-[#4A5D54] mt-0.5">
            Email: {firebaseUser?.email} · Status verifikasi: {firebaseUser?.emailVerified ? 'Terverifikasi' : 'Belum terverifikasi'}
          </p>
        </div>
        <div className="flex flex-wrap gap-3 items-center">
          {!firebaseUser?.emailVerified && (
            <button
              type="button"
              onClick={resendVerification}
              className="px-4 py-2 rounded-xl border border-[#DCE3DF] text-xs font-semibold hover:bg-[#F6F8F7] cursor-pointer"
            >
              Kirim Ulang Email Verifikasi
            </button>
          )}
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={() => setLogoutModalOpen(true)}
            className="px-4 py-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-[#DC2626] text-xs font-semibold hover:bg-[#FEE2E2] cursor-pointer"
          >
            Keluar dari Akun
          </button>
        </div>
      </div>

      <LogoutConfirmModal
        open={logoutModalOpen}
        onClose={() => setLogoutModalOpen(false)}
        onConfirm={async () => {
          await logout();
          onAfterLogout?.();
        }}
      />
    </div>
  );
};
