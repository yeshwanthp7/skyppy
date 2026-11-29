export function Card({ children, className = '', padding = 'p-6' }) {
  const hasCustomBg = /(^|\s)!?bg-/.test(className);
  return (
    <div
      className={`${hasCustomBg ? '' : 'bg-surface '}border border-border rounded-2xl shadow-[0_1px_3px_rgba(23,63,53,0.06)] ${padding} ${className}`}
    >
      {children}
    </div>
  );
}
