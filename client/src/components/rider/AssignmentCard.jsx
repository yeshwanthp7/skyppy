import { Link } from 'react-router-dom';
import { MapPin, Navigation } from 'lucide-react';
import { getRiderPaymentLabel } from '../../services/paymentService.js';
import { formatCurrency, formatDateTime } from '../../utils/format.js';
import { OrderStatusBadge } from '../common/OrderStatusBadge.jsx';
import { Badge } from '../ui/Badge.jsx';
import { Button } from '../ui/Button.jsx';
import { Card } from '../ui/Card.jsx';

export function AssignmentCard({
  order,
  isAssignedToMe,
  canAcceptNew = true,
  busy = false,
  onAccept,
  onReject
}) {
  return (
    <Card padding="p-5" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="font-mono text-sm font-bold text-forest">
            #{order._id.slice(-8).toUpperCase()}
          </span>
          <p className="text-xs text-ink/60">Assigned / Placed: {formatDateTime(order.createdAt)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={order.paymentMethod !== 'COD' && order.paymentStatus === 'PAID' ? 'sage' : 'warning'}>
            {getRiderPaymentLabel(order)}
          </Badge>
          <OrderStatusBadge status={order.status} />
        </div>
      </div>

      <div className="space-y-2 text-sm">
        <p className="font-medium text-forest flex items-start gap-1.5">
          <MapPin className="w-4 h-4 text-pine shrink-0 mt-0.5" />
          <span>
            {order.deliveryAddress?.street}, {order.deliveryAddress?.city}{' '}
            {order.deliveryAddress?.postalCode}
          </span>
        </p>
        <p className="text-xs text-ink/75">
          Items: {order.items.map((item) => `${item.name} × ${item.quantity}`).join(', ')} ·{' '}
          <strong className="text-forest">{formatCurrency(order.totalAmount)}</strong>
        </p>
        {order.deliveryAddress?.instructions ? (
          <p className="text-xs bg-ivory border border-border rounded-lg px-3 py-2 text-ink/80">
            Note: {order.deliveryAddress.instructions}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-2.5 pt-1">
        {order.status === 'PLACED' ? (
          <>
            <Button
              size="md"
              className="flex-1 min-w-[140px]"
              disabled={busy || !canAcceptNew}
              onClick={() => onAccept(order._id)}
            >
              {busy ? 'Processing...' : 'Accept Assignment'}
            </Button>
            {isAssignedToMe && onReject ? (
              <Button
                size="md"
                variant="outline"
                disabled={busy}
                onClick={() => onReject(order._id)}
              >
                Reject
              </Button>
            ) : null}
          </>
        ) : (
          <Link to={`/rider/assignments/${order._id}`} className="flex-1">
            <Button size="md" className="w-full">
              <Navigation className="w-4 h-4" /> Open Active Delivery
            </Button>
          </Link>
        )}

        <Link to={`/rider/assignments/${order._id}`}>
          <Button size="md" variant="ghost">
            Details
          </Button>
        </Link>
      </div>
    </Card>
  );
}
