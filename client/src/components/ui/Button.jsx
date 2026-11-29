const VARIANT_CLASSES = {
  primary: 'bg-forest text-white hover:bg-pine focus-visible:ring-forest',
  secondary: 'bg-sage text-forest hover:bg-pine hover:text-white focus-visible:ring-pine',
  outline: 'bg-surface text-ink border border-border hover:border-pine hover:text-forest focus-visible:ring-pine',
  ghost: 'bg-transparent text-ink hover:bg-sage/60 focus-visible:ring-pine'
};

const SIZE_CLASSES = {
  sm: 'px-3 py-1.5 text-sm rounded-lg',
  md: 'px-4 py-2.5 text-sm rounded-xl',
  lg: 'px-5 py-3 text-base rounded-xl'
};

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  type = 'button',
  className = '',
  disabled = false,
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-ivory disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary} ${SIZE_CLASSES[size] || SIZE_CLASSES.md} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
