import React from 'react';
import { Lock, ArrowUpRight } from 'lucide-react';

interface FeatureGateProps {
  title: string;
  description: string;
  requiredPlan?: string;
  onUpgrade: () => void;
}

export const FeatureGate: React.FC<FeatureGateProps> = ({
  title,
  description,
  requiredPlan = 'paket berbayar',
  onUpgrade,
}) => {
  return (
    <div className="rounded-2xl bg-white border border-[#DCE3DF] p-8 sm:p-10 text-center max-w-xl mx-auto my-6">
      <div className="w-12 h-12 mx-auto rounded-xl bg-[#ECFDF5] text-[#0D4A35] flex items-center justify-center mb-4">
        <Lock className="w-6 h-6" />
      </div>
      <h3 className="text-lg font-bold text-[#0F1F18]">{title}</h3>
      <p className="mt-2 text-sm text-[#4A5D54] leading-relaxed">{description}</p>
      <p className="mt-3 text-xs text-[#7B8E85]">
        Tersedia mulai <span className="font-semibold text-[#0F1F18]">{requiredPlan}</span>. Data Anda tetap aman dan tidak akan terhapus saat berpindah paket.
      </p>
      <button
        type="button"
        onClick={onUpgrade}
        className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0D4A35] text-white text-sm font-semibold hover:bg-[#116145] transition-colors cursor-pointer"
      >
        Lihat Paket & Upgrade
        <ArrowUpRight className="w-4 h-4" />
      </button>
    </div>
  );
};
