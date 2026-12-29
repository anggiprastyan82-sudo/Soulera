import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Lock } from 'lucide-react';
import { exportToExcel, formatDateID, formatNumber, formatRupiah } from '../../lib/utils';
import { Customer, Outlet, Supplier, Transaction } from '../../types';

interface ReportsModuleProps {
  workspaceName: string;
  transactions: Transaction[];
  customers: Customer[];
  suppliers: Supplier[];
  outlets: Outlet[];
  canExportExcel: boolean;
  canFullReport: boolean;
  canProfitLoss: boolean;
  canBranchReport: boolean;
  onUpgrade: () => void;
}

export const ReportsModule: React.FC<ReportsModuleProps> = ({
  workspaceName,
  transactions,
  customers,
  suppliers,
  outlets,
  canExportExcel,
  canFullReport,
  canProfitLoss,
  canBranchReport,
  onUpgrade,
}) => {
  const completed = useMemo(
    () => transactions.filter((t) => t.status === 'completed'),
    [transactions]
  );

  const summary = useMemo(() => {
    let revenue = 0;
    let cogs = 0;
    let discount = 0;
    let tax = 0;
    let itemsSold = 0;
    const productStats = new Map<string, { name: string; qty: number; revenue: number }>();
    const methodStats = new Map<string, number>();

    for (const tx of completed) {
      revenue += tx.total || 0;
      discount += tx.discountAmount || 0;
      tax += tx.taxAmount || 0;
      itemsSold += tx.itemCount || 0;
      methodStats.set(tx.paymentMethod, (methodStats.get(tx.paymentMethod) || 0) + (tx.total || 0));

      for (const item of tx.itemsSummary || []) {
        cogs += (item.costPrice || 0) * (item.qty || 0);
        const prev = productStats.get(item.productId) || { name: item.name, qty: 0, revenue: 0 };
        prev.qty += item.qty || 0;
        prev.revenue += item.lineTotal || 0;
        productStats.set(item.productId, prev);
      }
    }

    const grossProfit = Math.max(0, revenue - tax - cogs);
    const topProducts = Array.from(productStats.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);
    const methods = Array.from(methodStats.entries()).map(([method, total]) => ({
      method: method.toUpperCase(),
      total,
    }));

    return { revenue, cogs, discount, tax, grossProfit, itemsSold, topProducts, methods };
  }, [completed]);

  const receivableTotal = customers.reduce((s, c) => s + (c.debtBalance || 0), 0);
  const payableTotal = suppliers.reduce((s, sup) => s + (sup.payableBalance || 0), 0);

  const handleExport = () => {
    if (!canExportExcel) {
      onUpgrade();
      return;
    }
    const rows = completed.map((tx) => ({
      'No. Struk': tx.receiptNumber,
      Tanggal: formatDateID(tx.createdAt, true),
      Kasir: tx.cashierName || '-',
      Pelanggan: tx.customerName || 'Umum',
      Metode: tx.paymentMethod.toUpperCase(),
      Item: tx.itemCount || 0,
      Subtotal: tx.subtotal,
      Diskon: tx.discountAmount || 0,
      Pajak: tx.taxAmount || 0,
      Total: tx.total,
    }));
    exportToExcel(rows, `Laporan-${workspaceName.replace(/\s+/g, '-')}.xlsx`, 'Penjualan');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0B2B20]">Laporan Bisnis</h1>
          <p className="text-sm text-[#4A5D54]">Ringkasan penjualan, laba, produk terlaris, dan export Excel.</p>
        </div>
        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0D4A35] text-white text-sm font-semibold hover:bg-[#116145] self-start cursor-pointer"
        >
          {canExportExcel ? <Download className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
          {canExportExcel ? 'Export Excel (.xlsx)' : 'Export Excel (STARTER)'}
        </button>
      </div>

      {/* Base Metrics (Free+) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-5">
          <p className="text-xs text-[#7B8E85]">Total Omzet</p>
          <p className="mt-2 text-xl font-bold font-mono tabular-nums text-[#0B2B20]">{formatRupiah(summary.revenue)}</p>
        </div>
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-5">
          <p className="text-xs text-[#7B8E85]">Jumlah Transaksi</p>
          <p className="mt-2 text-xl font-bold font-mono tabular-nums text-[#0B2B20]">{formatNumber(completed.length)}</p>
        </div>
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-5">
          <p className="text-xs text-[#7B8E85]">Produk Terjual</p>
          <p className="mt-2 text-xl font-bold font-mono tabular-nums text-[#0B2B20]">{formatNumber(summary.itemsSold)}</p>
        </div>
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-5">
          <p className="text-xs text-[#7B8E85]">Estimasi Laba Kotor {!canFullReport && '· Starter'}</p>
          <p className="mt-2 text-xl font-bold font-mono tabular-nums text-[#16A34A]">
            {canFullReport ? formatRupiah(summary.grossProfit) : 'Terkunci'}
          </p>
        </div>
      </div>

      {/* Payment Breakdown & Profit */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#DCE3DF] rounded-2xl p-6">
          <h2 className="text-base font-bold text-[#0F1F18] mb-4">Penjualan per Metode Pembayaran</h2>
          {summary.methods.length === 0 ? (
            <p className="text-sm text-[#7B8E85] py-8 text-center">Belum ada data transaksi.</p>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary.methods}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EEF2F0" vertical={false} />
                  <XAxis dataKey="method" tick={{ fontSize: 12, fill: '#4A5D54' }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={(v) => `${Math.round(v / 1000)}k`} tick={{ fontSize: 11, fill: '#7B8E85' }} axisLine={false} tickLine={false} />
                  <Tooltip formatter={(v: unknown) => formatRupiah(Number(v))} />
                  <Bar dataKey="total" fill="#0D4A35" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Pro Analytics */}
        <div className="bg-white border border-[#DCE3DF] rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-[#0F1F18]">Produk Terlaris & Laba Rugi</h2>
            {!canProfitLoss && (
              <button type="button" onClick={onUpgrade} className="text-xs font-semibold text-[#0D4A35] hover:underline cursor-pointer">
                Aktifkan di PRO
              </button>
            )}
          </div>
          {!canProfitLoss ? (
            <div className="py-10 text-center text-sm text-[#7B8E85]">
              Laporan laba rugi, analisis produk terlaris, dan ringkasan hutang-piutang tersedia pada paket PRO.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-[#F6F8F7]">
                  <p className="text-[#7B8E85]">Piutang Pelanggan</p>
                  <p className="text-sm font-bold font-mono tabular-nums text-[#0F1F18] mt-0.5">{formatRupiah(receivableTotal)}</p>
                </div>
                <div className="p-3 rounded-xl bg-[#F6F8F7]">
                  <p className="text-[#7B8E85]">Hutang Supplier</p>
                  <p className="text-sm font-bold font-mono tabular-nums text-[#DC2626] mt-0.5">{formatRupiah(payableTotal)}</p>
                </div>
              </div>
              <div className="divide-y divide-[#EEF2F0]">
                {summary.topProducts.length === 0 ? (
                  <p className="text-xs text-[#7B8E85] py-4 text-center">Belum ada penjualan produk.</p>
                ) : (
                  summary.topProducts.map((tp) => (
                    <div key={tp.name} className="py-2 flex items-center justify-between text-sm">
                      <span className="truncate font-medium text-[#0F1F18]">{tp.name}</span>
                      <span className="font-mono tabular-nums text-xs text-[#4A5D54] shrink-0">
                        {tp.qty} terjual · {formatRupiah(tp.revenue)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Business Multi-Outlet Report */}
      <div className="bg-white border border-[#DCE3DF] rounded-2xl p-6">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-bold text-[#0F1F18]">Performa Cabang / Outlet</h2>
          {!canBranchReport && (
            <button type="button" onClick={onUpgrade} className="text-xs font-semibold text-[#0D4A35] hover:underline cursor-pointer">
              Aktifkan di BUSINESS
            </button>
          )}
        </div>
        {!canBranchReport ? (
          <p className="text-sm text-[#7B8E85]">
            Laporan gabungan dan perbandingan multi-outlet tersedia pada paket BUSINESS.
          </p>
        ) : (
          <div className="grid sm:grid-cols-3 gap-4">
            {outlets.map((o) => (
              <div key={o.id} className="p-4 rounded-xl border border-[#EEF2F0] bg-[#F6F8F7]">
                <p className="font-bold text-sm text-[#0F1F18]">{o.name}</p>
                <p className="text-xs text-[#4A5D54] mt-0.5">{o.address || 'Alamat belum diatur'}</p>
                <p className="text-xs font-mono tabular-nums font-semibold text-[#0D4A35] mt-2">
                  Status: {o.status === 'active' ? 'Aktif' : 'Nonaktif'}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
