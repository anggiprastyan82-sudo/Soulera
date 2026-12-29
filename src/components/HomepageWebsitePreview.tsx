import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Instagram,
  MapPin,
  MessageCircle,
  Monitor,
  Palette,
  Plus,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Store,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import coffeeBanner from '../assets/images/preview_coffee_banner_1798542925316.jpg';
import coffeeProduct from '../assets/images/preview_coffee_product_1798542925730.jpg';
import restaurantBanner from '../assets/images/preview_restaurant_banner_1798542927343.jpg';
import fashionBanner from '../assets/images/preview_fashion_banner_1798542927119.jpg';
import beautyProduct from '../assets/images/preview_beauty_product_1798542927027.jpg';
import groceryBanner from '../assets/images/preview_grocery_banner_1798542927170.jpg';
import { savePendingWebsiteDraft } from '../lib/draftStore';
import { compressImageFile, formatRupiah, isSafeUrl, slugify } from '../lib/utils';
import { PendingWebsiteDraft } from '../types';
import { useToast } from './Toast';

type DemoCategory = 'Makanan' | 'Minuman' | 'Fashion' | 'Produk lainnya';

interface DemoProduct {
  id: string;
  name: string;
  category: DemoCategory;
  price: number;
  discountPrice?: number;
  imageUrl: string;
  imagePos?: string;
}

interface StoreTemplate {
  id: string;
  label: string;
  storeName: string;
  storeDescription: string;
  promoBadge: string;
  promoHeadline: string;
  promoSubtitle: string;
  primaryColor: string;
  surfaceTint: string;
  fontClass: string;
  layoutStyle: 'editorial' | 'warm' | 'minimal' | 'soft' | 'fresh';
  bannerUrl: string;
  whatsapp: string;
  address: string;
  instagram: string;
  products: DemoProduct[];
}

const DEMO_CATEGORIES: ('Semua' | DemoCategory)[] = [
  'Semua',
  'Makanan',
  'Minuman',
  'Fashion',
  'Produk lainnya',
];

const TEMPLATES: StoreTemplate[] = [
  {
    id: 'coffee',
    label: 'Coffee Shop',
    storeName: 'Kopi Senja Nusantara',
    storeDescription: 'Roastery & kedai kopi artisan dengan biji single-origin pilihan Indonesia.',
    promoBadge: 'Diskon s.d. 25%',
    promoHeadline: 'Promo Akhir Tahun!',
    promoSubtitle: 'Diskon spesial untuk produk pilihan kopi susu, manual brew, dan bundle bean.',
    primaryColor: '#0D4A35',
    surfaceTint: '#F4F8F6',
    fontClass: 'font-sans',
    layoutStyle: 'editorial',
    bannerUrl: coffeeBanner,
    whatsapp: '6281234567890',
    address: 'Jl. Senopati Raya No. 45, Jakarta Selatan',
    instagram: '@kopisenja.id',
    products: [
      { id: 'c1', name: 'Kopi Susu Gula Aren', category: 'Minuman', price: 24000, discountPrice: 18000, imageUrl: coffeeProduct, imagePos: 'object-center' },
      { id: 'c2', name: 'Espresso Latte Art', category: 'Minuman', price: 26000, imageUrl: coffeeProduct, imagePos: 'object-right' },
      { id: 'c3', name: 'House Blend Gayo 250g', category: 'Produk lainnya', price: 85000, discountPrice: 69000, imageUrl: coffeeBanner, imagePos: 'object-right' },
      { id: 'c4', name: 'Set Menu Kopi & Snack', category: 'Makanan', price: 48000, discountPrice: 39000, imageUrl: restaurantBanner, imagePos: 'object-center' },
    ],
  },
  {
    id: 'restaurant',
    label: 'Restaurant',
    storeName: 'Dapur Rempah Nusantara',
    storeDescription: 'Hidangan khas Indonesia dengan resep keluarga, disajikan hangat setiap hari.',
    promoBadge: 'Hemat 30%',
    promoHeadline: 'Promo Akhir Tahun!',
    promoSubtitle: 'Diskon spesial paket keluarga sate ayam, nasi kuning, dan minuman segar.',
    primaryColor: '#7C2D12',
    surfaceTint: '#FBF7F4',
    fontClass: 'font-serif',
    layoutStyle: 'warm',
    bannerUrl: restaurantBanner,
    whatsapp: '6281398765432',
    address: 'Jl. Braga No. 18, Bandung',
    instagram: '@dapurrempah.id',
    products: [
      { id: 'r1', name: 'Sate Ayam Bumbu Kacang', category: 'Makanan', price: 45000, discountPrice: 35000, imageUrl: restaurantBanner, imagePos: 'object-left' },
      { id: 'r2', name: 'Nasi Kuning Komplit', category: 'Makanan', price: 38000, imageUrl: restaurantBanner, imagePos: 'object-right' },
      { id: 'r3', name: 'Es Kopi Susu Aren', category: 'Minuman', price: 22000, discountPrice: 17000, imageUrl: coffeeProduct, imagePos: 'object-left' },
      { id: 'r4', name: 'Sambal Matah Botol', category: 'Produk lainnya', price: 32000, imageUrl: groceryBanner, imagePos: 'object-left' },
    ],
  },
  {
    id: 'fashion',
    label: 'Fashion Store',
    storeName: 'Linen & Loka Studio',
    storeDescription: 'Pakaian linen minimalis bernuansa bumi untuk gaya sehari-hari yang nyaman.',
    promoBadge: 'Sale 20%',
    promoHeadline: 'Promo Akhir Tahun!',
    promoSubtitle: 'Diskon spesial koleksi kemeja linen, outer, dan apparel pilihan terbaru.',
    primaryColor: '#1F2937',
    surfaceTint: '#F8F7F4',
    fontClass: 'font-sans tracking-wide',
    layoutStyle: 'minimal',
    bannerUrl: fashionBanner,
    whatsapp: '6281122334455',
    address: 'Jl. Kemang Timur No. 72, Jakarta',
    instagram: '@linenloka.studio',
    products: [
      { id: 'f1', name: 'Kemeja Linen Sage', category: 'Fashion', price: 289000, discountPrice: 229000, imageUrl: fashionBanner, imagePos: 'object-center' },
      { id: 'f2', name: 'Trench Coat Sand', category: 'Fashion', price: 450000, discountPrice: 389000, imageUrl: fashionBanner, imagePos: 'object-right' },
      { id: 'f3', name: 'Botanical Room Mist', category: 'Produk lainnya', price: 115000, imageUrl: beautyProduct, imagePos: 'object-center' },
      { id: 'f4', name: 'Artisan Pour Over', category: 'Minuman', price: 28000, imageUrl: coffeeProduct, imagePos: 'object-right' },
    ],
  },
  {
    id: 'beauty',
    label: 'Beauty Store',
    storeName: 'Botanika Glow ID',
    storeDescription: 'Skincare berbahan botani alami untuk kulit lembap, sehat, dan bercahaya.',
    promoBadge: 'Bundle -35%',
    promoHeadline: 'Promo Akhir Tahun!',
    promoSubtitle: 'Diskon spesial serum botani, pelembap harian, dan paket perawatan kulit.',
    primaryColor: '#166534',
    surfaceTint: '#F5FAF6',
    fontClass: 'font-serif',
    layoutStyle: 'soft',
    bannerUrl: beautyProduct,
    whatsapp: '6281566778899',
    address: 'Jl. Dharmawangsa VIII No. 11, Jakarta',
    instagram: '@botanikaglow.id',
    products: [
      { id: 'b1', name: 'Emerald Calm Serum 30ml', category: 'Produk lainnya', price: 185000, discountPrice: 139000, imageUrl: beautyProduct, imagePos: 'object-left' },
      { id: 'b2', name: 'Barrier Cream Jar 50g', category: 'Produk lainnya', price: 165000, imageUrl: beautyProduct, imagePos: 'object-right' },
      { id: 'b3', name: 'Linen Headband Set', category: 'Fashion', price: 65000, discountPrice: 49000, imageUrl: fashionBanner, imagePos: 'object-center' },
      { id: 'b4', name: 'Matcha Wellness Latte', category: 'Minuman', price: 32000, imageUrl: coffeeProduct, imagePos: 'object-center' },
    ],
  },
  {
    id: 'grocery',
    label: 'Grocery Store',
    storeName: 'Pasar Segar Organik',
    storeDescription: 'Sayur hidroponik, buah segar, roti artisan, dan bahan dapur langsung dari petani.',
    promoBadge: 'Flash Deal',
    promoHeadline: 'Promo Akhir Tahun!',
    promoSubtitle: 'Diskon spesial paket bahan dapur harian, susu segar, dan sourdough hangat.',
    primaryColor: '#065F46',
    surfaceTint: '#F2FAF6',
    fontClass: 'font-sans',
    layoutStyle: 'fresh',
    bannerUrl: groceryBanner,
    whatsapp: '6281799001122',
    address: 'Jl. Tebet Barat Raya No. 29, Jakarta',
    instagram: '@pasarsegar.organik',
    products: [
      { id: 'g1', name: 'Paket Sayur Organik', category: 'Makanan', price: 55000, discountPrice: 42000, imageUrl: groceryBanner, imagePos: 'object-left' },
      { id: 'g2', name: 'Susu Sapi Segar 1L', category: 'Minuman', price: 36000, imageUrl: groceryBanner, imagePos: 'object-right' },
      { id: 'g3', name: 'Roti Sourdough Artisan', category: 'Makanan', price: 48000, discountPrice: 39000, imageUrl: groceryBanner, imagePos: 'object-right' },
      { id: 'g4', name: 'Kopi Susu Botol 500ml', category: 'Minuman', price: 58000, imageUrl: coffeeProduct, imagePos: 'object-left' },
    ],
  },
];

const COLOR_SWATCHES = ['#0D4A35', '#0B2B20', '#065F46', '#7C2D12', '#1F2937', '#1E3A5F', '#4C1D95'];

interface HomepageWebsitePreviewProps {
  isLoggedIn: boolean;
  onCreateWebsite: () => void;
}

export const HomepageWebsitePreview: React.FC<HomepageWebsitePreviewProps> = ({
  isLoggedIn,
  onCreateWebsite,
}) => {
  const { showToast } = useToast();
  const [templateId, setTemplateId] = useState<string>(TEMPLATES[0].id);
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [controlTab, setControlTab] = useState<'store' | 'theme' | 'products'>('store');
  const [activeCategory, setActiveCategory] = useState<'Semua' | DemoCategory>('Semua');

  const [storeName, setStoreName] = useState(TEMPLATES[0].storeName);
  const [storeDescription, setStoreDescription] = useState(TEMPLATES[0].storeDescription);
  const [promoBadge, setPromoBadge] = useState(TEMPLATES[0].promoBadge);
  const [promoHeadline, setPromoHeadline] = useState(TEMPLATES[0].promoHeadline);
  const [promoSubtitle, setPromoSubtitle] = useState(TEMPLATES[0].promoSubtitle);
  const [primaryColor, setPrimaryColor] = useState(TEMPLATES[0].primaryColor);
  const [logoUrl, setLogoUrl] = useState('');
  const [bannerUrl, setBannerUrl] = useState(TEMPLATES[0].bannerUrl);
  const [whatsapp, setWhatsapp] = useState(TEMPLATES[0].whatsapp);
  const [address, setAddress] = useState(TEMPLATES[0].address);
  const [instagram, setInstagram] = useState(TEMPLATES[0].instagram);
  const [products, setProducts] = useState<DemoProduct[]>(TEMPLATES[0].products);

  const [cart, setCart] = useState<Record<string, number>>({});
  const [cartOpen, setCartOpen] = useState(false);

  const logoInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);
  const productImgRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const currentTpl = useMemo(
    () => TEMPLATES.find((t) => t.id === templateId) || TEMPLATES[0],
    [templateId]
  );

  const applyTemplate = (tpl: StoreTemplate) => {
    setTemplateId(tpl.id);
    setStoreName(tpl.storeName);
    setStoreDescription(tpl.storeDescription);
    setPromoBadge(tpl.promoBadge);
    setPromoHeadline(tpl.promoHeadline);
    setPromoSubtitle(tpl.promoSubtitle);
    setPrimaryColor(tpl.primaryColor);
    setBannerUrl(tpl.bannerUrl);
    setWhatsapp(tpl.whatsapp);
    setAddress(tpl.address);
    setInstagram(tpl.instagram);
    setProducts(tpl.products);
    setActiveCategory('Semua');
    setCart({});
    setCartOpen(false);
  };

  const handleUpload = async (file: File | undefined, maxDim: number, onDone: (dataUrl: string) => void) => {
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, maxDim, 0.72);
      onDone(compressed);
      showToast('Gambar preview berhasil diperbarui.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat gambar.', 'error');
    }
  };

  const filteredProducts = useMemo(() => {
    if (activeCategory === 'Semua') return products;
    return products.filter((p) => p.category === activeCategory);
  }, [products, activeCategory]);

  const addToCart = (id: string) => {
    setCart((prev) => ({ ...prev, [id]: (prev[id] || 0) + 1 }));
  };

  const decCart = (id: string) => {
    setCart((prev) => {
      const next = { ...prev };
      if ((next[id] || 0) <= 1) delete next[id];
      else next[id] -= 1;
      return next;
    });
  };

  const cartCount = Object.values(cart).reduce((sum, q) => sum + q, 0);
  const cartTotal = products.reduce(
    (sum, p) => sum + (p.discountPrice ?? p.price) * (cart[p.id] || 0),
    0
  );

  const addSampleProduct = () => {
    const fallbackImages = [coffeeProduct, beautyProduct, groceryBanner, restaurantBanner, fashionBanner];
    const id = `sample_${Date.now().toString(36)}`;
    setProducts((prev) => [
      ...prev,
      {
        id,
        name: `Produk Pilihan ${prev.length + 1}`,
        category: 'Produk lainnya',
        price: 50000,
        discountPrice: 39000,
        imageUrl: fallbackImages[prev.length % fallbackImages.length],
        imagePos: 'object-center',
      },
    ]);
  };

  const removeProduct = (id: string) => {
    setProducts((prev) => prev.filter((p) => p.id !== id));
    setCart((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const updateProduct = (id: string, patch: Partial<DemoProduct>) => {
    setProducts((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const handleSaveAndContinue = () => {
    const draft: PendingWebsiteDraft = {
      templateId,
      storeName: storeName.trim() || 'Toko Saya',
      storeDescription: storeDescription.trim(),
      promoBadge: promoBadge.trim(),
      promoHeadline: promoHeadline.trim(),
      promoSubtitle: promoSubtitle.trim(),
      primaryColor,
      logoUrl,
      bannerUrl,
      whatsapp,
      address,
      instagram,
      products: products.map((p) => ({
        id: p.id,
        name: p.name,
        category: p.category,
        price: p.price,
        discountPrice: p.discountPrice,
        imageUrl: p.imageUrl,
      })),
      savedAt: new Date().toISOString(),
    };
    savePendingWebsiteDraft(draft);
    showToast(
      isLoggedIn
        ? 'Konfigurasi disimpan! Membuka Website Builder...'
        : 'Konfigurasi toko disimpan! Daftar untuk melanjutkan edit website Anda.'
    );
    onCreateWebsite();
  };

  const previewSlug = slugify(storeName) || 'toko-saya';

  const StorefrontContent = (isMobileFrame: boolean) => (
    <div
      className={`bg-white text-[#0F1F18] ${currentTpl.fontClass} flex flex-col`}
      style={{ backgroundColor: '#FFFFFF' }}
    >
      {/* 1. STORE HEADER */}
      <div
        className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-[#EEF2F0] px-4 py-3 flex items-center justify-between gap-2"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {logoUrl && isSafeUrl(logoUrl) ? (
            <img
              src={logoUrl}
              alt={storeName}
              className="w-8 h-8 rounded-lg object-cover border border-[#DCE3DF] shrink-0"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div
              className="w-8 h-8 rounded-lg text-white flex items-center justify-center shrink-0"
              style={{ backgroundColor: primaryColor }}
            >
              <Store className="w-4 h-4" />
            </div>
          )}
          <span className="text-sm font-bold truncate text-[#0F1F18]">
            {storeName || 'Nama Toko'}
          </span>
        </div>

        {!isMobileFrame && (
          <div className="hidden xl:flex items-center gap-4 text-xs font-medium text-[#4A5D54]">
            <span>Beranda</span>
            <span>Katalog</span>
            <span>Promo</span>
            <span>Kontak</span>
          </div>
        )}

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setCartOpen((v) => !v)}
            className="relative inline-flex items-center justify-center w-8 h-8 rounded-lg border border-[#DCE3DF] bg-white hover:bg-[#F6F8F7] cursor-pointer"
            aria-label="Keranjang belanja"
          >
            <ShoppingCart className="w-4 h-4 text-[#0F1F18]" />
            {cartCount > 0 && (
              <span
                className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold text-white flex items-center justify-center tabular-nums"
                style={{ backgroundColor: primaryColor }}
              >
                {cartCount}
              </span>
            )}
          </button>
          <a
            href="#preview-website-footer"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-white text-[11px] font-semibold whitespace-nowrap"
            style={{ backgroundColor: primaryColor }}
          >
            <MessageCircle className="w-3.5 h-3.5" />
            {!isMobileFrame && <span>WhatsApp</span>}
          </a>
        </div>
      </div>

      {/* Inline Quick Cart Panel */}
      {cartOpen && (
        <div className="border-b border-[#DCE3DF] bg-[#F6F8F7] px-4 py-3 space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-[#0F1F18]">Keranjang ({cartCount})</p>
            <button
              type="button"
              onClick={() => setCartOpen(false)}
              className="p-1 text-[#7B8E85] hover:text-[#0F1F18] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {cartCount === 0 ? (
            <p className="text-[11px] text-[#7B8E85]">Belum ada produk dipilih.</p>
          ) : (
            <div className="space-y-1.5">
              {products.filter((p) => (cart[p.id] || 0) > 0).map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="truncate flex-1 font-medium">{p.name}</span>
                  <div className="flex items-center gap-1.5">
                    <button type="button" onClick={() => decCart(p.id)} className="w-5 h-5 rounded border border-[#DCE3DF] bg-white cursor-pointer">−</button>
                    <span className="font-mono tabular-nums w-3 text-center">{cart[p.id]}</span>
                    <button type="button" onClick={() => addToCart(p.id)} className="w-5 h-5 rounded border border-[#DCE3DF] bg-white cursor-pointer">+</button>
                  </div>
                  <span className="font-mono tabular-nums font-semibold w-16 text-right">
                    {formatRupiah((p.discountPrice ?? p.price) * cart[p.id])}
                  </span>
                </div>
              ))}
              <div className="pt-2 border-t border-[#DCE3DF] flex items-center justify-between text-xs font-bold">
                <span>Total</span>
                <span className="font-mono tabular-nums" style={{ color: primaryColor }}>
                  {formatRupiah(cartTotal)}
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. HERO PROMOTIONAL BANNER */}
      <div className={`relative overflow-hidden ${isMobileFrame ? 'min-h-[210px]' : 'min-h-[260px] sm:min-h-[290px]'} flex items-end`}>
        {bannerUrl && isSafeUrl(bannerUrl) && (
          <img
            src={bannerUrl}
            alt={promoHeadline}
            className="absolute inset-0 w-full h-full object-cover"
            referrerPolicy="no-referrer"
          />
        )}
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(100deg, ${primaryColor}E8 0%, ${primaryColor}A6 48%, rgba(0,0,0,0.22) 100%)`,
          }}
        />
        <div className="relative z-10 p-5 sm:p-7 text-white max-w-lg space-y-2">
          {promoBadge && (
            <span className="inline-block px-2.5 py-0.5 rounded bg-white text-[#0F1F18] text-[11px] font-bold">
              {promoBadge}
            </span>
          )}
          <h3 className={`${isMobileFrame ? 'text-xl' : 'text-2xl sm:text-3xl'} font-extrabold leading-tight`}>
            {promoHeadline || 'Promo Akhir Tahun!'}
          </h3>
          <p className="text-xs sm:text-sm text-white/90 leading-relaxed">
            {promoSubtitle || storeDescription}
          </p>
          <div className="pt-1">
            <a
              href="#preview-website-catalog"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white text-[#0F1F18] text-xs font-bold hover:opacity-95 transition-opacity"
            >
              Belanja Sekarang
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </div>

      {/* Store intro strip */}
      <div
        className="px-4 sm:px-6 py-3 border-b border-[#EEF2F0] text-xs text-[#4A5D54]"
        style={{ backgroundColor: currentTpl.surfaceTint }}
      >
        <p className="line-clamp-2">{storeDescription}</p>
      </div>

      {/* 3. CATEGORY NAVIGATION */}
      <div id="preview-website-catalog" className="px-4 sm:px-6 pt-4 pb-2">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {DEMO_CATEGORIES.map((cat) => {
            const active = activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active ? 'text-white' : 'bg-[#F6F8F7] text-[#4A5D54] hover:text-[#0F1F18]'
                }`}
                style={active ? { backgroundColor: primaryColor } : undefined}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. PRODUCT CATALOG */}
      <div className="px-4 sm:px-6 py-3 flex-1">
        {filteredProducts.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#7B8E85] border border-dashed border-[#DCE3DF] rounded-xl">
            Belum ada produk pada kategori ini. Tambahkan produk contoh dari panel kontrol.
          </div>
        ) : (
          <div className={`grid gap-3 ${isMobileFrame ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'}`}>
            {filteredProducts.map((product) => {
              const hasDiscount =
                typeof product.discountPrice === 'number' &&
                product.discountPrice > 0 &&
                product.discountPrice < product.price;
              const qty = cart[product.id] || 0;
              return (
                <div
                  key={product.id}
                  className="group rounded-xl border border-[#DCE3DF] bg-white overflow-hidden flex flex-col hover:border-[#0D4A35]/60 transition-colors"
                >
                  <div className="relative aspect-square bg-[#F6F8F7] overflow-hidden">
                    <img
                      src={product.imageUrl && isSafeUrl(product.imageUrl) ? product.imageUrl : coffeeProduct}
                      alt={product.name}
                      className={`w-full h-full object-cover ${product.imagePos || 'object-center'} group-hover:scale-105 transition-transform duration-300`}
                      referrerPolicy="no-referrer"
                    />
                    {hasDiscount && (
                      <span
                        className="absolute top-2 left-2 px-1.5 py-0.5 rounded text-[10px] font-bold text-white"
                        style={{ backgroundColor: primaryColor }}
                      >
                        −{Math.round(((product.price - (product.discountPrice as number)) / product.price) * 100)}%
                      </span>
                    )}
                  </div>
                  <div className="p-2.5 flex-1 flex flex-col">
                    <p className="text-[10px] text-[#7B8E85] truncate">{product.category}</p>
                    <p className="text-xs font-bold text-[#0F1F18] mt-0.5 line-clamp-2 leading-snug">
                      {product.name}
                    </p>
                    <div className="mt-auto pt-2">
                      {hasDiscount ? (
                        <div className="space-y-0.5">
                          <p className="text-[10px] text-[#7B8E85] line-through font-mono tabular-nums">
                            {formatRupiah(product.price)}
                          </p>
                          <p className="text-xs font-extrabold font-mono tabular-nums" style={{ color: primaryColor }}>
                            {formatRupiah(product.discountPrice)}
                          </p>
                        </div>
                      ) : (
                        <p className="text-xs font-extrabold font-mono tabular-nums" style={{ color: primaryColor }}>
                          {formatRupiah(product.price)}
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => addToCart(product.id)}
                        className="mt-2 w-full inline-flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-semibold text-white hover:opacity-90 transition-opacity cursor-pointer"
                        style={{ backgroundColor: primaryColor }}
                      >
                        <ShoppingBag className="w-3 h-3" />
                        {qty > 0 ? `Tambah (${qty})` : 'Tambah'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 5. STORE FOOTER */}
      <footer
        id="preview-website-footer"
        className="mt-4 px-4 sm:px-6 py-4 text-white text-[11px] space-y-2"
        style={{ backgroundColor: primaryColor }}
      >
        <div className={`flex ${isMobileFrame ? 'flex-col gap-2' : 'flex-wrap items-center justify-between gap-3'}`}>
          <div className="space-y-1">
            <p className="font-bold text-xs">{storeName}</p>
            <p className="text-white/80 inline-flex items-center gap-1">
              <MapPin className="w-3 h-3 shrink-0" />
              {address}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-white/90">
            <span className="inline-flex items-center gap-1">
              <MessageCircle className="w-3 h-3" /> {whatsapp}
            </span>
            <span className="inline-flex items-center gap-1">
              <Instagram className="w-3 h-3" /> {instagram}
            </span>
          </div>
        </div>
      </footer>
    </div>
  );

  return (
    <div className="space-y-8">
      {/* Header & Template Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold text-[#0D4A35] mb-2">Website Builder Interaktif</p>
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#0B2B20]">
            Bayangkan Website Bisnismu Tampil Seperti Ini.
          </h2>
          <p className="mt-3 text-[#4A5D54] leading-relaxed">
            Mulai dari banner promosi, katalog produk, hingga pemesanan pelanggan. Semua bisa kamu atur sendiri tanpa coding.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-1 rounded-xl bg-[#F6F8F7] border border-[#DCE3DF]">
            <button
              type="button"
              onClick={() => setDevice('desktop')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                device === 'desktop' ? 'bg-[#0D4A35] text-white' : 'text-[#4A5D54] hover:text-[#0F1F18]'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" /> Desktop
            </button>
            <button
              type="button"
              onClick={() => setDevice('mobile')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                device === 'mobile' ? 'bg-[#0D4A35] text-white' : 'text-[#4A5D54] hover:text-[#0F1F18]'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" /> Mobile
            </button>
          </div>
          <button
            type="button"
            onClick={handleSaveAndContinue}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0D4A35] text-white text-xs sm:text-sm font-semibold hover:bg-[#116145] transition-colors cursor-pointer"
          >
            Buat Website Saya
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 5 Template Demo Switcher */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {TEMPLATES.map((tpl) => {
          const active = tpl.id === templateId;
          return (
            <button
              key={tpl.id}
              type="button"
              onClick={() => applyTemplate(tpl)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'border-[#0D4A35] bg-[#0B2B20] text-white'
                  : 'border-[#DCE3DF] bg-white text-[#4A5D54] hover:border-[#0D4A35] hover:text-[#0F1F18]'
              }`}
            >
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/40"
                style={{ backgroundColor: tpl.primaryColor }}
              />
              {tpl.label}
              {active && <Check className="w-3.5 h-3.5 text-[#34D399]" />}
            </button>
          );
        })}
      </div>

      {/* Main Split: Realistic Storefront Frame + Instant Customization Panel */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left/Top: Interactive Controls Panel */}
        <div className="lg:col-span-4 rounded-2xl border border-[#DCE3DF] bg-[#F6F8F7] p-4 sm:p-5 space-y-4 order-2 lg:order-1">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-white border border-[#DCE3DF]">
            {[
              { id: 'store', label: 'Toko' },
              { id: 'theme', label: 'Tampilan' },
              { id: 'products', label: `Produk (${products.length})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setControlTab(t.id as 'store' | 'theme' | 'products')}
                className={`py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                  controlTab === t.id ? 'bg-[#0D4A35] text-white' : 'text-[#4A5D54] hover:text-[#0F1F18]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {controlTab === 'store' && (
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#0F1F18] mb-1">Nama Toko</label>
                <input
                  type="text"
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  className="w-full rounded-lg border border-[#DCE3DF] bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#0D4A35]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#0F1F18] mb-1">Deskripsi Toko</label>
                <textarea
                  rows={2}
                  value={storeDescription}
                  onChange={(e) => setStoreDescription(e.target.value)}
                  className="w-full rounded-lg border border-[#DCE3DF] bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#0D4A35]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-[#0F1F18] mb-1">Badge Promo</label>
                  <input
                    type="text"
                    value={promoBadge}
                    onChange={(e) => setPromoBadge(e.target.value)}
                    className="w-full rounded-lg border border-[#DCE3DF] bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#0D4A35]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#0F1F18] mb-1">Judul Banner</label>
                  <input
                    type="text"
                    value={promoHeadline}
                    onChange={(e) => setPromoHeadline(e.target.value)}
                    className="w-full rounded-lg border border-[#DCE3DF] bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#0D4A35]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#0F1F18] mb-1">Subjudul Banner</label>
                <input
                  type="text"
                  value={promoSubtitle}
                  onChange={(e) => setPromoSubtitle(e.target.value)}
                  className="w-full rounded-lg border border-[#DCE3DF] bg-white px-3 py-1.5 text-xs focus:outline-none focus:border-[#0D4A35]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div>
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => handleUpload(e.target.files?.[0], 320, setLogoUrl)}
                  />
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border border-[#DCE3DF] bg-white text-[11px] font-semibold text-[#0F1F18] hover:border-[#0D4A35] cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {logoUrl ? 'Ganti Logo' : 'Upload Logo'}
                  </button>
                </div>
                <div>
                  <input
                    ref={bannerInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => handleUpload(e.target.files?.[0], 900, setBannerUrl)}
                  />
                  <button
                    type="button"
                    onClick={() => bannerInputRef.current?.click()}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border border-[#DCE3DF] bg-white text-[11px] font-semibold text-[#0F1F18] hover:border-[#0D4A35] cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Ganti Banner
                  </button>
                </div>
              </div>
            </div>
          )}

          {controlTab === 'theme' && (
            <div className="space-y-4">
              <div>
                <label className="flex items-center gap-1.5 text-[11px] font-semibold text-[#0F1F18] mb-2">
                  <Palette className="w-3.5 h-3.5 text-[#0D4A35]" /> Warna Tema Utama
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {COLOR_SWATCHES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setPrimaryColor(c)}
                      className={`w-7 h-7 rounded-full border-2 cursor-pointer transition-transform ${
                        primaryColor.toLowerCase() === c.toLowerCase()
                          ? 'scale-110 border-[#0F1F18]'
                          : 'border-white shadow-sm'
                      }`}
                      style={{ backgroundColor: c }}
                      aria-label={`Pilih warna ${c}`}
                    />
                  ))}
                  <input
                    type="color"
                    value={primaryColor}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                    className="w-7 h-7 rounded cursor-pointer border border-[#DCE3DF]"
                    aria-label="Warna kustom"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#0F1F18] mb-1">WhatsApp Kontak</label>
                <input
                  type="text"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  className="w-full rounded-lg border border-[#DCE3DF] bg-white px-3 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#0F1F18] mb-1">Alamat Toko</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full rounded-lg border border-[#DCE3DF] bg-white px-3 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#0F1F18] mb-1">Instagram</label>
                <input
                  type="text"
                  value={instagram}
                  onChange={(e) => setInstagram(e.target.value)}
                  className="w-full rounded-lg border border-[#DCE3DF] bg-white px-3 py-1.5 text-xs"
                />
              </div>
            </div>
          )}

          {controlTab === 'products' && (
            <div className="space-y-3">
              <div className="max-h-[310px] overflow-y-auto space-y-2.5 pr-1">
                {products.map((p) => (
                  <div key={p.id} className="rounded-xl bg-white border border-[#DCE3DF] p-2.5 space-y-2">
                    <div className="flex items-start gap-2.5">
                      <div className="relative w-12 h-12 rounded-lg overflow-hidden border border-[#EEF2F0] shrink-0">
                        <img src={p.imageUrl} alt={p.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                        <input
                          ref={(el) => {
                            productImgRefs.current[p.id] = el;
                          }}
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          onChange={(e) =>
                            handleUpload(e.target.files?.[0], 480, (dataUrl) =>
                              updateProduct(p.id, { imageUrl: dataUrl, imagePos: 'object-center' })
                            )
                          }
                        />
                        <button
                          type="button"
                          onClick={() => productImgRefs.current[p.id]?.click()}
                          className="absolute inset-0 bg-black/40 text-white opacity-0 hover:opacity-100 flex items-center justify-center transition-opacity cursor-pointer"
                          title="Ganti foto produk"
                        >
                          <Upload className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <input
                          type="text"
                          value={p.name}
                          onChange={(e) => updateProduct(p.id, { name: e.target.value })}
                          className="w-full rounded border border-[#DCE3DF] px-2 py-1 text-[11px] font-semibold focus:outline-none focus:border-[#0D4A35]"
                        />
                        <div className="grid grid-cols-2 gap-1.5">
                          <input
                            type="number"
                            min={0}
                            value={p.discountPrice ?? p.price}
                            onChange={(e) => {
                              const val = Number(e.target.value) || 0;
                              updateProduct(p.id, p.discountPrice ? { discountPrice: val } : { price: val });
                            }}
                            className="w-full rounded border border-[#DCE3DF] px-2 py-1 text-[11px] font-mono tabular-nums focus:outline-none focus:border-[#0D4A35]"
                            aria-label="Harga produk"
                          />
                          <select
                            value={p.category}
                            onChange={(e) => updateProduct(p.id, { category: e.target.value as DemoCategory })}
                            className="w-full rounded border border-[#DCE3DF] bg-white px-1.5 py-1 text-[10px]"
                          >
                            <option value="Makanan">Makanan</option>
                            <option value="Minuman">Minuman</option>
                            <option value="Fashion">Fashion</option>
                            <option value="Produk lainnya">Produk lainnya</option>
                          </select>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeProduct(p.id)}
                        className="p-1 text-[#DC2626] hover:bg-[#FEF2F2] rounded cursor-pointer shrink-0"
                        aria-label="Hapus produk"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={addSampleProduct}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl border border-dashed border-[#0D4A35]/50 bg-white text-xs font-semibold text-[#0D4A35] hover:bg-[#ECFDF5] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah Produk Contoh
              </button>
            </div>
          )}

          <div className="pt-3 border-t border-[#DCE3DF] space-y-2">
            <button
              type="button"
              onClick={handleSaveAndContinue}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#0D4A35] text-white text-xs font-bold hover:bg-[#116145] transition-colors cursor-pointer"
            >
              Buat Website Saya
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <p className="text-[11px] text-[#7B8E85] text-center">
              Seluruh perubahan langsung tersimpan saat kamu mendaftar.
            </p>
          </div>
        </div>

        {/* Right/Bottom: Realistic Browser or Smartphone Frame */}
        <div className="lg:col-span-8 order-1 lg:order-2 flex justify-center">
          {device === 'desktop' ? (
            <div className="w-full rounded-2xl border border-[#DCE3DF] bg-white shadow-sm overflow-hidden">
              {/* Browser Window Chrome */}
              <div className="px-4 py-2.5 bg-[#EEF2F0] border-b border-[#DCE3DF] flex items-center gap-3">
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#CBD5E1]" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[#CBD5E1]" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[#CBD5E1]" />
                </div>
                <div className="flex-1 bg-white border border-[#DCE3DF] rounded-md px-3 py-1 text-[11px] font-mono text-[#4A5D54] truncate">
                  https://soulera.id/s/{previewSlug}
                </div>
              </div>
              <div className="max-h-[640px] overflow-y-auto scroll-smooth">
                {StorefrontContent(false)}
              </div>
            </div>
          ) : (
            /* Realistic Mobile Smartphone Frame */
            <div className="w-full max-w-[360px] rounded-[40px] border-[10px] border-[#0F1F18] bg-[#0F1F18] shadow-xl overflow-hidden">
              <div className="h-7 bg-[#0F1F18] px-6 flex items-center justify-between text-[10px] text-white/80 font-mono">
                <span>09:41</span>
                <span className="w-16 h-3.5 rounded-full bg-black/80" />
                <span>5G</span>
              </div>
              <div className="bg-white px-3 py-1.5 border-b border-[#EEF2F0] text-[10px] font-mono text-[#7B8E85] text-center truncate">
                soulera.id/s/{previewSlug}
              </div>
              <div className="bg-white max-h-[580px] overflow-y-auto scroll-smooth">
                {StorefrontContent(true)}
              </div>
              <div className="h-5 bg-[#0F1F18] flex items-center justify-center">
                <span className="w-24 h-1 rounded-full bg-white/30" />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
