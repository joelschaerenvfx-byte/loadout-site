// The homepage's live pieces: the set table, the bar and its ruler, the percent ladder, the
// closer look, the month's plate, the tones.
(() => {
  'use strict';
  const reduceQuery = matchMedia('(prefers-reduced-motion: reduce)');
  let reduce = reduceQuery.matches;
  reduceQuery.addEventListener?.('change', e => { reduce = e.matches; });
  const wait = ms => new Promise(r => setTimeout(r, ms));

  /* ---------- Things settle in as they scroll into view ---------- */
  const io = new IntersectionObserver(entries => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }, { rootMargin: '0px 0px -8% 0px' });
  document.querySelectorAll('.rise').forEach(n => io.observe(n));

  /* ---------- Local nav: a hairline once the page moves under it, dark over a black band ---------- */
  const nav = document.getElementById('localnav');
  const darkBands = [...document.querySelectorAll('[data-dark]')];
  // The browser's own bar follows: black over the dark bands, the page's color elsewhere.
  const tints = [...document.querySelectorAll('meta[name="theme-color"]')], own = tints.map(t => t.content);
  let wasDark = false;
  const words = document.querySelector('[data-words]');
  words.innerHTML = words.textContent.split(' ').map(w => `<span>${w}</span>`).join(' ');
  const spans = [...words.children];
  // Measured when the layout changes, never while scrolling: a scroll frame only reads scrollY,
  // so it can't force a layout in the middle of a scroll.
  let navMid = 0, bands = [], wordsTop = 0, wordsHeight = 0, lit = -1, ticking = false;
  function measure() {
    const y = scrollY;
    navMid = nav.offsetHeight / 2;
    bands = darkBands.map(b => { const r = b.getBoundingClientRect(); return [r.top + y, r.bottom + y]; });
    const r = words.getBoundingClientRect(); wordsTop = r.top + y; wordsHeight = r.height;
    onScroll();
  }
  function onScroll() {
    ticking = false;
    const y = scrollY, line = y + navMid;
    nav.classList.toggle('stuck', y > 4);
    // Over the black band the bar turns dark, as apple.com's does over a dark section.
    const dark = bands.some(([top, bottom]) => top <= line && bottom >= line);
    nav.classList.toggle('on-dark', dark);
    if (dark !== wasDark) { wasDark = dark; tints.forEach((t, i) => { t.content = dark ? '#000000' : own[i]; }); }
    // The sentence fills in, word by word, while it crosses the middle of the screen.
    const p = reduce ? 1 : (y + innerHeight * .82 - wordsTop) / (innerHeight * .34 + wordsHeight);
    const n = Math.round(Math.min(1, Math.max(0, p)) * spans.length);
    if (n !== lit) { lit = n; spans.forEach((s, i) => s.classList.toggle('dim', i >= n)); }
  }
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  addEventListener('resize', measure);
  new ResizeObserver(measure).observe(document.body);
  measure();

  /* ---------- Play a piece once when it comes into view; replay on request ---------- */
  function whenSeen(node, piece, threshold = .45) {
    let played = false;
    new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !played) { played = true; piece.play(); }
    }, { threshold }).observe(node);
    node.querySelector('[data-replay]')?.addEventListener('click', () => piece.play());
  }

  /* ---------- The bar: a port of the app's HeroBarbell ----------
     Every part is the app's studio render, laid out at the bar's real proportions in metres:
     the bar's axis is y = 0, the middle of the collar x = 0, the sleeve runs to negative x. */
  const G = { plateRadius: .225, sleeveLength: .415, collarWidth: .03, collarRadius: .04, sleeveRadius: .025,
              shaftRadius: .014, shaftLength: 1.2, clampWidth: .032, gap: .002 };
  const PLATES = { // thickness and height ratios and the rim's ink, from PlateStyle.swift
    25:   { t: .16,  h: 1,   ink: '#fff', file: 25000 }, 20: { t: .138, h: 1, ink: '#fff', file: 20000 },
    15:   { t: .116, h: 1,   ink: '#1A1A1A', file: 15000 }, 10: { t: .096, h: 1, ink: '#fff', file: 10000 },
    5:    { t: .08,  h: .62, ink: '#1A1A1A', file: 5000 }, 2.5: { t: .066, h: .52, ink: '#fff', file: 2500 },
    1.25: { t: .055, h: .44, ink: '#fff', file: 1250 }
  };
  const thick = kg => PLATES[kg].t * .45 * .92;
  const plateRadius = kg => PLATES[kg].h * G.plateRadius;
  const SPRITE = {
    sleeve: { name: 'bar-sleeve', minX: -(G.collarWidth / 2 + G.sleeveLength + .006), maxX: 0, half: G.sleeveRadius + .006 },
    collar: { name: 'bar-collar', minX: -G.collarWidth / 2 - .004, maxX: G.collarWidth / 2 + .004, half: G.collarRadius + .006 },
    shaft:  { name: 'bar-shaft', minX: 0, maxX: G.shaftLength, half: G.shaftRadius + .004 },
    clamp:  { name: 'bar-clamp', minX: -G.clampWidth / 2 - .004, maxX: G.clampWidth / 2 + .004, half: .074 }
  };
  const plateSprite = kg => { const half = thick(kg) / 2 + .004; return { name: 'bar-plate-' + PLATES[kg].file, minX: -half, maxX: half, half: plateRadius(kg) + .008 }; };
  const SLIVER = .04;

  // Cubic Bézier easing, as SwiftUI's timingCurve.
  function bezier(x1, y1, x2, y2) {
    const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    const sx = t => ((ax * t + bx) * t + cx) * t, sy = t => ((ay * t + by) * t + cy) * t, dx = t => (3 * ax * t + 2 * bx) * t + cx;
    return x => { let t = x; for (let i = 0; i < 8; i++) { const e = sx(t) - x, d = dx(t); if (Math.abs(e) < 1e-5 || !d) break; t -= e / d; } return sy(Math.min(1, Math.max(0, t))); };
  }
  const LEAVE = { ms: 160, ease: bezier(.42, 0, 1, 1) };
  const ARRIVE = { ms: 340, ease: bezier(.25, .8, .25, 1) };

  function Barbell(box) {
    const img = (name, cls) => { const i = new Image(); i.src = 'img/bar/' + name + '.png'; i.alt = ''; i.decoding = 'async'; i.draggable = false; if (cls) i.className = cls; return i; };
    const pool = document.createElement('div'); pool.className = 'pool';
    const parts = { shaft: img('bar-shaft'), sleeve: img('bar-sleeve'), collar: img('bar-collar'), clamp: img('bar-clamp') };
    const contacts = document.createElement('div');
    const plateLayer = document.createElement('div');
    box.append(pool, contacts, parts.shaft, parts.sleeve, parts.collar, plateLayer, parts.clamp);
    let st = { slots: [], fit: 1, clampX: -.1, center: -.12 };
    let anim = null, shown = null, gen = 0;
    const els = new Map(); // slot id → { root, img, rim }

    function layout(ordered) {
      const natural = ordered.reduce((n, kg) => n + thick(kg) + G.gap, 0);
      const available = G.sleeveLength - G.clampWidth - .02;
      const fit = natural > available ? available / natural : 1;
      let x = -G.collarWidth / 2 - G.gap; const count = {}; const slots = [];
      for (const kg of ordered) {
        const t = thick(kg) * fit, n = count[kg] || 0; count[kg] = n + 1;
        slots.push({ id: kg + '#' + n, kg, x: x - t / 2, t, presence: 1 });
        x -= t + G.gap;
      }
      const first = slots[0] ? slots[0].x : -.1, last = slots.length ? slots[slots.length - 1].x : -.1;
      return { slots, fit, clampX: x - G.clampWidth / 2, center: (first + last) / 2 };
    }

    function camera() {
      const W = box.clientWidth, H = box.clientHeight;
      const scale = H / Math.max(.53, .66 / Math.max(W / Math.max(H, 1), .1));
      const axis = H / 2 - .012 * scale;
      return { W, H, scale, axis, x: m => W / 2 + (m - st.center) * scale, floor: axis + G.plateRadius * scale };
    }
    function place(el, sp, offset, cam, sx = 1) {
      const w = (sp.maxX - sp.minX) * cam.scale, h = sp.half * 2 * cam.scale;
      const cx = cam.x((sp.minX + sp.maxX) / 2 + offset);
      el.style.width = w + 'px'; el.style.height = h + 'px';
      el.style.transform = `translate(${(cx - w / 2).toFixed(2)}px, ${(cam.axis - h / 2).toFixed(2)}px)` + (sx !== 1 ? ` scaleX(${sx.toFixed(4)})` : '');
    }

    function render() {
      const cam = camera();
      if (!cam.W) return;
      place(parts.shaft, SPRITE.shaft, 0, cam);
      place(parts.sleeve, SPRITE.sleeve, 0, cam);
      place(parts.collar, SPRITE.collar, 0, cam);
      place(parts.clamp, SPRITE.clamp, st.clampX, cam);
      parts.clamp.style.opacity = st.slots.some(s => s.presence === 1) ? 1 : 0;
      // Plates
      const live = new Set(st.slots.map(s => s.id));
      for (const [id, e] of els) if (!live.has(id)) { e.root.remove(); e.contact.remove(); els.delete(id); }
      for (const s of st.slots) {
        let e = els.get(s.id);
        if (!e) {
          const root = document.createElement('div'); root.className = 'plate';
          const pic = img(plateSprite(s.kg).name);
          const rim = document.createElement('span'); rim.className = 'rim';
          rim.innerHTML = `${s.kg}<small>KG</small>`; rim.style.color = PLATES[s.kg].ink;
          root.append(pic, rim);
          const contact = document.createElement('div'); contact.className = 'contact';
          plateLayer.append(root); contacts.append(contact);
          e = { root, rim, contact }; els.set(s.id, e);
        }
        const sp = plateSprite(s.kg);
        const w = (sp.maxX - sp.minX) * cam.scale, h = sp.half * 2 * cam.scale;
        const cx = cam.x(s.x);
        e.root.style.width = w + 'px'; e.root.style.height = h + 'px';
        e.root.style.transform = `translate(${(cx - w / 2).toFixed(2)}px, ${(cam.axis - h / 2).toFixed(2)}px)`;
        e.root.firstChild.style.transform = `scaleX(${(st.fit * s.presence).toFixed(4)})`;
        // The weight on the rim, reading up the plate, in proportion to it.
        const size = s.t * cam.scale * .44;
        e.rim.style.fontSize = size + 'px';
        e.rim.lastChild.style.fontSize = (size * .48) + 'px';
        e.rim.style.width = plateRadius(s.kg) * cam.scale * .92 + 'px';
        e.rim.style.opacity = s.presence === 1 && size >= 6 ? .9 : 0;
        // Where a full plate meets the floor: a tight dark line.
        const full = PLATES[s.kg].h >= 1;
        const cw = s.t * 1.05 * cam.scale, ch = .006 * cam.scale;
        e.contact.style.cssText = full ? `width:${cw}px;height:${ch}px;opacity:${s.presence};filter:blur(${.003 * cam.scale}px);transform:translate(${cx - cw / 2}px, ${cam.floor - .001 * cam.scale - ch / 2}px)` : 'display:none';
      }
      // A soft pool under the whole stack of full plates.
      const full = st.slots.filter(s => PLATES[s.kg].h >= 1);
      if (full.length) {
        const inner = Math.max(...full.map(s => s.x + s.t / 2)), outer = Math.min(...full.map(s => s.x - s.t / 2));
        const pw = (inner - outer) * cam.scale + .08 * cam.scale, ph = .03 * cam.scale, cx = cam.x((inner + outer) / 2);
        pool.style.cssText = `width:${pw}px;height:${ph}px;filter:blur(${.014 * cam.scale}px);transform:translate(${cx - pw / 2}px, ${cam.floor - ph / 2}px)`;
      } else pool.style.cssText = 'display:none';
    }

    // Tween the whole state from where it is on screen now to `to`.
    function tween(to, spec) {
      return new Promise(done => {
        const from = JSON.parse(JSON.stringify(st));
        const byId = new Map(from.slots.map(s => [s.id, s]));
        const t0 = performance.now();
        const mine = anim = {};
        const step = now => {
          if (anim !== mine) return done(false);
          const k = Math.min(1, (now - t0) / spec.ms), e = spec.ease(k);
          const lerp = (a, b) => a + (b - a) * e;
          st = {
            fit: lerp(from.fit, to.fit), clampX: lerp(from.clampX, to.clampX), center: lerp(from.center, to.center),
            slots: to.slots.map(s => { const f = byId.get(s.id) || s; return { ...s, x: lerp(f.x, s.x), t: lerp(f.t, s.t), presence: k === 1 ? s.presence : lerp(f.presence, s.presence) }; })
          };
          render();
          k < 1 ? requestAnimationFrame(step) : done(true);
        };
        requestAnimationFrame(step);
      });
    }

    async function load(ordered, animated = !reduce) {
      const key = ordered.join(',');
      if (key === shown) return;
      const firstLoad = shown === null; shown = key;
      const my = ++gen;
      const target = layout(ordered);
      if (!animated) { anim = null; st = target; render(); return; }
      if (firstLoad) st.center = target.center;
      // First the plates coming off thin away where they stand, while nothing else moves.
      const keep = new Set(target.slots.map(s => s.id));
      const leaving = st.slots.filter(s => !keep.has(s.id));
      if (leaving.length) {
        const thinned = { ...st, slots: st.slots.map(s => keep.has(s.id) ? s : { ...s, x: s.x + s.t * (1 - SLIVER) / 2, presence: SLIVER }) };
        await tween(thinned, LEAVE);
        if (my !== gen) return;
      }
      // Then everything moves to its place in one movement, new plates growing from a sliver
      // in the gap between their neighbours, so nothing passes through anything.
      const current = new Map(st.slots.filter(s => keep.has(s.id)).map(s => [s.id, s]));
      const start = target.slots.map((s, i) => {
        if (current.has(s.id)) return current.get(s.id);
        const innerS = target.slots.slice(0, i).reverse().find(o => current.has(o.id));
        const inner = innerS ? current.get(innerS.id).x - current.get(innerS.id).t / 2 : -G.collarWidth / 2;
        const outerS = target.slots.slice(i + 1).find(o => current.has(o.id));
        const outer = outerS ? current.get(outerS.id).x + current.get(outerS.id).t / 2 : inner;
        return { ...s, x: (inner + outer) / 2, presence: SLIVER };
      });
      st = { ...st, slots: start }; render();
      await tween(target, ARRIVE);
    }

    new ResizeObserver(render).observe(box);
    return { load, render };
  }

  /* ---------- Springs, in Apple's two terms ----------
     `response` is how quickly it gets there, `damping` 1 means no overshoot. A spring starts from
     where the thing is and at the speed it has, so it can be caught and turned round at any time. */
  function spring({ response = .4, damping = 1, onStep, onRest }) {
    let x = 0, v = 0, to = 0, raf = 0, last = 0;
    const w = 2 * Math.PI / response;
    function step(now) {
      let dt = Math.min(.064, (now - last) / 1000 || .016); last = now;
      while (dt > 0) { const h = Math.min(dt, .004); v += (w * w * (to - x) - 2 * damping * w * v) * h; x += v * h; dt -= h; }
      if (Math.abs(to - x) < .02 && Math.abs(v) < .5) { x = to; v = 0; raf = 0; onStep(x); onRest?.(); return; }
      onStep(x); raf = requestAnimationFrame(step);
    }
    return {
      get value() { return x; },
      set(value) { cancelAnimationFrame(raf); raf = 0; x = value; v = 0; onStep(x); },
      to(target, velocity = v) { to = target; v = velocity; if (reduce) return this.set(target), onRest?.(); if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); } }
    };
  }
  // Where a flick would come to rest, as iOS works out the end of a scroll.
  const project = (velocity, rate = .994) => velocity / 1000 * rate / (1 - rate);
  const rubberband = (over, size) => over * size * .55 / (size + .55 * Math.abs(over));

  /* A sideways drag that leaves the page free to scroll: it takes hold after a few pixels, keeps
     the point that was grabbed under the finger, and hands over the speed it is let go with. */
  function drag(node, { start, move, end, tap }) {
    let id = null, x0 = 0, held = false, trail = [];
    node.addEventListener('pointerdown', e => {
      if (e.button) return;
      id = e.pointerId; x0 = e.clientX; held = false; trail = [[e.timeStamp, e.clientX]];
      start?.(e);
    });
    node.addEventListener('pointermove', e => {
      if (e.pointerId !== id) return;
      trail.push([e.timeStamp, e.clientX]); while (trail.length > 2 && e.timeStamp - trail[0][0] > 90) trail.shift();
      if (!held && Math.abs(e.clientX - x0) > 4) { held = true; x0 = e.clientX; node.setPointerCapture(id); }
      if (held) move(e.clientX - x0, e);
    });
    const up = e => {
      if (e.pointerId !== id) return;
      id = null;
      const [t, x] = trail[0], dt = e.timeStamp - t;
      if (held) end?.(dt > 0 && dt < 200 ? (e.clientX - x) / dt * 1000 : 0); else if (e.type === 'pointerup') tap?.(e); else end?.(0);
    };
    node.addEventListener('pointerup', up); node.addEventListener('pointercancel', up);
  }

  /* ---------- The bar you can load: any weight, on a 20 kg bar, heaviest against the collar ---------- */
  function platesPiece(card) {
    const bar = Barbell(card.querySelector('[data-barphoto]'));
    const num = card.querySelector('[data-target]'), change = card.querySelector('[data-change]');
    const ruler = card.querySelector('[data-ruler]'), strip = card.querySelector('[data-strip]');
    const buttons = [...card.querySelectorAll('[data-add]')];
    const BAR = 20, MAX = 260, STEP = 2.5, PX = 14; // pixels to a step
    const at = kg => (kg - BAR) / STEP * PX, WIDTH = at(MAX);
    strip.style.width = WIDTH + 2 + 'px';
    for (let kg = BAR; kg <= MAX; kg += 20) { const s = document.createElement('span'); s.textContent = kg; s.style.left = at(kg) + 'px'; strip.append(s); }
    let total = 0, touched = false, settle = 0;
    const sideFor = kg => {
      let left = (kg - BAR) / 2; const side = [];
      for (const p of [25, 20, 15, 10, 5, 2.5, 1.25]) while (left >= p - 1e-9) { side.push(p); left -= p; }
      return side;
    };
    const near = x => Math.min(MAX, Math.max(BAR, BAR + Math.round(x / PX) * STEP));
    function show(kg, animated = true) {
      if (kg === total) return;
      total = kg;
      const side = sideFor(kg);
      num.textContent = kg;
      change.textContent = side.length ? side.join(', ') + ' each side' : 'Just the bar';
      ruler.setAttribute('aria-valuenow', kg); ruler.setAttribute('aria-valuetext', kg + ' kilograms');
      buttons.forEach(b => { b.disabled = kg + Number(b.dataset.add) < BAR || kg + Number(b.dataset.add) > MAX; });
      // The number keeps up with the finger; the plates follow once it slows for a moment.
      clearTimeout(settle);
      settle = setTimeout(() => bar.load(side, animated && !reduce), animated ? 70 : 0);
    }
    const pos = spring({ response: .42, onStep: x => {
      const past = x < 0 ? x : x > WIDTH ? x - WIDTH : 0;
      strip.style.transform = `translate3d(${(-(x - past + rubberband(past, 300))).toFixed(2)}px, 0, 0)`;
      show(near(x));
    } });
    let from = 0;
    drag(ruler, {
      start() { touched = true; from = pos.value; pos.set(from); },
      move(dx) { pos.set(from - dx); },
      end(v) { pos.to(at(near(pos.value + project(-v))), -v); },
      tap(e) { const r = ruler.getBoundingClientRect(); pos.to(at(near(pos.value + e.clientX - r.left - r.width / 2))); }
    });
    const add = d => { touched = true; pos.to(at(near(at(total + d)))); };
    buttons.forEach(b => b.addEventListener('click', () => add(Number(b.dataset.add))));
    ruler.addEventListener('keydown', e => {
      const d = { ArrowRight: 2.5, ArrowUp: 2.5, ArrowLeft: -2.5, ArrowDown: -2.5, PageUp: 20, PageDown: -20, Home: -MAX, End: MAX }[e.key];
      if (d) { e.preventDefault(); add(d); }
    });
    show(140, false); pos.set(at(140));
    return { play() { if (!touched) { pos.set(at(60)); pos.to(at(142.5), 900); } } }; // it answers, once
  }

  /* ---------- The set table: tick a set and the gap to last time closes, as in the app ---------- */
  function logPiece(card) {
    const rows = [...card.querySelectorAll('[data-set]')], gap = card.querySelector('[data-gap]'), bar = card.querySelector('[data-gapbar]');
    const kilos = text => { const [kg, reps] = text.split('x').map(Number); return kg * reps; };
    const goal = rows.reduce((n, r) => n + kilos(r.dataset.was), 0);
    let touched = false;
    function sum() {
      const done = rows.filter(r => r.getAttribute('aria-checked') === 'true').reduce((n, r) => n + kilos(r.dataset.set), 0);
      const left = goal - done;
      gap.textContent = left > 0 ? left.toLocaleString('en-US') + ' kg to go' : left < 0 ? 'Beaten by ' + -left + ' kg' : 'Level with last time';
      bar.style.transform = `scaleX(${Math.min(1, done / goal)})`;
      card.classList.toggle('beaten', left < 0);
    }
    const flip = (r, on) => { r.setAttribute('aria-checked', on); sum(); };
    rows.forEach(r => r.addEventListener('click', () => { touched = true; flip(r, r.getAttribute('aria-checked') !== 'true'); }));
    sum();
    return {
      // The first two tick themselves; the rest are the visitor's.
      async play() { for (const r of rows.slice(0, 2)) { await wait(reduce ? 500 : 950); if (touched) return; flip(r, true); } }
    };
  }

  /* ---------- Tones: a radio group, by tap or arrow keys ---------- */
  const picks = [...document.querySelectorAll('[data-pick]')], shots = [...document.querySelectorAll('[data-shot]')], tintLayers = [...document.querySelectorAll('[data-tint]')];
  const toneName = document.querySelector('[data-tone-name]');
  function pick(b) {
    const tone = b.dataset.pick;
    picks.forEach(p => { p.setAttribute('aria-checked', p === b); p.tabIndex = p === b ? 0 : -1; });
    shots.forEach(s => s.classList.toggle('on', s.dataset.shot === tone));
    tintLayers.forEach(t => t.classList.toggle('on', t.dataset.tint === tone));
    toneName.textContent = b.getAttribute('aria-label');
  }
  picks.forEach((b, i) => {
    b.addEventListener('click', () => pick(b));
    b.addEventListener('keydown', e => {
      const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!d) return;
      e.preventDefault();
      const n = picks[(i + d + picks.length) % picks.length]; n.focus(); pick(n);
    });
  });

  /* ---------- Mind: the film runs only while it is on screen, and not under Reduce Motion ---------- */
  const film = document.getElementById('breathe');
  let filmSeen = false;
  const runFilm = () => { filmSeen && !reduce ? film.play().catch(() => {}) : film.pause(); };
  new IntersectionObserver(([e]) => { filmSeen = e.isIntersecting; runFilm(); }, { threshold: .25 }).observe(film);
  reduceQuery.addEventListener?.('change', runFilm);

  /* ---------- The gallery's marks and two buttons ---------- */
  const gallery = document.getElementById('gallery');
  const prev = document.querySelector('[data-prev]'), nextB = document.querySelector('[data-next]');
  const move = d => gallery.scrollBy({ left: d * (gallery.children[1].offsetLeft - gallery.children[0].offsetLeft), behavior: reduce ? 'auto' : 'smooth' });
  prev.addEventListener('click', () => move(-1));
  nextB.addEventListener('click', () => move(1));
  const dots = [...document.querySelector('[data-dots]').children];
  const ends = () => {
    const x = gallery.scrollLeft, end = gallery.scrollWidth - gallery.clientWidth;
    prev.disabled = x < 8; nextB.disabled = x > end - 8;
    // The marks share the way there is to go, so the last one lights at the end on a wide screen too.
    const at = Math.round(x / Math.max(end, 1) * (dots.length - 1));
    dots.forEach((d, i) => d.classList.toggle('on', i === at));
  };
  gallery.addEventListener('scroll', ends, { passive: true });
  addEventListener('resize', ends); ends();

  /* ---------- Percent: the weights are the app's own, for a max of 143.9 kg ----------
     PercentOfMax rounds up to what the bar can hold; the four formulas (OneRepMax) say what a
     set of five at that weight would take, and past 2.5 % over the max the app speaks up. */
  (() => {
    const box = document.getElementById('t-percent'), chart = box.querySelector('[data-ladder]');
    const pct = box.querySelector('[data-pct]'), kg = box.querySelector('[data-kg]'), why = box.querySelector('[data-why]');
    const LOADS = { 50: 72.5, 55: 80, 60: 86.5, 65: 94, 70: 101.5, 75: 108, 80: 115.5, 85: 122.5, 90: 130, 95: 137.5, 100: 143 };
    const MAX = 143.9, REPS = 5;
    const takes = w => (w * (1 + REPS / 30) + w / (1.0278 - .0278 * REPS) + 100 * w / (101.3 - 2.67123 * REPS) + w * REPS ** .1) / 4;
    const steps = Object.keys(LOADS).map(Number);
    const cols = steps.map(p => { const d = document.createElement('div'); d.innerHTML = `<i style="--h:${(p - 32) / 68 * 100}%"></i><span class="num">${p}</span>`; chart.append(d); return d; });
    let now = -1;
    function show(i) {
      i = Math.min(steps.length - 1, Math.max(0, i));
      if (i === now) return;
      cols[now]?.classList.remove('on'); cols[i].classList.add('on'); now = i;
      const p = steps[i], w = LOADS[p], need = takes(w), hot = need > MAX * 1.025;
      pct.textContent = p; kg.textContent = w; box.classList.toggle('hot', hot);
      if (hot) why.textContent = `${w} kg × ${REPS} takes a max of about ${need.toFixed(1)} kg, more than your ${MAX} kg.`;
      chart.setAttribute('aria-valuenow', p); chart.setAttribute('aria-valuetext', `${p} percent, ${w} kilograms${hot ? '. This set might be too heavy' : ''}`);
    }
    const under = x => { const r = chart.getBoundingClientRect(); return Math.floor((x - r.left) / r.width * steps.length); };
    drag(chart, { move: (dx, e) => show(under(e.clientX)), tap: e => show(under(e.clientX)) });
    chart.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') show(under(e.clientX)); });
    chart.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, Home: -99, End: 99 }[e.key]; if (d) { e.preventDefault(); show(now + d); } });
    show(6);
  })();

  /* ---------- A closer look ---------- */
  (() => {
    const viewer = document.getElementById('viewer'), chips = [...viewer.querySelectorAll('.chip')], views = [...viewer.querySelectorAll('.views img')];
    chips.forEach((chip, i) => chip.querySelector('button').addEventListener('click', () => {
      chips.forEach((c, k) => { c.classList.toggle('on', k === i); c.querySelector('button').setAttribute('aria-expanded', k === i); });
      views.forEach((v, k) => v.classList.toggle('on', k === i));
      // On a phone the names are a row to swipe: bring the chosen one to the middle.
      const row = chip.parentElement;
      row.scrollTo({ left: chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2, behavior: reduce ? 'auto' : 'smooth' });
    }));
    // The other pictures arrive just before they can be asked for.
    new IntersectionObserver(([e], o) => { if (e.isIntersecting) { o.disconnect(); views.forEach(v => { v.loading = 'eager'; }); } }, { rootMargin: '600px' }).observe(viewer);
  })();

  /* ---------- December's plate: 60 renders of half a turn; both faces are the same ----------
     Unpacked off the main thread before they are needed, so that turning it is only ever a copy,
     and given back once the plate is far away. */
  (() => {
    const node = document.getElementById('spin'), canvas = node.querySelector('canvas'), ctx = canvas.getContext('2d');
    // It rests a little turned, so that its depth shows.
    const N = 60, HALF = 180, REST = 24, SIZE = innerWidth < 735 ? 720 : 900;
    canvas.width = canvas.height = SIZE;
    let frames = [], drawn = -1, want = 0, seen = false, near = false, touched = false, entered = false;
    function draw(angle) {
      const i = want = ((Math.round(angle / HALF * N) % N) + N) % N;
      if (i === drawn || !frames[i]) return;
      drawn = i; ctx.clearRect(0, 0, SIZE, SIZE); ctx.drawImage(frames[i], 0, 0, SIZE, SIZE);
    }
    const turn = spring({ response: .9, damping: .86, onStep: draw });
    async function load(i) {
      const src = `img/month/${SIZE}/${String(i).padStart(2, '0')}.webp`;
      try { return await createImageBitmap(await (await fetch(src)).blob()); }
      catch { const m = new Image(); m.src = src; await m.decode(); return m; }
    }
    async function fill() {
      const first = REST / HALF * N, order = [first, ...Array.from({ length: N }, (_, i) => (first + i + 1) % N).slice(0, N - 1)];
      const worker = async () => { while (near && order.length) { const i = order.shift(); if (!frames[i]) { const f = await load(i).catch(() => null); if (near) { frames[i] = f; if (i === want) { drawn = -1; draw(turn.value); } } else f?.close?.(); } } };
      await Promise.all([worker(), worker(), worker()]);
      enter();
    }
    // It turns in once, when both the pictures and the reader are there.
    function enter() { if (seen && near && !touched && !entered && frames.filter(Boolean).length === N) { entered = true; if (!reduce) turn.to(REST + HALF * 2); } }
    turn.set(REST);
    new IntersectionObserver(([e]) => {
      if (e.isIntersecting === near) return;
      near = e.isIntersecting;
      if (near) fill(); else { frames.forEach(f => f?.close?.()); frames = []; }
    }, { rootMargin: '1400px' }).observe(node);
    new IntersectionObserver(([e], o) => { if (e.isIntersecting) { o.disconnect(); seen = true; enter(); } }, { threshold: .6 }).observe(node);
    let from = 0; const RATE = .42; // degrees to a pixel
    drag(node, {
      start() { touched = true; from = turn.value; turn.set(from); },
      move(dx) { turn.set(from + dx * RATE); },
      end(v) { v *= RATE; turn.to(Math.round((turn.value + project(v, .996) - REST) / HALF) * HALF + REST, v); },
      tap() { turn.to(Math.round((turn.value - REST) / HALF) * HALF + HALF + REST); }
    });
  })();

  whenSeen(document.querySelector('.dial'), platesPiece(document.getElementById('t-plates')), .8);
  whenSeen(document.getElementById('t-log'), logPiece(document.getElementById('t-log')), .6);
})();
