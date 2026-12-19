import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { apiUrl } from '../lib/apiBase';
import { AlertCircle, ArrowLeft, Globe, Lock, ShieldAlert, Truck } from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  Address,
  CartItem,
  CountryCode,
  CurrencyCode,
  GlobalSellingConfig,
  OrderBreakdown,
  Product,
  ShippingAddressInput,
  ShippingQuoteOption,
} from '../types';
import { formatINR } from '../utils/commerce';
import {
  calculateOrderBreakdown,
  convertInrAmount,
  COUNTRY_META,
  DEFAULT_GLOBAL_SELLING_CONFIG,
  formatCurrencyPrice,
  getEnabledMarkets,
  normalizeCountryCode,
  normalizeShippingPinCode,
  resolveProductMarketPrice,
  validateCheckoutByCountry,
} from '../utils/globalSelling';
import { authFetch } from '../lib/firebase';
import type { FriendlyAuthError } from '../utils/customerAuth';
import { CustomerAuthPanel } from './CustomerAuthPanel';
import { SafeImage } from './SafeImage';

interface AlternativeGatewayMeta {
  name: string;
  bestFor?: string;
  currencies?: CurrencyCode[];
  requirement?: string;
}

interface RazorpayConfig {
  configured: boolean;
  internationalConfigured?: boolean;
  approvedCurrencies?: CurrencyCode[];
  alternativeGateways?: AlternativeGatewayMeta[];
  keyId: string | null;
  message: string;
}

interface RazorpaySuccessResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

interface CheckoutViewProps {
  items: CartItem[];
  products: Product[];
  user: User | null;
  savedAddresses: Address[];
  selectedCountry?: CountryCode;
  globalConfig?: GlobalSellingConfig;
  onSelectCountry?: (code: CountryCode) => void;
  onBack: () => void;
  authError?: FriendlyAuthError | null;
  onEmailSignIn: (params: {
    email: string;
    password: string;
    rememberMe: boolean;
  }) => Promise<void>;
  onEmailRegister: (params: {
    name: string;
    email: string;
    password: string;
    confirmPassword: string;
    rememberMe: boolean;
  }) => Promise<void>;
  onGoogleSignIn: (rememberMe?: boolean) => Promise<void>;
  onGoogleRedirectSignIn: (rememberMe?: boolean) => Promise<void>;
  onForgotPassword: (email: string) => Promise<void>;
  onResendVerification: () => Promise<void>;
  onRefreshVerification: () => Promise<boolean>;
  onSignOut: () => Promise<void>;
  onClearAuthError?: () => void;
  onCreatePendingOrder: (payload: {
    shipping: ShippingAddressInput;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    breakdown: OrderBreakdown;
    courierName?: string;
    chargeCurrency?: CurrencyCode;
    chargeTotal?: number;
  }) => Promise<{ orderId: string; orderNumber: string; orderItems: import('../types').OrderItemRecord[] }>;
  onFinalizeVerifiedOrder: (payload: {
    orderId: string;
    orderNumber: string;
    orderItems: import('../types').OrderItemRecord[];
    shipping: ShippingAddressInput;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    breakdown: OrderBreakdown;
    courierName?: string;
    chargeCurrency?: CurrencyCode;
    chargeTotal?: number;
    authoritativePaymentStatus: 'paid' | 'pending';
  }) => Promise<string>;
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const existing = document.querySelector('script[data-razorpay="checkout"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(true));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.dataset.razorpay = 'checkout';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function CheckoutView({
  items,
  products,
  user,
  savedAddresses,
  selectedCountry = 'IN',
  globalConfig = DEFAULT_GLOBAL_SELLING_CONFIG,
  onSelectCountry,
  onBack,
  authError,
  onEmailSignIn,
  onEmailRegister,
  onGoogleSignIn,
  onGoogleRedirectSignIn,
  onForgotPassword,
  onResendVerification,
  onRefreshVerification,
  onSignOut,
  onClearAuthError,
  onCreatePendingOrder,
  onFinalizeVerifiedOrder,
}: CheckoutViewProps) {
  const enabledMarkets = useMemo(() => getEnabledMarkets(globalConfig), [globalConfig]);
  const countryMeta = COUNTRY_META[selectedCountry] || COUNTRY_META.IN;

  const [form, setForm] = useState<ShippingAddressInput>({
    fullName: user?.displayName || '',
    email: user?.email || '',
    phone: '',
    line1: '',
    line2: '',
    city: '',
    state: countryMeta.defaultRegion,
    pinCode: '',
    country: selectedCountry,
  });
  const [errors, setErrors] = useState<Partial<Record<keyof ShippingAddressInput, string>>>({});
  const [paymentConfig, setPaymentConfig] = useState<RazorpayConfig | null>(null);
  const [shippingOptions, setShippingOptions] = useState<ShippingQuoteOption[]>([]);
  const [selectedShippingIdx, setSelectedShippingIdx] = useState(0);
  const [shippingQuoteWarning, setShippingQuoteWarning] = useState('');
  const [loadingShippingQuote, setLoadingShippingQuote] = useState(false);
  const [serverBreakdown, setServerBreakdown] = useState<OrderBreakdown | null>(null);
  const [processing, setProcessing] = useState(false);
  const [statusError, setStatusError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<{
    orderNumber: string;
    currency: CurrencyCode;
    paymentStatus: 'paid' | 'pending';
  } | null>(null);
  const [showAuthCard, setShowAuthCard] = useState(false);

  const selectedOption = shippingOptions[selectedShippingIdx] || null;

  const localBreakdown = useMemo(
    () =>
      calculateOrderBreakdown({
        items,
        products,
        countryCode: selectedCountry,
        config: globalConfig,
        overrideShippingInr: selectedOption ? selectedOption.rateInr : null,
      }),
    [items, products, selectedCountry, globalConfig, selectedOption],
  );

  // Use authoritative server breakdown when available and aligned on country & shipping rate
  const breakdown = useMemo(() => {
    if (
      serverBreakdown &&
      serverBreakdown.countryCode === selectedCountry &&
      (!selectedOption || selectedOption.rateInr === serverBreakdown.inrShippingFee)
    ) {
      return serverBreakdown;
    }
    return localBreakdown;
  }, [serverBreakdown, localBreakdown, selectedCountry, selectedOption]);

  const fmt = (val: number) => formatCurrencyPrice(val, breakdown.currency);

  useEffect(() => {
    fetch(apiUrl('/api/payments/config'))
      .then((res) => res.json())
      .then((data: RazorpayConfig) => setPaymentConfig(data))
      .catch(() =>
        setPaymentConfig({
          configured: false,
          internationalConfigured: false,
          approvedCurrencies: [],
          keyId: null,
          message: 'Unable to check payment gateway configuration.',
        }),
      );
  }, []);

  // Keep form region & country aligned whenever header/checkout country changes
  useEffect(() => {
    const meta = COUNTRY_META[selectedCountry] || COUNTRY_META.IN;
    setForm((prev) => {
      const regionValid =
        !meta.regionOptions || meta.regionOptions.includes(prev.state);
      return {
        ...prev,
        country: selectedCountry,
        state: regionValid && prev.country === selectedCountry ? prev.state : meta.defaultRegion,
      };
    });
    setErrors((prev) => ({ ...prev, pinCode: undefined, state: undefined, phone: undefined }));
    setSelectedShippingIdx(0);
    setStatusError('');
  }, [selectedCountry]);

  useEffect(() => {
    const matching = savedAddresses.find(
      (a) => normalizeCountryCode(a.country || 'IN') === selectedCountry,
    );
    const fallback = savedAddresses.find((a) => a.isDefault) || savedAddresses[0];
    const chosen = matching || (!form.line1 ? fallback : undefined);
    if (chosen) {
      const addrCountry = normalizeCountryCode(chosen.country || 'IN');
      if (addrCountry === selectedCountry) {
        setForm((prev) => ({
          ...prev,
          fullName: prev.fullName || chosen.fullName,
          email: prev.email || user?.email || '',
          phone: prev.phone || chosen.phone,
          line1: prev.line1 || chosen.line1,
          line2: prev.line2 || chosen.line2 || '',
          city: prev.city || chosen.city,
          state: chosen.state || prev.state,
          pinCode: prev.pinCode || chosen.pinCode,
          country: selectedCountry,
        }));
      }
    } else if (user) {
      setForm((prev) => ({
        ...prev,
        fullName: prev.fullName || user.displayName || '',
        email: prev.email || user.email || '',
      }));
    }
  }, [savedAddresses, user, selectedCountry]);

  // Fetch authoritative server quote + live shipping rates when cart/country/postal updates
  useEffect(() => {
    if (items.length === 0) {
      setShippingOptions([]);
      setServerBreakdown(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLoadingShippingQuote(true);
      setShippingQuoteWarning('');
      try {
        const res = await fetch(apiUrl('/api/shipping/quote'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            items: items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
            countryCode: selectedCountry,
            postalCode: form.pinCode.trim() || undefined,
          }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          options?: ShippingQuoteOption[];
          warning?: string;
          breakdown?: OrderBreakdown;
        };
        if (cancelled) return;
        if (Array.isArray(data.options) && data.options.length > 0) {
          setShippingOptions(data.options);
          setSelectedShippingIdx(0);
        } else {
          setShippingOptions([]);
        }
        if (data.warning) {
          setShippingQuoteWarning(data.warning);
        }
        if (data.breakdown) {
          setServerBreakdown(data.breakdown);
        }
      } catch {
        // Fallback gracefully to local breakdown
      } finally {
        if (!cancelled) setLoadingShippingQuote(false);
      }
    }, 240);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [items, selectedCountry, form.pinCode]);

  const applySavedAddress = (addr: Address) => {
    const addrCountry = normalizeCountryCode(addr.country || 'IN');
    const marketAllowed = enabledMarkets.some((m) => m.code === addrCountry);
    if (marketAllowed && addrCountry !== selectedCountry && onSelectCountry) {
      onSelectCountry(addrCountry);
    }
    setForm((prev) => ({
      ...prev,
      fullName: addr.fullName,
      phone: addr.phone,
      line1: addr.line1,
      line2: addr.line2 || '',
      city: addr.city,
      state: addr.state,
      pinCode: addr.pinCode === 'N/A' ? '' : addr.pinCode,
      country: marketAllowed ? addrCountry : selectedCountry,
    }));
    setErrors({});
  };

  const unavailableItems = useMemo(
    () =>
      items.filter((item) => {
        const product = products.find((p) => p.id === item.productId);
        if (!product) return false;
        const resolved = resolveProductMarketPrice(product, breakdown.countryCode, globalConfig);
        return !resolved.availableInMarket || !resolved.priceConfigured;
      }),
    [items, products, breakdown.countryCode, globalConfig],
  );

  const internationalCurrencyBlocked =
    breakdown.isInternational &&
    (!paymentConfig?.internationalConfigured ||
      !(paymentConfig.approvedCurrencies || []).includes(breakdown.currency));

  const useInrGatewayFallback =
    Boolean(paymentConfig?.configured) && internationalCurrencyBlocked;
  const chargeCurrency: CurrencyCode = useInrGatewayFallback ? 'INR' : breakdown.currency;
  const chargeTotal = useInrGatewayFallback ? breakdown.inrTotalAmount : breakdown.totalAmount;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setStatusError('');

    if (unavailableItems.length > 0) {
      setStatusError(
        `${unavailableItems[0].productName} is currently unavailable in ${countryMeta.name}. Remove it or switch your country selector.`,
      );
      return;
    }

    const validationErrors = validateCheckoutByCountry(form, selectedCountry);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    if (!user || !user.emailVerified) {
      setShowAuthCard(true);
      setStatusError(
        !user
          ? 'Please sign in or create an account above to complete checkout.'
          : 'Please verify your email address before completing checkout.',
      );
      document.getElementById('checkout-auth-gate')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    if (!paymentConfig?.configured) {
      setStatusError(
        'Live Razorpay payment cannot proceed because RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are not configured on the server yet. No payment was simulated.',
      );
      return;
    }

    setProcessing(true);
    try {
      const normalizedShipping: ShippingAddressInput = {
        ...form,
        country: selectedCountry,
        pinCode: normalizeShippingPinCode(form.pinCode, selectedCountry),
      };

      const receipt = `AVZ-${Date.now()}`;
      const createRes = await authFetch('/api/payments/create-order', {
        method: 'POST',
        body: JSON.stringify({
          items: items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
          countryCode: selectedCountry,
          receipt,
          customerName: normalizedShipping.fullName,
          customerEmail: normalizedShipping.email,
          settlementCurrency: chargeCurrency,
          clientExpectedTotal: chargeTotal,
          clientExpectedCurrency: chargeCurrency,
        }),
      });
      const createData = await createRes.json();
      if (!createRes.ok) {
        if (createData.breakdown) {
          setServerBreakdown(createData.breakdown as OrderBreakdown);
        }
        throw new Error(createData.error || 'Could not initialize payment.');
      }

      const authoritativeBreakdown: OrderBreakdown = createData.breakdown || breakdown;
      const verifiedChargeCurrency: CurrencyCode = createData.chargeCurrency || chargeCurrency;
      const verifiedChargeTotal: number =
        typeof createData.chargeTotal === 'number' ? createData.chargeTotal : chargeTotal;

      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        throw new Error('Could not load Razorpay Checkout script. Check your network connection.');
      }

      const rzp = new window.Razorpay({
        key: createData.keyId,
        amount: createData.amount,
        currency: createData.currency,
        name: 'AVEZQARIO',
        description: `Order ${receipt} (${verifiedChargeCurrency})`,
        order_id: createData.razorpayOrderId,
        prefill: {
          name: normalizedShipping.fullName,
          email: normalizedShipping.email,
          contact: normalizedShipping.phone,
        },
        theme: { color: '#111111' },
        handler: async (response: RazorpaySuccessResponse) => {
          try {
            // Step 1: Create the pending order in Firestore first so backend ownership & status transitions work cleanly.
            const pendingOrder = await onCreatePendingOrder({
              shipping: normalizedShipping,
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              breakdown: authoritativeBreakdown,
              courierName: selectedOption?.courierName,
              chargeCurrency: verifiedChargeCurrency,
              chargeTotal: verifiedChargeTotal,
            });

            // Step 2: Verify HMAC signature + gateway amount/currency & let server mark order 'paid' (when Admin SDK is configured).
            const verifyRes = await authFetch('/api/payments/verify', {
              method: 'POST',
              body: JSON.stringify({
                ...response,
                orderId: pendingOrder.orderId,
              }),
            });
            const verifyData = await verifyRes.json();
            if (!verifyRes.ok || !verifyData.verified) {
              throw new Error(
                `${verifyData.error || 'Payment signature verification failed.'} Reference: ${response.razorpay_payment_id}`,
              );
            }

            const finalPaymentStatus: 'paid' | 'pending' =
              verifyData.authoritativePaymentStatus === 'paid' ? 'paid' : 'pending';

            // Step 3: Trigger confirmation email & clear bag with honest payment status.
            const orderNum = await onFinalizeVerifiedOrder({
              orderId: pendingOrder.orderId,
              orderNumber: pendingOrder.orderNumber,
              orderItems: pendingOrder.orderItems,
              shipping: normalizedShipping,
              razorpayOrderId: verifyData.razorpayOrderId,
              razorpayPaymentId: verifyData.razorpayPaymentId,
              breakdown: authoritativeBreakdown,
              courierName: selectedOption?.courierName,
              chargeCurrency: verifiedChargeCurrency,
              chargeTotal: verifiedChargeTotal,
              authoritativePaymentStatus: finalPaymentStatus,
            });
            setConfirmedOrder({
              orderNumber: orderNum,
              currency: verifiedChargeCurrency,
              paymentStatus: finalPaymentStatus,
            });
          } catch (err) {
            setStatusError(err instanceof Error ? err.message : 'Payment verification failed.');
          } finally {
            setProcessing(false);
          }
        },
        modal: {
          ondismiss: () => {
            setProcessing(false);
            setStatusError('Payment window was closed before completing payment.');
          },
        },
      });
      rzp.open();
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Payment initialization failed.');
      setProcessing(false);
    }
  };

  if (confirmedOrder) {
    return (
      <section className="max-w-xl mx-auto px-6 py-24 text-center">
        <p className="text-xs tracking-[0.16em] text-[#777777] mb-3">
          {confirmedOrder.paymentStatus === 'paid' ? 'Order Verified & Paid' : 'Order Received'}
        </p>
        <h1 className="font-display text-3xl font-semibold text-[#111111] mb-4">
          Thank you for your order
        </h1>
        <p className="text-sm text-[#555555] mb-6 leading-relaxed">
          Order <span className="font-mono font-semibold text-[#111111]">{confirmedOrder.orderNumber}</span>{' '}
          in <span className="font-mono font-semibold text-[#111111]">{confirmedOrder.currency}</span>{' '}
          has been verified through Razorpay and saved to your account
          {confirmedOrder.paymentStatus === 'pending'
            ? ' (status pending server-side reconciliation).'
            : '.'}
        </p>
        <button
          type="button"
          onClick={onBack}
          className="px-7 py-3.5 bg-[#111111] text-[#F4F1EA] text-xs font-semibold tracking-[0.14em]"
        >
          CONTINUE SHOPPING
        </button>
      </section>
    );
  }

  if (items.length === 0) {
    return (
      <section className="max-w-xl mx-auto px-6 py-24 text-center">
        <h1 className="font-display text-3xl font-semibold text-[#111111] mb-3">
          Your bag is empty
        </h1>
        <p className="text-sm text-[#555555] mb-8">Add pieces to your bag before checking out.</p>
        <button
          type="button"
          onClick={onBack}
          className="px-7 py-3.5 bg-[#111111] text-[#F4F1EA] text-xs font-semibold tracking-[0.14em]"
        >
          BROWSE COLLECTION
        </button>
      </section>
    );
  }

  const updateField = (key: keyof ShippingAddressInput, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  };

  return (
    <section className="max-w-[1200px] mx-auto px-6 md:px-10 py-12 md:py-16">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-xs font-medium text-[#555555] hover:text-[#111111] mb-8"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Shopping
      </button>

      <div className="flex flex-wrap items-baseline justify-between gap-4 mb-8">
        <h1 className="font-display text-3xl font-semibold text-[#111111] tracking-tight">
          Checkout
        </h1>
        <p className="text-xs text-[#555555] tabular-nums">
          Market: <strong className="text-[#111111]">{countryMeta.flag} {countryMeta.name}</strong> · Currency:{' '}
          <strong className="font-mono text-[#111111]">{breakdown.currency}</strong>
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
        {/* Left Column: Auth Gate (outside checkout form to avoid invalid nested <form>) + Checkout Form */}
        <div className="lg:col-span-7 space-y-8">
          {/* Customer Authentication Gate (never auto-launches Google popup without consent) */}
          {(!user || !user.emailVerified) && (
            <div id="checkout-auth-gate" className="space-y-3">
              {!showAuthCard && !user ? (
                <div className="border border-[#111111] bg-[#EBE6DC] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold tracking-[0.14em] uppercase text-[#111111]">
                      Account Required for Checkout
                    </p>
                    <p className="text-xs text-[#444444] leading-relaxed">
                      Sign in with email, create a new account, or continue with Google. Your bag and entered shipping details stay saved.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAuthCard(true)}
                    className="shrink-0 h-10 px-5 bg-[#111111] text-[#F4F1EA] text-xs font-semibold tracking-[0.12em] uppercase hover:bg-[#2a2a2a]"
                  >
                    Sign In / Register
                  </button>
                </div>
              ) : (
                <CustomerAuthPanel
                  user={user}
                  compact
                  heading={!user ? 'Sign in to continue checkout' : undefined}
                  subtitle={
                    !user
                      ? 'Your bag and shipping details are preserved while you sign in.'
                      : undefined
                  }
                  authError={authError}
                  onEmailSignIn={onEmailSignIn}
                  onEmailRegister={onEmailRegister}
                  onGoogleSignIn={onGoogleSignIn}
                  onGoogleRedirectSignIn={onGoogleRedirectSignIn}
                  onForgotPassword={onForgotPassword}
                  onResendVerification={onResendVerification}
                  onRefreshVerification={onRefreshVerification}
                  onSignOut={onSignOut}
                  onClearError={onClearAuthError}
                />
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-8">
          {/* Payment Configuration Banner */}
          {paymentConfig && !paymentConfig.configured && (
            <div
              role="status"
              className="border border-[#B5A58D] bg-[#EBE6DC] p-5 flex items-start gap-3 text-sm text-[#222222]"
            >
              <AlertCircle className="w-5 h-5 text-[#111111] shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <p className="font-semibold text-[#111111]">Razorpay Credentials Pending</p>
                <p className="text-xs text-[#444444] leading-relaxed">
                  Online payment processing is wired to Razorpay with backend HMAC-SHA256
                  verification. Add <span className="font-mono">RAZORPAY_KEY_ID</span> and{' '}
                  <span className="font-mono">RAZORPAY_KEY_SECRET</span> in server secrets to
                  accept live payments. Simulated or fake payments are disabled.
                </p>
              </div>
            </div>
          )}

          {paymentConfig && paymentConfig.configured && internationalCurrencyBlocked && (
            <div
              role="status"
              className="border border-[#C99E67] bg-[#FDF8EC] p-5 flex items-start gap-3 text-sm text-[#222222]"
            >
              <ShieldAlert className="w-5 h-5 text-[#92400E] shrink-0 mt-0.5" />
              <div className="space-y-2">
                <p className="font-semibold text-[#111111]">
                  INR Gateway Settlement Active ({breakdown.currency} Native Billing Pending)
                </p>
                <p className="text-xs text-[#444444] leading-relaxed">
                  Razorpay multi-currency billing in {breakdown.currency} requires Razorpay International
                  approval (<span className="font-mono">RAZORPAY_INTERNATIONAL_APPROVED=true</span>).
                  Until enabled, Razorpay processes payment in <strong>INR ({formatINR(breakdown.inrTotalAmount)})</strong>{' '}
                  — equal to your displayed {fmt(breakdown.totalAmount)} ({breakdown.currency}) order total.
                </p>
                {paymentConfig.alternativeGateways && paymentConfig.alternativeGateways.length > 0 && (
                  <div className="pt-1 text-[11px] text-[#555555] space-y-1">
                    <p className="font-semibold text-[#111111]">
                      Supported alternatives for direct {countryMeta.name} ({breakdown.currency}) billing:
                    </p>
                    <ul className="list-disc pl-4 space-y-0.5">
                      {paymentConfig.alternativeGateways.map((gw) => (
                        <li key={gw.name}>
                          <strong>{gw.name}</strong> ({gw.currencies?.join(', ')}) — {gw.bestFor}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Saved addresses picker */}
          {savedAddresses.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-[#111111]">Saved Addresses</p>
              <div className="flex flex-wrap gap-2">
                {savedAddresses.map((addr) => (
                  <button
                    key={addr.id}
                    type="button"
                    onClick={() => applySavedAddress(addr)}
                    className="px-3.5 py-2 border border-[#CCC4B6] text-xs text-[#111111] hover:border-[#111111] transition-colors"
                  >
                    {addr.label}: {addr.city} ({addr.pinCode}) · {addr.country || 'IN'}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DDD7CB] pb-2">
              <h2 className="text-base font-semibold text-[#111111]">
                Shipping Details ({countryMeta.name})
              </h2>
              <span className="text-[11px] text-[#666666]">
                Dispatched from Surat, Gujarat, India
              </span>
            </div>

            {/* Destination Country Selector */}
            <div>
              <label htmlFor="chk-country" className="block text-xs font-medium text-[#222222] mb-1.5">
                Destination Country / Market *
              </label>
              <div className="relative">
                <Globe className="w-4 h-4 text-[#666666] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  id="chk-country"
                  value={selectedCountry}
                  onChange={(e) => {
                    const nextCode = normalizeCountryCode(e.target.value);
                    onSelectCountry?.(nextCode);
                  }}
                  className="w-full h-11 pl-10 pr-3.5 bg-[#F4F1EA] border border-[#CCC4B6] text-sm font-medium focus:border-[#111111] outline-none"
                >
                  {enabledMarkets.map((m) => (
                    <option key={m.code} value={m.code}>
                      {m.flag} {m.name} ({m.currency})
                    </option>
                  ))}
                </select>
              </div>
              {!globalConfig.internationalEnabled && (
                <p className="text-[11px] text-[#666666] mt-1">
                  Currently accepting domestic India (INR) deliveries.
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="chk-name" className="block text-xs font-medium text-[#222222] mb-1.5">
                  Full Name *
                </label>
                <input
                  id="chk-name"
                  type="text"
                  value={form.fullName}
                  onChange={(e) => updateField('fullName', e.target.value)}
                  className="w-full h-11 px-3.5 bg-[#F4F1EA] border border-[#CCC4B6] text-sm focus:border-[#111111] outline-none"
                />
                {errors.fullName && <p className="text-xs text-[#9E2A2B] mt-1">{errors.fullName}</p>}
              </div>

              <div>
                <label htmlFor="chk-email" className="block text-xs font-medium text-[#222222] mb-1.5">
                  Email Address *
                </label>
                <input
                  id="chk-email"
                  type="email"
                  value={form.email}
                  onChange={(e) => updateField('email', e.target.value)}
                  className="w-full h-11 px-3.5 bg-[#F4F1EA] border border-[#CCC4B6] text-sm focus:border-[#111111] outline-none"
                />
                {errors.email && <p className="text-xs text-[#9E2A2B] mt-1">{errors.email}</p>}
              </div>
            </div>

            <div>
              <label htmlFor="chk-phone" className="block text-xs font-medium text-[#222222] mb-1.5">
                Phone Number ({countryMeta.dialCode}) *
              </label>
              <input
                id="chk-phone"
                type="tel"
                placeholder={countryMeta.phonePlaceholder}
                value={form.phone}
                onChange={(e) => updateField('phone', e.target.value)}
                className="w-full h-11 px-3.5 bg-[#F4F1EA] border border-[#CCC4B6] text-sm focus:border-[#111111] outline-none"
              />
              {errors.phone && <p className="text-xs text-[#9E2A2B] mt-1">{errors.phone}</p>}
            </div>

            <div>
              <label htmlFor="chk-line1" className="block text-xs font-medium text-[#222222] mb-1.5">
                Street Address *
              </label>
              <input
                id="chk-line1"
                type="text"
                placeholder="House / Apt / Building, Street Name"
                value={form.line1}
                onChange={(e) => updateField('line1', e.target.value)}
                className="w-full h-11 px-3.5 bg-[#F4F1EA] border border-[#CCC4B6] text-sm focus:border-[#111111] outline-none"
              />
              {errors.line1 && <p className="text-xs text-[#9E2A2B] mt-1">{errors.line1}</p>}
            </div>

            <div>
              <label htmlFor="chk-line2" className="block text-xs font-medium text-[#222222] mb-1.5">
                Apartment, Suite, or Landmark (Optional)
              </label>
              <input
                id="chk-line2"
                type="text"
                value={form.line2}
                onChange={(e) => updateField('line2', e.target.value)}
                className="w-full h-11 px-3.5 bg-[#F4F1EA] border border-[#CCC4B6] text-sm focus:border-[#111111] outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="chk-city" className="block text-xs font-medium text-[#222222] mb-1.5">
                  City *
                </label>
                <input
                  id="chk-city"
                  type="text"
                  value={form.city}
                  onChange={(e) => updateField('city', e.target.value)}
                  className="w-full h-11 px-3.5 bg-[#F4F1EA] border border-[#CCC4B6] text-sm focus:border-[#111111] outline-none"
                />
                {errors.city && <p className="text-xs text-[#9E2A2B] mt-1">{errors.city}</p>}
              </div>

              <div>
                <label htmlFor="chk-state" className="block text-xs font-medium text-[#222222] mb-1.5">
                  {countryMeta.regionLabel} *
                </label>
                {countryMeta.regionOptions ? (
                  <select
                    id="chk-state"
                    value={form.state}
                    onChange={(e) => updateField('state', e.target.value)}
                    className="w-full h-11 px-3 bg-[#F4F1EA] border border-[#CCC4B6] text-sm focus:border-[#111111] outline-none"
                  >
                    {countryMeta.regionOptions.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="chk-state"
                    type="text"
                    placeholder={countryMeta.defaultRegion}
                    value={form.state}
                    onChange={(e) => updateField('state', e.target.value)}
                    className="w-full h-11 px-3.5 bg-[#F4F1EA] border border-[#CCC4B6] text-sm focus:border-[#111111] outline-none"
                  />
                )}
                {errors.state && <p className="text-xs text-[#9E2A2B] mt-1">{errors.state}</p>}
              </div>

              <div>
                <label htmlFor="chk-pin" className="block text-xs font-medium text-[#222222] mb-1.5">
                  {countryMeta.postalLabel} {countryMeta.postalRequired ? '*' : ''}
                </label>
                <input
                  id="chk-pin"
                  type="text"
                  inputMode={selectedCountry === 'IN' || selectedCountry === 'AU' ? 'numeric' : 'text'}
                  maxLength={16}
                  placeholder={countryMeta.postalPlaceholder}
                  value={form.pinCode}
                  onChange={(e) => {
                    const val =
                      selectedCountry === 'IN'
                        ? e.target.value.replace(/\D/g, '').slice(0, 6)
                        : e.target.value.slice(0, 16);
                    updateField('pinCode', val);
                  }}
                  className="w-full h-11 px-3.5 bg-[#F4F1EA] border border-[#CCC4B6] text-sm tabular-nums focus:border-[#111111] outline-none"
                />
                {errors.pinCode && <p className="text-xs text-[#9E2A2B] mt-1">{errors.pinCode}</p>}
              </div>
            </div>
          </div>

          {/* Shipping Quotes & Delivery Method */}
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-[#DDD7CB] pb-2">
              <h2 className="text-base font-semibold text-[#111111] flex items-center gap-2">
                <Truck className="w-4 h-4" />
                Dispatch &amp; Courier
              </h2>
              <span className="text-xs text-[#666666] tabular-nums">
                Est. Parcel Weight: {breakdown.totalWeightKg} kg
              </span>
            </div>

            {shippingOptions.length > 0 ? (
              <div className="space-y-2">
                {shippingOptions.map((opt, idx) => (
                  <label
                    key={`${opt.courierName}-${idx}`}
                    className={`flex items-center justify-between gap-4 p-3.5 border cursor-pointer transition-colors ${
                      selectedShippingIdx === idx
                        ? 'border-[#111111] bg-[#EBE6DC]/75'
                        : 'border-[#CCC4B6] bg-[#F4F1EA] hover:border-[#888888]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="radio"
                        name="shipping-method"
                        checked={selectedShippingIdx === idx}
                        onChange={() => setSelectedShippingIdx(idx)}
                        className="accent-[#111111]"
                      />
                      <div>
                        <p className="text-sm font-medium text-[#111111]">
                          {opt.serviceName || opt.courierName}
                        </p>
                        <p className="text-xs text-[#666666]">
                          {opt.courierName} · {opt.estimatedDelivery}
                        </p>
                      </div>
                    </div>
                    <p className="text-sm font-semibold text-[#111111] tabular-nums">
                      {opt.rateLocal === 0 ? 'Complimentary' : fmt(opt.rateLocal)}
                    </p>
                  </label>
                ))}
              </div>
            ) : (
              <div className="p-3.5 border border-[#CCC4B6] bg-[#EBE6DC]/60 flex items-center justify-between text-xs">
                <div>
                  <p className="font-semibold text-[#111111]">
                    {breakdown.isInternational
                      ? `International Air Express (${breakdown.countryName})`
                      : 'Pan-India Express Dispatch'}
                  </p>
                  <p className="text-[#555555] mt-0.5">
                    {loadingShippingQuote ? 'Checking courier rates...' : breakdown.estimatedDelivery}
                  </p>
                </div>
                <span className="font-semibold text-[#111111] tabular-nums">
                  {breakdown.shippingFee === 0 ? 'Complimentary' : fmt(breakdown.shippingFee)}
                </span>
              </div>
            )}

            {shippingQuoteWarning && (
              <p className="text-[11px] text-[#666666]">{shippingQuoteWarning}</p>
            )}
          </div>

          {statusError && (
            <p role="alert" className="text-xs text-[#9E2A2B] border border-[#9E2A2B]/40 bg-[#9E2A2B]/5 p-3.5">
              {statusError}
            </p>
          )}

          {unavailableItems.length > 0 && (
            <p role="alert" className="text-xs text-[#9E2A2B] border border-[#9E2A2B]/40 bg-[#9E2A2B]/5 p-3.5">
              {unavailableItems.map((i) => i.productName).join(', ')}{' '}
              {unavailableItems.length === 1 ? 'is' : 'are'} unavailable in {countryMeta.name}. Please remove unavailable items or select another market.
            </p>
          )}

          <button
            type="submit"
            disabled={processing || unavailableItems.length > 0}
            className="w-full h-13 bg-[#111111] text-[#F4F1EA] text-xs font-semibold tracking-[0.14em] flex items-center justify-center gap-2 hover:bg-[#2a2a2a] transition-colors disabled:opacity-55 disabled:cursor-not-allowed"
          >
            <Lock className="w-4 h-4" />
            <span>
              {processing
                ? 'CONNECTING TO RAZORPAY...'
                : unavailableItems.length > 0
                  ? `REMOVE ITEMS UNAVAILABLE IN ${selectedCountry}`
                  : !user
                    ? 'SIGN IN OR REGISTER TO CONTINUE'
                    : !user.emailVerified
                      ? 'VERIFY EMAIL TO CONTINUE'
                      : !paymentConfig?.configured
                      ? 'RAZORPAY CREDENTIALS PENDING (LIVE KEYS REQUIRED)'
                      : useInrGatewayFallback
                        ? `PAY ${formatINR(breakdown.inrTotalAmount)} (INR EQUIVALENT) WITH RAZORPAY`
                        : `PAY ${fmt(breakdown.totalAmount)} (${breakdown.currency}) WITH RAZORPAY`}
            </span>
          </button>
          </form>
        </div>

        {/* Order Summary */}
        <aside className="lg:col-span-5 bg-[#EBE6DC] border border-[#DDD7CB] p-6 md:p-8 space-y-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#111111]">
              Order Summary ({breakdown.currency})
            </h2>
            <span className="text-xs text-[#555555]">
              {countryMeta.flag} {countryMeta.name}
            </span>
          </div>

          <ul className="space-y-4">
            {items.map((item) => {
              const product = products.find((p) => p.id === item.productId);
              const resolved = product
                ? resolveProductMarketPrice(product, breakdown.countryCode, globalConfig)
                : null;
              const unitLocal = resolved
                ? resolved.effectivePrice
                : convertInrAmount(item.unitPrice, breakdown.currency, globalConfig, {
                    applyPsychologicalRounding: true,
                  });
              const lineTotalLocal =
                breakdown.currency === 'INR'
                  ? Math.round(unitLocal * item.quantity)
                  : Number((unitLocal * item.quantity).toFixed(2));
              const itemUnavailable = resolved
                ? !resolved.availableInMarket || !resolved.priceConfigured
                : false;
              return (
                <li key={item.id} className="flex gap-3.5">
                  <div className="w-16 aspect-[3/4] bg-[#DDD7CB] shrink-0 overflow-hidden">
                    <SafeImage
                      src={item.image}
                      alt={item.productName}
                      className="w-full h-full object-cover object-top"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-[#111111] truncate">{item.productName}</p>
                    <p className="text-xs text-[#555555] mt-0.5">
                      {item.size} · {item.color} · Qty {item.quantity}
                    </p>
                    {itemUnavailable && (
                      <p className="text-[11px] font-medium text-[#9E2A2B] mt-0.5">
                        Unavailable in {countryMeta.name}
                      </p>
                    )}
                  </div>
                  <p className="text-sm font-medium text-[#111111] tabular-nums shrink-0">
                    {itemUnavailable ? 'Unavailable' : fmt(lineTotalLocal)}
                  </p>
                </li>
              );
            })}
          </ul>

          <div className="pt-4 border-t border-[#D2CABD] space-y-2 text-sm tabular-nums">
            <div className="flex justify-between text-[#555555]">
              <span>Subtotal</span>
              <span>{fmt(breakdown.subtotal)}</span>
            </div>
            <div className="flex justify-between text-[#555555]">
              <span>Express Shipping ({breakdown.totalWeightKg} kg)</span>
              <span>{breakdown.shippingFee === 0 ? 'Complimentary' : fmt(breakdown.shippingFee)}</span>
            </div>
            {breakdown.dutyAmount > 0 && (
              <div className="flex justify-between text-[#555555]">
                <span>Import Duties ({breakdown.dutyMode})</span>
                <span>{fmt(breakdown.dutyAmount)}</span>
              </div>
            )}
            <div className="flex justify-between font-semibold text-[#111111] text-base pt-3 border-t border-[#D2CABD]">
              <span>Total ({breakdown.currency})</span>
              <span>{fmt(breakdown.totalAmount)}</span>
            </div>
            {breakdown.isInternational && (
              <p className="text-[11px] text-[#666666] pt-1">
                Base store equivalent: {formatINR(breakdown.inrTotalAmount)} · FX rate applied:{' '}
                <span className="font-mono">
                  1 INR = {breakdown.effectiveRate} {breakdown.currency}
                </span>
              </p>
            )}
          </div>

          {breakdown.isInternational && (
            <div className="p-4 border border-[#D2CABD] bg-[#F4F1EA] text-xs space-y-1.5">
              <p className="font-semibold text-[#111111]">
                Customs &amp; Import Duties ({breakdown.dutyMode})
              </p>
              <p className="text-[#555555] leading-relaxed">{breakdown.dutyDisclosureText}</p>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}
