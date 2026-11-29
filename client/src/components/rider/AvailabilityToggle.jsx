import { Power } from 'lucide-react';
import { Badge } from '../ui/Badge.jsx';
import { Button } from '../ui/Button.jsx';
import { Card } from '../ui/Card.jsx';

export function AvailabilityToggle({ availability, loading, onToggle }) {
  return (
    <Card padding="p-5" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="space-y-1">
        <div className="flex items-center gap-2.5">
          <span className="font-semibold text-forest">Delivery Status</span>
          <Badge variant={availability ? 'sage' : 'neutral'}>
            {availability ? 'Online · Available' : 'Offline'}
          </Badge>
        </div>
        <p className="text-xs sm:text-sm text-ink/75">
          {availability
            ? 'You are eligible for new order requests. Toggle offline anytime after completing active stops.'
            : 'New order requests are paused. Existing active deliveries remain preserved.'}
        </p>
      </div>

      <Button
        size="lg"
        variant={availability ? 'outline' : 'primary'}
        disabled={loading}
        onClick={() => onToggle(!availability)}
        className="w-full sm:w-auto shrink-0"
      >
        <Power className="w-4 h-4" />
        {loading ? 'Updating...' : availability ? 'Go Offline' : 'Go Online'}
      </Button>
    </Card>
  );
}
