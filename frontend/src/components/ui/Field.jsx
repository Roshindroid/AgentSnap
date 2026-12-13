/** Labelled text input / textarea with inline error text. */
export default function Field({
  label,
  error,
  id,
  textarea = false,
  rows = 4,
  ...props
}) {
  const inputId = id || label?.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const classes =
    'w-full rounded-lg border border-white/10 bg-ink-850 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 outline-none transition focus:border-accent/60 focus:ring-2 focus:ring-accent/20 disabled:opacity-60';

  return (
    <div>
      <label htmlFor={inputId} className="mb-1.5 block text-sm font-medium text-zinc-300">
        {label}
      </label>
      {textarea ? (
        <textarea id={inputId} rows={rows} className={classes} {...props} />
      ) : (
        <input id={inputId} className={classes} {...props} />
      )}
      {error && (
        <p className="mt-1.5 text-xs text-red-300" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
