/**
 * Resolve the backend API base URL from NEXT_PUBLIC_API_URL.
 * Never silently falls back to localhost in production.
 */
export function getApiUrl(): string {
  const raw = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/^["']|["']$/g, '');
  if (raw) {
    return raw.replace(/\/+$/, '');
  }

  if (typeof window !== 'undefined' && window.location.hostname === 'localhost') {
    return 'http://localhost:4000';
  }

  if (process.env.NODE_ENV !== 'production') {
    return 'http://localhost:4000';
  }

  console.error(
    '[Twiggy Genie] NEXT_PUBLIC_API_URL is missing! Set NEXT_PUBLIC_API_URL in Vercel Environment Variables and redeploy.',
  );
  return '';
}
