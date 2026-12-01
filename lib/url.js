export function normalizeHttpUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    if ((url.protocol !== 'http:' && url.protocol !== 'https:') || url.username || url.password) return null;
    url.hash = '';
    return url.toString();
  } catch {
    return null;
  }
}

export function normalizeUserUrl(rawUrl) {
  const value = String(rawUrl || '').trim();
  if (!value) return null;
  const direct = normalizeHttpUrl(value);
  if (direct) return direct;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) {
    return normalizeHttpUrl(`https://${value}`);
  }
  return null;
}

export function toSiteRoot(rawUrl) {
  try {
    const url = new URL(rawUrl);
    if ((url.protocol !== 'http:' && url.protocol !== 'https:') || url.username || url.password) return null;
    return `${url.origin}/`;
  } catch {
    return null;
  }
}

export function originLabel(rawUrl) {
  try {
    return new URL(rawUrl).hostname;
  } catch {
    return rawUrl;
  }
}
