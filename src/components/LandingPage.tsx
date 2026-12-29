import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Globe,
  Layers,
  Menu,
  Package,
  ShieldCheck,
  ShoppingCart,
  Store,
  TrendingUp,
  X,
  BarChart3,
  Smartphone,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { SOULERA_LOGO_URL } from '../lib/firebase';
import { formatRupiah } from '../lib/utils';
import { BillingPeriod, SubscriptionPlan } from '../types';
import { VantaHeroBg } from './VantaHeroBg';
import { PWAInstallButton } from './PWAInstall';
import { HomepageWebsitePreview } from './HomepageWebsitePreview';

interface LandingPageProps {
  onOpenAuth: (mode: 'login' | 'register', selectedPlanId?: string) => void;
  onGoDashboard: (tab?: string) => void;
  onGoAdmin: () => void;
}

const PREVIEW_PRODUCTS = [
  { id: 'p1', name: 'Kopi Susu Aren', category: 'Minuman', price: 18000 },
  { id: 'p2', name: 'Matcha Latte', category: 'Minuman', price: 22000 },
  { id: 'p3', name: 'Croissant Butter', category: 'Bakery', price: 20000 },
  { id: 'p4', name: 'Kopi Tubruk Gayo', category: 'Minuman', price: 15000 },
];

const FAQ_ITEMS = [
  {
    q: 'Apakah paket Free benar-benar gratis dan bisa pakai POS serta Website Builder?',
    a: 'Ya. Paket Free memberikan akses ke POS / Kasir dasar, Website Builder dasar dengan subdomain Soulera, manajemen stok dasar, serta unlimited produk, kategori, dan varian.',
  },
  {
    q: 'Apakah ada batas jumlah produk atau kategori di tiap paket?',
    a: 'Tidak ada batas. Seluruh paket di Soulera mendukung unlimited produk, unlimited kategori, dan unlimited varian produk agar bisnis Anda bebas berkembang.',
  },
  {
    q: 'Bagaimana jika langganan berbayar saya berakhir?',
    a: 'Seluruh data transaksi, produk, pelanggan, dan website Anda tetap tersimpan aman. Sistem hanya mengunci fitur premium sementara hingga langganan diaktifkan kembali.',
  },
  {
    q: 'Bagaimana proses pembayaran dan aktivasi paket?',
    a: 'Pilih paket dan periode langganan, lakukan pembayaran melalui Transfer Bank atau QRIS manual, lalu unggah bukti bayar. Setelah Admin memverifikasi, paket aktif secara otomatis.',
  },
  {
    q: 'Apakah bisa dipasang di HP Android seperti aplikasi native?',
    a: 'Bisa. Soulera dirancang mobile-first dan mendukung Progressive Web App (PWA) sehingga dapat dipasang langsung ke layar utama Android atau iOS.',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  onOpenAuth,
  onGoDashboard,
  onGoAdmin,
}) => {
  const { firebaseUser, isSuperAdmin, plans, features, plansLoading, platformSettings, bootstrapDefaultCatalog } = useAuth();
  const [billingPeriod, setBillingPeriod] = useState<BillingPeriod>('monthly');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [seeding, setSeeding] = useState(false);

  // Interactive POS Preview State
  const [miniCart, setMiniCart] = useState<Record<string, number>>({ p1: 2, p3: 1 });

  const addMiniCart = (id: string) => {
    setMiniCart((prev) => ({ ...prev, [id]: (prev[id] || 0) + 1 }));
  };
  const decMiniCart = (id: string) => {
    setMiniCart((prev) => {
      const next = { ...prev };
      if ((next[id] || 0) <= 1) delete next[id];
      else next[id] = next[id] - 1;
      return next;
    });
  };
  const miniTotal = PREVIEW_PRODUCTS.reduce((sum, p) => sum + p.price * (miniCart[p.id] || 0), 0);

  const visiblePlans = useMemo(() => {
    return plans
      .filter((p) => p.status === 'active' && p.showOnLanding)
      .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
  }, [plans]);

  const featureMap = useMemo(() => {
    const map = new Map<string, string>();
    features.forEach((f) => map.set(f.id, f.label));
    return map;
  }, [features]);

  const getPlanPrice = (plan: SubscriptionPlan) => {
    if (billingPeriod === 'monthly') {
      const hasPromo = plan.promoActive && typeof plan.promoPrice === 'number' && plan.promoPrice > 0 && plan.promoPrice < plan.monthlyPrice;
      return {
        current: hasPromo ? (plan.promoPrice as number) : plan.monthlyPrice,
        original: hasPromo ? plan.monthlyPrice : null,
        suffix: plan.monthlyPrice === 0 ? '/ selamanya' : '/ bulan',
      };
    }
    return {
      current: plan.yearlyPrice,
      original: null,
      suffix: plan.yearlyPrice === 0 ? '/ selamanya' : '/ tahun',
    };
  };

  const handleBootstrap = async () => {
    setSeeding(true);
    try {
      await bootstrapDefaultCatalog();
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="min-h-screen bg-white text-[#0F1F18]">
      {/* Announcement bar if configured by Dev Admin */}
      {platformSettings.announcement && (
        <div className="bg-[#0B2B20] text-white text-xs text-center py-2 px-4">
          {platformSettings.announcement}
        </div>
      )}

      {/* Top Navigation — strict 3-zone contract */}
      <header className="sticky top-0 z-40 glass-surface border-b border-[#DCE3DF]/80">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          <a href="#top" className="flex items-center shrink-0">
            <img
              src={SOULERA_LOGO_URL}
              alt="SOULERA"
              className="h-9 sm:h-10 w-auto object-contain"
              referrerPolicy="no-referrer"
            />
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#4A5D54]">
            <a href="#fitur" className="hover:text-[#0D4A35] transition-colors whitespace-nowrap shrink-0">
              Fitur
            </a>
            <a href="#preview" className="hover:text-[#0D4A35] transition-colors whitespace-nowrap shrink-0">
              Preview
            </a>
            <a href="#cara-kerja" className="hover:text-[#0D4A35] transition-colors whitespace-nowrap shrink-0">
              Cara Kerja
            </a>
            <a href="#harga" className="hover:text-[#0D4A35] transition-colors whitespace-nowrap shrink-0">
              Harga
            </a>
            <a href="#faq" className="hover:text-[#0D4A35] transition-colors whitespace-nowrap shrink-0">
              FAQ
            </a>
          </nav>

          <div className="hidden md:flex items-center gap-3 shrink-0">
            {firebaseUser ? (
              <button
                type="button"
                onClick={isSuperAdmin ? onGoAdmin : () => onGoDashboard()}
                className="px-4 py-2 rounded-lg bg-[#0D4A35] text-white text-sm font-semibold hover:bg-[#116145] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isSuperAdmin ? 'Buka Dev Admin' : 'Buka Dashboard'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenAuth('register')}
                className="px-4 py-2 rounded-lg bg-[#0D4A35] text-white text-sm font-semibold hover:bg-[#116145] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Mulai Gratis
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="md:hidden p-2 rounded-lg text-[#0F1F18] hover:bg-[#F6F8F7] cursor-pointer"
            aria-label="Menu navigasi"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden bg-white border-t border-[#EEF2F0] px-5 py-4 space-y-3">
            {['fitur', 'preview', 'cara-kerja', 'harga', 'faq'].map((id) => (
              <a
                key={id}
                href={`#${id}`}
                onClick={() => setMobileMenuOpen(false)}
                className="block py-1.5 text-sm font-medium text-[#0F1F18] capitalize"
              >
                {id.replace('-', ' ')}
              </a>
            ))}
            <div className="pt-2 border-t border-[#EEF2F0] flex flex-col gap-2">
              {firebaseUser ? (
                <button
                  type="button"
                  onClick={isSuperAdmin ? onGoAdmin : () => onGoDashboard()}
                  className="w-full py-2.5 rounded-lg bg-[#0D4A35] text-white text-sm font-semibold cursor-pointer"
                >
                  {isSuperAdmin ? 'Buka Dev Admin' : 'Buka Dashboard'}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenAuth('register');
                    }}
                    className="w-full py-2.5 rounded-lg bg-[#0D4A35] text-white text-sm font-semibold cursor-pointer"
                  >
                    Mulai Gratis
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenAuth('login');
                    }}
                    className="w-full py-2.5 rounded-lg border border-[#DCE3DF] text-[#0F1F18] text-sm font-semibold cursor-pointer"
                  >
                    Masuk ke Akun
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Hero Section with Vanta-inspired Interactive Mesh */}
      <section id="top" className="relative overflow-hidden bg-gradient-to-b from-[#F4F8F6] via-white to-white border-b border-[#EEF2F0]">
        <VantaHeroBg />
        <div className="relative max-w-7xl mx-auto px-5 sm:px-8 pt-16 pb-20 lg:pt-24 lg:pb-24">
          <div className="grid lg:grid-cols-12 gap-12 items-center">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-7"
            >
              <p className="text-sm font-semibold text-[#0D4A35] mb-4">
                {platformSettings.tagline}
              </p>
              <h1 className="text-4xl sm:text-5xl lg:text-[56px] font-extrabold tracking-tight text-[#0B2B20] leading-[1.08] max-w-2xl">
                {platformSettings.heroTitle}
              </h1>
              <p className="mt-5 text-base sm:text-lg text-[#4A5D54] leading-relaxed max-w-xl">
                {platformSettings.heroSubtitle}
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => (firebaseUser ? onGoDashboard() : onOpenAuth('register'))}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#0D4A35] text-white text-sm font-semibold hover:bg-[#116145] transition-colors cursor-pointer"
                >
                  Mulai Gratis
                  <ArrowRight className="w-4 h-4" />
                </button>
                <a
                  href="#fitur"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl border border-[#DCE3DF] bg-white text-[#0F1F18] text-sm font-semibold hover:bg-[#F6F8F7] transition-colors"
                >
                  Jelajahi Fitur
                </a>
                {!firebaseUser && (
                  <button
                    type="button"
                    onClick={() => onOpenAuth('login')}
                    className="px-4 py-3 text-sm font-semibold text-[#0D4A35] hover:underline cursor-pointer"
                  >
                    Sudah punya akun? Masuk
                  </button>
                )}
              </div>
              <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#4A5D54]">
                <span>Gratis selamanya untuk paket Free</span>
                <span aria-hidden="true">·</span>
                <span>Unlimited produk, kategori & varian</span>
                <span aria-hidden="true">·</span>
                <span>Siap install PWA Android</span>
              </div>
            </motion.div>

            {/* Hero Visual Summary Panel */}
            <motion.div
              initial={{ opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-5"
            >
              <div className="glass-surface border border-[#DCE3DF] rounded-2xl p-6 shadow-sm space-y-5">
                <div className="flex items-center justify-between border-b border-[#EEF2F0] pb-4">
                  <div>
                    <p className="text-xs font-medium text-[#7B8E85]">Ekosistem Terpadu</p>
                    <h2 className="text-lg font-bold text-[#0F1F18]">Satu Workspace, Semua Operasional</h2>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-[#ECFDF5] text-[#0D4A35] flex items-center justify-center">
                    <Layers className="w-5 h-5" />
                  </div>
                </div>
                <div className="divide-y divide-[#EEF2F0] text-sm">
                  {[
                    { label: 'POS / Kasir Digital', detail: 'Tunai, Transfer, QRIS Manual & Cetak Struk' },
                    { label: 'Website Builder', detail: 'Subdomain instan & katalog produk otomatis' },
                    { label: 'Inventori & Stok Opname', detail: 'Riwayat keluar masuk & peringatan stok' },
                    { label: 'Laporan & Langganan Dinamis', detail: 'Export Excel & paket fleksibel' },
                  ].map((item) => (
                    <div key={item.label} className="py-3 flex items-start justify-between gap-4">
                      <div>
                        <p className="font-semibold text-[#0F1F18]">{item.label}</p>
                        <p className="text-xs text-[#4A5D54] mt-0.5">{item.detail}</p>
                      </div>
                      <Check className="w-4 h-4 text-[#10B981] shrink-0 mt-1" />
                    </div>
                  ))}
                </div>
                <div className="pt-1 flex items-center justify-between text-xs text-[#4A5D54]">
                  <span>Data tersimpan real-time di Cloud</span>
                  <PWAInstallButton compact />
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Interactive Website Builder Preview — Upgraded Realistic Storefront */}
      <section id="preview" className="py-20 bg-white border-b border-[#EEF2F0]">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-16">
          <HomepageWebsitePreview
            isLoggedIn={!!firebaseUser}
            onCreateWebsite={() => {
              if (firebaseUser) {
                onGoDashboard('website');
              } else {
                onOpenAuth('register');
              }
            }}
          />

          {/* Compact Interactive POS / Kasir Preview */}
          <div className="rounded-2xl border border-[#DCE3DF] bg-[#F6F8F7] p-6 sm:p-8">
            <div className="grid lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-4 space-y-2">
                <div className="w-10 h-10 rounded-xl bg-[#ECFDF5] text-[#0D4A35] flex items-center justify-center mb-3">
                  <ShoppingCart className="w-5 h-5" />
                </div>
                <p className="text-xs font-semibold text-[#0D4A35]">Simulasi Kasir</p>
                <h3 className="text-2xl font-bold text-[#0B2B20]">
                  Coba langsung alur POS / Kasir digital.
                </h3>
                <p className="text-sm text-[#4A5D54] leading-relaxed">
                  Ketuk produk untuk menambahkan ke keranjang, atur jumlah, dan lihat total tagihan otomatis secara real-time.
                </p>
              </div>
              <div className="lg:col-span-5 grid grid-cols-2 gap-3">
                {PREVIEW_PRODUCTS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => addMiniCart(p.id)}
                    className="text-left p-3.5 rounded-xl bg-white border border-[#DCE3DF] hover:border-[#0D4A35] transition-colors cursor-pointer"
                  >
                    <p className="text-[11px] text-[#7B8E85]">{p.category}</p>
                    <p className="text-sm font-semibold text-[#0F1F18] mt-0.5 truncate">{p.name}</p>
                    <p className="text-sm font-bold text-[#0D4A35] mt-1.5 tabular-nums font-mono">
                      {formatRupiah(p.price)}
                    </p>
                  </button>
                ))}
              </div>
              <div className="lg:col-span-3 rounded-xl bg-white border border-[#DCE3DF] p-4 space-y-2">
                {PREVIEW_PRODUCTS.filter((p) => (miniCart[p.id] || 0) > 0).length === 0 ? (
                  <p className="text-xs text-[#7B8E85] py-3 text-center">Keranjang kosong. Pilih produk.</p>
                ) : (
                  PREVIEW_PRODUCTS.filter((p) => (miniCart[p.id] || 0) > 0).map((p) => (
                    <div key={p.id} className="flex items-center justify-between text-xs gap-2">
                      <span className="font-medium text-[#0F1F18] truncate flex-1">{p.name}</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => decMiniCart(p.id)}
                          className="w-5 h-5 rounded border border-[#DCE3DF] text-[#0F1F18] hover:bg-[#F6F8F7] cursor-pointer"
                        >
                          −
                        </button>
                        <span className="w-4 text-center font-mono tabular-nums">{miniCart[p.id]}</span>
                        <button
                          type="button"
                          onClick={() => addMiniCart(p.id)}
                          className="w-5 h-5 rounded border border-[#DCE3DF] text-[#0F1F18] hover:bg-[#F6F8F7] cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  ))
                )}
                <div className="pt-2 border-t border-[#EEF2F0] flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#4A5D54]">Total</span>
                  <span className="text-base font-bold font-mono tabular-nums text-[#0B2B20]">
                    {formatRupiah(miniTotal)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Keunggulan Soulera — Asymmetric Bento */}
      <section id="fitur" className="py-20 bg-[#F6F8F7] border-b border-[#EEF2F0]">
        <div className="max-w-7xl mx-auto px-5 sm:px-8">
          <div className="max-w-2xl mb-12">
            <p className="text-xs font-semibold text-[#0D4A35] mb-2">Keunggulan Platform</p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#0B2B20]">
              Dirancang untuk operasional harian UMKM Indonesia.
            </h2>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            <div className="md:col-span-2 rounded-2xl bg-white border border-[#DCE3DF] p-7">
              <div className="w-10 h-10 rounded-lg bg-[#ECFDF5] text-[#0D4A35] flex items-center justify-center mb-4">
                <Package className="w-5 h-5" />
              </div>
              <h3 className="text-xl font-bold text-[#0F1F18]">01. Unlimited Produk, Kategori & Varian</h3>
              <p className="mt-2 text-sm text-[#4A5D54] leading-relaxed max-w-xl">
                Tidak ada pembatasan jumlah katalog di seluruh paket termasuk Free. Kelola harga modal, harga jual, SKU, stok minimum, hingga riwayat pergerakan stok dalam satu layar terstruktur.
              </p>
            </div>

            <div className="rounded-2xl bg-white border border-[#DCE3DF] p-7">
              <div className="w-10 h-10 rounded-lg bg-[#ECFDF5] text-[#0D4A35] flex items-center justify-center mb-4">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-[#0F1F18]">02. Data Aman & Terisolasi</h3>
              <p className="mt-2 text-sm text-[#4A5D54] leading-relaxed">
                Setiap bisnis memiliki workspace terpisah dengan aturan keamanan ketat. Data tidak dihapus saat langganan berakhir.
              </p>
            </div>

            <div className="rounded-2xl bg-white border border-[#DCE3DF] p-7">
              <div className="w-10 h-10 rounded-lg bg-[#ECFDF5] text-[#0D4A35] flex items-center justify-center mb-4">
                <BarChart3 className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-[#0F1F18]">03. Laporan Siap Export Excel</h3>
              <p className="mt-2 text-sm text-[#4A5D54] leading-relaxed">
                Pantau omzet harian, laba rugi, produk terlaris, dan hutang-piutang pelanggan/supplier dengan unduhan file .xlsx.
              </p>
            </div>

            <div className="md:col-span-2 rounded-2xl bg-[#0B2B20] text-white p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div>
                <div className="w-10 h-10 rounded-lg bg-white/10 text-[#34D399] flex items-center justify-center mb-4">
                  <Smartphone className="w-5 h-5" />
                </div>
                <h3 className="text-xl font-bold">04. Mobile-First & Siap PWA Android</h3>
                <p className="mt-2 text-sm text-white/80 leading-relaxed max-w-lg">
                  Kasir nyaman dipakai di layar HP maupun tablet. Navigasi bawah khusus mobile dan sidebar rapi di desktop, lengkap dengan indikator offline.
                </p>
              </div>
              <div className="shrink-0">
                <PWAInstallButton dark />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Cara Kerja */}
      <section id="cara-kerja" className="py-20 bg-white border-b border-[#EEF2F0]">
        <div className="max-w-7xl mx-auto px-5 sm:px-8">
          <div className="max-w-2xl mb-12">
            <p className="text-xs font-semibold text-[#0D4A35] mb-2">Cara Kerja</p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#0B2B20]">
              Mulai berjualan dalam 3 langkah sederhana.
            </h2>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            {[
              {
                num: '01',
                icon: Store,
                title: 'Daftar & Setup Workspace',
                desc: 'Buat akun dengan email atau Google, isi profil bisnis, dan pilih layanan POS, Website Builder, atau keduanya.',
              },
              {
                num: '02',
                icon: Package,
                title: 'Tambahkan Produk & Publikasikan Web',
                desc: 'Input produk tanpa batas, atur stok awal, dan langsung terbitkan halaman katalog bisnis dengan subdomain Soulera.',
              },
              {
                num: '03',
                icon: TrendingUp,
                title: 'Catat Transaksi & Kembangkan',
                desc: 'Gunakan kasir setiap hari, cetak struk otomatis, baca laporan penjualan, dan upgrade paket kapan saja saat tim bertumbuh.',
              },
            ].map((step) => {
              const Icon = step.icon;
              return (
                <div key={step.num} className="pt-6 border-t border-[#DCE3DF]">
                  <div className="flex items-center justify-between mb-4">
                    <span className="font-mono text-sm font-semibold text-[#0D4A35]">{step.num}</span>
                    <Icon className="w-5 h-5 text-[#4A5D54]" />
                  </div>
                  <h3 className="text-lg font-bold text-[#0F1F18]">{step.title}</h3>
                  <p className="mt-2 text-sm text-[#4A5D54] leading-relaxed">{step.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Dynamic Pricing Section — 100% Firestore Driven */}
      <section id="harga" className="py-20 bg-[#F6F8F7] border-b border-[#EEF2F0]">
        <div className="max-w-7xl mx-auto px-5 sm:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold text-[#0D4A35] mb-2">Paket Langganan Dinamis</p>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#0B2B20]">
                Pilih paket sesuai tahap bisnis Anda.
              </h2>
              <p className="mt-3 text-[#4A5D54]">
                Seluruh harga, daftar fitur, dan batas staf/outlet dibaca langsung dari database cloud dan dapat dikelola penuh oleh Admin.
              </p>
            </div>

            <div className="inline-flex items-center p-1 rounded-xl bg-white border border-[#DCE3DF] self-start">
              <button
                type="button"
                onClick={() => setBillingPeriod('monthly')}
                className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  billingPeriod === 'monthly'
                    ? 'bg-[#0D4A35] text-white'
                    : 'text-[#4A5D54] hover:text-[#0F1F18]'
                }`}
              >
                Bulanan
              </button>
              <button
                type="button"
                onClick={() => setBillingPeriod('yearly')}
                className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  billingPeriod === 'yearly'
                    ? 'bg-[#0D4A35] text-white'
                    : 'text-[#4A5D54] hover:text-[#0F1F18]'
                }`}
              >
                Tahunan
              </button>
            </div>
          </div>

          {plansLoading ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-96 rounded-2xl bg-white border border-[#DCE3DF] animate-pulse p-6" />
              ))}
            </div>
          ) : visiblePlans.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[#DCE3DF] p-10 text-center max-w-xl mx-auto">
              <h3 className="text-lg font-bold text-[#0F1F18]">Paket belum dipublikasikan</h3>
              <p className="mt-2 text-sm text-[#4A5D54]">
                Daftar harga dibaca langsung dari Firestore tanpa data hardcode. Super Admin dapat menginisialisasi paket default (FREE, STARTER, PRO, BUSINESS) dari panel Dev Admin.
              </p>
              {isSuperAdmin && (
                <button
                  type="button"
                  disabled={seeding}
                  onClick={handleBootstrap}
                  className="mt-5 px-5 py-2.5 rounded-xl bg-[#0D4A35] text-white text-sm font-semibold hover:bg-[#116145] disabled:opacity-50 cursor-pointer"
                >
                  {seeding ? 'Menginisialisasi...' : 'Inisialisasi Paket Default ke Firestore'}
                </button>
              )}
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6 items-stretch">
              {visiblePlans.map((plan) => {
                const priceInfo = getPlanPrice(plan);
                const planFeatures = (plan.featureIds || [])
                  .map((fid) => featureMap.get(fid))
                  .filter(Boolean) as string[];
                const isHighlight = !!plan.isRecommended;
                return (
                  <div
                    key={plan.id}
                    className={`rounded-2xl p-6 flex flex-col border transition-colors ${
                      isHighlight
                        ? 'bg-[#0B2B20] text-white border-[#0B2B20]'
                        : 'bg-white text-[#0F1F18] border-[#DCE3DF]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs mb-2">
                      <span className={`font-bold tracking-wide ${isHighlight ? 'text-[#34D399]' : 'text-[#0D4A35]'}`}>
                        {plan.name}
                      </span>
                      {plan.badge && (
                        <span className={isHighlight ? 'text-white/75' : 'text-[#7B8E85]'}>
                          {plan.badge}
                        </span>
                      )}
                    </div>

                    <div className="mt-2">
                      {priceInfo.original !== null && (
                        <p className={`text-xs line-through font-mono tabular-nums ${isHighlight ? 'text-white/50' : 'text-[#7B8E85]'}`}>
                          {formatRupiah(priceInfo.original)}
                        </p>
                      )}
                      <div className="flex items-baseline gap-1.5 flex-wrap">
                        <span className="text-3xl font-extrabold font-mono tabular-nums">
                          {formatRupiah(priceInfo.current)}
                        </span>
                        <span className={`text-xs ${isHighlight ? 'text-white/70' : 'text-[#7B8E85]'}`}>
                          {priceInfo.suffix}
                        </span>
                      </div>
                      {plan.promoActive && plan.promoLabel && billingPeriod === 'monthly' && (
                        <p className={`text-xs font-medium mt-1 ${isHighlight ? 'text-[#34D399]' : 'text-[#0D4A35]'}`}>
                          {plan.promoLabel}
                        </p>
                      )}
                    </div>

                    {plan.description && (
                      <p className={`mt-3 text-xs leading-relaxed ${isHighlight ? 'text-white/80' : 'text-[#4A5D54]'}`}>
                        {plan.description}
                      </p>
                    )}

                    <div className={`mt-4 pt-4 border-t text-xs space-y-1.5 ${isHighlight ? 'border-white/15 text-white/80' : 'border-[#EEF2F0] text-[#4A5D54]'}`}>
                      <p>Maks. {plan.limits?.maxStaff ?? 1} akun staf · {plan.limits?.maxOutlets ?? 1} outlet</p>
                      <p>Produk, kategori & varian: Unlimited</p>
                    </div>

                    <ul className="mt-4 space-y-2 text-xs flex-1">
                      {planFeatures.slice(0, 8).map((label) => (
                        <li key={label} className="flex items-start gap-2">
                          <Check className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${isHighlight ? 'text-[#34D399]' : 'text-[#10B981]'}`} />
                          <span className={isHighlight ? 'text-white/90' : 'text-[#0F1F18]'}>{label}</span>
                        </li>
                      ))}
                      {planFeatures.length > 8 && (
                        <li className={`text-[11px] pl-5 ${isHighlight ? 'text-white/60' : 'text-[#7B8E85]'}`}>
                          + {planFeatures.length - 8} fitur lainnya
                        </li>
                      )}
                    </ul>

                    <button
                      type="button"
                      onClick={() => (firebaseUser ? onGoDashboard() : onOpenAuth('register', plan.id))}
                      className={`mt-6 w-full py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                        isHighlight
                          ? 'bg-[#10B981] text-[#071D15] hover:bg-[#34D399]'
                          : 'bg-[#0D4A35] text-white hover:bg-[#116145]'
                      }`}
                    >
                      {plan.monthlyPrice === 0 ? 'Mulai Gratis' : `Pilih ${plan.name}`}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="py-20 bg-white border-b border-[#EEF2F0]">
        <div className="max-w-3xl mx-auto px-5 sm:px-8">
          <div className="mb-10">
            <p className="text-xs font-semibold text-[#0D4A35] mb-2">Pertanyaan Umum</p>
            <h2 className="text-3xl font-bold tracking-tight text-[#0B2B20]">FAQ</h2>
          </div>

          <div className="divide-y divide-[#DCE3DF] border-y border-[#DCE3DF]">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full py-5 flex items-center justify-between gap-4 text-left cursor-pointer"
                  >
                    <span className="text-sm sm:text-base font-semibold text-[#0F1F18]">{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#4A5D54] shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                  {isOpen && (
                    <p className="pb-5 text-sm text-[#4A5D54] leading-relaxed">{item.a}</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-12 bg-[#0B2B20] text-white">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 flex flex-col md:flex-row md:items-center justify-between gap-8">
          <div className="space-y-2">
            <div className="inline-flex bg-white px-3 py-1.5 rounded-lg">
              <img
                src={SOULERA_LOGO_URL}
                alt="SOULERA"
                className="h-7 w-auto object-contain"
                referrerPolicy="no-referrer"
              />
            </div>
            <p className="text-sm text-white/75">{platformSettings.tagline}</p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-sm text-white/80">
            <a href="#fitur" className="hover:text-white">Fitur</a>
            <a href="#preview" className="hover:text-white">Preview</a>
            <a href="#harga" className="hover:text-white">Harga</a>
            <a href="#faq" className="hover:text-white">FAQ</a>
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="hover:text-white cursor-pointer"
            >
              Masuk
            </button>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <PWAInstallButton compact dark />
            <p className="text-xs text-white/55">© {new Date().getFullYear()} SOULERA Indonesia</p>
          </div>
        </div>
      </footer>
    </div>
  );
};
