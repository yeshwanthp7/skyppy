import { Button } from './Button.jsx';

const TONE_CLASSES = {
  loading: 'border-border bg-surface text-ink',
  empty: 'border-border bg-ivory/70 text-ink',
  success: 'border-pine/30 bg-sage/40 text-forest',
  error: 'border-red-200 bg-red-50/80 text-red-900'
};

export function StatusState({
  tone = 'loading',
  title,
  description,
  actionLabel,
  onAction
}) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${TONE_CLASSES[tone] || TONE_CLASSES.loading}`}
    >
      <div className="space-y-1">
        <p className="text-sm font-semibold">{title}</p>
        {description ? <p className="text-sm opacity-85">{description}</p> : null}
      </div>
      {actionLabel && onAction ? (
        <Button variant="outline" size="sm" onClick={onAction}>
          {actionLabel}
        </Button>
      ) : null}
    </div>
  );
}
