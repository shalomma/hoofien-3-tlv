# Hoofien 3 apartment study

An interactive 3D study of a two-floor apartment with reference photographs and a floor plan. Dimensions are estimates.

Open `index.html` in a browser with WebGL support. The page bundles Three.js and requires no build step. The reference images are in `assets/images/`.

## Deploy on Netlify

For a Git-connected site, Netlify reads `netlify.toml` and publishes `dist/`. The build uses the site's primary URL in production and the deploy preview URL when available on previews. It puts the absolute URLs for the WhatsApp share card in the delivered HTML.

For a manual upload, use Node.js 22 or later. Replace the example URL below with the public address you share, run the command, and upload the generated `dist/` folder to your existing Netlify site.

```sh
SITE_URL=https://your-site.netlify.app node scripts/build.mjs
```
