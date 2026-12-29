import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { collection, doc, getDocs, limit, query, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  ArrowLeft,
  CreditCard,
  Globe,
  LayoutDashboard,
  LogOut,
  Package,
  QrCode,
  Settings,
  Shield,
  Users,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { db, handleFirestoreError, OperationType, SOULERA_LOGO_URL } from '../../lib/firebase';
import { formatDateID, formatNumber, formatRupiah } from '../../lib/utils';
import { Invoice, PaymentRecord, PlatformSettings, SubscriptionRecord, UserProfile, Workspace } from '../../types';
import { useToast } from '../Toast';
import { LogoutConfirmModal } from '../LogoutConfirmModal';
import { PackageManagement } from './PackageManagement';
import { PaymentAdminModule } from './PaymentAdminModule';

type AdminTab =
  | 'overview'
  | 'users'
  | 'packages'
  | 'subscriptions'
  | 'payments'
  | 'payment_settings'
  | 'website'
  | 'system';

interface AdminLayoutProps {
  initialTab?: AdminTab;
  onGoHome: () => void;
  onGoMerchant: () => void;
  onAfterLogout: () => void;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  initialTab = 'overview',
  onGoHome,
  onGoMerchant,
  onAfterLogout,
}) => {
  const { firebaseUser, isSuperAdmin, platformSettings, refreshPlatformSettings, logout } = useAuth();
  const { showToast } = useToast();
  const [tab, setTab] = useState<AdminTab>(initialTab);
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionRecord[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [v2Payments, setV2Payments] = useState<PaymentRecord[]>([]);
  const [userSearch, setUserSearch] = useState('');

  // Website & System settings form state
  const [siteForm, setSiteForm] = useState<PlatformSettings>(platformSettings);
  const [savingSite, setSavingSite] = useState(false);

  const loadAdminData = useCallback(async () => {
    if (!isSuperAdmin) return;
    try {
      const [uS, wS, sS, iS, pS] = await Promise.all([
        getDocs(query(collection(db, 'users'), limit(200))),
        getDocs(query(collection(db, 'workspaces'), limit(200))),
        getDocs(query(collection(db, 'subscriptions'), limit(200))),
        getDocs(query(collection(db, 'invoices'), limit(200))),
        getDocs(query(collection(db, 'payments'), limit(200))),
      ]);
      setUsers(uS.docs.map((d) => d.data() as UserProfile));
      setWorkspaces(wS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Workspace, 'id'>) })));
      setSubscriptions(sS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SubscriptionRecord, 'id'>) })));
      setInvoices(
        iS.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Invoice, 'id'>) }))
          .sort((a, b) => (String(b.createdAt || '') > String(a.createdAt || '') ? 1 : -1))
      );
      setV2Payments(
        pS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentRecord, 'id'>) }))
      );
    } catch (err) {
      console.error('Error loading admin data:', err);
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  useEffect(() => {
    setSiteForm(platformSettings);
  }, [platformSettings]);

  const metrics = useMemo(() => {
    const paidUsers = workspaces.filter((w) => w.subscriptionStatus === 'active' && w.currentPlanId !== 'free').length;
    const freeUsers = workspaces.filter((w) => w.subscriptionStatus === 'free' || w.currentPlanId === 'free').length;
    const pendingPayments =
      invoices.filter((i) => i.status === 'waiting_verification').length +
      v2Payments.filter((p) => p.status === 'PENDING').length;
    const totalRevenue =
      invoices.filter((i) => i.status === 'paid').reduce((s, i) => s + (i.totalAmount || 0), 0) +
      v2Payments.filter((p) => p.status === 'VERIFIED').reduce((s, p) => s + (p.total_amount || 0), 0);
    return { paidUsers, freeUsers, pendingPayments, totalRevenue };
  }, [workspaces, invoices, v2Payments]);

  const toggleUserStatus = async (u: UserProfile) => {
    if (u.uid === firebaseUser?.uid) {
      showToast('Tidak dapat menonaktifkan akun Super Admin yang sedang digunakan.', 'error');
      return;
    }
    const next = (u.accountStatus || u.status) === 'active' ? 'suspended' : 'active';
    try {
      await updateDoc(doc(db, 'users', u.uid), {
        status: next,
        accountStatus: next,
        updatedAt: serverTimestamp(),
      });
      showToast(`Status akun ${u.email} diubah ke ${next}.`);
      await loadAdminData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${u.uid}`);
    }
  };

  const savePlatformSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSite(true);
    try {
      await setDoc(doc(db, 'platform_settings', 'landing'), {
        ...siteForm,
        updatedAt: serverTimestamp(),
      });
      await refreshPlatformSettings();
      showToast('Konten platform berhasil diperbarui.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'platform_settings/landing');
    } finally {
      setSavingSite(false);
    }
  };

  if (!isSuperAdmin) {
    return (
      <div className="min-h-screen bg-[#F6F8F7] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#DCE3DF] rounded-2xl p-8 text-center space-y-4">
          <Shield className="w-10 h-10 text-[#DC2626] mx-auto" />
          <h1 className="text-xl font-bold text-[#0F1F18]">Akses Ditolak</h1>
          <p className="text-sm text-[#4A5D54]">
            Halaman <span className="font-mono">/admin</span> hanya dapat diakses oleh akun Super Admin yang terverifikasi.
          </p>
          <button type="button" onClick={onGoHome} className="px-5 py-2.5 rounded-xl bg-[#0D4A35] text-white text-sm font-semibold cursor-pointer">
            Kembali ke Beranda
          </button>
        </div>
      </div>
    );
  }

  const navItems: { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'packages', label: 'Package Management', icon: Package },
    { id: 'users', label: 'User Management', icon: Users },
    { id: 'subscriptions', label: 'Subscriptions', icon: CreditCard },
    { id: 'payments', label: 'Payment Queue', icon: Wallet },
    { id: 'payment_settings', label: 'Payment Settings', icon: QrCode },
    { id: 'website', label: 'Website Content', icon: Globe },
    { id: 'system', label: 'System Settings', icon: Settings },
  ];

  const filteredUsers = users.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    return !q || u.email.toLowerCase().includes(q) || u.displayName.toLowerCase().includes(q);
  });

  return (
    <div className="min-h-screen bg-[#F6F8F7] flex">
      <aside className="hidden lg:flex w-64 flex-col bg-[#0B2B20] text-white shrink-0 sticky top-0 h-screen">
        <div className="h-16 px-5 border-b border-white/10 flex items-center gap-2">
          <div className="bg-white px-2.5 py-1 rounded-lg">
            <img src={SOULERA_LOGO_URL} alt="SOULERA" className="h-6 w-auto object-contain" referrerPolicy="no-referrer" />
          </div>
          <span className="text-xs font-semibold text-[#34D399]">Admin</span>
        </div>
        <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                  active ? 'bg-[#10B981] text-[#071D15]' : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
        <div className="p-3 border-t border-white/10 space-y-1">
          <button type="button" onClick={onGoMerchant} className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-white/80 hover:bg-white/10 cursor-pointer">
            <ArrowLeft className="w-4 h-4" /> Dashboard Merchant
          </button>
          <button
            type="button"
            onClick={() => setLogoutModalOpen(true)}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-[#FCA5A5] hover:bg-white/10 cursor-pointer"
          >
            <LogOut className="w-4 h-4" /> Logout
          </button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 bg-white border-b border-[#DCE3DF] px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 overflow-x-auto lg:hidden">
            {navItems.slice(0, 5).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === item.id ? 'bg-[#0D4A35] text-white' : 'text-[#4A5D54]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <span className="hidden lg:inline text-sm font-semibold text-[#0F1F18]">
            SOULERA Dev Admin Console
          </span>
          <div className="flex items-center gap-3 shrink-0">
            <button type="button" onClick={onGoHome} className="hidden sm:inline text-xs font-semibold text-[#0D4A35] hover:underline whitespace-nowrap cursor-pointer">
              Lihat Landing Page
            </button>
            <button
              type="button"
              onClick={() => setLogoutModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#DC2626] text-xs font-semibold hover:bg-[#FEE2E2] cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              Logout
            </button>
          </div>
        </header>

        <main className="p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {tab === 'overview' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-bold text-[#0B2B20]">Admin Overview</h1>
                <p className="text-sm text-[#4A5D54]">Pantau pertumbuhan platform, paket dinamis, dan antrean verifikasi pembayaran.</p>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-[#DCE3DF] rounded-xl p-5">
                  <p className="text-xs text-[#7B8E85]">Total Pengguna</p>
                  <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#0B2B20]">{formatNumber(users.length)}</p>
                </div>
                <div className="bg-white border border-[#DCE3DF] rounded-xl p-5">
                  <p className="text-xs text-[#7B8E85]">Free / Berbayar</p>
                  <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#0B2B20]">
                    {metrics.freeUsers} / {metrics.paidUsers}
                  </p>
                </div>
                <div className="bg-white border border-[#DCE3DF] rounded-xl p-5">
                  <p className="text-xs text-[#7B8E85]">Pembayaran Pending</p>
                  <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#D97706]">{formatNumber(metrics.pendingPayments)}</p>
                </div>
                <div className="bg-white border border-[#DCE3DF] rounded-xl p-5">
                  <p className="text-xs text-[#7B8E85]">Total Pendapatan</p>
                  <p className="mt-2 text-xl font-bold font-mono tabular-nums text-[#0D4A35]">{formatRupiah(metrics.totalRevenue)}</p>
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => setTab('packages')}
                  className="p-6 rounded-2xl bg-[#0B2B20] text-white text-left hover:bg-[#0D4A35] transition-colors cursor-pointer"
                >
                  <Package className="w-6 h-6 text-[#34D399] mb-3" />
                  <h2 className="text-lg font-bold">Buka Package Management</h2>
                  <p className="text-xs text-white/75 mt-1">Tambah, edit harga, promo, fitur, dan batas staf/outlet langsung ke Firestore.</p>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('payments')}
                  className="p-6 rounded-2xl bg-white border border-[#DCE3DF] text-left hover:border-[#0D4A35] transition-colors cursor-pointer"
                >
                  <Wallet className="w-6 h-6 text-[#0D4A35] mb-3" />
                  <h2 className="text-lg font-bold text-[#0F1F18]">Verifikasi Pembayaran ({metrics.pendingPayments})</h2>
                  <p className="text-xs text-[#4A5D54] mt-1">Periksa bukti transfer atau QRIS manual dan aktifkan langganan secara otomatis.</p>
                </button>
              </div>
            </div>
          )}

          {tab === 'packages' && <PackageManagement />}

          {(tab === 'payments' || tab === 'payment_settings') && (
            <PaymentAdminModule
              mode={tab}
              invoices={invoices}
              workspaces={workspaces}
              subscriptions={subscriptions}
              onRefresh={loadAdminData}
            />
          )}

          {tab === 'users' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h1 className="text-2xl font-bold text-[#0B2B20]">User Management</h1>
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Cari nama atau email..."
                  className="rounded-xl border border-[#DCE3DF] bg-white px-4 py-2 text-sm sm:w-64"
                />
              </div>
              <div className="bg-white border border-[#DCE3DF] rounded-2xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-[#EEF2F0] bg-[#F6F8F7] text-left text-xs text-[#7B8E85]">
                        <th className="py-3 px-4 font-medium">Pengguna</th>
                        <th className="py-3 px-4 font-medium">Role</th>
                        <th className="py-3 px-4 font-medium">Status</th>
                        <th className="py-3 px-4 text-right font-medium">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF2F0]">
                      {filteredUsers.map((u) => {
                        const effectiveStatus = u.accountStatus || u.status;
                        const isSelf = u.uid === firebaseUser?.uid;
                        return (
                          <tr key={u.uid}>
                            <td className="py-3 px-4">
                              <p className="font-semibold text-[#0F1F18]">{u.fullName || u.displayName}</p>
                              <p className="text-xs text-[#7B8E85]">{u.email}</p>
                            </td>
                            <td className="py-3 px-4 text-xs font-mono">{u.role}</td>
                            <td className={`py-3 px-4 text-xs font-semibold ${effectiveStatus === 'active' ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                              {effectiveStatus}
                            </td>
                            <td className="py-3 px-4 text-right">
                              {isSelf ? (
                                <span className="text-xs text-[#7B8E85]">Akun Aktif</span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => toggleUserStatus(u)}
                                  className="text-xs font-semibold text-[#0D4A35] hover:underline cursor-pointer"
                                >
                                  {effectiveStatus === 'active' ? 'Suspend' : 'Aktifkan'}
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {tab === 'subscriptions' && (
            <div className="space-y-4">
              <h1 className="text-2xl font-bold text-[#0B2B20]">Subscription Management</h1>
              <div className="bg-white border border-[#DCE3DF] rounded-2xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-[#EEF2F0] bg-[#F6F8F7] text-left text-xs text-[#7B8E85]">
                        <th className="py-3 px-4 font-medium">Workspace ID</th>
                        <th className="py-3 px-4 font-medium">Paket</th>
                        <th className="py-3 px-4 font-medium">Periode</th>
                        <th className="py-3 px-4 font-medium">Status</th>
                        <th className="py-3 px-4 font-medium">Berakhir</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF2F0]">
                      {subscriptions.map((sub) => (
                        <tr key={sub.id}>
                          <td className="py-3 px-4 font-mono text-xs">{sub.workspaceId}</td>
                          <td className="py-3 px-4 text-xs font-semibold">{sub.packageSnapshot?.name || sub.packageId}</td>
                          <td className="py-3 px-4 text-xs">{sub.billingPeriod}</td>
                          <td className="py-3 px-4 text-xs uppercase font-semibold">{sub.subscriptionStatus}</td>
                          <td className="py-3 px-4 text-xs text-[#4A5D54]">{sub.endDate ? formatDateID(sub.endDate) : 'Selamanya'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {(tab === 'website' || tab === 'system') && (
            <form onSubmit={savePlatformSettings} className="bg-white border border-[#DCE3DF] rounded-2xl p-6 space-y-4 max-w-2xl">
              <h1 className="text-xl font-bold text-[#0B2B20]">
                {tab === 'website' ? 'Website & Landing Page Management' : 'System Settings'}
              </h1>
              {tab === 'website' ? (
                <>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Tagline</label>
                    <input type="text" value={siteForm.tagline} onChange={(e) => setSiteForm({ ...siteForm, tagline: e.target.value })} className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Headline Hero</label>
                    <input type="text" value={siteForm.heroTitle} onChange={(e) => setSiteForm({ ...siteForm, heroTitle: e.target.value })} className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Subheadline Hero</label>
                    <textarea rows={2} value={siteForm.heroSubtitle} onChange={(e) => setSiteForm({ ...siteForm, heroSubtitle: e.target.value })} className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Banner Pengumuman (Opsional)</label>
                    <input type="text" value={siteForm.announcement} onChange={(e) => setSiteForm({ ...siteForm, announcement: e.target.value })} placeholder="Kosongkan jika tidak ditampilkan" className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm" />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Email Dukungan</label>
                    <input type="email" value={siteForm.supportEmail} onChange={(e) => setSiteForm({ ...siteForm, supportEmail: e.target.value })} className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">WhatsApp Dukungan</label>
                    <input type="text" value={siteForm.supportWhatsapp} onChange={(e) => setSiteForm({ ...siteForm, supportWhatsapp: e.target.value })} className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm" />
                  </div>
                  <label className="flex items-center gap-2 text-sm font-medium pt-2">
                    <input
                      type="checkbox"
                      checked={siteForm.maintenanceMode}
                      onChange={(e) => setSiteForm({ ...siteForm, maintenanceMode: e.target.checked })}
                      className="accent-[#0D4A35]"
                    />
                    Mode Maintenance Platform
                  </label>
                </>
              )}
              <button
                type="submit"
                disabled={savingSite}
                className="px-5 py-2.5 rounded-xl bg-[#0D4A35] text-white text-sm font-semibold hover:bg-[#116145] cursor-pointer"
              >
                {savingSite ? 'Menyimpan...' : 'Simpan Pengaturan'}
              </button>
            </form>
          )}
        </main>
      </div>
      <LogoutConfirmModal
        open={logoutModalOpen}
        onClose={() => setLogoutModalOpen(false)}
        isAdmin
        onConfirm={async () => {
          await logout();
          onAfterLogout();
        }}
      />
    </div>
  );
};
