import { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Search } from 'lucide-react';
import { useAsyncFetch } from '../../hooks/useAsyncFetch.js';
import { fetchAdminOrders } from '../../services/adminService.js';
import { OrdersTable } from '../../components/admin/OrdersTable.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { StatusState } from '../../components/ui/StatusState.jsx';

const STATUS_OPTIONS = ['ALL', 'PLACED', 'ACCEPTED', 'PICKED_UP', 'DELIVERED'];

export default function AdminOrders() {
  const outletCtx = useOutletContext() || {};
  const subscribeAdminEvents = outletCtx.subscribeAdminEvents;

  const [filters, setFilters] = useState({
    page: 1,
    status: 'ALL',
    search: '',
    date: '',
    sort: 'newest'
  });
  const [searchDraft, setSearchDraft] = useState('');

  const fetcher = useCallback(
    () =>
      fetchAdminOrders({
        page: filters.page,
        limit: 10,
        status: filters.status,
        search: filters.search,
        date: filters.date,
        sort: filters.sort
      }),
    [filters]
  );

  const { loading, error, data, reload } = useAsyncFetch(fetcher);

  useEffect(() => {
    if (!subscribeAdminEvents) return undefined;
    return subscribeAdminEvents(() => {
      reload();
    });
  }, [subscribeAdminEvents, reload]);

  const orders = data?.orders || [];
  const pagination = data?.pagination || { page: 1, totalPages: 1, total: 0 };

  function handleSearchSubmit(e) {
    e.preventDefault();
    setFilters((prev) => ({ ...prev, page: 1, search: searchDraft.trim() }));
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-forest">Order Management</h1>
        <p className="text-sm text-ink/70">
          Search, filter, assign delivery partners, and manage order lifecycle stages.
        </p>
      </div>

      <Card padding="p-4 sm:p-5" className="space-y-4">
        <div className="flex flex-col lg:flex-row gap-3 justify-between">
          <form onSubmit={handleSearchSubmit} className="flex flex-1 max-w-md gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-ink/50 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="Search orders by ID or customer"
                value={searchDraft}
                onChange={(e) => setSearchDraft(e.target.value)}
                placeholder="Search order ID, customer name, or email..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-ivory border border-border rounded-xl focus:outline-none focus:border-pine"
              />
            </div>
            <Button type="submit" variant="secondary" size="sm">
              Search
            </Button>
          </form>

          <div className="flex flex-wrap items-center gap-3 text-sm">
            <select
              aria-label="Filter by status"
              value={filters.status}
              onChange={(e) => setFilters((p) => ({ ...p, page: 1, status: e.target.value }))}
              className="bg-ivory border border-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-pine"
            >
              {STATUS_OPTIONS.map((status) => (
                <option key={status} value={status}>
                  {status === 'ALL' ? 'All Statuses' : status}
                </option>
              ))}
            </select>

            <input
              type="date"
              aria-label="Filter by order date"
              value={filters.date}
              onChange={(e) => setFilters((p) => ({ ...p, page: 1, date: e.target.value }))}
              className="bg-ivory border border-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-pine"
            />

            <select
              aria-label="Sort by order date"
              value={filters.sort}
              onChange={(e) => setFilters((p) => ({ ...p, page: 1, sort: e.target.value }))}
              className="bg-ivory border border-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-pine"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </select>

            {filters.status !== 'ALL' || filters.search || filters.date ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearchDraft('');
                  setFilters({ page: 1, status: 'ALL', search: '', date: '', sort: 'newest' });
                }}
              >
                Reset
              </Button>
            ) : null}
          </div>
        </div>
      </Card>

      {loading && !data ? (
        <StatusState tone="loading" title="Loading orders..." />
      ) : error ? (
        <StatusState
          tone="error"
          title="Could not load orders"
          description={error}
          actionLabel="Retry"
          onAction={reload}
        />
      ) : orders.length === 0 ? (
        <StatusState
          tone="empty"
          title="No orders match your filters"
          description="Try clearing search or date filters."
        />
      ) : (
        <>
          <OrdersTable orders={orders} />
          <div className="flex items-center justify-between text-sm text-ink/75">
            <span>
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={pagination.page <= 1}
                onClick={() => setFilters((p) => ({ ...p, page: Math.max(1, p.page - 1) }))}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => setFilters((p) => ({ ...p, page: p.page + 1 }))}
              >
                Next
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
