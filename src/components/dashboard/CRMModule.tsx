import React, { useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { Edit2, Plus, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { formatRupiah, makeId } from '../../lib/utils';
import { Customer, Supplier } from '../../types';
import { Modal } from '../Modal';
import { useToast } from '../Toast';
import { FeatureGate } from './FeatureGate';

interface CRMModuleProps {
  workspaceId: string;
  mode: 'customers' | 'suppliers';
  customers: Customer[];
  suppliers: Supplier[];
  allowed: boolean;
  onUpgrade: () => void;
  onRefresh: () => Promise<void>;
}

export const CRMModule: React.FC<CRMModuleProps> = ({
  workspaceId,
  mode,
  customers,
  suppliers,
  allowed,
  onUpgrade,
  onRefresh,
}) => {
  const { showToast } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [balance, setBalance] = useState(0);
  const [total, setTotal] = useState(0);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  if (!allowed) {
    return (
      <FeatureGate
        title={mode === 'customers' ? 'Manajemen Pelanggan (CRM)' : 'Manajemen Supplier'}
        description={
          mode === 'customers'
            ? 'Catat data pelanggan, riwayat transaksi, total belanja, dan pantau piutang dengan rapi.'
            : 'Kelola database supplier, riwayat pembelian stok, dan saldo hutang usaha.'
        }
        requiredPlan="paket PRO"
        onUpgrade={onUpgrade}
      />
    );
  }

  const openNew = () => {
    setEditingId(null);
    setName('');
    setPhone('');
    setEmail('');
    setAddress('');
    setBalance(0);
    setTotal(0);
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (item: Customer | Supplier) => {
    setEditingId(item.id);
    setName(item.name);
    setPhone(item.phone || '');
    setEmail(item.email || '');
    setAddress(item.address || '');
    setBalance(mode === 'customers' ? (item as Customer).debtBalance || 0 : (item as Supplier).payableBalance || 0);
    setTotal(mode === 'customers' ? (item as Customer).totalSpent || 0 : (item as Supplier).totalPurchased || 0);
    setNotes(item.notes || '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    const colName = mode === 'customers' ? 'customers' : 'suppliers';
    try {
      const payload =
        mode === 'customers'
          ? {
              name: name.trim(),
              phone: phone.trim(),
              email: email.trim(),
              address: address.trim(),
              debtBalance: Math.max(0, balance),
              totalSpent: Math.max(0, total),
              notes: notes.trim(),
              updatedAt: serverTimestamp(),
            }
          : {
              name: name.trim(),
              phone: phone.trim(),
              email: email.trim(),
              address: address.trim(),
              payableBalance: Math.max(0, balance),
              totalPurchased: Math.max(0, total),
              notes: notes.trim(),
              updatedAt: serverTimestamp(),
            };

      if (editingId) {
        await updateDoc(doc(db, colName, editingId), payload);
        showToast('Data berhasil diperbarui.');
      } else {
        const id = makeId(mode === 'customers' ? 'cust' : 'sup');
        await setDoc(doc(db, colName, id), {
          id,
          workspaceId,
          ...payload,
          ...(mode === 'customers' ? { transactionCount: 0 } : {}),
          createdAt: serverTimestamp(),
        });
        showToast('Data baru berhasil ditambahkan.');
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, colName);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const colName = mode === 'customers' ? 'customers' : 'suppliers';
    try {
      await deleteDoc(doc(db, colName, id));
      showToast('Data berhasil dihapus.');
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `${colName}/${id}`);
    }
  };

  const rows = mode === 'customers' ? customers : suppliers;
  const totalBalance = rows.reduce(
    (s, r) => s + (mode === 'customers' ? (r as Customer).debtBalance || 0 : (r as Supplier).payableBalance || 0),
    0
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0B2B20]">
            {mode === 'customers' ? 'Data Pelanggan' : 'Data Supplier'}
          </h1>
          <p className="text-sm text-[#4A5D54]">
            {rows.length} {mode === 'customers' ? 'pelanggan' : 'supplier'} · Total {mode === 'customers' ? 'piutang' : 'hutang'}:{' '}
            <span className="font-mono tabular-nums font-semibold text-[#0F1F18]">{formatRupiah(totalBalance)}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0D4A35] text-white text-sm font-semibold hover:bg-[#116145] self-start cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Tambah {mode === 'customers' ? 'Pelanggan' : 'Supplier'}
        </button>
      </div>

      <div className="bg-white border border-[#DCE3DF] rounded-2xl overflow-hidden">
        {rows.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#7B8E85]">
            Belum ada data {mode === 'customers' ? 'pelanggan' : 'supplier'}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#EEF2F0] bg-[#F6F8F7] text-left text-xs text-[#7B8E85]">
                  <th className="py-3 px-4 font-medium">Nama</th>
                  <th className="py-3 px-4 font-medium">Kontak</th>
                  <th className="py-3 px-4 text-right font-medium">
                    {mode === 'customers' ? 'Total Belanja' : 'Total Pembelian'}
                  </th>
                  <th className="py-3 px-4 text-right font-medium">
                    {mode === 'customers' ? 'Piutang' : 'Hutang'}
                  </th>
                  <th className="py-3 px-4 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F0]">
                {rows.map((item) => {
                  const spent = mode === 'customers' ? (item as Customer).totalSpent || 0 : (item as Supplier).totalPurchased || 0;
                  const debt = mode === 'customers' ? (item as Customer).debtBalance || 0 : (item as Supplier).payableBalance || 0;
                  return (
                    <tr key={item.id} className="hover:bg-[#F6F8F7]">
                      <td className="py-3 px-4 font-semibold text-[#0F1F18]">{item.name}</td>
                      <td className="py-3 px-4 text-xs text-[#4A5D54]">
                        {item.phone || '-'}
                        {item.email ? ` · ${item.email}` : ''}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#0D4A35]">
                        {formatRupiah(spent)}
                      </td>
                      <td className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${debt > 0 ? 'text-[#DC2626]' : 'text-[#7B8E85]'}`}>
                        {formatRupiah(debt)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button type="button" onClick={() => openEdit(item)} className="p-1.5 rounded-lg text-[#4A5D54] hover:bg-[#EEF2F0] cursor-pointer">
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button type="button" onClick={() => handleDelete(item.id)} className="p-1.5 rounded-lg text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={`${editingId ? 'Edit' : 'Tambah'} ${mode === 'customers' ? 'Pelanggan' : 'Supplier'}`}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Nama *</label>
            <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Telepon / WhatsApp</label>
              <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Email</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Alamat</label>
            <input type="text" value={address} onChange={(e) => setAddress(e.target.value)} className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">
                {mode === 'customers' ? 'Piutang (Rp)' : 'Hutang (Rp)'}
              </label>
              <input type="number" min={0} value={balance} onChange={(e) => setBalance(Number(e.target.value) || 0)} className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm font-mono tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                {mode === 'customers' ? 'Total Belanja (Rp)' : 'Total Pembelian (Rp)'}
              </label>
              <input type="number" min={0} value={total} onChange={(e) => setTotal(Number(e.target.value) || 0)} className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm font-mono tabular-nums" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Catatan</label>
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm" />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 rounded-xl bg-[#0D4A35] text-white text-sm font-semibold hover:bg-[#116145] cursor-pointer"
          >
            {saving ? 'Menyimpan...' : 'Simpan'}
          </button>
        </form>
      </Modal>
    </div>
  );
};
