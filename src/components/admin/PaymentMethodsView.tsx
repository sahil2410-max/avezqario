import { useEffect, useState } from 'react';
import { apiUrl } from '../../lib/apiBase';
import { AlertCircle, CheckCircle2, CreditCard, Landmark, Save, ShieldCheck, Smartphone, Truck } from 'lucide-react';
import type { CurrencyCode, PaymentMethodSettings, SiteSettings } from '../../types';
import { DEFAULT_SITE_SETTINGS } from '../../data/defaultSettings';

interface PaymentMethodsViewProps {
  siteSettings: SiteSettings;
  onSaveSiteSettings: (settings: SiteSettings) => Promise<void>;
}

interface AlternativeGatewayMeta {
  name: string;
  bestFor?: string;
  currencies?: CurrencyCode[];
  requirement?: string;
}

interface ServerPaymentStatus {
  configured: boolean;
  internationalConfigured?: boolean;
  approvedCurrencies?: CurrencyCode[];
  alternativeGateways?: AlternativeGatewayMeta[];
  keyId: string | null;
  message: string;
}

export function PaymentMethodsView({ siteSettings, onSaveSiteSettings }: PaymentMethodsViewProps) {
  const [serverStatus, setServerStatus] = useState<ServerPaymentStatus | null>(null);
  const [payments, setPayments] = useState<PaymentMethodSettings>(
    siteSettings.payments || DEFAULT_SITE_SETTINGS.payments!,
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setPayments(siteSettings.payments || DEFAULT_SITE_SETTINGS.payments!);
  }, [siteSettings]);

  useEffect(() => {
    fetch(apiUrl('/api/payments/config'))
      .then((res) => res.json())
      .then((data: ServerPaymentStatus) => setServerStatus(data))
      .catch(() =>
        setServerStatus({
          configured: false,
          keyId: null,
          message: 'Unable to reach /api/payments/config.',
        }),
      );
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveSiteSettings({
        ...siteSettings,
        payments,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#111111]">Payment Methods</h1>
          <p className="text-xs text-[#666666] mt-0.5">
            Configure checkout methods. Secret gateway keys are stored strictly on the backend server.
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="h-9 px-4 rounded-lg bg-[#111111] text-[#F4F1EA] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
        >
          <Save className="w-3.5 h-3.5" />
          {saving ? 'Saving...' : 'Save Payment Settings'}
        </button>
      </div>

      {/* Razorpay */}
      <div className="bg-white border border-[#E3DDD2] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#111111] text-[#F4F1EA] flex items-center justify-center shrink-0">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#111111]">Razorpay (Cards, UPI, NetBanking)</h2>
              <p className="text-xs text-[#666666] mt-0.5">
                Primary Indian payment gateway with server-side HMAC-SHA256 verification.
              </p>
            </div>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium ${
              serverStatus?.configured
                ? 'bg-[#DCFCE7] text-[#166534]'
                : 'bg-[#FEF3C7] text-[#92400E]'
            }`}
          >
            {serverStatus?.configured ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                Configured (Live/Test)
              </>
            ) : (
              <>
                <AlertCircle className="w-3.5 h-3.5" />
                Awaiting Server Keys
              </>
            )}
          </span>
        </div>

        <div className="rounded-lg bg-[#FAF9F6] border border-[#EAE6DE] p-4 text-xs space-y-1.5">
          <p className="font-medium text-[#111111] flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#166534]" />
            Security Architecture
          </p>
          <p className="text-[#555555] leading-relaxed">
            Secrets are never stored in Firestore or exposed to browsers. Configure these environment
            variables on your server to enable live Razorpay checkout:
          </p>
          <div className="flex flex-wrap gap-2 pt-1 font-mono text-[11px]">
            <span className="px-2 py-1 rounded bg-white border border-[#DDD7CB]">RAZORPAY_KEY_ID</span>
            <span className="px-2 py-1 rounded bg-white border border-[#DDD7CB]">RAZORPAY_KEY_SECRET</span>
            <span className="px-2 py-1 rounded bg-white border border-[#DDD7CB]">RAZORPAY_WEBHOOK_SECRET</span>
            <span className="px-2 py-1 rounded bg-white border border-[#DDD7CB]">RAZORPAY_INTERNATIONAL_APPROVED</span>
            <span className="px-2 py-1 rounded bg-white border border-[#DDD7CB]">RAZORPAY_APPROVED_CURRENCIES</span>
          </div>
          {serverStatus?.keyId && (
            <p className="pt-1 font-mono text-[#111111]">Active Key ID: {serverStatus.keyId}</p>
          )}
        </div>

        {/* International Multi-Currency Readiness */}
        <div
          className={`rounded-lg border p-4 text-xs space-y-2 ${
            serverStatus?.internationalConfigured
              ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
              : 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
          }`}
        >
          <p className="font-semibold">
            {serverStatus?.internationalConfigured
              ? `International Multi-Currency Approved (${(serverStatus.approvedCurrencies || ['INR']).join(', ')})`
              : 'International Multi-Currency Disabled Pending Razorpay Approval'}
          </p>
          <p className="leading-relaxed text-[#444444]">
            {serverStatus?.message ||
              'Set RAZORPAY_INTERNATIONAL_APPROVED=true after Razorpay approves international cards (USD, GBP, CAD, AUD, AED) on your merchant account.'}
          </p>
          {serverStatus?.alternativeGateways && serverStatus.alternativeGateways.length > 0 && (
            <div className="pt-1.5 border-t border-black/10 space-y-1 text-[#333333]">
              <p className="font-semibold text-[11px] uppercase tracking-[0.08em]">
                Alternative International Gateways
              </p>
              {serverStatus.alternativeGateways.map((gw) => (
                <p key={gw.name} className="text-[11px]">
                  <strong>{gw.name}</strong> ({gw.currencies?.join(', ')}): {gw.bestFor}
                </p>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* UPI */}
      <div className="bg-white border border-[#E3DDD2] rounded-xl p-5 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#EFECE4] text-[#111111] flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#111111]">Direct UPI</h2>
              <p className="text-xs text-[#666666] mt-0.5">
                Automated UPI verification requires an active Razorpay or verified gateway integration.
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-md bg-[#F3F4F6] text-[#4B5563] text-xs font-medium">
            Via Razorpay
          </span>
        </div>
        <div className="max-w-md">
          <label className="block text-xs text-[#666666] mb-1">Business UPI ID (Reference Only)</label>
          <input
            value={payments.upiId}
            onChange={(e) => setPayments((p) => ({ ...p, upiId: e.target.value }))}
            placeholder="merchant@upi"
            className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2] text-xs"
          />
        </div>
      </div>

      {/* COD */}
      <div className="bg-white border border-[#E3DDD2] rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#EFECE4] text-[#111111] flex items-center justify-center shrink-0">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#111111]">Cash on Delivery (COD)</h2>
              <p className="text-xs text-[#666666] mt-0.5">
                Manual payment collection at delivery. Orders stay Pending until collected.
              </p>
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={payments.codEnabled}
              onChange={(e) => setPayments((p) => ({ ...p, codEnabled: e.target.checked }))}
              className="w-4 h-4 accent-[#111111]"
            />
            {payments.codEnabled ? 'Enabled' : 'Disabled'}
          </label>
        </div>
        <div className="grid sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block text-[#666666] mb-1">Optional COD Handling Fee (INR)</label>
            <input
              type="number"
              min={0}
              value={payments.codFee}
              onChange={(e) => setPayments((p) => ({ ...p, codFee: Math.max(0, Number(e.target.value) || 0) }))}
              className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2]"
            />
          </div>
          <div>
            <label className="block text-[#666666] mb-1">Checkout Instructions</label>
            <input
              value={payments.codInstructions}
              onChange={(e) => setPayments((p) => ({ ...p, codInstructions: e.target.value }))}
              className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2]"
            />
          </div>
        </div>
      </div>

      {/* Bank Transfer */}
      <div className="bg-white border border-[#E3DDD2] rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#EFECE4] text-[#111111] flex items-center justify-center shrink-0">
              <Landmark className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#111111]">Manual Bank Transfer (NEFT / IMPS)</h2>
              <p className="text-xs text-[#666666] mt-0.5">
                Display studio bank details for manual verification before marking orders Paid.
              </p>
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={payments.bankTransferEnabled}
              onChange={(e) =>
                setPayments((p) => ({ ...p, bankTransferEnabled: e.target.checked }))
              }
              className="w-4 h-4 accent-[#111111]"
            />
            {payments.bankTransferEnabled ? 'Enabled' : 'Disabled'}
          </label>
        </div>
        <div className="grid sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block text-[#666666] mb-1">Account Name</label>
            <input
              value={payments.bankAccountName}
              onChange={(e) => setPayments((p) => ({ ...p, bankAccountName: e.target.value }))}
              className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2]"
            />
          </div>
          <div>
            <label className="block text-[#666666] mb-1">Bank Name</label>
            <input
              value={payments.bankName}
              onChange={(e) => setPayments((p) => ({ ...p, bankName: e.target.value }))}
              className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2]"
            />
          </div>
          <div>
            <label className="block text-[#666666] mb-1">Account Number</label>
            <input
              value={payments.bankAccountNumber}
              onChange={(e) => setPayments((p) => ({ ...p, bankAccountNumber: e.target.value }))}
              className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2] font-mono"
            />
          </div>
          <div>
            <label className="block text-[#666666] mb-1">IFSC Code</label>
            <input
              value={payments.bankIfsc}
              onChange={(e) => setPayments((p) => ({ ...p, bankIfsc: e.target.value.toUpperCase() }))}
              className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2] font-mono"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
