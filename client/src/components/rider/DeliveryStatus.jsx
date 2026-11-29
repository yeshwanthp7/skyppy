import { CheckCircle2, PackageCheck, Truck } from 'lucide-react';
import { OrderStatusBadge } from '../common/OrderStatusBadge.jsx';
import { Button } from '../ui/Button.jsx';
import { Card } from '../ui/Card.jsx';

export function DeliveryStatus({
  status,
  busy,
  onAccept,
  onPickup,
  onDeliver
}) {
  return (
    <Card padding="p-5" className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-forest">Delivery Workflow</h2>
        <OrderStatusBadge status={status} />
      </div>

      {status === 'PLACED' ? (
        <Button size="lg" className="w-full" disabled={busy} onClick={onAccept}>
          <CheckCircle2 className="w-5 h-5" />
          {busy ? 'Accepting...' : '1. Accept Assignment'}
        </Button>
      ) : null}

      {status === 'ACCEPTED' ? (
        <Button size="lg" className="w-full" disabled={busy} onClick={onPickup}>
          <PackageCheck className="w-5 h-5" />
          {busy ? 'Confirming pickup...' : '2. Confirm Pickup'}
        </Button>
      ) : null}

      {status === 'PICKED_UP' ? (
        <Button size="lg" className="w-full" disabled={busy} onClick={onDeliver}>
          <Truck className="w-5 h-5" />
          {busy ? 'Completing delivery...' : '3. Complete Delivery'}
        </Button>
      ) : null}

      {status === 'DELIVERED' ? (
        <div className="rounded-xl bg-sage/50 border border-pine/30 p-3 text-sm font-medium text-forest text-center">
          Delivery completed. Location sharing has been stopped automatically.
        </div>
      ) : null}
    </Card>
  );
}
