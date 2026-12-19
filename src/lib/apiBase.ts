export function getApiBaseUrl(rawOverride?: string): string {
  const raw =
    typeof rawOverride === 'string'
      ? rawOverride.trim()
      : typeof import.meta !== 'undefined' &&
          import.meta.env &&
          typeof import.meta.env.VITE_API_BASE_URL === 'string'
        ? import.meta.env.VITE_API_BASE_URL.trim()
        : '';
  return raw ? raw.replace(/\/+$/, '') : '';
}

export function apiUrl(path: string, baseOverride?: string): string {
  if (/^https?:\/\//i.test(path)) {
    return path;
  }
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const base = getApiBaseUrl(baseOverride);
  if (!base) {
    return normalizedPath;
  }
  // Avoid duplicating /api when VITE_API_BASE_URL ends with /api
  const normalizedBase =
    (normalizedPath === '/api' || normalizedPath.startsWith('/api/')) &&
    /\/api$/i.test(base)
      ? base.replace(/\/api$/i, '')
      : base;
  return `${normalizedBase}${normalizedPath}`;
}
