import { Badge } from '../ui/Badge.jsx';

const STATUS_CONFIG = {
  PLACED: { label: 'Order Placed', variant: 'sage' },
  ACCEPTED: { label: 'Accepted', variant: 'warning' },
  PICKED_UP: { label: 'Out for Delivery', variant: 'forest' },
  DELIVERED: { label: 'Delivered', variant: 'forest' }
};

export function OrderStatusBadge({ status }) {
  const cfg = STATUS_CONFIG[status] || { label: status || 'Unknown', variant: 'neutral' };
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}
