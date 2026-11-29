const BADGE_VARIANTS = {
  neutral: 'bg-ivory text-ink border-border',
  sage: 'bg-sage text-forest border-sage',
  forest: 'bg-forest text-white border-forest',
  warning: 'bg-amber-50 text-amber-900 border-amber-200',
  error: 'bg-red-50 text-red-800 border-red-200'
};

export function Badge({ children, variant = 'sage', className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-full border ${BADGE_VARIANTS[variant] || BADGE_VARIANTS.sage} ${className}`}
    >
      {children}
    </span>
  );
}
