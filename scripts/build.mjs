import { readFile, writeFile } from 'node:fs/promises';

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

const output = new URL('../dist/index.html', import.meta.url);
const marker = '<!-- Netlify share URLs -->';
const html = await readFile(output, 'utf8');
if (!html.includes(marker)) throw new Error('Missing the share metadata marker in dist/index.html.');
await writeFile(output, html.replace(marker, metadata));
