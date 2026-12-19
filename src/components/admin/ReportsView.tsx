import { useMemo, useState } from 'react';
import { ArrowLeft, Download, Printer, Search } from 'lucide-react';
import type { AnalyticsSession, OrderRecord, Product, UserProfile } from '../../types';
import {
  downloadCsvFile,
  formatINR,
  formatOrderStatusLabel,
  getDateRangeBounds,
  getTotalStock,
  isWithinDateRange,
  type DateRangePreset,
} from '../../utils/commerce';

interface ReportsViewProps {
  orders: OrderRecord[];
  products: Product[];
  customers: UserProfile[];
  sessions: AnalyticsSession[];
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

type ReportId =
  | 'sales'
  | 'orders'
  | 'customers'
  | 'product-performance'
  | 'inventory'
  | 'payments'
  | 'refunds'
  | 'traffic'
  | 'revenue'
  | 'tax';

interface ReportMeta {
  id: ReportId;
  name: string;
  category: string;
  description: string;
}

const REPORTS: ReportMeta[] = [
  { id: 'sales', name: 'Sales Report', category: 'Sales', description: 'Daily gross, discounts, shipping, and net sales.' },
  { id: 'orders', name: 'Order Report', category: 'Orders', description: 'Complete list of orders with statuses and totals.' },
  { id: 'customers', name: 'Customer Report', category: 'Customers', description: 'Registered accounts, order counts, and lifetime spend.' },
  { id: 'product-performance', name: 'Product Performance Report', category: 'Products', description: 'Catalog pricing, stock levels, and estimated inventory value.' },
  { id: 'inventory', name: 'Inventory Report', category: 'Inventory', description: 'Size-wise stock quantities and low/out-of-stock status.' },
  { id: 'payments', name: 'Payment Report', category: 'Finance', description: 'Payment methods, statuses, and gateway references.' },
  { id: 'refunds', name: 'Refund & Cancellation Report', category: 'Finance', description: 'Cancelled and refunded orders with reversal totals.' },
  { id: 'traffic', name: 'Traffic Source Report', category: 'Acquisition', description: 'Real sessions and order attribution by channel.' },
  { id: 'revenue', name: 'Revenue Report', category: 'Finance', description: 'Net collected revenue summary by payment method.' },
  { id: 'tax', name: 'Tax Report', category: 'Finance', description: 'Recorded tax and invoice summary per order.' },
];

export function ReportsView({ orders, products, customers, sessions, onToast }: ReportsViewProps) {
  const [activeReport, setActiveReport] = useState<ReportId | null>(null);
  const [query, setQuery] = useState('');
  const [preset, setPreset] = useState<DateRangePreset>('30d');
  const [sortAsc, setSortAsc] = useState(false);

  const bounds = useMemo(() => getDateRangeBounds(preset), [preset]);
  const filteredOrders = useMemo(
    () => orders.filter((o) => isWithinDateRange(o.createdAt, bounds)),
    [orders, bounds],
  );
  const filteredSessions = useMemo(
    () => sessions.filter((s) => isWithinDateRange(s.lastSeenAt, bounds)),
    [sessions, bounds],
  );

  const reportData = useMemo((): {
    headers: string[];
    rows: (string | number)[][];
    summary?: string;
  } => {
    if (!activeReport) return { headers: [], rows: [] };

    const inrSub = (o: OrderRecord) => o.inrSubtotal ?? o.subtotal;
    const inrShip = (o: OrderRecord) => o.inrShippingFee ?? o.shippingFee;
    const inrTx = (o: OrderRecord) => o.inrTax ?? o.tax ?? 0;
    const inrTot = (o: OrderRecord) => o.inrTotalAmount ?? o.totalAmount;

    switch (activeReport) {
      case 'sales': {
        const byDay = new Map<string, { orders: number; gross: number; discounts: number; shipping: number; total: number }>();
        for (const o of filteredOrders) {
          const day = (o.createdAt || '').slice(0, 10) || 'Unknown';
          const cur = byDay.get(day) || { orders: 0, gross: 0, discounts: 0, shipping: 0, total: 0 };
          cur.orders += 1;
          cur.gross += inrSub(o);
          cur.discounts += o.discount || 0;
          cur.shipping += inrShip(o);
          cur.total += inrTot(o);
          byDay.set(day, cur);
        }
        const rows = Array.from(byDay.entries())
          .sort((a, b) => (sortAsc ? a[0].localeCompare(b[0]) : b[0].localeCompare(a[0])))
          .map(([day, v]) => [day, v.orders, v.gross, v.discounts, v.shipping, v.total]);
        const sum = rows.reduce((s, r) => s + Number(r[5]), 0);
        return {
          headers: ['Date', 'Orders', 'Gross (INR Base)', 'Discounts (INR)', 'Shipping (INR Base)', 'Total (INR Base)'],
          rows,
          summary: `Total Sales: ${formatINR(sum)}`,
        };
      }
      case 'orders': {
        const rows = filteredOrders.map((o) => [
          o.orderNumber,
          (o.createdAt || '').slice(0, 10),
          o.customerName,
          o.shippingCountry || o.shippingAddress.country || 'IN',
          o.shippingAddress.city,
          formatOrderStatusLabel(o.orderStatus),
          o.paymentStatus.toUpperCase(),
          o.currency || 'INR',
          o.totalAmount,
          inrTot(o),
        ]);
        const sum = filteredOrders.reduce((s, o) => s + inrTot(o), 0);
        return {
          headers: ['Order #', 'Date', 'Customer', 'Country', 'City', 'Status', 'Payment', 'Currency', 'Order Total', 'Total (INR Base)'],
          rows,
          summary: `${rows.length} order(s) · ${formatINR(sum)}`,
        };
      }
      case 'customers': {
        const rows = customers.map((c) => {
          const custOrders = orders.filter(
            (o) => o.userId === c.uid || o.customerEmail.toLowerCase() === c.email.toLowerCase(),
          );
          const spent = custOrders
            .filter((o) => o.orderStatus !== 'cancelled' && o.orderStatus !== 'refunded')
            .reduce((s, o) => s + inrTot(o), 0);
          return [c.name, c.email, c.phone || '—', custOrders.length, spent];
        });
        return {
          headers: ['Customer', 'Email', 'Phone', 'Orders', 'Total Spend (INR Base)'],
          rows,
          summary: `${customers.length} registered customer(s)`,
        };
      }
      case 'product-performance': {
        const rows = products.map((p) => {
          const price = p.salePrice || p.regularPrice;
          const stock = getTotalStock(p);
          return [p.name, p.sku, p.categoryName, price, stock, price * stock];
        });
        const totalVal = rows.reduce((s, r) => s + Number(r[5]), 0);
        return {
          headers: ['Product', 'SKU', 'Category', 'Price (INR)', 'Stock', 'Inventory Value (INR)'],
          rows,
          summary: `Total Inventory Value: ${formatINR(totalVal)}`,
        };
      }
      case 'inventory': {
        const rows = products.map((p) => {
          const total = getTotalStock(p);
          const state = total === 0 ? 'Out of stock' : total <= 10 ? 'Low stock' : 'In stock';
          return [
            p.name,
            p.sku,
            p.inventory.XS ?? 0,
            p.inventory.S ?? 0,
            p.inventory.M ?? 0,
            p.inventory.L ?? 0,
            p.inventory.XL ?? 0,
            p.inventory.XXL ?? 0,
            total,
            state,
          ];
        });
        return {
          headers: ['Product', 'SKU', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'Total', 'Status'],
          rows,
          summary: `${products.filter((p) => getTotalStock(p) === 0).length} out of stock`,
        };
      }
      case 'payments': {
        const rows = filteredOrders.map((o) => [
          o.orderNumber,
          o.paymentMethod.toUpperCase(),
          o.paymentStatus.toUpperCase(),
          o.razorpayPaymentId || '—',
          o.currency || 'INR',
          o.totalAmount,
          inrTot(o),
        ]);
        return {
          headers: ['Order #', 'Method', 'Status', 'Gateway Ref', 'Currency', 'Charged Amount', 'Amount (INR Base)'],
          rows,
        };
      }
      case 'refunds': {
        const cancelled = filteredOrders.filter(
          (o) => o.orderStatus === 'cancelled' || o.orderStatus === 'refunded' || o.paymentStatus === 'refunded',
        );
        const rows = cancelled.map((o) => [
          o.orderNumber,
          o.customerName,
          formatOrderStatusLabel(o.orderStatus),
          o.paymentStatus.toUpperCase(),
          inrTot(o),
        ]);
        const sum = cancelled.reduce((s, o) => s + inrTot(o), 0);
        return {
          headers: ['Order #', 'Customer', 'Order Status', 'Payment Status', 'Amount (INR Base)'],
          rows,
          summary: `Total Reversals: ${formatINR(sum)}`,
        };
      }
      case 'traffic': {
        const map = new Map<string, { sessions: number; orders: number; revenue: number }>();
        const ensure = (ch: string) => {
          if (!map.has(ch)) map.set(ch, { sessions: 0, orders: 0, revenue: 0 });
          return map.get(ch)!;
        };
        filteredSessions.forEach((s) => (ensure(s.channel).sessions += 1));
        filteredOrders.forEach((o) => {
          const e = ensure(o.attribution?.channel || 'Direct');
          e.orders += 1;
          if (o.orderStatus !== 'cancelled' && o.orderStatus !== 'refunded') e.revenue += inrTot(o);
        });
        const rows = Array.from(map.entries()).map(([ch, v]) => [ch, v.sessions, v.orders, v.revenue]);
        return {
          headers: ['Channel', 'Sessions', 'Orders', 'Revenue (INR Base)'],
          rows,
        };
      }
      case 'revenue': {
        const map = new Map<string, { count: number; amount: number }>();
        for (const o of filteredOrders) {
          if (o.paymentStatus !== 'paid') continue;
          const m = o.paymentMethod.toUpperCase();
          const cur = map.get(m) || { count: 0, amount: 0 };
          cur.count += 1;
          cur.amount += inrTot(o);
          map.set(m, cur);
        }
        const rows = Array.from(map.entries()).map(([m, v]) => [m, v.count, v.amount]);
        const sum = rows.reduce((s, r) => s + Number(r[2]), 0);
        return {
          headers: ['Payment Method', 'Paid Orders', 'Collected Revenue (INR Base)'],
          rows,
          summary: `Collected: ${formatINR(sum)}`,
        };
      }
      case 'tax': {
        const rows = filteredOrders.map((o) => [
          o.invoiceNumber || '—',
          o.orderNumber,
          inrSub(o),
          inrTx(o),
          inrTot(o),
        ]);
        const taxSum = filteredOrders.reduce((s, o) => s + inrTx(o), 0);
        return {
          headers: ['Invoice #', 'Order #', 'Taxable Subtotal (INR)', 'Tax (INR)', 'Grand Total (INR Base)'],
          rows,
          summary: `Total Tax Recorded: ${formatINR(taxSum)}`,
        };
      }
    }
  }, [activeReport, filteredOrders, filteredSessions, products, customers, orders, sortAsc]);

  const filteredList = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return REPORTS;
    return REPORTS.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q),
    );
  }, [query]);

  if (activeReport) {
    const meta = REPORTS.find((r) => r.id === activeReport)!;
    return (
      <div className="space-y-5 print-full">
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setActiveReport(null)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#555555] hover:text-[#111111]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            All Reports
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={preset}
              onChange={(e) => setPreset(e.target.value as DateRangePreset)}
              className="h-8 px-3 rounded-lg border border-[#D4CEC2] bg-white text-xs"
            >
              <option value="today">Today</option>
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="this_month">This month</option>
              <option value="last_month">Last month</option>
              <option value="all">All time</option>
            </select>
            <button
              type="button"
              onClick={() => setSortAsc((p) => !p)}
              className="h-8 px-3 rounded-lg border border-[#D4CEC2] bg-white text-xs"
            >
              Sort: {sortAsc ? 'Oldest' : 'Newest'}
            </button>
            <button
              type="button"
              onClick={() => {
                downloadCsvFile(
                  `avezqario-${activeReport}-${new Date().toISOString().slice(0, 10)}.csv`,
                  reportData.headers,
                  reportData.rows,
                );
                onToast(`Exported ${meta.name} CSV.`, 'success');
              }}
              className="h-8 px-3 rounded-lg border border-[#D4CEC2] bg-white text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="h-8 px-3 rounded-lg bg-[#111111] text-white text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / PDF
            </button>
          </div>
        </div>

        <div className="bg-white border border-[#E3DDD2] rounded-xl overflow-hidden print-full">
          <div className="px-5 py-4 border-b border-[#EAE6DE] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="font-display text-xl font-semibold text-[#111111]">{meta.name}</h1>
              <p className="text-xs text-[#666666]">{meta.description}</p>
            </div>
            {reportData.summary && (
              <p className="text-xs font-semibold text-[#111111] tabular-nums">{reportData.summary}</p>
            )}
          </div>
          {reportData.rows.length === 0 ? (
            <p className="text-xs text-[#777777] py-12 text-center">
              No records available for this report in the selected period.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse tabular-nums">
                <thead>
                  <tr className="border-b border-[#EAE6DE] bg-[#FAF9F6] font-medium text-[#666666]">
                    {reportData.headers.map((h) => (
                      <th key={h} className="py-3 px-4 whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {reportData.rows.map((row, idx) => (
                    <tr key={idx} className="border-b border-[#F0ECE4]">
                      {row.map((cell, ci) => (
                        <td key={ci} className="py-3 px-4 whitespace-nowrap text-[#222222]">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-semibold text-[#111111]">Reports</h1>
        <p className="text-xs text-[#666666] mt-0.5">
          Generated live from real AVEZQARIO orders, customers, products, inventory, and sessions.
        </p>
      </div>

      <div className="bg-white border border-[#E3DDD2] rounded-xl overflow-hidden">
        <div className="p-3 border-b border-[#EAE6DE]">
          <div className="relative max-w-md">
            <Search className="w-3.5 h-3.5 text-[#888888] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search reports..."
              className="w-full h-8 pl-8 pr-3 rounded-lg border border-[#DDD7CB] bg-[#FAF9F6] text-xs outline-none focus:border-[#111111]"
            />
          </div>
        </div>
        <table className="w-full text-sm text-left border-collapse">
          <thead>
            <tr className="border-b border-[#EAE6DE] bg-[#FAF9F6] text-xs font-medium text-[#666666]">
              <th className="py-3 px-4">Name</th>
              <th className="py-3 px-4">Category</th>
              <th className="py-3 px-4 hidden sm:table-cell">Description</th>
            </tr>
          </thead>
          <tbody>
            {filteredList.map((r) => (
              <tr
                key={r.id}
                onClick={() => setActiveReport(r.id)}
                className="border-b border-[#F0ECE4] hover:bg-[#FAF9F6] cursor-pointer transition-colors"
              >
                <td className="py-3.5 px-4 font-medium text-[#111111]">{r.name}</td>
                <td className="py-3.5 px-4 text-xs text-[#555555]">{r.category}</td>
                <td className="py-3.5 px-4 text-xs text-[#777777] hidden sm:table-cell">
                  {r.description}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
