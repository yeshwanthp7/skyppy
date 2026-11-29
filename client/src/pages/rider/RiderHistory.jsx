import { useCallback, useState } from 'react';
import { Search } from 'lucide-react';
import { useAsyncFetch } from '../../hooks/useAsyncFetch.js';
import { fetchRiderHistory } from '../../services/riderService.js';
import { formatCurrency, formatDateTime } from '../../utils/format.js';
import { OrderStatusBadge } from '../../components/common/OrderStatusBadge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { StatusState } from '../../components/ui/StatusState.jsx';

export default function RiderHistory() {
  const [status, setStatus] = useState('DELIVERED');
  const [searchDraft, setSearchDraft] = useState('');
  const [search, setSearch] = useState('');

  const fetcher = useCallback(() => fetchRiderHistory({ status, search }), [status, search]);
  const { loading, error, data, reload } = useAsyncFetch(fetcher);
  const orders = data?.orders || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-forest">Delivery History</h1>
        <p className="text-sm text-ink/70">Review your completed deliveries and durations.</p>
      </div>

      <Card padding="p-4">
        <div className="flex flex-col sm:flex-row gap-3 justify-between">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSearch(searchDraft.trim());
            }}
            className="flex flex-1 gap-2"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-ink/50 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="Search delivery history"
                value={searchDraft}
                onChange={(e) => setSearchDraft(e.target.value)}
                placeholder="Search order ID, street, or customer..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-ivory border border-border rounded-xl focus:outline-none focus:border-pine"
              />
            </div>
            <Button type="submit" variant="secondary" size="sm">
              Search
            </Button>
          </form>

          <select
            aria-label="Filter history status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="bg-ivory border border-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-pine"
          >
            <option value="DELIVERED">Completed (DELIVERED)</option>
            <option value="ALL">All Assigned Orders</option>
          </select>
        </div>
      </Card>

      {loading && !data ? (
        <StatusState tone="loading" title="Loading delivery history..." />
      ) : error ? (
        <StatusState tone="error" title="Error" description={error} actionLabel="Retry" onAction={reload} />
      ) : orders.length === 0 ? (
        <StatusState tone="empty" title="No delivery history found" />
      ) : (
        <div className="space-y-3">
          {orders.map((ord) => (
            <Card key={ord._id} padding="p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-forest">
                      #{ord._id.slice(-8).toUpperCase()}
                    </span>
                    <OrderStatusBadge status={ord.status} />
                  </div>
                  <p className="text-sm text-ink/80">
                    {ord.deliveryAddress?.street}, {ord.deliveryAddress?.city}
                  </p>
                  <p className="text-xs text-ink/65">
                    Updated: {formatDateTime(ord.updatedAt)}
                    {ord.durationMinutes ? ` · Duration: ~${ord.durationMinutes} min` : ''}
                  </p>
                </div>
                <span className="font-bold text-forest">{formatCurrency(ord.totalAmount)}</span>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
