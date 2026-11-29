import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { useAsyncFetch } from '../../hooks/useAsyncFetch.js';
import {
  acceptRiderAssignment,
  fetchRiderAssignments,
  rejectRiderAssignment
} from '../../services/riderService.js';
import { AssignmentCard } from '../../components/rider/AssignmentCard.jsx';
import { StatusState } from '../../components/ui/StatusState.jsx';

export default function RiderAssignments() {
  const navigate = useNavigate();
  const outletCtx = useOutletContext() || {};
  const subscribeRiderEvents = outletCtx.subscribeRiderEvents;

  const fetcher = useCallback(() => fetchRiderAssignments(), []);
  const { loading, error, data, reload } = useAsyncFetch(fetcher);
  const [busyId, setBusyId] = useState(null);
  const [actionMsg, setActionMsg] = useState({ type: '', text: '' });

  useEffect(() => {
    if (!subscribeRiderEvents) return undefined;
    return subscribeRiderEvents(() => {
      reload();
    });
  }, [subscribeRiderEvents, reload]);

  async function handleAccept(orderId) {
    setBusyId(orderId);
    setActionMsg({ type: '', text: '' });
    try {
      await acceptRiderAssignment(orderId);
      navigate(`/rider/assignments/${orderId}`);
    } catch (err) {
      setActionMsg({ type: 'error', text: err.message || 'Could not accept assignment' });
      await reload();
    } finally {
      setBusyId(null);
    }
  }

  async function handleReject(orderId) {
    setBusyId(orderId);
    setActionMsg({ type: '', text: '' });
    try {
      await rejectRiderAssignment(orderId);
      setActionMsg({ type: 'success', text: 'Assignment declined.' });
      await reload();
    } catch (err) {
      setActionMsg({ type: 'error', text: err.message || 'Could not reject assignment' });
    } finally {
      setBusyId(null);
    }
  }

  if (loading && !data) {
    return <StatusState tone="loading" title="Loading delivery assignments..." />;
  }

  if (error && !data) {
    return (
      <StatusState
        tone="error"
        title="Could not load assignments"
        description={error}
        actionLabel="Retry"
        onAction={reload}
      />
    );
  }

  const assignedOrders = data?.assignedOrders || [];
  const openRequests = data?.openRequests || [];
  const isAvailable = Boolean(data?.availability);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-forest">Delivery Requests</h1>
        <p className="text-sm text-ink/70">
          Manage assigned orders and accept eligible open deliveries.
        </p>
      </div>

      {actionMsg.text ? (
        <StatusState
          tone={actionMsg.type === 'error' ? 'error' : 'success'}
          title={actionMsg.type === 'error' ? 'Action rejected' : 'Updated'}
          description={actionMsg.text}
        />
      ) : null}

      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-forest">
          Assigned to You ({assignedOrders.length})
        </h2>
        {assignedOrders.length === 0 ? (
          <StatusState tone="empty" title="No orders currently assigned to you" />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {assignedOrders.map((order) => (
              <AssignmentCard
                key={order._id}
                order={order}
                isAssignedToMe
                canAcceptNew={isAvailable}
                busy={busyId === order._id}
                onAccept={handleAccept}
                onReject={handleReject}
              />
            ))}
          </div>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-forest">
          Open Eligible Requests ({openRequests.length})
        </h2>
        {!isAvailable ? (
          <StatusState
            tone="empty"
            title="You are currently offline"
            description="Toggle your status to Online on the Home tab to receive open delivery requests."
          />
        ) : openRequests.length === 0 ? (
          <StatusState tone="empty" title="No open delivery requests right now" />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {openRequests.map((order) => (
              <AssignmentCard
                key={order._id}
                order={order}
                isAssignedToMe={false}
                canAcceptNew={isAvailable}
                busy={busyId === order._id}
                onAccept={handleAccept}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
