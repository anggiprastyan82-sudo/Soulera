import React, { useMemo, useState } from 'react';
import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { Printer, Search, Eye, RotateCcw } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { formatDateID, formatRupiah, makeId } from '../../lib/utils';
import { Transaction, Workspace } from '../../types';
import { Modal } from '../Modal';
import { useToast } from '../Toast';

interface TransactionsModuleProps {
  workspace: Workspace;
  actorId: string;
  transactions: Transaction[];
  onRefresh: () => Promise<void>;
}

export const TransactionsModule: React.FC<TransactionsModuleProps> = ({
  workspace,
  actorId,
  transactions,
  onRefresh,
}) => {
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState('all');
  const [selected, setSelected] = useState<Transaction | null>(null);
  const [voiding, setVoiding] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((t) => {
      if (methodFilter !== 'all' && t.paymentMethod !== methodFilter) return false;
      if (
        q &&
        !t.receiptNumber.toLowerCase().includes(q) &&
        !(t.customerName || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [transactions, search, methodFilter]);

  const handleVoid = async (tx: Transaction) => {
    if (tx.status === 'voided') return;
    setVoiding(true);
    try {
      await runTransaction(db, async (txn) => {
        const txRef = doc(db, 'transactions', tx.id);
        const items = tx.itemsSummary || [];
        const prodSnaps = await Promise.all(
          items.map((item) => txn.get(doc(db, 'products', item.productId)))
        );
        txn.update(txRef, { status: 'voided', updatedAt: serverTimestamp() });
        for (let i = 0; i < items.length; i++) {
          const snap = prodSnaps[i];
          if (!snap.exists()) continue;
          const prevStock = Number(snap.data().stock ?? 0);
          const nextStock = prevStock + items[i].qty;
          txn.update(doc(db, 'products', items[i].productId), {
            stock: nextStock,
            updatedAt: serverTimestamp(),
          });
          const movId = makeId('mov');
          txn.set(doc(db, 'inventory_movements', movId), {
            id: movId,
            workspaceId: workspace.id,
            productId: items[i].productId,
            productName: items[i].name,
            type: 'adjustment',
            quantity: items[i].qty,
            previousStock: prevStock,
            newStock: nextStock,
            note: `Pembatalan struk ${tx.receiptNumber}`,
            referenceId: tx.id,
            actorId,
            createdAt: serverTimestamp(),
          });
        }
      });
      showToast(`Transaksi ${tx.receiptNumber} dibatalkan dan stok dikembalikan.`);
      setSelected(null);
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `transactions/${tx.id}`);
    } finally {
      setVoiding(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#0B2B20]">Riwayat Transaksi</h1>
        <p className="text-sm text-[#4A5D54]">{transactions.length} transaksi tercatat pada workspace ini.</p>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#7B8E85] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nomor struk atau pelanggan..."
            className="w-full rounded-xl border border-[#DCE3DF] bg-white pl-10 pr-4 py-2.5 text-sm"
          />
        </div>
        <select
          value={methodFilter}
          onChange={(e) => setMethodFilter(e.target.value)}
          className="rounded-xl border border-[#DCE3DF] bg-white px-3.5 py-2.5 text-sm"
        >
          <option value="all">Semua Metode</option>
          <option value="cash">Tunai</option>
          <option value="transfer">Transfer</option>
          <option value="qris">QRIS</option>
        </select>
      </div>

      <div className="bg-white border border-[#DCE3DF] rounded-2xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#7B8E85]">Belum ada transaksi ditemukan.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#EEF2F0] bg-[#F6F8F7] text-left text-xs text-[#7B8E85]">
                  <th className="py-3 px-4 font-medium">No. Struk</th>
                  <th className="py-3 px-4 font-medium">Waktu</th>
                  <th className="py-3 px-4 font-medium">Pelanggan</th>
                  <th className="py-3 px-4 font-medium">Metode</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 text-right font-medium">Total</th>
                  <th className="py-3 px-4 text-right font-medium">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F0]">
                {filtered.map((tx) => (
                  <tr key={tx.id} className="hover:bg-[#F6F8F7]">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-[#0F1F18]">{tx.receiptNumber}</td>
                    <td className="py-3 px-4 text-xs text-[#4A5D54] whitespace-nowrap">{formatDateID(tx.createdAt, true)}</td>
                    <td className="py-3 px-4 text-xs text-[#4A5D54]">{tx.customerName || 'Umum'}</td>
                    <td className="py-3 px-4 text-xs uppercase text-[#4A5D54]">{tx.paymentMethod}</td>
                    <td className="py-3 px-4 text-xs">
                      <span className={tx.status === 'completed' ? 'text-[#16A34A] font-medium' : 'text-[#DC2626] font-medium'}>
                        {tx.status === 'completed' ? 'Selesai' : 'Void'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#0F1F18]">
                      {formatRupiah(tx.total)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setSelected(tx)}
                        className="p-1.5 rounded-lg text-[#0D4A35] hover:bg-[#ECFDF5] cursor-pointer"
                        aria-label="Lihat detail struk"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={!!selected} onClose={() => setSelected(null)} title={`Detail ${selected?.receiptNumber || ''}`}>
        {selected && (
          <div className="space-y-4">
            <div className="border border-dashed border-[#C7D3CC] rounded-xl p-4 font-mono text-xs space-y-2 bg-[#F6F8F7]">
              <div className="pb-2 border-b border-dashed border-[#C7D3CC]">
                <p className="font-bold text-[#0F1F18]">{workspace.name}</p>
                <p className="text-[#7B8E85]">Kasir: {selected.cashierName || '-'} · {formatDateID(selected.createdAt, true)}</p>
              </div>
              {(selected.itemsSummary || []).map((item) => (
                <div key={item.productId} className="flex justify-between gap-2">
                  <span>{item.qty}x {item.name}</span>
                  <span className="tabular-nums">{formatRupiah(item.lineTotal)}</span>
                </div>
              ))}
              <div className="pt-2 border-t border-dashed border-[#C7D3CC] flex justify-between font-bold text-[#0F1F18]">
                <span>TOTAL</span>
                <span className="tabular-nums">{formatRupiah(selected.total)}</span>
              </div>
            </div>
            <div className="flex gap-2.5 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#0D4A35] text-white text-xs font-semibold cursor-pointer"
              >
                <Printer className="w-4 h-4" /> Cetak Struk
              </button>
              {selected.status === 'completed' && (
                <button
                  type="button"
                  disabled={voiding}
                  onClick={() => handleVoid(selected)}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-[#DC2626] text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className="w-4 h-4" /> Batalkan
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
