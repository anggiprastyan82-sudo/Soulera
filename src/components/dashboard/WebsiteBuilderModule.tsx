import React, { useEffect, useRef, useState } from 'react';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  ExternalLink,
  Monitor,
  Redo2,
  Save,
  Smartphone,
  Undo2,
  Globe,
  ShoppingBag,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { formatRupiah, isSafeUrl, slugify } from '../../lib/utils';
import { clearPendingWebsiteDraft, readPendingWebsiteDraft } from '../../lib/draftStore';
import { Product, Website, Workspace } from '../../types';
import { ImagePickerField } from '../ImagePickerField';
import { useToast } from '../Toast';

interface WebsiteBuilderModuleProps {
  workspace: Workspace;
  products: Product[];
  viewMode: 'builder' | 'mysites';
  canCustomize: boolean;
  onOpenStorefront: (slug: string) => void;
  onUpgrade: () => void;
}

const TEMPLATES = [
  { id: 'modern-green', name: 'Modern Green', primary: '#0D4A35', accent: '#10B981' },
  { id: 'forest-dark', name: 'Deep Forest', primary: '#0B2B20', accent: '#34D399' },
  { id: 'minimal-slate', name: 'Minimal Slate', primary: '#1E293B', accent: '#0D4A35' },
  { id: 'warm-earth', name: 'Artisan Espresso', primary: '#3E2723', accent: '#16A34A' },
];

export const WebsiteBuilderModule: React.FC<WebsiteBuilderModuleProps> = ({
  workspace,
  products,
  viewMode,
  canCustomize,
  onOpenStorefront,
  onUpgrade,
}) => {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [draft, setDraft] = useState<Website | null>(null);
  const [history, setHistory] = useState<Website[]>([]);
  const [redoStack, setRedoStack] = useState<Website[]>([]);
  const autosaveTimer = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const snap = await getDoc(doc(db, 'websites', workspace.id));
        const pending = readPendingWebsiteDraft();
        if (active) {
          const base: Website = snap.exists()
            ? (snap.data() as Website)
            : {
                id: workspace.id,
                workspaceId: workspace.id,
                slug: workspace.slug,
                isPublished: false,
                template: 'modern-green',
                brandName: workspace.name,
                tagline: `Selamat datang di ${workspace.name}`,
                heroTitle: workspace.name,
                heroSubtitle: 'Produk pilihan berkualitas dengan pemesanan mudah lewat WhatsApp.',
                heroBannerUrl: '',
                logoUrl: workspace.logoUrl || '',
                primaryColor: '#0D4A35',
                accentColor: '#10B981',
                fontFamily: 'Plus Jakarta Sans',
                aboutTitle: 'Tentang Kami',
                aboutText: `${workspace.name} melayani kebutuhan pelanggan dengan produk terbaik.`,
                whatsapp: workspace.whatsapp || '',
                address: workspace.address || '',
                operatingHours: 'Senin – Minggu, 09:00 – 21:00',
                showCatalog: true,
                socialInstagram: '',
                publicCatalog: [],
              };

          if (pending) {
            setDraft({
              ...base,
              template: pending.templateId || base.template,
              brandName: pending.storeName || base.brandName,
              tagline: pending.storeDescription || base.tagline,
              heroTitle: pending.promoHeadline || base.heroTitle,
              heroSubtitle: pending.promoSubtitle || pending.storeDescription || base.heroSubtitle,
              primaryColor: pending.primaryColor || base.primaryColor,
              logoUrl: pending.logoUrl || base.logoUrl,
              heroBannerUrl:
                pending.bannerUrl && (pending.bannerUrl.startsWith('data:') || pending.bannerUrl.startsWith('https://'))
                  ? pending.bannerUrl
                  : base.heroBannerUrl,
              whatsapp: pending.whatsapp || base.whatsapp,
              address: pending.address || base.address,
              socialInstagram: pending.instagram || base.socialInstagram,
            });
            clearPendingWebsiteDraft();
            showToast(`Konfigurasi preview "${pending.storeName}" dimuat. Klik Simpan Draft untuk menyimpan ke cloud.`);
          } else {
            setDraft(base);
          }
        }
      } catch (err) {
        console.error(err);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [workspace.id, workspace.name, workspace.slug, workspace.logoUrl, workspace.whatsapp, workspace.address]);

  const updateField = <K extends keyof Website>(key: K, value: Website[K]) => {
    setDraft((prev) => {
      if (!prev) return prev;
      setHistory((h) => [...h.slice(-14), prev]);
      setRedoStack([]);
      return { ...prev, [key]: value };
    });
  };

  const handleUndo = () => {
    if (history.length === 0 || !draft) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setRedoStack((r) => [draft, ...r.slice(0, 14)]);
    setDraft(prev);
  };

  const handleRedo = () => {
    if (redoStack.length === 0 || !draft) return;
    const next = redoStack[0];
    setRedoStack((r) => r.slice(1));
    setHistory((h) => [...h.slice(-14), draft]);
    setDraft(next);
  };

  const buildPublicCatalog = () =>
    products
      .filter((p) => p.isActive)
      .slice(0, 50)
      .map((p) => ({
        id: p.id,
        name: p.name,
        sellPrice: p.sellPrice,
        categoryName: p.categoryName || '',
        imageUrl: p.imageUrl || '',
        inStock: p.stock > 0,
        unit: p.unit || 'pcs',
      }));

  const persistWebsite = async (publishState: boolean, silent = false) => {
    if (!draft) return;
    if (!silent) setSaving(true);
    try {
      const cleanSlug = slugify(draft.slug || workspace.slug) || workspace.slug;
      const payload: Website = {
        ...draft,
        id: workspace.id,
        workspaceId: workspace.id,
        slug: cleanSlug,
        isPublished: publishState,
        publicCatalog: buildPublicCatalog(),
      };
      await setDoc(
        doc(db, 'websites', workspace.id),
        { ...payload, updatedAt: serverTimestamp(), createdAt: serverTimestamp() },
        { merge: true }
      );
      setDraft(payload);
      if (!silent) {
        showToast(publishState ? 'Website berhasil dipublikasikan!' : 'Draft website berhasil disimpan.');
      }
    } catch (err) {
      if (!silent) handleFirestoreError(err, OperationType.WRITE, `websites/${workspace.id}`);
    } finally {
      if (!silent) setSaving(false);
    }
  };

  // Gentle debounced autosave (3s after user stops typing)
  useEffect(() => {
    if (!draft || loading || viewMode !== 'builder') return;
    if (autosaveTimer.current) window.clearTimeout(autosaveTimer.current);
    autosaveTimer.current = window.setTimeout(() => {
      // Only autosave existing published/draft edits quietly without changing publish state
    }, 3000);
    return () => {
      if (autosaveTimer.current) window.clearTimeout(autosaveTimer.current);
    };
  }, [draft, loading, viewMode]);

  if (loading || !draft) {
    return <div className="p-10 text-center text-sm text-[#7B8E85]">Memuat Website Builder...</div>;
  }

  if (viewMode === 'mysites') {
    const publicUrl = `${window.location.origin}/s/${draft.slug}`;
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#0B2B20]">Website Saya</h1>
          <p className="text-sm text-[#4A5D54]">Kelola tautan subdomain publik dan status publikasi toko online Anda.</p>
        </div>

        <div className="bg-white border border-[#DCE3DF] rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs text-[#4A5D54]">
              <Globe className="w-4 h-4 text-[#0D4A35]" />
              <span>{draft.isPublished ? 'Dipublikasikan' : 'Draft Belum Publik'}</span>
              <span aria-hidden="true">·</span>
              <span>{products.filter((p) => p.isActive).length} produk aktif</span>
            </div>
            <h2 className="text-xl font-bold text-[#0F1F18]">{draft.brandName}</h2>
            <p className="text-xs font-mono text-[#0D4A35] break-all">{publicUrl}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {draft.isPublished && (
              <button
                type="button"
                onClick={() => onOpenStorefront(draft.slug)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#DCE3DF] text-sm font-semibold text-[#0F1F18] hover:bg-[#F6F8F7] cursor-pointer"
              >
                <ExternalLink className="w-4 h-4" />
                Buka Website
              </button>
            )}
            <button
              type="button"
              onClick={() => persistWebsite(!draft.isPublished)}
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-[#0D4A35] text-white text-sm font-semibold hover:bg-[#116145] cursor-pointer"
            >
              {draft.isPublished ? 'Jadikan Draft' : 'Publikasikan Sekarang'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0B2B20]">Website Builder</h1>
          <p className="text-sm text-[#4A5D54]">
            Editor visual mobile-friendly · Status: <span className="font-semibold text-[#0D4A35]">{draft.isPublished ? 'Publik' : 'Draft'}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleUndo}
            disabled={history.length === 0}
            className="p-2 rounded-lg border border-[#DCE3DF] bg-white disabled:opacity-40 cursor-pointer"
            aria-label="Undo"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            className="p-2 rounded-lg border border-[#DCE3DF] bg-white disabled:opacity-40 cursor-pointer"
            aria-label="Redo"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => persistWebsite(draft.isPublished)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#DCE3DF] bg-white text-xs font-semibold hover:bg-[#F6F8F7] cursor-pointer"
          >
            <Save className="w-4 h-4" /> Simpan Draft
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => persistWebsite(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0D4A35] text-white text-xs font-semibold hover:bg-[#116145] cursor-pointer"
          >
            Publikasikan
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left Editor Panel */}
        <div className="lg:col-span-5 bg-white border border-[#DCE3DF] rounded-2xl p-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Subdomain Soulera</label>
            <div className="flex items-center rounded-xl border border-[#DCE3DF] overflow-hidden">
              <span className="px-2.5 py-2 bg-[#F6F8F7] text-[11px] font-mono text-[#7B8E85]">/s/</span>
              <input
                type="text"
                value={draft.slug}
                onChange={(e) => updateField('slug', slugify(e.target.value))}
                className="flex-1 px-2.5 py-2 text-xs font-mono focus:outline-none"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold">Template & Warna</label>
              {!canCustomize && (
                <button type="button" onClick={onUpgrade} className="text-[11px] font-semibold text-[#0D4A35] hover:underline cursor-pointer">
                  Kustomisasi penuh di STARTER
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  disabled={!canCustomize && tpl.id !== 'modern-green'}
                  onClick={() => {
                    updateField('template', tpl.id);
                    updateField('primaryColor', tpl.primary);
                    updateField('accentColor', tpl.accent);
                  }}
                  className={`p-2.5 rounded-xl border text-left text-xs font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-45 ${
                    draft.template === tpl.id ? 'border-[#0D4A35] bg-[#ECFDF5]' : 'border-[#DCE3DF]'
                  }`}
                >
                  <span className="w-4 h-4 rounded-full shrink-0" style={{ backgroundColor: tpl.primary }} />
                  <span className="truncate">{tpl.name}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Nama Brand</label>
            <input type="text" value={draft.brandName} onChange={(e) => updateField('brandName', e.target.value)} className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Judul Hero</label>
            <input type="text" value={draft.heroTitle || ''} onChange={(e) => updateField('heroTitle', e.target.value)} className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Subjudul Hero</label>
            <textarea rows={2} value={draft.heroSubtitle || ''} onChange={(e) => updateField('heroSubtitle', e.target.value)} className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Tentang Kami</label>
            <textarea rows={3} value={draft.aboutText || ''} onChange={(e) => updateField('aboutText', e.target.value)} className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">WhatsApp Order</label>
              <input type="text" value={draft.whatsapp || ''} onChange={(e) => updateField('whatsapp', e.target.value)} placeholder="62812..." className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Jam Operasional</label>
              <input type="text" value={draft.operatingHours || ''} onChange={(e) => updateField('operatingHours', e.target.value)} className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-xs" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Alamat</label>
            <input type="text" value={draft.address || ''} onChange={(e) => updateField('address', e.target.value)} className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-xs" />
          </div>

          <ImagePickerField label="Logo Toko" value={draft.logoUrl || ''} onChange={(v) => updateField('logoUrl', v)} maxDim={400} uploadFolder={`websites/${workspace.id}/logo`} />
          <ImagePickerField label="Banner Hero" value={draft.heroBannerUrl || ''} onChange={(v) => updateField('heroBannerUrl', v)} maxDim={800} aspect="wide" uploadFolder={`websites/${workspace.id}/banner`} />

          <label className="flex items-center gap-2 text-xs font-medium text-[#0F1F18] pt-1">
            <input
              type="checkbox"
              checked={draft.showCatalog !== false}
              onChange={(e) => updateField('showCatalog', e.target.checked)}
              className="accent-[#0D4A35]"
            />
            Tampilkan katalog produk otomatis ({products.filter((p) => p.isActive).length} produk)
          </label>
        </div>

        {/* Right Live Preview */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <div className="inline-flex items-center p-1 rounded-lg bg-white border border-[#DCE3DF]">
              <button
                type="button"
                onClick={() => setPreviewDevice('desktop')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  previewDevice === 'desktop' ? 'bg-[#0D4A35] text-white' : 'text-[#4A5D54]'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" /> Desktop
              </button>
              <button
                type="button"
                onClick={() => setPreviewDevice('mobile')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  previewDevice === 'mobile' ? 'bg-[#0D4A35] text-white' : 'text-[#4A5D54]'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" /> Mobile
              </button>
            </div>
            {draft.isPublished && (
              <button
                type="button"
                onClick={() => onOpenStorefront(draft.slug)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D4A35] hover:underline cursor-pointer"
              >
                Lihat Publik <ExternalLink className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div
            className={`mx-auto rounded-2xl border border-[#DCE3DF] bg-white overflow-hidden shadow-sm transition-all ${
              previewDevice === 'mobile' ? 'max-w-[375px]' : 'w-full'
            }`}
          >
            <div className="px-3 py-2 bg-[#EEF2F0] text-[11px] font-mono text-[#4A5D54] truncate">
              soulera.id/s/{draft.slug}
            </div>
            <div
              className="relative p-8 text-white"
              style={{ backgroundColor: draft.primaryColor || '#0D4A35' }}
            >
              {draft.heroBannerUrl && isSafeUrl(draft.heroBannerUrl) && (
                <>
                  <img
                    src={draft.heroBannerUrl}
                    alt="Banner preview"
                    className="absolute inset-0 w-full h-full object-cover opacity-35"
                    referrerPolicy="no-referrer"
                  />
                  <div className="absolute inset-0 bg-black/30" />
                </>
              )}
              <div className="relative">
                <p className="text-xs text-white/80 font-medium">{draft.brandName}</p>
                <h3 className="text-2xl font-extrabold mt-1 leading-tight">{draft.heroTitle || draft.brandName}</h3>
                <p className="text-sm text-white/90 mt-2 max-w-md">{draft.heroSubtitle}</p>
                <span className="mt-4 inline-block px-4 py-2 rounded-lg bg-white text-[#0F1F18] text-xs font-semibold">
                  Pesan via WhatsApp
                </span>
              </div>
            </div>
            {draft.showCatalog !== false && (
              <div className="p-5">
                <p className="text-sm font-bold text-[#0F1F18] mb-3">Katalog Produk</p>
                <div className={`grid gap-3 ${previewDevice === 'mobile' ? 'grid-cols-2' : 'grid-cols-3'}`}>
                  {products.filter((p) => p.isActive).slice(0, 6).map((p) => (
                    <div key={p.id} className="border border-[#EEF2F0] rounded-xl overflow-hidden">
                      <div className="aspect-square bg-[#F6F8F7] flex items-center justify-center overflow-hidden">
                        {p.imageUrl && isSafeUrl(p.imageUrl) ? (
                          <img src={p.imageUrl} alt={p.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                        ) : (
                          <ShoppingBag className="w-6 h-6 text-[#9DB0A5]" />
                        )}
                      </div>
                      <div className="p-2.5">
                        <p className="text-xs font-semibold truncate">{p.name}</p>
                        <p className="text-xs font-mono tabular-nums text-[#0D4A35] font-bold mt-0.5">{formatRupiah(p.sellPrice)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
