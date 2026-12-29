import React, { useState } from 'react';
import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { AlertTriangle, ArrowDownRight, ArrowUpRight, SlidersHorizontal } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { formatDateID, makeId } from '../../lib/utils';
import { InventoryMovement, Product } from '../../types';
import { Modal } from '../Modal';
import { useToast } from '../Toast';

interface InventoryModuleProps {
  workspaceId: string;
  actorId: string;
  products: Product[];
  movements: InventoryMovement[];
  onRefresh: () => Promise<void>;
}

export const InventoryModule: React.FC<InventoryModuleProps> = ({
  workspaceId,
  actorId,
  products,
  movements,
  onRefresh,
}) => {
  const { showToast } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [movType, setMovType] = useState<'in' | 'out' | 'opname' | 'adjustment'>('in');
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const lowStock = products.filter((p) => p.isActive && p.stock <= (p.minStock ?? 5));

  const openAdjust = (type: 'in' | 'out' | 'opname' | 'adjustment', productId?: string) => {
    setMovType(type);
    setSelectedProductId(productId || products[0]?.id || '');
    setQty(type === 'opname' ? (products.find((p) => p.id === (productId || products[0]?.id))?.stock ?? 0) : 1);
    setNote('');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProductId) return;
    setSaving(true);
    try {
      await runTransaction(db, async (txn) => {
        const prodRef = doc(db, 'products', selectedProductId);
        const snap = await txn.get(prodRef);
        if (!snap.exists()) throw new Error('Produk tidak ditemukan.');
        const pData = snap.data() as Product;
        const prevStock = Number(pData.stock ?? 0);

        let newStock = prevStock;
        let delta = qty;
        if (movType === 'in') {
          newStock = prevStock + Math.max(0, qty);
          delta = Math.max(0, qty);
        } else if (movType === 'out') {
          if (qty > prevStock) throw new Error(`Stok keluar melebihi stok tersedia (${prevStock}).`);
          newStock = prevStock - Math.max(0, qty);
          delta = -Math.max(0, qty);
        } else {
          // opname or adjustment sets absolute stock
          newStock = Math.max(0, qty);
          delta = newStock - prevStock;
        }

        txn.update(prodRef, { stock: newStock, updatedAt: serverTimestamp() });
        const movId = makeId('mov');
        txn.set(doc(db, 'inventory_movements', movId), {
          id: movId,
          workspaceId,
          productId: selectedProductId,
          productName: pData.name,
          type: movType,
          quantity: delta,
          previousStock: prevStock,
          newStock,
          note: note.trim() || `Update stok (${movType})`,
          actorId,
          createdAt: serverTimestamp(),
        });
      });
      showToast('Pergerakan stok berhasil disimpan.');
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      if (err instanceof Error && err.message.includes('Stok ')) {
        showToast(err.message, 'error');
      } else {
        handleFirestoreError(err, OperationType.WRITE, 'inventory_movements');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0B2B20]">Manajemen Stok</h1>
          <p className="text-sm text-[#4A5D54]">Stok masuk, keluar, penyesuaian, opname, dan riwayat audit.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => openAdjust('in')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0D4A35] text-white text-xs font-semibold hover:bg-[#116145] cursor-pointer"
          >
            <ArrowUpRight className="w-4 h-4" /> Stok Masuk
          </button>
          <button
            type="button"
            onClick={() => openAdjust('out')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#DCE3DF] bg-white text-[#0F1F18] text-xs font-semibold hover:bg-[#F6F8F7] cursor-pointer"
          >
            <ArrowDownRight className="w-4 h-4" /> Stok Keluar
          </button>
          <button
            type="button"
            onClick={() => openAdjust('opname')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#DCE3DF] bg-white text-[#0F1F18] text-xs font-semibold hover:bg-[#F6F8F7] cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4" /> Stock Opname
          </button>
        </div>
      </div>

      {lowStock.length > 0 && (
        <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-[#92400E]">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <span>
              <strong>{lowStock.length} produk</strong> berada di bawah atau sama dengan batas stok minimum.
            </span>
          </div>
          <button
            type="button"
            onClick={() => openAdjust('in', lowStock[0].id)}
            className="text-xs font-semibold text-[#92400E] underline self-start cursor-pointer"
          >
            Restok {lowStock[0].name}
          </button>
        </div>
      )}

      {/* Current stock table */}
      <div className="bg-white border border-[#DCE3DF] rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#EEF2F0]">
          <h2 className="text-sm font-bold text-[#0F1F18]">Ringkasan Stok Produk</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#EEF2F0] bg-[#F6F8F7] text-left text-xs text-[#7B8E85]">
                <th className="py-2.5 px-4 font-medium">Produk</th>
                <th className="py-2.5 px-4 font-medium">SKU</th>
                <th className="py-2.5 px-4 text-right font-medium">Stok Min</th>
                <th className="py-2.5 px-4 text-right font-medium">Stok Saat Ini</th>
                <th className="py-2.5 px-4 text-right font-medium">Aksi Cepat</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2F0]">
              {products.map((p) => (
                <tr key={p.id} className="hover:bg-[#F6F8F7]">
                  <td className="py-2.5 px-4 font-medium text-[#0F1F18]">{p.name}</td>
                  <td className="py-2.5 px-4 font-mono text-xs text-[#7B8E85]">{p.sku || '-'}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-[#7B8E85]">{p.minStock ?? 5}</td>
                  <td className={`py-2.5 px-4 text-right font-mono tabular-nums font-semibold ${p.stock <= (p.minStock ?? 5) ? 'text-[#DC2626]' : 'text-[#0D4A35]'}`}>
                    {p.stock} {p.unit || 'pcs'}
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => openAdjust('opname', p.id)}
                      className="text-xs font-semibold text-[#0D4A35] hover:underline cursor-pointer"
                    >
                      Sesuaikan
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Movement history */}
      <div className="bg-white border border-[#DCE3DF] rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#EEF2F0]">
          <h2 className="text-sm font-bold text-[#0F1F18]">Riwayat Pergerakan Stok</h2>
        </div>
        {movements.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#7B8E85]">Belum ada riwayat pergerakan stok.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#EEF2F0] bg-[#F6F8F7] text-left text-xs text-[#7B8E85]">
                  <th className="py-2.5 px-4 font-medium">Waktu</th>
                  <th className="py-2.5 px-4 font-medium">Produk</th>
                  <th className="py-2.5 px-4 font-medium">Jenis</th>
                  <th className="py-2.5 px-4 text-right font-medium">Perubahan</th>
                  <th className="py-2.5 px-4 text-right font-medium">Saldo Akhir</th>
                  <th className="py-2.5 px-4 font-medium">Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F0]">
                {movements.map((m) => (
                  <tr key={m.id}>
                    <td className="py-2.5 px-4 text-xs text-[#4A5D54] whitespace-nowrap">{formatDateID(m.createdAt, true)}</td>
                    <td className="py-2.5 px-4 font-medium text-[#0F1F18]">{m.productName || m.productId}</td>
                    <td className="py-2.5 px-4 text-xs uppercase text-[#4A5D54]">{m.type}</td>
                    <td className={`py-2.5 px-4 text-right font-mono tabular-nums font-semibold ${m.quantity >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                      {m.quantity >= 0 ? `+${m.quantity}` : m.quantity}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#0F1F18]">{m.newStock}</td>
                    <td className="py-2.5 px-4 text-xs text-[#4A5D54]">{m.note || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          movType === 'in'
            ? 'Catat Stok Masuk'
            : movType === 'out'
            ? 'Catat Stok Keluar'
            : 'Stock Opname / Penyesuaian'
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#0F1F18] mb-1">Produk</label>
            <select
              required
              value={selectedProductId}
              onChange={(e) => setSelectedProductId(e.target.value)}
              className="w-full rounded-xl border border-[#DCE3DF] bg-white px-3 py-2 text-sm"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} (Stok: {p.stock})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0F1F18] mb-1">
              {movType === 'in' ? 'Jumlah Masuk' : movType === 'out' ? 'Jumlah Keluar' : 'Stok Fisik Baru'}
            </label>
            <input
              type="number"
              required
              min={movType === 'in' || movType === 'out' ? 1 : 0}
              value={qty}
              onChange={(e) => setQty(Number(e.target.value) || 0)}
              className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0F1F18] mb-1">Catatan</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Contoh: Restok supplier minggu ke-4"
              className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 rounded-xl bg-[#0D4A35] text-white text-sm font-semibold hover:bg-[#116145] disabled:opacity-50 cursor-pointer"
          >
            {saving ? 'Menyimpan...' : 'Simpan Perubahan Stok'}
          </button>
        </form>
      </Modal>
    </div>
  );
};
