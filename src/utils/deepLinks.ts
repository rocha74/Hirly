export const validJobId = (value: string) => /^[A-Za-z0-9][A-Za-z0-9_-]{0,159}$/.test(value);
export type DeepLink = { type: 'job'; jobId: string } | { type: 'invalid' };
export function parseDeepLink(value: string): DeepLink {
  try {
    const url = new URL(value);
    const native = ['hirly:', 'hirly-dev:', 'hirly-staging:'].includes(url.protocol);
    if (url.username || url.password || url.port) return { type: 'invalid' };
    if (
      native
        ? url.hostname !== 'v'
        : url.protocol !== 'https:' || !['hirly.app', 'www.hirly.app'].includes(url.hostname)
    )
      return { type: 'invalid' };
    if (!native && !url.pathname.startsWith('/v/')) return { type: 'invalid' };
    const path = native ? url.pathname : url.pathname.slice(2);
    const id = decodeURIComponent(path.slice(1));
    return path.startsWith('/') && validJobId(id)
      ? { type: 'job', jobId: id }
      : { type: 'invalid' };
  } catch {
    return { type: 'invalid' };
  }
}
const build = (prefix: string, id: string) => {
  if (!validJobId(id)) throw new Error('INVALID_JOB_ID');
  return prefix + id;
};
export const buildJobUrl = (id: string) => build('https://hirly.app/v/', id);
export const buildJobCustomScheme = (id: string) => build('hirly://v/', id);
export function normalizeInitialNavigationUrl(value: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (['http:', 'https:'].includes(url.protocol) && url.pathname === '/') return null;
  } catch {
    /* Invalid deep links are handled by the routing gate. */
  }
  return value;
}
