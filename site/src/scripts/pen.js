/* The pen's line under selected words (the user, 2026-10-29: "when we select something or text it draws a
   bright orange underline under the selected text like we do in a real notebook with a real pen"). Once a
   reader has selected some words (the mouse button let go, or the selection still for a moment, as a
   finger's or the keys' is), the pen draws an orange line under each line of them, one after another, left
   to right, each a little uneven as a hand's line is. The lines keep to the words as the page scrolls or the
   words move, hide where the words are covered or faded out, and lift away when the selection goes. Not for
   words in a field (they keep the field's own look), not over more than 30 lines (a whole page selected is
   not underlined), and drawn at once, without the drawing, where motion is unwelcome. The pointer itself is
   the logo's pen (src/styles/pen.css, which also styles these lines). */
const NS = 'http://www.w3.org/2000/svg';
const MAX_LINES = 30, MAX_PARTS = 240;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
let layer = null, parts = [], lines = [], drawnFor = null, settle = 0, raf = 0, tick = 0, held = false;

// the selection as it stands, to tell a new one from the same one
const where = s => (s && s.rangeCount ? [s.anchorNode, s.anchorOffset, s.focusNode, s.focusOffset] : null);
const same = (a, b) => !!a && !!b && a.every((v, i) => v === b[i]);

// each text node the selection touches, as a range of its own selected part (an element wholly inside the
// selection would give the box of the whole element, not the lines of its words); null for a great many
function textParts(range) {
  const c = range.commonAncestorContainer, root = c.nodeType === 3 ? c.parentNode : c;
  if (!root) return [];
  const out = [];
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: n => (n.nodeValue.trim() && range.intersectsNode(n) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
  });
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const r = document.createRange();
    r.selectNodeContents(n);
    if (n === range.startContainer) r.setStart(n, range.startOffset);
    if (n === range.endContainer) r.setEnd(n, range.endOffset);
    if (!r.collapsed && r.toString().trim()) out.push(r);
    if (out.length > MAX_PARTS) return null;
  }
  return out;
}

// words kept for screen readers only (.sr-only: a box of 1px, clipped) still lay out at full length, as one
// long line from where their box stands: not the words on the screen (the user's frame, 2026-10-29: the
// home page's title, whose hidden copy ran its line far past "Writing")
function unseen(el, memo) {
  if (memo.has(el)) return memo.get(el);
  const k = el.getBoundingClientRect(), cs = getComputedStyle(el);
  const v = k.width <= 2 || k.height <= 2 || cs.clip === 'rect(0px, 0px, 0px, 0px)' || /inset\(50%/.test(cs.clipPath);
  memo.set(el, v);
  return v;
}
// the lines the words stand on, on the screen: each part's boxes (one to a line it runs over), those side by
// side on one line made one
function measure(ps) {
  const boxes = [], memo = new Map();
  for (const r of ps) {
    const el = r.startContainer.parentElement;
    if (!el || unseen(el, memo)) continue;
    for (const b of r.getClientRects()) if (b.width >= 2 && b.height >= 6) boxes.push({ l: b.left, r: b.right, t: b.top, b: b.bottom, el });
  }
  boxes.sort((p, q) => p.b - q.b || p.l - q.l);
  const out = [];
  for (const k of boxes) {
    const h = k.b - k.t;
    const L = out.find(o => Math.abs(o.b - k.b) < .35 * h && k.l <= o.r + .8 * h && k.r >= o.l - .8 * h);
    if (!L) { out.push({ l: k.l, r: k.r, t: k.t, b: k.b, els: [k.el] }); continue; }
    L.l = Math.min(L.l, k.l); L.r = Math.max(L.r, k.r); L.t = Math.min(L.t, k.t); L.b = Math.max(L.b, k.b);
    if (!L.els.includes(k.el)) L.els.push(k.el);
  }
  return out.sort((p, q) => p.t - q.t || p.l - q.l);
}
const common = els => els.reduce((a, b) => { let x = a; while (x && !x.contains(b)) x = x.parentElement; return x || document.body; });

// whether a line's words can be seen: not faded out or hidden, on the screen, and not under something else
// (the header, a panel)
function shown(m) {
  const el = common(m.els);
  if (el.checkVisibility && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
  const x = (m.l + m.r) / 2, y = (m.t + m.b) / 2;
  if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return false;
  const hit = document.elementFromPoint(x, y);
  return !!hit && (el.contains(hit) || hit.contains(el));
}
// words in a light colour stand on the night: their line glows
function onNight(el) {
  const c = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(getComputedStyle(el).color);
  return !!c && (.2126 * c[1] + .7152 * c[2] + .0722 * c[3]) / 255 > .6;
}
// a pen's line under the words: set down a hair low, a slight sway along the way, lifting a touch at the end
function pathOf(m, s) {
  const h = m.b - m.t, y = m.b - .1 * h + 1, x0 = m.l - 1.5, x1 = m.r + 2, w = x1 - x0;
  const j = k => (s[k] - .5) * Math.min(2.6, .12 * h);
  const f = v => v.toFixed(1);
  return `M${f(x0)} ${f(y + j(0) + .7)}C${f(x0 + w / 3)} ${f(y + j(1))} ${f(x0 + 2 * w / 3)} ${f(y + j(2))} ${f(x1)} ${f(y + j(3) - .5)}`;
}

function draw(animate = true) {
  clearTimeout(settle);
  const s = getSelection();
  if (!s || !s.rangeCount || s.isCollapsed) return;
  const a = document.activeElement;
  if (a && (a.matches('input, textarea, select') || a.isContentEditable)) return;
  const ps = textParts(s.getRangeAt(0));
  if (!ps || !ps.length) return;
  const ms = measure(ps);
  if (!ms.length || ms.length > MAX_LINES) return;
  if (!layer) {
    layer = document.createElementNS(NS, 'svg');
    layer.setAttribute('class', 'pen-layer');
    layer.setAttribute('aria-hidden', 'true');
    document.body.appendChild(layer);
  }
  parts = ps; drawnFor = where(s);
  // (the pen's pace: about 1.25px a millisecond, a line in at least .18 s; all of them in at most 1.4 s)
  const durs = ms.map(m => Math.max(180, (m.r - m.l) / 1.25));
  const k = Math.min(1, 1400 / durs.reduce((x, y) => x + y, 0));
  let at = 0;
  lines = ms.map((m, i) => {
    const seed = [Math.random(), Math.random(), Math.random(), Math.random()];
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('pathLength', '1');
    p.setAttribute('d', pathOf(m, seed));
    if (onNight(common(m.els))) p.setAttribute('class', 'pen-glow');
    p.style.visibility = shown(m) ? '' : 'hidden';
    layer.appendChild(p);
    if (animate && !reduce.matches && p.animate) {
      const d = durs[i] * k;
      p.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: d, delay: at, easing: 'cubic-bezier(.45,.05,.3,1)', fill: 'backwards' });
      at += d * .92;
    }
    return { p, seed };
  });
  clearInterval(tick);
  tick = setInterval(follow, 400);   // (for words that move or fade by themselves, not with a scroll)
}

function clear(fade = true) {
  clearInterval(tick); cancelAnimationFrame(raf);
  for (const { p } of lines) {
    if (fade && !reduce.matches && p.animate) p.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'ease-out', fill: 'forwards' }).finished.then(() => p.remove(), () => p.remove());
    else p.remove();
  }
  lines = []; parts = []; drawnFor = null;
}

// the lines kept to their words: moved with them, hidden where they cannot be seen; drawn again at once if
// the words have wrapped anew
function follow() {
  if (!lines.length) return;
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(() => {
    if (!lines.length) return;
    const ms = measure(parts);
    if (ms.length !== lines.length) { clear(false); draw(false); return; }
    ms.forEach((m, i) => { const L = lines[i]; L.p.setAttribute('d', pathOf(m, L.seed)); L.p.style.visibility = shown(m) ? '' : 'hidden'; });
  });
}

document.addEventListener('selectionchange', () => {
  const s = getSelection();
  if (drawnFor && same(where(s), drawnFor)) return;   // (the same selection: its lines stay)
  if (lines.length) clear();
  clearTimeout(settle);
  if (!s || !s.rangeCount || s.isCollapsed) return;
  // (drawn once the mouse button is let go; a finger's or the keys' selection once it has been still a moment)
  settle = setTimeout(draw, held ? 1200 : 350);
});
addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button === 0) held = true; }, true);
addEventListener('pointerup', e => {
  if (e.pointerType !== 'mouse' || !held) return;
  held = false;
  const s = getSelection();
  if (!s || !s.rangeCount || s.isCollapsed || (drawnFor && same(where(s), drawnFor))) return;
  clearTimeout(settle);
  settle = setTimeout(draw, 30);
}, true);
addEventListener('scroll', follow, { capture: true, passive: true });
addEventListener('resize', follow);
