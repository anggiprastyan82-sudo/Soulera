import React, { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  Archive,
  Check,
  Edit2,
  Eye,
  History,
  Plus,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { formatDateID, formatRupiah, makeId, slugify } from '../../lib/utils';
import { AuditLog, PlanStatus, SubscriptionFeature, SubscriptionPlan } from '../../types';
import { Modal } from '../Modal';
import { useToast } from '../Toast';

export const PackageManagement: React.FC = () => {
  const { firebaseUser, plans, features, refreshPlans, bootstrapDefaultCatalog } = useAuth();
  const { showToast } = useToast();

  const [subTab, setSubTab] = useState<'plans' | 'features' | 'history'>('plans');
  const [historyLogs, setHistoryLogs] = useState<AuditLog[]>([]);
  const [seeding, setSeeding] = useState(false);

  // Plan editor state
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<SubscriptionPlan | null>(null);
  const [pName, setPName] = useState('');
  const [pSlug, setPSlug] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pMonthly, setPMonthly] = useState(0);
  const [pYearly, setPYearly] = useState(0);
  const [pPromoPrice, setPPromoPrice] = useState(0);
  const [pPromoLabel, setPPromoLabel] = useState('');
  const [pPromoActive, setPPromoActive] = useState(false);
  const [pColor, setPColor] = useState('#0D4A35');
  const [pBadge, setPBadge] = useState('');
  const [pRecommended, setPRecommended] = useState(false);
  const [pShowLanding, setPShowLanding] = useState(true);
  const [pSortOrder, setPSortOrder] = useState(1);
  const [pStatus, setPStatus] = useState<PlanStatus>('active');
  const [pFeatureIds, setPFeatureIds] = useState<string[]>([]);
  const [pMaxStaff, setPMaxStaff] = useState(1);
  const [pMaxOutlets, setPMaxOutlets] = useState(1);
  const [pMaxBranches, setPMaxBranches] = useState(1);
  const [pMaxWebsites, setPMaxWebsites] = useState(1);
  const [saving, setSaving] = useState(false);

  // Feature manager state
  const [featModalOpen, setFeatModalOpen] = useState(false);
  const [editingFeat, setEditingFeat] = useState<SubscriptionFeature | null>(null);
  const [fKey, setFKey] = useState('');
  const [fLabel, setFLabel] = useState('');
  const [fDesc, setFDesc] = useState('');
  const [fCategory, setFCategory] = useState('POS');
  const [fSort, setFSort] = useState(1);
  const [fActive, setFActive] = useState(true);

  const loadHistory = async () => {
    try {
      const snap = await getDocs(query(collection(db, 'package_history'), limit(50)));
      const rows = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) }))
        .sort((a, b) => (String(b.createdAt || '') > String(a.createdAt || '') ? 1 : -1));
      setHistoryLogs(rows);
    } catch (err) {
      console.error('Failed loading package history:', err);
    }
  };

  useEffect(() => {
    if (subTab === 'history') loadHistory();
  }, [subTab]);

  const openNewPlan = () => {
    setEditingPlan(null);
    setPName('');
    setPSlug('');
    setPDesc('');
    setPMonthly(0);
    setPYearly(0);
    setPPromoPrice(0);
    setPPromoLabel('');
    setPPromoActive(false);
    setPColor('#0D4A35');
    setPBadge('');
    setPRecommended(false);
    setPShowLanding(true);
    setPSortOrder(plans.length + 1);
    setPStatus('draft');
    setPFeatureIds(['feat_pos_basic', 'feat_website_builder', 'feat_unlimited_products', 'feat_basic_stock', 'feat_basic_reports']);
    setPMaxStaff(1);
    setPMaxOutlets(1);
    setPMaxBranches(1);
    setPMaxWebsites(1);
    setPlanModalOpen(true);
  };

  const openEditPlan = (plan: SubscriptionPlan) => {
    setEditingPlan(plan);
    setPName(plan.name);
    setPSlug(plan.slug);
    setPDesc(plan.description || '');
    setPMonthly(plan.monthlyPrice);
    setPYearly(plan.yearlyPrice);
    setPPromoPrice(plan.promoPrice || 0);
    setPPromoLabel(plan.promoLabel || '');
    setPPromoActive(!!plan.promoActive);
    setPColor(plan.color || '#0D4A35');
    setPBadge(plan.badge || '');
    setPRecommended(!!plan.isRecommended);
    setPShowLanding(plan.showOnLanding);
    setPSortOrder(plan.sortOrder);
    setPStatus(plan.status);
    setPFeatureIds(plan.featureIds || []);
    setPMaxStaff(plan.limits?.maxStaff ?? 1);
    setPMaxOutlets(plan.limits?.maxOutlets ?? 1);
    setPMaxBranches(plan.limits?.maxBranches ?? 1);
    setPMaxWebsites(plan.limits?.maxWebsites ?? 1);
    setPlanModalOpen(true);
  };

  const toggleFeatureId = (fid: string) => {
    setPFeatureIds((prev) =>
      prev.includes(fid) ? prev.filter((id) => id !== fid) : [...prev, fid]
    );
  };

  const recordHistory = async (action: string, targetId: string, summary: string, beforeData?: Record<string, unknown>, afterData?: Record<string, unknown>) => {
    if (!firebaseUser) return;
    const id = makeId('phist');
    await setDoc(doc(db, 'package_history', id), {
      id,
      actorId: firebaseUser.uid,
      actorEmail: firebaseUser.email || '',
      action,
      targetType: 'subscription_plan',
      targetId,
      summary,
      beforeData: beforeData || {},
      afterData: afterData || {},
      createdAt: serverTimestamp(),
    });
  };

  const savePlan = async (overrideStatus?: PlanStatus) => {
    if (!pName.trim()) {
      showToast('Nama paket wajib diisi.', 'error');
      return;
    }
    setSaving(true);
    const cleanSlug = slugify(pSlug || pName) || `plan-${Date.now()}`;
    const id = editingPlan ? editingPlan.id : cleanSlug;
    const finalStatus = overrideStatus || pStatus;

    const payload = {
      id,
      name: pName.trim(),
      slug: cleanSlug,
      description: pDesc.trim(),
      monthlyPrice: Math.max(0, pMonthly),
      yearlyPrice: Math.max(0, pYearly),
      promoPrice: Math.max(0, pPromoPrice),
      promoLabel: pPromoLabel.trim(),
      promoActive: pPromoActive,
      color: pColor,
      badge: pBadge.trim(),
      isRecommended: pRecommended,
      showOnLanding: pShowLanding,
      sortOrder: Math.max(0, pSortOrder),
      status: finalStatus,
      featureIds: pFeatureIds,
      limits: {
        maxStaff: Math.max(1, pMaxStaff),
        maxOutlets: Math.max(1, pMaxOutlets),
        maxBranches: Math.max(1, pMaxBranches),
        maxWebsites: Math.max(1, pMaxWebsites),
        productsUnlimited: true,
        categoriesUnlimited: true,
        variantsUnlimited: true,
      },
      updatedAt: serverTimestamp(),
    };

    try {
      if (editingPlan) {
        await updateDoc(doc(db, 'subscription_plans', id), payload);
        await recordHistory(
          'UPDATE_PLAN',
          id,
          `Memperbarui paket ${payload.name} (${formatRupiah(payload.monthlyPrice)}/bln, status: ${finalStatus})`,
          { name: editingPlan.name, monthlyPrice: editingPlan.monthlyPrice, yearlyPrice: editingPlan.yearlyPrice, status: editingPlan.status },
          { name: payload.name, monthlyPrice: payload.monthlyPrice, yearlyPrice: payload.yearlyPrice, status: payload.status }
        );
        showToast(`Paket ${payload.name} berhasil diperbarui.`);
      } else {
        await setDoc(doc(db, 'subscription_plans', id), {
          ...payload,
          createdAt: serverTimestamp(),
        });
        await recordHistory(
          'CREATE_PLAN',
          id,
          `Membuat paket baru ${payload.name} (${formatRupiah(payload.monthlyPrice)}/bln)`,
          {},
          { name: payload.name, monthlyPrice: payload.monthlyPrice, status: payload.status }
        );
        showToast(`Paket ${payload.name} berhasil dibuat.`);
      }
      setPlanModalOpen(false);
      await refreshPlans();
      if (subTab === 'history') await loadHistory();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `subscription_plans/${id}`);
    } finally {
      setSaving(false);
    }
  };

  const archivePlan = async (plan: SubscriptionPlan) => {
    try {
      await updateDoc(doc(db, 'subscription_plans', plan.id), {
        status: 'archived',
        showOnLanding: false,
        updatedAt: serverTimestamp(),
      });
      await recordHistory('ARCHIVE_PLAN', plan.id, `Mengarsipkan paket ${plan.name} (riwayat pelanggan tetap aman).`);
      showToast(`Paket ${plan.name} diarsipkan.`);
      await refreshPlans();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `subscription_plans/${plan.id}`);
    }
  };

  const saveFeature = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fLabel.trim() || !fKey.trim()) return;
    setSaving(true);
    const cleanKey = fKey.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
    const id = editingFeat ? editingFeat.id : `feat_${cleanKey}`;
    try {
      await setDoc(
        doc(db, 'subscription_features', id),
        {
          id,
          key: cleanKey,
          label: fLabel.trim(),
          description: fDesc.trim(),
          category: fCategory.trim(),
          sortOrder: fSort,
          isActive: fActive,
          updatedAt: serverTimestamp(),
          ...(editingFeat ? {} : { createdAt: serverTimestamp() }),
        },
        { merge: true }
      );
      showToast('Katalog fitur diperbarui.');
      setFeatModalOpen(false);
      await refreshPlans();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `subscription_features/${id}`);
    } finally {
      setSaving(false);
    }
  };

  const deleteFeature = async (feat: SubscriptionFeature) => {
    try {
      await deleteDoc(doc(db, 'subscription_features', feat.id));
      showToast(`Fitur "${feat.label}" dihapus dari katalog.`);
      await refreshPlans();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `subscription_features/${feat.id}`);
    }
  };

  const handleSeedDefaults = async () => {
    setSeeding(true);
    try {
      await bootstrapDefaultCatalog();
      showToast('Paket default (FREE, STARTER, PRO, BUSINESS) & 18 fitur berhasil diinisialisasi ke Firestore.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal inisialisasi paket.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0B2B20]">Package Management</h1>
          <p className="text-sm text-[#4A5D54]">
            Kelola seluruh paket langganan, harga, promo, fitur, dan batas staf/outlet tanpa mengubah kode.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {plans.length === 0 && (
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeedDefaults}
              className="px-4 py-2 rounded-xl border border-[#0D4A35] text-[#0D4A35] text-xs font-semibold hover:bg-[#ECFDF5] cursor-pointer"
            >
              {seeding ? 'Menginisialisasi...' : 'Inisialisasi Paket Default'}
            </button>
          )}
          <button
            type="button"
            onClick={openNewPlan}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0D4A35] text-white text-xs font-semibold hover:bg-[#116145] cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Buat Paket Baru
          </button>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="inline-flex items-center p-1 rounded-xl bg-white border border-[#DCE3DF]">
        {[
          { id: 'plans', label: 'Daftar Paket' },
          { id: 'features', label: 'Feature Manager' },
          { id: 'history', label: 'Riwayat Perubahan' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id as 'plans' | 'features' | 'history')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
              subTab === t.id ? 'bg-[#0D4A35] text-white' : 'text-[#4A5D54] hover:text-[#0F1F18]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === 'plans' && (
        <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-5">
          {plans.length === 0 ? (
            <div className="md:col-span-2 xl:col-span-4 bg-white border border-[#DCE3DF] rounded-2xl p-10 text-center space-y-3">
              <p className="text-sm text-[#4A5D54]">Belum ada paket di database Firestore.</p>
              <button
                type="button"
                disabled={seeding}
                onClick={handleSeedDefaults}
                className="px-5 py-2.5 rounded-xl bg-[#0D4A35] text-white text-sm font-semibold cursor-pointer"
              >
                {seeding ? 'Menginisialisasi...' : 'Buat 4 Paket Default (FREE, STARTER, PRO, BUSINESS)'}
              </button>
            </div>
          ) : (
            plans.map((plan) => (
              <div key={plan.id} className="bg-white border border-[#DCE3DF] rounded-2xl p-5 flex flex-col">
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="font-bold text-[#0D4A35]">{plan.name}</span>
                  <span className="uppercase text-[11px] font-semibold text-[#7B8E85]">{plan.status}</span>
                </div>
                <p className="text-2xl font-extrabold font-mono tabular-nums text-[#0B2B20]">
                  {formatRupiah(plan.monthlyPrice)}
                  <span className="text-xs font-normal text-[#7B8E85]">/bln</span>
                </p>
                <p className="text-xs font-mono tabular-nums text-[#4A5D54]">
                  {formatRupiah(plan.yearlyPrice)}/thn
                </p>
                {plan.promoActive && plan.promoPrice ? (
                  <p className="text-xs text-[#16A34A] font-semibold mt-1">
                    Promo aktif: {formatRupiah(plan.promoPrice)} {plan.promoLabel ? `(${plan.promoLabel})` : ''}
                  </p>
                ) : null}
                <p className="mt-2 text-xs text-[#4A5D54] flex-1">{plan.description}</p>
                <div className="mt-3 pt-3 border-t border-[#EEF2F0] text-[11px] text-[#4A5D54] space-y-1">
                  <p>Staf: {plan.limits?.maxStaff ?? 1} · Outlet: {plan.limits?.maxOutlets ?? 1} · Web: {plan.limits?.maxWebsites ?? 1}</p>
                  <p>Fitur aktif: {plan.featureIds?.length ?? 0} · Landing: {plan.showOnLanding ? 'Tampil' : 'Tersembunyi'}</p>
                </div>
                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={() => openEditPlan(plan)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#0D4A35] text-white text-xs font-semibold hover:bg-[#116145] cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5" /> Edit
                  </button>
                  {plan.status !== 'archived' && (
                    <button
                      type="button"
                      onClick={() => archivePlan(plan)}
                      className="px-3 py-2 rounded-lg border border-[#DCE3DF] text-[#4A5D54] hover:bg-[#F6F8F7] cursor-pointer"
                      aria-label="Arsipkan paket"
                    >
                      <Archive className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {subTab === 'features' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setEditingFeat(null);
                setFKey('');
                setFLabel('');
                setFDesc('');
                setFCategory('POS');
                setFSort(features.length + 1);
                setFActive(true);
                setFeatModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0D4A35] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Tambah Fitur Baru
            </button>
          </div>
          <div className="bg-white border border-[#DCE3DF] rounded-2xl overflow-hidden">
            <div className="divide-y divide-[#EEF2F0]">
              {features.map((feat) => (
                <div key={feat.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0F1F18]">
                      {feat.label}{' '}
                      <span className="text-xs font-mono font-normal text-[#7B8E85]">· {feat.key}</span>
                    </p>
                    <p className="text-xs text-[#4A5D54]">
                      {feat.category || 'Umum'} · {feat.isActive ? 'Aktif' : 'Nonaktif'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingFeat(feat);
                        setFKey(feat.key);
                        setFLabel(feat.label);
                        setFDesc(feat.description || '');
                        setFCategory(feat.category || 'POS');
                        setFSort(feat.sortOrder);
                        setFActive(feat.isActive);
                        setFeatModalOpen(true);
                      }}
                      className="p-1.5 rounded-lg text-[#4A5D54] hover:bg-[#EEF2F0] cursor-pointer"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteFeature(feat)}
                      className="p-1.5 rounded-lg text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {subTab === 'history' && (
        <div className="bg-white border border-[#DCE3DF] rounded-2xl overflow-hidden">
          {historyLogs.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#7B8E85] flex flex-col items-center gap-2">
              <History className="w-6 h-6" />
              Belum ada riwayat perubahan paket.
            </div>
          ) : (
            <div className="divide-y divide-[#EEF2F0]">
              {historyLogs.map((h) => (
                <div key={h.id} className="px-5 py-3.5 text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-[#0F1F18]">{h.summary}</p>
                    <p className="text-xs text-[#7B8E85]">{h.actorEmail} · {h.action}</p>
                  </div>
                  <span className="text-xs text-[#4A5D54] shrink-0">{formatDateID(h.createdAt, true)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Plan Editor Modal */}
      <Modal
        open={planModalOpen}
        onClose={() => setPlanModalOpen(false)}
        title={editingPlan ? `Edit Paket ${editingPlan.name}` : 'Buat Paket Langganan Baru'}
        maxWidth="max-w-3xl"
      >
        <div className="space-y-5">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Nama Paket *</label>
              <input type="text" value={pName} onChange={(e) => setPName(e.target.value)} className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Slug Paket</label>
              <input type="text" value={pSlug} onChange={(e) => setPSlug(slugify(e.target.value))} placeholder="otomatis dari nama" className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm font-mono" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Deskripsi</label>
              <textarea rows={2} value={pDesc} onChange={(e) => setPDesc(e.target.value)} className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm" />
            </div>
          </div>

          {/* Pricing Manager */}
          <div className="p-4 rounded-xl bg-[#F6F8F7] border border-[#EEF2F0] space-y-3">
            <h4 className="text-xs font-bold text-[#0F1F18]">Pricing & Promo Manager</h4>
            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium mb-1">Harga Bulanan (Rp)</label>
                <input type="number" min={0} value={pMonthly} onChange={(e) => setPMonthly(Number(e.target.value) || 0)} className="w-full rounded-lg border border-[#DCE3DF] bg-white px-3 py-1.5 text-sm font-mono tabular-nums" />
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">Harga Tahunan (Rp)</label>
                <input type="number" min={0} value={pYearly} onChange={(e) => setPYearly(Number(e.target.value) || 0)} className="w-full rounded-lg border border-[#DCE3DF] bg-white px-3 py-1.5 text-sm font-mono tabular-nums" />
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">Harga Promo (Rp)</label>
                <input type="number" min={0} value={pPromoPrice} onChange={(e) => setPPromoPrice(Number(e.target.value) || 0)} className="w-full rounded-lg border border-[#DCE3DF] bg-white px-3 py-1.5 text-sm font-mono tabular-nums" />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 text-xs font-medium">
                <input type="checkbox" checked={pPromoActive} onChange={(e) => setPPromoActive(e.target.checked)} className="accent-[#0D4A35]" />
                Aktifkan Promo Bulanan
              </label>
              <input type="text" value={pPromoLabel} onChange={(e) => setPPromoLabel(e.target.value)} placeholder="Label promo (mis: Diskon Peluncuran)" className="rounded-lg border border-[#DCE3DF] bg-white px-3 py-1 text-xs flex-1 min-w-[180px]" />
            </div>
          </div>

          {/* Limit Manager */}
          <div className="p-4 rounded-xl bg-[#F6F8F7] border border-[#EEF2F0] space-y-3">
            <h4 className="text-xs font-bold text-[#0F1F18]">Limit Manager (Produk, Kategori & Varian Selalu Unlimited)</h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] mb-1">Maks. Staf</label>
                <input type="number" min={1} value={pMaxStaff} onChange={(e) => setPMaxStaff(Number(e.target.value) || 1)} className="w-full rounded-lg border border-[#DCE3DF] bg-white px-2.5 py-1.5 text-sm font-mono" />
              </div>
              <div>
                <label className="block text-[11px] mb-1">Maks. Outlet</label>
                <input type="number" min={1} value={pMaxOutlets} onChange={(e) => setPMaxOutlets(Number(e.target.value) || 1)} className="w-full rounded-lg border border-[#DCE3DF] bg-white px-2.5 py-1.5 text-sm font-mono" />
              </div>
              <div>
                <label className="block text-[11px] mb-1">Maks. Cabang</label>
                <input type="number" min={1} value={pMaxBranches} onChange={(e) => setPMaxBranches(Number(e.target.value) || 1)} className="w-full rounded-lg border border-[#DCE3DF] bg-white px-2.5 py-1.5 text-sm font-mono" />
              </div>
              <div>
                <label className="block text-[11px] mb-1">Maks. Website</label>
                <input type="number" min={1} value={pMaxWebsites} onChange={(e) => setPMaxWebsites(Number(e.target.value) || 1)} className="w-full rounded-lg border border-[#DCE3DF] bg-white px-2.5 py-1.5 text-sm font-mono" />
              </div>
            </div>
          </div>

          {/* Display Settings */}
          <div className="grid sm:grid-cols-4 gap-3 items-center">
            <div>
              <label className="block text-[11px] font-semibold mb-1">Status</label>
              <select value={pStatus} onChange={(e) => setPStatus(e.target.value as PlanStatus)} className="w-full rounded-lg border border-[#DCE3DF] bg-white px-2.5 py-1.5 text-xs">
                <option value="draft">Draft</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="archived">Archived</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">Urutan Tampil</label>
              <input type="number" min={0} value={pSortOrder} onChange={(e) => setPSortOrder(Number(e.target.value) || 0)} className="w-full rounded-lg border border-[#DCE3DF] px-2.5 py-1.5 text-xs font-mono" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">Badge</label>
              <input type="text" value={pBadge} onChange={(e) => setPBadge(e.target.value)} placeholder="Populer" className="w-full rounded-lg border border-[#DCE3DF] px-2.5 py-1.5 text-xs" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">Warna</label>
              <input type="color" value={pColor} onChange={(e) => setPColor(e.target.value)} className="w-full h-8 rounded-lg border border-[#DCE3DF] cursor-pointer" />
            </div>
          </div>
          <div className="flex flex-wrap gap-5 text-xs font-medium">
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" checked={pRecommended} onChange={(e) => setPRecommended(e.target.checked)} className="accent-[#0D4A35]" />
              Tandai sebagai Paket Rekomendasi
            </label>
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" checked={pShowLanding} onChange={(e) => setPShowLanding(e.target.checked)} className="accent-[#0D4A35]" />
              Tampilkan di Landing Page
            </label>
          </div>

          {/* Checkbox Feature Manager */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-[#0F1F18]">Checklist Fitur Paket ({pFeatureIds.length} dipilih)</h4>
            <div className="grid sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto p-3 rounded-xl border border-[#DCE3DF] bg-[#F6F8F7]">
              {features.map((feat) => (
                <label key={feat.id} className="flex items-start gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pFeatureIds.includes(feat.id)}
                    onChange={() => toggleFeatureId(feat.id)}
                    className="mt-0.5 accent-[#0D4A35]"
                  />
                  <span className="text-[#0F1F18]">{feat.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-[#EEF2F0]">
            <button
              type="button"
              onClick={() => setPlanModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-[#DCE3DF] text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#0D4A35] text-[#0D4A35] text-xs font-semibold cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" /> Preview
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => savePlan()}
              className="px-4 py-2 rounded-xl bg-[#EEF2F0] text-[#0F1F18] text-xs font-semibold cursor-pointer"
            >
              Save
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => savePlan('active')}
              className="px-5 py-2 rounded-xl bg-[#0D4A35] text-white text-xs font-semibold hover:bg-[#116145] cursor-pointer"
            >
              Publish
            </button>
          </div>
        </div>
      </Modal>

      {/* Preview Card Modal */}
      <Modal open={previewOpen} onClose={() => setPreviewOpen(false)} title="Preview Tampilan di Landing Page" maxWidth="max-w-sm">
        <div className={`rounded-2xl p-6 border ${pRecommended ? 'bg-[#0B2B20] text-white border-[#0B2B20]' : 'bg-white text-[#0F1F18] border-[#DCE3DF]'}`}>
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="font-bold">{pName || 'NAMA PAKET'}</span>
            <span>{pBadge}</span>
          </div>
          <p className="text-3xl font-extrabold font-mono tabular-nums">
            {formatRupiah(pPromoActive && pPromoPrice > 0 ? pPromoPrice : pMonthly)}
            <span className="text-xs font-normal opacity-75">/bln</span>
          </p>
          <p className="mt-2 text-xs opacity-80">{pDesc}</p>
          <ul className="mt-4 space-y-1.5 text-xs">
            {pFeatureIds.slice(0, 6).map((fid) => (
              <li key={fid} className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-[#10B981]" />
                <span>{features.find((f) => f.id === fid)?.label || fid}</span>
              </li>
            ))}
          </ul>
        </div>
      </Modal>

      {/* Feature Editor Modal */}
      <Modal open={featModalOpen} onClose={() => setFeatModalOpen(false)} title={editingFeat ? 'Edit Fitur' : 'Tambah Fitur Baru'}>
        <form onSubmit={saveFeature} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Key Unik (huruf kecil/underscore) *</label>
            <input type="text" required value={fKey} onChange={(e) => setFKey(e.target.value)} placeholder="contoh: multi_gudang" className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm font-mono" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Label Tampilan *</label>
            <input type="text" required value={fLabel} onChange={(e) => setFLabel(e.target.value)} placeholder="Manajemen Multi Gudang" className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Kategori</label>
              <input type="text" value={fCategory} onChange={(e) => setFCategory(e.target.value)} className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Urutan</label>
              <input type="number" value={fSort} onChange={(e) => setFSort(Number(e.target.value) || 0)} className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm font-mono" />
            </div>
          </div>
          <button type="submit" disabled={saving} className="w-full py-2.5 rounded-xl bg-[#0D4A35] text-white text-sm font-semibold cursor-pointer">
            Simpan Fitur
          </button>
        </form>
      </Modal>
    </div>
  );
};
