import { Badge } from '../ui/Badge.jsx';

const PAYMENT_STATUS_META = {
  PAID: { label: 'Paid (Demo)', variant: 'forest' },
  SUCCESS: { label: 'Success (Demo)', variant: 'forest' },
  PENDING: { label: 'Payment Pending', variant: 'warning' },
  FAILED: { label: 'Payment Failed', variant: 'error' },
  REFUNDED: { label: 'Refunded', variant: 'neutral' }
};

export function PaymentStatusBadge({ status, method }) {
  if (status === 'PENDING' && (!method || method === 'COD')) {
    return <Badge variant="warning">COD · Pending</Badge>;
  }
  if (status === 'PAID' && (!method || method === 'COD')) {
    return <Badge variant="forest">COD · Collected</Badge>;
  }
  const cfg = PAYMENT_STATUS_META[status] || { label: status || 'Pending', variant: 'neutral' };
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}
