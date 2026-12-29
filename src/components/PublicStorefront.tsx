import React, { useEffect, useState } from 'react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { Clock, MapPin, MessageCircle, ArrowLeft, ShoppingBag } from 'lucide-react';
import { db } from '../lib/firebase';
import { formatRupiah, isSafeUrl } from '../lib/utils';
import { Website } from '../types';

interface PublicStorefrontProps {
  slug: string;
  onBackHome: () => void;
}

export const PublicStorefront: React.FC<PublicStorefrontProps> = ({ slug, onBackHome }) => {
  const [site, setSite] = useState<Website | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const snap = await getDocs(
          query(
            collection(db, 'websites'),
            where('isPublished', '==', true),
            where('slug', '==', slug),
            limit(1)
          )
        );
        if (active && !snap.empty) {
          setSite({ id: snap.docs[0].id, ...(snap.docs[0].data() as Omit<Website, 'id'>) });
        }
      } catch (err) {
        console.error('Failed loading public storefront:', err);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [slug]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F8F7]">
        <div className="w-8 h-8 border-2 border-[#0D4A35] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!site) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F8F7] p-6">
        <div className="max-w-md w-full bg-white border border-[#DCE3DF] rounded-2xl p-8 text-center">
          <h1 className="text-xl font-bold text-[#0F1F18]">Toko Tidak Ditemukan</h1>
          <p className="mt-2 text-sm text-[#4A5D54]">
            Halaman <span className="font-mono">/s/{slug}</span> belum dipublikasikan atau tidak tersedia.
          </p>
          <button
            type="button"
            onClick={onBackHome}
            className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0D4A35] text-white text-sm font-semibold cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Kembali ke SOULERA
          </button>
        </div>
      </div>
    );
  }

  const primary = site.primaryColor || '#0D4A35';
  const waPhone = (site.whatsapp || '').replace(/\D/g, '');
  const orderLink = (productName?: string) => {
    const text = productName
      ? `Halo ${site.brandName}, saya tertarik memesan: ${productName}`
      : `Halo ${site.brandName}, saya ingin bertanya mengenai produk Anda.`;
    return waPhone ? `https://wa.me/${waPhone}?text=${encodeURIComponent(text)}` : '#kontak';
  };

  return (
    <div className="min-h-screen bg-white text-[#0F1F18]" style={{ fontFamily: site.fontFamily || 'Plus Jakarta Sans, sans-serif' }}>
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#EEF2F0]">
        <div className="max-w-5xl mx-auto px-5 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {site.logoUrl && isSafeUrl(site.logoUrl) ? (
              <img src={site.logoUrl} alt={site.brandName} className="w-9 h-9 rounded-lg object-cover border border-[#DCE3DF]" referrerPolicy="no-referrer" />
            ) : (
              <div className="w-9 h-9 rounded-lg text-white flex items-center justify-center font-bold" style={{ backgroundColor: primary }}>
                {site.brandName.slice(0, 1).toUpperCase()}
              </div>
            )}
            <span className="font-bold text-base truncate">{site.brandName}</span>
          </div>
          {waPhone && (
            <a
              href={orderLink()}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-white text-xs font-semibold whitespace-nowrap shrink-0"
              style={{ backgroundColor: primary }}
            >
              <MessageCircle className="w-4 h-4" />
              Hubungi WhatsApp
            </a>
          )}
        </div>
      </header>

      <section
        className="relative py-16 px-5 text-white overflow-hidden"
        style={{ backgroundColor: primary }}
      >
        {site.heroBannerUrl && isSafeUrl(site.heroBannerUrl) && (
          <>
            <img
              src={site.heroBannerUrl}
              alt={site.heroTitle || site.brandName}
              className="absolute inset-0 w-full h-full object-cover opacity-35"
              referrerPolicy="no-referrer"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/30 to-black/20" />
          </>
        )}
        <div className="relative max-w-5xl mx-auto">
          {site.tagline && <p className="text-sm font-medium text-white/85 mb-2">{site.tagline}</p>}
          <h1 className="text-3xl sm:text-5xl font-extrabold leading-tight max-w-2xl">
            {site.heroTitle || site.brandName}
          </h1>
          {site.heroSubtitle && (
            <p className="mt-4 text-base text-white/90 max-w-xl leading-relaxed">{site.heroSubtitle}</p>
          )}
          <div className="mt-7 flex flex-wrap gap-3">
            {site.showCatalog !== false && (
              <a
                href="#katalog"
                className="px-5 py-2.5 rounded-xl bg-white text-[#0F1F18] text-sm font-semibold"
              >
                Lihat Katalog
              </a>
            )}
            {waPhone && (
              <a
                href={orderLink()}
                target="_blank"
                rel="noopener noreferrer"
                className="px-5 py-2.5 rounded-xl bg-white/15 border border-white/25 text-white text-sm font-semibold"
              >
                Pesan via WhatsApp
              </a>
            )}
          </div>
        </div>
      </section>

      {site.showCatalog !== false && (
        <section id="katalog" className="max-w-5xl mx-auto px-5 py-14">
          <h2 className="text-2xl font-bold text-[#0F1F18] mb-6">Katalog Produk</h2>
          {!site.publicCatalog || site.publicCatalog.length === 0 ? (
            <div className="rounded-xl border border-[#DCE3DF] bg-[#F6F8F7] p-8 text-center text-sm text-[#4A5D54]">
              Belum ada produk yang ditampilkan pada katalog.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {site.publicCatalog.map((item) => (
                <div key={item.id} className="rounded-xl border border-[#DCE3DF] bg-white overflow-hidden flex flex-col">
                  <div className="aspect-square bg-[#F6F8F7] flex items-center justify-center overflow-hidden">
                    {item.imageUrl && isSafeUrl(item.imageUrl) ? (
                      <img src={item.imageUrl} alt={item.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    ) : (
                      <ShoppingBag className="w-8 h-8 text-[#9DB0A5]" />
                    )}
                  </div>
                  <div className="p-3.5 flex flex-col flex-1">
                    {item.categoryName && <p className="text-[11px] text-[#7B8E85] truncate">{item.categoryName}</p>}
                    <h3 className="text-sm font-semibold text-[#0F1F18] mt-0.5 line-clamp-2">{item.name}</h3>
                    <p className="mt-auto pt-2 text-sm font-bold font-mono tabular-nums" style={{ color: primary }}>
                      {formatRupiah(item.sellPrice)}
                    </p>
                    <p className="text-[11px] text-[#4A5D54] mt-0.5">
                      {item.inStock ? 'Tersedia' : 'Stok habis'}
                    </p>
                    {waPhone && item.inStock && (
                      <a
                        href={orderLink(item.name)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2.5 text-center py-1.5 rounded-lg text-white text-xs font-semibold"
                        style={{ backgroundColor: primary }}
                      >
                        Pesan
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <section id="kontak" className="bg-[#F6F8F7] border-t border-[#EEF2F0] py-14 px-5">
        <div className="max-w-5xl mx-auto grid md:grid-cols-2 gap-8">
          <div>
            <h2 className="text-xl font-bold text-[#0F1F18]">{site.aboutTitle || 'Tentang Kami'}</h2>
            <p className="mt-2 text-sm text-[#4A5D54] leading-relaxed whitespace-pre-line">
              {site.aboutText || `Selamat datang di ${site.brandName}.`}
            </p>
          </div>
          <div className="space-y-3 text-sm text-[#4A5D54]">
            {site.address && (
              <div className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 shrink-0 mt-0.5" style={{ color: primary }} />
                <span>{site.address}</span>
              </div>
            )}
            {site.operatingHours && (
              <div className="flex items-start gap-2.5">
                <Clock className="w-4 h-4 shrink-0 mt-0.5" style={{ color: primary }} />
                <span>{site.operatingHours}</span>
              </div>
            )}
            {site.socialInstagram && (
              <p className="text-xs font-medium text-[#0F1F18]">Instagram: {site.socialInstagram}</p>
            )}
          </div>
        </div>
      </section>

      <footer className="py-6 px-5 text-center text-xs text-[#7B8E85] border-t border-[#EEF2F0]">
        Dibuat dengan{' '}
        <button type="button" onClick={onBackHome} className="font-semibold text-[#0D4A35] hover:underline cursor-pointer">
          SOULERA
        </button>
      </footer>
    </div>
  );
};
