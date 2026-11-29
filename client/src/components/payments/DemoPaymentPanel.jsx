import { useState } from 'react';
import { Banknote, CheckCircle2, CreditCard, ShieldAlert, Smartphone, XCircle } from 'lucide-react';
import {
  CARD_DEMO_OPTIONS,
  DEMO_PAYMENT_BANNER_TEXT,
  UPI_DEMO_OPTIONS,
  formatPaymentMethodLabel,
  processDemoPayment
} from '../../services/paymentService.js';
import { formatCurrency, formatDateTime } from '../../utils/format.js';
import { Button } from '../ui/Button.jsx';
import { Card } from '../ui/Card.jsx';
import { StatusState } from '../ui/StatusState.jsx';

const METHOD_TABS = [
  { id: 'UPI_DEMO', label: 'UPI Demo', icon: Smartphone, desc: 'Google Pay, PhonePe & Paytm simulator' },
  { id: 'CARD_DEMO', label: 'Card Demo', icon: CreditCard, desc: 'Debit / Credit demo simulator' },
  { id: 'COD', label: 'Cash on Delivery', icon: Banknote, desc: 'Pay in cash when order arrives' }
];

export function DemoPaymentMethodSelector({
  method,
  subMethod,
  onSelectMethod,
  onSelectSubMethod,
  disabled = false
}) {
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-950 flex items-center gap-2">
        <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
        <span>{DEMO_PAYMENT_BANNER_TEXT}</span>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {METHOD_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = method === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              disabled={disabled}
              onClick={() => {
                onSelectMethod(tab.id);
                if (tab.id === 'UPI_DEMO') onSelectSubMethod('GOOGLE_PAY');
                else if (tab.id === 'CARD_DEMO') onSelectSubMethod('DEBIT_CARD');
                else onSelectSubMethod('CASH_ON_DELIVERY');
              }}
              className={`text-left rounded-xl border p-3.5 transition ${
                active
                  ? 'border-forest bg-sage/35 ring-1 ring-forest'
                  : 'border-border bg-ivory/60 hover:bg-ivory'
              }`}
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-forest">
                <Icon className="w-4 h-4 text-pine" />
                <span>{tab.label}</span>
              </div>
              <p className="text-xs text-ink/70 mt-1">{tab.desc}</p>
            </button>
          );
        })}
      </div>

      {method === 'UPI_DEMO' ? (
        <div className="rounded-xl border border-border bg-ivory/70 p-3.5 space-y-2.5">
          <p className="text-xs font-semibold text-forest uppercase tracking-wide">
            Choose Demo UPI App
          </p>
          <div className="flex flex-wrap gap-2">
            {UPI_DEMO_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={disabled}
                onClick={() => onSelectSubMethod(opt.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition ${
                  subMethod === opt.id
                    ? 'bg-forest text-white border-forest'
                    : 'bg-white text-forest border-border hover:bg-sage/30'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {method === 'CARD_DEMO' ? (
        <div className="rounded-xl border border-border bg-ivory/70 p-3.5 space-y-2.5">
          <p className="text-xs font-semibold text-forest uppercase tracking-wide">
            Choose Simulated Card Type
          </p>
          <div className="flex flex-wrap gap-2">
            {CARD_DEMO_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={disabled}
                onClick={() => onSelectSubMethod(opt.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition ${
                  subMethod === opt.id
                    ? 'bg-forest text-white border-forest'
                    : 'bg-white text-forest border-border hover:bg-sage/30'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <p className="text-xs text-ink/70">
            Simulated card demo only: real card numbers, CVV codes, and expiry dates are never
            collected or stored.
          </p>
        </div>
      ) : null}

      {method === 'COD' ? (
        <div className="rounded-xl border border-border bg-ivory/70 p-3.5 text-xs text-ink/80">
          Cash on Delivery selected. Order payment status remains <strong>Pending</strong> until
          collected by your delivery partner.
        </div>
      ) : null}
    </div>
  );
}

export function DemoPaymentSimulator({
  order,
  initialMethod = 'UPI_DEMO',
  initialSubMethod = 'GOOGLE_PAY',
  onCompleted,
  onOrderUpdated
}) {
  const [method, setMethod] = useState(
    initialMethod && initialMethod !== 'COD' ? initialMethod : 'UPI_DEMO'
  );
  const [subMethod, setSubMethod] = useState(initialSubMethod || 'GOOGLE_PAY');
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const [lastAttempt, setLastAttempt] = useState(null);

  async function runSimulation(targetMethod, outcome) {
    if (!order?._id) return;
    setProcessing(true);
    setError('');
    try {
      // Brief processing indicator so customer sees realistic gateway feedback
      await new Promise((resolve) => setTimeout(resolve, 250));
      const idempotencyKey =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? `sim-${order._id}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`
          : `sim-${order._id}-${Date.now()}`;
      const result = await processDemoPayment({
        orderId: order._id,
        method: targetMethod,
        subMethod: targetMethod === 'COD' ? 'CASH_ON_DELIVERY' : subMethod,
        ...(targetMethod !== 'COD' ? { outcome } : {}),
        idempotencyKey
      });
      setLastAttempt(result.payment);
      onOrderUpdated?.(result.order, result.payment);
      if (result.payment?.status === 'SUCCESS' || result.order?.paymentMethod === 'COD') {
        onCompleted?.(result.order, result.payment);
      }
    } catch (err) {
      setError(err.message || 'Simulated payment request failed.');
    } finally {
      setProcessing(false);
    }
  }

  return (
    <Card className="space-y-5 border-pine/40">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-pine">
            Skyppy Demo Payment Gateway
          </p>
          <h2 className="text-xl font-bold text-forest mt-0.5">
            Pay {formatCurrency(order.totalAmount)}
          </h2>
          <p className="text-xs text-ink/70 mt-0.5">
            Order #{String(order._id).slice(-8).toUpperCase()}
          </p>
        </div>
        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-900 border border-amber-200">
          Simulated Environment
        </span>
      </div>

      <DemoPaymentMethodSelector
        method={method}
        subMethod={subMethod}
        onSelectMethod={setMethod}
        onSelectSubMethod={setSubMethod}
        disabled={processing}
      />

      {error ? <StatusState tone="error" title="Payment Error" description={error} /> : null}

      {lastAttempt?.status === 'FAILED' ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 space-y-2 text-sm text-red-900">
          <div className="flex items-center gap-2 font-semibold">
            <XCircle className="w-4 h-4 text-red-700 shrink-0" />
            <span>Demo Payment Failed — Retry or Switch Payment Method</span>
          </div>
          <p className="text-xs">
            Reason: {lastAttempt.failureReason || 'Simulated decline'} · Ref:{' '}
            <span className="font-mono">{lastAttempt.transactionId}</span>
          </p>
          <p className="text-xs">
            Time: {formatDateTime(lastAttempt.processedAt || lastAttempt.createdAt)} — Your order
            will remain paused and is not dispatched to riders until payment succeeds.
          </p>
        </div>
      ) : null}

      {lastAttempt?.status === 'SUCCESS' ? (
        <div className="rounded-xl border border-pine/40 bg-sage/35 p-4 space-y-1.5 text-sm text-forest">
          <div className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="w-4 h-4 text-pine shrink-0" />
            <span>Demo Payment Successful ({formatPaymentMethodLabel(lastAttempt.method, lastAttempt.providerLabel)})</span>
          </div>
          <p className="text-xs">
            Transaction ID: <span className="font-mono font-semibold">{lastAttempt.transactionId}</span>
          </p>
          <p className="text-xs">
            Paid: {formatCurrency(lastAttempt.amount)} ·{' '}
            {formatDateTime(lastAttempt.processedAt || lastAttempt.createdAt)}
          </p>
        </div>
      ) : null}

      {processing ? (
        <StatusState
          tone="loading"
          title="Processing simulated payment..."
          description="Recording demo transaction securely on Skyppy server. No real money is charged."
        />
      ) : (
        <div className="flex flex-wrap gap-3 pt-1">
          {method === 'COD' ? (
            <Button
              type="button"
              size="lg"
              onClick={() => runSimulation('COD', 'PENDING')}
              disabled={processing}
            >
              Confirm Cash on Delivery · {formatCurrency(order.totalAmount)}
            </Button>
          ) : (
            <>
              <Button
                type="button"
                size="lg"
                onClick={() => runSimulation(method, 'SUCCESS')}
                disabled={processing}
              >
                Simulate Payment Success · {formatCurrency(order.totalAmount)}
              </Button>
              <Button
                type="button"
                variant="danger"
                size="lg"
                onClick={() => runSimulation(method, 'FAILED')}
                disabled={processing}
              >
                Simulate Payment Failure
              </Button>
            </>
          )}
        </div>
      )}
    </Card>
  );
}
