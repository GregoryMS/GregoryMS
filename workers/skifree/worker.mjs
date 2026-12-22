// The existing GitHub Pages directory remains the source for both installations.
// Keep the skifree.gregle.uk/* bypass on the wildcard Gregle site router.
export default {
  async fetch(request) {
    const { pathname, protocol } = new URL(request.url);
    if (protocol !== 'https:') return Response.redirect('https://skifree.gregle.uk/', 308);
    if (!['GET', 'HEAD'].includes(request.method)) {
      return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
    }
    const file = pathname === '/' ? 'index.html' : pathname.slice(1);
    if (!/^[a-z0-9_-]+\.(?:html|css|js|webmanifest|png|webp|svg|ico|woff2|json|mp3)$/i.test(file)) {
      return new Response('Not found', { status: 404 });
    }
    const source = await fetch('https://gregle.uk/skifree/' + file, {
      method: request.method, redirect: 'manual', cache: 'no-store'
    });
    if (!source.ok) return new Response(null, { status: source.status === 404 ? 404 : 502 });
    const headers = new Headers({
      'Content-Type': source.headers.get('Content-Type') || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff'
    });
    return new Response(source.body, { headers });
  }
};
