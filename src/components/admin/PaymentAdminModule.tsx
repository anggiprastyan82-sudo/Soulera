import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Edit3,
  History,
  Plus,
  QrCode,
  Search,
  Settings,
  Star,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../../context/AuthContext';
import { DEFAULT_PAYMENT_SETTINGS_V2 } from '../../lib/defaultCatalog';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { exportRowsToCsv } from '../../lib/storage';
import { formatDateID, formatNumber, formatRupiah, isSafeUrl, makeId } from '../../lib/utils';
import {
  BankAccountRecord,
  DefaultPaymentMethod,
  Invoice,
  PaymentRecord,
  PaymentSettingsV2,
  PaymentStatus,
  SubscriptionRecord,
  Workspace,
} from '../../types';
import { ImagePickerField } from '../ImagePickerField';
import { Modal } from '../Modal';
import { useToast } from '../Toast';

type PaymentTab = 'settings' | 'qris' | 'banks' | 'verification' | 'history' | 'revenue';

const BANK_OPTIONS = ['BCA', 'BRI', 'BNI', 'Mandiri', 'SeaBank', 'BSI', 'Permata', 'CIMB Niaga', 'Other'];

interface PaymentAdminModuleProps {
  mode: 'payments' | 'payment_settings';
  invoices: Invoice[];
  workspaces: Workspace[];
  subscriptions: SubscriptionRecord[];
  onRefresh: () => Promise<void>;
}

const STATUS_BADGE: Record<PaymentStatus, { label: string; cls: string }> = {
  PENDING: { label: 'PENDING', cls: 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]' },
  VERIFIED: { label: 'VERIFIED', cls: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]' },
  REJECTED: { label: 'REJECTED', cls: 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]' },
  EXPIRED: { label: 'EXPIRED', cls: 'bg-[#F3F4F6] text-[#4B5563] border-[#E5E7EB]' },
};

function parseIsoDate(val: unknown): Date | null {
  if (!val) return null;
  if (typeof val === 'string') {
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate();
  }
  return null;
}

export const PaymentAdminModule: React.FC<PaymentAdminModuleProps> = ({
  mode,
  invoices,
  workspaces,
  subscriptions,
  onRefresh,
}) => {
  const { firebaseUser } = useAuth();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<PaymentTab>(
    mode === 'payment_settings' ? 'settings' : 'verification'
  );

  useEffect(() => {
    setActiveTab(mode === 'payment_settings' ? 'settings' : 'verification');
  }, [mode]);

  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<PaymentSettingsV2>(DEFAULT_PAYMENT_SETTINGS_V2);
  const [savingSettings, setSavingSettings] = useState(false);

  const [banks, setBanks] = useState<BankAccountRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);

  // Bank form modal
  const [bankModalOpen, setBankModalOpen] = useState(false);
  const [editingBank, setEditingBank] = useState<BankAccountRecord | null>(null);
  const [bankChoice, setBankChoice] = useState('BCA');
  const [customBankName, setCustomBankName] = useState('');
  const [accountHolder, setAccountHolder] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [bankLogoUrl, setBankLogoUrl] = useState('');
  const [bankInstructions, setBankInstructions] = useState('');
  const [bankActive, setBankActive] = useState(true);
  const [bankDefault, setBankDefault] = useState(false);
  const [savingBank, setSavingBank] = useState(false);

  // Confirm delete modals
  const [confirmDeleteBank, setConfirmDeleteBank] = useState<BankAccountRecord | null>(null);
  const [confirmDeleteQris, setConfirmDeleteQris] = useState(false);

  // Verification modal state
  const [selectedPayment, setSelectedPayment] = useState<PaymentRecord | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [confirmAction, setConfirmAction] = useState<'verify' | 'reject' | null>(null);
  const [processing, setProcessing] = useState(false);

  // Legacy invoice modal
  const [selectedLegacyInv, setSelectedLegacyInv] = useState<Invoice | null>(null);
  const [legacyNote, setLegacyNote] = useState('');

  // History / Revenue filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | PaymentStatus>('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [settingSnap, bankSnap, paySnap] = await Promise.all([
        getDoc(doc(db, 'payment_settings', 'default')),
        getDocs(query(collection(db, 'bank_accounts'), limit(100))),
        getDocs(query(collection(db, 'payments'), limit(300))),
      ]);

      if (settingSnap.exists()) {
        const raw = settingSnap.data() as Partial<PaymentSettingsV2>;
        setSettings({
          ...DEFAULT_PAYMENT_SETTINGS_V2,
          ...raw,
          qris_enabled: raw.qris_enabled ?? raw.qrisEnabled ?? false,
          qris_display_name: raw.qris_display_name ?? raw.qrisMerchantName ?? '',
          qris_image_url: raw.qris_image_url ?? raw.qrisImageUrl ?? '',
          qris_description: raw.qris_description ?? '',
          payment_instructions: raw.payment_instructions ?? raw.qrisInstructions ?? DEFAULT_PAYMENT_SETTINGS_V2.payment_instructions,
          default_payment_method: raw.default_payment_method ?? (raw.qrisEnabled ? 'qris' : 'none'),
        });
      }

      const bankList = bankSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<BankAccountRecord, 'id'>) }))
        .sort((a, b) => (a.display_order ?? 999) - (b.display_order ?? 999));
      setBanks(bankList);

      const payList = paySnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentRecord, 'id'>) }))
        .sort((a, b) => (b.submitted_at || '').localeCompare(a.submitted_at || ''));
      setPayments(payList);
    } catch (err) {
      console.error('Error loading payment admin data:', err);
      showToast('Gagal memuat data pembayaran.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Dashboard Metrics — ONLY VERIFIED payments count as collected revenue
  const stats = useMemo(() => {
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const monthStr = now.toISOString().slice(0, 7);

    const verified = payments.filter((p) => p.status === 'VERIFIED');
    const pending = payments.filter((p) => p.status === 'PENDING');
    const rejected = payments.filter((p) => p.status === 'REJECTED');

    const revenueToday = verified
      .filter((p) => (p.verified_at || p.submitted_at || '').slice(0, 10) === todayStr)
      .reduce((sum, p) => sum + (p.total_amount || 0), 0);

    const revenueMonth = verified
      .filter((p) => (p.verified_at || p.submitted_at || '').slice(0, 7) === monthStr)
      .reduce((sum, p) => sum + (p.total_amount || 0), 0);

    const totalVerifiedRevenue = verified.reduce((sum, p) => sum + (p.total_amount || 0), 0);

    // Include paid legacy invoices only if not duplicated
    const legacyPaidRevenue = invoices
      .filter((i) => i.status === 'paid')
      .reduce((sum, i) => sum + (i.totalAmount || 0), 0);

    const activePaidSubs = Math.max(
      workspaces.filter((w) => w.subscriptionStatus === 'active' && w.currentPlanId !== 'free').length,
      subscriptions.filter((s) => s.subscriptionStatus === 'active' && s.packageId !== 'free').length
    );

    const legacyPending = invoices.filter((i) => i.status === 'waiting_verification').length;

    return {
      totalVerified: verified.length,
      totalPending: pending.length + legacyPending,
      totalRejected: rejected.length,
      revenueToday,
      revenueMonth,
      totalRevenue: totalVerifiedRevenue + legacyPaidRevenue,
      verifiedOnlyV2Revenue: totalVerifiedRevenue,
      activePaidSubs,
    };
  }, [payments, invoices, workspaces, subscriptions]);

  // Filtered History
  const filteredPayments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return payments.filter((p) => {
      if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
      if (dateFrom) {
        const subDate = (p.submitted_at || '').slice(0, 10);
        if (subDate < dateFrom) return false;
      }
      if (dateTo) {
        const subDate = (p.submitted_at || '').slice(0, 10);
        if (subDate > dateTo) return false;
      }
      if (!q) return true;
      return (
        p.payment_id.toLowerCase().includes(q) ||
        p.user_name.toLowerCase().includes(q) ||
        p.user_email.toLowerCase().includes(q) ||
        p.plan_name_snapshot.toLowerCase().includes(q) ||
        p.transfer_reference.toLowerCase().includes(q) ||
        p.workspace_name.toLowerCase().includes(q)
      );
    });
  }, [payments, searchQuery, statusFilter, dateFrom, dateTo]);

  // Revenue chart data (strictly VERIFIED payments)
  const revenueChartData = useMemo(() => {
    const map = new Map<string, number>();
    payments
      .filter((p) => p.status === 'VERIFIED')
      .filter((p) => {
        const dStr = (p.verified_at || p.submitted_at || '').slice(0, 10);
        if (dateFrom && dStr < dateFrom) return false;
        if (dateTo && dStr > dateTo) return false;
        return true;
      })
      .forEach((p) => {
        const day = (p.verified_at || p.submitted_at || '').slice(0, 10) || 'Unknown';
        map.set(day, (map.get(day) || 0) + (p.total_amount || 0));
      });
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-14)
      .map(([date, revenue]) => ({ date: date.slice(5), revenue }));
  }, [payments, dateFrom, dateTo]);

  const revenueByPlan = useMemo(() => {
    const map = new Map<string, { count: number; total: number }>();
    payments
      .filter((p) => p.status === 'VERIFIED')
      .forEach((p) => {
        const key = p.plan_name_snapshot || p.plan_id;
        const cur = map.get(key) || { count: 0, total: 0 };
        map.set(key, { count: cur.count + 1, total: cur.total + (p.total_amount || 0) });
      });
    return Array.from(map.entries()).map(([plan, v]) => ({ plan, ...v }));
  }, [payments]);

  // Persist payment_settings/default keeping legacy keys synced
  const persistSettings = async (patch: Partial<PaymentSettingsV2>, msg: string) => {
    setSavingSettings(true);
    try {
      const merged: PaymentSettingsV2 = {
        ...settings,
        ...patch,
      };
      const payload = {
        ...merged,
        // Keep legacy fields synchronized for POS & older readers
        qrisEnabled: merged.qris_enabled,
        qrisMerchantName: merged.qris_display_name,
        qrisImageUrl: merged.qris_image_url,
        qrisInstructions: merged.payment_instructions,
        posQrisEnabled: merged.posQrisEnabled ?? true,
        updated_at: serverTimestamp(),
        updatedAt: serverTimestamp(),
        updated_by: firebaseUser?.uid || '',
      };
      await setDoc(doc(db, 'payment_settings', 'default'), payload, { merge: true });
      setSettings(merged);
      showToast(msg);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'payment_settings/default');
    } finally {
      setSavingSettings(false);
    }
  };

  // Bank CRUD
  const openAddBank = () => {
    setEditingBank(null);
    setBankChoice('BCA');
    setCustomBankName('');
    setAccountHolder('');
    setAccountNumber('');
    setBankLogoUrl('');
    setBankInstructions('');
    setBankActive(true);
    setBankDefault(banks.length === 0);
    setBankModalOpen(true);
  };

  const openEditBank = (b: BankAccountRecord) => {
    setEditingBank(b);
    if (BANK_OPTIONS.includes(b.bank_name)) {
      setBankChoice(b.bank_name);
      setCustomBankName('');
    } else {
      setBankChoice('Other');
      setCustomBankName(b.bank_name);
    }
    setAccountHolder(b.account_holder);
    setAccountNumber(b.account_number);
    setBankLogoUrl(b.bank_logo_url || '');
    setBankInstructions(b.instructions || '');
    setBankActive(b.is_active);
    setBankDefault(b.is_default);
    setBankModalOpen(true);
  };

  const saveBank = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalBankName = bankChoice === 'Other' ? customBankName.trim() : bankChoice;
    if (!finalBankName || !accountHolder.trim() || !accountNumber.trim()) {
      showToast('Nama bank, nama pemilik, dan nomor rekening wajib diisi.', 'error');
      return;
    }
    setSavingBank(true);
    try {
      const id = editingBank?.id || makeId('bank');
      const batch = writeBatch(db);

      if (bankDefault) {
        banks.forEach((other) => {
          if (other.id !== id && other.is_default) {
            batch.update(doc(db, 'bank_accounts', other.id), {
              is_default: false,
              updated_at: serverTimestamp(),
            });
          }
        });
      }

      const data: Omit<BankAccountRecord, 'created_at' | 'updated_at'> = {
        id,
        bank_name: finalBankName,
        account_holder: accountHolder.trim(),
        account_number: accountNumber.trim(),
        bank_logo_url: bankLogoUrl || '',
        instructions: bankInstructions.trim(),
        is_active: bankActive,
        is_default: bankDefault,
        display_order: editingBank ? editingBank.display_order : banks.length + 1,
      };

      batch.set(doc(db, 'bank_accounts', id), {
        ...data,
        ...(editingBank ? {} : { created_at: serverTimestamp() }),
        updated_at: serverTimestamp(),
      }, { merge: true });

      await batch.commit();
      showToast(editingBank ? 'Rekening bank diperbarui.' : 'Rekening bank ditambahkan.');
      setBankModalOpen(false);
      await loadAll();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'bank_accounts');
    } finally {
      setSavingBank(false);
    }
  };

  const toggleBankActive = async (b: BankAccountRecord) => {
    try {
      await updateDoc(doc(db, 'bank_accounts', b.id), {
        is_active: !b.is_active,
        updated_at: serverTimestamp(),
      });
      showToast(`Rekening ${b.bank_name} ${!b.is_active ? 'diaktifkan' : 'dinonaktifkan'}.`);
      await loadAll();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `bank_accounts/${b.id}`);
    }
  };

  const setDefaultBank = async (b: BankAccountRecord) => {
    try {
      const batch = writeBatch(db);
      banks.forEach((item) => {
        batch.update(doc(db, 'bank_accounts', item.id), {
          is_default: item.id === b.id,
          updated_at: serverTimestamp(),
        });
      });
      batch.set(
        doc(db, 'payment_settings', 'default'),
        { default_payment_method: 'bank_transfer' as DefaultPaymentMethod, updated_at: serverTimestamp() },
        { merge: true }
      );
      await batch.commit();
      showToast(`${b.bank_name} ditetapkan sebagai rekening default.`);
      await loadAll();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'bank_accounts/default');
    }
  };

  const moveBankOrder = async (idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= banks.length) return;
    const a = banks[idx];
    const b = banks[targetIdx];
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'bank_accounts', a.id), { display_order: targetIdx + 1, updated_at: serverTimestamp() });
      batch.update(doc(db, 'bank_accounts', b.id), { display_order: idx + 1, updated_at: serverTimestamp() });
      await batch.commit();
      await loadAll();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'bank_accounts/order');
    }
  };

  const deleteBankConfirmed = async () => {
    if (!confirmDeleteBank) return;
    try {
      await deleteDoc(doc(db, 'bank_accounts', confirmDeleteBank.id));
      showToast(`Rekening ${confirmDeleteBank.bank_name} dihapus.`);
      setConfirmDeleteBank(null);
      await loadAll();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `bank_accounts/${confirmDeleteBank.id}`);
    }
  };

  // Atomic VERIFY payment transaction
  const executeVerify = async (payment: PaymentRecord) => {
    if (!firebaseUser) return;
    setProcessing(true);
    try {
      const now = new Date();
      const nowIso = now.toISOString();
      const subId = `sub_${payment.workspace_id}`;
      const histId = makeId('shist');
      const notifId = makeId('ntf');
      const daysToAdd = payment.billing_period === 'yearly' ? 365 : 30;

      await runTransaction(db, async (txn) => {
        const payRef = doc(db, 'payments', payment.id);
        const paySnap = await txn.get(payRef);
        if (!paySnap.exists()) {
          throw new Error('Data pembayaran tidak ditemukan.');
        }
        const currentPay = paySnap.data() as PaymentRecord;
        if (currentPay.status !== 'PENDING') {
          throw new Error(`Pembayaran ini sudah berstatus ${currentPay.status} dan tidak dapat diverifikasi ulang.`);
        }

        const subRef = doc(db, 'subscriptions', subId);
        const subSnap = await txn.get(subRef);

        let startDate = now;
        let action: 'activated' | 'renewed' | 'upgraded' = 'activated';

        if (subSnap.exists()) {
          const existingSub = subSnap.data() as SubscriptionRecord;
          const existingEnd = parseIsoDate(existingSub.endDate);
          if (existingSub.subscriptionStatus === 'active' && existingEnd && existingEnd.getTime() > now.getTime()) {
            // Extend expiration date if renewing an active subscription
            startDate = existingEnd;
            action = existingSub.packageId === currentPay.plan_id ? 'renewed' : 'upgraded';
          } else if (existingSub.packageId !== 'free' && existingSub.packageId !== currentPay.plan_id) {
            action = 'upgraded';
          }
        }

        const newEnd = new Date(startDate.getTime());
        newEnd.setDate(newEnd.getDate() + daysToAdd);

        // 1. Update payment strictly once from PENDING -> VERIFIED
        txn.update(payRef, {
          status: 'VERIFIED',
          verified_at: nowIso,
          verified_by: firebaseUser.uid,
          updated_at: serverTimestamp(),
        });

        // 2. Activate / renew subscription without creating duplicate
        txn.set(
          subRef,
          {
            id: subId,
            userId: currentPay.user_id,
            workspaceId: currentPay.workspace_id,
            packageId: currentPay.plan_id,
            packageSnapshot: currentPay.package_snapshot || {},
            billingPeriod: currentPay.billing_period,
            subscriptionStatus: 'active',
            paymentId: currentPay.payment_id,
            startDate: action === 'renewed' ? (subSnap.data()?.startDate || nowIso) : nowIso,
            endDate: newEnd.toISOString(),
            ...(subSnap.exists() ? {} : { createdAt: serverTimestamp() }),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );

        // 3. Sync workspace active plan
        txn.update(doc(db, 'workspaces', currentPay.workspace_id), {
          currentPlanId: currentPay.plan_id,
          currentPlanSlug: currentPay.package_snapshot?.slug || currentPay.plan_id,
          currentPlanName: currentPay.plan_name_snapshot || currentPay.plan_id.toUpperCase(),
          subscriptionStatus: 'active',
          updatedAt: serverTimestamp(),
        });

        // 4. Write immutable subscription_history record
        txn.set(doc(db, 'subscription_history', histId), {
          id: histId,
          user_id: currentPay.user_id,
          workspace_id: currentPay.workspace_id,
          subscription_id: subId,
          plan_id: currentPay.plan_id,
          plan_name: currentPay.plan_name_snapshot,
          billing_period: currentPay.billing_period,
          payment_id: currentPay.payment_id,
          action,
          start_date: nowIso,
          expiration_date: newEnd.toISOString(),
          created_by: firebaseUser.uid,
          created_at: serverTimestamp(),
        });

        // 5. Notify customer
        txn.set(doc(db, 'notifications', notifId), {
          id: notifId,
          userId: currentPay.user_id,
          title: 'Pembayaran Diverifikasi',
          message: `Pembayaran ${currentPay.payment_id} untuk paket ${currentPay.plan_name_snapshot} (${currentPay.billing_period === 'yearly' ? 'Tahunan' : 'Bulanan'}) telah diverifikasi. Langganan aktif hingga ${formatDateID(newEnd.toISOString())}.`,
          type: 'success',
          isRead: false,
          paymentId: currentPay.payment_id,
          createdAt: serverTimestamp(),
        });
      });

      showToast(`Pembayaran ${payment.payment_id} berhasil diverifikasi & langganan aktif!`);
      setConfirmAction(null);
      setSelectedPayment(null);
      setRejectReason('');
      await loadAll();
      await onRefresh();
    } catch (err) {
      if (err instanceof Error && err.message.includes('sudah berstatus')) {
        showToast(err.message, 'error');
      } else {
        handleFirestoreError(err, OperationType.UPDATE, `payments/${payment.id}`);
      }
    } finally {
      setProcessing(false);
    }
  };

  // Atomic REJECT payment transaction
  const executeReject = async (payment: PaymentRecord) => {
    if (!firebaseUser) return;
    if (!rejectReason.trim()) {
      showToast('Alasan penolakan wajib diisi agar pelanggan dapat mengajukan ulang.', 'error');
      return;
    }
    setProcessing(true);
    try {
      const nowIso = new Date().toISOString();
      const notifId = makeId('ntf');
      await runTransaction(db, async (txn) => {
        const payRef = doc(db, 'payments', payment.id);
        const paySnap = await txn.get(payRef);
        if (!paySnap.exists()) throw new Error('Data pembayaran tidak ditemukan.');
        const currentPay = paySnap.data() as PaymentRecord;
        if (currentPay.status !== 'PENDING') {
          throw new Error(`Pembayaran ini sudah berstatus ${currentPay.status}.`);
        }

        txn.update(payRef, {
          status: 'REJECTED',
          rejection_reason: rejectReason.trim(),
          verified_at: nowIso,
          verified_by: firebaseUser.uid,
          updated_at: serverTimestamp(),
        });

        txn.set(doc(db, 'notifications', notifId), {
          id: notifId,
          userId: currentPay.user_id,
          title: 'Pembayaran Ditolak',
          message: `Pembayaran ${currentPay.payment_id} ditolak. Alasan: ${rejectReason.trim()}. Silakan ajukan ulang pembayaran dengan bukti yang valid.`,
          type: 'warning',
          isRead: false,
          paymentId: currentPay.payment_id,
          createdAt: serverTimestamp(),
        });
      });

      showToast(`Pembayaran ${payment.payment_id} ditolak dan pelanggan telah diberitahu.`);
      setConfirmAction(null);
      setSelectedPayment(null);
      setRejectReason('');
      await loadAll();
      await onRefresh();
    } catch (err) {
      if (err instanceof Error && err.message.includes('sudah berstatus')) {
        showToast(err.message, 'error');
      } else {
        handleFirestoreError(err, OperationType.UPDATE, `payments/${payment.id}`);
      }
    } finally {
      setProcessing(false);
    }
  };

  // Legacy Invoice approve/reject (preserves existing records cleanly)
  const handleLegacyAction = async (inv: Invoice, action: 'paid' | 'rejected') => {
    if (!firebaseUser) return;
    setProcessing(true);
    try {
      const start = new Date();
      const end = new Date();
      end.setDate(end.getDate() + (inv.billingPeriod === 'yearly' ? 365 : 30));
      const subId = `sub_${inv.workspaceId}`;

      await runTransaction(db, async (txn) => {
        const invRef = doc(db, 'invoices', inv.id);
        const snap = await txn.get(invRef);
        if (!snap.exists()) throw new Error('Invoice tidak ditemukan.');
        const cur = snap.data() as Invoice;
        if (cur.status === 'paid') throw new Error('Invoice ini sudah lunas.');

        txn.update(invRef, {
          status: action,
          adminNote: legacyNote.trim() || (action === 'paid' ? 'Diverifikasi Admin' : 'Bukti tidak sesuai'),
          verifiedBy: firebaseUser.uid,
          verifiedAt: new Date().toISOString(),
          updatedAt: serverTimestamp(),
        });

        if (action === 'paid') {
          txn.set(
            doc(db, 'subscriptions', subId),
            {
              id: subId,
              userId: inv.userId,
              workspaceId: inv.workspaceId,
              packageId: inv.packageId,
              packageSnapshot: inv.packageSnapshot || {},
              billingPeriod: inv.billingPeriod,
              subscriptionStatus: 'active',
              paymentId: inv.id,
              startDate: start.toISOString(),
              endDate: end.toISOString(),
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
          txn.update(doc(db, 'workspaces', inv.workspaceId), {
            currentPlanId: inv.packageId,
            currentPlanSlug: inv.packageSnapshot?.slug || inv.packageId,
            currentPlanName: inv.packageName || inv.packageId.toUpperCase(),
            subscriptionStatus: 'active',
            updatedAt: serverTimestamp(),
          });
        }
      });

      showToast(action === 'paid' ? `Invoice ${inv.invoiceNumber} disetujui.` : `Invoice ${inv.invoiceNumber} ditolak.`);
      setSelectedLegacyInv(null);
      setLegacyNote('');
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `invoices/${inv.id}`);
    } finally {
      setProcessing(false);
    }
  };

  const handleExportCsv = () => {
    const rows = filteredPayments.map((p) => ({
      'Payment ID': p.payment_id,
      Status: p.status,
      Customer: p.user_name,
      Email: p.user_email,
      Workspace: p.workspace_name,
      Paket: p.plan_name_snapshot,
      Periode: p.billing_period,
      Metode: p.payment_method,
      Bank: p.bank_snapshot?.bank_name || '-',
      Referensi: p.transfer_reference,
      'Total (IDR)': p.total_amount,
      'Diajukan Pada': p.submitted_at,
      'Diverifikasi Pada': p.verified_at || '-',
      'Alasan Tolak': p.rejection_reason || '-',
    }));
    if (rows.length === 0) {
      showToast('Tidak ada data untuk diekspor.', 'error');
      return;
    }
    exportRowsToCsv(rows, `soulera_payments_${new Date().toISOString().slice(0, 10)}.csv`);
    showToast('Laporan CSV berhasil diunduh.');
  };

  const pendingPayments = payments.filter((p) => p.status === 'PENDING');
  const legacyPendingInvoices = invoices.filter((i) => i.status === 'waiting_verification');

  const tabs: { id: PaymentTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }[] = [
    { id: 'settings', label: 'Payment Settings', icon: Settings },
    { id: 'qris', label: 'QRIS Management', icon: QrCode },
    { id: 'banks', label: 'Bank Accounts', icon: Building2 },
    { id: 'verification', label: 'Payment Verification', icon: CheckCircle2, badge: stats.totalPending },
    { id: 'history', label: 'Payment History', icon: History },
    { id: 'revenue', label: 'Revenue Reports', icon: BarChart3 },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0B2B20]">PAYMENT SETTINGS & BILLING</h1>
          <p className="text-sm text-[#4A5D54]">
            Kelola QRIS, rekening bank transfer, verifikasi bukti pembayaran, dan laporan pendapatan terverifikasi.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            loadAll();
            onRefresh();
          }}
          className="px-3.5 py-2 rounded-xl border border-[#DCE3DF] bg-white text-xs font-semibold text-[#0F1F18] hover:bg-[#F6F8F7] self-start cursor-pointer"
        >
          Muat Ulang Data
        </button>
      </div>

      {/* KPI Metrics — Strictly VERIFIED payments counted as revenue */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-4">
          <p className="text-[11px] font-medium text-[#7B8E85]">Total Revenue (Verified)</p>
          <p className="mt-1.5 text-lg sm:text-xl font-extrabold font-mono tabular-nums text-[#0D4A35]">
            {formatRupiah(stats.totalRevenue)}
          </p>
          <p className="mt-1 text-[11px] text-[#7B8E85]">
            Hari ini: <span className="font-mono">{formatRupiah(stats.revenueToday)}</span>
          </p>
        </div>
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-4">
          <p className="text-[11px] font-medium text-[#7B8E85]">Revenue Bulan Ini</p>
          <p className="mt-1.5 text-lg sm:text-xl font-extrabold font-mono tabular-nums text-[#0B2B20]">
            {formatRupiah(stats.revenueMonth)}
          </p>
          <p className="mt-1 text-[11px] text-[#7B8E85]">
            {formatNumber(stats.activePaidSubs)} langganan berbayar aktif
          </p>
        </div>
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-4">
          <p className="text-[11px] font-medium text-[#7B8E85]">Menunggu Verifikasi</p>
          <p className="mt-1.5 text-2xl font-extrabold font-mono tabular-nums text-[#D97706]">
            {formatNumber(stats.totalPending)}
          </p>
          <p className="mt-1 text-[11px] text-[#7B8E85]">Status PENDING</p>
        </div>
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-4">
          <p className="text-[11px] font-medium text-[#7B8E85]">Verified / Rejected</p>
          <p className="mt-1.5 text-2xl font-extrabold font-mono tabular-nums text-[#0F1F18]">
            <span className="text-[#16A34A]">{stats.totalVerified}</span>
            <span className="text-[#9DB0A5] mx-1.5">/</span>
            <span className="text-[#DC2626]">{stats.totalRejected}</span>
          </p>
          <p className="mt-1 text-[11px] text-[#7B8E85]">Total transaksi pembayaran</p>
        </div>
      </div>

      {/* 6 Tab Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-[#DCE3DF]">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-t-xl text-xs font-semibold whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                active
                  ? 'border-[#0D4A35] text-[#0D4A35] bg-white'
                  : 'border-transparent text-[#4A5D54] hover:text-[#0F1F18]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
              {typeof t.badge === 'number' && t.badge > 0 && (
                <span className="ml-1 px-1.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E] text-[10px] font-bold font-mono tabular-nums">
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="bg-white border border-[#DCE3DF] rounded-2xl p-10 text-center text-sm text-[#7B8E85]">
          Memuat konfigurasi pembayaran...
        </div>
      ) : (
        <>
          {/* TAB 1: PAYMENT SETTINGS OVERVIEW */}
          {activeTab === 'settings' && (
            <div className="grid lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 bg-white border border-[#DCE3DF] rounded-2xl p-6 space-y-5">
                <h2 className="text-base font-bold text-[#0F1F18]">Pengaturan Metode Pembayaran Default</h2>

                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-[#0F1F18]">Metode Default saat Checkout</label>
                  <div className="grid sm:grid-cols-3 gap-2.5">
                    {[
                      { id: 'qris', label: 'QRIS', desc: settings.qris_enabled ? 'Aktif' : 'Belum aktif' },
                      { id: 'bank_transfer', label: 'Bank Transfer', desc: `${banks.filter((b) => b.is_active).length} bank aktif` },
                      { id: 'none', label: 'Otomatis', desc: 'Sesuai metode aktif' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSettings((s) => ({ ...s, default_payment_method: opt.id as DefaultPaymentMethod }))}
                        className={`p-3 rounded-xl border text-left cursor-pointer ${
                          settings.default_payment_method === opt.id
                            ? 'border-[#0D4A35] bg-[#ECFDF5]'
                            : 'border-[#DCE3DF] hover:bg-[#F6F8F7]'
                        }`}
                      >
                        <p className="text-xs font-bold text-[#0F1F18]">{opt.label}</p>
                        <p className="text-[11px] text-[#7B8E85] mt-0.5">{opt.desc}</p>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0F1F18] mb-1">Instruksi Pembayaran Umum</label>
                  <textarea
                    rows={3}
                    value={settings.payment_instructions}
                    onChange={(e) => setSettings((s) => ({ ...s, payment_instructions: e.target.value }))}
                    className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm focus:outline-none focus:border-[#0D4A35]"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs font-semibold text-[#0F1F18]">
                  <input
                    type="checkbox"
                    checked={settings.posQrisEnabled !== false}
                    onChange={(e) => setSettings((s) => ({ ...s, posQrisEnabled: e.target.checked }))}
                    className="accent-[#0D4A35]"
                  />
                  Izinkan fitur QRIS manual di layar kasir POS
                </label>

                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={() => persistSettings(settings, 'Pengaturan pembayaran default disimpan.')}
                  className="px-5 py-2.5 rounded-xl bg-[#0D4A35] text-white text-sm font-semibold hover:bg-[#116145] disabled:opacity-60 cursor-pointer"
                >
                  {savingSettings ? 'Menyimpan...' : 'Simpan Pengaturan'}
                </button>
              </div>

              <div className="lg:col-span-5 space-y-4">
                <div className="bg-white border border-[#DCE3DF] rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-[#0F1F18] inline-flex items-center gap-2">
                      <QrCode className="w-4 h-4 text-[#0D4A35]" /> Status QRIS
                    </span>
                    <span className={`text-xs font-semibold ${settings.qris_enabled && settings.qris_image_url ? 'text-[#16A34A]' : 'text-[#7B8E85]'}`}>
                      {settings.qris_enabled && settings.qris_image_url ? 'Aktif & Siap' : 'Belum Aktif'}
                    </span>
                  </div>
                  <p className="text-xs text-[#4A5D54]">
                    {settings.qris_display_name || 'Nama QRIS belum diatur.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('qris')}
                    className="text-xs font-semibold text-[#0D4A35] hover:underline cursor-pointer"
                  >
                    Kelola QRIS →
                  </button>
                </div>

                <div className="bg-white border border-[#DCE3DF] rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-[#0F1F18] inline-flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-[#0D4A35]" /> Rekening Bank Aktif
                    </span>
                    <span className="text-sm font-mono font-bold text-[#0D4A35]">
                      {banks.filter((b) => b.is_active).length} / {banks.length}
                    </span>
                  </div>
                  <p className="text-xs text-[#4A5D54]">
                    Semua rekening bank disimpan dinamis di database tanpa data hardcode di kode sumber.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('banks')}
                    className="text-xs font-semibold text-[#0D4A35] hover:underline cursor-pointer"
                  >
                    Kelola Rekening Bank →
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: QRIS MANAGEMENT */}
          {activeTab === 'qris' && (
            <div className="grid lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 bg-white border border-[#DCE3DF] rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#EEF2F0]">
                  <h2 className="text-base font-bold text-[#0F1F18]">Konfigurasi QRIS Platform</h2>
                  <div className="flex items-center gap-3">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.qris_enabled}
                        onChange={(e) => setSettings((s) => ({ ...s, qris_enabled: e.target.checked }))}
                        className="accent-[#0D4A35]"
                      />
                      Aktifkan QRIS
                    </label>
                    <button
                      type="button"
                      onClick={() => persistSettings({ default_payment_method: 'qris' }, 'QRIS ditetapkan sebagai metode default.')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                        settings.default_payment_method === 'qris'
                          ? 'border-[#0D4A35] bg-[#ECFDF5] text-[#0D4A35]'
                          : 'border-[#DCE3DF] text-[#4A5D54]'
                      }`}
                    >
                      <Star className="w-3 h-3" />
                      {settings.default_payment_method === 'qris' ? 'Default' : 'Set Default'}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">QRIS Display Name *</label>
                  <input
                    type="text"
                    value={settings.qris_display_name}
                    onChange={(e) => setSettings((s) => ({ ...s, qris_display_name: e.target.value }))}
                    placeholder="Contoh: SOULERA OFFICIAL STORE"
                    className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm focus:outline-none focus:border-[#0D4A35]"
                  />
                </div>

                <ImagePickerField
                  label="Upload / Ganti Gambar QRIS"
                  value={settings.qris_image_url}
                  onChange={(url) => setSettings((s) => ({ ...s, qris_image_url: url }))}
                  maxDim={720}
                  uploadFolder="payment_assets/qris"
                  previewClassName="w-28 h-28"
                  helper="Format JPG, PNG, atau WebP. Pastikan barcode QRIS terlihat jelas saat di-scan pelanggan."
                />

                <div>
                  <label className="block text-xs font-semibold mb-1">Account Description</label>
                  <input
                    type="text"
                    value={settings.qris_description}
                    onChange={(e) => setSettings((s) => ({ ...s, qris_description: e.target.value }))}
                    placeholder="Contoh: Mendukung BCA, Mandiri, GoPay, OVO, DANA, ShopeePay"
                    className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm focus:outline-none focus:border-[#0D4A35]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Instruksi Pembayaran QRIS</label>
                  <textarea
                    rows={3}
                    value={settings.payment_instructions}
                    onChange={(e) => setSettings((s) => ({ ...s, payment_instructions: e.target.value }))}
                    className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm focus:outline-none focus:border-[#0D4A35]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    disabled={savingSettings}
                    onClick={() => persistSettings(settings, 'Konfigurasi QRIS berhasil disimpan.')}
                    className="px-5 py-2.5 rounded-xl bg-[#0D4A35] text-white text-sm font-semibold hover:bg-[#116145] disabled:opacity-60 cursor-pointer"
                  >
                    {savingSettings ? 'Menyimpan...' : 'Simpan QRIS'}
                  </button>
                  {settings.qris_image_url && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteQris(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#FECACA] text-[#DC2626] text-xs font-semibold hover:bg-[#FEF2F2] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Hapus Gambar QRIS
                    </button>
                  )}
                </div>
              </div>

              <div className="lg:col-span-5 bg-white border border-[#DCE3DF] rounded-2xl p-6 text-center space-y-3">
                <p className="text-xs font-semibold text-[#7B8E85]">Preview Tampilan Checkout Pelanggan</p>
                <div className="rounded-2xl border border-[#DCE3DF] bg-[#F6F8F7] p-5 space-y-3">
                  <p className="text-sm font-bold text-[#0F1F18]">
                    {settings.qris_display_name || 'Nama Merchant QRIS'}
                  </p>
                  {settings.qris_description && (
                    <p className="text-[11px] text-[#4A5D54]">{settings.qris_description}</p>
                  )}
                  {settings.qris_image_url && isSafeUrl(settings.qris_image_url) ? (
                    <img
                      src={settings.qris_image_url}
                      alt="Preview QRIS"
                      className="w-56 h-56 object-contain mx-auto rounded-xl border border-[#DCE3DF] bg-white p-2"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-56 h-56 mx-auto rounded-xl border border-dashed border-[#DCE3DF] bg-white flex flex-col items-center justify-center text-[#7B8E85] gap-2">
                      <QrCode className="w-10 h-10 opacity-40" />
                      <span className="text-xs">Belum ada gambar QRIS</span>
                    </div>
                  )}
                  <p className="text-[11px] text-[#4A5D54] leading-relaxed">
                    {settings.payment_instructions}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: BANK ACCOUNTS MANAGEMENT */}
          {activeTab === 'banks' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-[#0F1F18]">Daftar Rekening Bank Transfer</h2>
                  <p className="text-xs text-[#4A5D54]">Tambahkan beberapa rekening bank (BCA, BRI, BNI, Mandiri, SeaBank, dll) yang tampil di checkout.</p>
                </div>
                <button
                  type="button"
                  onClick={openAddBank}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0D4A35] text-white text-xs font-semibold hover:bg-[#116145] self-start cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> Tambah Rekening Bank
                </button>
              </div>

              {banks.length === 0 ? (
                <div className="bg-white border border-dashed border-[#DCE3DF] rounded-2xl p-10 text-center space-y-3">
                  <Building2 className="w-10 h-10 text-[#9DB0A5] mx-auto" />
                  <p className="text-sm font-bold text-[#0F1F18]">Belum ada rekening bank dikonfigurasi</p>
                  <p className="text-xs text-[#4A5D54] max-w-md mx-auto">
                    Tidak ada rekening bank palsu/hardcode di aplikasi. Tambahkan rekening resmi platform Anda agar metode Transfer Bank aktif di halaman checkout.
                  </p>
                  <button
                    type="button"
                    onClick={openAddBank}
                    className="px-4 py-2 rounded-xl bg-[#0D4A35] text-white text-xs font-semibold cursor-pointer"
                  >
                    Tambah Rekening Pertama
                  </button>
                </div>
              ) : (
                <div className="grid md:grid-cols-2 gap-4">
                  {banks.map((b, idx) => (
                    <div key={b.id} className="bg-white border border-[#DCE3DF] rounded-2xl p-5 flex flex-col gap-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {b.bank_logo_url && isSafeUrl(b.bank_logo_url) ? (
                            <img
                              src={b.bank_logo_url}
                              alt={b.bank_name}
                              className="w-11 h-11 rounded-xl object-contain border border-[#EEF2F0] bg-[#F6F8F7] p-1 shrink-0"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <div className="w-11 h-11 rounded-xl bg-[#ECFDF5] text-[#0D4A35] flex items-center justify-center shrink-0">
                              <CreditCard className="w-5 h-5" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="text-sm font-bold text-[#0F1F18]">{b.bank_name}</p>
                              {b.is_default && (
                                <span className="px-2 py-0.5 rounded bg-[#ECFDF5] text-[#065F46] text-[10px] font-bold">
                                  DEFAULT
                                </span>
                              )}
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                  b.is_active ? 'bg-[#ECFDF5] text-[#16A34A]' : 'bg-[#F3F4F6] text-[#6B7280]'
                                }`}
                              >
                                {b.is_active ? 'AKTIF' : 'NONAKTIF'}
                              </span>
                            </div>
                            <p className="text-xs font-mono font-semibold text-[#0D4A35] mt-0.5">{b.account_number}</p>
                            <p className="text-xs text-[#4A5D54] truncate">a.n. {b.account_holder}</p>
                          </div>
                        </div>

                        <div className="flex flex-col gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveBankOrder(idx, -1)}
                            className="p-1 rounded border border-[#DCE3DF] disabled:opacity-30 cursor-pointer"
                            title="Naikkan urutan"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === banks.length - 1}
                            onClick={() => moveBankOrder(idx, 1)}
                            className="p-1 rounded border border-[#DCE3DF] disabled:opacity-30 cursor-pointer"
                            title="Turunkan urutan"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      {b.instructions && (
                        <p className="text-xs text-[#4A5D54] bg-[#F6F8F7] rounded-lg px-3 py-2">{b.instructions}</p>
                      )}

                      <div className="pt-2 border-t border-[#EEF2F0] flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => toggleBankActive(b)}
                          className="px-2.5 py-1 rounded-lg border border-[#DCE3DF] text-[11px] font-semibold cursor-pointer hover:bg-[#F6F8F7]"
                        >
                          {b.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                        {!b.is_default && (
                          <button
                            type="button"
                            onClick={() => setDefaultBank(b)}
                            className="px-2.5 py-1 rounded-lg border border-[#DCE3DF] text-[11px] font-semibold text-[#0D4A35] cursor-pointer hover:bg-[#ECFDF5]"
                          >
                            Set Default
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditBank(b)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#DCE3DF] text-[11px] font-semibold cursor-pointer hover:bg-[#F6F8F7]"
                        >
                          <Edit3 className="w-3 h-3" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteBank(b)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#FECACA] text-[#DC2626] text-[11px] font-semibold cursor-pointer hover:bg-[#FEF2F2] ml-auto"
                        >
                          <Trash2 className="w-3 h-3" /> Hapus
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: PAYMENT VERIFICATION QUEUE */}
          {activeTab === 'verification' && (
            <div className="space-y-5">
              <div className="bg-white border border-[#DCE3DF] rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-[#EEF2F0] flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold text-[#0F1F18]">Antrean Verifikasi Pembayaran (PENDING)</h2>
                    <p className="text-xs text-[#4A5D54]">Paket tidak pernah aktif otomatis saat upload bukti. Verifikasi hanya sekali secara atomik.</p>
                  </div>
                  <span className="text-xs font-mono font-bold text-[#D97706]">{pendingPayments.length} menunggu</span>
                </div>

                {pendingPayments.length === 0 ? (
                  <div className="p-10 text-center text-sm text-[#7B8E85]">
                    Tidak ada pembayaran baru yang menunggu verifikasi.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-[#EEF2F0] bg-[#F6F8F7] text-left text-xs text-[#7B8E85]">
                          <th className="py-3 px-4 font-medium">Payment ID</th>
                          <th className="py-3 px-4 font-medium">Pelanggan</th>
                          <th className="py-3 px-4 font-medium">Paket</th>
                          <th className="py-3 px-4 font-medium">Metode / Ref</th>
                          <th className="py-3 px-4 font-medium">Status</th>
                          <th className="py-3 px-4 text-right font-medium">Nominal</th>
                          <th className="py-3 px-4 text-right font-medium">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EEF2F0]">
                        {pendingPayments.map((p) => (
                          <tr key={p.id} className="hover:bg-[#F6F8F7]">
                            <td className="py-3 px-4">
                              <p className="font-mono text-xs font-bold text-[#0F1F18]">{p.payment_id}</p>
                              <p className="text-[11px] text-[#7B8E85]">{formatDateID(p.submitted_at, true)}</p>
                            </td>
                            <td className="py-3 px-4 text-xs">
                              <p className="font-semibold text-[#0F1F18]">{p.user_name}</p>
                              <p className="text-[#7B8E85]">{p.user_email}</p>
                              <p className="text-[#4A5D54]">{p.workspace_name}</p>
                            </td>
                            <td className="py-3 px-4 text-xs">
                              <p className="font-semibold">{p.plan_name_snapshot}</p>
                              <p className="text-[#7B8E85]">{p.billing_period === 'yearly' ? 'Tahunan' : 'Bulanan'}</p>
                            </td>
                            <td className="py-3 px-4 text-xs">
                              <p className="font-semibold">{p.payment_method === 'qris' ? 'QRIS' : `Bank ${p.bank_snapshot?.bank_name || ''}`}</p>
                              <p className="font-mono text-[11px] text-[#4A5D54]">{p.transfer_reference}</p>
                            </td>
                            <td className="py-3 px-4">
                              <span className={`inline-block px-2 py-0.5 rounded border text-[10px] font-bold ${STATUS_BADGE[p.status].cls}`}>
                                {p.status}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-[#0B2B20]">
                              {formatRupiah(p.total_amount)}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedPayment(p);
                                  setRejectReason('');
                                  setConfirmAction(null);
                                }}
                                className="px-3 py-1.5 rounded-lg bg-[#0D4A35] text-white text-xs font-semibold hover:bg-[#116145] cursor-pointer"
                              >
                                Periksa
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Legacy waiting_verification invoices section (non-destructive) */}
              {legacyPendingInvoices.length > 0 && (
                <div className="bg-white border border-[#DCE3DF] rounded-2xl overflow-hidden">
                  <div className="px-5 py-3 border-b border-[#EEF2F0] bg-[#F6F8F7]">
                    <h3 className="text-sm font-bold text-[#0F1F18]">Invoice Lama Menunggu Verifikasi ({legacyPendingInvoices.length})</h3>
                  </div>
                  <div className="divide-y divide-[#EEF2F0]">
                    {legacyPendingInvoices.map((inv) => (
                      <div key={inv.id} className="px-5 py-3 flex items-center justify-between gap-4 text-xs">
                        <div>
                          <p className="font-mono font-bold">{inv.invoiceNumber}</p>
                          <p className="text-[#4A5D54]">{inv.workspaceName} · {inv.userEmail} · {inv.packageName}</p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-mono font-bold">{formatRupiah(inv.totalAmount)}</span>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedLegacyInv(inv);
                              setLegacyNote('');
                            }}
                            className="text-[#0D4A35] font-semibold hover:underline cursor-pointer"
                          >
                            Periksa
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 5: PAYMENT HISTORY */}
          {activeTab === 'history' && (
            <div className="space-y-4">
              <div className="bg-white border border-[#DCE3DF] rounded-2xl p-4 grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="sm:col-span-2 relative">
                  <Search className="w-4 h-4 text-[#7B8E85] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari Payment ID, nama, email, referensi..."
                    className="w-full rounded-xl border border-[#DCE3DF] pl-9 pr-3 py-2 text-xs focus:outline-none focus:border-[#0D4A35]"
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'ALL' | PaymentStatus)}
                  className="rounded-xl border border-[#DCE3DF] bg-white px-3 py-2 text-xs"
                >
                  <option value="ALL">Semua Status</option>
                  <option value="PENDING">PENDING</option>
                  <option value="VERIFIED">VERIFIED</option>
                  <option value="REJECTED">REJECTED</option>
                  <option value="EXPIRED">EXPIRED</option>
                </select>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="rounded-xl border border-[#DCE3DF] px-3 py-2 text-xs"
                  aria-label="Dari tanggal"
                />
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="rounded-xl border border-[#DCE3DF] px-3 py-2 text-xs"
                  aria-label="Sampai tanggal"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#DCE3DF] bg-white text-xs font-semibold hover:bg-[#F6F8F7] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Export CSV ({filteredPayments.length})
                </button>
              </div>

              <div className="bg-white border border-[#DCE3DF] rounded-2xl overflow-hidden">
                {filteredPayments.length === 0 ? (
                  <div className="p-10 text-center text-sm text-[#7B8E85]">Tidak ada riwayat pembayaran sesuai filter.</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-[#EEF2F0] bg-[#F6F8F7] text-left text-xs text-[#7B8E85]">
                          <th className="py-3 px-4 font-medium">Payment ID</th>
                          <th className="py-3 px-4 font-medium">Pelanggan</th>
                          <th className="py-3 px-4 font-medium">Paket</th>
                          <th className="py-3 px-4 font-medium">Metode</th>
                          <th className="py-3 px-4 font-medium">Status</th>
                          <th className="py-3 px-4 text-right font-medium">Total</th>
                          <th className="py-3 px-4 text-right font-medium">Detail</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EEF2F0]">
                        {filteredPayments.map((p) => (
                          <tr key={p.id} className="hover:bg-[#F6F8F7]">
                            <td className="py-3 px-4">
                              <p className="font-mono text-xs font-semibold">{p.payment_id}</p>
                              <p className="text-[11px] text-[#7B8E85]">{formatDateID(p.submitted_at, true)}</p>
                            </td>
                            <td className="py-3 px-4 text-xs">
                              <p className="font-semibold">{p.user_name}</p>
                              <p className="text-[#7B8E85]">{p.user_email}</p>
                            </td>
                            <td className="py-3 px-4 text-xs">{p.plan_name_snapshot} ({p.billing_period})</td>
                            <td className="py-3 px-4 text-xs">
                              {p.payment_method === 'qris' ? 'QRIS' : `Bank ${p.bank_snapshot?.bank_name || ''}`}
                            </td>
                            <td className="py-3 px-4">
                              <span className={`inline-block px-2 py-0.5 rounded border text-[10px] font-bold ${STATUS_BADGE[p.status].cls}`}>
                                {p.status}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                              {formatRupiah(p.total_amount)}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedPayment(p);
                                  setRejectReason(p.rejection_reason || '');
                                  setConfirmAction(null);
                                }}
                                className="text-xs font-semibold text-[#0D4A35] hover:underline cursor-pointer"
                              >
                                Lihat
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 6: REVENUE REPORTS */}
          {activeTab === 'revenue' && (
            <div className="space-y-6">
              <div className="bg-white border border-[#DCE3DF] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-[#0F1F18]">Laporan Pendapatan Langganan (Hanya VERIFIED)</h2>
                  <p className="text-xs text-[#4A5D54]">Pembayaran PENDING, REJECTED, dan EXPIRED tidak dihitung sebagai pendapatan.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="rounded-xl border border-[#DCE3DF] px-3 py-1.5 text-xs"
                  />
                  <span className="text-xs text-[#7B8E85]">s.d.</span>
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="rounded-xl border border-[#DCE3DF] px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#0D4A35] text-white text-xs font-semibold hover:bg-[#116145] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Export CSV
                  </button>
                </div>
              </div>

              <div className="grid lg:grid-cols-12 gap-6">
                <div className="lg:col-span-8 bg-white border border-[#DCE3DF] rounded-2xl p-6">
                  <h3 className="text-sm font-bold text-[#0F1F18] mb-4">Grafik Pendapatan Terverifikasi Harian</h3>
                  {revenueChartData.length === 0 ? (
                    <div className="h-64 flex items-center justify-center text-xs text-[#7B8E85]">
                      Belum ada transaksi VERIFIED pada rentang tanggal ini.
                    </div>
                  ) : (
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={revenueChartData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#EEF2F0" />
                          <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#4A5D54' }} />
                          <YAxis tick={{ fontSize: 11, fill: '#4A5D54' }} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                          <Tooltip formatter={(val: unknown) => formatRupiah(Number(val) || 0)} />
                          <Bar dataKey="revenue" fill="#0D4A35" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>

                <div className="lg:col-span-4 bg-white border border-[#DCE3DF] rounded-2xl p-6 space-y-3">
                  <h3 className="text-sm font-bold text-[#0F1F18]">Pendapatan per Paket</h3>
                  {revenueByPlan.length === 0 ? (
                    <p className="text-xs text-[#7B8E85] py-8 text-center">Belum ada data verified.</p>
                  ) : (
                    <div className="divide-y divide-[#EEF2F0]">
                      {revenueByPlan.map((row) => (
                        <div key={row.plan} className="py-3 flex items-center justify-between text-xs">
                          <div>
                            <p className="font-bold text-[#0F1F18]">{row.plan}</p>
                            <p className="text-[#7B8E85]">{row.count} transaksi verified</p>
                          </div>
                          <span className="font-mono font-bold text-[#0D4A35] tabular-nums">
                            {formatRupiah(row.total)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Bank Account Add/Edit Modal */}
      <Modal
        open={bankModalOpen}
        onClose={() => setBankModalOpen(false)}
        title={editingBank ? 'Edit Rekening Bank' : 'Tambah Rekening Bank'}
      >
        <form onSubmit={saveBank} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Bank *</label>
              <select
                value={bankChoice}
                onChange={(e) => setBankChoice(e.target.value)}
                className="w-full rounded-xl border border-[#DCE3DF] bg-white px-3 py-2 text-xs"
              >
                {BANK_OPTIONS.map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
            </div>
            {bankChoice === 'Other' && (
              <div>
                <label className="block text-xs font-semibold mb-1">Nama Bank *</label>
                <input
                  type="text"
                  required
                  value={customBankName}
                  onChange={(e) => setCustomBankName(e.target.value)}
                  placeholder="Nama bank lainnya"
                  className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-xs"
                />
              </div>
            )}
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Nama Pemilik Rekening *</label>
            <input
              type="text"
              required
              value={accountHolder}
              onChange={(e) => setAccountHolder(e.target.value)}
              placeholder="Contoh: PT SOULERA INDONESIA"
              className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Nomor Rekening *</label>
            <input
              type="text"
              required
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              placeholder="Masukkan nomor rekening"
              className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-xs font-mono"
            />
          </div>
          <ImagePickerField
            label="Logo Bank (Opsional)"
            value={bankLogoUrl}
            onChange={setBankLogoUrl}
            maxDim={256}
            uploadFolder="payment_assets/banks"
            previewClassName="w-16 h-16"
          />
          <div>
            <label className="block text-xs font-semibold mb-1">Instruksi Pembayaran</label>
            <textarea
              rows={2}
              value={bankInstructions}
              onChange={(e) => setBankInstructions(e.target.value)}
              placeholder="Contoh: Transfer sesuai nominal lalu unggah bukti transfer."
              className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-xs"
            />
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs font-semibold">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={bankActive} onChange={(e) => setBankActive(e.target.checked)} className="accent-[#0D4A35]" />
              Aktif
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={bankDefault} onChange={(e) => setBankDefault(e.target.checked)} className="accent-[#0D4A35]" />
              Set sebagai Default
            </label>
          </div>
          <button
            type="submit"
            disabled={savingBank}
            className="w-full py-2.5 rounded-xl bg-[#0D4A35] text-white text-sm font-semibold hover:bg-[#116145] disabled:opacity-60 cursor-pointer"
          >
            {savingBank ? 'Menyimpan...' : editingBank ? 'Simpan Perubahan' : 'Tambahkan Rekening'}
          </button>
        </form>
      </Modal>

      {/* Confirm Delete Bank Modal */}
      <Modal
        open={!!confirmDeleteBank}
        onClose={() => setConfirmDeleteBank(null)}
        title="Hapus Rekening Bank?"
        maxWidth="max-w-sm"
      >
        <div className="space-y-4 text-xs text-[#4A5D54]">
          <p>
            Rekening <strong className="text-[#0F1F18]">{confirmDeleteBank?.bank_name} ({confirmDeleteBank?.account_number})</strong> akan dihapus permanen dan tidak lagi tampil di checkout.
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setConfirmDeleteBank(null)}
              className="py-2 rounded-xl border border-[#DCE3DF] font-semibold cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={deleteBankConfirmed}
              className="py-2 rounded-xl bg-[#DC2626] text-white font-semibold cursor-pointer"
            >
              Ya, Hapus
            </button>
          </div>
        </div>
      </Modal>

      {/* Confirm Delete QRIS Modal */}
      <Modal
        open={confirmDeleteQris}
        onClose={() => setConfirmDeleteQris(false)}
        title="Hapus Gambar QRIS?"
        maxWidth="max-w-sm"
      >
        <div className="space-y-4 text-xs text-[#4A5D54]">
          <p>Gambar QRIS saat ini akan dihapus dan pelanggan tidak dapat melakukan scan hingga gambar baru diunggah.</p>
          <div className="grid grid-cols-2 gap-2.5">
            <button type="button" onClick={() => setConfirmDeleteQris(false)} className="py-2 rounded-xl border border-[#DCE3DF] font-semibold cursor-pointer">
              Batal
            </button>
            <button
              type="button"
              onClick={async () => {
                await persistSettings({ qris_image_url: '', qris_enabled: false }, 'Gambar QRIS berhasil dihapus.');
                setConfirmDeleteQris(false);
              }}
              className="py-2 rounded-xl bg-[#DC2626] text-white font-semibold cursor-pointer"
            >
              Ya, Hapus
            </button>
          </div>
        </div>
      </Modal>

      {/* Payment Verification & Detail Modal */}
      <Modal
        open={!!selectedPayment}
        onClose={() => {
          setSelectedPayment(null);
          setConfirmAction(null);
        }}
        title={`Pembayaran ${selectedPayment?.payment_id || ''}`}
        subtitle={`Status: ${selectedPayment?.status || ''}`}
        maxWidth="max-w-lg"
      >
        {selectedPayment && (
          <div className="space-y-4">
            <div className="rounded-xl bg-[#F6F8F7] border border-[#EEF2F0] p-4 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-[#7B8E85]">Customer</span>
                <span className="font-semibold text-[#0F1F18]">{selectedPayment.user_name} ({selectedPayment.user_email})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#7B8E85]">Workspace</span>
                <span className="font-semibold">{selectedPayment.workspace_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#7B8E85]">Paket</span>
                <span className="font-semibold">
                  {selectedPayment.plan_name_snapshot} ({selectedPayment.billing_period === 'yearly' ? 'Tahunan' : 'Bulanan'})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#7B8E85]">Metode</span>
                <span className="font-semibold">
                  {selectedPayment.payment_method === 'qris' ? 'QRIS' : `Bank Transfer (${selectedPayment.bank_snapshot?.bank_name || '-'})`}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#7B8E85]">Nomor Referensi</span>
                <span className="font-mono font-bold text-[#0F1F18]">{selectedPayment.transfer_reference}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#7B8E85]">Waktu Kirim</span>
                <span>{formatDateID(selectedPayment.submitted_at, true)}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-[#DCE3DF] text-sm">
                <span className="font-bold">Total Pembayaran</span>
                <span className="font-mono font-extrabold text-[#0D4A35]">{formatRupiah(selectedPayment.total_amount)}</span>
              </div>
            </div>

            {selectedPayment.payment_proof_url && isSafeUrl(selectedPayment.payment_proof_url) ? (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-[#0F1F18]">Bukti Pembayaran</p>
                <img
                  src={selectedPayment.payment_proof_url}
                  alt="Bukti pembayaran"
                  className="w-full max-h-80 object-contain rounded-xl border border-[#DCE3DF] bg-[#F6F8F7]"
                  referrerPolicy="no-referrer"
                />
              </div>
            ) : (
              <p className="text-xs text-[#7B8E85] text-center py-4">Tidak ada gambar bukti pembayaran.</p>
            )}

            {selectedPayment.status === 'PENDING' ? (
              <div className="space-y-3 pt-2 border-t border-[#EEF2F0]">
                <div>
                  <label className="block text-xs font-semibold mb-1">Alasan Penolakan (wajib jika menolak)</label>
                  <input
                    type="text"
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Contoh: Nominal transfer tidak sesuai / bukti buram"
                    className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-xs"
                  />
                </div>

                {confirmAction === null ? (
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        if (!rejectReason.trim()) {
                          showToast('Isi alasan penolakan terlebih dahulu.', 'error');
                          return;
                        }
                        setConfirmAction('reject');
                      }}
                      className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-[#DC2626] text-xs font-bold cursor-pointer"
                    >
                      <XCircle className="w-4 h-4" /> REJECT
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmAction('verify')}
                      className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#0D4A35] text-white text-xs font-bold hover:bg-[#116145] cursor-pointer"
                    >
                      <Check className="w-4 h-4" /> VERIFY & AKTIFKAN
                    </button>
                  </div>
                ) : (
                  <div className="rounded-xl p-3.5 border border-[#DCE3DF] bg-[#F6F8F7] space-y-2.5 text-xs">
                    <p className="font-semibold text-[#0F1F18]">
                      {confirmAction === 'verify'
                        ? `Konfirmasi verifikasi ${selectedPayment.payment_id}? Langganan ${selectedPayment.plan_name_snapshot} akan aktif/diperpanjang otomatis.`
                        : `Konfirmasi penolakan ${selectedPayment.payment_id} dengan alasan "${rejectReason}"?`}
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={processing}
                        onClick={() => setConfirmAction(null)}
                        className="py-2 rounded-lg border border-[#DCE3DF] bg-white font-semibold cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        disabled={processing}
                        onClick={() =>
                          confirmAction === 'verify'
                            ? executeVerify(selectedPayment)
                            : executeReject(selectedPayment)
                        }
                        className={`py-2 rounded-lg text-white font-semibold cursor-pointer ${
                          confirmAction === 'verify' ? 'bg-[#0D4A35]' : 'bg-[#DC2626]'
                        }`}
                      >
                        {processing ? 'Memproses...' : confirmAction === 'verify' ? 'Ya, Verifikasi' : 'Ya, Tolak'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl bg-[#F6F8F7] p-3.5 text-xs space-y-1">
                <p>
                  <Clock className="w-3.5 h-3.5 inline mr-1" />
                  Status akhir: <strong className="uppercase">{selectedPayment.status}</strong>
                </p>
                {selectedPayment.verified_at && <p>Diproses pada: {formatDateID(selectedPayment.verified_at, true)}</p>}
                {selectedPayment.verified_by && <p className="font-mono text-[11px] text-[#7B8E85]">Admin ID: {selectedPayment.verified_by}</p>}
                {selectedPayment.rejection_reason && (
                  <p className="text-[#DC2626]">Alasan ditolak: {selectedPayment.rejection_reason}</p>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Legacy Invoice Modal */}
      <Modal
        open={!!selectedLegacyInv}
        onClose={() => setSelectedLegacyInv(null)}
        title={`Invoice Lama ${selectedLegacyInv?.invoiceNumber || ''}`}
      >
        {selectedLegacyInv && (
          <div className="space-y-4">
            <div className="text-xs space-y-1 bg-[#F6F8F7] p-3.5 rounded-xl">
              <p><strong>Bisnis:</strong> {selectedLegacyInv.workspaceName}</p>
              <p><strong>Paket:</strong> {selectedLegacyInv.packageName} ({selectedLegacyInv.billingPeriod})</p>
              <p><strong>Nominal:</strong> <span className="font-mono font-bold">{formatRupiah(selectedLegacyInv.totalAmount)}</span></p>
            </div>
            {selectedLegacyInv.proofUrl && isSafeUrl(selectedLegacyInv.proofUrl) && (
              <img
                src={selectedLegacyInv.proofUrl}
                alt="Bukti bayar lama"
                className="w-full max-h-64 object-contain rounded-xl border border-[#DCE3DF]"
                referrerPolicy="no-referrer"
              />
            )}
            <input
              type="text"
              value={legacyNote}
              onChange={(e) => setLegacyNote(e.target.value)}
              placeholder="Catatan admin"
              className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={processing}
                onClick={() => handleLegacyAction(selectedLegacyInv, 'rejected')}
                className="inline-flex items-center justify-center gap-1 py-2.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-[#DC2626] text-xs font-semibold cursor-pointer"
              >
                <X className="w-4 h-4" /> Tolak
              </button>
              <button
                type="button"
                disabled={processing}
                onClick={() => handleLegacyAction(selectedLegacyInv, 'paid')}
                className="inline-flex items-center justify-center gap-1 py-2.5 rounded-xl bg-[#0D4A35] text-white text-xs font-semibold cursor-pointer"
              >
                <Check className="w-4 h-4" /> Setujui
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
