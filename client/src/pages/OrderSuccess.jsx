import { useCallback } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { CheckCircle2, MapPin, Package } from 'lucide-react';
import { useAsyncFetch } from '../hooks/useAsyncFetch.js';
import { fetchOrderById } from '../services/orderService.js';
import { formatPaymentMethodLabel } from '../services/paymentService.js';
import { formatCurrency, formatDateTime } from '../utils/format.js';
import { OrderStatusBadge } from '../components/common/OrderStatusBadge.jsx';
import { PaymentStatusBadge } from '../components/common/PaymentStatusBadge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Card } from '../components/ui/Card.jsx';
import { StatusState } from '../components/ui/StatusState.jsx';

export default function OrderSuccess() {
  const { id } = useParams();
  const location = useLocation();
  const initialOrder = location.state?.order || null;
  const initialPayment = location.state?.payment || null;

  const fetcher = useCallback(async () => {
    const data = await fetchOrderById(id);
    return {
      order: data.order,
      payment: data.payments?.[0] || null
    };
  }, [id]);

  const {
    loading,
    error,
    data: fetchedData,
    reload: loadOrder
  } = useAsyncFetch(fetcher, {
    skip: Boolean(initialOrder),
    initialData: initialOrder ? { order: initialOrder, payment: initialPayment } : null
  });

  const state = {
    loading: !initialOrder && loading,
    error,
    order: initialOrder || fetchedData?.order,
    payment: initialPayment || fetchedData?.payment || null
  };

  if (state.loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <StatusState tone="loading" title="Loading order confirmation..." />
      </div>
    );
  }

  if (state.error || !state.order) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <StatusState
          tone="error"
          title="Could not load order confirmation"
          description={state.error || 'Order not found'}
          actionLabel="Retry"
          onAction={loadOrder}
        />
      </div>
    );
  }

  const { order } = state;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <Card className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-5">
          <div className="flex items-start gap-3">
            <span className="h-11 w-11 rounded-2xl bg-sage text-forest flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-6 h-6" />
            </span>
            <div>
              <h1 className="text-2xl font-bold text-forest">Order Confirmed</h1>
              <p className="text-sm text-ink/75">
                Order number: <span className="font-mono font-semibold text-forest">{order._id}</span>
              </p>
            </div>
          </div>
          <OrderStatusBadge status={order.status} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2 text-sm">
          <div className="rounded-xl bg-ivory border border-border p-4 space-y-1">
            <p className="font-semibold text-forest flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-pine" /> Delivery Address
            </p>
            <p className="text-ink/80">{order.deliveryAddress.street}</p>
            <p className="text-ink/80">
              {order.deliveryAddress.city} · {order.deliveryAddress.postalCode}
            </p>
            {order.deliveryAddress.instructions ? (
              <p className="text-xs text-ink/65 pt-1">Note: {order.deliveryAddress.instructions}</p>
            ) : null}
          </div>

          <div className="rounded-xl bg-ivory border border-border p-4 space-y-1">
            <p className="font-semibold text-forest flex items-center gap-1.5">
              <Package className="w-4 h-4 text-pine" /> Order Info
            </p>
            <p className="text-ink/80">Placed: {formatDateTime(order.createdAt)}</p>
            <p className="text-ink/80">
              Estimated arrival:{' '}
              {order.estimatedDeliveryTime ? formatDateTime(order.estimatedDeliveryTime) : 'ETA unavailable'}
            </p>
            <p className="font-bold text-forest pt-1">
              Total amount: {formatCurrency(order.totalAmount)}
            </p>
            <div className="pt-2 border-t border-border/70 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-ink/75">
                  {formatPaymentMethodLabel(
                    state.payment?.method || order.paymentMethod,
                    state.payment?.providerLabel
                  )}
                </span>
                <PaymentStatusBadge
                  status={order.paymentStatus}
                  method={state.payment?.method || order.paymentMethod}
                />
              </div>
              {state.payment?.transactionId || order.paymentTransactionId ? (
                <p className="text-xs font-mono text-ink/70">
                  Tx ID: {state.payment?.transactionId || order.paymentTransactionId}
                </p>
              ) : null}
              <p className="text-[11px] text-ink/60">
                Simulated demo payment — no real money charged.
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <h2 className="text-sm font-semibold text-forest">Ordered Products</h2>
          <ul className="divide-y divide-border text-sm border border-border rounded-xl px-4">
            {order.items.map((item, idx) => (
              <li key={idx} className="py-3 flex justify-between gap-3">
                <span>
                  {item.name} <span className="text-ink/60">× {item.quantity}</span>
                </span>
                <span className="font-semibold text-forest">
                  {formatCurrency(item.price * item.quantity)}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-wrap gap-3 pt-2">
          <Link to={`/orders/${order._id}`}>
            <Button size="lg">Track Order</Button>
          </Link>
          <Link to="/orders">
            <Button variant="outline" size="lg">
              View Orders
            </Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
