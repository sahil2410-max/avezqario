import { useEffect, useMemo, useState } from 'react';
import { apiUrl } from '../../lib/apiBase';
import {
  AlertCircle,
  CheckCircle2,
  Globe,
  RefreshCw,
  Save,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import type {
  CountryCode,
  CurrencyCode,
  DutyMode,
  FxRoundingRule,
  GlobalSellingConfig,
  OrderRecord,
} from '../../types';
import { adminFetch } from '../../lib/firebase';
import { formatINR } from '../../utils/commerce';
import {
  ALLOWED_COUNTRY_CODES,
  ALLOWED_CURRENCIES,
  DEFAULT_GLOBAL_SELLING_CONFIG,
  formatCurrencyPrice,
  getEffectiveFxRate,
  mergeGlobalSellingConfig,
} from '../../utils/globalSelling';

interface GlobalSellingViewProps {
  config: GlobalSellingConfig;
  orders: OrderRecord[];
  onSaveConfig: (next: GlobalSellingConfig) => Promise<void>;
  onOpenInternationalPricing?: () => void;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

interface AlternativeGatewayItem {
  name: string;
  bestFor?: string;
  currencies?: CurrencyCode[];
  requirement?: string;
  supports?: string;
  notes?: string;
}

interface RazorpayDiagnostic {
  configured: boolean;
  keyId: string | null;
  mode?: 'live' | 'test' | 'unconfigured';
  internationalConfigured: boolean;
  approvedCurrencies: CurrencyCode[];
  accountVerified?: boolean;
  reason?: string;
  message?: string;
  rawGatewayNote?: string;
  alternativeGateways?: AlternativeGatewayItem[];
}

interface ShiprocketDiagnostic {
  configured: boolean;
  connected: boolean;
  message: string;
}

export function GlobalSellingView({
  config,
  orders,
  onSaveConfig,
  onOpenInternationalPricing,
  onToast,
}: GlobalSellingViewProps) {
  const [draft, setDraft] = useState<GlobalSellingConfig>(config);
  const [saving, setSaving] = useState(false);
  const [syncingRates, setSyncingRates] = useState(false);
  const [checkingRzp, setCheckingRzp] = useState(false);
  const [checkingSr, setCheckingSr] = useState(false);
  const [rzpDiag, setRzpDiag] = useState<RazorpayDiagnostic | null>(null);
  const [srDiag, setSrDiag] = useState<ShiprocketDiagnostic | null>(null);

  useEffect(() => {
    setDraft(config);
  }, [config]);

  useEffect(() => {
    fetch(apiUrl('/api/payments/config'))
      .then((res) => res.json())
      .then((data) => setRzpDiag(data as RazorpayDiagnostic))
      .catch(() => null);
  }, []);

  const intlOrders = useMemo(
    () => orders.filter((o) => Boolean(o.isInternational || (o.currency && o.currency !== 'INR'))),
    [orders],
  );
  const intlRevenueInr = useMemo(
    () =>
      intlOrders
        .filter((o) => o.orderStatus !== 'cancelled' && o.orderStatus !== 'refunded')
        .reduce((sum, o) => sum + (o.inrTotalAmount ?? o.totalAmount), 0),
    [intlOrders],
  );

  const handleSyncRates = async () => {
    setSyncingRates(true);
    try {
      const res = await fetch(apiUrl('/api/global/rates?force=1'));
      const data = await res.json();
      if (!res.ok || !data.rates) {
        throw new Error(data.error || 'Could not fetch live exchange rates.');
      }
      setDraft((prev) =>
        mergeGlobalSellingConfig(prev, {
          rates: {
            ...prev.rates,
            ...data.rates,
          },
        }),
      );
      const isLive = data.source === 'live_api' || Boolean(data.liveFetched);
      onToast(
        isLive
          ? 'Live exchange rates fetched. Click Save Changes to publish.'
          : data.warning || 'Used cached/fallback FX rates (live provider unreachable).',
        isLive ? 'success' : 'info',
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'FX sync failed.', 'error');
    } finally {
      setSyncingRates(false);
    }
  };

  const handleVerifyRazorpay = async () => {
    setCheckingRzp(true);
    try {
      const res = await adminFetch('/api/admin/global/verify-razorpay', {
        method: 'POST',
      });
      const data = (await res.json()) as RazorpayDiagnostic;
      setRzpDiag(data);
      const okIntl = Boolean(data.internationalConfigured && data.accountVerified !== false);
      onToast(
        data.message ||
          data.reason ||
          (okIntl
            ? 'Razorpay international mode confirmed.'
            : 'Razorpay international payments are not enabled yet.'),
        okIntl ? 'success' : 'info',
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not verify Razorpay.', 'error');
    } finally {
      setCheckingRzp(false);
    }
  };

  const handleTestShiprocket = async () => {
    setCheckingSr(true);
    try {
      const res = await adminFetch('/api/admin/global/test-shiprocket', {
        method: 'POST',
      });
      const data = (await res.json()) as ShiprocketDiagnostic;
      setSrDiag(data);
      onToast(data.message, data.connected ? 'success' : 'info');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Shiprocket X check failed.', 'error');
    } finally {
      setCheckingSr(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const sanitized: GlobalSellingConfig = mergeGlobalSellingConfig(DEFAULT_GLOBAL_SELLING_CONFIG, {
        ...draft,
        fxMarginPercent: Math.max(0, Math.min(25, Number(draft.fxMarginPercent) || 0)),
        markets: {
          ...draft.markets,
          IN: {
            ...draft.markets.IN,
            enabled: true,
            isDefault: (draft.defaultCountry || 'IN') === 'IN',
          },
        },
      });
      await onSaveConfig(sanitized);
    } finally {
      setSaving(false);
    }
  };

  const updateMarketField = (
    code: CountryCode,
    patch: Partial<GlobalSellingConfig['markets'][CountryCode]>,
  ) => {
    setDraft((prev) => ({
      ...prev,
      markets: {
        ...prev.markets,
        [code]: {
          ...prev.markets[code],
          ...patch,
        },
      },
    }));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#111111]">
            Global Selling &amp; Markets
          </h1>
          <p className="text-xs text-[#666666] mt-0.5">
            Base prices remain in INR (Surat, Gujarat). Manage US, UK, Canada, Australia, UAE &amp;
            India currencies, shipping, duties, and compliance.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onOpenInternationalPricing && (
            <button
              type="button"
              onClick={onOpenInternationalPricing}
              className="h-9 px-3.5 rounded-lg border border-[#D4CEC2] bg-white text-xs font-medium text-[#111111] hover:bg-[#FAF9F6]"
            >
              Country Product Pricing →
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setDraft(DEFAULT_GLOBAL_SELLING_CONFIG);
              onToast('Reset draft to default market rules. Click Save Changes to publish.', 'info');
            }}
            className="h-9 px-3.5 rounded-lg border border-[#D4CEC2] bg-white text-xs font-medium hover:bg-[#FAF9F6]"
          >
            Reset Defaults
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="h-9 px-4 rounded-lg bg-[#111111] text-[#F4F1EA] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#2a2a2a] disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>

      {/* Master International Selling Switch + Quick Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white border border-[#E3DDD2] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#111111] text-[#F4F1EA] flex items-center justify-center shrink-0">
              <Globe className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#111111]">
                Selected Countries International Selling
              </h2>
              <p className="text-xs text-[#666666] mt-0.5 max-w-lg">
                Only India plus the 5 enabled export markets (US, UK, Canada, Australia, UAE) can
                appear in the storefront Country Selector. All other countries stay disabled.
              </p>
            </div>
          </div>
          <label className="inline-flex items-center gap-2.5 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={draft.internationalEnabled}
              onChange={(e) =>
                setDraft((p) => ({ ...p, internationalEnabled: e.target.checked }))
              }
              className="w-4 h-4 accent-[#111111]"
            />
            {draft.internationalEnabled ? 'International Active' : 'India Only'}
          </label>
        </div>

        <div className="bg-white border border-[#E3DDD2] rounded-xl p-5 flex flex-col justify-center tabular-nums">
          <p className="text-xs text-[#666666]">International Orders / Revenue (INR Eq.)</p>
          <p className="font-display text-2xl font-semibold text-[#111111] mt-1">
            {intlOrders.length} · {formatINR(intlRevenueInr)}
          </p>
          <p className="text-[11px] text-[#777777] mt-1">
            Dispatched from {draft.exportDocs.shipperCityState || 'Surat, Gujarat, India'}
          </p>
        </div>
      </div>

      {/* Approved Markets Table */}
      <div className="bg-white border border-[#E3DDD2] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EAE6DE] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#111111]">Approved Markets &amp; Shipping Rates</h2>
            <p className="text-xs text-[#666666]">
              Shipping is calculated as Base (INR) + Weight Rate × Package Kg, waived above threshold.
            </p>
          </div>
          <span className="text-[11px] font-mono text-[#666666]">Base Currency: INR ₹</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse tabular-nums">
            <thead>
              <tr className="border-b border-[#EAE6DE] bg-[#FAF9F6] text-[#666666] font-medium">
                <th className="py-3 px-4">Country</th>
                <th className="py-3 px-3">Enabled</th>
                <th className="py-3 px-3">Base Ship (₹)</th>
                <th className="py-3 px-3">Per Kg (₹)</th>
                <th className="py-3 px-3">Free Above (₹)</th>
                <th className="py-3 px-3">Tax %</th>
                <th className="py-3 px-3">DDP Duty %</th>
                <th className="py-3 px-4">Delivery ETA</th>
              </tr>
            </thead>
            <tbody>
              {ALLOWED_COUNTRY_CODES.map((code) => {
                const m = draft.markets[code];
                const isIndia = code === 'IN';
                return (
                  <tr key={code} className="border-b border-[#F0ECE4]">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[#111111]">
                        {m.flag} {m.name}
                      </p>
                      <p className="text-[11px] text-[#666666] font-mono">
                        {m.currency} ({m.symbol.trim()}) {isIndia ? '· Primary Base' : ''}
                      </p>
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="checkbox"
                        disabled={isIndia}
                        checked={isIndia ? true : m.enabled}
                        onChange={(e) => updateMarketField(code, { enabled: e.target.checked })}
                        aria-label={`Enable ${m.name}`}
                        className="w-4 h-4 accent-[#111111]"
                      />
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="number"
                        min={0}
                        value={m.shippingBaseInr}
                        onChange={(e) =>
                          updateMarketField(code, { shippingBaseInr: Math.max(0, Number(e.target.value) || 0) })
                        }
                        className="w-24 h-8 px-2 rounded border border-[#D4CEC2] bg-white"
                      />
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="number"
                        min={0}
                        value={m.shippingPerKgInr}
                        onChange={(e) =>
                          updateMarketField(code, { shippingPerKgInr: Math.max(0, Number(e.target.value) || 0) })
                        }
                        className="w-20 h-8 px-2 rounded border border-[#D4CEC2] bg-white"
                      />
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="number"
                        min={0}
                        value={m.freeShippingThresholdInr}
                        onChange={(e) =>
                          updateMarketField(code, {
                            freeShippingThresholdInr: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-24 h-8 px-2 rounded border border-[#D4CEC2] bg-white"
                      />
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="number"
                        min={0}
                        max={40}
                        step="0.5"
                        value={m.taxPercent || 0}
                        onChange={(e) =>
                          updateMarketField(code, {
                            taxPercent: Math.max(0, Math.min(40, Number(e.target.value) || 0)),
                          })
                        }
                        className="w-16 h-8 px-2 rounded border border-[#D4CEC2] bg-white"
                      />
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="number"
                        min={0}
                        max={60}
                        disabled={isIndia}
                        value={m.ddpDutyPercent}
                        onChange={(e) =>
                          updateMarketField(code, {
                            ddpDutyPercent: Math.max(0, Math.min(60, Number(e.target.value) || 0)),
                          })
                        }
                        className="w-16 h-8 px-2 rounded border border-[#D4CEC2] bg-white disabled:bg-[#FAF9F6]"
                      />
                    </td>
                    <td className="py-3 px-4">
                      <input
                        value={m.estimatedDelivery}
                        onChange={(e) => updateMarketField(code, { estimatedDelivery: e.target.value })}
                        className="w-56 h-8 px-2.5 rounded border border-[#D4CEC2] bg-white"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Currency Conversion & Rounding */}
      <div className="bg-white border border-[#E3DDD2] rounded-xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#111111]">Currency Conversion &amp; FX Margin</h2>
            <p className="text-xs text-[#666666]">
              Synced from live FX provider and safely cached. Margin &amp; psychological rounding apply automatically.
            </p>
          </div>
          <button
            type="button"
            disabled={syncingRates}
            onClick={handleSyncRates}
            className="h-9 px-3.5 rounded-lg border border-[#D4CEC2] bg-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#FAF9F6] disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingRates ? 'animate-spin' : ''}`} />
            {syncingRates ? 'Syncing FX...' : 'Sync Live Rates'}
          </button>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div>
            <label className="block text-[#666666] mb-1">FX Conversion Margin (%)</label>
            <input
              type="number"
              min={0}
              max={25}
              step="0.25"
              value={draft.fxMarginPercent}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  fxMarginPercent: Math.max(0, Math.min(25, Number(e.target.value) || 0)),
                }))
              }
              className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2] tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[#666666] mb-1">Psychological Price Rounding</label>
            <select
              value={draft.roundingRule}
              onChange={(e) =>
                setDraft((p) => ({ ...p, roundingRule: e.target.value as FxRoundingRule }))
              }
              className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2] bg-white"
            >
              <option value="0.99">End in .99 (e.g. $59.99)</option>
              <option value="0.95">End in .95 (e.g. $59.95)</option>
              <option value="nearest_1">Nearest whole unit ($60.00)</option>
              <option value="nearest_5">Nearest 5 units ($60.00)</option>
              <option value="none">Exact 2 decimals</option>
            </select>
          </div>
          <div>
            <label className="block text-[#666666] mb-1">Duties &amp; Customs Mode</label>
            <select
              value={draft.activeDutyMode}
              onChange={(e) =>
                setDraft((p) => ({ ...p, activeDutyMode: e.target.value as DutyMode }))
              }
              className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2] bg-white"
            >
              <option value="DDU">DDU — Duties Paid by Customer on Delivery</option>
              <option value="DDP">DDP — Duties Estimated &amp; Collected Upfront</option>
            </select>
          </div>
          <div>
            <label className="block text-[#666666] mb-1">International Shipping Provider</label>
            <select
              value={draft.shippingProvider}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  shippingProvider: e.target.value as 'manual_rates' | 'shiprocket_x',
                }))
              }
              className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2] bg-white"
            >
              <option value="manual_rates">Configured Market Rates</option>
              <option value="shiprocket_x">Shiprocket X Live Quotes</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse tabular-nums">
            <thead>
              <tr className="border-b border-[#EAE6DE] bg-[#FAF9F6] text-[#666666] font-medium">
                <th className="py-2.5 px-3">Currency</th>
                <th className="py-2.5 px-3">Live Base (1 INR =)</th>
                <th className="py-2.5 px-3">Manual Override</th>
                <th className="py-2.5 px-3">Effective Rate</th>
                <th className="py-2.5 px-3">Sample ₹2,999 Item</th>
                <th className="py-2.5 px-3">Source</th>
              </tr>
            </thead>
            <tbody>
              {ALLOWED_CURRENCIES.filter((c) => c !== 'INR').map((cur) => {
                const entry = draft.rates[cur];
                const { effectiveRate, source } = getEffectiveFxRate(draft, cur);
                const previewVal = Number((2999 * effectiveRate).toFixed(2));
                return (
                  <tr key={cur} className="border-b border-[#F0ECE4]">
                    <td className="py-2.5 px-3 font-mono font-semibold text-[#111111]">{cur}</td>
                    <td className="py-2.5 px-3 font-mono text-[#555555]">
                      {entry?.baseRateFromInr?.toFixed(6) ?? '—'}
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        type="number"
                        step="0.0001"
                        min={0}
                        placeholder="Auto"
                        value={entry?.manualOverrideRate ?? ''}
                        onChange={(e) => {
                          const v = e.target.value.trim();
                          const num = v ? Number(v) : null;
                          setDraft((prev) => ({
                            ...prev,
                            rates: {
                              ...prev.rates,
                              [cur]: {
                                ...prev.rates[cur],
                                manualOverrideRate: num && num > 0 ? num : null,
                              },
                            },
                          }));
                        }}
                        className="w-28 h-8 px-2 rounded border border-[#D4CEC2] font-mono bg-white"
                      />
                    </td>
                    <td className="py-2.5 px-3 font-mono font-semibold text-[#111111]">
                      {effectiveRate.toFixed(6)}
                    </td>
                    <td className="py-2.5 px-3 font-medium">
                      {formatCurrencyPrice(previewVal, cur)}
                    </td>
                    <td className="py-2.5 px-3 uppercase text-[10px] text-[#666666]">{source}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Razorpay International & Shiprocket X Diagnostics */}
      <div className="grid lg:grid-cols-2 gap-5">
        {/* Payment Readiness */}
        <div className="bg-white border border-[#E3DDD2] rounded-xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#111111] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#111111]" />
                Razorpay International Readiness
              </h2>
              <p className="text-xs text-[#666666] mt-0.5">
                Foreign currency charges stay disabled until Razorpay international approval is confirmed.
              </p>
            </div>
            <button
              type="button"
              disabled={checkingRzp}
              onClick={handleVerifyRazorpay}
              className="h-8 px-3 rounded-lg border border-[#D4CEC2] text-xs font-medium hover:bg-[#FAF9F6] disabled:opacity-60 shrink-0"
            >
              {checkingRzp ? 'Checking...' : 'Verify Account'}
            </button>
          </div>

          <div
            className={`rounded-lg border p-3.5 text-xs space-y-1.5 ${
              rzpDiag?.internationalConfigured
                ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]'
                : 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]'
            }`}
          >
            <p className="font-semibold flex items-center gap-1.5">
              {rzpDiag?.internationalConfigured ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : (
                <AlertCircle className="w-4 h-4" />
              )}
              {rzpDiag?.internationalConfigured
                ? `International Enabled (${rzpDiag.approvedCurrencies.join(', ')})`
                : 'International Payments Pending Razorpay Approval'}
            </p>
            <p className="leading-relaxed">{rzpDiag?.reason || rzpDiag?.message}</p>
            {!rzpDiag?.internationalConfigured && (
              <p className="font-mono text-[11px] pt-1">
                Required server env: RAZORPAY_INTERNATIONAL_APPROVED=true &amp;
                RAZORPAY_APPROVED_CURRENCIES=INR,USD,GBP,CAD,AUD,AED
              </p>
            )}
          </div>

          <div className="space-y-2 text-xs">
            <p className="font-semibold text-[#111111]">Alternative International Gateways (If Razorpay Declines a Currency)</p>
            <div className="space-y-1.5">
              {(rzpDiag?.alternativeGateways || [
                {
                  name: 'Stripe',
                  supports: 'USD, GBP, CAD, AUD, AED',
                  notes: 'Global cards, Apple Pay, Google Pay (US/UK/international entity or invite)',
                },
                {
                  name: 'PayPal Commerce Platform',
                  supports: 'USD, GBP, CAD, AUD',
                  notes: 'Strong trust for US/UK/CA/AU buyers (INR domestic excluded)',
                },
                {
                  name: 'PayGlocal',
                  supports: 'USD, GBP, CAD, AUD, AED',
                  notes: 'Built for Indian exporters accepting international cards with e-FIRC',
                },
              ]).map((gw) => (
                <div key={gw.name} className="rounded-lg bg-[#FAF9F6] border border-[#EAE6DE] p-2.5">
                  <div className="flex justify-between gap-2 font-medium text-[#111111]">
                    <span>{gw.name}</span>
                    <span className="font-mono text-[11px] text-[#555555]">
                      {gw.currencies?.join(', ') || gw.supports}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#666666] mt-0.5">
                    {gw.bestFor || gw.notes}
                    {gw.requirement ? ` — ${gw.requirement}` : ''}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Shiprocket X & Export Documentation */}
        <div className="bg-white border border-[#E3DDD2] rounded-xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#111111] flex items-center gap-1.5">
                <Truck className="w-4 h-4 text-[#111111]" />
                Shiprocket X &amp; Indian Export Docs
              </h2>
              <p className="text-xs text-[#666666] mt-0.5">
                Surat, Gujarat export details printed automatically on Commercial Invoices.
              </p>
            </div>
            <button
              type="button"
              disabled={checkingSr}
              onClick={handleTestShiprocket}
              className="h-8 px-3 rounded-lg border border-[#D4CEC2] text-xs font-medium hover:bg-[#FAF9F6] disabled:opacity-60 shrink-0"
            >
              {checkingSr ? 'Testing...' : 'Test Shiprocket X'}
            </button>
          </div>

          {srDiag && (
            <div
              className={`rounded-lg border p-3 text-xs ${
                srDiag.connected
                  ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]'
                  : 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]'
              }`}
            >
              {srDiag.message}
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-[#666666] mb-1">IEC Code (DGFT)</label>
              <input
                value={draft.exportDocs.iecCode}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    exportDocs: { ...p.exportDocs, iecCode: e.target.value.toUpperCase() },
                  }))
                }
                placeholder="e.g. AABCA1234E"
                className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2] font-mono"
              />
            </div>
            <div>
              <label className="block text-[#666666] mb-1">AD Code (Authorized Dealer Bank)</label>
              <input
                value={draft.exportDocs.adCode}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    exportDocs: { ...p.exportDocs, adCode: e.target.value.toUpperCase() },
                  }))
                }
                placeholder="e.g. 0001234-1234567"
                className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2] font-mono"
              />
            </div>
            <div>
              <label className="block text-[#666666] mb-1">GST LUT ARN / Number</label>
              <input
                value={draft.exportDocs.lutNumber}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    exportDocs: { ...p.exportDocs, lutNumber: e.target.value.toUpperCase() },
                  }))
                }
                placeholder="e.g. AD240326000123A"
                className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2] font-mono"
              />
            </div>
            <div>
              <label className="block text-[#666666] mb-1">Default Garment HSN Code</label>
              <input
                value={draft.exportDocs.defaultHsnCode}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    exportDocs: { ...p.exportDocs, defaultHsnCode: e.target.value },
                  }))
                }
                placeholder="61091000"
                className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2] font-mono"
              />
            </div>
            <div>
              <label className="block text-[#666666] mb-1">GSTIN</label>
              <input
                value={draft.exportDocs.gstin}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    exportDocs: { ...p.exportDocs, gstin: e.target.value.toUpperCase() },
                  }))
                }
                placeholder="24AAAAA0000A1Z5"
                className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2] font-mono"
              />
            </div>
            <div className="flex items-end pb-1.5">
              <label className="inline-flex items-center gap-2 font-medium text-[#111111] cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.exportDocs.exportZeroRatedLut}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      exportDocs: { ...p.exportDocs, exportZeroRatedLut: e.target.checked },
                    }))
                  }
                  className="w-4 h-4 accent-[#111111]"
                />
                Zero-Rated Export Under LUT
              </label>
            </div>
          </div>

          <div className="text-xs space-y-2">
            <div>
              <label className="block text-[#666666] mb-1">Customer Customs &amp; Duty Disclosure</label>
              <textarea
                rows={2}
                value={draft.dutyDisclosureText}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, dutyDisclosureText: e.target.value }))
                }
                className="w-full p-2.5 rounded-lg border border-[#D4CEC2]"
              />
            </div>
            <div>
              <label className="block text-[#666666] mb-1">Commercial Invoice Declaration</label>
              <textarea
                rows={2}
                value={draft.exportDocs.commercialInvoiceDeclaration}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    exportDocs: {
                      ...p.exportDocs,
                      commercialInvoiceDeclaration: e.target.value,
                    },
                  }))
                }
                className="w-full p-2.5 rounded-lg border border-[#D4CEC2]"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
