import { Link } from 'react-router-dom';
import { formatPaymentMethodLabel } from '../../services/paymentService.js';
import { formatCurrency, formatDateTime } from '../../utils/format.js';
import { OrderStatusBadge } from '../common/OrderStatusBadge.jsx';
import { PaymentStatusBadge } from '../common/PaymentStatusBadge.jsx';
import { Button } from '../ui/Button.jsx';

export function OrdersTable({ orders = [] }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-border bg-surface shadow-[0_1px_3px_rgba(23,63,53,0.06)]">
      <table className="w-full text-left border-collapse text-sm">
        <thead>
          <tr className="border-b border-border bg-ivory/70 text-xs uppercase tracking-wider text-ink/65">
            <th className="py-3.5 px-4 font-semibold">Order ID</th>
            <th className="py-3.5 px-4 font-semibold">Customer</th>
            <th className="py-3.5 px-4 font-semibold">Date</th>
            <th className="py-3.5 px-4 font-semibold">Products</th>
            <th className="py-3.5 px-4 font-semibold">Total</th>
            <th className="py-3.5 px-4 font-semibold">Payment</th>
            <th className="py-3.5 px-4 font-semibold">Address</th>
            <th className="py-3.5 px-4 font-semibold">Status</th>
            <th className="py-3.5 px-4 font-semibold">Rider</th>
            <th className="py-3.5 px-4 font-semibold text-right">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {orders.map((order) => (
            <tr key={order._id} className="hover:bg-ivory/50 transition-colors">
              <td className="py-3.5 px-4 font-mono text-xs font-semibold text-forest whitespace-nowrap">
                #{order._id.slice(-8).toUpperCase()}
              </td>
              <td className="py-3.5 px-4">
                <p className="font-medium text-forest">{order.customer?.name || 'Customer'}</p>
                <p className="text-xs text-ink/60">{order.customer?.phone || order.customer?.email || ''}</p>
              </td>
              <td className="py-3.5 px-4 text-xs text-ink/75 whitespace-nowrap">
                {formatDateTime(order.createdAt)}
              </td>
              <td className="py-3.5 px-4 max-w-[200px]">
                <p className="truncate text-ink/85">
                  {order.items.map((item) => `${item.name} × ${item.quantity}`).join(', ')}
                </p>
              </td>
              <td className="py-3.5 px-4 font-semibold text-forest whitespace-nowrap">
                {formatCurrency(order.totalAmount)}
              </td>
              <td className="py-3.5 px-4 whitespace-nowrap space-y-1">
                <PaymentStatusBadge status={order.paymentStatus} method={order.paymentMethod} />
                <p className="text-[11px] text-ink/65">
                  {formatPaymentMethodLabel(order.paymentMethod)}
                </p>
              </td>
              <td className="py-3.5 px-4 text-xs text-ink/75 max-w-[180px] truncate">
                {order.deliveryAddress?.street}, {order.deliveryAddress?.city}
              </td>
              <td className="py-3.5 px-4 whitespace-nowrap">
                <OrderStatusBadge status={order.status} />
              </td>
              <td className="py-3.5 px-4 text-xs text-ink/80 whitespace-nowrap">
                {order.assignedRider?.user?.name || (
                  <span className="text-ink/50 italic">Unassigned</span>
                )}
              </td>
              <td className="py-3.5 px-4 text-right whitespace-nowrap">
                <Link to={`/admin/orders/${order._id}`}>
                  <Button variant="secondary" size="sm">
                    Manage
                  </Button>
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
