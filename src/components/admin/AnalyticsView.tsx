import { useMemo, useState } from 'react';
import { Activity, RefreshCw, ShoppingBag, ShoppingCart, Users } from 'lucide-react';
import type { AnalyticsSession, OrderRecord, Product } from '../../types';
import {
  formatINR,
  getDateRangeBounds,
  isWithinDateRange,
  type DateRangePreset,
} from '../../utils/commerce';

interface AnalyticsViewProps {
  orders: OrderRecord[];
  products: Product[];
  sessions: AnalyticsSession[];
  initialTab?: 'overview' | 'live' | 'sources';
  onRefresh: () => void;
}

const DATE_PRESETS: { value: DateRangePreset; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: 'this_month', label: 'This month' },
  { value: 'last_month', label: 'Last month' },
  { value: 'all', label: 'All time' },
  { value: 'custom', label: 'Custom range' },
];

export function AnalyticsView({
  orders,
  products,
  sessions,
  initialTab = 'overview',
  onRefresh,
}: AnalyticsViewProps) {
  const [tab, setTab] = useState<'overview' | 'live' | 'sources'>(initialTab);
  const [preset, setPreset] = useState<DateRangePreset>('30d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  const bounds = useMemo(
    () => getDateRangeBounds(preset, customStart, customEnd),
    [preset, customStart, customEnd],
  );

  const filteredOrders = useMemo(
    () => orders.filter((o) => isWithinDateRange(o.createdAt, bounds)),
    [orders, bounds],
  );

  const filteredSessions = useMemo(
    () => sessions.filter((s) => isWithinDateRange(s.lastSeenAt, bounds)),
    [sessions, bounds],
  );

  const inrSubtotal = (o: OrderRecord) => o.inrSubtotal ?? o.subtotal;
  const inrShipping = (o: OrderRecord) => o.inrShippingFee ?? o.shippingFee;
  const inrTax = (o: OrderRecord) => o.inrTax ?? o.tax ?? 0;
  const inrTotal = (o: OrderRecord) => o.inrTotalAmount ?? o.totalAmount;

  // Sales breakdown (normalized to base INR across all currencies)
  const stats = useMemo(() => {
    let gross = 0;
    let discounts = 0;
    let reversals = 0;
    let shipping = 0;
    let tax = 0;
    let fulfilled = 0;
    const customerCounts = new Map<string, number>();

    for (const o of filteredOrders) {
      gross += inrSubtotal(o);
      discounts += o.discount || 0;
      shipping += inrShipping(o);
      tax += inrTax(o);
      if (o.orderStatus === 'cancelled' || o.orderStatus === 'refunded' || o.paymentStatus === 'refunded') {
        reversals += inrTotal(o);
      }
      if (o.orderStatus === 'delivered' || o.orderStatus === 'shipped' || o.orderStatus === 'out_for_delivery') {
        fulfilled += 1;
      }
      const key = o.customerEmail.toLowerCase();
      customerCounts.set(key, (customerCounts.get(key) || 0) + 1);
    }

    const net = Math.max(0, gross - discounts - reversals);
    const totalSales = Math.max(0, net + shipping + tax);
    const uniqueCustomers = customerCounts.size;
    const returningCustomers = Array.from(customerCounts.values()).filter((c) => c > 1).length;
    const returningRate =
      uniqueCustomers > 0 ? Math.round((returningCustomers / uniqueCustomers) * 100) : null;
    const aov = filteredOrders.length > 0 ? totalSales / filteredOrders.length : 0;

    return {
      gross,
      discounts,
      reversals,
      net,
      shipping,
      tax,
      totalSales,
      fulfilled,
      orderCount: filteredOrders.length,
      returningRate,
      aov,
    };
  }, [filteredOrders]);

  // Daily chart buckets (real orders only, normalized to INR base)
  const chartData = useMemo(() => {
    const map = new Map<string, number>();
    for (const o of filteredOrders) {
      if (o.orderStatus === 'cancelled' || o.orderStatus === 'refunded') continue;
      const key = (o.createdAt || '').slice(0, 10);
      if (!key) continue;
      map.set(key, (map.get(key) || 0) + inrTotal(o));
    }
    const entries = Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    const maxVal = entries.reduce((m, [, v]) => Math.max(m, v), 1);
    return { entries, maxVal };
  }, [filteredOrders]);

  // Channel attribution (real sessions + orders, normalized to INR base)
  const channelStats = useMemo(() => {
    const map = new Map<string, { channel: string; sessions: number; orders: number; revenue: number }>();
    const ensure = (ch: string) => {
      const key = ch || 'Unknown';
      if (!map.has(key)) {
        map.set(key, { channel: key, sessions: 0, orders: 0, revenue: 0 });
      }
      return map.get(key)!;
    };
    for (const s of filteredSessions) {
      ensure(s.channel).sessions += 1;
    }
    for (const o of filteredOrders) {
      const entry = ensure(o.attribution?.channel || 'Direct');
      entry.orders += 1;
      if (o.orderStatus !== 'cancelled' && o.orderStatus !== 'refunded') {
        entry.revenue += inrTotal(o);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.revenue - a.revenue || b.sessions - a.sessions);
  }, [filteredSessions, filteredOrders]);

  // Live View (last 10 minutes real heartbeat)
  const live = useMemo(() => {
    const nowMs = Date.now();
    const activeSessions = sessions.filter((s) => {
      const t = new Date(s.lastSeenAt).getTime();
      return Number.isFinite(t) && nowMs - t <= 10 * 60 * 1000;
    });
    const activeCarts = activeSessions.filter((s) => s.cartCount > 0).length;
    const checkingOut = activeSessions.filter((s) => s.inCheckout).length;
    const todayBounds = getDateRangeBounds('today');
    const ordersToday = orders.filter((o) => isWithinDateRange(o.createdAt, todayBounds));
    const salesToday = ordersToday
      .filter((o) => o.orderStatus !== 'cancelled' && o.orderStatus !== 'refunded')
      .reduce((sum, o) => sum + inrTotal(o), 0);

    const byChannel = new Map<string, number>();
    for (const s of activeSessions) {
      byChannel.set(s.channel, (byChannel.get(s.channel) || 0) + 1);
    }

    return {
      activeVisitors: activeSessions.length,
      activeSessions,
      activeCarts,
      checkingOut,
      purchasedToday: ordersToday.length,
      salesToday,
      byChannel: Array.from(byChannel.entries()).sort((a, b) => b[1] - a[1]),
    };
  }, [sessions, orders]);

  return (
    <div className="space-y-5">
      {/* Header & Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#111111]">Analytics</h1>
          <p className="text-xs text-[#666666] mt-0.5">
            Real storefront sessions, orders, and channel attribution. Zero simulated traffic.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-[#D4CEC2] bg-white p-0.5 text-xs">
            {(
              [
                ['overview', 'Overview'],
                ['live', 'Live View'],
                ['sources', 'Traffic Sources'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
                  tab === key ? 'bg-[#111111] text-white' : 'text-[#555555] hover:text-[#111111]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="h-9 px-3 rounded-lg border border-[#D4CEC2] bg-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#FAF9F6]"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {/* Date Filter Bar */}
      {tab !== 'live' && (
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={preset}
            onChange={(e) => setPreset(e.target.value as DateRangePreset)}
            className="h-8 px-3 rounded-lg border border-[#D4CEC2] bg-white text-xs font-medium"
          >
            {DATE_PRESETS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
          {preset === 'custom' && (
            <>
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="h-8 px-2.5 rounded-lg border border-[#D4CEC2] bg-white text-xs"
              />
              <span className="text-xs text-[#666666]">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="h-8 px-2.5 rounded-lg border border-[#D4CEC2] bg-white text-xs"
              />
            </>
          )}
          <span className="text-xs text-[#777777] ml-auto">INR ₹</span>
        </div>
      )}

      {/* OVERVIEW TAB */}
      {tab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
            <div className="bg-white border border-[#E3DDD2] rounded-xl p-4">
              <p className="text-xs text-[#666666]">Gross sales</p>
              <p className="text-2xl font-semibold text-[#111111] mt-1">{formatINR(stats.gross)}</p>
            </div>
            <div className="bg-white border border-[#E3DDD2] rounded-xl p-4">
              <p className="text-xs text-[#666666]">Returning customer rate</p>
              <p className="text-2xl font-semibold text-[#111111] mt-1">
                {stats.returningRate === null ? '—' : `${stats.returningRate}%`}
              </p>
            </div>
            <div className="bg-white border border-[#E3DDD2] rounded-xl p-4">
              <p className="text-xs text-[#666666]">Orders fulfilled</p>
              <p className="text-2xl font-semibold text-[#111111] mt-1">{stats.fulfilled}</p>
            </div>
            <div className="bg-white border border-[#E3DDD2] rounded-xl p-4">
              <p className="text-xs text-[#666666]">Orders</p>
              <p className="text-2xl font-semibold text-[#111111] mt-1">{stats.orderCount}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Chart */}
            <div className="lg:col-span-8 bg-white border border-[#E3DDD2] rounded-xl p-5 flex flex-col justify-between min-h-[300px]">
              <div>
                <p className="text-xs font-medium text-[#666666]">Total sales over time</p>
                <p className="text-2xl font-semibold text-[#111111] mt-1 tabular-nums">
                  {formatINR(stats.totalSales)}
                </p>
              </div>
              {chartData.entries.length === 0 ? (
                <div className="flex-1 flex items-center justify-center text-xs text-[#777777] py-12 border-t border-dashed border-[#EAE6DE] mt-6">
                  No sales data recorded for this date range yet.
                </div>
              ) : (
                <div className="mt-6 flex items-end gap-2 h-44 pt-4 border-t border-[#EAE6DE]">
                  {chartData.entries.map(([day, val]) => {
                    const pct = Math.max(6, Math.round((val / chartData.maxVal) * 100));
                    return (
                      <div key={day} className="flex-1 flex flex-col items-center gap-1.5 min-w-0">
                        <span className="text-[10px] text-[#555555] tabular-nums truncate max-w-full">
                          {formatINR(val)}
                        </span>
                        <div
                          className="w-full max-w-[44px] bg-[#111111] rounded-t-md transition-all"
                          style={{ height: `${pct}%` }}
                          title={`${day}: ${formatINR(val)}`}
                        />
                        <span className="text-[10px] text-[#777777] font-mono">
                          {day.slice(5)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Breakdown */}
            <div className="lg:col-span-4 bg-white border border-[#E3DDD2] rounded-xl p-5">
              <p className="text-xs font-semibold text-[#111111] mb-4">Total sales breakdown</p>
              <div className="divide-y divide-[#F0ECE4] text-xs tabular-nums">
                {[
                  ['Gross sales', formatINR(stats.gross)],
                  ['Discounts', stats.discounts > 0 ? `-${formatINR(stats.discounts)}` : '₹0'],
                  ['Sales reversals / refunds', stats.reversals > 0 ? `-${formatINR(stats.reversals)}` : '₹0'],
                  ['Net sales', formatINR(stats.net)],
                  ['Shipping charges', formatINR(stats.shipping)],
                  ['Taxes', formatINR(stats.tax)],
                ].map(([label, val]) => (
                  <div key={label} className="py-2.5 flex items-center justify-between">
                    <span className="text-[#555555]">{label}</span>
                    <span className="font-medium text-[#111111]">{val}</span>
                  </div>
                ))}
                <div className="pt-3 flex items-center justify-between text-sm font-semibold text-[#111111]">
                  <span>Total sales</span>
                  <span>{formatINR(stats.totalSales)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Lower 3 cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="bg-white border border-[#E3DDD2] rounded-xl p-5">
              <p className="text-xs font-semibold text-[#111111] mb-3">Sales by channel</p>
              {channelStats.length === 0 ? (
                <p className="text-xs text-[#777777] py-8 text-center">No data for this date range</p>
              ) : (
                <div className="space-y-2.5 text-xs tabular-nums">
                  {channelStats.slice(0, 6).map((ch) => (
                    <div key={ch.channel} className="flex justify-between">
                      <span className="text-[#444444]">{ch.channel}</span>
                      <span className="font-medium text-[#111111]">{formatINR(ch.revenue)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="bg-white border border-[#E3DDD2] rounded-xl p-5">
              <p className="text-xs font-semibold text-[#111111] mb-2">Average order value</p>
              <p className="text-2xl font-semibold text-[#111111] tabular-nums">
                {stats.orderCount > 0 ? formatINR(stats.aov) : '—'}
              </p>
              <p className="text-xs text-[#777777] mt-2">
                Calculated from {stats.orderCount} real order(s) in the selected period.
              </p>
            </div>
            <div className="bg-white border border-[#E3DDD2] rounded-xl p-5">
              <p className="text-xs font-semibold text-[#111111] mb-3">Catalog readiness</p>
              <div className="space-y-2 text-xs tabular-nums">
                <div className="flex justify-between">
                  <span className="text-[#555555]">Total products</span>
                  <span className="font-medium">{products.length}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#555555]">Active products</span>
                  <span className="font-medium">
                    {products.filter((p) => (p.status || 'active') === 'active').length}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#555555]">Tracked sessions</span>
                  <span className="font-medium">{filteredSessions.length}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* LIVE VIEW TAB */}
      {tab === 'live' && (
        <div className="space-y-5">
          <div className="bg-[#FAF9F6] border border-[#E3DDD2] rounded-xl px-4 py-2.5 flex items-center gap-2 text-xs text-[#444444]">
            <Activity className="w-3.5 h-3.5 text-[#166534]" />
            <span>
              Live View shows real storefront sessions active in the last 10 minutes. Zero mock visitors.
            </span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
            <div className="bg-white border border-[#E3DDD2] rounded-xl p-5">
              <p className="text-xs text-[#666666] flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" /> Visitors right now
              </p>
              <p className="text-3xl font-semibold text-[#111111] mt-1">{live.activeVisitors}</p>
            </div>
            <div className="bg-white border border-[#E3DDD2] rounded-xl p-5">
              <p className="text-xs text-[#666666]">Total sales today</p>
              <p className="text-3xl font-semibold text-[#111111] mt-1">{formatINR(live.salesToday)}</p>
            </div>
            <div className="bg-white border border-[#E3DDD2] rounded-xl p-5">
              <p className="text-xs text-[#666666] flex items-center gap-1.5">
                <ShoppingBag className="w-3.5 h-3.5" /> Orders today
              </p>
              <p className="text-3xl font-semibold text-[#111111] mt-1">{live.purchasedToday}</p>
            </div>
            <div className="bg-white border border-[#E3DDD2] rounded-xl p-5">
              <p className="text-xs text-[#666666] flex items-center gap-1.5">
                <ShoppingCart className="w-3.5 h-3.5" /> Active carts
              </p>
              <p className="text-3xl font-semibold text-[#111111] mt-1">{live.activeCarts}</p>
            </div>
          </div>

          {/* Behavior funnel */}
          <div className="grid lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 bg-white border border-[#E3DDD2] rounded-xl p-5 space-y-4">
              <h2 className="text-sm font-semibold text-[#111111]">Customer behavior</h2>
              <div className="grid grid-cols-3 gap-3 text-center tabular-nums">
                <div className="border border-[#EAE6DE] rounded-lg p-3">
                  <p className="text-[11px] text-[#666666]">Active carts</p>
                  <p className="text-2xl font-semibold text-[#111111] mt-1">{live.activeCarts}</p>
                </div>
                <div className="border border-[#EAE6DE] rounded-lg p-3">
                  <p className="text-[11px] text-[#666666]">Checking out</p>
                  <p className="text-2xl font-semibold text-[#111111] mt-1">{live.checkingOut}</p>
                </div>
                <div className="border border-[#EAE6DE] rounded-lg p-3">
                  <p className="text-[11px] text-[#666666]">Purchased</p>
                  <p className="text-2xl font-semibold text-[#111111] mt-1">{live.purchasedToday}</p>
                </div>
              </div>
              <div className="pt-2 border-t border-[#EAE6DE]">
                <p className="text-xs font-semibold text-[#111111] mb-2">Active sessions by channel</p>
                {live.byChannel.length === 0 ? (
                  <p className="text-xs text-[#777777]">No active storefront sessions right now.</p>
                ) : (
                  <div className="space-y-1.5 text-xs tabular-nums">
                    {live.byChannel.map(([ch, count]) => (
                      <div key={ch} className="flex justify-between">
                        <span className="text-[#444444]">{ch}</span>
                        <span className="font-semibold">{count}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-7 bg-white border border-[#E3DDD2] rounded-xl p-5">
              <h2 className="text-sm font-semibold text-[#111111] mb-3">Active sessions feed</h2>
              {live.activeSessions.length === 0 ? (
                <p className="text-xs text-[#777777] py-10 text-center">
                  No visitors are currently browsing the storefront.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#EAE6DE] text-[#666666]">
                        <th className="py-2 pr-3">Page</th>
                        <th className="py-2 pr-3">Channel</th>
                        <th className="py-2 pr-3">Device</th>
                        <th className="py-2 text-right">Cart</th>
                      </tr>
                    </thead>
                    <tbody>
                      {live.activeSessions.slice(0, 20).map((s) => (
                        <tr key={s.id} className="border-b border-[#F0ECE4]">
                          <td className="py-2.5 pr-3 font-medium capitalize text-[#111111]">
                            {s.currentView}
                            {s.currentLabel ? ` · ${s.currentLabel}` : ''}
                          </td>
                          <td className="py-2.5 pr-3 text-[#555555]">{s.channel}</td>
                          <td className="py-2.5 pr-3 capitalize text-[#555555]">{s.device}</td>
                          <td className="py-2.5 text-right tabular-nums">{s.cartCount}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TRAFFIC SOURCES TAB */}
      {tab === 'sources' && (
        <div className="bg-white border border-[#E3DDD2] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#EAE6DE]">
            <h2 className="text-sm font-semibold text-[#111111]">Traffic Sources & Attribution</h2>
            <p className="text-xs text-[#666666] mt-0.5">
              Captured from real UTM parameters and document referrers on storefront visits and orders.
            </p>
          </div>
          {channelStats.length === 0 ? (
            <p className="text-xs text-[#777777] py-12 text-center">
              No attributed sessions or orders recorded for this date range yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border-collapse tabular-nums">
                <thead>
                  <tr className="border-b border-[#EAE6DE] bg-[#FAF9F6] text-xs font-medium text-[#666666]">
                    <th className="py-3 px-4">Channel</th>
                    <th className="py-3 px-4 text-right">Sessions</th>
                    <th className="py-3 px-4 text-right">Orders</th>
                    <th className="py-3 px-4 text-right">Conversion</th>
                    <th className="py-3 px-4 text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {channelStats.map((ch) => {
                    const conv = ch.sessions > 0 ? `${((ch.orders / ch.sessions) * 100).toFixed(1)}%` : '—';
                    return (
                      <tr key={ch.channel} className="border-b border-[#F0ECE4]">
                        <td className="py-3 px-4 font-medium text-[#111111]">{ch.channel}</td>
                        <td className="py-3 px-4 text-right">{ch.sessions}</td>
                        <td className="py-3 px-4 text-right">{ch.orders}</td>
                        <td className="py-3 px-4 text-right text-xs text-[#666666]">{conv}</td>
                        <td className="py-3 px-4 text-right font-semibold">{formatINR(ch.revenue)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
