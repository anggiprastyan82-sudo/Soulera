import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Bell,
  Building2,
  Check,
  Copy,
  CreditCard,
  QrCode,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { copyToClipboard, formatDateID, formatRupiah, isSafeUrl, makeId, makePaymentCode } from '../../lib/utils';
import { calculatePlanPrice } from '../../services/paymentGateway';
import {
  AppNotification,
  BankAccountRecord,
  BillingPeriod,
  Invoice,
  PackageSnapshot,
  PaymentRecord,
  PaymentSettingsV2,
  PaymentStatus,
  SubscriptionPlan,
} from '../../types';
import { ImagePickerField } from '../ImagePickerField';
import { Modal } from '../Modal';
import { useToast } from '../Toast';

interface SubscriptionModuleProps {
  mode: 'subscription' | 'invoices';
}

const PAYMENT_STATUS_STYLE: Record<PaymentStatus, { label: string; cls: string }> = {
  PENDING: { label: 'PENDING — Menunggu Verifikasi', cls: 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]' },
  VERIFIED: { label: 'VERIFIED — Aktif', cls: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]' },
  REJECTED: { label: 'REJECTED — Ditolak', cls: 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]' },
  EXPIRED: { label: 'EXPIRED — Kedaluwarsa', cls: 'bg-[#F3F4F6] text-[#4B5563] border-[#E5E7EB]' },
};

export const SubscriptionModule: React.FC<SubscriptionModuleProps> = ({ mode }) => {
  const { firebaseUser, profile, workspace, plans, features, activeSubscription, refreshUserData } = useAuth();
  const { showToast } = useToast();

  const [period, setPeriod] = useState<BillingPeriod>('monthly');
  const [loading, setLoading] = useState(true);
  const [paySettings, setPaySettings] = useState<PaymentSettingsV2 | null>(null);
  const [activeBanks, setActiveBanks] = useState<BankAccountRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [legacyInvoices, setLegacyInvoices] = useState<Invoice[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  // Checkout Modal State
  const [checkoutPlan, setCheckoutPlan] = useState<SubscriptionPlan | null>(null);
  const [checkoutPeriod, setCheckoutPeriod] = useState<BillingPeriod>('monthly');
  const [payMethod, setPayMethod] = useState<'qris' | 'bank_transfer'>('qris');
  const [selectedBankId, setSelectedBankId] = useState('');
  const [proofUrl, setProofUrl] = useState('');
  const [transferReference, setTransferReference] = useState('');
  const [resubmittedFrom, setResubmittedFrom] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);

  // Payment detail modal
  const [detailPayment, setDetailPayment] = useState<PaymentRecord | null>(null);

  const loadData = useCallback(async () => {
    if (!firebaseUser) return;
    setLoading(true);
    try {
      const [settingSnap, bankSnap, paySnap, invSnap, notifSnap] = await Promise.all([
        getDoc(doc(db, 'payment_settings', 'default')),
        getDocs(query(collection(db, 'bank_accounts'), where('is_active', '==', true), limit(50))),
        getDocs(query(collection(db, 'payments'), where('user_id', '==', firebaseUser.uid), limit(50))),
        getDocs(query(collection(db, 'invoices'), where('userId', '==', firebaseUser.uid), limit(50))),
        getDocs(query(collection(db, 'notifications'), where('userId', '==', firebaseUser.uid), limit(20))),
      ]);

      let normalizedSettings: PaymentSettingsV2 | null = null;
      if (settingSnap.exists()) {
        const raw = settingSnap.data() as Partial<PaymentSettingsV2>;
        normalizedSettings = {
          qris_enabled: raw.qris_enabled ?? raw.qrisEnabled ?? false,
          qris_display_name: raw.qris_display_name ?? raw.qrisMerchantName ?? '',
          qris_image_url: raw.qris_image_url ?? raw.qrisImageUrl ?? '',
          qris_description: raw.qris_description ?? '',
          payment_instructions: raw.payment_instructions ?? raw.qrisInstructions ?? '',
          default_payment_method: raw.default_payment_method ?? 'none',
          posQrisEnabled: raw.posQrisEnabled ?? true,
        };
      }
      setPaySettings(normalizedSettings);

      const bankList = bankSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<BankAccountRecord, 'id'>) }))
        .sort((a, b) => (a.display_order ?? 999) - (b.display_order ?? 999));
      setActiveBanks(bankList);

      const payList = paySnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentRecord, 'id'>) }))
        .sort((a, b) => (b.submitted_at || '').localeCompare(a.submitted_at || ''));
      setPayments(payList);

      const invList = invSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Invoice, 'id'>) }))
        .sort((a, b) => (String(b.createdAt || '') > String(a.createdAt || '') ? 1 : -1));
      setLegacyInvoices(invList);

      const notifList = notifSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<AppNotification, 'id'>) }))
        .filter((n) => !n.isRead);
      setNotifications(notifList);
    } catch (err) {
      console.error('Failed loading billing data:', err);
    } finally {
      setLoading(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const qrisAvailable = Boolean(paySettings?.qris_enabled && paySettings?.qris_image_url);
  const bankAvailable = activeBanks.length > 0;
  const anyMethodAvailable = qrisAvailable || bankAvailable;

  const openCheckout = (plan: SubscriptionPlan, billing: BillingPeriod, resubmitPaymentId?: string) => {
    setCheckoutPlan(plan);
    setCheckoutPeriod(billing);
    setResubmittedFrom(resubmitPaymentId);
    setProofUrl('');
    setTransferReference('');

    const defaultBank = activeBanks.find((b) => b.is_default) || activeBanks[0];
    setSelectedBankId(defaultBank?.id || '');

    if (paySettings?.default_payment_method === 'qris' && qrisAvailable) {
      setPayMethod('qris');
    } else if (paySettings?.default_payment_method === 'bank_transfer' && bankAvailable) {
      setPayMethod('bank_transfer');
    } else if (qrisAvailable) {
      setPayMethod('qris');
    } else {
      setPayMethod('bank_transfer');
    }
  };

  const selectedBank = useMemo(
    () => activeBanks.find((b) => b.id === selectedBankId) || activeBanks[0] || null,
    [activeBanks, selectedBankId]
  );

  const checkoutPricing = useMemo(() => {
    if (!checkoutPlan) return null;
    return calculatePlanPrice(checkoutPlan, checkoutPeriod);
  }, [checkoutPlan, checkoutPeriod]);

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !workspace || !checkoutPlan || !checkoutPricing) return;

    if (!anyMethodAvailable) {
      showToast('Metode pembayaran belum tersedia. Hubungi admin.', 'error');
      return;
    }
    if (payMethod === 'bank_transfer' && !selectedBank) {
      showToast('Silakan pilih rekening bank tujuan.', 'error');
      return;
    }
    if (!proofUrl) {
      showToast('Bukti pembayaran wajib diunggah.', 'error');
      return;
    }
    if (transferReference.trim().length < 2) {
      showToast('Masukkan nama pengirim atau nomor referensi transfer.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const id = makeId('pay');
      const paymentCode = makePaymentCode();
      const nowIso = new Date().toISOString();
      const planFeats = features.filter((f) => (checkoutPlan.featureIds || []).includes(f.id));

      const snapshot: PackageSnapshot = {
        id: checkoutPlan.id,
        name: checkoutPlan.name,
        slug: checkoutPlan.slug,
        monthlyPrice: checkoutPlan.monthlyPrice,
        yearlyPrice: checkoutPlan.yearlyPrice,
        promoPrice: checkoutPlan.promoPrice,
        promoActive: checkoutPlan.promoActive,
        featureKeys: planFeats.map((f) => f.key),
        featureLabels: planFeats.map((f) => f.label),
        limits: checkoutPlan.limits || {
          maxStaff: 1,
          maxOutlets: 1,
          maxBranches: 1,
          maxWebsites: 1,
          productsUnlimited: true,
          categoriesUnlimited: true,
          variantsUnlimited: true,
        },
        capturedAt: nowIso,
      };

      const payload: Record<string, unknown> = {
        id,
        payment_id: paymentCode,
        user_id: firebaseUser.uid,
        user_name: profile?.displayName || firebaseUser.displayName || 'Customer',
        user_email: firebaseUser.email || '',
        workspace_id: workspace.id,
        workspace_name: workspace.name,
        plan_id: checkoutPlan.id,
        plan_name_snapshot: checkoutPlan.name,
        package_snapshot: snapshot,
        billing_period: checkoutPeriod,
        amount: checkoutPricing.baseAmount,
        unique_code: 0,
        total_amount: checkoutPricing.baseAmount,
        payment_method: payMethod,
        payment_proof_url: proofUrl,
        transfer_reference: transferReference.trim(),
        status: 'PENDING',
        submitted_at: nowIso,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      };

      if (payMethod === 'bank_transfer' && selectedBank) {
        payload.bank_account_id = selectedBank.id;
        payload.bank_snapshot = {
          id: selectedBank.id,
          bank_name: selectedBank.bank_name,
          account_holder: selectedBank.account_holder,
          account_number: selectedBank.account_number,
          instructions: selectedBank.instructions || '',
        };
      }

      if (resubmittedFrom) {
        payload.resubmitted_from = resubmittedFrom;
      }

      await setDoc(doc(db, 'payments', id), payload);
      showToast(`Pembayaran ${paymentCode} terkirim dengan status PENDING. Menunggu verifikasi Admin.`);
      setCheckoutPlan(null);
      setProofUrl('');
      setTransferReference('');
      setResubmittedFrom(undefined);
      await loadData();
      await refreshUserData();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'payments');
    } finally {
      setSubmitting(false);
    }
  };

  const markNotifRead = async (n: AppNotification) => {
    try {
      await updateDoc(doc(db, 'notifications', n.id), { isRead: true });
      setNotifications((prev) => prev.filter((item) => item.id !== n.id));
    } catch {
      // noop
    }
  };

  const copyText = async (text: string, label: string) => {
    const ok = await copyToClipboard(text);
    showToast(ok ? `${label} disalin.` : 'Gagal menyalin.', ok ? 'success' : 'error');
  };

  const activePlans = plans.filter((p) => p.status === 'active').sort((a, b) => a.sortOrder - b.sortOrder);

  return (
    <div className="space-y-6">
      {/* Unread Payment Notifications */}
      {notifications.length > 0 && (
        <div className="space-y-2">
          {notifications.slice(0, 3).map((n) => (
            <div
              key={n.id}
              className={`rounded-xl border px-4 py-3 flex items-start justify-between gap-3 text-xs ${
                n.type === 'success'
                  ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                  : n.type === 'warning'
                  ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                  : 'bg-[#F6F8F7] border-[#DCE3DF] text-[#0F1F18]'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <Bell className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">{n.title}</p>
                  <p className="mt-0.5">{n.message}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => markNotifRead(n)}
                className="text-[11px] font-semibold underline shrink-0 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          ))}
        </div>
      )}

      {mode === 'subscription' && (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-[#0B2B20]">Langganan & Paket</h1>
              <p className="text-sm text-[#4A5D54]">
                Paket saat ini: <span className="font-bold text-[#0D4A35]">{workspace?.currentPlanName || 'FREE'}</span> · Status:{' '}
                <span className="capitalize font-medium">{activeSubscription?.subscriptionStatus || workspace?.subscriptionStatus || 'free'}</span>
                {activeSubscription?.endDate && (
                  <span> · Berlaku hingga <strong className="text-[#0F1F18]">{formatDateID(activeSubscription.endDate)}</strong></span>
                )}
              </p>
            </div>
            <div className="inline-flex items-center p-1 rounded-xl bg-white border border-[#DCE3DF] self-start">
              <button
                type="button"
                onClick={() => setPeriod('monthly')}
                className={`px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  period === 'monthly' ? 'bg-[#0D4A35] text-white' : 'text-[#4A5D54]'
                }`}
              >
                Bulanan
              </button>
              <button
                type="button"
                onClick={() => setPeriod('yearly')}
                className={`px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  period === 'yearly' ? 'bg-[#0D4A35] text-white' : 'text-[#4A5D54]'
                }`}
              >
                Tahunan
              </button>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {activePlans.map((plan) => {
              const price = calculatePlanPrice(plan, period);
              const isCurrent = workspace?.currentPlanId === plan.id;
              const isFree = plan.monthlyPrice === 0 && plan.yearlyPrice === 0;
              const planFeatLabels = (plan.featureIds || [])
                .map((fid) => features.find((f) => f.id === fid)?.label)
                .filter(Boolean) as string[];
              return (
                <div
                  key={plan.id}
                  className={`rounded-2xl border p-5 flex flex-col ${
                    isCurrent ? 'border-[#0D4A35] bg-[#ECFDF5]/40' : 'border-[#DCE3DF] bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-bold text-[#0D4A35]">{plan.name}</span>
                    {isCurrent && <span className="text-[#0D4A35] font-semibold">Aktif</span>}
                  </div>
                  <p className="text-2xl font-extrabold font-mono tabular-nums text-[#0B2B20]">
                    {formatRupiah(price.baseAmount)}
                  </p>
                  <p className="text-[11px] text-[#7B8E85]">
                    {isFree ? 'Selamanya' : period === 'monthly' ? 'per bulan (30 hari)' : 'per tahun (365 hari)'}
                  </p>
                  <p className="mt-2 text-xs text-[#4A5D54]">{plan.description}</p>
                  <div className="mt-3 pt-2 border-t border-[#EEF2F0] text-[11px] text-[#4A5D54]">
                    Maks. {plan.limits?.maxStaff ?? 1} staf · {plan.limits?.maxOutlets ?? 1} outlet
                  </div>
                  <ul className="mt-3 space-y-1.5 text-xs flex-1">
                    {planFeatLabels.slice(0, 6).map((label) => (
                      <li key={label} className="flex items-start gap-1.5">
                        <Check className="w-3.5 h-3.5 text-[#10B981] shrink-0 mt-0.5" />
                        <span>{label}</span>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    disabled={isFree}
                    onClick={() => openCheckout(plan, period)}
                    className={`mt-5 w-full py-2.5 rounded-xl text-xs font-semibold cursor-pointer ${
                      isFree
                        ? 'bg-[#EEF2F0] text-[#7B8E85] cursor-not-allowed'
                        : 'bg-[#0D4A35] text-white hover:bg-[#116145]'
                    }`}
                  >
                    {isFree ? 'Paket Dasar' : isCurrent ? `Perpanjang ${plan.name}` : `Pilih ${plan.name}`}
                  </button>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Payment Status & History */}
      <div className="bg-white border border-[#DCE3DF] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EEF2F0] flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-[#0F1F18]">Status & Riwayat Pembayaran</h2>
            <p className="text-xs text-[#7B8E85]">Paket aktif otomatis setelah admin memverifikasi bukti pembayaran.</p>
          </div>
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D4A35] hover:underline cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-[#7B8E85]">Memuat riwayat pembayaran...</div>
        ) : payments.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#7B8E85]">Belum ada pengajuan pembayaran langganan.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#EEF2F0] bg-[#F6F8F7] text-left text-xs text-[#7B8E85]">
                  <th className="py-3 px-4 font-medium">Payment ID</th>
                  <th className="py-3 px-4 font-medium">Paket</th>
                  <th className="py-3 px-4 font-medium">Metode</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 text-right font-medium">Nominal</th>
                  <th className="py-3 px-4 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F0]">
                {payments.map((p) => {
                  const st = PAYMENT_STATUS_STYLE[p.status] || PAYMENT_STATUS_STYLE.PENDING;
                  const targetPlan = plans.find((pl) => pl.id === p.plan_id);
                  return (
                    <tr key={p.id}>
                      <td className="py-3 px-4">
                        <p className="font-mono text-xs font-bold">{p.payment_id}</p>
                        <p className="text-[11px] text-[#7B8E85]">{formatDateID(p.submitted_at, true)}</p>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <p className="font-semibold">{p.plan_name_snapshot}</p>
                        <p className="text-[#7B8E85]">{p.billing_period === 'yearly' ? 'Tahunan' : 'Bulanan'}</p>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <p>{p.payment_method === 'qris' ? 'QRIS' : `Bank ${p.bank_snapshot?.bank_name || ''}`}</p>
                        <p className="text-[11px] font-mono text-[#7B8E85]">{p.transfer_reference}</p>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-block px-2 py-0.5 rounded border text-[10px] font-bold ${st.cls}`}>
                          {p.status}
                        </span>
                        {p.status === 'REJECTED' && p.rejection_reason && (
                          <p className="text-[11px] text-[#DC2626] mt-1 max-w-[200px]">{p.rejection_reason}</p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                        {formatRupiah(p.total_amount)}
                      </td>
                      <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setDetailPayment(p)}
                          className="text-xs font-semibold text-[#0D4A35] hover:underline cursor-pointer"
                        >
                          Detail
                        </button>
                        {p.status === 'REJECTED' && targetPlan && (
                          <button
                            type="button"
                            onClick={() => openCheckout(targetPlan, p.billing_period, p.id)}
                            className="px-2.5 py-1 rounded-lg bg-[#0D4A35] text-white text-[11px] font-semibold cursor-pointer"
                          >
                            Ajukan Ulang
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Legacy Invoices (read-only preservation so existing DB records are never lost) */}
      {legacyInvoices.length > 0 && (
        <div className="bg-white border border-[#DCE3DF] rounded-2xl overflow-hidden">
          <div className="px-5 py-3 border-b border-[#EEF2F0] bg-[#F6F8F7]">
            <h3 className="text-sm font-bold text-[#0F1F18]">Riwayat Invoice Sebelumnya ({legacyInvoices.length})</h3>
          </div>
          <div className="divide-y divide-[#EEF2F0] text-xs">
            {legacyInvoices.map((inv) => (
              <div key={inv.id} className="px-5 py-3 flex items-center justify-between gap-4">
                <div>
                  <p className="font-mono font-semibold">{inv.invoiceNumber}</p>
                  <p className="text-[#7B8E85]">{inv.packageName} · {inv.billingPeriod} · {formatDateID(inv.createdAt)}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="uppercase font-semibold text-[#4A5D54]">{inv.status}</span>
                  <span className="font-mono font-bold">{formatRupiah(inv.totalAmount)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Checkout & Proof Upload Modal */}
      <Modal
        open={!!checkoutPlan}
        onClose={() => setCheckoutPlan(null)}
        title={`Checkout Paket ${checkoutPlan?.name || ''}`}
        subtitle={`Durasi: ${checkoutPeriod === 'yearly' ? 'Tahunan (365 Hari)' : 'Bulanan (30 Hari)'}${resubmittedFrom ? ' · Pengajuan Ulang' : ''}`}
        maxWidth="max-w-xl"
      >
        {checkoutPlan && checkoutPricing && (
          <form onSubmit={handleSubmitPayment} className="space-y-5">
            {/* Summary Amount */}
            <div className="p-4 rounded-xl bg-[#ECFDF5] border border-[#BBF7D0] flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-medium text-[#065F46]">Total Pembayaran ({checkoutPlan.name})</p>
                <p className="text-2xl font-extrabold font-mono tabular-nums text-[#0B2B20]">
                  {formatRupiah(checkoutPricing.baseAmount)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => copyText(String(checkoutPricing.baseAmount), 'Nominal pembayaran')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-[#BBF7D0] text-xs font-semibold text-[#0D4A35] cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" /> Salin Nominal
              </button>
            </div>

            {!anyMethodAvailable ? (
              <div className="p-6 rounded-xl bg-[#F6F8F7] border border-dashed border-[#DCE3DF] text-center space-y-1.5">
                <p className="text-sm font-bold text-[#0F1F18]">Metode Pembayaran Belum Dikonfigurasi</p>
                <p className="text-xs text-[#4A5D54]">
                  Admin platform belum mengaktifkan QRIS atau Rekening Bank Transfer. Silakan coba kembali beberapa saat lagi atau hubungi dukungan.
                </p>
              </div>
            ) : (
              <>
                {/* Payment Method Switcher */}
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-[#0F1F18]">Pilih Metode Pembayaran</label>
                  <div className="grid grid-cols-2 gap-3">
                    {qrisAvailable && (
                      <button
                        type="button"
                        onClick={() => setPayMethod('qris')}
                        className={`p-3.5 rounded-xl border text-left cursor-pointer ${
                          payMethod === 'qris' ? 'border-[#0D4A35] bg-[#ECFDF5]' : 'border-[#DCE3DF]'
                        }`}
                      >
                        <QrCode className="w-4 h-4 text-[#0D4A35] mb-1.5" />
                        <p className="text-xs font-bold">QRIS</p>
                        <p className="text-[11px] text-[#4A5D54]">Scan e-Wallet / m-Banking</p>
                      </button>
                    )}
                    {bankAvailable && (
                      <button
                        type="button"
                        onClick={() => setPayMethod('bank_transfer')}
                        className={`p-3.5 rounded-xl border text-left cursor-pointer ${
                          payMethod === 'bank_transfer' ? 'border-[#0D4A35] bg-[#ECFDF5]' : 'border-[#DCE3DF]'
                        }`}
                      >
                        <Building2 className="w-4 h-4 text-[#0D4A35] mb-1.5" />
                        <p className="text-xs font-bold">Transfer Bank</p>
                        <p className="text-[11px] text-[#4A5D54]">{activeBanks.length} rekening tersedia</p>
                      </button>
                    )}
                  </div>
                </div>

                {/* Method Instructions */}
                {payMethod === 'qris' && qrisAvailable && paySettings && (
                  <div className="p-4 rounded-xl border border-[#DCE3DF] bg-[#F6F8F7] text-center space-y-2.5">
                    <p className="text-sm font-bold text-[#0F1F18]">{paySettings.qris_display_name || 'QRIS Pembayaran'}</p>
                    {paySettings.qris_description && (
                      <p className="text-[11px] text-[#4A5D54]">{paySettings.qris_description}</p>
                    )}
                    <img
                      src={paySettings.qris_image_url}
                      alt="QRIS Pembayaran"
                      className="w-56 h-56 object-contain mx-auto rounded-xl border border-[#DCE3DF] bg-white p-2"
                      referrerPolicy="no-referrer"
                    />
                    {paySettings.payment_instructions && (
                      <p className="text-xs text-[#4A5D54] leading-relaxed">{paySettings.payment_instructions}</p>
                    )}
                  </div>
                )}

                {payMethod === 'bank_transfer' && bankAvailable && (
                  <div className="space-y-2.5">
                    <label className="block text-xs font-semibold text-[#0F1F18]">Pilih Rekening Tujuan</label>
                    {activeBanks.map((bank) => {
                      const active = selectedBank?.id === bank.id;
                      return (
                        <div
                          key={bank.id}
                          onClick={() => setSelectedBankId(bank.id)}
                          className={`p-3.5 rounded-xl border cursor-pointer transition-colors ${
                            active ? 'border-[#0D4A35] bg-[#ECFDF5]/60' : 'border-[#DCE3DF] bg-[#F6F8F7]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              {bank.bank_logo_url && isSafeUrl(bank.bank_logo_url) ? (
                                <img
                                  src={bank.bank_logo_url}
                                  alt={bank.bank_name}
                                  className="w-9 h-9 rounded-lg object-contain border border-[#EEF2F0] bg-white p-1 shrink-0"
                                  referrerPolicy="no-referrer"
                                />
                              ) : (
                                <div className="w-9 h-9 rounded-lg bg-white border border-[#DCE3DF] text-[#0D4A35] flex items-center justify-center shrink-0">
                                  <CreditCard className="w-4 h-4" />
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-[#0F1F18]">{bank.bank_name}</p>
                                <p className="font-mono text-sm font-extrabold text-[#0D4A35]">{bank.account_number}</p>
                                <p className="text-[11px] text-[#4A5D54] truncate">a.n. {bank.account_holder}</p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                copyText(bank.account_number, 'Nomor rekening');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#DCE3DF] bg-white text-[11px] font-semibold cursor-pointer shrink-0"
                            >
                              <Copy className="w-3 h-3" /> Salin
                            </button>
                          </div>
                          {bank.instructions && (
                            <p className="mt-2 pt-2 border-t border-[#DCE3DF]/60 text-[11px] text-[#4A5D54]">
                              {bank.instructions}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Proof Upload & Reference */}
                <div className="space-y-3 pt-3 border-t border-[#EEF2F0]">
                  <ImagePickerField
                    label="Unggah Bukti Pembayaran (Screenshot / Struk) *"
                    value={proofUrl}
                    onChange={setProofUrl}
                    maxDim={800}
                    uploadFolder={`payment_proofs/${firebaseUser?.uid || 'user'}`}
                    hideUrlInput
                    helper="JPG, PNG, atau WebP (maks. 5 MB). Pastikan nominal & tanggal transfer terbaca jelas."
                  />
                  <div>
                    <label className="block text-xs font-semibold text-[#0F1F18] mb-1">
                      Nama Pengirim / Nomor Referensi Transfer *
                    </label>
                    <input
                      type="text"
                      required
                      value={transferReference}
                      onChange={(e) => setTransferReference(e.target.value)}
                      placeholder="Contoh: Budi Santoso / Ref 12345678"
                      className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm focus:outline-none focus:border-[#0D4A35]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#0D4A35] text-white text-sm font-semibold hover:bg-[#116145] disabled:opacity-55 cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    {submitting ? 'Mengirim Bukti Pembayaran...' : 'Kirim Pembayaran (Status: PENDING)'}
                  </button>
                  <p className="text-[11px] text-[#7B8E85] text-center">
                    Langganan tidak aktif otomatis setelah upload. Admin akan memverifikasi pembayaran Anda terlebih dahulu.
                  </p>
                </div>
              </>
            )}
          </form>
        )}
      </Modal>

      {/* Payment Detail Modal */}
      <Modal
        open={!!detailPayment}
        onClose={() => setDetailPayment(null)}
        title={`Detail ${detailPayment?.payment_id || ''}`}
      >
        {detailPayment && (
          <div className="space-y-4 text-xs">
            <div className={`px-3 py-2 rounded-xl border font-bold ${PAYMENT_STATUS_STYLE[detailPayment.status].cls}`}>
              {PAYMENT_STATUS_STYLE[detailPayment.status].label}
            </div>
            <div className="p-3.5 rounded-xl bg-[#F6F8F7] space-y-1.5">
              <p><strong>Paket:</strong> {detailPayment.plan_name_snapshot} ({detailPayment.billing_period === 'yearly' ? 'Tahunan' : 'Bulanan'})</p>
              <p><strong>Nominal:</strong> <span className="font-mono font-bold">{formatRupiah(detailPayment.total_amount)}</span></p>
              <p><strong>Metode:</strong> {detailPayment.payment_method === 'qris' ? 'QRIS' : `Bank ${detailPayment.bank_snapshot?.bank_name || ''}`}</p>
              <p><strong>Referensi:</strong> <span className="font-mono">{detailPayment.transfer_reference}</span></p>
              <p><strong>Dikirim Pada:</strong> {formatDateID(detailPayment.submitted_at, true)}</p>
              {detailPayment.verified_at && (
                <p><strong>Diproses Pada:</strong> {formatDateID(detailPayment.verified_at, true)}</p>
              )}
              {detailPayment.rejection_reason && (
                <p className="text-[#DC2626]"><strong>Alasan Penolakan:</strong> {detailPayment.rejection_reason}</p>
              )}
            </div>
            {detailPayment.payment_proof_url && isSafeUrl(detailPayment.payment_proof_url) && (
              <img
                src={detailPayment.payment_proof_url}
                alt="Bukti bayar"
                className="w-full max-h-72 object-contain rounded-xl border border-[#DCE3DF] bg-[#F6F8F7]"
                referrerPolicy="no-referrer"
              />
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
