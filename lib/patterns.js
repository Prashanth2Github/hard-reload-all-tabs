// URL pattern matching for the custom "reload by rule" feature. Pure functions only.
//
// Pattern form:  [scheme://]host[:port][/path]
//   *              any run of characters
//   *.example.com  example.com and every subdomain of it
// A pattern without a path matches every path on the host.

const PATTERN_RE = /^(?:(\*|https?|file):\/\/)?([^/\s]*)(\/\S*)?$/i;

/**
 * Linear-time wildcard match ("*" only). Written by hand so that a pattern the
 * user types can never cause catastrophic regular-expression backtracking.
 */
export function globMatch(glob, text) {
  let g = 0;
  let t = 0;
  let star = -1;
  let mark = 0;
  while (t < text.length) {
    if (glob[g] === '*') {
      star = g++;
      mark = t;
    } else if (glob[g] === text[t]) {
      g++;
      t++;
    } else if (star !== -1) {
      g = star + 1;
      t = ++mark;
    } else {
      return false;
    }
  }
  while (glob[g] === '*') g++;
  return g === glob.length;
}

/** Returns {scheme, host, path} or null when the text is not a usable pattern. */
export function parsePattern(input) {
  const match = PATTERN_RE.exec(String(input ?? '').trim());
  if (!match) return null;
  const [, scheme = '*', host, path = '/*'] = match;
  const isFile = scheme.toLowerCase() === 'file';
  if (!host && !isFile) return null;
  // A colon is only valid before a port, or inside a bracketed IPv6 address.
  if (!/^(\[[0-9a-f:.]+\]|[^:[\]?#@]*)(:(\d+|\*))?$/i.test(host)) return null;
  return { scheme: scheme.toLowerCase(), host: host.toLowerCase(), path };
}

export function matchesPattern(url, pattern) {
  const parsed = typeof pattern === 'string' ? parsePattern(pattern) : pattern;
  if (!parsed || !url) return false;

  let target;
  try {
    target = new URL(url);
  } catch {
    return false;
  }

  const scheme = target.protocol.slice(0, -1);
  if (parsed.scheme === '*') {
    if (scheme !== 'http' && scheme !== 'https') return false;
  } else if (parsed.scheme !== scheme) {
    return false;
  }

  // Compare the port only when the pattern names one.
  const host = /:(\d+|\*)$/.test(parsed.host)
    ? `${target.hostname}:${target.port || (scheme === 'https' ? '443' : '80')}`
    : target.hostname;

  let hostOk;
  if (parsed.host.startsWith('*.')) {
    const rest = parsed.host.slice(2);
    hostOk = globMatch(rest, host) || globMatch(`*.${rest}`, host);
  } else {
    hostOk = globMatch(parsed.host, host);
  }
  if (!hostOk) return false;

  return globMatch(parsed.path, target.pathname + target.search + target.hash);
}
