import { useEffect, useState, type FormEvent } from 'react';
import { LogOut, MapPin, Package, Plus, Trash2, User as UserIcon } from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  Address,
  CountryCode,
  GlobalSellingConfig,
  OrderRecord,
  Product,
  UserProfile,
} from '../types';
import { formatINR } from '../utils/commerce';
import type { FriendlyAuthError } from '../utils/customerAuth';
import {
  COUNTRY_META,
  DEFAULT_GLOBAL_SELLING_CONFIG,
  formatCurrencyPrice,
  getEnabledMarkets,
  normalizeCountryCode,
  normalizeShippingPinCode,
  validateCheckoutByCountry,
} from '../utils/globalSelling';
import { CustomerAuthPanel } from './CustomerAuthPanel';
import { ProductCard } from './ProductCard';

interface AccountViewProps {
  user: User | null;
  profile: UserProfile | null;
  addresses: Address[];
  orders: OrderRecord[];
  wishlistProducts: Product[];
  wishlistIds: Set<string>;
  isAdmin: boolean;
  selectedCountry?: CountryCode;
  globalConfig?: GlobalSellingConfig;
  formatPrice?: (inrAmount: number) => string;
  authError?: FriendlyAuthError | null;
  onSignIn: (rememberMe?: boolean) => Promise<void>;
  onGoogleRedirectSignIn: (rememberMe?: boolean) => Promise<void>;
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
  onForgotPassword: (email: string) => Promise<void>;
  onResendVerification: () => Promise<void>;
  onRefreshVerification: () => Promise<boolean>;
  onClearAuthError?: () => void;
  onSignOut: () => Promise<void>;
  onSaveProfile: (name: string, phone: string) => Promise<void>;
  onAddAddress: (addr: Omit<Address, 'id' | 'uid'>) => Promise<void>;
  onDeleteAddress: (id: string) => Promise<void>;
  onCancelOrder: (orderId: string) => Promise<void>;
  onSelectProduct: (product: Product) => void;
  onToggleWishlist: (productId: string) => void;
  onOpenAdmin: () => void;
}

export function AccountView({
  user,
  profile,
  addresses,
  orders,
  wishlistProducts,
  wishlistIds,
  isAdmin,
  selectedCountry = 'IN',
  globalConfig = DEFAULT_GLOBAL_SELLING_CONFIG,
  formatPrice = formatINR,
  authError,
  onSignIn,
  onGoogleRedirectSignIn,
  onEmailSignIn,
  onEmailRegister,
  onForgotPassword,
  onResendVerification,
  onRefreshVerification,
  onClearAuthError,
  onSignOut,
  onSaveProfile,
  onAddAddress,
  onDeleteAddress,
  onCancelOrder,
  onSelectProduct,
  onToggleWishlist,
  onOpenAdmin,
}: AccountViewProps) {
  const [tab, setTab] = useState<'profile' | 'addresses' | 'orders' | 'wishlist'>('profile');
  const [name, setName] = useState(profile?.name || user?.displayName || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState('');

  const enabledMarkets = getEnabledMarkets(globalConfig);
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [addrCountry, setAddrCountry] = useState<CountryCode>('IN');
  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrFullName, setAddrFullName] = useState(profile?.name || user?.displayName || '');
  const [addrPhone, setAddrPhone] = useState(profile?.phone || '');
  const [addrLine1, setAddrLine1] = useState('');
  const [addrLine2, setAddrLine2] = useState('');
  const [addrCity, setAddrCity] = useState('');
  const [addrState, setAddrState] = useState('Maharashtra');
  const [addrPin, setAddrPin] = useState('');
  const [addrError, setAddrError] = useState('');
  const addrCountryMeta = COUNTRY_META[addrCountry] || COUNTRY_META.IN;

  useEffect(() => {
    setName(profile?.name || user?.displayName || '');
    setPhone(profile?.phone || '');
    setAddrFullName((prev) => prev || profile?.name || user?.displayName || '');
    setAddrPhone((prev) => prev || profile?.phone || '');
  }, [profile?.name, profile?.phone, user?.displayName, user?.uid]);

  if (!user || !user.emailVerified) {
    return (
      <section className="max-w-lg mx-auto px-6 py-16 md:py-24">
        <CustomerAuthPanel
          user={user}
          authError={authError}
          onEmailSignIn={onEmailSignIn}
          onEmailRegister={onEmailRegister}
          onGoogleSignIn={onSignIn}
          onGoogleRedirectSignIn={onGoogleRedirectSignIn}
          onForgotPassword={onForgotPassword}
          onResendVerification={onResendVerification}
          onRefreshVerification={onRefreshVerification}
          onSignOut={onSignOut}
          onClearError={onClearAuthError}
        />
      </section>
    );
  }

  const handleProfileSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setProfileError('');
    if (!name.trim()) {
      setProfileError('Full name is required.');
      return;
    }
    setSavingProfile(true);
    try {
      await onSaveProfile(name.trim(), phone.trim());
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Unable to save profile right now.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddressSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAddrError('');
    const validationErrors = validateCheckoutByCountry(
      {
        fullName: addrFullName,
        email: user.email || 'customer@avezqario.com',
        phone: addrPhone,
        line1: addrLine1,
        line2: addrLine2,
        city: addrCity,
        state: addrState,
        pinCode: addrPin,
        country: addrCountry,
      },
      addrCountry,
    );
    const firstErr =
      validationErrors.fullName ||
      validationErrors.line1 ||
      validationErrors.city ||
      validationErrors.state ||
      validationErrors.pinCode ||
      validationErrors.phone;
    if (firstErr) {
      setAddrError(firstErr);
      return;
    }

    const meta = COUNTRY_META[addrCountry] || COUNTRY_META.IN;
    try {
      await onAddAddress({
        label: addrLabel.trim() || 'Home',
        fullName: addrFullName.trim(),
        phone: addrPhone.trim(),
        line1: addrLine1.trim(),
        line2: addrLine2.trim(),
        city: addrCity.trim(),
        state: addrState.trim(),
        pinCode: normalizeShippingPinCode(addrPin, addrCountry),
        country: addrCountry,
        countryName: meta.name,
        isDefault: addresses.length === 0,
      });
      setShowAddressForm(false);
      setAddrLine1('');
      setAddrLine2('');
      setAddrCity('');
      setAddrPin('');
    } catch (err) {
      setAddrError(err instanceof Error ? err.message : 'Unable to save address right now.');
    }
  };

  return (
    <section className="max-w-[1200px] mx-auto px-6 md:px-10 py-12 md:py-16">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-[#DDD7CB] mb-8">
        <div>
          <p className="text-xs text-[#777777] mb-1">{user.email}</p>
          <h1 className="font-display text-3xl font-semibold text-[#111111] tracking-tight">
            {profile?.name || user.displayName || 'Customer Account'}
          </h1>
        </div>
        <div className="flex items-center gap-3">
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="px-4 py-2.5 bg-[#111111] text-[#F4F1EA] text-xs font-medium hover:bg-[#2a2a2a] transition-colors"
            >
              Open Admin Dashboard
            </button>
          )}
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-2 px-4 py-2.5 border border-[#CCC4B6] text-xs font-medium text-[#111111] hover:border-[#111111] transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 mb-10 border-b border-[#E5DFD4] pb-4" role="tablist">
        {(
          [
            { id: 'profile', label: 'Profile', icon: UserIcon },
            { id: 'orders', label: `Orders (${orders.length})`, icon: Package },
            { id: 'addresses', label: `Addresses (${addresses.length})`, icon: MapPin },
            { id: 'wishlist', label: `Wishlist (${wishlistProducts.length})`, icon: UserIcon },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            role="tab"
            aria-selected={tab === item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === item.id
                ? 'bg-[#111111] text-[#F4F1EA]'
                : 'bg-[#EAE5DB] text-[#222222] hover:bg-[#DDD7CB]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'profile' && (
        <form onSubmit={handleProfileSubmit} className="max-w-md space-y-5">
          <div>
            <label htmlFor="prof-name" className="block text-xs font-medium text-[#222222] mb-1.5">
              Full Name
            </label>
            <input
              id="prof-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-11 px-3.5 bg-[#F4F1EA] border border-[#CCC4B6] text-sm focus:border-[#111111] outline-none"
            />
          </div>
          <div>
            <label htmlFor="prof-email" className="block text-xs font-medium text-[#222222] mb-1.5">
              Email Address
            </label>
            <input
              id="prof-email"
              type="email"
              value={user.email || ''}
              disabled
              className="w-full h-11 px-3.5 bg-[#EAE5DB] border border-[#DDD7CB] text-sm text-[#666666]"
            />
          </div>
          <div>
            <label htmlFor="prof-phone" className="block text-xs font-medium text-[#222222] mb-1.5">
              Phone Number
            </label>
            <input
              id="prof-phone"
              type="tel"
              placeholder="+91 9876543210"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full h-11 px-3.5 bg-[#F4F1EA] border border-[#CCC4B6] text-sm focus:border-[#111111] outline-none"
            />
          </div>
          {profileError && (
            <p role="alert" className="text-xs text-[#9E2A2B]">
              {profileError}
            </p>
          )}
          <button
            type="submit"
            disabled={savingProfile}
            className="px-7 py-3 bg-[#111111] text-[#F4F1EA] text-xs font-semibold tracking-[0.12em] disabled:opacity-60"
          >
            {savingProfile ? 'SAVING...' : 'SAVE PROFILE'}
          </button>
        </form>
      )}

      {tab === 'addresses' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-semibold text-[#111111]">Saved Addresses</h2>
            <button
              type="button"
              onClick={() => setShowAddressForm((prev) => !prev)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#111111] text-[#F4F1EA] text-xs font-medium"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Address
            </button>
          </div>

          {showAddressForm && (
            <form
              onSubmit={handleAddressSubmit}
              className="border border-[#DDD7CB] bg-[#EBE6DC] p-6 space-y-4 max-w-2xl"
            >
              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="addr-country" className="block text-xs font-medium mb-1">
                    Country / Market
                  </label>
                  <select
                    id="addr-country"
                    value={addrCountry}
                    onChange={(e) => {
                      const next = normalizeCountryCode(e.target.value);
                      setAddrCountry(next);
                      setAddrState((COUNTRY_META[next] || COUNTRY_META.IN).defaultRegion);
                      setAddrPin('');
                      setAddrError('');
                    }}
                    className="w-full h-10 px-3 bg-[#F4F1EA] border border-[#CCC4B6] text-sm"
                  >
                    {enabledMarkets.map((m) => (
                      <option key={m.code} value={m.code}>
                        {m.flag} {m.name} ({m.currency})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="addr-label" className="block text-xs font-medium mb-1">
                    Label
                  </label>
                  <input
                    id="addr-label"
                    value={addrLabel}
                    onChange={(e) => setAddrLabel(e.target.value)}
                    placeholder="Home / Studio"
                    className="w-full h-10 px-3 bg-[#F4F1EA] border border-[#CCC4B6] text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="addr-name" className="block text-xs font-medium mb-1">
                    Full Name
                  </label>
                  <input
                    id="addr-name"
                    value={addrFullName}
                    onChange={(e) => setAddrFullName(e.target.value)}
                    className="w-full h-10 px-3 bg-[#F4F1EA] border border-[#CCC4B6] text-sm"
                  />
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="addr-phone" className="block text-xs font-medium mb-1">
                    Phone ({addrCountryMeta.dialCode})
                  </label>
                  <input
                    id="addr-phone"
                    value={addrPhone}
                    onChange={(e) => setAddrPhone(e.target.value)}
                    placeholder={addrCountryMeta.phonePlaceholder}
                    className="w-full h-10 px-3 bg-[#F4F1EA] border border-[#CCC4B6] text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="addr-pin" className="block text-xs font-medium mb-1">
                    {addrCountryMeta.postalLabel}
                  </label>
                  <input
                    id="addr-pin"
                    value={addrPin}
                    onChange={(e) =>
                      setAddrPin(
                        addrCountry === 'IN'
                          ? e.target.value.replace(/\D/g, '').slice(0, 6)
                          : e.target.value.slice(0, 16),
                      )
                    }
                    placeholder={addrCountryMeta.postalPlaceholder}
                    className="w-full h-10 px-3 bg-[#F4F1EA] border border-[#CCC4B6] text-sm tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="addr-line1" className="block text-xs font-medium mb-1">
                  Street Address
                </label>
                <input
                  id="addr-line1"
                  value={addrLine1}
                  onChange={(e) => setAddrLine1(e.target.value)}
                  className="w-full h-10 px-3 bg-[#F4F1EA] border border-[#CCC4B6] text-sm"
                />
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="addr-city" className="block text-xs font-medium mb-1">
                    City
                  </label>
                  <input
                    id="addr-city"
                    value={addrCity}
                    onChange={(e) => setAddrCity(e.target.value)}
                    className="w-full h-10 px-3 bg-[#F4F1EA] border border-[#CCC4B6] text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="addr-state" className="block text-xs font-medium mb-1">
                    {addrCountryMeta.regionLabel}
                  </label>
                  {addrCountryMeta.regionOptions ? (
                    <select
                      id="addr-state"
                      value={addrState}
                      onChange={(e) => setAddrState(e.target.value)}
                      className="w-full h-10 px-3 bg-[#F4F1EA] border border-[#CCC4B6] text-sm"
                    >
                      {addrCountryMeta.regionOptions.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id="addr-state"
                      value={addrState}
                      onChange={(e) => setAddrState(e.target.value)}
                      placeholder={addrCountryMeta.defaultRegion}
                      className="w-full h-10 px-3 bg-[#F4F1EA] border border-[#CCC4B6] text-sm"
                    />
                  )}
                </div>
              </div>
              {addrError && <p className="text-xs text-[#9E2A2B]">{addrError}</p>}
              <div className="flex gap-3">
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-[#111111] text-[#F4F1EA] text-xs font-semibold"
                >
                  Save Address
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddressForm(false)}
                  className="px-5 py-2.5 border border-[#CCC4B6] text-xs font-medium"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {addresses.length === 0 ? (
            <p className="text-sm text-[#555555] py-8">No saved addresses yet.</p>
          ) : (
            <div className="grid sm:grid-cols-2 gap-5">
              {addresses.map((addr) => {
                const meta = COUNTRY_META[normalizeCountryCode(addr.country || 'IN')] || COUNTRY_META.IN;
                return (
                  <div
                    key={addr.id}
                    className="border border-[#DDD7CB] p-5 flex items-start justify-between gap-4"
                  >
                    <div className="space-y-1 text-sm">
                      <p className="font-semibold text-[#111111]">
                        {meta.flag} {addr.label} {addr.isDefault ? '· Default' : ''}
                      </p>
                      <p className="text-[#222222]">{addr.fullName}</p>
                      <p className="text-[#555555]">
                        {addr.line1}
                        {addr.line2 ? `, ${addr.line2}` : ''}
                      </p>
                      <p className="text-[#555555]">
                        {addr.city}, {addr.state} — {addr.pinCode} ({addr.countryName || meta.name})
                      </p>
                      <p className="text-xs text-[#777777]">{addr.phone}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteAddress(addr.id)}
                      aria-label={`Delete address ${addr.label}`}
                      className="text-[#777777] hover:text-[#9E2A2B] p-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'orders' && (
        <div className="space-y-4">
          {orders.length === 0 ? (
            <div className="border border-[#DDD7CB] bg-[#EBE6DC]/40 py-16 text-center">
              <p className="text-base font-semibold text-[#111111] mb-1">No orders yet</p>
              <p className="text-sm text-[#555555]">
                Verified Razorpay orders will appear here with tracking status.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map((order) => {
                const ordCurrency = order.currency || 'INR';
                const destLabel = order.shippingCountryName || order.shippingAddress.countryName || '';
                const awb = order.awbCode || order.trackingNumber;
                return (
                  <article
                    key={order.id}
                    className="border border-[#DDD7CB] p-6 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <p className="font-mono text-sm font-semibold text-[#111111]">
                        {order.orderNumber}
                        {order.isInternational && (
                          <span className="ml-2 text-[11px] font-sans font-medium px-2 py-0.5 bg-[#EBE6DC] text-[#222222]">
                            {ordCurrency}
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-[#555555] tabular-nums">
                        {order.itemsCount} {order.itemsCount === 1 ? 'item' : 'items'} · Payment:{' '}
                        {order.paymentStatus} · Status: {order.orderStatus}
                      </p>
                      <p className="text-xs text-[#777777]">
                        {order.shippingAddress.city}, {order.shippingAddress.state} —{' '}
                        {order.shippingAddress.pinCode}
                        {destLabel ? ` · ${destLabel}` : ''}
                      </p>
                      {awb && (
                        <p className="text-xs text-[#444444] font-mono">
                          {order.courierName || order.carrier || 'Express'}: {awb}
                          {order.trackingUrl ? (
                            <>
                              {' '}
                              ·{' '}
                              <a
                                href={order.trackingUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="underline text-[#111111]"
                              >
                                Track
                              </a>
                            </>
                          ) : null}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-right tabular-nums">
                        <p className="text-base font-semibold text-[#111111]">
                          {formatCurrencyPrice(order.totalAmount, ordCurrency)}
                        </p>
                        {order.isInternational && order.inrTotalAmount && (
                          <p className="text-[11px] text-[#777777]">
                            {formatINR(order.inrTotalAmount)} base
                          </p>
                        )}
                      </div>
                      {order.orderStatus !== 'delivered' && order.orderStatus !== 'cancelled' && (
                        <button
                          type="button"
                          onClick={() => onCancelOrder(order.id)}
                          className="px-3.5 py-2 border border-[#CCC4B6] text-xs font-medium hover:border-[#9E2A2B] hover:text-[#9E2A2B] transition-colors"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'wishlist' && (
        <div>
          {wishlistProducts.length === 0 ? (
            <p className="text-sm text-[#555555] py-8">Your wishlist is empty.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {wishlistProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  isWishlisted={wishlistIds.has(product.id)}
                  selectedCountry={selectedCountry}
                  globalConfig={globalConfig}
                  onSelect={onSelectProduct}
                  onToggleWishlist={onToggleWishlist}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
