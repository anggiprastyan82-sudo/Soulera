import React, { useMemo, useState } from 'react';
import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { Minus, Plus, Printer, Download, Search, ShoppingBag, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { formatRupiah, isSafeUrl, makeId, makeReceiptNumber } from '../../lib/utils';
import {
  Category,
  Customer,
  PosPaymentMethod,
  Product,
  Transaction,
  Workspace,
} from '../../types';
import { Modal } from '../Modal';
import { useToast } from '../Toast';

interface POSModuleProps {
  workspace: Workspace;
  cashierId: string;
  cashierName: string;
  products: Product[];
  categories: Category[];
  customers: Customer[];
  canUseQris: boolean;
  canUseDiscount: boolean;
  onAfterSale: () => Promise<void>;
}

interface CartItem {
  product: Product;
  qty: number;
}

export const POSModule: React.FC<POSModuleProps> = ({
  workspace,
  cashierId,
  cashierName,
  products,
  categories,
  customers,
  canUseQris,
  canUseDiscount,
  onAfterSale,
}) => {
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('all');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [taxRate, setTaxRate] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PosPaymentMethod>('cash');
  const [paidInput, setPaidInput] = useState<string>('');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<Transaction | null>(null);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (!p.isActive) return false;
      if (categoryId !== 'all' && p.categoryId !== categoryId) return false;
      if (q && !p.name.toLowerCase().includes(q) && !(p.sku || '').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [products, search, categoryId]);

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.product.sellPrice * item.qty, 0),
    [cart]
  );
  const effectiveDiscount = canUseDiscount ? Math.min(Math.max(0, discountAmount), subtotal) : 0;
  const taxable = Math.max(0, subtotal - effectiveDiscount);
  const taxAmount = Math.round((taxable * Math.max(0, taxRate)) / 100);
  const total = taxable + taxAmount;
  const paidAmount = paymentMethod === 'cash' ? (paidInput === '' ? total : Number(paidInput) || 0) : total;
  const changeAmount = Math.max(0, paidAmount - total);

  const addToCart = (product: Product) => {
    if (product.stock <= 0) {
      showToast(`Stok ${product.name} sedang habis.`, 'error');
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.product.id === product.id);
      if (idx >= 0) {
        if (prev[idx].qty + 1 > product.stock) {
          showToast(`Stok ${product.name} tersisa ${product.stock}.`, 'error');
          return prev;
        }
        const copy = [...prev];
        copy[idx] = { ...copy[idx], qty: copy[idx].qty + 1 };
        return copy;
      }
      return [...prev, { product, qty: 1 }];
    });
  };

  const updateQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id !== productId) return item;
          const nextQty = item.qty + delta;
          if (nextQty > item.product.stock) {
            showToast(`Maksimal stok tersedia: ${item.product.stock}`, 'error');
            return item;
          }
          return { ...item, qty: nextQty };
        })
        .filter((i) => i.qty > 0)
    );
  };

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    if (paymentMethod === 'qris' && !canUseQris) {
      showToast('QRIS manual kasir tersedia mulai paket STARTER.', 'error');
      return;
    }
    if (paymentMethod === 'cash' && paidAmount < total) {
      showToast('Nominal pembayaran tunai kurang dari total tagihan.', 'error');
      return;
    }

    setSubmitting(true);
    const txId = makeId('tx');
    const receiptNumber = makeReceiptNumber();
    const customer = customers.find((c) => c.id === selectedCustomerId);

    try {
      const itemsSummary = cart.map((i) => ({
        productId: i.product.id,
        name: i.product.name,
        qty: i.qty,
        price: i.product.sellPrice,
        costPrice: i.product.costPrice || 0,
        lineTotal: i.product.sellPrice * i.qty,
      }));

      await runTransaction(db, async (txn) => {
        // 1. Read all product docs first and validate stock >= qty (prevents negative stock!)
        const prodSnaps = await Promise.all(
          cart.map((item) => txn.get(doc(db, 'products', item.product.id)))
        );

        for (let i = 0; i < cart.length; i++) {
          const snap = prodSnaps[i];
          if (!snap.exists()) {
            throw new Error(`Produk ${cart[i].product.name} tidak ditemukan.`);
          }
          const currentStock = Number(snap.data().stock ?? 0);
          if (currentStock < cart[i].qty) {
            throw new Error(`Stok ${cart[i].product.name} tidak mencukupi (tersisa ${currentStock}).`);
          }
        }

        // 2. Write transaction header
        const txPayload = {
          id: txId,
          workspaceId: workspace.id,
          receiptNumber,
          cashierId,
          cashierName,
          customerId: customer?.id || '',
          customerName: customer?.name || '',
          subtotal,
          discountAmount: effectiveDiscount,
          taxRate: Math.max(0, taxRate),
          taxAmount,
          total,
          paymentMethod,
          paidAmount,
          changeAmount,
          status: 'completed' as const,
          itemCount: cart.reduce((s, i) => s + i.qty, 0),
          itemsSummary,
          notes: notes.trim(),
          outletName: 'Outlet Utama',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        txn.set(doc(db, 'transactions', txId), txPayload);

        // 3. Decrement stock, write line items, and log inventory movements atomically
        for (let i = 0; i < cart.length; i++) {
          const item = cart[i];
          const prevStock = Number(prodSnaps[i].data()!.stock ?? 0);
          const nextStock = prevStock - item.qty;

          txn.update(doc(db, 'products', item.product.id), {
            stock: nextStock,
            updatedAt: serverTimestamp(),
          });

          const itemId = makeId('txi');
          txn.set(doc(db, 'transaction_items', itemId), {
            id: itemId,
            workspaceId: workspace.id,
            transactionId: txId,
            productId: item.product.id,
            productName: item.product.name,
            sku: item.product.sku || '',
            costPrice: item.product.costPrice || 0,
            unitPrice: item.product.sellPrice,
            quantity: item.qty,
            lineTotal: item.product.sellPrice * item.qty,
            createdAt: serverTimestamp(),
          });

          const movId = makeId('mov');
          txn.set(doc(db, 'inventory_movements', movId), {
            id: movId,
            workspaceId: workspace.id,
            productId: item.product.id,
            productName: item.product.name,
            type: 'sale',
            quantity: -item.qty,
            previousStock: prevStock,
            newStock: nextStock,
            note: `Penjualan ${receiptNumber}`,
            referenceId: txId,
            actorId: cashierId,
            createdAt: serverTimestamp(),
          });
        }

        // 4. Update customer stats if linked
        if (customer) {
          const custRef = doc(db, 'customers', customer.id);
          const custSnap = await txn.get(custRef);
          if (custSnap.exists()) {
            txn.update(custRef, {
              totalSpent: Number(custSnap.data().totalSpent || 0) + total,
              transactionCount: Number(custSnap.data().transactionCount || 0) + 1,
              updatedAt: serverTimestamp(),
            });
          }
        }
      });

      setReceipt({
        id: txId,
        workspaceId: workspace.id,
        receiptNumber,
        cashierId,
        cashierName,
        customerName: customer?.name || '',
        subtotal,
        discountAmount: effectiveDiscount,
        taxRate,
        taxAmount,
        total,
        paymentMethod,
        paidAmount,
        changeAmount,
        status: 'completed',
        itemCount: cart.reduce((s, i) => s + i.qty, 0),
        itemsSummary,
        notes: notes.trim(),
        createdAt: new Date().toISOString(),
      });
      setCart([]);
      setDiscountAmount(0);
      setPaidInput('');
      setNotes('');
      setSelectedCustomerId('');
      showToast(`Transaksi ${receiptNumber} berhasil disimpan.`);
      await onAfterSale();
    } catch (err) {
      if (err instanceof Error && (err.message.includes('Stok ') || err.message.includes('tidak ditemukan'))) {
        showToast(err.message, 'error');
      } else {
        handleFirestoreError(err, OperationType.WRITE, 'transactions/checkout');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const downloadReceiptTxt = (tx: Transaction) => {
    const lines = [
      workspace.name.toUpperCase(),
      workspace.address || '',
      `No. Struk: ${tx.receiptNumber}`,
      `Kasir: ${tx.cashierName || '-'}`,
      '--------------------------------',
      ...(tx.itemsSummary || []).map(
        (i) => `${i.name}\n  ${i.qty} x ${formatRupiah(i.price)} = ${formatRupiah(i.lineTotal)}`
      ),
      '--------------------------------',
      `Subtotal : ${formatRupiah(tx.subtotal)}`,
      tx.discountAmount ? `Diskon   : -${formatRupiah(tx.discountAmount)}` : '',
      tx.taxAmount ? `Pajak    : ${formatRupiah(tx.taxAmount)}` : '',
      `TOTAL    : ${formatRupiah(tx.total)}`,
      `Bayar (${tx.paymentMethod.toUpperCase()}): ${formatRupiah(tx.paidAmount || tx.total)}`,
      `Kembali  : ${formatRupiah(tx.changeAmount || 0)}`,
      '',
      'Terima kasih telah berbelanja!',
    ].filter(Boolean);
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${tx.receiptNumber}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="grid lg:grid-cols-12 gap-6 items-start">
      {/* Left: Catalog */}
      <div className="lg:col-span-7 xl:col-span-8 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#7B8E85] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama produk atau SKU..."
              className="w-full rounded-xl border border-[#DCE3DF] bg-white pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:border-[#0D4A35]"
            />
          </div>
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="rounded-xl border border-[#DCE3DF] bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#0D4A35]"
          >
            <option value="all">Semua Kategori</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>

        {filteredProducts.length === 0 ? (
          <div className="rounded-2xl border border-[#DCE3DF] bg-white p-12 text-center text-sm text-[#7B8E85]">
            Tidak ada produk yang cocok. Tambahkan produk di menu Produk terlebih dahulu.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {filteredProducts.map((p) => {
              const outOfStock = p.stock <= 0;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={outOfStock}
                  onClick={() => addToCart(p)}
                  className={`text-left rounded-xl border bg-white overflow-hidden flex flex-col transition-colors ${
                    outOfStock
                      ? 'opacity-50 border-[#EEF2F0] cursor-not-allowed'
                      : 'border-[#DCE3DF] hover:border-[#0D4A35] cursor-pointer'
                  }`}
                >
                  <div className="aspect-[4/3] bg-[#F6F8F7] flex items-center justify-center overflow-hidden">
                    {p.imageUrl && isSafeUrl(p.imageUrl) ? (
                      <img src={p.imageUrl} alt={p.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    ) : (
                      <ShoppingBag className="w-7 h-7 text-[#9DB0A5]" />
                    )}
                  </div>
                  <div className="p-3 flex-1 flex flex-col">
                    <p className="text-[11px] text-[#7B8E85] truncate">{p.categoryName || 'Umum'}</p>
                    <p className="text-sm font-semibold text-[#0F1F18] line-clamp-2 mt-0.5">{p.name}</p>
                    <div className="mt-auto pt-2 flex items-center justify-between gap-2">
                      <span className="text-sm font-bold font-mono tabular-nums text-[#0D4A35]">
                        {formatRupiah(p.sellPrice)}
                      </span>
                      <span className={`text-[11px] font-mono tabular-nums ${outOfStock ? 'text-[#DC2626]' : 'text-[#7B8E85]'}`}>
                        {p.stock}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Right: Cart & Payment */}
      <div className="lg:col-span-5 xl:col-span-4 bg-white border border-[#DCE3DF] rounded-2xl p-5 space-y-4 lg:sticky lg:top-20">
        <div className="flex items-center justify-between border-b border-[#EEF2F0] pb-3">
          <h2 className="text-base font-bold text-[#0F1F18]">Keranjang Kasir</h2>
          {cart.length > 0 && (
            <button
              type="button"
              onClick={() => setCart([])}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#DC2626] hover:underline cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> Kosongkan
            </button>
          )}
        </div>

        <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
          {cart.length === 0 ? (
            <p className="text-xs text-[#7B8E85] py-8 text-center">Pilih produk untuk mulai transaksi.</p>
          ) : (
            cart.map((item) => (
              <div key={item.product.id} className="flex items-center gap-3 pb-2.5 border-b border-[#EEF2F0]">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-[#0F1F18] truncate">{item.product.name}</p>
                  <p className="text-xs font-mono tabular-nums text-[#7B8E85]">
                    {formatRupiah(item.product.sellPrice)}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateQty(item.product.id, -1)}
                    className="w-7 h-7 rounded-lg border border-[#DCE3DF] flex items-center justify-center hover:bg-[#F6F8F7] cursor-pointer"
                    aria-label="Kurangi"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-6 text-center text-xs font-mono tabular-nums font-semibold">
                    {item.qty}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateQty(item.product.id, 1)}
                    className="w-7 h-7 rounded-lg border border-[#DCE3DF] flex items-center justify-center hover:bg-[#F6F8F7] cursor-pointer"
                    aria-label="Tambah"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {customers.length > 0 && (
          <div>
            <label className="block text-[11px] font-semibold text-[#4A5D54] mb-1">Pelanggan (Opsional)</label>
            <select
              value={selectedCustomerId}
              onChange={(e) => setSelectedCustomerId(e.target.value)}
              className="w-full rounded-lg border border-[#DCE3DF] bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#0D4A35]"
            >
              <option value="">Pelanggan Umum</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-[#4A5D54] mb-1">
              Diskon (Rp) {!canUseDiscount && '· Pro'}
            </label>
            <input
              type="number"
              min={0}
              disabled={!canUseDiscount}
              value={discountAmount}
              onChange={(e) => setDiscountAmount(Number(e.target.value) || 0)}
              className="w-full rounded-lg border border-[#DCE3DF] px-3 py-1.5 text-xs font-mono tabular-nums disabled:bg-[#F6F8F7]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#4A5D54] mb-1">Pajak (%)</label>
            <input
              type="number"
              min={0}
              max={100}
              value={taxRate}
              onChange={(e) => setTaxRate(Number(e.target.value) || 0)}
              className="w-full rounded-lg border border-[#DCE3DF] px-3 py-1.5 text-xs font-mono tabular-nums"
            />
          </div>
        </div>

        {/* Payment Method */}
        <div>
          <label className="block text-[11px] font-semibold text-[#4A5D54] mb-1.5">Metode Pembayaran</label>
          <div className="grid grid-cols-3 gap-2">
            {(['cash', 'transfer', 'qris'] as PosPaymentMethod[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setPaymentMethod(m)}
                className={`py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  paymentMethod === m
                    ? 'bg-[#0D4A35] text-white border-[#0D4A35]'
                    : 'bg-white text-[#4A5D54] border-[#DCE3DF] hover:bg-[#F6F8F7]'
                }`}
              >
                {m === 'cash' ? 'Tunai' : m === 'transfer' ? 'Transfer' : 'QRIS'}
              </button>
            ))}
          </div>
          {paymentMethod === 'qris' && !canUseQris && (
            <p className="mt-1.5 text-[11px] text-[#B45309]">
              QRIS manual di kasir aktif mulai paket STARTER.
            </p>
          )}
        </div>

        {paymentMethod === 'cash' && (
          <div>
            <label className="block text-[11px] font-semibold text-[#4A5D54] mb-1">Nominal Diterima (Rp)</label>
            <input
              type="number"
              min={0}
              value={paidInput}
              onChange={(e) => setPaidInput(e.target.value)}
              placeholder={String(total)}
              className="w-full rounded-lg border border-[#DCE3DF] px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:border-[#0D4A35]"
            />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {[total, 20000, 50000, 100000].map((v, idx) => (
                <button
                  key={`${v}_${idx}`}
                  type="button"
                  onClick={() => setPaidInput(String(v))}
                  className="px-2.5 py-1 rounded-md border border-[#DCE3DF] text-[11px] font-mono tabular-nums text-[#0F1F18] hover:bg-[#F6F8F7] cursor-pointer"
                >
                  {idx === 0 ? 'Uang Pas' : formatRupiah(v)}
                </button>
              ))}
            </div>
          </div>
        )}

        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Catatan transaksi (opsional)"
          className="w-full rounded-lg border border-[#DCE3DF] px-3 py-2 text-xs focus:outline-none focus:border-[#0D4A35]"
        />

        <div className="pt-3 border-t border-[#EEF2F0] space-y-1.5 text-sm">
          <div className="flex justify-between text-[#4A5D54] text-xs">
            <span>Subtotal</span>
            <span className="font-mono tabular-nums">{formatRupiah(subtotal)}</span>
          </div>
          {effectiveDiscount > 0 && (
            <div className="flex justify-between text-[#16A34A] text-xs">
              <span>Diskon</span>
              <span className="font-mono tabular-nums">-{formatRupiah(effectiveDiscount)}</span>
            </div>
          )}
          {taxAmount > 0 && (
            <div className="flex justify-between text-[#4A5D54] text-xs">
              <span>Pajak ({taxRate}%)</span>
              <span className="font-mono tabular-nums">{formatRupiah(taxAmount)}</span>
            </div>
          )}
          <div className="flex justify-between font-bold text-base text-[#0B2B20] pt-1">
            <span>Total</span>
            <span className="font-mono tabular-nums">{formatRupiah(total)}</span>
          </div>
          {paymentMethod === 'cash' && paidAmount >= total && cart.length > 0 && (
            <div className="flex justify-between text-xs text-[#0D4A35] font-semibold">
              <span>Kembalian</span>
              <span className="font-mono tabular-nums">{formatRupiah(changeAmount)}</span>
            </div>
          )}
        </div>

        <button
          type="button"
          disabled={cart.length === 0 || submitting}
          onClick={handleCheckout}
          className="w-full py-3 rounded-xl bg-[#0D4A35] text-white text-sm font-semibold hover:bg-[#116145] disabled:opacity-50 transition-colors cursor-pointer"
        >
          {submitting ? 'Menyimpan Transaksi...' : `Bayar ${formatRupiah(total)}`}
        </button>
      </div>

      {/* Receipt Modal */}
      <Modal
        open={!!receipt}
        onClose={() => setReceipt(null)}
        title="Struk Transaksi Berhasil"
        subtitle={receipt?.receiptNumber}
        maxWidth="max-w-sm"
      >
        {receipt && (
          <div className="space-y-4">
            <div className="border border-dashed border-[#C7D3CC] rounded-xl p-4 font-mono text-xs space-y-2 bg-[#F6F8F7]">
              <div className="text-center pb-2 border-b border-dashed border-[#C7D3CC]">
                <p className="font-bold text-sm text-[#0F1F18]">{workspace.name}</p>
                {workspace.address && <p className="text-[11px] text-[#4A5D54]">{workspace.address}</p>}
                <p className="text-[11px] text-[#7B8E85] mt-1">{receipt.receiptNumber}</p>
              </div>
              <div className="space-y-1.5 py-1">
                {(receipt.itemsSummary || []).map((item) => (
                  <div key={item.productId} className="flex justify-between gap-2">
                    <span className="truncate">{item.qty}x {item.name}</span>
                    <span className="tabular-nums shrink-0">{formatRupiah(item.lineTotal)}</span>
                  </div>
                ))}
              </div>
              <div className="pt-2 border-t border-dashed border-[#C7D3CC] space-y-1">
                <div className="flex justify-between font-bold text-[#0F1F18]">
                  <span>Total</span>
                  <span className="tabular-nums">{formatRupiah(receipt.total)}</span>
                </div>
                <div className="flex justify-between text-[#4A5D54]">
                  <span>Bayar ({receipt.paymentMethod.toUpperCase()})</span>
                  <span className="tabular-nums">{formatRupiah(receipt.paidAmount || receipt.total)}</span>
                </div>
                <div className="flex justify-between text-[#0D4A35]">
                  <span>Kembalian</span>
                  <span className="tabular-nums">{formatRupiah(receipt.changeAmount || 0)}</span>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#0D4A35] text-white text-xs font-semibold hover:bg-[#116145] cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Cetak Struk
              </button>
              <button
                type="button"
                onClick={() => downloadReceiptTxt(receipt)}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-[#DCE3DF] text-[#0F1F18] text-xs font-semibold hover:bg-[#F6F8F7] cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Download
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
