export type UserRole = 'super_admin' | 'business_owner' | 'staff' | 'user';
export type AccountStatus = 'active' | 'suspended';
export type SubscriptionStatus = 'free' | 'pending' | 'active' | 'expired' | 'cancelled';
export type BillingPeriod = 'monthly' | 'yearly';
export type PlanStatus = 'draft' | 'active' | 'inactive' | 'archived';
export type InvoiceStatus = 'unpaid' | 'waiting_verification' | 'paid' | 'rejected' | 'expired';
export type PaymentMethodSub = 'bank_transfer' | 'qris_manual';
export type PosPaymentMethod = 'cash' | 'transfer' | 'qris';

export interface PlanLimits {
  maxStaff: number;
  maxOutlets: number;
  maxBranches: number;
  maxWebsites: number;
  productsUnlimited: boolean;
  categoriesUnlimited: boolean;
  variantsUnlimited: boolean;
}

export interface SubscriptionFeature {
  id: string;
  key: string;
  label: string;
  description?: string;
  category?: string;
  sortOrder: number;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SubscriptionPlan {
  id: string;
  name: string;
  slug: string;
  description?: string;
  monthlyPrice: number;
  yearlyPrice: number;
  promoPrice?: number;
  promoLabel?: string;
  promoActive?: boolean;
  promoStart?: string;
  promoEnd?: string;
  color?: string;
  icon?: string;
  badge?: string;
  isRecommended?: boolean;
  showOnLanding: boolean;
  sortOrder: number;
  status: PlanStatus;
  featureIds?: string[];
  limits?: PlanLimits;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PackageSnapshot {
  id: string;
  name: string;
  slug: string;
  monthlyPrice: number;
  yearlyPrice: number;
  promoPrice?: number;
  promoActive?: boolean;
  featureKeys: string[];
  featureLabels: string[];
  limits: PlanLimits;
  capturedAt: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  fullName?: string;
  photoURL?: string;
  role: UserRole;
  status: AccountStatus;
  accountStatus?: AccountStatus;
  onboardingCompleted?: boolean;
  activeWorkspaceId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Workspace {
  id: string;
  ownerId: string;
  name: string;
  slug: string;
  category?: string;
  whatsapp?: string;
  address?: string;
  logoUrl?: string;
  selectedServices?: string[];
  currentPlanId?: string;
  currentPlanSlug?: string;
  currentPlanName?: string;
  subscriptionStatus: SubscriptionStatus;
  outletsCount?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WorkspaceMember {
  id: string;
  workspaceId: string;
  userId?: string;
  email: string;
  displayName?: string;
  role: 'owner' | 'staff';
  permissions?: string[];
  status: 'active' | 'inactive';
  invitedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Category {
  id: string;
  workspaceId: string;
  name: string;
  description?: string;
  sortOrder?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Product {
  id: string;
  workspaceId: string;
  name: string;
  sku?: string;
  categoryId?: string;
  categoryName?: string;
  costPrice?: number;
  sellPrice: number;
  stock: number;
  minStock?: number;
  unit?: string;
  imageUrl?: string;
  description?: string;
  isActive: boolean;
  hasVariants?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProductVariant {
  id: string;
  workspaceId: string;
  productId: string;
  name: string;
  sku?: string;
  costPrice?: number;
  sellPrice: number;
  stock: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InventoryMovement {
  id: string;
  workspaceId: string;
  productId: string;
  productName?: string;
  type: 'in' | 'out' | 'adjustment' | 'sale' | 'opname';
  quantity: number;
  previousStock: number;
  newStock: number;
  note?: string;
  referenceId?: string;
  actorId: string;
  createdAt?: unknown;
}

export interface TransactionSummaryItem {
  productId: string;
  name: string;
  qty: number;
  price: number;
  costPrice: number;
  lineTotal: number;
}

export interface Transaction {
  id: string;
  workspaceId: string;
  receiptNumber: string;
  cashierId: string;
  cashierName?: string;
  customerId?: string;
  customerName?: string;
  subtotal: number;
  discountAmount?: number;
  taxRate?: number;
  taxAmount?: number;
  total: number;
  paymentMethod: PosPaymentMethod;
  paidAmount?: number;
  changeAmount?: number;
  status: 'completed' | 'voided';
  itemCount?: number;
  itemsSummary?: TransactionSummaryItem[];
  notes?: string;
  outletName?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Customer {
  id: string;
  workspaceId: string;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  totalSpent?: number;
  transactionCount?: number;
  debtBalance?: number;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Supplier {
  id: string;
  workspaceId: string;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  payableBalance?: number;
  totalPurchased?: number;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Outlet {
  id: string;
  workspaceId: string;
  name: string;
  address?: string;
  phone?: string;
  isPrimary?: boolean;
  status: 'active' | 'inactive';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PublicCatalogItem {
  id: string;
  name: string;
  sellPrice: number;
  categoryName?: string;
  imageUrl?: string;
  inStock: boolean;
  unit?: string;
}

export interface Website {
  id: string;
  workspaceId: string;
  slug: string;
  isPublished: boolean;
  template?: string;
  brandName: string;
  tagline?: string;
  heroTitle?: string;
  heroSubtitle?: string;
  heroBannerUrl?: string;
  logoUrl?: string;
  primaryColor?: string;
  accentColor?: string;
  fontFamily?: string;
  aboutTitle?: string;
  aboutText?: string;
  whatsapp?: string;
  address?: string;
  operatingHours?: string;
  showCatalog?: boolean;
  socialInstagram?: string;
  publicCatalog?: PublicCatalogItem[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SubscriptionRecord {
  id: string;
  userId: string;
  workspaceId: string;
  packageId: string;
  packageSnapshot?: PackageSnapshot;
  billingPeriod: 'monthly' | 'yearly' | 'lifetime';
  subscriptionStatus: SubscriptionStatus;
  paymentId?: string;
  startDate?: string;
  endDate?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  userId: string;
  userEmail?: string;
  workspaceId: string;
  workspaceName?: string;
  packageId: string;
  packageName?: string;
  packageSnapshot?: PackageSnapshot;
  billingPeriod: BillingPeriod;
  amount?: number;
  uniqueCode?: number;
  totalAmount: number;
  paymentMethod: PaymentMethodSub;
  status: InvoiceStatus;
  proofUrl?: string;
  proofNote?: string;
  adminNote?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BankAccount {
  id: string;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  instructions: string;
  isActive: boolean;
}

export interface PaymentSettings {
  bankAccounts: BankAccount[];
  qrisEnabled: boolean;
  qrisMerchantName: string;
  qrisImageUrl: string;
  qrisInstructions: string;
  posQrisEnabled?: boolean;
  updatedAt?: unknown;
}

export interface PlatformSettings {
  brandName: string;
  tagline: string;
  heroTitle: string;
  heroSubtitle: string;
  announcement: string;
  maintenanceMode: boolean;
  supportWhatsapp: string;
  supportEmail: string;
  updatedAt?: unknown;
}

export interface AuditLog {
  id: string;
  actorId: string;
  actorEmail?: string;
  action: string;
  targetType: string;
  targetId?: string;
  summary?: string;
  beforeData?: Record<string, unknown>;
  afterData?: Record<string, unknown>;
  createdAt?: unknown;
}

export interface AppNotification {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning';
  isRead: boolean;
  paymentId?: string;
  createdAt?: unknown;
}

export type DefaultPaymentMethod = 'qris' | 'bank_transfer' | 'none';
export type PaymentStatus = 'PENDING' | 'VERIFIED' | 'REJECTED' | 'EXPIRED';

export interface BankAccountRecord {
  id: string;
  bank_name: string;
  account_holder: string;
  account_number: string;
  bank_logo_url?: string;
  instructions?: string;
  is_active: boolean;
  is_default: boolean;
  display_order: number;
  created_at?: unknown;
  updated_at?: unknown;
}

export interface PaymentSettingsV2 {
  qris_enabled: boolean;
  qris_display_name: string;
  qris_image_url: string;
  qris_description: string;
  payment_instructions: string;
  default_payment_method: DefaultPaymentMethod;
  // Backwards-compatible legacy fields preserved so existing docs/POS keep working
  bankAccounts?: BankAccount[];
  qrisEnabled?: boolean;
  qrisMerchantName?: string;
  qrisImageUrl?: string;
  qrisInstructions?: string;
  posQrisEnabled?: boolean;
  updated_at?: unknown;
  updated_by?: string;
  updatedAt?: unknown;
}

export interface BankAccountSnapshot {
  id: string;
  bank_name: string;
  account_holder: string;
  account_number: string;
  instructions?: string;
}

export interface PaymentRecord {
  id: string;
  payment_id: string;
  user_id: string;
  user_name: string;
  user_email: string;
  workspace_id: string;
  workspace_name: string;
  plan_id: string;
  plan_name_snapshot: string;
  package_snapshot?: PackageSnapshot;
  billing_period: BillingPeriod;
  amount: number;
  unique_code?: number;
  total_amount: number;
  payment_method: 'qris' | 'bank_transfer';
  bank_account_id?: string;
  bank_snapshot?: BankAccountSnapshot;
  payment_proof_url: string;
  transfer_reference: string;
  status: PaymentStatus;
  submitted_at: string;
  verified_at?: string;
  verified_by?: string;
  rejection_reason?: string;
  resubmitted_from?: string;
  created_at?: unknown;
  updated_at?: unknown;
}

export interface SubscriptionHistoryRecord {
  id: string;
  user_id: string;
  workspace_id: string;
  subscription_id: string;
  plan_id: string;
  plan_name: string;
  billing_period: 'monthly' | 'yearly' | 'lifetime';
  payment_id?: string;
  action: 'activated' | 'renewed' | 'upgraded' | 'expired' | 'free_created';
  start_date: string;
  expiration_date?: string;
  created_by?: string;
  created_at?: unknown;
}

export interface PendingWebsiteDraft {
  templateId: string;
  storeName: string;
  storeDescription: string;
  promoBadge: string;
  promoHeadline: string;
  promoSubtitle: string;
  primaryColor: string;
  logoUrl: string;
  bannerUrl: string;
  whatsapp: string;
  address: string;
  instagram: string;
  products: {
    id: string;
    name: string;
    category: 'Makanan' | 'Minuman' | 'Fashion' | 'Produk lainnya';
    price: number;
    discountPrice?: number;
    imageUrl: string;
  }[];
  savedAt: string;
}

