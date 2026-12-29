import React, { useRef, useState } from 'react';
import { doc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { AlertCircle, Check, Globe, Layers, Loader2, LogOut, ShoppingCart } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { db, SOULERA_LOGO_URL } from '../lib/firebase';
import { BUSINESS_CATEGORIES } from '../lib/defaultCatalog';
import { getFirebaseFriendlyError, makeId, slugify } from '../lib/utils';
import { clearPendingWebsiteDraft, readPendingWebsiteDraft } from '../lib/draftStore';
import { ImagePickerField } from './ImagePickerField';
import { LogoutConfirmModal } from './LogoutConfirmModal';
import { useToast } from './Toast';

interface OnboardingPageProps {
  onComplete: () => void;
  onAfterLogout?: () => void;
}

export const OnboardingPage: React.FC<OnboardingPageProps> = ({ onComplete, onAfterLogout }) => {
  const { firebaseUser, profile, workspace, refreshUserData, ensureUserProfile, logout } = useAuth();
  const { showToast } = useToast();

  const pendingDraft = React.useMemo(() => readPendingWebsiteDraft(), []);

  const [name, setName] = useState(pendingDraft?.storeName || '');
  const [category, setCategory] = useState(BUSINESS_CATEGORIES[0]);
  const [whatsapp, setWhatsapp] = useState(pendingDraft?.whatsapp || '');
  const [address, setAddress] = useState(pendingDraft?.address || '');
  const [logoUrl, setLogoUrl] = useState(
    pendingDraft?.logoUrl && pendingDraft.logoUrl.startsWith('data:') ? pendingDraft.logoUrl : ''
  );
  const [serviceChoice, setServiceChoice] = useState<'pos' | 'web' | 'both'>('both');
  const [saving, setSaving] = useState(false);
  const [savingStep, setSavingStep] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const [enteringDashboard, setEnteringDashboard] = useState(false);

  // Reuse IDs across retries so a partial failure never creates duplicate workspaces
  const pendingIdsRef = useRef<{ workspaceId: string; subId: string; outletId: string; histId: string; wsCreated: boolean } | null>(null);

  const computedSlug = slugify(name) || 'toko-baru';

  const handleEnterExisting = async () => {
    if (enteringDashboard) return;
    setErrorMsg('');
    setEnteringDashboard(true);
    try {
      await refreshUserData();
      clearPendingWebsiteDraft();
      onComplete();
    } catch (err) {
      const msg = getFirebaseFriendlyError(err);
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setEnteringDashboard(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!firebaseUser) {
      const msg = 'Sesi login Anda tidak ditemukan. Silakan login kembali.';
      setErrorMsg(msg);
      showToast(msg, 'error');
      return;
    }

    // Never create a duplicate workspace if user already owns one
    if (workspace?.id) {
      await handleEnterExisting();
      return;
    }

    const cleanName = name.trim();
    if (!cleanName) {
      const msg = 'Nama bisnis wajib diisi.';
      setErrorMsg(msg);
      showToast(msg, 'error');
      return;
    }

    setErrorMsg('');
    setSaving(true);

    if (!pendingIdsRef.current) {
      pendingIdsRef.current = {
        workspaceId: makeId('ws'),
        subId: makeId('sub'),
        outletId: makeId('out'),
        histId: makeId('shist'),
        wsCreated: false,
      };
    }

    const { workspaceId, subId, outletId, histId } = pendingIdsRef.current;
    const memberId = `${workspaceId}_${firebaseUser.uid}`;
    const wsSlug = `${computedSlug}-${workspaceId.slice(-4).toLowerCase()}`.slice(0, 80);
    const services = serviceChoice === 'both' ? ['pos', 'website'] : serviceChoice === 'pos' ? ['pos'] : ['website'];

    try {
      // Ensure user profile doc exists first without overwriting existing role/status
      setSavingStep('Memverifikasi profil akun...');
      await ensureUserProfile(firebaseUser, profile?.fullName || firebaseUser.displayName || undefined);

      // Step 1: Commit workspace document FIRST so all dependent rules verify ownership cleanly
      if (!pendingIdsRef.current.wsCreated) {
        setSavingStep('Membuat workspace bisnis...');
        await setDoc(doc(db, 'workspaces', workspaceId), {
          id: workspaceId,
          ownerId: firebaseUser.uid,
          name: cleanName.slice(0, 120),
          slug: wsSlug,
          category,
          whatsapp: whatsapp.trim().slice(0, 32),
          address: address.trim().slice(0, 300),
          logoUrl: logoUrl || '',
          selectedServices: services,
          currentPlanId: 'free',
          currentPlanSlug: 'free',
          currentPlanName: 'FREE',
          subscriptionStatus: 'free',
          outletsCount: 1,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        pendingIdsRef.current.wsCreated = true;
      }

      // Step 2: Initialize membership, Free subscription, primary outlet, website draft, and history
      setSavingStep('Menyiapkan kasir, stok & website...');
      const batch = writeBatch(db);

      batch.set(doc(db, 'workspace_members', memberId), {
        id: memberId,
        workspaceId,
        userId: firebaseUser.uid,
        email: firebaseUser.email || '',
        displayName: (profile?.fullName || firebaseUser.displayName || 'Owner').slice(0, 120),
        role: 'owner',
        permissions: ['all'],
        status: 'active',
        invitedBy: firebaseUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'subscriptions', subId), {
        id: subId,
        userId: firebaseUser.uid,
        workspaceId,
        packageId: 'free',
        billingPeriod: 'lifetime',
        subscriptionStatus: 'free',
        startDate: new Date().toISOString(),
        packageSnapshot: {
          id: 'free',
          name: 'FREE',
          slug: 'free',
          monthlyPrice: 0,
          yearlyPrice: 0,
          featureKeys: ['pos_basic', 'website_builder', 'unlimited_products', 'basic_stock', 'basic_reports'],
          featureLabels: ['POS / Kasir dasar', 'Website Builder dasar', 'Unlimited produk, kategori & varian'],
          limits: {
            maxStaff: 1,
            maxOutlets: 1,
            maxBranches: 1,
            maxWebsites: 1,
            productsUnlimited: true,
            categoriesUnlimited: true,
            variantsUnlimited: true,
          },
          capturedAt: new Date().toISOString(),
        },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'outlets', outletId), {
        id: outletId,
        workspaceId,
        name: 'Outlet Utama',
        address: address.trim().slice(0, 300),
        phone: whatsapp.trim().slice(0, 40),
        isPrimary: true,
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const draftDesc = (pendingDraft?.storeDescription || '').trim();
      batch.set(doc(db, 'websites', workspaceId), {
        id: workspaceId,
        workspaceId,
        slug: wsSlug,
        isPublished: false,
        template: pendingDraft?.templateId || 'modern-green',
        brandName: cleanName.slice(0, 120),
        tagline: (draftDesc || `Selamat datang di ${cleanName}`).slice(0, 160),
        heroTitle: (pendingDraft?.promoHeadline || cleanName).slice(0, 160),
        heroSubtitle: (
          pendingDraft?.promoSubtitle ||
          draftDesc ||
          'Produk pilihan berkualitas dengan pemesanan mudah lewat WhatsApp.'
        ).slice(0, 360),
        heroBannerUrl:
          pendingDraft?.bannerUrl &&
          (pendingDraft.bannerUrl.startsWith('data:') || pendingDraft.bannerUrl.startsWith('https://'))
            ? pendingDraft.bannerUrl
            : '',
        logoUrl: logoUrl || '',
        primaryColor: pendingDraft?.primaryColor || '#0D4A35',
        accentColor: '#10B981',
        fontFamily: 'Plus Jakarta Sans',
        aboutTitle: 'Tentang Kami',
        aboutText: (
          draftDesc || `${cleanName} melayani kebutuhan ${category.toLowerCase()} dengan standar kualitas terbaik.`
        ).slice(0, 1200),
        whatsapp: whatsapp.trim().slice(0, 32),
        address: address.trim().slice(0, 300),
        operatingHours: 'Senin – Minggu, 09:00 – 21:00',
        showCatalog: true,
        socialInstagram: (pendingDraft?.instagram || '').slice(0, 120),
        publicCatalog: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'subscription_history', histId), {
        id: histId,
        user_id: firebaseUser.uid,
        workspace_id: workspaceId,
        subscription_id: subId,
        plan_id: 'free',
        plan_name: 'FREE',
        billing_period: 'lifetime',
        action: 'free_created',
        start_date: new Date().toISOString(),
        created_by: firebaseUser.uid,
        created_at: serverTimestamp(),
      });

      await batch.commit();

      // Step 3: Link workspace & mark onboarding complete (safe merge respecting immutable fields)
      setSavingStep('Mengaktifkan dashboard...');
      await setDoc(
        doc(db, 'users', firebaseUser.uid),
        {
          activeWorkspaceId: workspaceId,
          onboardingCompleted: true,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      // Step 4: Refresh global auth context so route guard sees workspace immediately
      await refreshUserData();
      clearPendingWebsiteDraft();

      showToast(
        pendingDraft
          ? 'Workspace & konfigurasi website preview Anda berhasil dipulihkan!'
          : 'Workspace berhasil dibuat! Selamat datang di Dashboard SOULERA.'
      );
      onComplete();
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      const friendly = raw.includes('permission') || raw.includes('PERMISSION_DENIED')
        ? 'Gagal menyiapkan workspace karena izin database ditolak. Pastikan akun aktif lalu coba lagi.'
        : getFirebaseFriendlyError(err) || 'Gagal menyiapkan workspace. Silakan coba lagi.';
      console.error('Onboarding initialization error:', raw);
      setErrorMsg(friendly);
      showToast(friendly, 'error');
    } finally {
      setSaving(false);
      setSavingStep('');
    }
  };

  if (workspace?.id) {
    return (
      <div className="min-h-screen bg-[#F6F8F7] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#DCE3DF] rounded-2xl p-8 text-center space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-[#ECFDF5] text-[#0D4A35] flex items-center justify-center mx-auto">
            <Check className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-[#0B2B20]">Workspace Sudah Siap</h1>
            <p className="text-sm text-[#4A5D54]">
              Bisnis <strong>{workspace.name}</strong> sudah terdaftar dan aktif di akun Anda.
            </p>
          </div>
          {errorMsg && (
            <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] flex items-start gap-2 text-left">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}
          <button
            type="button"
            disabled={enteringDashboard}
            onClick={handleEnterExisting}
            className="w-full py-3 rounded-xl bg-[#0D4A35] text-white text-sm font-semibold hover:bg-[#116145] disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
          >
            {enteringDashboard && <Loader2 className="w-4 h-4 animate-spin" />}
            {enteringDashboard ? 'Membuka Dashboard...' : 'Masuk ke Dashboard'}
          </button>
          <button
            type="button"
            onClick={() => setLogoutModalOpen(true)}
            className="text-xs font-medium text-[#DC2626] hover:underline cursor-pointer"
          >
            Keluar / Ganti Akun
          </button>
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
  }

  return (
    <div className="min-h-screen bg-[#F6F8F7] py-10 px-4 sm:px-6">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <img
            src={SOULERA_LOGO_URL}
            alt="SOULERA"
            className="h-9 w-auto object-contain"
            referrerPolicy="no-referrer"
          />
          <div className="flex items-center gap-4">
            <span className="text-xs font-medium text-[#4A5D54]">Langkah Setup Bisnis</span>
            <button
              type="button"
              onClick={() => setLogoutModalOpen(true)}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#DC2626] hover:underline cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="bg-white border border-[#DCE3DF] rounded-2xl p-6 sm:p-8 space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-[#0B2B20]">Atur Profil Bisnis Anda</h1>
            <p className="mt-1 text-sm text-[#4A5D54]">
              Setelah selesai, workspace Anda langsung aktif dengan paket Free (POS + Website Builder).
            </p>
            {pendingDraft && (
              <div className="mt-3 p-3 rounded-xl bg-[#ECFDF5] border border-[#BBF7D0] text-xs text-[#065F46]">
                Konfigurasi preview website <strong>{pendingDraft.storeName}</strong> siap dipulihkan otomatis setelah workspace dibuat.
              </div>
            )}
            {errorMsg && (
              <div className="mt-3 p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold">Gagal Menyiapkan Workspace</p>
                  <p>{errorMsg}</p>
                </div>
              </div>
            )}
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#0F1F18] mb-1.5">Nama Bisnis *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Kopi Senja Jakarta"
                className="w-full rounded-xl border border-[#DCE3DF] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#0D4A35]"
              />
              <p className="mt-1 text-[11px] text-[#7B8E85] font-mono">
                Subdomain website: soulera.id/s/{computedSlug}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F1F18] mb-1.5">Kategori Bisnis</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-[#DCE3DF] bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#0D4A35]"
              >
                {BUSINESS_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F1F18] mb-1.5">Nomor WhatsApp</label>
              <input
                type="tel"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="6281234567890"
                className="w-full rounded-xl border border-[#DCE3DF] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#0D4A35]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#0F1F18] mb-1.5">Alamat Bisnis</label>
              <textarea
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Jl. Merdeka No. 12, Jakarta Selatan"
                className="w-full rounded-xl border border-[#DCE3DF] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#0D4A35]"
              />
            </div>

            <div className="sm:col-span-2">
              <ImagePickerField
                label="Logo Bisnis (Opsional)"
                value={logoUrl}
                onChange={setLogoUrl}
                maxDim={400}
              />
            </div>
          </div>

          <div className="space-y-3 pt-2 border-t border-[#EEF2F0]">
            <label className="block text-xs font-semibold text-[#0F1F18]">Pilih Layanan Utama</label>
            <div className="grid sm:grid-cols-3 gap-3">
              {[
                { id: 'pos', title: 'POS / Kasir', desc: 'Fokus transaksi & stok', icon: ShoppingCart },
                { id: 'web', title: 'Website Builder', desc: 'Fokus toko online', icon: Globe },
                { id: 'both', title: 'POS + Website', desc: 'Lengkap (Rekomendasi)', icon: Layers },
              ].map((opt) => {
                const Icon = opt.icon;
                const active = serviceChoice === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setServiceChoice(opt.id as 'pos' | 'web' | 'both')}
                    className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                      active ? 'border-[#0D4A35] bg-[#ECFDF5]' : 'border-[#DCE3DF] bg-white hover:bg-[#F6F8F7]'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <Icon className={`w-4 h-4 ${active ? 'text-[#0D4A35]' : 'text-[#4A5D54]'}`} />
                      {active && <Check className="w-4 h-4 text-[#0D4A35]" />}
                    </div>
                    <p className="text-sm font-bold text-[#0F1F18]">{opt.title}</p>
                    <p className="text-[11px] text-[#4A5D54] mt-0.5">{opt.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3 rounded-xl bg-[#0D4A35] text-white text-sm font-semibold hover:bg-[#116145] disabled:opacity-60 flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            {saving
              ? savingStep || 'Menyiapkan Workspace...'
              : errorMsg
              ? 'Coba Lagi & Masuk ke Dashboard'
              : 'Selesaikan & Masuk ke Dashboard'}
          </button>
        </form>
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
