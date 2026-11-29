import { useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Package } from 'lucide-react';
import { useAsyncFetch } from '../hooks/useAsyncFetch.js';
import { fetchOrders } from '../services/orderService.js';
import { formatPaymentMethodLabel } from '../services/paymentService.js';
import { formatCurrency, formatDateTime } from '../utils/format.js';
import { OrderStatusBadge } from '../components/common/OrderStatusBadge.jsx';
import { PaymentStatusBadge } from '../components/common/PaymentStatusBadge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Card } from '../components/ui/Card.jsx';
import { StatusState } from '../components/ui/StatusState.jsx';

export default function MyOrders() {
  const fetcher = useCallback(async () => {
    const data = await fetchOrders();
    return data.orders || [];
  }, []);

  const {
    loading,
    error,
    data: ordersData,
    reload: loadOrders
  } = useAsyncFetch(fetcher, { initialData: [] });

  const state = { loading, error, orders: ordersData || [] };

  const { currentOrders, previousOrders } = useMemo(() => {
    const active = [];
    const past = [];
    for (const order of state.orders) {
      if (order.status === 'DELIVERED') past.push(order);
      else active.push(order);
    }
    return { currentOrders: active, previousOrders: past };
  }, [state.orders]);

  function renderOrderList(list) {
    return (
      <div className="space-y-4">
        {list.map((order) => (
          <Card key={order._id} padding="p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-mono text-sm font-semibold text-forest">
                    #{order._id.slice(-8).toUpperCase()}
                  </span>
                  <OrderStatusBadge status={order.status} />
                  <PaymentStatusBadge status={order.paymentStatus} method={order.paymentMethod} />
                </div>
                <p className="text-sm text-ink/80 truncate">
                  {order.items.map((item) => `${item.name} × ${item.quantity}`).join(', ')}
                </p>
                <p className="text-xs text-ink/60">
                  Placed {formatDateTime(order.createdAt)} · {order.deliveryAddress.street},{' '}
                  {order.deliveryAddress.city} · {formatPaymentMethodLabel(order.paymentMethod)}
                  {order.paymentTransactionId ? ` · Tx: ${order.paymentTransactionId.slice(0, 18)}` : ''}
                </p>
              </div>

              <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                <span className="text-lg font-bold text-forest">
                  {formatCurrency(order.totalAmount)}
                </span>
                <Link to={`/orders/${order._id}`}>
                  <Button variant="secondary" size="sm">
                    Track &amp; Details <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                </Link>
              </div>
            </div>
          </Card>
        ))}
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-forest">My Orders</h1>
          <p className="text-sm text-ink/75">Follow active deliveries and review past orders.</p>
        </div>
        <Link to="/products">
          <Button variant="outline" size="sm">
            Order Again
          </Button>
        </Link>
      </div>

      {state.loading ? (
        <StatusState tone="loading" title="Loading your order history..." />
      ) : state.error ? (
        <StatusState
          tone="error"
          title="Could not load orders"
          description={state.error}
          actionLabel="Retry"
          onAction={loadOrders}
        />
      ) : state.orders.length === 0 ? (
        <Card className="py-12 text-center space-y-4">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-sage text-forest flex items-center justify-center">
            <Package className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-forest">No orders placed yet</h2>
            <p className="text-sm text-ink/70">
              Explore our food and medicine catalogue to place your first delivery.
            </p>
          </div>
          <div>
            <Link to="/products">
              <Button>Browse Catalogue</Button>
            </Link>
          </div>
        </Card>
      ) : (
        <div className="space-y-8">
          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-forest">
              Current Orders ({currentOrders.length})
            </h2>
            {currentOrders.length === 0 ? (
              <StatusState
                tone="empty"
                title="No active deliveries right now"
                description="Your completed orders appear below."
              />
            ) : (
              renderOrderList(currentOrders)
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-forest">
              Previous Orders ({previousOrders.length})
            </h2>
            {previousOrders.length === 0 ? (
              <StatusState
                tone="empty"
                title="No completed orders yet"
                description="Delivered orders will be archived here."
              />
            ) : (
              renderOrderList(previousOrders)
            )}
          </section>
        </div>
      )}
    </div>
  );
}
