import type { CountryCode, CurrencyCode, GlobalSellingConfig, ShippingQuoteOption } from '../src/types';
import { calculateOrderBreakdown, convertInrAmount, getMarketForCountry } from '../src/utils/globalSelling';

export interface ShiprocketConfig {
  email: string;
  password: string;
  pickupLocation: string;
  configured: boolean;
}

let cachedToken: { token: string; expiresAtMs: number } | null = null;

export function getShiprocketConfig(env: NodeJS.ProcessEnv = process.env): ShiprocketConfig {
  const email = env.SHIPROCKET_EMAIL?.trim() || '';
  const password = env.SHIPROCKET_PASSWORD?.trim() || '';
  const pickupLocation = env.SHIPROCKET_PICKUP_LOCATION?.trim() || 'Primary';
  return {
    email,
    password,
    pickupLocation,
    configured: Boolean(email && password),
  };
}

async function getShiprocketToken(cfg: ShiprocketConfig): Promise<string> {
  if (!cfg.configured) {
    throw new Error('SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD are not configured.');
  }
  const now = Date.now();
  if (cachedToken && now < cachedToken.expiresAtMs) {
    return cachedToken.token;
  }

  const res = await fetch('https://apiv2.shiprocket.in/v1/external/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: cfg.email, password: cfg.password }),
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Shiprocket authentication failed (${res.status}): ${errText.slice(0, 160)}`);
  }
  const data = (await res.json()) as { token?: string };
  if (!data.token) {
    throw new Error('Shiprocket authentication response missing token.');
  }
  // Shiprocket tokens last 10 days; cache for 8 days
  cachedToken = {
    token: data.token,
    expiresAtMs: now + 8 * 24 * 60 * 60 * 1000,
  };
  return data.token;
}

export async function testShiprocketConnection(): Promise<{
  configured: boolean;
  connected: boolean;
  pickupLocation: string;
  pickupLocationsFound?: string[];
  message: string;
}> {
  const cfg = getShiprocketConfig();
  if (!cfg.configured) {
    return {
      configured: false,
      connected: false,
      pickupLocation: cfg.pickupLocation,
      message:
        'Shiprocket X credentials (SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD) are not set in server environment secrets. Using transparent manual country weight-based rates.',
    };
  }

  try {
    const token = await getShiprocketToken(cfg);
    const pickupRes = await fetch('https://apiv2.shiprocket.in/v1/external/settings/company/pickup', {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(7000),
    });
    if (!pickupRes.ok) {
      return {
        configured: true,
        connected: true,
        pickupLocation: cfg.pickupLocation,
        message: 'Shiprocket X credentials authenticated, but pickup locations could not be listed.',
      };
    }
    const json = (await pickupRes.json()) as {
      data?: { shipping_address?: Array<{ pickup_location?: string }> };
    };
    const locations = (json.data?.shipping_address || [])
      .map((a) => a.pickup_location || '')
      .filter(Boolean);

    return {
      configured: true,
      connected: true,
      pickupLocation: cfg.pickupLocation,
      pickupLocationsFound: locations,
      message: `Shiprocket X connected (${locations.length} pickup location${locations.length === 1 ? '' : 's'} active).`,
    };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      pickupLocation: cfg.pickupLocation,
      message: err instanceof Error ? err.message : 'Shiprocket connection failed.',
    };
  }
}

export async function getInternationalShippingQuotes(params: {
  countryCode: CountryCode;
  currency: CurrencyCode;
  weightKg: number;
  subtotalInr: number;
  config: GlobalSellingConfig;
  postalCode?: string;
}): Promise<{
  providerStatus: 'manual_rates' | 'shiprocket_live' | 'shiprocket_fallback';
  shiprocketConfigured: boolean;
  warning?: string;
  options: ShippingQuoteOption[];
}> {
  const cfg = getShiprocketConfig();
  const market = getMarketForCountry(params.config, params.countryCode);
  const manualBreakdown = calculateOrderBreakdown({
    items: [{ productId: 'quote-proxy', unitPrice: params.subtotalInr, quantity: 1 }],
    products: [{ id: 'quote-proxy', weightKg: Math.max(0.35, params.weightKg), categoryId: 'cat-oversized', categoryName: 'Apparel' }],
    countryCode: params.countryCode,
    config: params.config,
  });

  const manualOption: ShippingQuoteOption = {
    provider: 'manual',
    serviceName:
      params.countryCode === 'IN'
        ? 'AVEZQARIO Pan-India Express Dispatch'
        : `International Air Express (${market.name})`,
    courierName: params.countryCode === 'IN' ? 'BlueDart / Delhivery Express' : 'DHL / FedEx / Aramex Export',
    rateInr: manualBreakdown.inrShippingFee,
    rateLocal: manualBreakdown.shippingFee,
    currency: params.currency,
    estimatedDelivery: market.estimatedDelivery,
    dutyMode: manualBreakdown.dutyMode,
    isLiveCarrierRate: false,
  };

  if (params.countryCode === 'IN' || params.config.shippingProvider !== 'shiprocket_x' || !cfg.configured) {
    return {
      providerStatus: 'manual_rates',
      shiprocketConfigured: cfg.configured,
      warning:
        params.countryCode !== 'IN' && params.config.shippingProvider === 'shiprocket_x' && !cfg.configured
          ? 'Shiprocket X is selected but server credentials are not configured yet; showing configured manual country express rates.'
          : undefined,
      options: [manualOption],
    };
  }

  try {
    const token = await getShiprocketToken(cfg);
    const qs = new URLSearchParams({
      weight: String(Math.max(0.5, Number(params.weightKg.toFixed(2)))),
      delivery_country: params.countryCode,
      cod: '0',
      ...(params.postalCode ? { delivery_postcode: params.postalCode } : {}),
    });
    const res = await fetch(
      `https://apiv2.shiprocket.in/v1/external/international/courier/serviceability?${qs.toString()}`,
      {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(7000),
      },
    );
    if (!res.ok) {
      throw new Error(`Shiprocket international serviceability HTTP ${res.status}`);
    }
    const payload = (await res.json()) as {
      data?: {
        available_courier_companies?: Array<{
          courier_company_id?: number;
          courier_name?: string;
          rate?: number;
          etd?: string;
        }>;
      };
    };

    const companies = payload?.data?.available_courier_companies || [];
    if (companies.length === 0) {
      return {
        providerStatus: 'shiprocket_fallback',
        shiprocketConfigured: true,
        warning: `No live Shiprocket X courier rates returned for ${market.name}; using configured fallback matrix.`,
        options: [manualOption],
      };
    }

    const liveOptions: ShippingQuoteOption[] = companies.slice(0, 4).map((c) => {
      const rateInr = manualBreakdown.freeShippingApplied ? 0 : Math.round(Number(c.rate) || manualBreakdown.inrShippingFee);
      return {
        provider: 'shiprocket_x',
        serviceName: c.courier_name || 'Shiprocket X International',
        courierName: c.courier_name || 'Shiprocket X',
        courierCompanyId: c.courier_company_id,
        rateInr,
        rateLocal:
          rateInr === 0
            ? 0
            : convertInrAmount(rateInr, params.currency, params.config, { applyPsychologicalRounding: false }),
        currency: params.currency,
        estimatedDelivery: c.etd || market.estimatedDelivery,
        dutyMode: manualBreakdown.dutyMode,
        isLiveCarrierRate: true,
      };
    });

    return {
      providerStatus: 'shiprocket_live',
      shiprocketConfigured: true,
      options: liveOptions,
    };
  } catch (err) {
    return {
      providerStatus: 'shiprocket_fallback',
      shiprocketConfigured: true,
      warning:
        err instanceof Error
          ? `Shiprocket X live lookup fallback (${err.message}). Using configured country rates.`
          : 'Shiprocket X live lookup unavailable. Using configured country rates.',
      options: [manualOption],
    };
  }
}

export async function bookShiprocketInternationalOrder(params: {
  orderNumber: string;
  orderDate: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state: string;
  countryCode: CountryCode;
  countryName: string;
  pinCode: string;
  items: { name: string; sku: string; quantity: number; unitPriceInr: number; hsn: string }[];
  subtotalInr: number;
  weightKg: number;
}): Promise<
  | { ok: true; shiprocketOrderId: string; shipmentId: string; courierName: string; awbCode: string; trackingUrl: string }
  | { ok: false; notConfigured?: boolean; error: string }
> {
  const cfg = getShiprocketConfig();
  if (!cfg.configured) {
    return {
      ok: false,
      notConfigured: true,
      error:
        'Shiprocket X credentials (SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD) are not configured on the server. Add them to book international AWBs directly.',
    };
  }

  try {
    const token = await getShiprocketToken(cfg);
    const res = await fetch('https://apiv2.shiprocket.in/v1/external/orders/create/international', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        order_id: params.orderNumber,
        order_date: params.orderDate,
        pickup_location: cfg.pickupLocation,
        billing_customer_name: params.customerName,
        billing_last_name: '',
        billing_address: params.addressLine1,
        billing_address_2: params.addressLine2 || '',
        billing_city: params.city,
        billing_pincode: params.pinCode || '000000',
        billing_state: params.state,
        billing_country: params.countryName,
        billing_country_code: params.countryCode,
        billing_email: params.customerEmail,
        billing_phone: params.customerPhone,
        shipping_is_billing: true,
        order_items: params.items.map((item) => ({
          name: item.name,
          sku: item.sku,
          units: item.quantity,
          selling_price: item.unitPriceInr,
          hsn: item.hsn,
        })),
        payment_method: 'Prepaid',
        sub_total: params.subtotalInr,
        length: 34,
        breadth: 26,
        height: 8,
        weight: Math.max(0.5, Number(params.weightKg.toFixed(2))),
      }),
      signal: AbortSignal.timeout(10000),
    });

    const data = (await res.json()) as {
      order_id?: number | string;
      shipment_id?: number | string;
      awb_code?: string;
      courier_name?: string;
      message?: string;
    };

    if (!res.ok || !data.order_id) {
      return {
        ok: false,
        error: data.message || `Shiprocket rejected export order booking (HTTP ${res.status}).`,
      };
    }

    const awb = data.awb_code ? String(data.awb_code) : '';
    return {
      ok: true,
      shiprocketOrderId: String(data.order_id),
      shipmentId: String(data.shipment_id || ''),
      courierName: String(data.courier_name || 'Shiprocket X International'),
      awbCode: awb,
      trackingUrl: awb ? `https://shiprocket.co/tracking/${encodeURIComponent(awb)}` : '',
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to reach Shiprocket X API.',
    };
  }
}

export async function trackShiprocketAwb(awbCode: string): Promise<{
  configured: boolean;
  found: boolean;
  status?: string;
  courierName?: string;
  trackingUrl?: string;
  events?: Array<{ date: string; activity: string; location: string }>;
  message: string;
}> {
  const cfg = getShiprocketConfig();
  if (!cfg.configured) {
    return {
      configured: false,
      found: false,
      message: 'Shiprocket credentials are not configured on the server.',
    };
  }
  try {
    const token = await getShiprocketToken(cfg);
    const res = await fetch(
      `https://apiv2.shiprocket.in/v1/external/courier/track/awb/${encodeURIComponent(awbCode)}`,
      {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(7000),
      },
    );
    if (!res.ok) {
      return { configured: true, found: false, message: `Tracking lookup returned HTTP ${res.status}.` };
    }
    const payload = (await res.json()) as {
      tracking_data?: {
        track_status?: number;
        shipment_status?: number;
        courier_name?: string;
        track_url?: string;
        shipment_track?: Array<{ current_status?: string; courier_name?: string }>;
        shipment_track_activities?: Array<{ date?: string; activity?: string; location?: string }>;
      };
    };
    const td = payload?.tracking_data;
    const summary = td?.shipment_track?.[0];
    if (!td || td.track_status === 0) {
      return {
        configured: true,
        found: false,
        message: 'No live tracking scans recorded for this AWB yet.',
      };
    }
    return {
      configured: true,
      found: true,
      status: summary?.current_status || 'In Transit',
      courierName: summary?.courier_name || td.courier_name || 'International Express',
      trackingUrl: td.track_url || `https://shiprocket.co/tracking/${encodeURIComponent(awbCode)}`,
      events: (td.shipment_track_activities || []).slice(0, 12).map((ev) => ({
        date: String(ev.date || ''),
        activity: String(ev.activity || ''),
        location: String(ev.location || ''),
      })),
      message: 'Live tracking retrieved.',
    };
  } catch (err) {
    return {
      configured: true,
      found: false,
      message: err instanceof Error ? err.message : 'Unable to fetch Shiprocket tracking.',
    };
  }
}
