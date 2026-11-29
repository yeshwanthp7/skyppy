import { useCallback, useEffect } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  ClipboardList,
  Clock,
  CreditCard,
  DollarSign,
  PackageCheck,
  RefreshCw,
  Truck,
  Users
} from 'lucide-react';
import { useAsyncFetch } from '../../hooks/useAsyncFetch.js';
import { fetchAdminDashboard } from '../../services/adminService.js';
import { formatCurrency, formatDateTime } from '../../utils/format.js';
import { OrdersTable } from '../../components/admin/OrdersTable.jsx';
import { StatCard } from '../../components/admin/StatCard.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { StatusState } from '../../components/ui/StatusState.jsx';

const STATUS_LABELS = {
  PLACED: 'Placed',
  ACCEPTED: 'Accepted',
  PICKED_UP: 'Picked Up',
  DELIVERED: 'Delivered'
};

export default function AdminDashboard() {
  const outletCtx = useOutletContext() || {};
  const subscribeAdminEvents = outletCtx.subscribeAdminEvents;

  const fetcher = useCallback(() => fetchAdminDashboard(), []);
  const { loading, error, data, reload } = useAsyncFetch(fetcher);

  useEffect(() => {
    if (!subscribeAdminEvents) return undefined;
    return subscribeAdminEvents(() => {
      reload();
    });
  }, [subscribeAdminEvents, reload]);

  if (loading && !data) {
    return <StatusState tone="loading" title="Loading operations dashboard..." />;
  }

  if (error && !data) {
    return (
      <StatusState
        tone="error"
        title="Could not load dashboard metrics"
        description={error}
        actionLabel="Retry"
        onAction={reload}
      />
    );
  }

  const stats = data?.stats || {};
  const statusDistribution = data?.statusDistribution || [];
  const recentOrders = data?.recentOrders || [];
  const recentActivities = data?.recentActivities || [];
  const maxDistCount = Math.max(1, ...statusDistribution.map((item) => item.count));

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-forest">Operations Overview</h1>
          <p className="text-sm text-ink/70">
            Live MongoDB Atlas metrics across orders, customers, and delivery partners.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={reload}>
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </Button>
      </div>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard
          label="Total Sales"
          value={formatCurrency(stats.totalSales)}
          hint={`${stats.totalOrders || 0} valid orders`}
          icon={DollarSign}
          highlight
        />
        <StatCard
          label="Total Orders"
          value={stats.totalOrders ?? 0}
          hint={`${stats.ordersPlacedToday ?? 0} placed today`}
          icon={ClipboardList}
        />
        <StatCard
          label="Active Deliveries"
          value={stats.activeDeliveries ?? 0}
          hint={`${stats.acceptedOrders ?? 0} accepted · ${stats.pickedUpOrders ?? 0} picked up`}
          icon={Truck}
        />
        <StatCard
          label="Pending Orders"
          value={stats.pendingOrders ?? 0}
          hint="Awaiting acceptance"
          icon={Clock}
        />
        <StatCard
          label="Delivered Orders"
          value={stats.deliveredOrders ?? 0}
          hint={`${stats.completionRate ?? 0}% completion rate`}
          icon={CheckCircle2}
        />
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Placed Today" value={stats.ordersPlacedToday ?? 0} icon={Clock} />
        <StatCard label="Accepted Orders" value={stats.acceptedOrders ?? 0} icon={PackageCheck} />
        <StatCard label="Total Customers" value={stats.totalCustomers ?? 0} icon={Users} />
        <StatCard
          label="Available Riders"
          value={`${stats.availableRiders ?? 0} / ${stats.totalRiders ?? 0}`}
          hint="Ready for dispatch"
          icon={Truck}
        />
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Successful Demo Payments"
          value={formatCurrency(stats.successfulDemoPaymentsTotal ?? 0)}
          hint={`${stats.successfulDemoPaymentsCount ?? 0} simulated online paid`}
          icon={CreditCard}
          highlight
        />
        <StatCard
          label="Pending COD Payments"
          value={formatCurrency(stats.pendingCodPaymentsTotal ?? 0)}
          hint={`${stats.pendingCodPaymentsCount ?? 0} COD awaiting collection`}
          icon={Banknote}
        />
        <StatCard
          label="Failed Demo Payments"
          value={stats.failedDemoPaymentsCount ?? 0}
          hint={`${formatCurrency(stats.failedDemoPaymentsTotal ?? 0)} failed attempts (simulated)`}
          icon={AlertTriangle}
        />
      </section>

      <section className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-forest">Order Status Distribution</h2>
            <span className="text-xs text-ink/60">Completion rate: {stats.completionRate ?? 0}%</span>
          </div>
          {statusDistribution.length === 0 ? (
            <StatusState tone="empty" title="No order distribution data yet" />
          ) : (
            <div className="space-y-3">
              {statusDistribution.map((row) => {
                const widthPct = Math.round((row.count / maxDistCount) * 100);
                return (
                  <div key={row.status} className="space-y-1">
                    <div className="flex justify-between text-xs font-medium">
                      <span className="text-forest">{STATUS_LABELS[row.status] || row.status}</span>
                      <span className="text-ink/75">{row.count}</span>
                    </div>
                    <div className="h-2.5 rounded-full bg-ivory border border-border overflow-hidden">
                      <div
                        className="h-full rounded-full bg-pine transition-all duration-300"
                        style={{ width: `${row.count > 0 ? Math.max(4, widthPct) : 0}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-forest">Recent Delivery Activity</h2>
            <Link to="/admin/activities" className="text-xs font-semibold text-pine hover:text-forest">
              View all
            </Link>
          </div>
          {recentActivities.length === 0 ? (
            <StatusState tone="empty" title="No recorded activity yet" />
          ) : (
            <ul className="space-y-3 text-xs">
              {recentActivities.slice(0, 6).map((act) => (
                <li key={act._id} className="border-b border-border last:border-none pb-2.5 last:pb-0">
                  <p className="font-medium text-forest">{act.description}</p>
                  <p className="text-ink/65">
                    {act.updatedBy?.name || 'System'} · {formatDateTime(act.timestamp)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-forest">Recent Orders</h2>
          <Link to="/admin/orders" className="text-sm font-semibold text-pine hover:text-forest">
            Manage all orders
          </Link>
        </div>

        {recentOrders.length === 0 ? (
          <StatusState
            tone="empty"
            title="No orders in the system yet"
            description="Orders placed by customers will appear here immediately."
          />
        ) : (
          <OrdersTable orders={recentOrders} />
        )}
      </section>
    </div>
  );
}
