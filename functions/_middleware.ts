// Redirect legacy plugin directory hostnames (e.g. plugins.taro.gay) to
// https://plugins.taro.day while preserving CORS headers so browser fetch()
// calls from older plugin source URLs follow the redirect cleanly.

const CANONICAL_PLUGINS_ORIGIN = 'https://plugins.taro.day';
const REDIRECT_HOSTS = new Set(['plugins.taro.gay']);

export const onRequest = async (context: {
  request: Request;
  next: () => Promise<Response>;
}): Promise<Response> => {
  const url = new URL(context.request.url);
  const host = url.hostname.toLowerCase().replace(/\.+$/, '');
  if (!REDIRECT_HOSTS.has(host)) {
    return context.next();
  }
  const target = `${CANONICAL_PLUGINS_ORIGIN}${url.pathname}${url.search}`;
  return new Response(null, {
    status: 301,
    headers: {
      Location: target,
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
