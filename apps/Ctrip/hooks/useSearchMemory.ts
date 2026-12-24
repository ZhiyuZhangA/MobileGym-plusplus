import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';

// The back stack stores URLs. Keep committed filters in its current entry without
// pushing another history entry for each toggle.
export function useSearchMemory(fields: Record<string, string | number | null>) {
  const [params, replace] = useSearchParams();
  const next = new URLSearchParams(params);
  for (const [key, value] of Object.entries(fields)) {
    if (value == null || value === '') next.delete(key);
    else next.set(key, String(value));
  }
  const query = next.toString();
  useEffect(() => {
    // A sheet owns the URL until it closes. Replacing it while selecting a
    // date can otherwise bring the sheet back over the search results.
    if (!params.has('panel') && params.toString() !== query) replace(query, { replace:true });
  }, [query, params, replace]);
}
