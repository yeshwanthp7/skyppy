import { Card } from '../ui/Card.jsx';

export function StatCard({ label, value, hint, icon: Icon, highlight = false }) {
  return (
    <Card
      padding="p-5"
      className={highlight ? '!bg-forest text-white !border-forest' : 'bg-surface'}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <p className={`text-xs font-medium uppercase tracking-wide ${highlight ? 'text-sage' : 'text-ink/65'}`}>
            {label}
          </p>
          <p className={`text-2xl font-bold ${highlight ? 'text-white' : 'text-forest'}`}>
            {value}
          </p>
          {hint ? (
            <p className={`text-xs ${highlight ? 'text-sage/85' : 'text-ink/60'}`}>{hint}</p>
          ) : null}
        </div>
        {Icon ? (
          <span
            className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${
              highlight ? 'bg-pine text-white' : 'bg-sage/60 text-forest'
            }`}
          >
            <Icon className="w-5 h-5" />
          </span>
        ) : null}
      </div>
    </Card>
  );
}
