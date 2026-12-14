/* The home page's film (src/pages/index.astro): a tall track whose stage stays pinned while the scroll
   carries one cloud of particles through the scenes (scenes.js): the opening, the five practices as
   tiles to pick from, each practice standing on its own, the close. This file reports the film's
   loading to the site's loader (SiteLoader.astro) and, as the loader lifts, puts the reader back
   where they were (a refresh) or at the start (the dust gathers into the opening's page, which writes
   itself); it maps the scroll to the scenes, flies the camera along a smooth path through every
   scene's shots, swaps the words and pins the labels to the shapes. The 3D is world.js, loaded on its
   own so the words never wait for it; without WebGL the words still follow the scroll, over a plain
   background.
   Review switches: ?static skips the loader. Test hook: window.mewritXp. */
import { clamp, easeOut, scramble, REDUCE, STATIC } from '../shared.js';
import { SCENES, TAIL } from './scenes.js';
import { F } from './formations.js';

const sec = document.getElementById('xp');
if (sec) start();

function start() {
  const root = document.documentElement;
  document.body.classList.add('xp-page');   // the canvas behind everything needs the body to be a stacking context (xp.css)
  const track = sec.querySelector('.xp-track'), stage = sec.querySelector('.xp-stage'), canvas = sec.querySelector('.xp-canvas');
  const articles = SCENES.map(s => sec.querySelector(`.xp-scene[data-scene="${s.id}"]`));
  const rail = [...sec.querySelectorAll('.xp-rail button')];
  const readout = sec.querySelector('.xp-readout'), note = sec.querySelector('.xp-note'), hint = sec.querySelector('.xp-hint'), callLayer = sec.querySelector('.xp-callouts');
  // where the reader is, in the menus: the header's entry for the part of the film on screen (About for
  // who we are and why MeWriT; Writing for its three practices, Training, Consulting for AI/ML advisory:
  // data-nav-key, which lists several keys on a dropdown's entry) and, in the panels and the phone menu,
  // the item itself (Who we are, Why MeWriT; the practice: data-nav-practice, its chapter), each marked
  // aria-current="location" (styled in foot.css, site-menu.css); the clients' testimonials (voices) are part
  // of Why MeWriT, and the five practices to choose from mark none
  const NAV_OF_CHAPTER = ['writing', 'writing', 'writing', 'training', 'consulting'];
  const navKeys = [...document.querySelectorAll('[data-nav-key]')], navPractices = [...document.querySelectorAll('[data-nav-practice]')];
  function markNav(i) {
    const s = SCENES[i], key = s.id === 'who' || s.id === 'why' ? s.id : s.id === 'voices' ? 'why' : s.chapter >= 0 ? NAV_OF_CHAPTER[s.chapter] : '';
    navKeys.forEach(a => {
      if (key && a.dataset.navKey.split(' ').includes(key)) a.setAttribute('aria-current', 'location');
      else if (a.getAttribute('aria-current') === 'location') a.removeAttribute('aria-current');
    });
    navPractices.forEach(a => { if (+a.dataset.navPractice === s.chapter) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current'); });
  }
  // the foot's way back to the top (SiteFoot.astro), shown once past the opening; it goes there through
  // the film, as a choice in the practices' list does (warpTo)
  const topBtn = document.querySelector('.sf-top');
  let topOn = false;
  if (topBtn) topBtn.addEventListener('click', () => warpTo(0, 0));
  const S = SCENES.length, W = .2;   // W: half the width of a change of shape, in scenes
  const OPEN = 0, PICK = SCENES.findIndex(s => s.form === F.CHOICE);
  // the practices along the foot: the one on screen fills as its scenes go by, then empties toward
  // the right as you move on, so no practice reads as a step done before the next
  const fills = rail.map(b => b.querySelector('b')), passed = fills.map(() => false), filled = fills.map(() => '');
  const spans = rail.map((_, j) => { const first = SCENES.findIndex(s => s.chapter === j), last = SCENES.findLastIndex(s => s.chapter === j); return [first, last + 1]; });
  const ease = t => t * t * (3 - 2 * t), mix = (a, b, k) => a + (b - a) * k;
  const nf = new Intl.NumberFormat('en-US'), fmt = n => nf.format(n);   // one formatter, made once: the figures count up every frame
  const big = !matchMedia('(pointer: coarse)').matches && Math.max(innerWidth, screen.width) >= 900;
  const N = big ? 64000 : 24000;
  const motion = REDUCE ? 0 : 1;
  // review switch ?day (or ?ink): the whole film by day, every scene's words in the day's colours; the
  // loading screen keeps the night
  const DAY = /[?&](day|ink)\b/.test(location.search);
  if (DAY) { root.classList.add('xp-day'); articles.forEach(a => { if (a) a.dataset.light = 'day'; }); }
  // the scenes' small actions at rest (scenes.js idle); review switch ?noidle turns them off
  const IDLE = !/[?&]noidle\b/.test(location.search);

  // ---------- the scroll: P runs from 0 to S through the scenes, and on to S + 1 through the tail ----------
  const TAIL_LEN = .5;   // the run past the close to the page's end, in stage heights (its 50svh in xp.css)
  const span = () => { const r = track.getBoundingClientRect(), hs = stage.offsetHeight, tl = hs * TAIL_LEN; return [r, r.height - hs - tl, tl]; };
  const rawP = () => { const [r, len, tl] = span(), y = -r.top; return len <= 0 ? 0 : y <= len ? y / len * S : S + (y - len) / tl; };
  const targetP = () => Math.max(0, Math.min(S + 1, rawP()));
  const scrollFor = P => { const [r, len, tl] = span(); return scrollY + r.top + (P <= S ? len * clamp(P / S) : len + (P - S) * tl); };
  const goTo = i => window.scrollTo({ top: scrollFor(i + (i ? W : 0) + .04), behavior: REDUCE ? 'auto' : 'smooth' });
  // a jump straight to a scene (the practices' list): the scroll goes there at once, and the film plays
  // the change on time instead (frame(): the shape becomes the scene's, the light passes through the
  // dawn, the words swap halfway, the camera flies between the two shots). Scrolling on ends it there
  // (it lands in the scene's middle, where its shape is whole, or at P1: the top is 0)
  let warp = null;
  function warpTo(i, P1 = i + .5) {
    if (i < 0) return;
    if (window.mewritFoot) window.mewritFoot.close();
    if (REDUCE || !world || !loaderOut) { window.scrollTo({ top: Math.round(scrollFor(P1)), behavior: 'auto' }); return; }
    warp = { a: active >= 0 ? active : 0, b: i, P0: Pr, P1, t0: performance.now(), dur: 1800 };
    window.scrollTo({ top: Math.round(scrollFor(P1)), behavior: 'instant' });
  }
  // the scene the words show (k), and the two scenes the shape is between (a to b, m of the way)
  const at = P => {
    const k = Math.min(S - 1, Math.max(0, Math.floor(P))), l = P - k;
    let a = k, b = k, m = 0;
    if (l > 1 - W && k < S - 1) { b = k + 1; m = (l - 1 + W) / (2 * W); }
    else if (l < W && k > 0) { a = k - 1; m = (l + W) / (2 * W); }
    return { k, a, b, m };
  };
  // how far a scene's shape has revealed itself: over the first scene of its run of scenes with
  // the same shape, and complete from then on
  const runStart = SCENES.map((s, i) => { let r = i; while (r > 0 && SCENES[r - 1].form === s.form) r--; return r; });
  // (drawn by the scene's middle, so a reader who stops there sees it whole, and its action at rest)
  const revealOf = (i, P) => { const r = runStart[i], s0 = r + (r ? W : 0), s1 = r + 1 - W; return clamp((P - s0) / ((s1 - s0) * .5)); };
  // except the opening's page: as the site's loader lifts it writes itself, on time rather than
  // scroll, its outline first and then its lines; the reveal runs on past 1 so the pen's glow
  // leaves the last strokes
  const WRITE = 4600;
  const writeOf = now => !loaderOut ? 0 : !outAt || !motion ? 1.12 : 1.12 * clamp((now - outAt - 350) / WRITE);
  const revAt = (i, P, now) => i === OPEN ? writeOf(now) : revealOf(i, P);

  // ---------- the camera: every shape fitted to its frame, on a smooth path through the scenes ----------
  // A scene keeps only the direction of its two shots (scenes.js: from the point looked at to the
  // camera) and their fields of view. For the screen at hand each shape is fitted to its TARGET, a
  // rectangle on the stage in fractions (right of the words on computers, narrower words and a
  // taller box on short screens; above the words on phones), cut back wherever the scene's words,
  // the figures panel, the rail or the hint stand in it: the camera stands as far back along the
  // direction as the shape's box needs to fill the rectangle, and the picture shifts so the box's
  // centre is the rectangle's. Within a scene the camera glides straight from its first shot to its
  // second with the scroll (ORB round the shape, PUSH closer); between scenes it flies along a
  // Catmull-Rom path through every fitted shot. Recomputed on every resize.
  // (on computers by the scene's layout, scenes.js: right of the words, left of them, or between their
  // two columns; on phones always above the words)
  const TARGET = {
    desk: { right: { x: .52, y: .16, w: .44, h: .62 }, left: { x: .04, y: .16, w: .44, h: .62 }, center: { x: .3, y: .14, w: .4, h: .66 }, strata: { x: .1, y: .12, w: .8, h: .76 } },
    short: { right: { x: .5, y: .16, w: .47, h: .58 }, left: { x: .03, y: .16, w: .47, h: .58 }, center: { x: .28, y: .14, w: .44, h: .6 }, strata: { x: .06, y: .12, w: .88, h: .76 } },
    phone: { x: .06, y: .15, w: .88, h: .40 },
  };
  // within a scene the camera glides with the scroll, one way only and at the reader's own pace: round the
  // shape by ORB (always the same way, so going on always reads the same) and in toward it to PUSH of its
  // distance. No back and forth, nothing on a timer (the user: "dont have them wiggle awkwardly, have
  // some motion associated"). Between scenes it flies on to the next shot
  const ORB = 10 * Math.PI / 180, PUSH = .95, DMAX = 36;   // DMAX: the farthest the camera stands from a shape's centre (particles fade from 45 away)
  let keys = [], small = false, layout = 'desk', headPx = 80, targets = [];
  const avoid = [];
  const panel = sec.querySelector('.xp-panel'), railEl = sec.querySelector('.xp-railnav');
  const cr = (p0, p1, p2, p3, t) => { const t2 = t * t, t3 = t2 * t; return .5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3); };
  // the practices' shapes are laid out once, in two rows on phones (and tall narrow windows)
  const compact = stage.clientWidth < 760 || stage.clientWidth / Math.max(1, stage.clientHeight) < .8;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  // each scene's two directions: its shots' middle, turned half of ORB each way about the upright (a
  // still scene, the practices' tiles, keeps the middle: its shapes stand in their tiles)
  const rotY = (d, a) => [d[0] * Math.cos(a) + d[2] * Math.sin(a), d[1], -d[0] * Math.sin(a) + d[2] * Math.cos(a)];
  const dirs = SCENES.map(s => {
    const da = norm(sub(s.a[0], s.a[1])), db = norm(sub(s.b[0], s.b[1])), m = norm([da[0] + db[0], da[1] + db[1], da[2] + db[2]]);
    return s.still ? [m, m] : [norm(rotY(m, -ORB / 2)), norm(rotY(m, ORB / 2))];
  });
  // a shot that fits `box` into the target t, looking along -dir: [camera, the point looked at, fov, shift right, shift up]
  function fitShot(box, dir, fov, t, aspect) {
    const c = box.c, hs = box.size.map(v => v / 2), R = norm(cross([0, 1, 0], dir)), U = cross(dir, R);
    const corners = Array.from({ length: 8 }, (_, i) => [c[0] + (i & 1 ? hs[0] : -hs[0]), c[1] + (i & 2 ? hs[1] : -hs[1]), c[2] + (i & 4 ? hs[2] : -hs[2])]);
    let tn = Math.tan(fov * Math.PI / 360);
    // where the box's corners land on the stage (fractions), from d away
    const rect = d => {
      const p = [c[0] + dir[0] * d, c[1] + dir[1] * d, c[2] + dir[2] * d], r = [1e9, 1e9, -1e9, -1e9];
      corners.forEach(q => {
        const v = sub(q, p), z = Math.max(.3, -dot(v, dir)), x = .5 + dot(v, R) / (z * tn * aspect) / 2, y = .5 - dot(v, U) / (z * tn) / 2;
        r[0] = Math.min(r[0], x); r[1] = Math.min(r[1], y); r[2] = Math.max(r[2], x); r[3] = Math.max(r[3], y);
      });
      return r;
    };
    // a first guess from the box's height and width against the target's, then three rounds (and a
    // few more if still over) of measuring the projected box and standing back by the overflow
    let d = Math.max(hs[1] / tn / t.h, Math.max(hs[0], hs[2]) / (tn * aspect) / t.w) * 1.06;
    for (let k = 0; k < 8; k++) {
      const r = rect(d), over = Math.max((r[2] - r[0]) / t.w, (r[3] - r[1]) / t.h);
      if (k >= 3 && over <= 1.005) break;
      d *= over;
      if (d > DMAX) { tn *= d / DMAX; d = DMAX; }   // so far back the particles would fade: widen the view instead
    }
    const r = rect(d);
    return [c[0] + dir[0] * d, c[1] + dir[1] * d, c[2] + dir[2] * d, c[0], c[1], c[2], Math.atan(tn) * 360 / Math.PI, t.x + t.w / 2 - (r[0] + r[2]) / 2, (r[1] + r[3]) / 2 - (t.y + t.h / 2)];
  }
  // what stands on the stage, in px from its corner: an element's box, null if it is not shown
  const pxBox = (el, sr) => {
    if (!el || !el.getClientRects().length) return null;
    const q = el.getBoundingClientRect();
    return q.width ? [q.left - sr.left, q.top - sr.top, q.right - sr.left, q.bottom - sr.top] : null;
  };
  // the same for an element in a scene's words, as laid out: without the scene's rise as it comes and
  // goes (the article's transform; .xp-scenes, the article's offset parent, covers the stage)
  const laidBox = (el, art) => {
    if (!el || !el.getClientRects().length) return null;
    const q = el.getBoundingClientRect(), a = art.getBoundingClientRect(), x = art.offsetLeft - a.left, y = art.offsetTop - a.top;
    return q.width ? [q.left + x, q.top + y, q.right + x, q.bottom + y] : null;
  };
  // where a world point falls on the stage (fractions) in a fitted shot v (fitShot's), with the view's
  // right and up, the point's depth and the tangent of half the field of view
  const onStage = (v, p, aspect) => {
    const cam = [v[0], v[1], v[2]], dir = norm(sub(cam, [v[3], v[4], v[5]])), R = norm(cross([0, 1, 0], dir)), U = cross(dir, R), tn = Math.tan(v[6] * Math.PI / 360), d = sub(p, cam), z = -dot(d, dir);
    return { x: .5 + dot(d, R) / (z * tn * aspect) / 2 + v[7], y: .5 - dot(d, U) / (z * tn) / 2 - v[8], z, R, U, tn };
  };
  // the figures panel's box for every scene: its rows (and note) differ, and a long value wraps, so
  // a hidden copy is filled with each scene's figures (as they end) and measured
  function panelBoxes(sr) {
    if (!panel || !panel.getClientRects().length) return SCENES.map(() => null);
    const g = panel.cloneNode(true), dl = g.querySelector('.xp-readout'), nt = g.querySelector('.xp-note');
    g.style.visibility = 'hidden'; panel.parentNode.append(g);
    const out = SCENES.map(s => {
      dl.replaceChildren(...(s.readout || []).map(([l, v, alt]) => {
        const row = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
        dt.textContent = l; dd.textContent = alt || (typeof v === 'object' ? fmt(v.to) : v); row.append(dt, dd); return row;
      }));
      nt.textContent = s.note || ''; nt.hidden = !s.note;
      return pxBox(g, sr);
    });
    g.remove();
    return out;
  }
  // a scene's target on this screen: its rectangle, cut back by what stands in it (ob: the scene's
  // words, its panel, the rail and the hint, in px)
  function targetOf(s, i, w, h, box, ob) {
    const phone = layout === 'phone';
    let comp = s.layout || 'right';
    if (!phone && comp === 'center' && ob.colA && ob.colB && ob.colB[0] < ob.colA[2]) comp = 'right';   // its columns stacked (a short screen): beside the words
    if (!phone && comp === 'strata' && !ob.strata) comp = 'right';   // its words in one column (a phone on its side): beside them
    const base = (phone ? s.targetPhone : s.target) || (phone ? TARGET.phone : TARGET[layout][comp]);
    const frac = q => q && [q[0] / w, q[1] / h, q[2] / w, q[3] / h];
    let x0 = base.x, y0 = Math.max(base.y, (headPx + 10) / h), x1 = base.x + base.w, y1 = base.y + base.h;
    const rail = frac(ob.rail), pnl = frac(ob.panel), hn = i === 0 ? frac(ob.hint) : null, words = frac(ob.words);
    if (phone) {
      if (rail) y0 = Math.max(y0, rail[3] + 14 / h);
      if (words) y1 = Math.min(y1, words[1] - 26 / h);
    } else {
      if (rail) y1 = Math.min(y1, rail[1] - 16 / h);
      if (hn && hn[0] < x1 && hn[2] > x0) y1 = Math.min(y1, hn[1] - 12 / h);
      if (words && !s.over) {
        if (comp === 'left') x1 = Math.min(x1, words[0] - 28 / w);   // the words on the right
        else if (comp === 'strata') {   // between the words above and the figures below
          const tp = frac(ob.strata.top), bd = frac(ob.strata.band);
          if (tp) y0 = Math.max(y0, tp[3] + 24 / h);
          if (bd) y1 = Math.min(y1, bd[1] - 24 / h);
        } else if (comp === 'center') {   // between the two columns of words
          const ca = frac(ob.colA), cb = frac(ob.colB);
          if (ca) x0 = Math.max(x0, ca[2] + 24 / w);
          if (cb) x1 = Math.min(x1, cb[0] - 24 / w);
        } else x0 = Math.max(x0, words[2] + 28 / w);
      }
      // the figures panel in the corner: the shape goes below it or left of it, whichever lets it be bigger
      if (pnl && pnl[0] < x1 && pnl[3] > y0) {
        const below = [x0, Math.max(y0, pnl[3] + 16 / h), x1, y1], left = [x0, y0, Math.min(x1, pnl[0] - 20 / w), y1];
        const size = r => { const sh = fitShot(box, dirs[i][0], s.a[2], { x: r[0], y: r[1], w: Math.max(.05, r[2] - r[0]), h: Math.max(.05, r[3] - r[1]) }, w / h); return 1 / (Math.hypot(sh[0] - sh[3], sh[1] - sh[4], sh[2] - sh[5]) * Math.tan(sh[6] * Math.PI / 360)); };
        [x0, y0, x1, y1] = size(below) >= size(left) ? below : left;
      }
    }
    const pad = s.pad || [0, 0, 0, 0];
    x0 += pad[3] / w; y0 += pad[0] / h; x1 -= pad[1] / w; y1 -= pad[2] / h;
    return { x: x0, y: y0, w: Math.max(.08, x1 - x0), h: Math.max(.08, y1 - y0) };
  }
  function buildKeys(w, h) {
    if (!world || !w || !h) return;
    const aspect = w / h;
    layout = w < 760 || aspect < .8 ? 'phone' : aspect < 1.45 ? 'short' : 'desk';
    small = layout === 'phone' || w < 1100;   // the labels kept off phones stay off on narrow computer screens too
    headPx = parseFloat(getComputedStyle(root).getPropertyValue('--header-h')) || 80;
    keys = []; targets = [];
    const sr = stage.getBoundingClientRect(), panels = panelBoxes(sr), rail = pxBox(railEl, sr), hn = pxBox(hint, sr);
    SCENES.forEach((s, i) => {
      const art = articles[i], words = pxBox(art, sr), tt = art && art.querySelector('.xp-title');
      // a title's long word can run past its column
      if (words && tt && tt.scrollWidth > tt.clientWidth + 1) words[2] = Math.max(words[2], tt.getBoundingClientRect().left - sr.left + tt.scrollWidth);
      const ca = pxBox(art && art.querySelector('.xp-col-a'), sr), cb = pxBox(art && art.querySelector('.xp-col-b'), sr), center = (s.layout || 'right') === 'center' && layout !== 'phone';
      // in three bands (strata) the second column's parts stand in the scene's own grid (xp.css): the
      // words above, the figures below, measured each on its own; where they stand in one column, none
      let strata = null;
      const colB = art && art.querySelector('.xp-col-b');
      if (s.layout === 'strata' && layout !== 'phone' && colB && getComputedStyle(colB).display === 'contents') {
        const part = q => pxBox(art.querySelector(q), sr), top = [ca, part('.xp-text'), part('.xp-lead')].filter(Boolean);
        strata = { top: top.length ? top.reduce((u, q) => [Math.min(u[0], q[0]), Math.min(u[1], q[1]), Math.max(u[2], q[2]), Math.max(u[3], q[3])]) : null, band: part('.xp-figs') };
      }
      const ob = { words, colA: ca, colB: cb, panel: panels[i], rail, hint: hn, strata };
      avoid[i] = [...(center ? [ca, cb] : strata ? [strata.top, strata.band] : [words]), panels[i], rail, [0, 0, w, headPx + 6]].filter(Boolean);   // where the scene's labels may not go
      // in tiles (the practices) each shape stands in its tile's art: the camera is fitted so the middle
      // shape (by its anchors) fills the middle tile's art, less 6% all round, and every shape is
      // then nudged into its own tile's art (world.offsets, below)
      const shapeOf = (an, g) => { const tp = an['pick' + g], bs = an['pickBase' + g]; return [tp[0], (tp[1] + bs[1]) / 2, tp[2]]; };
      let tilesT = null, tilesBox = null, arts = null;
      if (s.layout === 'tiles' && art) {
        arts = [...art.querySelectorAll('.xp-tile-art')].map(el => laidBox(el, art));
        if (arts.length === 5 && arts.every(Boolean)) {
          const a2 = arts[2], an = world.anchors(s.form), c2 = shapeOf(an, 2);
          tilesT = { x: (a2[0] + (a2[2] - a2[0]) * .06) / w, y: (a2[1] + (a2[3] - a2[1]) * .06) / h, w: (a2[2] - a2[0]) * .88 / w, h: (a2[3] - a2[1]) * .88 / h };
          tilesBox = { c: c2, size: [3.3, an.pick2[1] - an.pickBase2[1], 1.2] };
        } else arts = null;
      }
      const box = tilesBox || s.box || world.box(s.form), t = tilesT || targetOf(s, i, w, h, box, ob);
      targets.push(t);
      // (one field of view for the whole scene, so it holds without a zoom)
      const fv = (s.a[2] + s.b[2]) / 2;
      const va = fitShot(box, dirs[i][0], fv, t, aspect), vb = fitShot(box, dirs[i][1], fv, t, aspect);
      if (!s.still) for (let j = 0; j < 3; j++) vb[j] = vb[j + 3] + (vb[j] - vb[j + 3]) * PUSH;   // (the end shot a little closer in)
      keys.push({ P: i + (i ? W : 0), v: va }, { P: i + 1 - (i < S - 1 ? W : 0), v: vb });
      if (arts) {
        // each shape's nudge: from where it falls in this shot to its tile's art centre, across the view
        // at the shape's own depth (so it keeps its size)
        const an = world.anchors(s.form);
        world.offsets(arts.map((q, g) => {
          const o = onStage(va, shapeOf(an, g), aspect), dx = ((q[0] + q[2]) / 2 / w - o.x) * 2 * o.z * o.tn * aspect, dy = -((q[1] + q[3]) / 2 / h - o.y) * 2 * o.z * o.tn;
          return [o.R[0] * dx + o.U[0] * dy, o.R[1] * dx + o.U[1] * dy, o.R[2] * dx + o.U[2] * dy];
        }));
      }
    });
  }
  function camAt(P) {
    let i = 0;
    while (i < keys.length - 2 && P > keys[i + 1].P) i++;
    // within a scene (its two keys, an even pair) the camera goes straight from one shot to the other with
    // the scroll: the path's curve, shaped by the scenes either side, would overshoot and sway it; the
    // curve runs only between scenes
    if (i % 2 === 0 && P >= keys[i].P && P <= keys[i + 1].P) {
      const t = (P - keys[i].P) / ((keys[i + 1].P - keys[i].P) || 1);
      return keys[i].v.map((x, j) => x + (keys[i + 1].v[j] - x) * t);
    }
    const k0 = keys[Math.max(0, i - 1)], k1 = keys[i], k2 = keys[i + 1], k3 = keys[Math.min(keys.length - 1, i + 2)];
    const t = clamp((P - k1.P) / (k2.P - k1.P || 1));
    return k1.v.map((_, j) => cr(k0.v[j], k1.v[j], k2.v[j], k3.v[j], t));
  }

  // ---------- the words, the rail, the figures ----------
  let active = -1, decodeAt = 0, rows = [];
  const kicks = articles.map(a => a && a.querySelector('.xp-kick'));
  const chapterOf = i => SCENES[i].chapter >= 0 ? SCENES[i].chapter : -1;   // the opening, the practices and the close belong to no practice
  function activate(i) {
    if (i === active) return;
    const prev = active; active = i;
    articles.forEach((el, j) => { if (!el) return; el.classList.toggle('on', j === i); el.classList.toggle('was', j === prev); });
    stage.dataset.scene = SCENES[i].id;   // the close's words stand over its globe, on a stronger shade (xp.css)
    stage.dataset.sec = SCENES[i].chapter >= 0 ? 'services' : 'intro';   // the practices' bar shows only among the practices (xp.css)
    markNav(i);
    decodeAt = performance.now();
    const ch = chapterOf(i);
    rail.forEach((b, j) => b.setAttribute('aria-current', j === ch ? 'true' : 'false'));
    if (readout) {
      // the figures fade in afresh (an animation, not a class toggled off and on, which would force a
      // layout in the middle of the frame)
      if (readout.animate) readout.animate({ opacity: [0, 1] }, { duration: 600, delay: 200, easing: 'ease', fill: 'backwards' });
      readout.replaceChildren();
      rows = (SCENES[i].readout || []).map(([label, val, alt]) => {
        const row = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
        dt.textContent = label; row.append(dt, dd); readout.append(row);
        return { dd, val, alt, last: null };
      });
    }
    // the note under the figures, only where a scene's picture or figures are illustrative
    if (note) { note.textContent = SCENES[i].note || ''; note.hidden = !SCENES[i].note; }
  }
  // a scene's figures in its words (who) count up as the words come in, one after another, from nothing
  // to the figure over COUNT ms, written over an unseen copy of the figure that keeps its room (xp.css)
  const COUNT = 2200, NONE = [];
  const counts = articles.map(a => a ? [...a.querySelectorAll('.xp-count')].map(el => ({ el: el.lastElementChild, to: +el.dataset.to, last: '' })) : NONE);
  function updateWords(now, rev) {
    const kick = kicks[active], e = now - decodeAt;
    if (kick && e < 900) kick.textContent = motion ? scramble(kick.dataset.text, e, 650) : kick.dataset.text;
    else if (kick && kick.textContent !== kick.dataset.text) kick.textContent = kick.dataset.text;
    rows.forEach(r => {
      let t = r.val === 'N' ? fmt(N) : typeof r.val === 'object' ? fmt(Math.round(r.val.to * easeOut(Math.min(1, rev)))) : r.val;
      if (r.alt && rev >= .98) t = r.alt;
      if (t !== r.last) { r.dd.textContent = t; r.last = t; }
    });
    (counts[active] || NONE).forEach((c, j) => {
      const t = motion ? clamp((e - 420 - j * 180) / COUNT) : 1, s = fmt(Math.round(c.to * easeOut(t)));
      if (s !== c.last) { c.el.textContent = s; c.last = s; }
    });
  }
  kicks.forEach(k => { if (k) k.dataset.text = k.textContent; });
  rail.forEach((b, j) => b.addEventListener('click', () => goTo(SCENES.findIndex(s => s.chapter === j))));
  if (hint) hint.addEventListener('click', () => goTo(1));
  // a link or button in a scene that is not showing brings its scene into view when it gets focus,
  // and so does anything on the stage once the tail has faded it
  articles.forEach((el, i) => el && el.addEventListener('focusin', e => {
    if (i !== active || tailNow > .02) goTo(i);
  }));
  const hud = sec.querySelector('.xp-hud');
  if (hud) hud.addEventListener('focusin', () => { if (tailNow > .02) goTo(S - 1); });

  // the labels pinned to the shapes (the opening's, each statement's shape's own: cyc, its place in the cycle)
  const callouts = [];
  const addCallout = (c, i, cyc) => {
    const el = document.createElement('div');
    el.className = 'xp-co'; el.dataset.side = c.side || 'r';
    const dx = c.dx || 16, dy = c.dy || 12;   // where the label sits from its point, and the leader line between
    el.style.cssText = `--dx:${dx}px;--dy:${dy}px;--len:${Math.hypot(dx, dy).toFixed(1)}px;--ang:${(Math.atan2(dy, dx) * 180 / Math.PI).toFixed(1)}deg`;
    el.innerHTML = '<i></i><span></span>'; el.lastChild.textContent = c.label;
    callLayer.append(el); callouts.push({ ...c, el, i, cyc, on: false });
  };
  SCENES.forEach((s, i) => (s.callouts || []).forEach(c => addCallout(c, i)));
  (SCENES[OPEN].cycle || []).forEach((cy, j) => (cy.callouts || []).forEach(c => addCallout(c, OPEN, j)));
  // p turned by a about the unit axis q through the origin (world.js turn)
  const UP = [0, 1, 0];
  const turn = (p, a, q = UP) => {
    const c = Math.cos(a), s = Math.sin(a), d = (q[0] * p[0] + q[1] * p[1] + q[2] * p[2]) * (1 - c);
    return [p[0] * c + (q[1] * p[2] - q[2] * p[1]) * s + q[0] * d, p[1] * c + (q[2] * p[0] - q[0] * p[2]) * s + q[1] * d, p[2] * c + (q[0] * p[1] - q[1] * p[0]) * s + q[2] * d];
  };
  // and about the point o (a scene's pivot: the shape's own centre where it does not stand on the origin)
  const ORIGIN = [0, 0, 0];
  const turnAbout = (p, a, q, o = ORIGIN) => { const t = turn([p[0] - o[0], p[1] - o[1], p[2] - o[2]], a, q); return [t[0] + o[0], t[1] + o[1], t[2] + o[2]]; };

  // the practices' tiles: a click goes to the practice (Explore all five, to the first); pointing at a
  // tile, or its focus, brightens its shape and dims the others (world.js uPick)
  let hovered = -1, focused = -1;
  sec.querySelectorAll('.xp-explore').forEach(el => el.addEventListener('click', () => warpTo(SCENES.findIndex(s => s.chapter === 0))));
  sec.querySelectorAll('.xp-tile[data-practice]').forEach(el => {
    const g = +el.dataset.practice;
    el.addEventListener('click', () => warpTo(SCENES.findIndex(s => s.chapter === g)));
    el.addEventListener('pointerenter', () => { hovered = g; });
    el.addEventListener('pointerleave', () => { if (hovered === g) hovered = -1; });
    el.addEventListener('focus', () => { focused = g; });
    el.addEventListener('blur', () => { if (focused === g) focused = -1; });
  });

  // ---------- the voices (scenes.js voices): the clients' testimonials, one at a time ----------
  // A new one every VOICE ms while the scene is on screen, the one before fading as it comes in, a dot
  // under them filling as its time runs. The mouse resting on them, or the keyboard among them, holds the
  // one on screen; the pause button stops them until played again (with reduced motion they start
  // stopped, and change only when asked). As each comes in, the page is signed again (the scene's idle,
  // restarted: frame()). Screen readers hear a testimonial when it changes while held (its buttons), not
  // on the timer (aria-live off while they turn by themselves)
  const VOICE = 8000;
  const voices = (() => {
    const vi = SCENES.findIndex(s => s.id === 'voices'), box = vi >= 0 && articles[vi] ? articles[vi].querySelector('.xp-voices') : null;
    if (!box) return null;
    const qs = [...box.querySelectorAll('.xp-q')], dots = [...box.querySelectorAll('.xp-qdots i')], bars = dots.map(d => d.firstElementChild);
    const live = box.querySelector('.xp-qs'), pause = box.querySelector('.xp-qpause');
    let at = 0, left = VOICE, stopped = !motion, hover = false, focus = false, held = null, bar = '';
    const setStopped = v => {
      stopped = v; box.classList.toggle('stopped', v);
      pause.setAttribute('aria-label', v ? 'Play the testimonials' : 'Pause the testimonials');
    };
    function show(j) {
      at = (j + qs.length) % qs.length; left = VOICE;
      qs.forEach((q, n) => q.classList.toggle('on', n === at));
      dots.forEach((d, n) => d.classList.toggle('on', n === at));
      bars.forEach(b => { b.style.transform = ''; }); bar = '';
      if (idleScene === vi) idleFrom = time;   // the page signed again
    }
    setStopped(stopped);
    box.querySelector('.xp-qprev').addEventListener('click', () => show(at - 1));
    box.querySelector('.xp-qnext').addEventListener('click', () => show(at + 1));
    pause.addEventListener('click', () => setStopped(!stopped));
    box.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') hover = true; });
    box.addEventListener('pointerleave', () => { hover = false; });
    box.addEventListener('focusin', e => { focus = e.target.matches(':focus-visible'); });
    box.addEventListener('focusout', e => { if (!box.contains(e.relatedTarget)) focus = false; });
    return {
      // each frame: k, the scene on screen; dt, seconds since the last frame
      tick(k, dt) {
        const h = stopped || hover || focus || k !== vi;
        if (h !== held) { held = h; live.setAttribute('aria-live', h ? 'polite' : 'off'); }
        if (h) return;
        left -= dt * 1000;
        if (left <= 0) { show(at + 1); return; }
        const t = `scaleX(${(1 - left / VOICE).toFixed(3)})`;
        if (t !== bar) { bar = t; bars[at].style.transform = t; }
      },
    };
  })();

  // ---------- the opening's purpose, vision and mission (scenes.js open.cycle), in turn ----------
  // Each holds the screen for its hold (seconds), the picture its shape; then the next comes in and the
  // particles move to its shape over MORPH ms (frame()). The mouse resting on the statements, or the keyboard
  // among them, holds the one on screen; a statement's name brings it at once; the pause button stops them
  // until played again (with reduced motion they start stopped, and a name swaps the shape without the
  // flight). They turn only while the opening holds the screen, written and still: a change under way when
  // the reader scrolls on lands on the nearer of its two shapes
  const MORPH = 2600;
  const CYCLE = SCENES[OPEN].cycle || null;
  const hero = (() => {
    const box = CYCLE && articles[OPEN] ? articles[OPEN].querySelector('.xp-pvm') : null;
    if (!box) return null;
    const items = [...box.querySelectorAll('.xp-pvm-list > li')], names = items.map(li => li.querySelector('.xp-pvm-k')), bars = names.map(b => b.querySelector('b'));
    const live = box.querySelector('.xp-pvm-list'), pause = box.querySelector('.xp-pvm-pause');
    const st = { cur: 0, next: -1, t: 0, n: 0 };   // (n: how many statements have come in since the first)
    let left = CYCLE[0].hold, stopped = !motion, hover = false, focus = false, held = null, bar = '';
    const setStopped = v => {
      stopped = v; box.classList.toggle('stopped', v);
      pause.setAttribute('aria-label', v ? 'Play the statements' : 'Pause the statements');
    };
    // the words show j: its name marked, its rule empty
    const mark = j => {
      items.forEach((li, n) => li.classList.toggle('on', n === j));
      names.forEach((b, n) => b.setAttribute('aria-pressed', n === j ? 'true' : 'false'));
      bars.forEach(b => { b.style.transform = ''; }); bar = '';
    };
    const land = () => { st.cur = st.next; st.next = -1; st.t = 0; st.n++; left = CYCLE[st.cur].hold; idleScene = -1; };
    // to j: the words at once, the shape over MORPH (at once where it keeps its shape, with reduced motion,
    // or without the 3D); its action as it comes in starts as it lands
    function go(j) {
      j = (j + CYCLE.length) % CYCLE.length;
      if (st.next >= 0) land();
      mark(j);
      if (j === st.cur) { left = CYCLE[j].hold; return; }
      st.next = j; st.t = 0;
      if (!motion || !world || CYCLE[j].form === CYCLE[st.cur].form) land();
    }
    setStopped(stopped);
    names.forEach((b, j) => b.addEventListener('click', () => go(j)));
    pause.addEventListener('click', () => setStopped(!stopped));
    box.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') hover = true; });
    box.addEventListener('pointerleave', () => { hover = false; });
    box.addEventListener('focusin', e => { focus = e.target.matches(':focus-visible'); });
    box.addEventListener('focusout', e => { if (!box.contains(e.relatedTarget)) focus = false; });
    return {
      st,
      // each frame: on, whether the opening holds the screen, written and still; dt, seconds since the last frame
      tick(on, dt) {
        if (st.next >= 0) {
          if (!on) { if (st.t < .5) { st.next = -1; st.t = 0; mark(st.cur); } else land(); return; }
          st.t += dt * 1000 / MORPH;
          if (st.t >= 1) land();
          return;
        }
        const h = !on || stopped || hover || focus;
        if (h !== held) { held = h; live.setAttribute('aria-live', h ? 'polite' : 'off'); }
        if (h) return;
        left -= dt;
        if (left <= 0) { go(st.cur + 1); return; }
        const t = `scaleX(${(1 - left / CYCLE[st.cur].hold).toFixed(3)})`;
        if (t !== bar) { bar = t; bars[st.cur].style.transform = t; }
      },
      form: () => CYCLE[st.cur].form,   // (while a change is under way, the shape it leaves)
      changing: () => st.next >= 0,
    };
  })();
  // the shape a scene shows: the opening's is the statement's on screen
  const formAt = i => (i === OPEN && hero ? hero.form() : SCENES[i].form);

  // ---------- the 3D world, loaded on its own ----------
  let world = null, W2 = 0, H2 = 0, CW = 0, CH = 0;   // the stage (the frame the shots are framed for), and the canvas (as tall as the screen gets)
  // the site's loader (SiteLoader.astro, Base's loader="wait") covers the page while the film gets
  // ready: the film reports its progress to it and says when it is ready, and shows itself as it lifts
  // (none with ?static: the film shows at once)
  const SL = window.mewritLoader;
  let progress = 6, loaderOut = !SL || STATIC, outAt = 0;
  const setProgress = v => {
    progress = Math.max(progress, v);
    if (SL) { SL.p = progress / 100; if (progress >= 100) SL.ready = true; }
  };
  function sizeUp() {
    W2 = stage.clientWidth; H2 = stage.clientHeight; CW = canvas.clientWidth || W2; CH = canvas.clientHeight || H2;
    buildKeys(W2, H2);
    // the labels' sizes, measured together now rather than one by one as each first shows, which
    // would force a layout in the middle of a frame
    callouts.forEach(c => { c.sw = c.el.lastChild.offsetWidth; c.sh = c.el.lastChild.offsetHeight; });
    if (world) world.resize(CW, CH);
  }
  const ro = new ResizeObserver(sizeUp);
  ro.observe(stage); ro.observe(canvas);
  sizeUp();
  if (document.fonts) document.fonts.ready.then(sizeUp);   // the words' width, in their own fonts
  // every formation a scene takes goes up to the GPU before it is needed, one a frame, while the
  // loading screen is up (the page is drawn from the first frame): the last quarter of the counter
  const warmQ = [...new Set([F.DUST, ...SCENES.map(s => s.form), ...(CYCLE || []).map(c => c.form)])].filter(f => f !== SCENES[OPEN].form), WARM_N = warmQ.length;
  let warmReady = false;
  const warmOne = () => { const f = warmQ.shift(); try { world.warm(f); } finally { setProgress(100 - 25 * warmQ.length / WARM_N); } };
  // colour review switches: ?night=2B4A92,1C3472 &paper=F5EFE6,EFE6D8 &inkc=24304F (hex, no #)
  function lookFromUrl() {
    const q = new URLSearchParams(location.search), hex = v => (v || '').split(',').filter(h => /^[0-9a-f]{6}$/i.test(h)).map(h => '#' + h), look = {};
    if (hex(q.get('night')).length === 2) look.night = hex(q.get('night'));
    if (hex(q.get('paper')).length === 2) look.paper = hex(q.get('paper'));
    if (hex(q.get('inkc')).length === 1) look.inkColor = hex(q.get('inkc'))[0];
    if (['aces', 'neutral', 'agx'].includes(q.get('tm'))) look.toneMapping = q.get('tm');   // the frame's tone mapping (none by default: &tm=aces)
    return look;
  }
  import('./world.js').then(({ createWorld }) => {
    setProgress(55);
    world = createWorld(canvas, { N, dpr: Math.min(devicePixelRatio || 1, big ? 2 : 1.75), bloomScale: big ? 1 : .5, trails: big && !!motion, compact, day: DAY, look: lookFromUrl() });
    world.resize(CW, CH);
    buildKeys(W2, H2);   // the shapes' boxes come with the world
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); world = null; sec.classList.add('xp-nogl'); });
    setProgress(70);
    requestAnimationFrame(() => {   // compile the shaders and draw once while the loading screen still covers the page
      try { frame(0, performance.now()); world && world.compile(); } catch (err) { console.warn('[xp]', err); }
      warmReady = true;
      setProgress(75);
    });
  }).catch(err => { console.warn('[xp] no 3D:', err); world = null; sec.classList.add('xp-nogl'); setProgress(100); });

  // ---------- where the reader comes back to ----------
  // A refresh (or coming back with the browser's back and forward) returns to where the reader was in
  // the film, kept in this tab for half an hour; any other arrival starts at the top. While the loader
  // covers the page the film waits at the top, the scroll locked; as it lifts ('mewrit:loaderout') the
  // film is put where the reader was at once (no flight from the top) and shows itself there: the dust
  // gathers into that scene's shape, and on the opening the page writes itself
  // A link to a place in the film (/#who, /#training: the menus' links; index.astro gives those scenes
  // their ids) opens the film there; on this page it goes there at once, through the film
  const anchors = new Map();
  articles.forEach((a, i) => { if (a && a.id) anchors.set(a.id, i); });
  const sceneOf = hash => { const i = anchors.get(decodeURIComponent((hash || '').slice(1))); return i === undefined ? -1 : i; };
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[href*="#"]');
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const u = new URL(a.href, location.href), i = sceneOf(u.hash);
    if (u.origin !== location.origin || u.pathname !== location.pathname || i < 0) return;
    e.preventDefault();
    warpTo(i);
  });
  const PLACE = 'mewrit-home-place';
  let backTo = 0;
  try {
    const nav = ((performance.getEntriesByType && performance.getEntriesByType('navigation')[0]) || {}).type;
    const s = JSON.parse(sessionStorage.getItem(PLACE) || 'null');
    if ((nav === 'reload' || nav === 'back_forward') && s && s.P > .02 && Date.now() - s.t < 1800000) backTo = Math.min(S + 1, s.P);
    else if (sceneOf(location.hash) >= 0) backTo = sceneOf(location.hash) + .5;
  } catch (e) { /* storage off */ }
  addEventListener('pagehide', () => { try { sessionStorage.setItem(PLACE, JSON.stringify({ P: loaderOut ? Pr : backTo, t: Date.now() })); } catch (e) { /* storage off */ } });
  function loaderLifts() {
    if (loaderOut) return;
    root.classList.remove('xp-lock');
    if (backTo > 0) window.scrollTo({ top: Math.round(scrollFor(backTo)), behavior: 'instant' });
    Pr = targetP();
    loaderOut = true; outAt = performance.now();
  }
  if (!loaderOut) {
    root.classList.add('xp-lock');
    window.scrollTo(0, 0);
    document.addEventListener('mewrit:loaderout', loaderLifts);
  }

  // ---------- the pointer, anywhere on the page (the canvas is behind all of it) ----------
  const ptr = { x: 0, y: 0, on: 0, s: 0, px: 0, py: 0 };
  if (matchMedia('(hover: hover) and (pointer: fine)').matches && motion) {
    addEventListener('pointermove', e => { ptr.x = e.clientX / (CW || innerWidth) * 2 - 1; ptr.y = -(e.clientY / (CH || innerHeight) * 2 - 1); ptr.on = 1; }, { passive: true });
    document.addEventListener('pointerout', e => { if (!e.relatedTarget) ptr.on = 0; });   // gone from the window
  }

  // ---------- every frame ----------
  let Pr = 0, time = 0, last = 0, raf = 0, tailNow = 0, faded = '', dayCss = '', idleScene = -1, idleFrom = 0;
  const spinAcc = new Float64Array(Object.keys(F).length), pt = [0, 0, 0];   // how far each formation has turned
  const inPair = new Uint8Array(spinAcc.length);   // which formations were on screen last frame
  const st8 = {};
  // what the tail fades away (the canvas stays: its dust is the backdrop from here on)
  const fading = ['.xp-hud', '.xp-callouts', '.xp-scenes', '.xp-shade', '.xp-frame'].map(q => sec.querySelector(q)).filter(Boolean);
  function frame(dt, now) {
    const Pt = targetP();
    Pr = motion ? Pr + (Pt - Pr) * (1 - Math.exp(-dt * 5.5)) : Pt;
    const speed = Math.min(1, Math.abs(Pt - Pr) * 2.2) * motion;   // how fast the reader is scrolling, roughly
    if (Math.abs(Pt - Pr) < 1e-4) Pr = Pt;
    time += dt;
    // the film ends at the close: past it the scroll only runs on to the page's end, where the foot opens
    // (foot.js); nothing dissolves
    const P = Math.min(S, Pr), tail = 0;
    tailNow = clamp(Pr - S);
    let { k, a, b, m } = at(P), wt = -1;
    if (warp) {
      wt = clamp((now - warp.t0) / warp.dur);
      if (wt >= 1 || Math.abs(Pt - warp.P1) > .35) { warp = null; wt = -1; }   // done, or the reader scrolled on
      else { a = warp.a; b = warp.b; m = wt; k = wt < .5 ? warp.a : warp.b; }
    }
    if (loaderOut) activate(k);   // the words wait for the loading screen to lift
    const rev = revAt(k, wt >= 0 && k === warp.b ? warp.P1 : P, now);
    updateWords(now, rev);
    if (voices) voices.tick(loaderOut && m === 0 && wt < 0 && tailNow === 0 ? k : -1, dt);   // (the testimonials turn only while their scene holds the screen)
    if (hero) hero.tick(loaderOut && k === OPEN && m === 0 && wt < 0 && tailNow === 0 && rev >= 1.1, dt);   // (and the opening's statements while it does, written)
    if (hint) hint.classList.toggle('gone', Pr > .15);
    if (topBtn && (Pr > .9) !== topOn) { topOn = Pr > .9; topBtn.classList.toggle('on', topOn); }   // (the foot's way back to the top, once past the opening)
    fills.forEach((f, j) => {
      if (!f) return;
      const [s0, s1] = spans[j], out = P >= s1;
      if (out !== passed[j]) { passed[j] = out; f.style.transformOrigin = out ? 'right center' : ''; }
      const t = `scaleX(${(out ? 1 - clamp((P - s1) / (2 * W)) : clamp((P - s0) / (s1 - s0))).toFixed(4)})`;
      if (t !== filled[j]) { filled[j] = t; f.style.transform = t; }   // written only when it changes: a rewrite restyles
    });
    // past the last scene the stage's layers fade away; gone, they take no pointer (xp.css)
    const fo = tail > 0 ? (1 - tail).toFixed(3) : '';
    if (fo !== faded) { faded = fo; fading.forEach(el => { el.style.opacity = fo; }); stage.classList.toggle('xp-gone', tail > .6); }
    if (!world || !W2) return;

    // the shapes: which two, how far between them, how far revealed, how they turn
    const A = SCENES[a], B = SCENES[b], fa = formAt(a), fb = formAt(b), same = fa === fb;
    // a shape that comes on screen starts as it was framed (unturned), whatever it turned the last time
    for (let f = 0; f < inPair.length; f++) { const on = f === fa || f === fb ? 1 : 0; if (on && !inPair[f]) spinAcc[f] = 0; inPair[f] = on; }
    [fa, fb].forEach((f, j) => { if (j && same) return; const sa = fa === f ? A.spin || 0 : null, sb = fb === f ? B.spin || 0 : null; spinAcc[f] += dt * motion * (sa === null ? sb : sb === null ? sa : mix(sa, sb, m)); });
    // a shape that turns (spin) turns slowly on its own, always the same way, about the upright or the
    // axis its scene names (axis); nothing rocks or turns with the scroll
    const spinOf = i => { const s = SCENES[i]; return spinAcc[s.form] + (s.spinFrom || 0); };
    const ia = same ? k : a, ib = same ? k : b;
    let from = fa, to = fb, morph = same ? 0 : m, rf = revAt(a, P, now), rt = revAt(b, wt >= 0 ? warp.P1 : P, now), sf = spinOf(ia), stt = spinOf(ib), flow = 1.6;
    if (same) { from = to = fa; rf = rt = rev; }
    // the opening's statements in turn (the hero): its shape moving to the next one's, on time
    let hs = 0;
    if (hero && hero.changing() && a === OPEN && b === OPEN && wt < 0) {
      const t = clamp(hero.st.t);
      to = CYCLE[hero.st.next].form; morph = t; rf = rt = Math.max(1, rev); hs = Math.sin(Math.PI * t) * motion; flow = 1.8;
    }
    // as the site's loader lifts, the dust gathers into the shape of the scene on screen (the opening's
    // purpose, or wherever the reader came back to); under the loader it waits as dust
    const gather = !loaderOut ? 0 : !outAt || !motion ? 1 : clamp((now - outAt - 100) / 1300);
    if (gather < 1 && a === b && wt < 0) { from = F.DUST; to = formAt(a); morph = motion ? ease(gather) : gather > .3 ? 1 : 0; rf = 1; rt = revAt(a, P, now); flow = 2.6; }
    // past the close, the tail: the globe dissolves into the dust, which stays
    if (tail > 0) { from = SCENES[S - 1].form; to = F.DUST; morph = tail; rf = rev; rt = 1; stt = 0; }
    world.setPair(from, to, F.STREAMS);

    // the camera, with a slow sway and a little parallax from the pointer
    // (in a jump, from the shot the reader left to the one the jump lands on)
    const v = wt >= 0 ? (() => { const va = camAt(warp.P0), vb = camAt(warp.P1), e = ease(wt); return va.map((x, j) => x + (vb[j] - x) * e); })() : camAt(P), kk = ease(m), te = ease(tail);
    // in the tail it eases back, and up a little, and the picture comes to the middle
    if (te > 0) {
      const dx = v[0] - v[3], dy = v[1] - v[4], dz = v[2] - v[5], d = Math.hypot(dx, dy, dz) || 1;
      v[0] += dx / d * 7 * te; v[1] += dy / d * 7 * te + 2.5 * te; v[2] += dz / d * 7 * te; v[7] *= 1 - te; v[8] *= 1 - te;
    }
    ptr.s += ((ptr.on ? 1 : 0) - ptr.s) * (1 - Math.exp(-dt * 3));
    ptr.px += (ptr.x * ptr.s - ptr.px) * (1 - Math.exp(-dt * 2.5)); ptr.py += (ptr.y * ptr.s - ptr.py) * (1 - Math.exp(-dt * 2.5));
    // (no idle sway: only the pointer's parallax on computers)
    const free = 1 - mix(A.still ? 1 : 0, B.still ? 1 : 0, kk);   // (none in a still scene: its shapes stand in their tiles)
    const pos = [v[0] + ptr.px * .7 * motion * free, v[1] + ptr.py * .4 * motion * free, v[2]];
    const surge = same || gather < 1 ? 0 : Math.sin(Math.PI * m) * motion;   // mid-change: the view widens a touch
    world.camera(pos, [v[3], v[4], v[5]], v[6] + surge * 5, v[7], v[8], H2);
    world.pointer(ptr.x, ptr.y, ptr.s * .9 * free);   // (not in a still scene: the pointer on a tile would push its shape apart)

    // the look: blended between the two scenes, and into the plain night of the tail
    const bgB = te > 0 ? TAIL.bg : B.bg, glowB = te > 0 ? TAIL.glow : B.glow, lk = te > 0 ? te : kk;
    const pickOn = from === F.CHOICE && to === F.CHOICE && m === 0 && tail === 0;
    Object.assign(st8, {
      time, motion, flow, morph, trails: Math.max(motion * (gather < 1 ? .8 * (1 - gather) : .82 * Math.max(surge, hs)), speed * .72), aberr: .012 + Math.max(surge, hs) * .045 + speed * .03, revealFrom: rf, revealTo: rt, spinFrom: sf, spinTo: stt,
      axisFrom: SCENES[ia].axis || UP, axisTo: SCENES[ib].axis || UP, pivotFrom: SCENES[ia].pivot || ORIGIN, pivotTo: SCENES[ib].pivot || ORIGIN,
      size: (big ? .056 : .07) * mix(A.size || 1, B.size || 1, kk) * mix(1, TAIL.size, te), gain: (big ? .52 : .78) * mix(A.gain || 1, B.gain || 1, kk) * mix(1, TAIL.gain, te),
      k: lk, bgA: A.bg, bgB, glowA: A.glow, glowB, glow: mix(A.glow[1], glowB[1], lk), glowAt: [.5 + v[7], 1 - H2 * (.5 - v[8]) / (CH || H2)], grid: mix(A.grid || 0, B.grid || 0, kk) * (1 - te),
      floor: mix(A.floor ? A.floor[1] : 0, B.floor ? B.floor[1] : 0, kk), floorY: mix((A.floor || B.floor || [-2.2])[0], (B.floor || A.floor || [-2.2])[0], kk),
      orbit: mix(A.orbit || 0, B.orbit || 0, kk) * (1 - te), bloom: mix(mix(A.bloom || .7, B.bloom || .7, kk), TAIL.bloom, te),
      pick: hovered >= 0 ? hovered : focused, pickOn: pickOn ? 1 : 0, dust: mix(1, TAIL.dust, te),
      // the light (scenes.js light): blended between the two scenes as the shape changes, back to the
      // night in the tail; world.js passes through the dawn on the way
      day: DAY ? 1 : mix(mix(A.light || 0, B.light || 0, kk), 0, te),
      raw: mix(A.raw || 0, B.raw || 0, kk),   // a sky given as it is (the practices' dusk indigo)
    });
    // the scene's small action at rest (scenes.js idle; world.js uIdle): once its shape is drawn and
    // still, after a moment, and again every few seconds; it stops the moment the scene changes
    // (the opening's is its statement's, as that statement comes in: none at first, as the shape has just
    // written itself, and none while a shape changes)
    const IS = k === OPEN && hero ? (hero.changing() || !hero.st.n ? null : CYCLE[hero.st.cur].idle) : SCENES[k].idle;
    let idleOn = 0;
    if (IDLE && motion && IS && m === 0 && wt < 0 && gather >= 1 && rev >= .99) {
      if (idleScene !== k) { idleScene = k; idleFrom = time + 1.2; }
      const t = time - idleFrom;
      if (t > 0) {
        // (every 0: once, then again only when asked: the voices, as each testimonial comes in)
        const n = IS.every ? Math.floor(t / IS.every) : 0, ph = IS.every ? t - n * IS.every : t, [r0, r1] = IS.range, il = st8.idle || (st8.idle = [0, 0, -1, 0]);
        if (IS.mode === 'rewrite') {
          // a stretch faded back over FADE seconds, then the pen writes it again; the next time, the next stretch
          const FADE = .6, segs = Math.max(1, Math.floor((r1 - r0) / IS.len)), k0 = r0 + (n % segs) * IS.len, k1 = k0 + IS.len;
          il[0] = k0; il[1] = k1;
          if (ph < FADE) { il[2] = k0 - .01; il[3] = ph / FADE; }
          else if (ph < FADE + IS.take) { il[2] = k0 + (ph - FADE) / IS.take * IS.len; il[3] = 1; }
          else { il[2] = k1 + .2; il[3] = 0; }
        } else {
          // only the pen's front, through the whole range
          il[0] = r0; il[1] = r1; il[3] = 0;
          il[2] = ph < IS.take ? r0 + ph / IS.take * (r1 - r0) : -1;
        }
        idleOn = 1;
      }
    } else idleScene = -1;
    st8.idleOn = idleOn;
    // the shades behind the words, the labels and the bar take the light of the words on screen (xp.css:
    // data-light); the words swap mid-change, as the light passes its middle
    const dl = st8.day > .5 ? 'day' : 'night';
    if (dl !== dayCss) { dayCss = dl; stage.dataset.light = dl; }
    world.set(st8);
    world.render();

    // the labels: the scene's own, once its shape is settled and revealed far enough. Each goes to
    // the side of its point it asks for, or the other side if that one would land on a label
    // already placed, the words, the figures panel, the rail or the header; if neither has room it
    // waits hidden
    const settled = m === 0 && tail === 0 && gather >= 1, placed = [];
    const clash = (q, list, mg) => list.some(o => q[0] < o[2] + mg && q[2] > o[0] - mg && q[1] < o[3] + mg && q[3] > o[1] - mg);
    callouts.forEach(c => {
      let on = settled && c.i === k && rev >= c.min && !(small && c.phone === false) && (c.cyc === undefined || (!!hero && !hero.changing() && hero.st.cur === c.cyc));
      if (on || c.on) {
        const s = SCENES[c.i], anchor = world.anchors(c.cyc === undefined ? s.form : CYCLE[c.cyc].form)[c.at];
        if (anchor) {
          const p = turnAbout(anchor, spinOf(c.i), s.axis, s.pivot);
          if (c.facing && !world.facing(p)) on = false;
          world.project(p, pt);
          if (pt[2] > 1 || pt[0] < 24 || pt[0] > W2 - 24 || pt[1] < headPx + 16 || pt[1] > H2 - 70) on = false;   // off the stage, or under the header or the practices
          const tf = `translate3d(${Math.round(pt[0])}px,${Math.round(pt[1])}px,0)`;
          if (tf !== c.tf) { c.tf = tf; c.el.style.transform = tf; }   // written only when it moves a whole pixel
          if (on) {
            if (!c.sw) { c.sw = c.el.lastChild.offsetWidth; c.sh = c.el.lastChild.offsetHeight; }
            const dx = c.dx || 16, dy = c.dy || 12, pref = c.side || 'r';
            const at = sd => { const x0 = sd === 'l' ? pt[0] - dx - c.sw : pt[0] + dx; return [x0, pt[1] - dy - c.sh, x0 + c.sw, pt[1] - dy]; };
            const side = [pref, pref === 'r' ? 'l' : 'r'].find(sd => { const q = at(sd); return q[0] >= 10 && q[2] <= W2 - 10 && !clash(q, placed, 6) && !clash(q, avoid[c.i] || [], 4); });
            if (!side) on = false;
            else { placed.push(at(side)); if (c.el.dataset.side !== side) c.el.dataset.side = side; }
          }
        } else on = false;
      }
      if (on !== c.on) { c.on = on; c.el.classList.toggle('on', on); }
    });
  }
  // the canvas is behind the whole page, so it draws as long as the page is in view; past the
  // experience only the dust drifts, and phones draw it every other frame there
  let skip = false;
  function loop(now) {
    raf = 0;
    if (document.hidden) return;
    raf = requestAnimationFrame(loop);
    if (tailNow >= 1 && !big && (skip = !skip)) return;
    const dt = last ? Math.min(.05, (now - last) / 1000) : .016;
    last = now;
    try { frame(dt, now); } catch (err) { console.warn('[xp]', err); }
    if (world && warmReady && warmQ.length) warmOne();
  }
  const wake = () => { if (!raf && !document.hidden) { last = 0; raf = requestAnimationFrame(loop); } };
  document.addEventListener('visibilitychange', wake);
  wake();

  // review and test hook
  window.mewritXp = {
    get P() { return Pr; }, get scene() { return SCENES[active] && SCENES[active].id; }, get ready() { return !!world && loaderOut; },
    get tail() { return tailNow; }, get warmed() { return WARM_N - warmQ.length; }, get layout() { return layout; }, get targets() { return targets; }, get pick() { return hovered >= 0 ? hovered : focused; }, get outAt() { return outAt; },
    settle() { Pr = targetP(); }, scrollFor, scenes: SCENES.map(s => s.id), N,
    // the active shape's box as it projects on the stage now, [left, top, right, bottom] in px
    shapeRect() {
      if (!world || active < 0) return null;
      const s = SCENES[active], b = s.box || world.box(s.form), r = [1e9, 1e9, -1e9, -1e9], q = [0, 0, 0];
      for (let i = 0; i < 8; i++) {
        const c = [b.c[0] + (i & 1 ? .5 : -.5) * b.size[0], b.c[1] + (i & 2 ? .5 : -.5) * b.size[1], b.c[2] + (i & 4 ? .5 : -.5) * b.size[2]];
        world.project(c, q);   // unturned, as fitted (the shapes that turn are centred on their axis)
        r[0] = Math.min(r[0], q[0]); r[1] = Math.min(r[1], q[1]); r[2] = Math.max(r[2], q[0]); r[3] = Math.max(r[3], q[1]);
      }
      return r;
    },
  };
}
