import React, { useMemo, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { Edit2, Plus, Search, Trash2, ShoppingBag } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { formatRupiah, isSafeUrl, makeId } from '../../lib/utils';
import { Category, Product } from '../../types';
import { ImagePickerField } from '../ImagePickerField';
import { Modal } from '../Modal';
import { useToast } from '../Toast';

interface ProductsModuleProps {
  workspaceId: string;
  products: Product[];
  categories: Category[];
  mode: 'products' | 'categories';
  onRefresh: () => Promise<void>;
}

const PAGE_SIZE = 15;

export const ProductsModule: React.FC<ProductsModuleProps> = ({
  workspaceId,
  products,
  categories,
  mode,
  onRefresh,
}) => {
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [page, setPage] = useState(1);

  // Product modal state
  const [prodModalOpen, setProdModalOpen] = useState(false);
  const [editingProd, setEditingProd] = useState<Product | null>(null);
  const [pName, setPName] = useState('');
  const [pSku, setPSku] = useState('');
  const [pCatId, setPCatId] = useState('');
  const [pCost, setPCost] = useState(0);
  const [pSell, setPSell] = useState(0);
  const [pStock, setPStock] = useState(0);
  const [pMinStock, setPMinStock] = useState(5);
  const [pUnit, setPUnit] = useState('pcs');
  const [pDesc, setPDesc] = useState('');
  const [pImage, setPImage] = useState('');
  const [pActive, setPActive] = useState(true);
  const [saving, setSaving] = useState(false);

  // Category modal state
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [cName, setCName] = useState('');
  const [cDesc, setCDesc] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (catFilter !== 'all' && p.categoryId !== catFilter) return false;
      if (q && !p.name.toLowerCase().includes(q) && !(p.sku || '').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [products, search, catFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const openNewProduct = () => {
    setEditingProd(null);
    setPName('');
    setPSku('');
    setPCatId(categories[0]?.id || '');
    setPCost(0);
    setPSell(0);
    setPStock(0);
    setPMinStock(5);
    setPUnit('pcs');
    setPDesc('');
    setPImage('');
    setPActive(true);
    setProdModalOpen(true);
  };

  const openEditProduct = (p: Product) => {
    setEditingProd(p);
    setPName(p.name);
    setPSku(p.sku || '');
    setPCatId(p.categoryId || '');
    setPCost(p.costPrice || 0);
    setPSell(p.sellPrice);
    setPStock(p.stock);
    setPMinStock(p.minStock ?? 5);
    setPUnit(p.unit || 'pcs');
    setPDesc(p.description || '');
    setPImage(p.imageUrl || '');
    setPActive(p.isActive);
    setProdModalOpen(true);
  };

  const saveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pName.trim()) return;
    setSaving(true);
    const cat = categories.find((c) => c.id === pCatId);
    try {
      if (editingProd) {
        await updateDoc(doc(db, 'products', editingProd.id), {
          name: pName.trim(),
          sku: pSku.trim(),
          categoryId: cat?.id || '',
          categoryName: cat?.name || '',
          costPrice: Math.max(0, pCost),
          sellPrice: Math.max(0, pSell),
          stock: Math.max(0, pStock),
          minStock: Math.max(0, pMinStock),
          unit: pUnit.trim() || 'pcs',
          description: pDesc.trim(),
          imageUrl: pImage || '',
          isActive: pActive,
          updatedAt: serverTimestamp(),
        });
        showToast('Produk berhasil diperbarui.');
      } else {
        const id = makeId('prod');
        await setDoc(doc(db, 'products', id), {
          id,
          workspaceId,
          name: pName.trim(),
          sku: pSku.trim(),
          categoryId: cat?.id || '',
          categoryName: cat?.name || '',
          costPrice: Math.max(0, pCost),
          sellPrice: Math.max(0, pSell),
          stock: Math.max(0, pStock),
          minStock: Math.max(0, pMinStock),
          unit: pUnit.trim() || 'pcs',
          description: pDesc.trim(),
          imageUrl: pImage || '',
          isActive: pActive,
          hasVariants: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast('Produk baru ditambahkan.');
      }
      setProdModalOpen(false);
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'products');
    } finally {
      setSaving(false);
    }
  };

  const deleteProduct = async (p: Product) => {
    try {
      await deleteDoc(doc(db, 'products', p.id));
      showToast(`Produk "${p.name}" dihapus.`);
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `products/${p.id}`);
    }
  };

  const saveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cName.trim()) return;
    setSaving(true);
    try {
      if (editingCat) {
        await updateDoc(doc(db, 'categories', editingCat.id), {
          name: cName.trim(),
          description: cDesc.trim(),
          updatedAt: serverTimestamp(),
        });
        showToast('Kategori diperbarui.');
      } else {
        const id = makeId('cat');
        await setDoc(doc(db, 'categories', id), {
          id,
          workspaceId,
          name: cName.trim(),
          description: cDesc.trim(),
          sortOrder: categories.length + 1,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast('Kategori baru ditambahkan.');
      }
      setCatModalOpen(false);
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'categories');
    } finally {
      setSaving(false);
    }
  };

  const deleteCategory = async (c: Category) => {
    try {
      await deleteDoc(doc(db, 'categories', c.id));
      showToast(`Kategori "${c.name}" dihapus.`);
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `categories/${c.id}`);
    }
  };

  if (mode === 'categories') {
    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#0B2B20]">Kategori Produk</h1>
            <p className="text-sm text-[#4A5D54]">Unlimited kategori di seluruh paket.</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingCat(null);
              setCName('');
              setCDesc('');
              setCatModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0D4A35] text-white text-sm font-semibold hover:bg-[#116145] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Tambah Kategori
          </button>
        </div>

        <div className="bg-white border border-[#DCE3DF] rounded-2xl overflow-hidden">
          {categories.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#7B8E85]">Belum ada kategori produk.</div>
          ) : (
            <div className="divide-y divide-[#EEF2F0]">
              {categories.map((c) => (
                <div key={c.id} className="px-5 py-4 flex items-center justify-between gap-4 hover:bg-[#F6F8F7]">
                  <div>
                    <p className="text-sm font-bold text-[#0F1F18]">{c.name}</p>
                    {c.description && <p className="text-xs text-[#4A5D54] mt-0.5">{c.description}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCat(c);
                        setCName(c.name);
                        setCDesc(c.description || '');
                        setCatModalOpen(true);
                      }}
                      className="p-2 rounded-lg text-[#4A5D54] hover:bg-[#EEF2F0] cursor-pointer"
                      aria-label="Edit kategori"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteCategory(c)}
                      className="p-2 rounded-lg text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                      aria-label="Hapus kategori"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <Modal open={catModalOpen} onClose={() => setCatModalOpen(false)} title={editingCat ? 'Edit Kategori' : 'Tambah Kategori'}>
          <form onSubmit={saveCategory} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#0F1F18] mb-1">Nama Kategori *</label>
              <input
                type="text"
                required
                value={cName}
                onChange={(e) => setCName(e.target.value)}
                className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm focus:outline-none focus:border-[#0D4A35]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F1F18] mb-1">Deskripsi</label>
              <textarea
                rows={2}
                value={cDesc}
                onChange={(e) => setCDesc(e.target.value)}
                className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm focus:outline-none focus:border-[#0D4A35]"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 rounded-xl bg-[#0D4A35] text-white text-sm font-semibold hover:bg-[#116145] cursor-pointer"
            >
              {saving ? 'Menyimpan...' : 'Simpan Kategori'}
            </button>
          </form>
        </Modal>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0B2B20]">Manajemen Produk</h1>
          <p className="text-sm text-[#4A5D54]">
            {products.length} produk terdaftar · Unlimited produk, kategori & varian di seluruh paket.
          </p>
        </div>
        <button
          type="button"
          onClick={openNewProduct}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0D4A35] text-white text-sm font-semibold hover:bg-[#116145] self-start cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Tambah Produk
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#7B8E85] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Cari nama produk atau SKU..."
            className="w-full rounded-xl border border-[#DCE3DF] bg-white pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:border-[#0D4A35]"
          />
        </div>
        <select
          value={catFilter}
          onChange={(e) => {
            setCatFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-[#DCE3DF] bg-white px-3.5 py-2.5 text-sm"
        >
          <option value="all">Semua Kategori</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </div>

      <div className="bg-white border border-[#DCE3DF] rounded-2xl overflow-hidden">
        {paged.length === 0 ? (
          <div className="p-12 text-center text-sm text-[#7B8E85]">
            Belum ada produk. Klik &quot;Tambah Produk&quot; untuk mulai mengisi katalog.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#EEF2F0] text-left text-xs text-[#7B8E85] bg-[#F6F8F7]">
                  <th className="py-3 px-4 font-medium">Produk</th>
                  <th className="py-3 px-4 font-medium">Kategori</th>
                  <th className="py-3 px-4 text-right font-medium">Modal</th>
                  <th className="py-3 px-4 text-right font-medium">Harga Jual</th>
                  <th className="py-3 px-4 text-right font-medium">Stok</th>
                  <th className="py-3 px-4 text-center font-medium">Status</th>
                  <th className="py-3 px-4 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F0]">
                {paged.map((p) => (
                  <tr key={p.id} className="hover:bg-[#F6F8F7]">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-[#F6F8F7] border border-[#EEF2F0] overflow-hidden flex items-center justify-center shrink-0">
                          {p.imageUrl && isSafeUrl(p.imageUrl) ? (
                            <img src={p.imageUrl} alt={p.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                          ) : (
                            <ShoppingBag className="w-4 h-4 text-[#9DB0A5]" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-[#0F1F18] truncate max-w-[200px]">{p.name}</p>
                          <p className="text-xs font-mono text-[#7B8E85]">{p.sku || '-'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#4A5D54]">{p.categoryName || 'Umum'}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-[#4A5D54]">
                      {formatRupiah(p.costPrice || 0)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#0D4A35]">
                      {formatRupiah(p.sellPrice)}
                    </td>
                    <td className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${p.stock <= (p.minStock ?? 5) ? 'text-[#DC2626]' : 'text-[#0F1F18]'}`}>
                      {p.stock} {p.unit || 'pcs'}
                    </td>
                    <td className="py-3 px-4 text-center text-xs">
                      <span className={p.isActive ? 'text-[#16A34A] font-medium' : 'text-[#7B8E85]'}>
                        {p.isActive ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditProduct(p)}
                          className="p-1.5 rounded-lg text-[#4A5D54] hover:bg-[#EEF2F0] cursor-pointer"
                          aria-label="Edit produk"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteProduct(p)}
                          className="p-1.5 rounded-lg text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                          aria-label="Hapus produk"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-[#4A5D54]">
          <span>Halaman {page} dari {totalPages}</span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-3 py-1.5 rounded-lg border border-[#DCE3DF] bg-white disabled:opacity-40 cursor-pointer"
            >
              Sebelumnya
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1.5 rounded-lg border border-[#DCE3DF] bg-white disabled:opacity-40 cursor-pointer"
            >
              Berikutnya
            </button>
          </div>
        </div>
      )}

      <Modal
        open={prodModalOpen}
        onClose={() => setProdModalOpen(false)}
        title={editingProd ? 'Edit Produk' : 'Tambah Produk Baru'}
        maxWidth="max-w-xl"
      >
        <form onSubmit={saveProduct} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#0F1F18] mb-1">Nama Produk *</label>
              <input
                type="text"
                required
                value={pName}
                onChange={(e) => setPName(e.target.value)}
                className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm focus:outline-none focus:border-[#0D4A35]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F1F18] mb-1">SKU</label>
              <input
                type="text"
                value={pSku}
                onChange={(e) => setPSku(e.target.value)}
                placeholder="KOP-001"
                className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm font-mono focus:outline-none focus:border-[#0D4A35]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F1F18] mb-1">Kategori</label>
              <select
                value={pCatId}
                onChange={(e) => setPCatId(e.target.value)}
                className="w-full rounded-xl border border-[#DCE3DF] bg-white px-3 py-2 text-sm focus:outline-none focus:border-[#0D4A35]"
              >
                <option value="">Tanpa Kategori</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F1F18] mb-1">Harga Modal (Rp)</label>
              <input
                type="number"
                min={0}
                value={pCost}
                onChange={(e) => setPCost(Number(e.target.value) || 0)}
                className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F1F18] mb-1">Harga Jual (Rp) *</label>
              <input
                type="number"
                required
                min={0}
                value={pSell}
                onChange={(e) => setPSell(Number(e.target.value) || 0)}
                className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F1F18] mb-1">Stok Saat Ini</label>
              <input
                type="number"
                min={0}
                value={pStock}
                onChange={(e) => setPStock(Number(e.target.value) || 0)}
                className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F1F18] mb-1">Batas Stok Minimum</label>
              <input
                type="number"
                min={0}
                value={pMinStock}
                onChange={(e) => setPMinStock(Number(e.target.value) || 0)}
                className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F1F18] mb-1">Satuan</label>
              <input
                type="text"
                value={pUnit}
                onChange={(e) => setPUnit(e.target.value)}
                placeholder="pcs / cup / kg"
                className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm"
              />
            </div>
            <div className="flex items-center gap-2 pt-5">
              <input
                id="prodActive"
                type="checkbox"
                checked={pActive}
                onChange={(e) => setPActive(e.target.checked)}
                className="rounded border-[#DCE3DF] accent-[#0D4A35]"
              />
              <label htmlFor="prodActive" className="text-xs font-medium text-[#0F1F18]">
                Produk aktif dijual
              </label>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#0F1F18] mb-1">Deskripsi</label>
              <textarea
                rows={2}
                value={pDesc}
                onChange={(e) => setPDesc(e.target.value)}
                className="w-full rounded-xl border border-[#DCE3DF] px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <ImagePickerField label="Foto Produk" value={pImage} onChange={setPImage} maxDim={480} />
            </div>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 rounded-xl bg-[#0D4A35] text-white text-sm font-semibold hover:bg-[#116145] disabled:opacity-50 cursor-pointer"
          >
            {saving ? 'Menyimpan...' : editingProd ? 'Simpan Perubahan' : 'Tambahkan Produk'}
          </button>
        </form>
      </Modal>
    </div>
  );
};
