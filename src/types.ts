export const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'] as const;
export type SizeCode = (typeof SIZES)[number];

export type OrderStatus =
  | 'placed'
  | 'pending'
  | 'confirmed'
  | 'processing'
  | 'packed'
  | 'shipped'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled'
  | 'refunded';

export type PaymentStatus = 'paid' | 'pending' | 'failed' | 'refunded';
export type PaymentMethod = 'razorpay' | 'cod' | 'bank_transfer' | 'upi';
export type EmailDeliveryStatus = 'pending' | 'sent' | 'failed' | 'not_configured';

export type AppView =
  | 'home'
  | 'shop'
  | 'collections'
  | 'product'
  | 'blogs'
  | 'about'
  | 'contact'
  | 'faq'
  | 'store-location'
  | 'privacy-policy'
  | 'refund-policy'
  | 'shipping-return'
  | 'terms-and-conditions'
  | 'cart'
  | 'checkout'
  | 'account'
  | 'admin'
  | 'size-guide';

export type NavigationLinkType =
  | 'page'
  | 'collection'
  | 'product'
  | 'blog'
  | 'external'
  | 'custom';

export type NavigationTarget = '_self' | '_blank';

export interface NavigationItem {
  id: string;
  title: string;
  url: string;
  linkType: NavigationLinkType;
  target: NavigationTarget;
  enabled: boolean;
  sortOrder: number;
  children: NavigationItem[];
}

export interface NavigationConfig {
  id: string;
  status: 'draft' | 'published';
  version: number;
  items: NavigationItem[];
  publishedItems: NavigationItem[];
  updatedBy?: string;
  updatedAt?: string;
}

export interface BlogArticle {
  id: string;
  slug: string;
  title: string;
  category: string;
  publishedAt: string;
  readTime: string;
  excerpt: string;
  image: string;
  imageAlt: string;
  body: string[];
  featured?: boolean;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  sortOrder: number;
  image?: string;
  conditionText?: string;
  seoTitle?: string;
  seoDescription?: string;
}

export type PdpFaqIconStyle = 'chevron' | 'plus-minus' | 'arrow' | 'caret';
export type PdpFaqDefaultState = 'all_collapsed' | 'first_expanded' | 'all_expanded';
export type PdpFaqExpandMode = 'single' | 'multiple';
export type PdpFaqAnimationSpeed = 'fast' | 'normal' | 'slow';

export interface PdpFaqItem {
  id: string;
  title: string;
  contentHtml: string;
  enabled: boolean;
  sortOrder: number;
}

export interface PdpFaqStyleSettings {
  titleFontSize: number;
  contentFontSize: number;
  titleFontWeight: 400 | 500 | 600 | 700;
  textColor: string;
  mutedTextColor: string;
  backgroundColor: string;
  dividerColor: string;
  dividerThickness: number;
  desktopPaddingTop: number;
  desktopPaddingBottom: number;
  mobilePaddingTop: number;
  mobilePaddingBottom: number;
  iconStyle: PdpFaqIconStyle;
  iconPosition: 'left' | 'right';
  animationSpeed: PdpFaqAnimationSpeed;
  defaultState: PdpFaqDefaultState;
  expandMode: PdpFaqExpandMode;
}

export interface PdpFaqConfig {
  id: string;
  enabled: boolean;
  status: 'draft' | 'published';
  version: number;
  items: PdpFaqItem[];
  publishedItems: PdpFaqItem[];
  style: PdpFaqStyleSettings;
  publishedStyle: PdpFaqStyleSettings;
  updatedBy?: string;
  updatedAt?: string;
}

export interface ProductCustomFaq {
  enabled: boolean;
  items: PdpFaqItem[];
}

export interface CountryProductPricing {
  enabled: boolean;
  currency: CurrencyCode;
  regularPrice: number;
  salePrice?: number | null;
  compareAtPrice?: number | null;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  sku: string;
  categoryId: string;
  categoryName: string;
  description: string;
  gsm?: string;
  fit?: string;
  status?: 'active' | 'draft';
  productType?: string;
  vendor?: string;
  tags?: string[];
  costPerItem?: number | null;
  weightKg?: number | null;
  seoTitle?: string;
  seoDescription?: string;
  regularPrice: number;
  salePrice?: number | null;
  compareAtPrice?: number | null;
  countryPricing?: Partial<Record<CountryCode, CountryProductPricing>>;
  images: string[];
  sizes: SizeCode[];
  colors: string[];
  inventory: Partial<Record<SizeCode, number>>;
  available: boolean;
  isNewArrival: boolean;
  isBestSeller: boolean;
  isFeatured: boolean;
  isSample?: boolean;
  customFaq?: ProductCustomFaq;
  createdAt?: string;
  updatedAt?: string;
}

export interface CartItem {
  id: string; // productId__size__colorSlug
  productId: string;
  productName: string;
  productSlug: string;
  sku: string;
  image: string;
  size: SizeCode;
  color: string;
  unitPrice: number;
  quantity: number;
}

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  phone?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type CountryCode = 'IN' | 'US' | 'GB' | 'CA' | 'AU' | 'AE';
export type CurrencyCode = 'INR' | 'USD' | 'GBP' | 'CAD' | 'AUD' | 'AED';
export type FxRoundingRule = 'none' | 'nearest_1' | '0.99' | '0.95' | 'nearest_5';
export type DutyMode = 'DDU' | 'DDP';

export interface MarketCountryConfig {
  code: CountryCode;
  name: string;
  currency: CurrencyCode;
  symbol: string;
  flag: string;
  enabled: boolean;
  isDefault: boolean;
  shippingBaseInr: number;
  shippingPerKgInr: number;
  freeShippingThresholdInr: number;
  estimatedDelivery: string;
  taxPercent: number;
  dutyMode: DutyMode;
  ddpDutyPercent: number;
}

export interface FxRateEntry {
  currency: CurrencyCode;
  baseRateFromInr: number;
  manualOverrideRate?: number | null;
  source: 'base' | 'live_api' | 'cached' | 'manual_override' | 'fallback';
  lastSyncedAt: string;
}

export interface ExportDocumentationConfig {
  iecCode: string;
  adCode: string;
  lutNumber: string;
  gstin: string;
  defaultHsnCode: string;
  originCountry: string;
  exportZeroRatedLut: boolean;
  commercialInvoiceDeclaration: string;
  shipperCityState: string;
}

export type GlobalPricingMode = 'manual_with_fx_fallback' | 'manual_only';

export interface ResolvedProductPrice {
  countryCode: CountryCode;
  currency: CurrencyCode;
  availableInMarket: boolean;
  hasManualPrice: boolean;
  priceConfigured: boolean;
  source: 'manual' | 'fx_fallback';
  regularPrice: number;
  salePrice: number | null;
  compareAtPrice: number | null;
  effectivePrice: number;
  discountPercent: number;
  inrEquivalent: number;
}

export interface GlobalSellingConfig {
  id: string;
  internationalEnabled: boolean;
  defaultCountry: CountryCode;
  pricingMode?: GlobalPricingMode;
  autoDetectCountry?: boolean;
  fxMarginPercent: number;
  roundingRule: FxRoundingRule;
  activeDutyMode: DutyMode;
  dutyDisclosureText: string;
  shippingProvider: 'manual_rates' | 'shiprocket_x';
  markets: Record<CountryCode, MarketCountryConfig>;
  rates: Record<CurrencyCode, FxRateEntry>;
  exportDocs: ExportDocumentationConfig;
  updatedBy?: string;
  updatedAt?: string;
}

export interface OrderBreakdown {
  countryCode: CountryCode;
  countryName: string;
  currency: CurrencyCode;
  isInternational: boolean;
  itemCount: number;
  totalWeightKg: number;
  exchangeRate: number;
  fxMarginPercent: number;
  effectiveRate: number;
  inrSubtotal: number;
  inrDiscount: number;
  inrShippingFee: number;
  inrTax: number;
  inrDuty: number;
  inrTotalAmount: number;
  subtotal: number;
  discount: number;
  shippingFee: number;
  tax: number;
  dutyAmount: number;
  totalAmount: number;
  dutyMode: DutyMode;
  freeShippingApplied: boolean;
  freeShippingThresholdLocal: number;
  remainingForFreeShippingLocal: number;
  dutyDisclosureText: string;
  estimatedDelivery: string;
}

export interface ShippingQuoteOption {
  provider: 'shiprocket_x' | 'manual';
  serviceName?: string;
  courierName: string;
  courierCompanyId?: number;
  estimatedDelivery: string;
  rateInr: number;
  rateLocal: number;
  currency: CurrencyCode;
  dutyMode?: DutyMode;
  isLiveCarrierRate?: boolean;
  serviceable?: boolean;
}

export interface Address {
  id: string;
  uid: string;
  label: string;
  fullName: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pinCode: string;
  country?: CountryCode;
  countryName?: string;
  isDefault: boolean;
}

export interface ShippingAddressInput {
  fullName: string;
  email: string;
  phone: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  pinCode: string;
  country?: CountryCode;
}

export interface OrderAttribution {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  referrer?: string;
  landingPage?: string;
  channel: string;
}

export interface OrderAddressSnapshot {
  fullName: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pinCode: string;
  country?: CountryCode;
  countryName?: string;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  invoiceNumber?: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: OrderAddressSnapshot;
  billingAddress?: OrderAddressSnapshot;
  itemsCount: number;
  subtotal: number;
  discount?: number;
  tax?: number;
  shippingFee: number;
  totalAmount: number;
  currency: CurrencyCode;
  isInternational?: boolean;
  shippingCountry?: CountryCode;
  shippingCountryName?: string;
  exchangeRate?: number;
  fxMarginPercent?: number;
  inrSubtotal?: number;
  inrShippingFee?: number;
  inrTax?: number;
  inrDuty?: number;
  inrTotalAmount?: number;
  dutyMode?: DutyMode;
  dutyAmount?: number;
  courierName?: string;
  awbCode?: string;
  shipmentStatus?: string;
  exportDocRef?: string;
  hsnCode?: string;
  paymentGateway?: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  orderStatus: OrderStatus;
  trackingNumber?: string;
  trackingUrl?: string;
  carrier?: string;
  adminNotes?: string;
  emailStatus?: EmailDeliveryStatus;
  emailSentAt?: string;
  emailError?: string;
  attribution?: OrderAttribution;
  items?: OrderItemRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface OrderItemRecord {
  id: string;
  orderId: string;
  productId: string;
  productName: string;
  sku: string;
  image: string;
  size: SizeCode;
  color: string;
  unitPrice: number;
  inrUnitPrice?: number;
  pricingSource?: 'manual' | 'fx_fallback';
  quantity: number;
}

export interface AnalyticsSession {
  id: string;
  channel: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  referrer?: string;
  landingPage?: string;
  currentView: string;
  currentLabel?: string;
  cartCount: number;
  inCheckout: boolean;
  device: 'mobile' | 'desktop';
  startedAt: string;
  lastSeenAt: string;
}

export interface InventoryLog {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  size: SizeCode;
  previousQty: number;
  newQty: number;
  delta: number;
  reason: string;
  actorEmail: string;
  orderId?: string;
  createdAt: string;
}

export interface ToastMessage {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

export type SortOption = 'featured' | 'newest' | 'price-asc' | 'price-desc';

export interface Subscriber {
  id: string;
  email: string;
  name?: string;
  source?: string;
  status?: 'active' | 'unsubscribed';
  createdAt?: string;
}

export type CustomFieldType =
  | 'text'
  | 'number'
  | 'email'
  | 'url'
  | 'dropdown'
  | 'checkbox'
  | 'textarea';

export interface CustomSettingField {
  id: string;
  label: string;
  key: string;
  type: CustomFieldType;
  value: string;
  options?: string[];
  required?: boolean;
}

export interface BusinessSettings {
  legalName: string;
  businessAddress: string;
  businessEmail: string;
  businessPhone: string;
  gstin: string;
  pan: string;
  invoicePrefix: string;
  nextInvoiceNumber: number;
  invoiceFooter: string;
  taxRatePercent: number;
  returnPolicyText: string;
  privacyPolicyText: string;
  termsText: string;
}

export interface ShippingSettings {
  standardFee: number;
  freeShippingThreshold: number;
  processingTime: string;
  estimatedDelivery: string;
  codNote: string;
}

export interface NotificationSettings {
  adminNotificationEmail: string;
  sendOrderConfirmation: boolean;
  sendStatusUpdates: boolean;
  notifyAdminOnNewOrder: boolean;
  lowStockThreshold: number;
}

export interface PaymentMethodSettings {
  razorpayEnabled: boolean;
  upiEnabled: boolean;
  upiId: string;
  codEnabled: boolean;
  codFee: number;
  codInstructions: string;
  bankTransferEnabled: boolean;
  bankAccountName: string;
  bankName: string;
  bankAccountNumber: string;
  bankIfsc: string;
  bankInstructions: string;
}

export interface SiteSettings {
  announcementEnabled: boolean;
  announcementText: string;
  brandTagline: string;
  whatsappNumber: string;
  freeShippingThreshold: number;
  heroEyebrow: string;
  heroHeadline: string;
  heroSubtitle: string;
  heroCtaLabel: string;
  heroSeasonTop: string;
  heroSeasonBottom: string;
  heroImage: string;
  marqueePhrases: string[];
  storyLabel: string;
  storyHeadline: string;
  storyQuote: string;
  storyBody: string;
  storyStats: { value: string; label: string }[];
  newsletterEyebrow: string;
  newsletterHeadline: string;
  newsletterSubtitle: string;
  newsletterBody: string;
  newsletterCtaLabel: string;
  newsletterSuccessText: string;
  instagramHandle: string;
  instagramUrl: string;
  twitterUrl: string;
  youtubeUrl: string;
  business?: BusinessSettings;
  shipping?: ShippingSettings;
  notifications?: NotificationSettings;
  payments?: PaymentMethodSettings;
  customFields?: CustomSettingField[];
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string[];
  seoLastAnalyzedAt?: string;
  seoSources?: { url: string; title?: string }[];
  updatedAt?: string;
}

export interface DiscountCode {
  id: string;
  code: string;
  title: string;
  type: 'percentage' | 'fixed';
  value: number;
  minOrderAmount: number;
  active: boolean;
  usageCount: number;
  usageLimit?: number | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface ProductReview {
  id: string;
  productId: string;
  productName: string;
  rating: number;
  title: string;
  content: string;
  displayName: string;
  mediaUrls: string[];
  mediaTypes: ('image' | 'video')[];
  verifiedBuyer: boolean;
  status: 'published' | 'hidden';
  helpfulCount: number;
  adminReply?: string;
  adminReplyAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReviewContact {
  reviewId: string;
  productId: string;
  displayName: string;
  email: string;
  createdAt?: string;
}
