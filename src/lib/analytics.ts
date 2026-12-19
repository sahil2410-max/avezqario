import { doc, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import type { OrderAttribution } from '../types';
import { classifyTrafficChannel } from '../utils/commerce';

const SESSION_ID_KEY = 'avezqario_session_id_v1';
const ATTRIBUTION_KEY = 'avezqario_attribution_v1';
const SESSION_START_KEY = 'avezqario_session_start_v1';

function makeSessionId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `sess_${Date.now()}_${rand}`;
}

export function getOrCreateSessionId(): string {
  try {
    const existing = sessionStorage.getItem(SESSION_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{4,128}$/.test(existing)) return existing;
    const created = makeSessionId();
    sessionStorage.setItem(SESSION_ID_KEY, created);
    sessionStorage.setItem(SESSION_START_KEY, new Date().toISOString());
    return created;
  } catch {
    return makeSessionId();
  }
}

export function getSessionStartIso(): string {
  try {
    const saved = sessionStorage.getItem(SESSION_START_KEY);
    if (saved) return saved;
    const now = new Date().toISOString();
    sessionStorage.setItem(SESSION_START_KEY, now);
    return now;
  } catch {
    return new Date().toISOString();
  }
}

export function captureAttribution(): OrderAttribution {
  try {
    const cached = sessionStorage.getItem(ATTRIBUTION_KEY);
    if (cached) {
      return JSON.parse(cached) as OrderAttribution;
    }
  } catch {
    // ignore storage errors
  }

  const params = new URLSearchParams(window.location.search);
  const utmSource = params.get('utm_source')?.trim() || undefined;
  const utmMedium = params.get('utm_medium')?.trim() || undefined;
  const utmCampaign = params.get('utm_campaign')?.trim() || undefined;

  let referrer: string | undefined;
  try {
    if (document.referrer) {
      const refUrl = new URL(document.referrer);
      if (refUrl.hostname !== window.location.hostname) {
        referrer = refUrl.hostname.slice(0, 120);
      }
    }
  } catch {
    // ignore invalid referrer
  }

  const landingPage = `${window.location.pathname}${window.location.search}`.slice(0, 160) || '/';
  const channel = classifyTrafficChannel({ utmSource, utmMedium, referrer });

  const attribution: OrderAttribution = {
    channel,
    landingPage,
    ...(utmSource ? { utmSource } : {}),
    ...(utmMedium ? { utmMedium } : {}),
    ...(utmCampaign ? { utmCampaign } : {}),
    ...(referrer ? { referrer } : {}),
  };

  try {
    sessionStorage.setItem(ATTRIBUTION_KEY, JSON.stringify(attribution));
  } catch {
    // ignore storage errors
  }
  return attribution;
}

export async function sendSessionHeartbeat(params: {
  currentView: string;
  currentLabel?: string;
  cartCount: number;
  inCheckout: boolean;
}): Promise<void> {
  if (params.currentView === 'admin') return;
  try {
    const id = getOrCreateSessionId();
    const attr = captureAttribution();
    const startedAt = getSessionStartIso();
    const device = window.innerWidth < 768 ? 'mobile' : 'desktop';

    const payload: Record<string, string | number | boolean> = {
      id,
      channel: attr.channel.slice(0, 60),
      landingPage: (attr.landingPage || '/').slice(0, 160),
      currentView: params.currentView.slice(0, 40),
      cartCount: Math.max(0, Math.min(200, Math.floor(params.cartCount))),
      inCheckout: Boolean(params.inCheckout),
      device,
      startedAt,
      lastSeenAt: new Date().toISOString(),
    };

    if (attr.utmSource) payload.utmSource = attr.utmSource.slice(0, 80);
    if (attr.utmMedium) payload.utmMedium = attr.utmMedium.slice(0, 80);
    if (attr.utmCampaign) payload.utmCampaign = attr.utmCampaign.slice(0, 120);
    if (attr.referrer) payload.referrer = attr.referrer.slice(0, 120);
    if (params.currentLabel) payload.currentLabel = params.currentLabel.slice(0, 120);

    await setDoc(doc(db, 'analyticsSessions', id), payload);
  } catch {
    // Silently ignore analytics write issues so storefront UX is never disrupted
  }
}
