// The homepage's live pieces: the plateau chart, the loading bar, the 1RM count, the hold disc.
(() => {
  'use strict';
  const reduceQuery = matchMedia('(prefers-reduced-motion: reduce)');
  let reduce = reduceQuery.matches;
  reduceQuery.addEventListener?.('change', e => { reduce = e.matches; });
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const SVGNS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs) => { const n = document.createElementNS(SVGNS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };

  /* ---------- Things settle in as they scroll into view ---------- */
  const io = new IntersectionObserver(entries => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }, { rootMargin: '0px 0px -8% 0px' });
  document.querySelectorAll('.rise').forEach(n => io.observe(n));

  /* ---------- Local nav: a hairline once the page moves under it, dark over a black band ----------
     ---------- Hero: the side phones open out as the page scrolls ----------
     Where the browser can tie an animation to the scroll position itself, index.html's open-out
     does the phones and nothing here runs for them. The script below is for the rest. */
  const nav = document.getElementById('localnav');
  const darkBands = [...document.querySelectorAll('.band.black')];
  const stage = document.getElementById('stage');
  const phones = [...stage.querySelectorAll('[data-par]')];
  const scripted = !window.CSS?.supports?.('animation-timeline: view()');
  // Measured when the layout changes, never while scrolling: a scroll frame only reads scrollY,
  // so it can't force a layout in the middle of a scroll.
  let navMid = 0, bands = [], stageTop = 0, stageHeight = 0, ticking = false;
  function measure() {
    const y = scrollY;
    navMid = nav.offsetHeight / 2;
    bands = darkBands.map(b => { const r = b.getBoundingClientRect(); return [r.top + y, r.bottom + y]; });
    const r = stage.getBoundingClientRect(); stageTop = r.top + y; stageHeight = r.height;
    onScroll();
  }
  function onScroll() {
    ticking = false;
    const y = scrollY, line = y + navMid;
    nav.classList.toggle('stuck', y > 4);
    // Over the black band the bar turns dark, as apple.com's does over a dark section.
    nav.classList.toggle('on-dark', bands.some(([top, bottom]) => top <= line && bottom >= line));
    if (!scripted || reduce) return;
    const top = stageTop - y;
    if (top > innerHeight || top < -stageHeight) return; // off screen: nothing to move
    const p = Math.min(1, Math.max(0, (innerHeight - top) / (innerHeight + stageHeight * .5)));
    for (const s of phones) {
      const d = Number(s.dataset.par);
      s.style.translate = d === 0 ? `0 ${(-p * 24).toFixed(1)}px` : `${(d * p * 36).toFixed(1)}px ${(p * 18).toFixed(1)}px`;
    }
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

  /* ---------- The Plates tile: a target typed in, the bar loaded for it ---------- */
  function platesPiece(card) {
    const bar = Barbell(card.querySelector('[data-barphoto]'));
    const num = card.querySelector('[data-target]'), change = card.querySelector('[data-change]');
    // The 20 kg bar; each step is one side, heaviest against the collar.
    const steps = [{ total: 100, side: [25, 15] }, { total: 140, side: [25, 25, 10] }, { total: 180, side: [25, 25, 25, 5] }, { total: 140, side: [25, 25, 10] }];
    let current = [25, 25, 10], token = 0;
    bar.load(current, false);
    const count = (from, to, ms, my) => new Promise(done => {
      if (reduce) { num.textContent = to; return done(); }
      const t0 = performance.now(), ease = bezier(.25, .8, .25, 1);
      const tick = now => {
        if (my !== token) return done();
        const k = Math.min(1, (now - t0) / ms);
        num.textContent = Math.round(from + (to - from) * ease(k));
        k < 1 ? requestAnimationFrame(tick) : done();
      };
      requestAnimationFrame(tick);
    });
    const changeLine = (from, to) => {
      let keep = 0; while (keep < from.length && keep < to.length && from[keep] === to[keep]) keep++;
      const off = from.slice(keep), on = to.slice(keep);
      if (!off.length) return 'Add ' + on.join(', ');
      return 'Off ' + off.join(', ') + (on.length ? ' · on ' + on.join(', ') : '');
    };
    return {
      async play() {
        const my = ++token;
        current = [20]; bar.load(current, false);
        num.textContent = '60'; change.textContent = '20 kg each side';
        await wait(reduce ? 200 : 600);
        for (const s of steps) {
          if (my !== token) return;
          change.textContent = changeLine(current, s.side);
          count(Number(num.textContent) || 0, s.total, 520, my);
          bar.load(s.side);
          current = s.side;
          await wait(1600);
        }
        if (my === token) change.textContent = '60 kg each side';
      }
    };
  }

  /* ---------- Plateau: up, flat three times, spotted, the fix, up again ---------- */
  function plateauPiece(box) {
    const l1 = box.querySelector('[data-l1]'), l2 = box.querySelector('[data-l2]');
    const host = box.querySelector('[data-dots]'), chip = box.querySelector('[data-chip]');
    const chipText = box.querySelector('[data-chip-text]'), chipIcon = box.querySelector('[data-chip-icon]');
    const pts = [[96,300],[184,260],[272,220],[360,180],[448,140],[536,140],[624,140],[712,100],[800,60]];
    const dots = pts.map(([x, y], i) => { const d = el('circle', { class: 'dot', cx: x, cy: y, r: i >= 4 && i <= 6 ? 7 : 5.5 }); host.append(d); return d; });
    const halos = [4, 5, 6].map(i => { const h = el('circle', { class: 'halo', cx: pts[i][0], cy: pts[i][1], r: 16 }); host.append(h); return h; });
    let token = 0;
    const setChip = up => {
      chipText.textContent = up ? 'Go up to 82.5 kg' : 'Same 3 times in a row';
      chipIcon.innerHTML = up ? '<path d="M12 19V5M6 11l6-6 6 6"/>' : '<path d="M6 10h12M6 14h12"/>';
    };
    const line = (path, on, ms) => {
      path.style.transition = ms && !reduce ? `stroke-dashoffset ${ms}ms cubic-bezier(.45,0,.3,1)` : 'none';
      // Hidden is a little past the path's length, with a gap longer than the path (index.html):
      // at exactly 1 a zero-length dash sits on the line's end, and its round cap draws a dot.
      path.style.strokeDashoffset = on ? 0 : 1.02;
    };
    // Resting frame before it plays: the whole story, so no-JS readers and screenshots see it.
    line(l1, true); line(l2, true); setChip(true); chip.classList.remove('off');
    return {
      async play() {
        const my = ++token;
        line(l1, false); line(l2, false); dots.forEach(d => d.style.opacity = 0);
        chip.classList.add('off'); setChip(false);
        void l1.getBoundingClientRect();
        await wait(350); if (my !== token) return;
        line(l1, true, 1500);
        for (let i = 0; i <= 6; i++) setTimeout(() => { if (my === token) dots[i].style.opacity = 1; }, reduce ? 0 : i * 230);
        await wait(reduce ? 300 : 1650); if (my !== token) return;
        chip.classList.remove('off');
        if (!reduce) halos.forEach((h, i) => h.animate([{ opacity: .9, transform: 'scale(.4)' }, { opacity: 0, transform: 'scale(1.8)' }], { duration: 1000, delay: i * 100, easing: 'ease-out' }));
        await wait(1700); if (my !== token) return;
        chip.classList.add('off'); await wait(reduce ? 0 : 280); if (my !== token) return;
        setChip(true); chip.classList.remove('off');
        await wait(400); if (my !== token) return;
        line(l2, true, 900);
        setTimeout(() => { if (my === token) dots[7].style.opacity = 1; }, reduce ? 0 : 430);
        setTimeout(() => { if (my === token) dots[8].style.opacity = 1; }, reduce ? 0 : 880);
      }
    };
  }

  /* ---------- 1RM: the estimate counts up, the working weights follow ---------- */
  function maxPiece(card) {
    const est = card.querySelector('[data-est]'), rows = [...card.querySelectorAll('[data-rows] li')];
    let token = 0;
    return {
      async play() {
        const my = ++token;
        rows.forEach(r => r.classList.add('off')); est.textContent = '100.0';
        await wait(400); if (my !== token) return;
        await new Promise(done => {
          if (reduce) { est.textContent = '115.1'; return done(); }
          const t0 = performance.now();
          const tick = now => {
            if (my !== token) return done();
            const k = Math.min(1, (now - t0) / 1100), e = 1 - Math.pow(1 - k, 4);
            est.textContent = (100 + 15.1 * e).toFixed(1);
            k < 1 ? requestAnimationFrame(tick) : done();
          };
          requestAnimationFrame(tick);
        });
        for (const r of rows) { await wait(reduce ? 0 : 180); if (my !== token) return; r.classList.remove('off'); }
      }
    };
  }

  /* ---------- The hold disc: press and hold to log, as in the app ---------- */
  function holdPiece(card) {
    const disc = card.querySelector('[data-disc]'), line = card.querySelector('[data-setline]');
    let set = 1, timer = 0, demo = 0, busy = false, touched = false;
    const label = () => { line.textContent = set > 3 ? 'All 3 sets done. Nice work.' : `Set ${set} of 3 · last 80 × 5`; };
    const log = () => {
      busy = true;
      disc.classList.remove('holding'); disc.classList.add('logged');
      if (touched) navigator.vibrate?.(12);
      disc.animate?.([{ transform: 'scale(.94)' }, { transform: 'scale(1.03)' }, { transform: 'scale(1)' }], { duration: 420, easing: 'cubic-bezier(.3,1.2,.4,1)' });
      set += 1;
      setTimeout(() => {
        label(); disc.classList.remove('logged'); busy = false;
        if (set > 3) setTimeout(() => { if (set > 3 && !busy) { set = 1; label(); } }, 2200);
      }, 850);
    };
    const press = () => { if (busy) return; if (set > 3) { set = 1; label(); } disc.classList.add('holding'); clearTimeout(timer); timer = setTimeout(log, 600); };
    const release = () => { clearTimeout(timer); if (!busy) disc.classList.remove('holding'); };
    disc.addEventListener('pointerdown', e => { touched = true; clearTimeout(demo); disc.setPointerCapture?.(e.pointerId); press(); });
    disc.addEventListener('pointerup', release);
    disc.addEventListener('pointercancel', release);
    disc.addEventListener('lostpointercapture', release);
    disc.addEventListener('contextmenu', e => e.preventDefault());
    disc.addEventListener('keydown', e => {
      if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); touched = true; if (!busy) { if (set > 3) { set = 1; label(); } log(); } }
    });
    disc.addEventListener('click', e => e.preventDefault());
    return {
      // Once, to show what a hold does; never again after a visitor has tried it.
      play() { if (touched) return; demo = setTimeout(() => { if (!touched && !busy) press(); }, reduce ? 600 : 1100); }
    };
  }

  whenSeen(document.getElementById('graph'), plateauPiece(document.getElementById('graph')), .5);
  whenSeen(document.getElementById('t-plates'), platesPiece(document.getElementById('t-plates')));
  whenSeen(document.getElementById('t-max'), maxPiece(document.getElementById('t-max')));
  whenSeen(document.getElementById('t-hold'), holdPiece(document.getElementById('t-hold')), .6);
})();
