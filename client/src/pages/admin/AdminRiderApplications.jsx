import { useCallback, useState } from 'react';
import { CheckCircle2, UserCheck, XCircle } from 'lucide-react';
import { useAsyncFetch } from '../../hooks/useAsyncFetch.js';
import {
  approveRiderApplication,
  fetchRiderApplications,
  rejectRiderApplication
} from '../../services/adminService.js';
import { formatDateTime } from '../../utils/format.js';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { StatusState } from '../../components/ui/StatusState.jsx';

const STATUS_BADGE = {
  PENDING: 'warning',
  APPROVED: 'sage',
  REJECTED: 'error'
};

export default function AdminRiderApplications() {
  const [statusFilter, setStatusFilter] = useState('PENDING');
  const [busyId, setBusyId] = useState(null);
  const [reasonById, setReasonById] = useState({});
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const fetcher = useCallback(
    () => fetchRiderApplications({ status: statusFilter }),
    [statusFilter]
  );
  const { loading, error, data, reload } = useAsyncFetch(fetcher);
  const applications = data?.applications || [];

  async function handleApprove(app) {
    setBusyId(app._id);
    setFeedback({ type: '', text: '' });
    try {
      await approveRiderApplication(app._id);
      setFeedback({
        type: 'success',
        text: `Approved ${app.name}. Active RIDER account and profile created.`
      });
      await reload();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Approval failed' });
    } finally {
      setBusyId(null);
    }
  }

  async function handleReject(app) {
    setBusyId(app._id);
    setFeedback({ type: '', text: '' });
    try {
      await rejectRiderApplication(app._id, reasonById[app._id] || '');
      setFeedback({ type: 'success', text: `Rejected application for ${app.name}.` });
      await reload();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Rejection failed' });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-forest">Rider Applications</h1>
          <p className="text-sm text-ink/70">
            Review delivery partner applications, approve eligible riders, and inspect review history.
          </p>
        </div>

        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Application status filters">
          {['PENDING', 'APPROVED', 'REJECTED', 'ALL'].map((status) => (
            <button
              key={status}
              type="button"
              role="tab"
              aria-selected={statusFilter === status}
              onClick={() => setStatusFilter(status)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                statusFilter === status
                  ? 'bg-forest text-white'
                  : 'bg-surface text-ink border border-border hover:bg-sage/50'
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {feedback.text ? (
        <StatusState
          tone={feedback.type === 'error' ? 'error' : 'success'}
          title={feedback.type === 'error' ? 'Action failed' : 'Application updated'}
          description={feedback.text}
        />
      ) : null}

      {loading && !data ? (
        <StatusState tone="loading" title="Loading rider applications..." />
      ) : error ? (
        <StatusState
          tone="error"
          title="Could not load applications"
          description={error}
          actionLabel="Retry"
          onAction={reload}
        />
      ) : applications.length === 0 ? (
        <StatusState
          tone="empty"
          title={`No ${statusFilter === 'ALL' ? '' : statusFilter.toLowerCase() + ' '}rider applications`}
          description="New delivery partner applications submitted on /rider/register will appear here."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {applications.map((app) => (
            <Card key={app._id} className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="h-10 w-10 rounded-xl bg-sage text-forest flex items-center justify-center shrink-0">
                    <UserCheck className="w-5 h-5" />
                  </span>
                  <div>
                    <h2 className="font-semibold text-forest">{app.name}</h2>
                    <p className="text-xs text-ink/70">{app.email}</p>
                  </div>
                </div>
                <Badge variant={STATUS_BADGE[app.status] || 'neutral'}>{app.status}</Badge>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs bg-ivory border border-border rounded-xl p-3">
                <div>
                  <p className="text-ink/60">Phone</p>
                  <p className="font-medium text-forest">{app.phone}</p>
                </div>
                <div>
                  <p className="text-ink/60">Vehicle</p>
                  <p className="font-medium text-forest">
                    {app.vehicleType}
                    {app.vehicleRegistrationNumber ? ` · ${app.vehicleRegistrationNumber}` : ''}
                  </p>
                </div>
                <div className="col-span-2">
                  <p className="text-ink/60">Address</p>
                  <p className="font-medium text-forest">
                    {app.address}, {app.city}
                  </p>
                </div>
                <div>
                  <p className="text-ink/60">Submitted</p>
                  <p className="text-ink/80">{formatDateTime(app.createdAt)}</p>
                </div>
                {app.reviewedAt ? (
                  <div>
                    <p className="text-ink/60">Reviewed</p>
                    <p className="text-ink/80">
                      {formatDateTime(app.reviewedAt)}
                      {app.reviewedBy?.name ? ` by ${app.reviewedBy.name}` : ''}
                    </p>
                  </div>
                ) : null}
              </div>

              {app.rejectionReason ? (
                <p className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  Rejection reason: {app.rejectionReason}
                </p>
              ) : null}

              {app.status === 'PENDING' ? (
                <div className="space-y-3 pt-1">
                  <input
                    type="text"
                    aria-label={`Rejection reason for ${app.name}`}
                    value={reasonById[app._id] || ''}
                    onChange={(e) =>
                      setReasonById((prev) => ({ ...prev, [app._id]: e.target.value }))
                    }
                    placeholder="Optional rejection note..."
                    className="w-full px-3 py-2 text-xs bg-ivory border border-border rounded-xl focus:outline-none focus:border-pine"
                  />
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      className="flex-1"
                      disabled={busyId === app._id}
                      onClick={() => handleApprove(app)}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {busyId === app._id ? 'Processing...' : 'Approve'}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1"
                      disabled={busyId === app._id}
                      onClick={() => handleReject(app)}
                    >
                      <XCircle className="w-4 h-4 text-red-700" />
                      Reject
                    </Button>
                  </div>
                </div>
              ) : null}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
