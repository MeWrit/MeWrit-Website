// @ts-check
import { defineConfig } from 'astro/config';

// Static site: `npm run build` writes plain HTML, CSS, JS and images to dist/.
// Published at mewrit.com by default; the GitHub Pages preview build sets SITE_URL and
// BASE_PATH (see .github/workflows/deploy.yml at the repository root).
// redirect targets are not given the base by Astro, so they carry it here
const B = (process.env.BASE_PATH || '/').replace(/\/$/, '');
export default defineConfig({
  site: process.env.SITE_URL || 'https://mewrit.com',
  base: process.env.BASE_PATH || '/',
  // Astro's own toolbar (dev server only) sits at the foot of the page, where it reads as part of the design under review
  devToolbar: { enabled: false },
  // the dev server bundles three and every add-on the site imports as it starts (dev only, the build
  // ignores this): left to Vite's scan they were once missed (2026-10-23), and the particles' world.js
  // then failed to load on every page until a restart
  vite: {
    optimizeDeps: {
      include: [
        'three',
        'three/addons/postprocessing/EffectComposer.js',
        'three/addons/postprocessing/RenderPass.js',
        'three/addons/postprocessing/UnrealBloomPass.js',
        'three/addons/postprocessing/OutputPass.js',
        'three/addons/postprocessing/AfterimagePass.js',
        'three/addons/postprocessing/ShaderPass.js',
        // the archive's drafts
        'three/addons/postprocessing/Pass.js',
        'three/addons/postprocessing/GTAOPass.js',
        'three/addons/postprocessing/SMAAPass.js',
        'three/addons/environments/RoomEnvironment.js',
        'three/addons/geometries/RoundedBoxGeometry.js',
        'three/addons/utils/BufferGeometryUtils.js',
      ],
    },
  },
  // the experience became the home page on 2026-10-13; the drafts before it live on in /archive/,
  // and their old addresses (links already sent out) lead there
  redirects: {
    '/experience': B + '/',
    '/house': B + '/archive/house/',
    '/house-wip': B + '/archive/house-wip/',
    '/version-b': B + '/archive/original-b/',
    '/nav-lab': B + '/archive/nav-lab/',
    '/lamplight': B + '/archive/lamplight/',
    '/lamplight/board': B + '/archive/lamplight/board/',
    '/lamplight/regulatory-writing': B + '/archive/lamplight/regulatory-writing/',
    '/lamplight/worlds': B + '/archive/lamplight/worlds/',
    // Dr Hetal's profile became her card, at a short address that stays put (the link on her NFC card)
    '/leadership/hetal-shah': B + '/hetal/',
  },
});
