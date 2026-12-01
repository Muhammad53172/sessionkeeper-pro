export function sitePattern(url) {
  const parsed = new URL(url);
  if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) throw new Error('Invalid website URL');
  return `${parsed.protocol}//${parsed.hostname}/*`;
}
export function hasSite(url) {
  return chrome.permissions.contains({ origins: [sitePattern(url)] });
}
