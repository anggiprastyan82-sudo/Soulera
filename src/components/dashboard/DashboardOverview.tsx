import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, AlertTriangle, Globe, Package, ShoppingCart } from 'lucide-react';
import { formatDateID, formatNumber, formatRupiah } from '../../lib/utils';
import { Product, Transaction, Workspace } from '../../types';

interface DashboardOverviewProps {
  workspace: Workspace;
  products: Product[];
  transactions: Transaction[];
  planName: string;
  onNavigate: (tab: string) => void;
}

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({
  workspace,
  products,
  transactions,
  planName,
  onNavigate,
}) => {
  const completedTx = useMemo(
    () => transactions.filter((t) => t.status === 'completed'),
    [transactions]
  );

  const todayKey = new Date().toISOString().slice(0, 10);

  const stats = useMemo(() => {
    let todayRevenue = 0;
    let todayTx = 0;
    let todayItems = 0;
    let totalRevenue = 0;

    for (const tx of completedTx) {
      totalRevenue += tx.total || 0;
      const d =
        typeof tx.createdAt === 'object' && tx.createdAt && 'toDate' in tx.createdAt
          ? (tx.createdAt as { toDate: () => Date }).toDate().toISOString().slice(0, 10)
          : typeof tx.createdAt === 'string'
          ? tx.createdAt.slice(0, 10)
          : '';
      if (d === todayKey) {
        todayRevenue += tx.total || 0;
        todayTx += 1;
        todayItems += tx.itemCount || 0;
      }
    }

    const lowStock = products.filter(
      (p) => p.isActive && p.stock <= (p.minStock ?? 5)
    );

    return { todayRevenue, todayTx, todayItems, totalRevenue, lowStock };
  }, [completedTx, products, todayKey]);

  const chartData = useMemo(() => {
    const map = new Map<string, number>();
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      map.set(d.toISOString().slice(0, 10), 0);
    }
    for (const tx of completedTx) {
      const d =
        typeof tx.createdAt === 'object' && tx.createdAt && 'toDate' in tx.createdAt
          ? (tx.createdAt as { toDate: () => Date }).toDate().toISOString().slice(0, 10)
          : typeof tx.createdAt === 'string'
          ? tx.createdAt.slice(0, 10)
          : '';
      if (map.has(d)) {
        map.set(d, (map.get(d) || 0) + (tx.total || 0));
      }
    }
    return Array.from(map.entries()).map(([date, revenue]) => ({
      label: date.slice(5),
      revenue,
    }));
  }, [completedTx]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0B2B20]">{workspace.name}</h1>
          <p className="text-sm text-[#4A5D54] mt-0.5">
            {workspace.category || 'UMKM'} · Paket {planName} · Status: {workspace.subscriptionStatus}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('pos')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0D4A35] text-white text-sm font-semibold hover:bg-[#116145] cursor-pointer"
          >
            <ShoppingCart className="w-4 h-4" />
            Buka Kasir
          </button>
          <button
            type="button"
            onClick={() => onNavigate('products')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#DCE3DF] bg-white text-[#0F1F18] text-sm font-semibold hover:bg-[#F6F8F7] cursor-pointer"
          >
            <Package className="w-4 h-4" />
            Produk
          </button>
          <button
            type="button"
            onClick={() => onNavigate('website')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#DCE3DF] bg-white text-[#0F1F18] text-sm font-semibold hover:bg-[#F6F8F7] cursor-pointer"
          >
            <Globe className="w-4 h-4" />
            Website
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-5">
          <p className="text-xs font-medium text-[#7B8E85]">Omzet Hari Ini</p>
          <p className="mt-2 text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#0B2B20]">
            {formatRupiah(stats.todayRevenue)}
          </p>
        </div>
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-5">
          <p className="text-xs font-medium text-[#7B8E85]">Transaksi Hari Ini</p>
          <p className="mt-2 text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#0B2B20]">
            {formatNumber(stats.todayTx)}
          </p>
        </div>
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-5">
          <p className="text-xs font-medium text-[#7B8E85]">Produk Terjual Hari Ini</p>
          <p className="mt-2 text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#0B2B20]">
            {formatNumber(stats.todayItems)}
          </p>
        </div>
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-5">
          <p className="text-xs font-medium text-[#7B8E85]">Total Produk Aktif</p>
          <p className="mt-2 text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#0B2B20]">
            {formatNumber(products.filter((p) => p.isActive).length)}
          </p>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* 7-day sales chart */}
        <div className="lg:col-span-2 bg-white border border-[#DCE3DF] rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-[#0F1F18]">Tren Penjualan 7 Hari Terakhir</h2>
              <p className="text-xs text-[#7B8E85]">
                Total tercatat: <span className="font-mono tabular-nums font-semibold text-[#0F1F18]">{formatRupiah(stats.totalRevenue)}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D4A35] hover:underline cursor-pointer"
            >
              Lihat Laporan <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="slrGreen" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0D4A35" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#0D4A35" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#EEF2F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#7B8E85' }} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))}
                  tick={{ fontSize: 11, fill: '#7B8E85' }}
                  axisLine={false}
                  tickLine={false}
                  width={48}
                />
                <Tooltip
                  formatter={(value: unknown) => [formatRupiah(Number(value)), 'Omzet']}
                  contentStyle={{ borderRadius: 10, borderColor: '#DCE3DF', fontSize: 12 }}
                />
                <Area type="monotone" dataKey="revenue" stroke="#0D4A35" strokeWidth={2} fill="url(#slrGreen)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Low Stock Alert */}
        <div className="bg-white border border-[#DCE3DF] rounded-2xl p-6 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-[#0F1F18]">Peringatan Stok Menipis</h2>
            <AlertTriangle className="w-4 h-4 text-[#D97706]" />
          </div>
          {stats.lowStock.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-center text-sm text-[#7B8E85] py-8">
              Semua stok produk berada di atas batas minimum.
            </div>
          ) : (
            <div className="divide-y divide-[#EEF2F0] flex-1">
              {stats.lowStock.slice(0, 6).map((p) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                  <span className="truncate font-medium text-[#0F1F18]">{p.name}</span>
                  <span className="font-mono tabular-nums text-xs font-semibold text-[#DC2626] shrink-0">
                    Sisa {p.stock} {p.unit || 'pcs'}
                  </span>
                </div>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={() => onNavigate('inventory')}
            className="mt-4 w-full py-2 rounded-lg border border-[#DCE3DF] text-xs font-semibold text-[#0F1F18] hover:bg-[#F6F8F7] cursor-pointer"
          >
            Kelola Stok
          </button>
        </div>
      </div>

      {/* Recent Transactions */}
      <div className="bg-white border border-[#DCE3DF] rounded-2xl p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold text-[#0F1F18]">Transaksi Terbaru</h2>
          <button
            type="button"
            onClick={() => onNavigate('transactions')}
            className="text-xs font-semibold text-[#0D4A35] hover:underline cursor-pointer"
          >
            Semua Riwayat
          </button>
        </div>
        {transactions.length === 0 ? (
          <div className="text-center py-8 text-sm text-[#7B8E85]">
            Belum ada transaksi. Buka Kasir untuk mencatat penjualan pertama Anda.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#EEF2F0] text-left text-xs text-[#7B8E85]">
                  <th className="py-2.5 pr-4 font-medium">No. Struk</th>
                  <th className="py-2.5 px-4 font-medium">Waktu</th>
                  <th className="py-2.5 px-4 font-medium">Metode</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 pl-4 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F0]">
                {transactions.slice(0, 6).map((tx) => (
                  <tr key={tx.id} className="hover:bg-[#F6F8F7]">
                    <td className="py-2.5 pr-4 font-mono text-xs font-semibold text-[#0F1F18]">{tx.receiptNumber}</td>
                    <td className="py-2.5 px-4 text-xs text-[#4A5D54]">{formatDateID(tx.createdAt, true)}</td>
                    <td className="py-2.5 px-4 text-xs uppercase text-[#4A5D54]">{tx.paymentMethod}</td>
                    <td className="py-2.5 px-4 text-xs">
                      <span className={tx.status === 'completed' ? 'text-[#16A34A] font-medium' : 'text-[#DC2626] font-medium'}>
                        {tx.status === 'completed' ? 'Selesai' : 'Dibatalkan'}
                      </span>
                    </td>
                    <td className="py-2.5 pl-4 text-right font-mono tabular-nums font-semibold text-[#0F1F18]">
                      {formatRupiah(tx.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
