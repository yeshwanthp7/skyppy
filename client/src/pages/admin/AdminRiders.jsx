import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Phone, Search, Truck } from 'lucide-react';
import { useAsyncFetch } from '../../hooks/useAsyncFetch.js';
import { fetchAdminRiderById, fetchAdminRiders } from '../../services/adminService.js';
import { formatDateTime } from '../../utils/format.js';
import { OrderStatusBadge } from '../../components/common/OrderStatusBadge.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { StatusState } from '../../components/ui/StatusState.jsx';

export default function AdminRiders() {
  const [searchDraft, setSearchDraft] = useState('');
  const [search, setSearch] = useState('');
  const [availability, setAvailability] = useState('ALL');
  const [detailState, setDetailState] = useState({ loading: false, error: '', data: null });

  const fetcher = useCallback(
    () => fetchAdminRiders({ search, availability }),
    [search, availability]
  );
  const { loading, error, data, reload } = useAsyncFetch(fetcher);
  const riders = data?.riders || [];

  async function inspectRider(riderId) {
    setDetailState({ loading: true, error: '', data: null });
    try {
      const result = await fetchAdminRiderById(riderId);
      setDetailState({ loading: false, error: '', data: result });
    } catch (err) {
      setDetailState({ loading: false, error: err.message || 'Failed to load rider details', data: null });
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-forest">Rider Management</h1>
        <p className="text-sm text-ink/70">
          Monitor delivery partner availability, active assignments, and latest reported locations.
        </p>
      </div>

      <Card padding="p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row gap-3 justify-between">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSearch(searchDraft.trim());
            }}
            className="flex flex-1 max-w-md gap-2"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-ink/50 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="Search riders"
                value={searchDraft}
                onChange={(e) => setSearchDraft(e.target.value)}
                placeholder="Search rider name, email, or phone..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-ivory border border-border rounded-xl focus:outline-none focus:border-pine"
              />
            </div>
            <Button type="submit" variant="secondary" size="sm">
              Search
            </Button>
          </form>

          <select
            aria-label="Filter rider availability"
            value={availability}
            onChange={(e) => setAvailability(e.target.value)}
            className="bg-ivory border border-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-pine"
          >
            <option value="ALL">All Riders</option>
            <option value="true">Available Only</option>
            <option value="false">Unavailable Only</option>
          </select>
        </div>
      </Card>

      {loading && !data ? (
        <StatusState tone="loading" title="Loading riders..." />
      ) : error ? (
        <StatusState
          tone="error"
          title="Could not load riders"
          description={error}
          actionLabel="Retry"
          onAction={reload}
        />
      ) : riders.length === 0 ? (
        <StatusState tone="empty" title="No riders found" description="Adjust your search or filter." />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {riders.map((rider) => {
            const hasCoords =
              typeof rider.currentLocation?.lat === 'number' &&
              typeof rider.currentLocation?.lng === 'number';
            return (
              <Card key={rider._id} className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="h-10 w-10 rounded-xl bg-sage text-forest flex items-center justify-center shrink-0">
                      <Truck className="w-5 h-5" />
                    </span>
                    <div>
                      <h2 className="font-semibold text-forest">{rider.user?.name}</h2>
                      <p className="text-xs text-ink/65">{rider.user?.email}</p>
                    </div>
                  </div>
                  <Badge variant={rider.availability ? 'sage' : 'error'}>
                    {rider.availability ? 'Available' : 'Unavailable'}
                  </Badge>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs bg-ivory border border-border rounded-xl p-3">
                  <div>
                    <p className="text-ink/60">Contact</p>
                    <p className="font-medium text-forest flex items-center gap-1 mt-0.5">
                      <Phone className="w-3 h-3 text-pine" /> {rider.user?.phone}
                    </p>
                  </div>
                  <div>
                    <p className="text-ink/60">Active Deliveries</p>
                    <p className="font-semibold text-forest mt-0.5">{rider.activeDeliveriesCount}</p>
                  </div>
                  <div>
                    <p className="text-ink/60">Current Assignment</p>
                    {rider.currentAssignment ? (
                      <Link
                        to={`/admin/orders/${rider.currentAssignment._id}`}
                        className="font-mono font-semibold text-pine hover:text-forest underline mt-0.5 inline-block"
                      >
                        #{rider.currentAssignment._id.slice(-8).toUpperCase()}
                      </Link>
                    ) : (
                      <p className="text-ink/65 mt-0.5">None</p>
                    )}
                  </div>
                  <div>
                    <p className="text-ink/60">Last Location Update</p>
                    <p className="text-ink/80 mt-0.5">
                      {rider.lastLocationUpdate ? formatDateTime(rider.lastLocationUpdate) : 'Not reported'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-ink/75 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-pine" />
                    {hasCoords
                      ? `${rider.currentLocation.lat.toFixed(4)}, ${rider.currentLocation.lng.toFixed(4)}`
                      : 'Location coordinates unavailable'}
                  </span>
                  <Button variant="outline" size="sm" onClick={() => inspectRider(rider._id)}>
                    View Details
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {detailState.loading ? <StatusState tone="loading" title="Loading rider profile..." /> : null}
      {detailState.error ? <StatusState tone="error" title="Error" description={detailState.error} /> : null}
      {detailState.data ? (
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-forest">
              Rider History · {detailState.data.rider?.user?.name}
            </h2>
            <Button variant="ghost" size="sm" onClick={() => setDetailState({ loading: false, error: '', data: null })}>
              Close
            </Button>
          </div>
          {detailState.data.assignedOrders?.length === 0 ? (
            <StatusState tone="empty" title="No orders assigned to this rider yet" />
          ) : (
            <ul className="divide-y divide-border text-sm">
              {detailState.data.assignedOrders.map((ord) => (
                <li key={ord._id} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <Link
                      to={`/admin/orders/${ord._id}`}
                      className="font-mono font-semibold text-forest hover:text-pine underline"
                    >
                      #{ord._id.slice(-8).toUpperCase()}
                    </Link>
                    <span className="text-xs text-ink/65 ml-2">
                      {ord.customer?.name} · {formatDateTime(ord.createdAt)}
                    </span>
                  </div>
                  <OrderStatusBadge status={ord.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : null}
    </div>
  );
}
