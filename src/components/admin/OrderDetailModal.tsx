import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  FileText,
  Globe,
  Mail,
  PackageCheck,
  Printer,
  RefreshCw,
  Save,
  Truck,
  X,
} from 'lucide-react';
import type {
  CurrencyCode,
  GlobalSellingConfig,
  OrderItemRecord,
  OrderRecord,
  OrderStatus,
  PaymentStatus,
  SiteSettings,
} from '../../types';
import { adminFetch } from '../../lib/firebase';
import { formatINR, formatOrderStatusLabel, ORDER_STATUS_LIST } from '../../utils/commerce';
import {
  COUNTRY_META,
  DEFAULT_GLOBAL_SELLING_CONFIG,
  estimateProductWeightKg,
  formatCurrencyPrice,
} from '../../utils/globalSelling';
import { SafeImage } from '../SafeImage';

interface OrderDetailModalProps {
  order: OrderRecord;
  items: OrderItemRecord[];
  loadingItems: boolean;
  siteSettings: SiteSettings;
  globalConfig?: GlobalSellingConfig;
  onClose: () => void;
  onUpdateOrder: (
    orderId: string,
    patch: {
      orderStatus?: OrderStatus;
      paymentStatus?: PaymentStatus;
      trackingNumber?: string;
      trackingUrl?: string;
      carrier?: string;
      courierName?: string;
      awbCode?: string;
      shipmentStatus?: string;
      exportDocRef?: string;
      hsnCode?: string;
      adminNotes?: string;
      invoiceNumber?: string;
    },
  ) => Promise<void>;
  onRetryEmail: (order: OrderRecord, items: OrderItemRecord[]) => Promise<void>;
}

function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function OrderDetailModal({
  order,
  items,
  loadingItems,
  siteSettings,
  globalConfig = DEFAULT_GLOBAL_SELLING_CONFIG,
  onClose,
  onUpdateOrder,
  onRetryEmail,
}: OrderDetailModalProps) {
  const [tab, setTab] = useState<'details' | 'invoice'>('details');
  const [orderStatus, setOrderStatus] = useState<OrderStatus>(order.orderStatus);
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>(order.paymentStatus);
  const [carrier, setCarrier] = useState(order.carrier || order.courierName || '');
  const [trackingNumber, setTrackingNumber] = useState(order.trackingNumber || order.awbCode || '');
  const [trackingUrl, setTrackingUrl] = useState(order.trackingUrl || '');
  const [hsnCode, setHsnCode] = useState(
    order.hsnCode || globalConfig.exportDocs.defaultHsnCode || '61091000',
  );
  const [exportDocRef, setExportDocRef] = useState(order.exportDocRef || '');
  const [adminNotes, setAdminNotes] = useState(order.adminNotes || '');
  const [saving, setSaving] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);

  const [bookingShipment, setBookingShipment] = useState(false);
  const [refreshingTrack, setRefreshingTrack] = useState(false);
  const [dispatchNotice, setDispatchNotice] = useState<{
    type: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);
  const [liveTrackInfo, setLiveTrackInfo] = useState<{
    status?: string;
    courierName?: string;
    events?: { date: string; activity: string; location?: string }[];
  } | null>(null);

  const orderCurrency: CurrencyCode = order.currency || 'INR';
  const countryCode = order.shippingCountry || order.shippingAddress.country || 'IN';
  const countryMeta = COUNTRY_META[countryCode] || COUNTRY_META.IN;
  const isIntl = Boolean(
    order.isInternational || orderCurrency !== 'INR' || countryCode !== 'IN',
  );
  const fmtOrd = (val: number) => formatCurrencyPrice(val, orderCurrency);

  const biz = siteSettings.business;
  const exportDocs = globalConfig.exportDocs;
  const computedInvoiceNo =
    order.invoiceNumber ||
    `${biz?.invoicePrefix || 'AVZ-INV'}-${order.orderNumber.replace(/[^A-Z0-9]/gi, '')}`;

  useEffect(() => {
    setOrderStatus(order.orderStatus);
    setPaymentStatus(order.paymentStatus);
    setCarrier(order.carrier || order.courierName || '');
    setTrackingNumber(order.trackingNumber || order.awbCode || '');
    setTrackingUrl(order.trackingUrl || '');
    setHsnCode(order.hsnCode || globalConfig.exportDocs.defaultHsnCode || '61091000');
    setExportDocRef(order.exportDocRef || '');
    setAdminNotes(order.adminNotes || '');
    setDispatchNotice(null);
    setLiveTrackInfo(null);
  }, [order, globalConfig.exportDocs.defaultHsnCode]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onUpdateOrder(order.id, {
        orderStatus,
        paymentStatus,
        carrier: carrier.trim(),
        courierName: carrier.trim(),
        trackingNumber: trackingNumber.trim(),
        awbCode: trackingNumber.trim(),
        trackingUrl: trackingUrl.trim(),
        hsnCode: hsnCode.trim(),
        exportDocRef: exportDocRef.trim(),
        adminNotes: adminNotes.trim(),
        invoiceNumber: computedInvoiceNo,
      });
    } finally {
      setSaving(false);
    }
  };

  const handlePrint = () => {
    setTab('invoice');
    window.setTimeout(() => window.print(), 120);
  };

  const handleRetryEmailClick = async () => {
    setSendingEmail(true);
    try {
      await onRetryEmail(order, items);
    } finally {
      setSendingEmail(false);
    }
  };

  const handleBookShiprocketInternational = async () => {
    if (!isIntl) return;
    setBookingShipment(true);
    setDispatchNotice(null);
    try {
      const totalWeightKg = items.reduce(
        (sum, item) => sum + estimateProductWeightKg({ categoryId: '', categoryName: item.productName }) * item.quantity,
        0,
      );
      const res = await adminFetch('/api/admin/shipping/book-international', {
        method: 'POST',
        body: JSON.stringify({
          orderNumber: order.orderNumber,
          orderDate: (order.createdAt || new Date().toISOString()).slice(0, 10),
          customerName: order.customerName,
          customerEmail: order.customerEmail,
          customerPhone: order.customerPhone,
          addressLine1: order.shippingAddress.line1,
          addressLine2: order.shippingAddress.line2 || '',
          city: order.shippingAddress.city,
          state: order.shippingAddress.state,
          countryCode,
          countryName: order.shippingCountryName || order.shippingAddress.countryName || countryMeta.name,
          pinCode: order.shippingAddress.pinCode || 'N/A',
          items: items.map((item) => ({
            productName: item.productName,
            sku: item.sku,
            quantity: item.quantity,
            inrUnitPrice: item.inrUnitPrice ?? item.unitPrice,
            unitPrice: item.unitPrice,
            hsnCode: hsnCode.trim() || exportDocs.defaultHsnCode || '61091000',
          })),
          inrSubtotal: order.inrSubtotal ?? order.subtotal,
          weightKg: Math.max(0.5, Number(totalWeightKg.toFixed(2))),
          hsnCode: hsnCode.trim() || exportDocs.defaultHsnCode || '61091000',
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        notConfigured?: boolean;
        shiprocketOrderId?: string;
        shipmentId?: string;
        courierName?: string;
        awbCode?: string;
        trackingUrl?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setDispatchNotice({
          type: data.notConfigured || res.status === 503 ? 'warning' : 'error',
          text:
            data.error ||
            'Shiprocket X API credentials (SHIPROCKET_EMAIL / SHIPROCKET_PASSWORD) are not configured on the server yet. Dispatch via your export carrier portal and enter the real AWB manually.',
        });
        return;
      }

      const nextCourier = data.courierName || carrier || 'Shiprocket X';
      const nextAwb = data.awbCode || trackingNumber;
      const nextUrl = data.trackingUrl || trackingUrl;
      const nextExportRef =
        exportDocRef || (data.shipmentId ? `SRX-${data.shipmentId}` : exportDocRef);

      setCarrier(nextCourier);
      setTrackingNumber(nextAwb);
      setTrackingUrl(nextUrl);
      setExportDocRef(nextExportRef);
      setOrderStatus('shipped');

      await onUpdateOrder(order.id, {
        orderStatus: 'shipped',
        carrier: nextCourier,
        courierName: nextCourier,
        trackingNumber: nextAwb,
        awbCode: nextAwb,
        trackingUrl: nextUrl,
        shipmentStatus: 'AWB Assigned',
        exportDocRef: nextExportRef,
        hsnCode: hsnCode.trim(),
      });
      setDispatchNotice({
        type: 'success',
        text: `International AWB booked via ${nextCourier}${nextAwb ? ` (${nextAwb})` : ''}.`,
      });
    } catch (err) {
      setDispatchNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to reach Shiprocket X API.',
      });
    } finally {
      setBookingShipment(false);
    }
  };

  const handleRefreshTracking = async () => {
    const awb = (trackingNumber || order.awbCode || '').trim();
    if (!awb) {
      setDispatchNotice({
        type: 'warning',
        text: 'Enter an AWB / tracking number first to query live carrier tracking.',
      });
      return;
    }
    setRefreshingTrack(true);
    setDispatchNotice(null);
    try {
      const res = await adminFetch(`/api/shipping/track?awb=${encodeURIComponent(awb)}`);
      const data = (await res.json()) as {
        configured?: boolean;
        found?: boolean;
        status?: string;
        courierName?: string;
        trackingUrl?: string;
        events?: { date: string; activity: string; location?: string }[];
        message?: string;
        error?: string;
      };
      if (!res.ok || data.configured === false) {
        setDispatchNotice({
          type: 'warning',
          text:
            data.message ||
            data.error ||
            'Shiprocket tracking API is not configured on the server yet.',
        });
        return;
      }
      if (!data.found) {
        setDispatchNotice({
          type: 'warning',
          text: data.message || `No live carrier scan events found yet for AWB ${awb}.`,
        });
        return;
      }
      setLiveTrackInfo({
        status: data.status,
        courierName: data.courierName,
        events: data.events,
      });
      if (data.status) {
        await onUpdateOrder(order.id, {
          shipmentStatus: data.status,
          ...(data.trackingUrl ? { trackingUrl: data.trackingUrl } : {}),
        });
      }
    } catch (err) {
      setDispatchNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to fetch tracking updates.',
      });
    } finally {
      setRefreshingTrack(false);
    }
  };

  const billing = order.billingAddress || order.shippingAddress;
  const emailBadgeColor =
    order.emailStatus === 'sent'
      ? 'bg-[#DCFCE7] text-[#166534]'
      : order.emailStatus === 'failed'
        ? 'bg-[#FEE2E2] text-[#991B1B]'
        : 'bg-[#F3F4F6] text-[#4B5563]';

  const inrBaseTotal = order.inrTotalAmount ?? order.totalAmount;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-6 overflow-y-auto">
      <div className="bg-white border border-[#E3DDD2] rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl print-full">
        {/* Header */}
        <div className="no-print px-6 py-4 border-b border-[#EAE6DE] bg-[#FAF9F6] flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-semibold text-[#111111] font-mono">
                {order.orderNumber}
              </h2>
              <span className="px-2 py-0.5 rounded-md bg-[#EFECE4] text-[#111111] text-[11px] font-medium">
                {formatOrderStatusLabel(order.orderStatus)}
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-[11px] font-medium uppercase ${
                  order.paymentStatus === 'paid'
                    ? 'bg-[#DCFCE7] text-[#166534]'
                    : order.paymentStatus === 'refunded'
                      ? 'bg-[#FEE2E2] text-[#991B1B]'
                      : 'bg-[#FEF3C7] text-[#92400E]'
                }`}
              >
                {order.paymentStatus}
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-[11px] font-medium inline-flex items-center gap-1 ${
                  isIntl
                    ? 'bg-[#DBEAFE] text-[#1E40AF]'
                    : 'bg-[#F3F4F6] text-[#374151]'
                }`}
              >
                <span>{countryMeta.flag}</span>
                <span>
                  {order.shippingCountryName || countryMeta.name} · {orderCurrency}
                </span>
              </span>
            </div>
            <p className="text-xs text-[#666666] mt-0.5">{formatDateTime(order.createdAt)}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('details')}
              className={`h-8 px-3 rounded-lg text-xs font-medium ${
                tab === 'details' ? 'bg-[#111111] text-white' : 'border border-[#D4CEC2] text-[#333333]'
              }`}
            >
              Details
            </button>
            <button
              type="button"
              onClick={() => setTab('invoice')}
              className={`h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 ${
                tab === 'invoice' ? 'bg-[#111111] text-white' : 'border border-[#D4CEC2] text-[#333333]'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              {isIntl ? 'Export Invoice' : 'Invoice'}
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="h-8 px-3 rounded-lg border border-[#D4CEC2] text-xs font-medium text-[#111111] inline-flex items-center gap-1.5 hover:bg-[#F1EFE9]"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close order modal"
              className="p-1.5 rounded-lg text-[#666666] hover:bg-[#EAE6DE]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {tab === 'details' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left column: items & totals */}
              <div className="lg:col-span-7 space-y-5">
                <div className="border border-[#EAE6DE] rounded-xl p-4">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#666666]">
                      Ordered Items ({order.itemsCount})
                    </h3>
                    {isIntl && (
                      <span className="text-[11px] font-mono text-[#555555]">
                        Checkout Currency: {orderCurrency}
                      </span>
                    )}
                  </div>
                  {loadingItems ? (
                    <p className="text-xs text-[#666666] py-4">Loading items...</p>
                  ) : items.length === 0 ? (
                    <p className="text-xs text-[#666666] py-4">
                      Item line details are unavailable for this legacy order record.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#F0ECE4]">
                      {items.map((item) => (
                        <div key={item.id} className="py-3 flex items-center gap-3">
                          <div className="w-12 h-14 rounded-md border border-[#E3DDD2] overflow-hidden bg-[#EAE5DB] shrink-0">
                            <SafeImage
                              src={item.image}
                              alt={item.productName}
                              fallbackTitle="AVZ"
                              className="w-full h-full object-cover object-top"
                            />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-[#111111] truncate">
                              {item.productName}
                            </p>
                            <p className="text-xs text-[#666666]">
                              SKU: {item.sku} · {item.size} · {item.color}
                            </p>
                          </div>
                          <div className="text-right text-xs tabular-nums shrink-0">
                            <p className="text-[#666666]">
                              {fmtOrd(item.unitPrice)} × {item.quantity}
                            </p>
                            <p className="font-semibold text-[#111111] mt-0.5">
                              {fmtOrd(item.unitPrice * item.quantity)}
                            </p>
                            {isIntl && item.inrUnitPrice ? (
                              <p className="text-[10px] text-[#777777]">
                                Base: {formatINR(item.inrUnitPrice * item.quantity)}
                              </p>
                            ) : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="mt-4 pt-3 border-t border-[#EAE6DE] space-y-1.5 text-xs tabular-nums">
                    <div className="flex justify-between text-[#555555]">
                      <span>Subtotal</span>
                      <span>{fmtOrd(order.subtotal)}</span>
                    </div>
                    {(order.discount || 0) > 0 && (
                      <div className="flex justify-between text-[#166534]">
                        <span>Discount</span>
                        <span>-{fmtOrd(order.discount || 0)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-[#555555]">
                      <span>Shipping {order.courierName ? `(${order.courierName})` : ''}</span>
                      <span>{order.shippingFee === 0 ? 'Complimentary' : fmtOrd(order.shippingFee)}</span>
                    </div>
                    {(order.tax || 0) > 0 && (
                      <div className="flex justify-between text-[#555555]">
                        <span>Tax</span>
                        <span>{fmtOrd(order.tax || 0)}</span>
                      </div>
                    )}
                    {isIntl && (order.dutyAmount || 0) > 0 && (
                      <div className="flex justify-between text-[#555555]">
                        <span>Import Duties ({order.dutyMode || 'DDP'})</span>
                        <span>{fmtOrd(order.dutyAmount || 0)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-sm font-semibold text-[#111111] pt-2 border-t border-[#EAE6DE]">
                      <span>Grand Total ({orderCurrency})</span>
                      <span>{fmtOrd(order.totalAmount)}</span>
                    </div>
                    {isIntl && (
                      <div className="pt-2 mt-2 border-t border-dashed border-[#E3DDD2] space-y-1 text-[11px] text-[#666666]">
                        <div className="flex justify-between">
                          <span>INR Base Accounting Total</span>
                          <span className="font-mono font-semibold text-[#111111]">
                            {formatINR(inrBaseTotal)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>Recorded FX Rate</span>
                          <span className="font-mono">
                            1 INR = {order.exchangeRate ?? '—'} {orderCurrency}
                            {typeof order.fxMarginPercent === 'number'
                              ? ` (+${order.fxMarginPercent}% margin)`
                              : ''}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>Duty Incoterm / HSN</span>
                          <span className="font-mono">
                            {order.dutyMode || globalConfig.activeDutyMode} · HSN {hsnCode}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Addresses */}
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="border border-[#EAE6DE] rounded-xl p-4 text-xs space-y-1">
                    <p className="font-semibold uppercase tracking-[0.12em] text-[#666666] mb-2">
                      Shipping Address
                    </p>
                    <p className="font-medium text-[#111111]">{order.shippingAddress.fullName}</p>
                    <p className="text-[#555555]">{order.shippingAddress.line1}</p>
                    {order.shippingAddress.line2 && (
                      <p className="text-[#555555]">{order.shippingAddress.line2}</p>
                    )}
                    <p className="text-[#555555]">
                      {order.shippingAddress.city}, {order.shippingAddress.state}{' '}
                      {order.shippingAddress.pinCode}
                    </p>
                    <p className="text-[#555555]">
                      {countryMeta.flag}{' '}
                      {order.shippingCountryName || order.shippingAddress.countryName || countryMeta.name}
                    </p>
                    <p className="text-[#555555]">{order.shippingAddress.phone}</p>
                  </div>
                  <div className="border border-[#EAE6DE] rounded-xl p-4 text-xs space-y-1">
                    <p className="font-semibold uppercase tracking-[0.12em] text-[#666666] mb-2">
                      Billing Address
                    </p>
                    <p className="font-medium text-[#111111]">{billing.fullName}</p>
                    <p className="text-[#555555]">{billing.line1}</p>
                    {billing.line2 && <p className="text-[#555555]">{billing.line2}</p>}
                    <p className="text-[#555555]">
                      {billing.city}, {billing.state} {billing.pinCode}
                    </p>
                    <p className="text-[#555555]">
                      {billing.countryName || countryMeta.name}
                    </p>
                    <p className="text-[#555555]">{billing.phone}</p>
                  </div>
                </div>

                {/* Attribution */}
                {order.attribution && (
                  <div className="border border-[#EAE6DE] rounded-xl p-4 text-xs flex flex-wrap gap-x-6 gap-y-2">
                    <div>
                      <span className="text-[#777777]">Channel: </span>
                      <span className="font-medium text-[#111111]">{order.attribution.channel}</span>
                    </div>
                    {order.attribution.utmSource && (
                      <div>
                        <span className="text-[#777777]">Source: </span>
                        <span className="font-medium text-[#111111]">{order.attribution.utmSource}</span>
                      </div>
                    )}
                    {order.attribution.utmCampaign && (
                      <div>
                        <span className="text-[#777777]">Campaign: </span>
                        <span className="font-medium text-[#111111]">{order.attribution.utmCampaign}</span>
                      </div>
                    )}
                    {order.attribution.referrer && (
                      <div>
                        <span className="text-[#777777]">Referrer: </span>
                        <span className="font-medium text-[#111111]">{order.attribution.referrer}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Right column: controls */}
              <div className="lg:col-span-5 space-y-4">
                {/* Customer & Email Status */}
                <div className="border border-[#EAE6DE] rounded-xl p-4 space-y-2 text-xs">
                  <p className="font-semibold uppercase tracking-[0.12em] text-[#666666]">Customer</p>
                  <p className="font-medium text-sm text-[#111111]">{order.customerName}</p>
                  <p className="text-[#555555]">{order.customerEmail}</p>
                  <p className="text-[#555555]">{order.customerPhone}</p>
                  <div className="pt-2 border-t border-[#F0ECE4] flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[#555555]">
                      <Mail className="w-3.5 h-3.5" />
                      Email:
                      <span className={`px-2 py-0.5 rounded text-[10px] font-medium uppercase ${emailBadgeColor}`}>
                        {order.emailStatus || 'not_configured'}
                      </span>
                    </span>
                    <button
                      type="button"
                      disabled={sendingEmail}
                      onClick={handleRetryEmailClick}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#D4CEC2] text-[11px] font-medium hover:bg-[#FAF9F6] disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3 h-3 ${sendingEmail ? 'animate-spin' : ''}`} />
                      {sendingEmail ? 'Sending...' : 'Send / Retry'}
                    </button>
                  </div>
                  {order.emailError && (
                    <p className="text-[11px] text-[#9E2A2B]">{order.emailError}</p>
                  )}
                </div>

                {/* International Export & Shiprocket X Dispatch */}
                {isIntl && (
                  <div className="border border-[#D5E3F7] bg-[#F8FBFF] rounded-xl p-4 space-y-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold uppercase tracking-[0.12em] text-[#1E3A8A] flex items-center gap-1.5">
                        <Globe className="w-3.5 h-3.5" />
                        International Export &amp; Shiprocket X
                      </p>
                      {order.shipmentStatus && (
                        <span className="px-2 py-0.5 rounded bg-[#DBEAFE] text-[#1E40AF] text-[10px] font-semibold">
                          {order.shipmentStatus}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[#4B5563] mb-1">HSN Code</label>
                        <input
                          value={hsnCode}
                          onChange={(e) => setHsnCode(e.target.value)}
                          placeholder="61091000"
                          className="w-full h-8 px-2.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[#4B5563] mb-1">Export Ref / LUT</label>
                        <input
                          value={exportDocRef}
                          onChange={(e) => setExportDocRef(e.target.value)}
                          placeholder="SRX / Shipping Bill #"
                          className="w-full h-8 px-2.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-mono"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={bookingShipment}
                        onClick={handleBookShiprocketInternational}
                        className="flex-1 h-8 px-3 rounded-lg bg-[#1E3A8A] text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#1E40AF] disabled:opacity-60"
                      >
                        <PackageCheck className="w-3.5 h-3.5" />
                        {bookingShipment ? 'Booking AWB...' : 'Book International AWB'}
                      </button>
                      <button
                        type="button"
                        disabled={refreshingTrack}
                        onClick={handleRefreshTracking}
                        className="h-8 px-3 rounded-lg border border-[#CBD5E1] bg-white text-[#1E3A8A] text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[#EFF6FF] disabled:opacity-60"
                      >
                        <RefreshCw className={`w-3 h-3 ${refreshingTrack ? 'animate-spin' : ''}`} />
                        Track
                      </button>
                    </div>

                    {dispatchNotice && (
                      <div
                        className={`p-2.5 rounded-lg border text-[11px] leading-relaxed flex items-start gap-2 ${
                          dispatchNotice.type === 'success'
                            ? 'bg-[#DCFCE7] border-[#86EFAC] text-[#166534]'
                            : dispatchNotice.type === 'warning'
                              ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                              : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                        }`}
                      >
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>{dispatchNotice.text}</span>
                      </div>
                    )}

                    {liveTrackInfo && (
                      <div className="p-2.5 rounded-lg bg-white border border-[#DBEAFE] space-y-1 text-[11px]">
                        <p className="font-semibold text-[#1E3A8A]">
                          {liveTrackInfo.courierName || carrier} · {liveTrackInfo.status || 'In Transit'}
                        </p>
                        {liveTrackInfo.events && liveTrackInfo.events.slice(0, 3).map((ev, i) => (
                          <p key={i} className="text-[#475569]">
                            {ev.date ? `${ev.date} — ` : ''}
                            {ev.activity}
                            {ev.location ? ` (${ev.location})` : ''}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Fulfillment & Status */}
                <div className="border border-[#EAE6DE] rounded-xl p-4 space-y-3 text-xs">
                  <p className="font-semibold uppercase tracking-[0.12em] text-[#666666] flex items-center gap-1.5">
                    <Truck className="w-3.5 h-3.5" />
                    Fulfillment &amp; Payment
                  </p>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[#666666] mb-1">Order Status</label>
                      <select
                        value={orderStatus}
                        onChange={(e) => setOrderStatus(e.target.value as OrderStatus)}
                        className="w-full h-9 px-2.5 rounded-lg border border-[#D4CEC2] bg-white text-xs"
                      >
                        {ORDER_STATUS_LIST.map((st) => (
                          <option key={st} value={st}>
                            {formatOrderStatusLabel(st)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[#666666] mb-1">Payment Status</label>
                      <select
                        value={paymentStatus}
                        onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}
                        className="w-full h-9 px-2.5 rounded-lg border border-[#D4CEC2] bg-white text-xs"
                      >
                        <option value="pending">Pending</option>
                        <option value="paid">Paid</option>
                        <option value="failed">Failed</option>
                        <option value="refunded">Refunded</option>
                      </select>
                    </div>
                  </div>
                  <div className="text-[11px] text-[#666666] space-y-0.5 bg-[#FAF9F6] rounded-lg p-2.5">
                    <p>
                      Gateway: <span className="font-medium text-[#111111] uppercase">{order.paymentGateway || order.paymentMethod}</span> ·{' '}
                      Currency: <span className="font-mono font-semibold text-[#111111]">{orderCurrency}</span>
                    </p>
                    {order.razorpayOrderId && <p className="font-mono">RZP Order: {order.razorpayOrderId}</p>}
                    {order.razorpayPaymentId && <p className="font-mono">RZP Payment: {order.razorpayPaymentId}</p>}
                  </div>
                  <div>
                    <label className="block text-[#666666] mb-1">Courier / Carrier</label>
                    <input
                      value={carrier}
                      onChange={(e) => setCarrier(e.target.value)}
                      placeholder={isIntl ? 'Shiprocket X, DHL Express, Aramex...' : 'Delhivery, BlueDart, Shiprocket...'}
                      className="w-full h-9 px-2.5 rounded-lg border border-[#D4CEC2] text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[#666666] mb-1">AWB / Tracking Number</label>
                    <input
                      value={trackingNumber}
                      onChange={(e) => setTrackingNumber(e.target.value)}
                      placeholder="AWB / Tracking ID"
                      className="w-full h-9 px-2.5 rounded-lg border border-[#D4CEC2] text-xs font-mono"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[#666666]">Tracking URL</label>
                      {trackingUrl && (
                        <a
                          href={trackingUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-[#111111] underline"
                        >
                          Open <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      )}
                    </div>
                    <input
                      value={trackingUrl}
                      onChange={(e) => setTrackingUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full h-9 px-2.5 rounded-lg border border-[#D4CEC2] text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[#666666] mb-1">Internal Admin Notes</label>
                    <textarea
                      rows={3}
                      value={adminNotes}
                      onChange={(e) => setAdminNotes(e.target.value)}
                      placeholder="Private fulfillment, customs, or customer support notes..."
                      className="w-full p-2.5 rounded-lg border border-[#D4CEC2] text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSave}
                    className="w-full h-9 rounded-lg bg-[#111111] text-[#F4F1EA] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#2a2a2a] disabled:opacity-60"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {saving ? 'Saving...' : 'Save Order Changes'}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* PRINTABLE INVOICE (DOMESTIC GST OR EXPORT COMMERCIAL INVOICE) */
            <div className="max-w-3xl mx-auto border border-[#E3DDD2] p-8 bg-white text-[#111111] print-full">
              <div className="flex flex-wrap justify-between gap-6 pb-6 border-b-2 border-[#111111]">
                <div>
                  <p className="font-display text-2xl font-bold tracking-[0.2em]">AVEZQARIO</p>
                  <p className="text-[11px] tracking-[0.16em] text-[#777777] mt-1">
                    {siteSettings.brandTagline}
                  </p>
                  <div className="mt-4 text-xs text-[#444444] space-y-0.5">
                    <p className="font-semibold text-[#111111]">{biz?.legalName || 'AVEZQARIO Studio'}</p>
                    <p>
                      {exportDocs.shipperCityState ||
                        biz?.businessAddress ||
                        'Surat, Gujarat, India'}
                    </p>
                    <p>{biz?.businessEmail || 'support@avezqario.com'}</p>
                    <p>{biz?.businessPhone || siteSettings.whatsappNumber}</p>
                    {(exportDocs.gstin || biz?.gstin) && (
                      <p className="font-mono pt-1">GSTIN: {exportDocs.gstin || biz?.gstin}</p>
                    )}
                    {biz?.pan && <p className="font-mono">PAN: {biz.pan}</p>}
                    {isIntl && (
                      <div className="pt-1.5 space-y-0.5 font-mono text-[11px]">
                        <p>IEC: {exportDocs.iecCode || 'Pending Merchant IEC'}</p>
                        <p>AD Code: {exportDocs.adCode || 'Pending AD Code'}</p>
                        {exportDocs.lutNumber && <p>LUT ARN: {exportDocs.lutNumber}</p>}
                        {exportDocs.exportZeroRatedLut && (
                          <p className="font-sans font-semibold text-[#111111] pt-0.5">
                            Supply Meant For Export Under LUT Without Payment Of IGST
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                <div className="text-right text-xs space-y-1">
                  <p className="text-lg font-display font-semibold uppercase tracking-[0.12em]">
                    {isIntl ? 'Export Commercial Invoice' : 'Tax Invoice'}
                  </p>
                  <p className="font-mono">Invoice #: <strong>{computedInvoiceNo}</strong></p>
                  <p className="font-mono">Order #: <strong>{order.orderNumber}</strong></p>
                  <p>Date: {formatDateTime(order.createdAt)}</p>
                  {isIntl && (
                    <>
                      <p>Country of Origin: <strong>{exportDocs.originCountry || 'India'}</strong></p>
                      <p>
                        Destination: <strong>{order.shippingCountryName || countryMeta.name}</strong> ({order.dutyMode || globalConfig.activeDutyMode})
                      </p>
                      {exportDocRef && (
                        <p className="font-mono">Export Ref: <strong>{exportDocRef}</strong></p>
                      )}
                    </>
                  )}
                  <p className="pt-2">
                    Payment: <strong className="uppercase">{order.paymentMethod}</strong> ·{' '}
                    <strong className="uppercase">{order.paymentStatus}</strong> ·{' '}
                    <strong className="font-mono">{orderCurrency}</strong>
                  </p>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-6 py-6 text-xs border-b border-[#EAE6DE]">
                <div>
                  <p className="font-semibold uppercase tracking-[0.12em] text-[#666666] mb-1.5">
                    Billed To
                  </p>
                  <p className="font-semibold text-[#111111]">{billing.fullName}</p>
                  <p>{billing.line1}</p>
                  {billing.line2 && <p>{billing.line2}</p>}
                  <p>
                    {billing.city}, {billing.state} - {billing.pinCode}
                  </p>
                  <p>{billing.countryName || countryMeta.name}</p>
                  <p>{order.customerEmail}</p>
                  <p>{billing.phone}</p>
                </div>
                <div>
                  <p className="font-semibold uppercase tracking-[0.12em] text-[#666666] mb-1.5">
                    Consignee / Shipped To
                  </p>
                  <p className="font-semibold text-[#111111]">{order.shippingAddress.fullName}</p>
                  <p>{order.shippingAddress.line1}</p>
                  {order.shippingAddress.line2 && <p>{order.shippingAddress.line2}</p>}
                  <p>
                    {order.shippingAddress.city}, {order.shippingAddress.state} -{' '}
                    {order.shippingAddress.pinCode}
                  </p>
                  <p>
                    {order.shippingCountryName || order.shippingAddress.countryName || countryMeta.name}
                  </p>
                  <p>{order.shippingAddress.phone}</p>
                  {(carrier || trackingNumber) && (
                    <p className="font-mono pt-1 text-[11px]">
                      {carrier ? `${carrier} ` : ''}
                      {trackingNumber ? `AWB: ${trackingNumber}` : ''}
                    </p>
                  )}
                </div>
              </div>

              <table className="w-full text-xs text-left border-collapse my-6 tabular-nums">
                <thead>
                  <tr className="border-b border-[#111111] text-[11px] uppercase tracking-[0.08em] text-[#555555]">
                    <th className="py-2.5">Item</th>
                    <th className="py-2.5">SKU</th>
                    {isIntl && <th className="py-2.5">HSN</th>}
                    <th className="py-2.5 text-center">Qty</th>
                    <th className="py-2.5 text-right">Unit ({orderCurrency})</th>
                    <th className="py-2.5 text-right">Amount ({orderCurrency})</th>
                  </tr>
                </thead>
                <tbody>
                  {items.length > 0 ? (
                    items.map((item) => (
                      <tr key={item.id} className="border-b border-[#EAE6DE]">
                        <td className="py-3">
                          <p className="font-medium text-[#111111]">{item.productName}</p>
                          <p className="text-[#666666]">
                            {item.size} · {item.color}
                          </p>
                        </td>
                        <td className="py-3 font-mono text-[#555555]">{item.sku}</td>
                        {isIntl && <td className="py-3 font-mono text-[#555555]">{hsnCode}</td>}
                        <td className="py-3 text-center">{item.quantity}</td>
                        <td className="py-3 text-right">{fmtOrd(item.unitPrice)}</td>
                        <td className="py-3 text-right font-medium">
                          {fmtOrd(item.unitPrice * item.quantity)}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr className="border-b border-[#EAE6DE]">
                      <td className="py-3" colSpan={isIntl ? 5 : 4}>
                        Order {order.orderNumber} ({order.itemsCount} item(s))
                      </td>
                      <td className="py-3 text-right font-medium">{fmtOrd(order.subtotal)}</td>
                    </tr>
                  )}
                </tbody>
              </table>

              <div className="flex justify-end">
                <div className="w-72 space-y-1.5 text-xs tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-[#666666]">Subtotal</span>
                    <span>{fmtOrd(order.subtotal)}</span>
                  </div>
                  {(order.discount || 0) > 0 && (
                    <div className="flex justify-between">
                      <span className="text-[#666666]">Discount</span>
                      <span>-{fmtOrd(order.discount || 0)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-[#666666]">Shipping</span>
                    <span>{order.shippingFee === 0 ? 'Complimentary' : fmtOrd(order.shippingFee)}</span>
                  </div>
                  {(order.tax || 0) > 0 && (
                    <div className="flex justify-between">
                      <span className="text-[#666666]">Tax</span>
                      <span>{fmtOrd(order.tax || 0)}</span>
                    </div>
                  )}
                  {isIntl && (order.dutyAmount || 0) > 0 && (
                    <div className="flex justify-between">
                      <span className="text-[#666666]">Duties ({order.dutyMode || 'DDP'})</span>
                      <span>{fmtOrd(order.dutyAmount || 0)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm font-bold pt-2 border-t-2 border-[#111111]">
                    <span>Total ({orderCurrency})</span>
                    <span>{fmtOrd(order.totalAmount)}</span>
                  </div>
                  {isIntl && (
                    <div className="flex justify-between text-[11px] text-[#555555] pt-1">
                      <span>INR Accounting Equivalent</span>
                      <span className="font-mono">{formatINR(inrBaseTotal)}</span>
                    </div>
                  )}
                </div>
              </div>

              {isIntl && exportDocs.commercialInvoiceDeclaration && (
                <div className="mt-6 p-3.5 bg-[#FAF9F6] border border-[#E3DDD2] text-[11px] text-[#444444] leading-relaxed">
                  <strong className="text-[#111111]">Exporter Declaration: </strong>
                  {exportDocs.commercialInvoiceDeclaration}
                </div>
              )}

              <div className="mt-8 pt-5 border-t border-[#EAE6DE] text-[11px] text-[#666666] text-center">
                {biz?.invoiceFooter ||
                  'Thank you for wearing AVEZQARIO. This is a computer-generated invoice.'}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

