import { AlertTriangle, Info } from 'lucide-react';

/** Consistent form alert. `variant`: "error" | "warning" | "info". */
export default function Alert({ variant = 'error', title, children }) {
  const styles = {
    error: 'border-red-500/30 bg-red-500/10 text-red-200',
    warning: 'border-amber-500/30 bg-amber-500/10 text-amber-200',
    info: 'border-white/10 bg-ink-850 text-zinc-300',
  }[variant];

  const Icon = variant === 'info' ? Info : AlertTriangle;

  return (
    <div role="alert" className={`flex gap-3 rounded-xl border px-4 py-3 text-sm ${styles}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div>
        {title && <p className="font-medium">{title}</p>}
        {children && <div className={title ? 'mt-0.5' : ''}>{children}</div>}
      </div>
    </div>
  );
}
