import React, { useCallback, useEffect, useRef, useState } from 'react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import {
  BarChart3,
  Boxes,
  ChevronDown,
  CreditCard,
  FileText,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Receipt,
  Settings,
  Shield,
  ShoppingCart,
  Tags,
  Truck,
  User,
  Users,
  X,
  ExternalLink,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { db, SOULERA_LOGO_URL } from '../../lib/firebase';
import {
  Category,
  Customer,
  InventoryMovement,
  Outlet,
  Product,
  Supplier,
  Transaction,
} from '../../types';
import { DashboardOverview } from './DashboardOverview';
import { POSModule } from './POSModule';
import { ProductsModule } from './ProductsModule';
import { InventoryModule } from './InventoryModule';
import { TransactionsModule } from './TransactionsModule';
import { CRMModule } from './CRMModule';
import { ReportsModule } from './ReportsModule';
import { WebsiteBuilderModule } from './WebsiteBuilderModule';
import { SubscriptionModule } from './SubscriptionModule';
import { SettingsModule } from './SettingsModule';
import { LogoutConfirmModal } from '../LogoutConfirmModal';

type DashTab =
  | 'overview'
  | 'pos'
  | 'products'
  | 'categories'
  | 'inventory'
  | 'transactions'
  | 'customers'
  | 'suppliers'
  | 'reports'
  | 'website'
  | 'mysites'
  | 'subscription'
  | 'invoices'
  | 'settings';

interface MerchantLayoutProps {
  initialTab?: DashTab;
  onGoHome: () => void;
  onGoAdmin: () => void;
  onOpenStorefront: (slug: string) => void;
  onAfterLogout: () => void;
}

const NAV_ITEMS: { id: DashTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'pos', label: 'POS / Kasir', icon: ShoppingCart },
  { id: 'products', label: 'Produk', icon: Package },
  { id: 'categories', label: 'Kategori', icon: Tags },
  { id: 'inventory', label: 'Stok', icon: Boxes },
  { id: 'transactions', label: 'Transaksi', icon: Receipt },
  { id: 'customers', label: 'Pelanggan', icon: Users },
  { id: 'suppliers', label: 'Supplier', icon: Truck },
  { id: 'reports', label: 'Laporan', icon: BarChart3 },
  { id: 'website', label: 'Website Builder', icon: Globe },
  { id: 'mysites', label: 'Website Saya', icon: ExternalLink },
  { id: 'subscription', label: 'Langganan', icon: CreditCard },
  { id: 'invoices', label: 'Invoice', icon: FileText },
  { id: 'settings', label: 'Pengaturan', icon: Settings },
];

export const MerchantLayout: React.FC<MerchantLayoutProps> = ({
  initialTab = 'overview',
  onGoHome,
  onGoAdmin,
  onOpenStorefront,
  onAfterLogout,
}) => {
  const { firebaseUser, profile, workspace, isSuperAdmin, hasFeature, logout } = useAuth();
  const [tab, setTab] = useState<DashTab>(initialTab);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onOutsideClick = (e: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutsideClick);
    return () => document.removeEventListener('mousedown', onOutsideClick);
  }, []);

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [outlets, setOutlets] = useState<Outlet[]>([]);

  const loadWorkspaceData = useCallback(async () => {
    if (!workspace?.id) return;
    const wsId = workspace.id;
    try {
      const [prodS, catS, movS, txS, custS, supS, outS] = await Promise.all([
        getDocs(query(collection(db, 'products'), where('workspaceId', '==', wsId), limit(200))),
        getDocs(query(collection(db, 'categories'), where('workspaceId', '==', wsId), limit(100))),
        getDocs(query(collection(db, 'inventory_movements'), where('workspaceId', '==', wsId), limit(100))),
        getDocs(query(collection(db, 'transactions'), where('workspaceId', '==', wsId), limit(150))),
        getDocs(query(collection(db, 'customers'), where('workspaceId', '==', wsId), limit(150))),
        getDocs(query(collection(db, 'suppliers'), where('workspaceId', '==', wsId), limit(150))),
        getDocs(query(collection(db, 'outlets'), where('workspaceId', '==', wsId), limit(30))),
      ]);
      setProducts(prodS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) })));
      setCategories(catS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Category, 'id'>) })));
      setMovements(
        movS.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<InventoryMovement, 'id'>) }))
          .sort((a, b) => (String(b.createdAt || '') > String(a.createdAt || '') ? 1 : -1))
      );
      setTransactions(
        txS.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Transaction, 'id'>) }))
          .sort((a, b) => (String(b.createdAt || '') > String(a.createdAt || '') ? 1 : -1))
      );
      setCustomers(custS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Customer, 'id'>) })));
      setSuppliers(supS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Supplier, 'id'>) })));
      setOutlets(outS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Outlet, 'id'>) })));
    } catch (err) {
      console.error('Error loading workspace data:', err);
    }
  }, [workspace?.id]);

  useEffect(() => {
    loadWorkspaceData();
  }, [loadWorkspaceData]);

  if (!workspace || !firebaseUser) return null;

  const mobileTabs: { id: DashTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', label: 'Beranda', icon: LayoutDashboard },
    { id: 'pos', label: 'Kasir', icon: ShoppingCart },
    { id: 'products', label: 'Produk', icon: Package },
    { id: 'website', label: 'Web', icon: Globe },
    { id: 'settings', label: 'Akun', icon: Settings },
  ];

  const handleSelectTab = (next: DashTab) => {
    setTab(next);
    setSidebarOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#F6F8F7] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 flex-col bg-white border-r border-[#DCE3DF] shrink-0 sticky top-0 h-screen no-print">
        <div className="h-16 px-5 border-b border-[#EEF2F0] flex items-center justify-between">
          <button type="button" onClick={onGoHome} className="cursor-pointer">
            <img src={SOULERA_LOGO_URL} alt="SOULERA" className="h-8 w-auto object-contain" referrerPolicy="no-referrer" />
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto p-3 space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0D4A35] text-white'
                    : 'text-[#4A5D54] hover:bg-[#F6F8F7] hover:text-[#0F1F18]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
          {isSuperAdmin && (
            <button
              type="button"
              onClick={onGoAdmin}
              className="w-full mt-3 flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-semibold text-[#0D4A35] bg-[#ECFDF5] hover:bg-[#D1FAE5] cursor-pointer"
            >
              <Shield className="w-4 h-4 shrink-0" />
              Dev Admin Panel
            </button>
          )}
        </nav>
        <div className="p-3 border-t border-[#EEF2F0]">
          <button
            type="button"
            onClick={() => setLogoutModalOpen(true)}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Logout
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/40" onClick={() => setSidebarOpen(false)} />
          <aside className="relative w-72 max-w-[82vw] bg-white h-full flex flex-col z-10">
            <div className="h-16 px-5 border-b border-[#EEF2F0] flex items-center justify-between">
              <img src={SOULERA_LOGO_URL} alt="SOULERA" className="h-8 w-auto object-contain" referrerPolicy="no-referrer" />
              <button type="button" onClick={() => setSidebarOpen(false)} className="p-1.5 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-0.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectTab(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium cursor-pointer ${
                      active ? 'bg-[#0D4A35] text-white' : 'text-[#4A5D54] hover:bg-[#F6F8F7]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={onGoAdmin}
                  className="w-full mt-2 flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-[#0D4A35] bg-[#ECFDF5] cursor-pointer"
                >
                  <Shield className="w-4 h-4" /> Dev Admin Panel
                </button>
              )}
            </nav>
            <div className="p-3 border-t border-[#EEF2F0]">
              <div className="px-3 py-2 mb-1">
                <p className="text-xs font-semibold text-[#0F1F18] truncate">{profile?.fullName || profile?.displayName || 'Pengguna'}</p>
                <p className="text-[11px] text-[#7B8E85] truncate">{firebaseUser.email}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSidebarOpen(false);
                  setLogoutModalOpen(true);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Logout
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col pb-20 lg:pb-0">
        <header className="sticky top-0 z-30 h-14 bg-white border-b border-[#DCE3DF] px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-1.5 rounded-lg text-[#0F1F18] hover:bg-[#F6F8F7] cursor-pointer"
              aria-label="Buka menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-sm font-semibold text-[#0F1F18] truncate">{workspace.name}</span>
            <span className="hidden sm:inline text-xs text-[#7B8E85]">· {workspace.currentPlanName || 'FREE'}</span>
          </div>
          <div className="flex items-center gap-2.5 shrink-0 text-xs text-[#4A5D54]">
            <button
              type="button"
              onClick={() => setTab('subscription')}
              className="px-3 py-1.5 rounded-lg bg-[#ECFDF5] text-[#0D4A35] font-semibold hover:bg-[#D1FAE5] cursor-pointer whitespace-nowrap"
            >
              Paket
            </button>
            <div className="relative" ref={profileMenuRef}>
              <button
                type="button"
                onClick={() => setProfileMenuOpen((v) => !v)}
                className="flex items-center gap-1.5 pl-2 pr-2.5 py-1.5 rounded-lg border border-[#DCE3DF] bg-white hover:bg-[#F6F8F7] text-[#0F1F18] font-medium cursor-pointer"
                aria-label="Menu akun"
              >
                <div className="w-5 h-5 rounded-full bg-[#0D4A35] text-white flex items-center justify-center shrink-0">
                  <User className="w-3 h-3" />
                </div>
                <span className="hidden sm:inline truncate max-w-[140px]">
                  {profile?.fullName || profile?.displayName || firebaseUser.email}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-[#7B8E85]" />
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-60 bg-white border border-[#DCE3DF] rounded-xl shadow-lg py-1.5 z-50">
                  <div className="px-3.5 py-2 border-b border-[#EEF2F0]">
                    <p className="text-xs font-semibold text-[#0F1F18] truncate">
                      {profile?.fullName || profile?.displayName || 'Pengguna SOULERA'}
                    </p>
                    <p className="text-[11px] text-[#7B8E85] truncate">{firebaseUser.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      handleSelectTab('settings');
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-[#0F1F18] hover:bg-[#F6F8F7] cursor-pointer"
                  >
                    <Settings className="w-3.5 h-3.5 text-[#4A5D54]" />
                    Pengaturan Akun
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      setLogoutModalOpen(true);
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-semibold text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {tab === 'overview' && (
            <DashboardOverview
              workspace={workspace}
              products={products}
              transactions={transactions}
              planName={workspace.currentPlanName || 'FREE'}
              onNavigate={(t) => setTab(t as DashTab)}
            />
          )}
          {tab === 'pos' && (
            <POSModule
              workspace={workspace}
              cashierId={firebaseUser.uid}
              cashierName={profile?.displayName || firebaseUser.email || 'Kasir'}
              products={products}
              categories={categories}
              customers={customers}
              canUseQris={hasFeature('pos_qris')}
              canUseDiscount={hasFeature('discounts')}
              onAfterSale={loadWorkspaceData}
            />
          )}
          {(tab === 'products' || tab === 'categories') && (
            <ProductsModule
              workspaceId={workspace.id}
              products={products}
              categories={categories}
              mode={tab}
              onRefresh={loadWorkspaceData}
            />
          )}
          {tab === 'inventory' && (
            <InventoryModule
              workspaceId={workspace.id}
              actorId={firebaseUser.uid}
              products={products}
              movements={movements}
              onRefresh={loadWorkspaceData}
            />
          )}
          {tab === 'transactions' && (
            <TransactionsModule
              workspace={workspace}
              actorId={firebaseUser.uid}
              transactions={transactions}
              onRefresh={loadWorkspaceData}
            />
          )}
          {(tab === 'customers' || tab === 'suppliers') && (
            <CRMModule
              workspaceId={workspace.id}
              mode={tab}
              customers={customers}
              suppliers={suppliers}
              allowed={hasFeature(tab)}
              onUpgrade={() => setTab('subscription')}
              onRefresh={loadWorkspaceData}
            />
          )}
          {tab === 'reports' && (
            <ReportsModule
              workspaceName={workspace.name}
              transactions={transactions}
              customers={customers}
              suppliers={suppliers}
              outlets={outlets}
              canExportExcel={hasFeature('export_excel')}
              canFullReport={hasFeature('full_sales_report')}
              canProfitLoss={hasFeature('profit_loss')}
              canBranchReport={hasFeature('branch_reports')}
              onUpgrade={() => setTab('subscription')}
            />
          )}
          {(tab === 'website' || tab === 'mysites') && (
            <WebsiteBuilderModule
              workspace={workspace}
              products={products}
              viewMode={tab === 'website' ? 'builder' : 'mysites'}
              canCustomize={hasFeature('website_custom')}
              onOpenStorefront={onOpenStorefront}
              onUpgrade={() => setTab('subscription')}
            />
          )}
          {(tab === 'subscription' || tab === 'invoices') && (
            <SubscriptionModule mode={tab} />
          )}
          {tab === 'settings' && <SettingsModule onAfterLogout={onAfterLogout} />}
        </main>
      </div>

      {/* Mobile Bottom Navigation — concise height <= 15% */}
      <nav className="fixed bottom-0 inset-x-0 z-40 lg:hidden bg-white border-t border-[#DCE3DF] grid grid-cols-5 h-16 no-print">
        {mobileTabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
                active ? 'text-[#0D4A35]' : 'text-[#7B8E85]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <LogoutConfirmModal
        open={logoutModalOpen}
        onClose={() => setLogoutModalOpen(false)}
        onConfirm={async () => {
          await logout();
          onAfterLogout();
        }}
      />
    </div>
  );
};
