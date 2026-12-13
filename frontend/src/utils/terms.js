/**
 * Parse a comma-separated term input (topics/keywords) into a clean
 * array for the API: split on commas, trim whitespace, drop empty
 * entries, and remove duplicates case-insensitively (the first
 * occurrence's casing wins). Nothing is invented or reordered beyond
 * that. The backend re-validates with the same rules server-side.
 */
export function parseTerms(input) {
  if (!input || typeof input !== 'string') return [];
  const seen = new Set();
  const terms = [];
  for (const raw of input.split(',')) {
    const term = raw.trim();
    if (!term) continue;
    const key = term.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    terms.push(term);
  }
  return terms;
}
