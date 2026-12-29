import { BillingPeriod, Invoice, PaymentMethodSub, SubscriptionPlan } from '../types';
import { makeInvoiceNumber } from '../lib/utils';

export interface PaymentProviderAdapter {
  id: string;
  label: string;
  mode: 'manual' | 'gateway';
  enabled: boolean;
  description: string;
}

export const PAYMENT_PROVIDERS: PaymentProviderAdapter[] = [
  {
    id: 'bank_transfer',
    label: 'Transfer Bank Manual',
    mode: 'manual',
    enabled: true,
    description: 'Verifikasi manual oleh Admin dengan kode unik nominal.',
  },
  {
    id: 'qris_manual',
    label: 'QRIS Manual',
    mode: 'manual',
    enabled: true,
    description: 'Scan QRIS statis/dinamis toko lalu unggah bukti bayar.',
  },
  {
    id: 'gateway_webhook',
    label: 'Payment Gateway Otomatis (Siap Integrasi)',
    mode: 'gateway',
    enabled: false,
    description: 'Slot modular untuk Midtrans / Xendit / Tripay beserta webhook rekonsiliasi otomatis.',
  },
];

export function calculatePlanPrice(plan: SubscriptionPlan, period: BillingPeriod): { baseAmount: number; isPromo: boolean } {
  if (period === 'monthly') {
    if (plan.promoActive && typeof plan.promoPrice === 'number' && plan.promoPrice > 0 && plan.promoPrice < plan.monthlyPrice) {
      return { baseAmount: plan.promoPrice, isPromo: true };
    }
    return { baseAmount: plan.monthlyPrice, isPromo: false };
  }
  return { baseAmount: plan.yearlyPrice, isPromo: false };
}

export function generateInvoicePayload(params: {
  id: string;
  userId: string;
  userEmail: string;
  workspaceId: string;
  workspaceName: string;
  plan: SubscriptionPlan;
  featureKeys: string[];
  featureLabels: string[];
  billingPeriod: BillingPeriod;
  paymentMethod: PaymentMethodSub;
}): Omit<Invoice, 'createdAt' | 'updatedAt'> {
  const { baseAmount } = calculatePlanPrice(params.plan, params.billingPeriod);
  const uniqueCode = baseAmount > 0 ? Math.floor(100 + Math.random() * 899) : 0;
  return {
    id: params.id,
    invoiceNumber: makeInvoiceNumber(),
    userId: params.userId,
    userEmail: params.userEmail,
    workspaceId: params.workspaceId,
    workspaceName: params.workspaceName,
    packageId: params.plan.id,
    packageName: params.plan.name,
    packageSnapshot: {
      id: params.plan.id,
      name: params.plan.name,
      slug: params.plan.slug,
      monthlyPrice: params.plan.monthlyPrice,
      yearlyPrice: params.plan.yearlyPrice,
      promoPrice: params.plan.promoPrice || 0,
      promoActive: !!params.plan.promoActive,
      featureKeys: params.featureKeys,
      featureLabels: params.featureLabels,
      limits: params.plan.limits || {
        maxStaff: 1,
        maxOutlets: 1,
        maxBranches: 1,
        maxWebsites: 1,
        productsUnlimited: true,
        categoriesUnlimited: true,
        variantsUnlimited: true,
      },
      capturedAt: new Date().toISOString(),
    },
    billingPeriod: params.billingPeriod,
    amount: baseAmount,
    uniqueCode,
    totalAmount: baseAmount + uniqueCode,
    paymentMethod: params.paymentMethod,
    status: 'unpaid',
  };
}
