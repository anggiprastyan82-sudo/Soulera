import React, { useState } from 'react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { Check, Globe, Layers, ShoppingCart } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { db, handleFirestoreError, OperationType, SOULERA_LOGO_URL } from '../lib/firebase';
import { BUSINESS_CATEGORIES } from '../lib/defaultCatalog';
import { makeId, slugify } from '../lib/utils';
import { clearPendingWebsiteDraft, readPendingWebsiteDraft } from '../lib/draftStore';
import { ImagePickerField } from './ImagePickerField';
import { useToast } from './Toast';

interface OnboardingPageProps {
  onComplete: () => void;
}

export const OnboardingPage: React.FC<OnboardingPageProps> = ({ onComplete }) => {
  const { firebaseUser, refreshUserData } = useAuth();
  const { showToast } = useToast();

  const pendingDraft = React.useMemo(() => readPendingWebsiteDraft(), []);

  const [name, setName] = useState(pendingDraft?.storeName || '');
  const [category, setCategory] = useState(BUSINESS_CATEGORIES[0]);
  const [whatsapp, setWhatsapp] = useState(pendingDraft?.whatsapp || '');
  const [address, setAddress] = useState(pendingDraft?.address || '');
  const [logoUrl, setLogoUrl] = useState(pendingDraft?.logoUrl && pendingDraft.logoUrl.startsWith('data:') ? pendingDraft.logoUrl : '');
  const [serviceChoice, setServiceChoice] = useState<'pos' | 'web' | 'both'>('both');
  const [saving, setSaving] = useState(false);

  const computedSlug = slugify(name) || 'toko-baru';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    if (!name.trim()) {
      showToast('Nama bisnis wajib diisi.', 'error');
      return;
    }

    setSaving(true);
    const workspaceId = makeId('ws');
    const subId = makeId('sub');
    const outletId = makeId('out');
    const memberId = `${workspaceId}_${firebaseUser.uid}`;
    const services = serviceChoice === 'both' ? ['pos', 'website'] : serviceChoice === 'pos' ? ['pos'] : ['website'];

    try {
      const batch = writeBatch(db);

      // 1. Create workspace (always starts on Free)
      batch.set(doc(db, 'workspaces', workspaceId), {
        id: workspaceId,
        ownerId: firebaseUser.uid,
        name: name.trim(),
        slug: `${computedSlug}-${workspaceId.slice(-4)}`,
        category,
        whatsapp: whatsapp.trim(),
        address: address.trim(),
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

      // 2. Owner membership record
      batch.set(doc(db, 'workspace_members', memberId), {
        id: memberId,
        workspaceId,
        userId: firebaseUser.uid,
        email: firebaseUser.email || '',
        displayName: firebaseUser.displayName || 'Owner',
        role: 'owner',
        permissions: ['all'],
        status: 'active',
        invitedBy: firebaseUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // 3. Initial Free subscription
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

      // 4. Primary outlet
      batch.set(doc(db, 'outlets', outletId), {
        id: outletId,
        workspaceId,
        name: 'Outlet Utama',
        address: address.trim(),
        phone: whatsapp.trim(),
        isPrimary: true,
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // 5. Initial Website draft (restores homepage preview configuration if present)
      batch.set(doc(db, 'websites', workspaceId), {
        id: workspaceId,
        workspaceId,
        slug: `${computedSlug}-${workspaceId.slice(-4)}`,
        isPublished: false,
        template: pendingDraft?.templateId || 'modern-green',
        brandName: name.trim(),
        tagline: pendingDraft?.storeDescription || `Selamat datang di ${name.trim()}`,
        heroTitle: pendingDraft?.promoHeadline || name.trim(),
        heroSubtitle: pendingDraft?.promoSubtitle || pendingDraft?.storeDescription || 'Produk pilihan berkualitas dengan pemesanan mudah lewat WhatsApp.',
        heroBannerUrl:
          pendingDraft?.bannerUrl && (pendingDraft.bannerUrl.startsWith('data:') || pendingDraft.bannerUrl.startsWith('https://'))
            ? pendingDraft.bannerUrl
            : '',
        logoUrl: logoUrl || '',
        primaryColor: pendingDraft?.primaryColor || '#0D4A35',
        accentColor: '#10B981',
        fontFamily: 'Plus Jakarta Sans',
        aboutTitle: 'Tentang Kami',
        aboutText: pendingDraft?.storeDescription || `${name.trim()} melayani kebutuhan ${category.toLowerCase()} dengan standar kualitas terbaik.`,
        whatsapp: whatsapp.trim(),
        address: address.trim(),
        operatingHours: 'Senin – Minggu, 09:00 – 21:00',
        showCatalog: true,
        socialInstagram: pendingDraft?.instagram || '',
        publicCatalog: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // 6. Initial subscription history record (free_created)
      const histId = makeId('shist');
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

      // 7. Link active workspace to user profile
      batch.update(doc(db, 'users', firebaseUser.uid), {
        activeWorkspaceId: workspaceId,
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      clearPendingWebsiteDraft();
      await refreshUserData();
      showToast(
        pendingDraft
          ? 'Workspace & konfigurasi website preview Anda berhasil dipulihkan!'
          : 'Workspace berhasil dibuat dengan paket Free.'
      );
      onComplete();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'workspaces/onboarding');
    } finally {
      setSaving(false);
    }
  };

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
          <span className="text-xs font-medium text-[#4A5D54]">Langkah Setup Bisnis</span>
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
            className="w-full py-3 rounded-xl bg-[#0D4A35] text-white text-sm font-semibold hover:bg-[#116145] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {saving ? 'Menyiapkan Workspace...' : 'Selesaikan & Masuk ke Dashboard'}
          </button>
        </form>
      </div>
    </div>
  );
};
