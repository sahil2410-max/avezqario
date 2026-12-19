import { useEffect, useState, type FormEvent } from 'react';
import { Bell, Building2, Menu, Plus, Save, SlidersHorizontal, Store, Trash2, Truck } from 'lucide-react';
import type {
  BusinessSettings,
  Category,
  CustomFieldType,
  CustomSettingField,
  NavigationConfig,
  NavigationItem,
  NotificationSettings,
  Product,
  ShippingSettings,
  SiteSettings,
} from '../../types';
import { DEFAULT_SITE_SETTINGS } from '../../data/defaultSettings';
import { slugify } from '../../utils/commerce';
import { NavigationManagerView } from './NavigationManagerView';

interface SettingsViewProps {
  siteSettings: SiteSettings;
  navigationConfig: NavigationConfig;
  categories: Category[];
  products: Product[];
  initialTab?: SettingsTab;
  onSaveSiteSettings: (settings: SiteSettings) => Promise<void>;
  onSaveNavigation: (
    nextItems: NavigationItem[],
    mode: 'draft' | 'published',
  ) => Promise<void>;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export type SettingsTab = 'general' | 'navigation' | 'business' | 'shipping' | 'notifications' | 'custom';

export function SettingsView({
  siteSettings,
  navigationConfig,
  categories,
  products,
  initialTab = 'general',
  onSaveSiteSettings,
  onSaveNavigation,
  onToast,
}: SettingsViewProps) {
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const [draft, setDraft] = useState<SiteSettings>(siteSettings);
  const [business, setBusiness] = useState<BusinessSettings>(
    siteSettings.business || DEFAULT_SITE_SETTINGS.business!,
  );
  const [shipping, setShipping] = useState<ShippingSettings>(
    siteSettings.shipping || DEFAULT_SITE_SETTINGS.shipping!,
  );
  const [notifications, setNotifications] = useState<NotificationSettings>(
    siteSettings.notifications || DEFAULT_SITE_SETTINGS.notifications!,
  );
  const [customFields, setCustomFields] = useState<CustomSettingField[]>(
    siteSettings.customFields || [],
  );

  // Add custom field form
  const [cfLabel, setCfLabel] = useState('');
  const [cfType, setCfType] = useState<CustomFieldType>('text');
  const [cfOptions, setCfOptions] = useState('');
  const [cfValue, setCfValue] = useState('');

  useEffect(() => {
    setDraft(siteSettings);
    setBusiness(siteSettings.business || DEFAULT_SITE_SETTINGS.business!);
    setShipping(siteSettings.shipping || DEFAULT_SITE_SETTINGS.shipping!);
    setNotifications(siteSettings.notifications || DEFAULT_SITE_SETTINGS.notifications!);
    setCustomFields(siteSettings.customFields || []);
  }, [siteSettings]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveSiteSettings({
        ...draft,
        freeShippingThreshold: Number(shipping.freeShippingThreshold) || 0,
        business,
        shipping,
        notifications,
        customFields,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleAddCustomField = () => {
    const label = cfLabel.trim();
    if (!label) {
      onToast('Enter a label for the custom setting.', 'error');
      return;
    }
    const key = slugify(label).replace(/-/g, '_') || `field_${Date.now()}`;
    const next: CustomSettingField = {
      id: `cf-${Date.now()}`,
      label,
      key,
      type: cfType,
      value: cfType === 'checkbox' ? 'false' : cfValue.trim(),
      ...(cfType === 'dropdown'
        ? {
            options: cfOptions
              .split(',')
              .map((o) => o.trim())
              .filter(Boolean),
          }
        : {}),
    };
    setCustomFields((prev) => [...prev, next]);
    setCfLabel('');
    setCfOptions('');
    setCfValue('');
    onToast(`Added "${label}". Click Save Settings to persist.`, 'info');
  };

  const navItems: { id: SettingsTab; label: string; icon: typeof Store }[] = [
    { id: 'general', label: 'General Store', icon: Store },
    { id: 'navigation', label: 'Navigation Management', icon: Menu },
    { id: 'business', label: 'Business & Invoice', icon: Building2 },
    { id: 'shipping', label: 'Shipping', icon: Truck },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'custom', label: 'Custom Settings', icon: SlidersHorizontal },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#111111]">Website Settings</h1>
          <p className="text-xs text-[#666666] mt-0.5">
            Manage store details, navigation menus, invoice compliance, shipping rules, notifications, and custom fields.
          </p>
        </div>
        {tab !== 'navigation' && (
          <button
            type="submit"
            form="store-settings-form"
            disabled={saving}
            className="h-9 px-5 rounded-lg bg-[#111111] text-[#F4F1EA] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Sub-nav */}
        <div className="lg:col-span-3 bg-white border border-[#E3DDD2] rounded-xl p-2 space-y-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors text-left ${
                  tab === item.id
                    ? 'bg-[#EFECE4] text-[#111111]'
                    : 'text-[#555555] hover:bg-[#FAF9F6]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Panel */}
        <div className="lg:col-span-9 bg-white border border-[#E3DDD2] rounded-xl p-6 text-xs">
          {tab === 'navigation' ? (
            <NavigationManagerView
              config={navigationConfig}
              categories={categories}
              products={products}
              onSaveNavigation={onSaveNavigation}
              onToast={onToast}
            />
          ) : (
            <form id="store-settings-form" onSubmit={handleSave} className="space-y-5">
          {tab === 'general' && (
            <div className="space-y-4">
              <h2 className="text-sm font-semibold text-[#111111] border-b border-[#EAE6DE] pb-2">
                General Store Settings
              </h2>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[#666666] mb-1">Brand Tagline</label>
                  <input
                    value={draft.brandTagline}
                    onChange={(e) => setDraft((d) => ({ ...d, brandTagline: e.target.value }))}
                    className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2]"
                  />
                </div>
                <div>
                  <label className="block text-[#666666] mb-1">WhatsApp Support Number</label>
                  <input
                    value={draft.whatsappNumber}
                    onChange={(e) => setDraft((d) => ({ ...d, whatsappNumber: e.target.value }))}
                    className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2]"
                  />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  id="ann-enabled"
                  type="checkbox"
                  checked={draft.announcementEnabled}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, announcementEnabled: e.target.checked }))
                  }
                  className="w-4 h-4 accent-[#111111]"
                />
                <label htmlFor="ann-enabled" className="font-medium text-[#111111]">
                  Show top announcement bar
                </label>
              </div>
              <div>
                <label className="block text-[#666666] mb-1">Announcement Bar Text</label>
                <input
                  value={draft.announcementText}
                  onChange={(e) => setDraft((d) => ({ ...d, announcementText: e.target.value }))}
                  className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2]"
                />
              </div>
              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[#666666] mb-1">Instagram Handle</label>
                  <input
                    value={draft.instagramHandle}
                    onChange={(e) => setDraft((d) => ({ ...d, instagramHandle: e.target.value }))}
                    className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2]"
                  />
                </div>
                <div>
                  <label className="block text-[#666666] mb-1">Instagram URL</label>
                  <input
                    value={draft.instagramUrl}
                    onChange={(e) => setDraft((d) => ({ ...d, instagramUrl: e.target.value }))}
                    className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2]"
                  />
                </div>
                <div>
                  <label className="block text-[#666666] mb-1">Store Currency</label>
                  <input
                    value="INR (₹)"
                    disabled
                    className="w-full h-9 px-3 rounded-lg border border-[#EAE6DE] bg-[#FAF9F6] text-[#666666]"
                  />
                </div>
              </div>
            </div>
          )}

          {tab === 'business' && (
            <div className="space-y-4">
              <h2 className="text-sm font-semibold text-[#111111] border-b border-[#EAE6DE] pb-2">
                Business & Invoice Information
              </h2>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[#666666] mb-1">Legal Business Name</label>
                  <input
                    value={business.legalName}
                    onChange={(e) => setBusiness((b) => ({ ...b, legalName: e.target.value }))}
                    className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2]"
                  />
                </div>
                <div>
                  <label className="block text-[#666666] mb-1">Business Email</label>
                  <input
                    type="email"
                    value={business.businessEmail}
                    onChange={(e) => setBusiness((b) => ({ ...b, businessEmail: e.target.value }))}
                    className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2]"
                  />
                </div>
                <div>
                  <label className="block text-[#666666] mb-1">Business Phone</label>
                  <input
                    value={business.businessPhone}
                    onChange={(e) => setBusiness((b) => ({ ...b, businessPhone: e.target.value }))}
                    className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2]"
                  />
                </div>
                <div>
                  <label className="block text-[#666666] mb-1">Registered Address</label>
                  <input
                    value={business.businessAddress}
                    onChange={(e) => setBusiness((b) => ({ ...b, businessAddress: e.target.value }))}
                    className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2]"
                  />
                </div>
                <div>
                  <label className="block text-[#666666] mb-1">GSTIN (Optional)</label>
                  <input
                    value={business.gstin}
                    onChange={(e) => setBusiness((b) => ({ ...b, gstin: e.target.value.toUpperCase() }))}
                    placeholder="27AAAAA0000A1Z5"
                    className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2] font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[#666666] mb-1">PAN (Optional)</label>
                  <input
                    value={business.pan}
                    onChange={(e) => setBusiness((b) => ({ ...b, pan: e.target.value.toUpperCase() }))}
                    placeholder="AAAAA0000A"
                    className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2] font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[#666666] mb-1">Invoice Prefix</label>
                  <input
                    value={business.invoicePrefix}
                    onChange={(e) => setBusiness((b) => ({ ...b, invoicePrefix: e.target.value }))}
                    className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2] font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[#666666] mb-1">Default GST / Tax Rate (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={28}
                    value={business.taxRatePercent}
                    onChange={(e) =>
                      setBusiness((b) => ({ ...b, taxRatePercent: Number(e.target.value) || 0 }))
                    }
                    className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[#666666] mb-1">Invoice Footer Note</label>
                <input
                  value={business.invoiceFooter}
                  onChange={(e) => setBusiness((b) => ({ ...b, invoiceFooter: e.target.value }))}
                  className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2]"
                />
              </div>
              <div>
                <label className="block text-[#666666] mb-1">Return & Exchange Policy</label>
                <textarea
                  rows={2}
                  value={business.returnPolicyText}
                  onChange={(e) => setBusiness((b) => ({ ...b, returnPolicyText: e.target.value }))}
                  className="w-full p-2.5 rounded-lg border border-[#D4CEC2]"
                />
              </div>
            </div>
          )}

          {tab === 'shipping' && (
            <div className="space-y-4">
              <h2 className="text-sm font-semibold text-[#111111] border-b border-[#EAE6DE] pb-2">
                Shipping Settings
              </h2>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[#666666] mb-1">Standard Shipping Fee (INR)</label>
                  <input
                    type="number"
                    min={0}
                    value={shipping.standardFee}
                    onChange={(e) =>
                      setShipping((s) => ({ ...s, standardFee: Math.max(0, Number(e.target.value) || 0) }))
                    }
                    className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2]"
                  />
                </div>
                <div>
                  <label className="block text-[#666666] mb-1">Free Shipping Threshold (INR)</label>
                  <input
                    type="number"
                    min={0}
                    value={shipping.freeShippingThreshold}
                    onChange={(e) =>
                      setShipping((s) => ({
                        ...s,
                        freeShippingThreshold: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2]"
                  />
                </div>
                <div>
                  <label className="block text-[#666666] mb-1">Processing Time</label>
                  <input
                    value={shipping.processingTime}
                    onChange={(e) => setShipping((s) => ({ ...s, processingTime: e.target.value }))}
                    className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2]"
                  />
                </div>
                <div>
                  <label className="block text-[#666666] mb-1">Estimated Delivery Window</label>
                  <input
                    value={shipping.estimatedDelivery}
                    onChange={(e) => setShipping((s) => ({ ...s, estimatedDelivery: e.target.value }))}
                    className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2]"
                  />
                </div>
              </div>
            </div>
          )}

          {tab === 'notifications' && (
            <div className="space-y-4">
              <h2 className="text-sm font-semibold text-[#111111] border-b border-[#EAE6DE] pb-2">
                Email & Alert Notifications
              </h2>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[#666666] mb-1">Admin New-Order Alert Email</label>
                  <input
                    type="email"
                    value={notifications.adminNotificationEmail}
                    onChange={(e) =>
                      setNotifications((n) => ({ ...n, adminNotificationEmail: e.target.value }))
                    }
                    className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2]"
                  />
                </div>
                <div>
                  <label className="block text-[#666666] mb-1">Low-Stock Alert Threshold (Units)</label>
                  <input
                    type="number"
                    min={0}
                    value={notifications.lowStockThreshold}
                    onChange={(e) =>
                      setNotifications((n) => ({
                        ...n,
                        lowStockThreshold: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-full h-9 px-3 rounded-lg border border-[#D4CEC2]"
                  />
                </div>
              </div>
              <div className="space-y-2.5 pt-2">
                {(
                  [
                    ['sendOrderConfirmation', 'Send customer order confirmation email on checkout'],
                    ['sendStatusUpdates', 'Send email notifications when order status changes'],
                    ['notifyAdminOnNewOrder', 'Notify admin email when a new order is placed'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={notifications[key]}
                      onChange={(e) =>
                        setNotifications((n) => ({ ...n, [key]: e.target.checked }))
                      }
                      className="w-4 h-4 accent-[#111111]"
                    />
                    <span className="text-[#222222]">{label}</span>
                  </label>
                ))}
              </div>
              <div className="rounded-lg bg-[#FAF9F6] border border-[#EAE6DE] p-3.5 text-[11px] text-[#555555]">
                Transactional emails require server environment variables:{' '}
                <span className="font-mono">RESEND_API_KEY</span> and{' '}
                <span className="font-mono">EMAIL_FROM</span>. Without them, orders honestly show{' '}
                <span className="font-mono">not_configured</span> instead of faking delivery.
              </div>
            </div>
          )}

          {tab === 'custom' && (
            <div className="space-y-5">
              <div className="border-b border-[#EAE6DE] pb-2">
                <h2 className="text-sm font-semibold text-[#111111]">Custom Store Settings</h2>
                <p className="text-[11px] text-[#666666] mt-0.5">
                  Add, edit, or remove custom configuration fields saved directly with your store settings.
                </p>
              </div>

              {/* Existing dynamic fields */}
              {customFields.length === 0 ? (
                <p className="text-[#777777] py-4 border border-dashed border-[#DDD7CB] rounded-lg text-center">
                  No custom fields yet. Use the form below to add one.
                </p>
              ) : (
                <div className="space-y-3">
                  {customFields.map((field) => (
                    <div
                      key={field.id}
                      className="border border-[#EAE6DE] rounded-lg p-3.5 flex flex-col sm:flex-row sm:items-center gap-3"
                    >
                      <div className="sm:w-48 shrink-0">
                        <p className="font-medium text-[#111111]">{field.label}</p>
                        <p className="text-[10px] text-[#777777] font-mono">
                          {field.key} · {field.type}
                        </p>
                      </div>
                      <div className="flex-1">
                        {field.type === 'checkbox' ? (
                          <label className="inline-flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={field.value === 'true'}
                              onChange={(e) =>
                                setCustomFields((prev) =>
                                  prev.map((f) =>
                                    f.id === field.id ? { ...f, value: String(e.target.checked) } : f,
                                  ),
                                )
                              }
                              className="w-4 h-4 accent-[#111111]"
                            />
                            <span>{field.value === 'true' ? 'Enabled' : 'Disabled'}</span>
                          </label>
                        ) : field.type === 'textarea' ? (
                          <textarea
                            rows={2}
                            value={field.value}
                            onChange={(e) =>
                              setCustomFields((prev) =>
                                prev.map((f) => (f.id === field.id ? { ...f, value: e.target.value } : f)),
                              )
                            }
                            className="w-full p-2 rounded-lg border border-[#D4CEC2]"
                          />
                        ) : field.type === 'dropdown' ? (
                          <select
                            value={field.value}
                            onChange={(e) =>
                              setCustomFields((prev) =>
                                prev.map((f) => (f.id === field.id ? { ...f, value: e.target.value } : f)),
                              )
                            }
                            className="w-full h-9 px-2.5 rounded-lg border border-[#D4CEC2] bg-white"
                          >
                            {(field.options || []).map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type={field.type}
                            value={field.value}
                            onChange={(e) =>
                              setCustomFields((prev) =>
                                prev.map((f) => (f.id === field.id ? { ...f, value: e.target.value } : f)),
                              )
                            }
                            className="w-full h-9 px-2.5 rounded-lg border border-[#D4CEC2]"
                          />
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setCustomFields((prev) => prev.filter((f) => f.id !== field.id))
                        }
                        aria-label={`Remove ${field.label}`}
                        className="p-2 text-[#9E2A2B] hover:bg-[#FEE2E2] rounded-lg self-end sm:self-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Builder */}
              <div className="bg-[#FAF9F6] border border-[#E3DDD2] rounded-xl p-4 space-y-3">
                <p className="font-semibold text-[#111111]">Add Custom Field</p>
                <div className="grid sm:grid-cols-3 gap-3">
                  <input
                    value={cfLabel}
                    onChange={(e) => setCfLabel(e.target.value)}
                    placeholder="Field label (e.g. Support Hours)"
                    className="h-9 px-3 rounded-lg border border-[#D4CEC2] bg-white"
                  />
                  <select
                    value={cfType}
                    onChange={(e) => setCfType(e.target.value as CustomFieldType)}
                    className="h-9 px-3 rounded-lg border border-[#D4CEC2] bg-white"
                  >
                    <option value="text">Text</option>
                    <option value="number">Number</option>
                    <option value="email">Email</option>
                    <option value="url">URL</option>
                    <option value="dropdown">Dropdown</option>
                    <option value="checkbox">Checkbox</option>
                    <option value="textarea">Textarea</option>
                  </select>
                  {cfType === 'dropdown' ? (
                    <input
                      value={cfOptions}
                      onChange={(e) => setCfOptions(e.target.value)}
                      placeholder="Options: A, B, C"
                      className="h-9 px-3 rounded-lg border border-[#D4CEC2] bg-white"
                    />
                  ) : cfType !== 'checkbox' ? (
                    <input
                      value={cfValue}
                      onChange={(e) => setCfValue(e.target.value)}
                      placeholder="Default value"
                      className="h-9 px-3 rounded-lg border border-[#D4CEC2] bg-white"
                    />
                  ) : (
                    <div />
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleAddCustomField}
                  className="h-8 px-3.5 rounded-lg bg-[#111111] text-white text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Field
                </button>
              </div>
            </div>
          )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
