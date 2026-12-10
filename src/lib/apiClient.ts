/**
 * Resolves backend API URLs cleanly for both unified full-stack hosting (relative `/api/...`)
 * and split static frontend + separate backend hosting (via `VITE_API_BASE_URL`).
 */
export function apiUrl(endpointPath: string): string {
  const normalized = endpointPath.startsWith('/') ? endpointPath : `/${endpointPath}`;
  const rawBase =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_API_BASE_URL === 'string'
      ? import.meta.env.VITE_API_BASE_URL.trim()
      : '';

  if (!rawBase) return normalized;
  return `${rawBase.replace(/\/+$/, '')}${normalized}`;
}
