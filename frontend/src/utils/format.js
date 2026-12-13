/** Small display helpers shared by the dashboard pages. */

export function formatDateTime(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

/**
 * Relevance scores arrive as floats (e.g. 80.0). Show whole numbers
 * without a decimal and keep one decimal place otherwise.
 */
export function formatScore(value) {
  const num = Number(value);
  if (Number.isNaN(num)) return '—';
  return String(parseFloat(num.toFixed(1)));
}

/** Up-to-two-letter avatar initials from a display name. */
export function initialsOf(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'A';
  return parts
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}
