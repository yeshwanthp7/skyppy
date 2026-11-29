import { useCallback, useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { useAsyncFetch } from '../../hooks/useAsyncFetch.js';
import { fetchAdminActivities } from '../../services/adminService.js';
import { formatDateTime } from '../../utils/format.js';
import { OrderStatusBadge } from '../../components/common/OrderStatusBadge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { StatusState } from '../../components/ui/StatusState.jsx';

export default function AdminActivities() {
  const outletCtx = useOutletContext() || {};
  const subscribeAdminEvents = outletCtx.subscribeAdminEvents;

  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('ALL');

  const fetcher = useCallback(
    () => fetchAdminActivities({ page, limit: 15, status }),
    [page, status]
  );
  const { loading, error, data, reload } = useAsyncFetch(fetcher);

  useEffect(() => {
    if (!subscribeAdminEvents) return undefined;
    return subscribeAdminEvents(() => {
      reload();
    });
  }, [subscribeAdminEvents, reload]);

  const activities = data?.activities || [];
  const pagination = data?.pagination || { page: 1, totalPages: 1, total: 0 };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-forest">Activity Audit Log</h1>
          <p className="text-sm text-ink/70">
            Chronological trail of order placements, rider assignments, and status transitions.
          </p>
        </div>

        <select
          aria-label="Filter activities by status"
          value={status}
          onChange={(e) => {
            setPage(1);
            setStatus(e.target.value);
          }}
          className="bg-surface border border-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-pine"
        >
          <option value="ALL">All Statuses</option>
          <option value="PLACED">PLACED</option>
          <option value="ACCEPTED">ACCEPTED</option>
          <option value="PICKED_UP">PICKED_UP</option>
          <option value="DELIVERED">DELIVERED</option>
        </select>
      </div>

      {loading && !data ? (
        <StatusState tone="loading" title="Loading activity log..." />
      ) : error ? (
        <StatusState tone="error" title="Could not load activity log" description={error} actionLabel="Retry" onAction={reload} />
      ) : activities.length === 0 ? (
        <StatusState tone="empty" title="No activity records yet" />
      ) : (
        <Card padding="p-0" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-border bg-ivory/70 text-xs uppercase tracking-wider text-ink/65">
                  <th className="py-3.5 px-4 font-semibold">Timestamp</th>
                  <th className="py-3.5 px-4 font-semibold">Order ID</th>
                  <th className="py-3.5 px-4 font-semibold">Actor</th>
                  <th className="py-3.5 px-4 font-semibold">Status</th>
                  <th className="py-3.5 px-4 font-semibold">Description</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {activities.map((entry) => (
                  <tr key={entry._id} className="hover:bg-ivory/50">
                    <td className="py-3 px-4 text-xs text-ink/75 whitespace-nowrap">
                      {formatDateTime(entry.timestamp)}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs whitespace-nowrap">
                      {entry.order?._id ? (
                        <Link
                          to={`/admin/orders/${entry.order._id}`}
                          className="font-semibold text-forest hover:text-pine underline"
                        >
                          #{entry.order._id.slice(-8).toUpperCase()}
                        </Link>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <span className="font-medium text-forest">{entry.updatedBy?.name || 'System'}</span>
                      {entry.updatedBy?.role ? (
                        <span className="text-ink/60 ml-1">({entry.updatedBy.role})</span>
                      ) : null}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <OrderStatusBadge status={entry.newStatus} />
                    </td>
                    <td className="py-3 px-4 text-ink/85">{entry.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-border flex items-center justify-between text-xs text-ink/70">
            <span>
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} entries)
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
