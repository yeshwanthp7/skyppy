import { CheckCircle2, Clock } from 'lucide-react';
import { formatDateTime } from '../../utils/format.js';

const STEPS = [
  { key: 'PLACED', label: 'Placed' },
  { key: 'ACCEPTED', label: 'Accepted' },
  { key: 'PICKED_UP', label: 'Picked Up' },
  { key: 'DELIVERED', label: 'Delivered' }
];

export function OrderTimeline({ status, activityHistory = [] }) {
  const currentIndex = Math.max(
    0,
    STEPS.findIndex((step) => step.key === status)
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {STEPS.map((step, index) => {
          const completed = index <= currentIndex;
          const isCurrent = index === currentIndex;
          return (
            <div
              key={step.key}
              className={`rounded-xl border p-3 transition-colors ${
                completed
                  ? 'border-pine bg-sage/40 text-forest'
                  : 'border-border bg-ivory/60 text-ink/55'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs font-semibold uppercase tracking-wide">
                  Step {index + 1}
                </span>
                {completed ? (
                  <CheckCircle2 className="w-4 h-4 text-forest shrink-0" />
                ) : (
                  <Clock className="w-4 h-4 text-ink/40 shrink-0" />
                )}
              </div>
              <p className={`text-sm font-semibold ${isCurrent ? 'text-forest' : ''}`}>
                {step.label}
              </p>
            </div>
          );
        })}
      </div>

      {activityHistory.length > 0 ? (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-forest">Activity Timeline</h3>
          <ol className="space-y-2.5 border-l-2 border-sage pl-4">
            {activityHistory.map((entry) => (
              <li key={entry._id} className="relative space-y-0.5">
                <span className="w-2.5 h-2.5 rounded-full bg-pine absolute -left-[21px] top-1.5 ring-4 ring-surface" />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-medium text-forest">{entry.description}</span>
                  <span className="text-xs text-ink/60">{formatDateTime(entry.timestamp)}</span>
                </div>
                <p className="text-xs text-ink/70">
                  Status: {entry.newStatus}
                  {entry.updatedBy?.name ? ` · Updated by ${entry.updatedBy.name}` : ''}
                </p>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </div>
  );
}
