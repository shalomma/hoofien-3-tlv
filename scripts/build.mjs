import { copyFile, cp, mkdir, readFile, writeFile } from 'node:fs/promises';

const siteAddress = process.env.SITE_URL
  || (process.env.CONTEXT !== 'production' && process.env.DEPLOY_PRIME_URL)
  || process.env.URL;
const site = URL.parse(siteAddress || '');
if (site?.protocol !== 'https:') {
  throw new Error('Set SITE_URL to the public HTTPS address, or build on Netlify.');
}

const home = new URL('/', site.origin);
const image = new URL('/assets/brand/share-card.jpg', home);
const imageDescription = 'A furnished 3D model of the lower floor of Hoofien 3';
const metadata = [
  `<link rel="canonical" href="${home.href}">`,
  `<meta property="og:url" content="${home.href}">`,
  `<meta property="og:image" content="${image.href}">`,
  '<meta property="og:image:type" content="image/jpeg">',
  '<meta property="og:image:width" content="1200">',
  '<meta property="og:image:height" content="630">',
  `<meta property="og:image:alt" content="${imageDescription}">`,
  `<meta name="twitter:image" content="${image.href}">`,
  `<meta name="twitter:image:alt" content="${imageDescription}">`,
].join('\n');

const root = new URL('../', import.meta.url);
const dist = new URL('dist/', root);
const html = await readFile(new URL('index.html', root), 'utf8');
await mkdir(dist, { recursive: true });
await Promise.all([
  writeFile(new URL('index.html', dist), html.replace('<!-- Netlify share URLs -->', metadata)),
  cp(new URL('assets/', root), new URL('assets/', dist), { recursive: true }),
  ...['404.html', '_headers', 'favicon.ico', 'site.webmanifest'].map(file =>
    copyFile(new URL(file, root), new URL(file, dist))),
]);
