const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

function parseUrl(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

/**
 * Whether a request may use the server, judged by its Origin header.
 * Only the hostname has to match: the web dev server and the API run on
 * different ports of the same machine. Requests without an Origin come from
 * non-browser clients such as the CLI.
 */
export function isAllowedOrigin(
  origin: string | undefined,
  host: string | undefined,
  allowedOrigins: readonly string[] = []
): boolean {
  if (!origin) return true;

  const originUrl = parseUrl(origin);
  if (!originUrl) return false;
  if (allowedOrigins.some((allowed) => parseUrl(allowed)?.origin === originUrl.origin)) {
    return originUrl.origin !== 'null';
  }

  const requestUrl = host ? parseUrl(`http://${host}`) : null;
  if (!requestUrl || !originUrl.hostname) return false;

  return (
    originUrl.hostname === requestUrl.hostname ||
    (LOOPBACK_HOSTS.has(originUrl.hostname) && LOOPBACK_HOSTS.has(requestUrl.hostname))
  );
}
