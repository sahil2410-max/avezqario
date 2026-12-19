import { X } from 'lucide-react';
import type { OrderRecord, UserProfile } from '../../types';
import { formatINR, formatOrderStatusLabel } from '../../utils/commerce';
import { formatCurrencyPrice } from '../../utils/globalSelling';

interface CustomerDetailDrawerProps {
  customer: UserProfile;
  orders: OrderRecord[];
  onClose: () => void;
  onSelectOrder: (order: OrderRecord) => void;
}

function formatDate(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function CustomerDetailDrawer({
  customer,
  orders,
  onClose,
  onSelectOrder,
}: CustomerDetailDrawerProps) {
  const validOrders = orders.filter((o) => o.orderStatus !== 'cancelled' && o.orderStatus !== 'refunded');
  const totalSpent = validOrders.reduce((sum, o) => sum + (o.inrTotalAmount ?? o.totalAmount), 0);
  const lastOrder = orders
    .slice()
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))[0];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/45">
      <div className="w-full max-w-lg bg-white h-full border-l border-[#E3DDD2] flex flex-col shadow-2xl">
        <div className="px-6 py-4 border-b border-[#EAE6DE] bg-[#FAF9F6] flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#111111]">{customer.name}</h2>
            <p className="text-xs text-[#666666]">{customer.email}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close customer profile"
            className="p-1.5 rounded-lg text-[#666666] hover:bg-[#EAE6DE]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* KPIs */}
          <div className="grid grid-cols-3 gap-3 tabular-nums">
            <div className="border border-[#EAE6DE] rounded-xl p-3">
              <p className="text-[11px] text-[#666666]">Total Orders</p>
              <p className="text-lg font-semibold text-[#111111] mt-0.5">{orders.length}</p>
            </div>
            <div className="border border-[#EAE6DE] rounded-xl p-3">
              <p className="text-[11px] text-[#666666]">Total Spent</p>
              <p className="text-lg font-semibold text-[#111111] mt-0.5">{formatINR(totalSpent)}</p>
            </div>
            <div className="border border-[#EAE6DE] rounded-xl p-3">
              <p className="text-[11px] text-[#666666]">Last Order</p>
              <p className="text-xs font-semibold text-[#111111] mt-1.5">
                {lastOrder ? formatDate(lastOrder.createdAt) : 'None'}
              </p>
            </div>
          </div>

          {/* Contact & Address */}
          <div className="border border-[#EAE6DE] rounded-xl p-4 text-xs space-y-1.5">
            <p className="font-semibold uppercase tracking-[0.12em] text-[#666666] mb-2">
              Profile Information
            </p>
            <p>
              <span className="text-[#777777]">Phone: </span>
              <span className="text-[#111111] font-medium">{customer.phone || lastOrder?.customerPhone || '—'}</span>
            </p>
            <p>
              <span className="text-[#777777]">Registered: </span>
              <span className="text-[#111111] font-medium">{formatDate(customer.createdAt)}</span>
            </p>
            {lastOrder && (
              <div className="pt-2 mt-2 border-t border-[#F0ECE4]">
                <p className="text-[#777777] mb-1">Latest Shipping Address</p>
                <p className="text-[#111111]">
                  {lastOrder.shippingAddress.line1}
                  {lastOrder.shippingAddress.line2 ? `, ${lastOrder.shippingAddress.line2}` : ''}
                </p>
                <p className="text-[#111111]">
                  {lastOrder.shippingAddress.city}, {lastOrder.shippingAddress.state}{' '}
                  {lastOrder.shippingAddress.pinCode}
                </p>
              </div>
            )}
          </div>

          {/* Order History */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#666666]">
              Order History ({orders.length})
            </h3>
            {orders.length === 0 ? (
              <p className="text-xs text-[#666666] py-6 border border-[#EAE6DE] rounded-xl text-center">
                No orders placed by this customer yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {orders.map((order) => (
                  <button
                    key={order.id}
                    type="button"
                    onClick={() => onSelectOrder(order)}
                    className="w-full text-left border border-[#EAE6DE] rounded-xl p-3.5 hover:border-[#111111] transition-colors flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-mono text-xs font-semibold text-[#111111]">
                        {order.orderNumber}
                      </p>
                      <p className="text-[11px] text-[#666666] mt-0.5">
                        {formatDate(order.createdAt)} · {order.itemsCount} item(s)
                      </p>
                    </div>
                    <div className="text-right tabular-nums">
                      <p className="text-xs font-semibold text-[#111111]">
                        {formatCurrencyPrice(order.totalAmount, order.currency || 'INR')}
                      </p>
                      <p className="text-[11px] text-[#666666] mt-0.5">
                        {formatOrderStatusLabel(order.orderStatus)}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
