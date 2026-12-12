// Meezan 3D views (three.js r149, bundled locally). Room, waterfall and loudspeaker balloon.
// Every view renders on demand: only when something changed, the user is orbiting, or a mode is animating.
(function () {
  const T = window.THREE;
  const ok = !!T && (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } })();
  const reduce = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cssv = (v, fb) => { const p = document.createElement('i'); p.style.color = `var(${v})`; p.style.display = 'none'; document.body.appendChild(p); const c = getComputedStyle(p).color; p.remove(); return c || fb; };

  // colour maps: level (dark blue → teal → green → amber → red) and signed (blue − · dark · + red)
  const LV = [[0.06, 0.10, 0.28], [0.05, 0.42, 0.62], [0.16, 0.74, 0.60], [0.62, 0.86, 0.30], [0.98, 0.76, 0.22], [0.93, 0.30, 0.22]];
  function level(t, out) { t = Math.max(0, Math.min(1, t)) * (LV.length - 1); const i = Math.min(LV.length - 2, Math.floor(t)), f = t - i, a = LV[i], b = LV[i + 1];
    out[0] = a[0] + (b[0] - a[0]) * f; out[1] = a[1] + (b[1] - a[1]) * f; out[2] = a[2] + (b[2] - a[2]) * f; return out; }
  function signed(t, out) { t = Math.max(-1, Math.min(1, t)); const m = Math.abs(t);
    if (t >= 0) { out[0] = 0.10 + 0.85 * m; out[1] = 0.12 + 0.18 * m; out[2] = 0.16 + 0.02 * m; } else { out[0] = 0.10 + 0.05 * m; out[1] = 0.12 + 0.42 * m; out[2] = 0.16 + 0.80 * m; } return out; }

  function label(text, color, px) {   // canvas sprite: always faces the camera, LTR so numbers and units stay in order
    const c = document.createElement('canvas'), g = c.getContext('2d'), f = `600 ${px * 4}px system-ui, sans-serif`; g.font = f;
    const w = Math.ceil(g.measureText(text).width) + 16, h = px * 4 + 12; c.width = w; c.height = h; g.font = f; g.direction = 'ltr';
    g.fillStyle = 'rgba(10,14,18,.72)'; g.beginPath(); g.roundRect ? g.roundRect(0, 0, w, h, 10) : g.rect(0, 0, w, h); g.fill();
    g.fillStyle = color; g.textBaseline = 'middle'; g.fillText(text, 8, h / 2 + 1);
    const tex = new T.CanvasTexture(c); tex.minFilter = T.LinearFilter; const s = new T.Sprite(new T.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    s.userData.aspect = w / h; s.renderOrder = 10; return s; }

  // shared scaffold: renderer, camera, orbit (drag / wheel / pinch), resize, render-on-demand, dispose
  function stage(el, o) {
    const r = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    r.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:grab;display:block'; el.appendChild(r.domElement);
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(40, 1, 0.05, 2000), root = new T.Group(); scene.add(root);
    scene.add(new T.AmbientLight(0xffffff, 0.75)); const sun = new T.DirectionalLight(0xffffff, 0.55); sun.position.set(-1, 2, 1.5); scene.add(sun);
    const st = { th: o.th ?? -0.6, ph: o.ph ?? 1.05, d: o.d ?? 10, tg: new T.Vector3(...(o.tg || [0, 0, 0])), d0: o.d ?? 10, th0: o.th ?? -0.6, ph0: o.ph ?? 1.05 };
    let dirty = true, raf = 0, anim = null, alive = true, lbls = [];
    const place = () => { const s = Math.sin(st.ph); cam.position.set(st.tg.x + st.d * s * Math.sin(st.th), st.tg.y + st.d * Math.cos(st.ph), st.tg.z + st.d * s * Math.cos(st.th)); cam.lookAt(st.tg); };
    const size = () => { const w = el.clientWidth || 300, h = el.clientHeight || 200; r.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? Math.min(75, 2 * Math.atan(Math.tan(20 * Math.PI / 180) / cam.aspect) * 180 / Math.PI) : 40; cam.updateProjectionMatrix(); dirty = true; };
    const loop = t => { if (!alive) return; raf = requestAnimationFrame(loop); if (anim && !reduce()) { anim(t / 1000); dirty = true; } if (!dirty) return; dirty = false; place();
      // labels keep a constant size on screen
      const k = Math.tan(cam.fov * Math.PI / 360) * 2 / Math.max(200, el.clientHeight), wp = new T.Vector3(); lbls.forEach(s => { s.getWorldPosition(wp); const hh = (s.userData.px || 13) * 1.6 * k * wp.distanceTo(cam.position); s.scale.set(hh * s.userData.aspect, hh, 1); });
      r.render(scene, cam); };
    const cv = r.domElement, pts = new Map(); let pinch = 0;
    cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); cv.style.cursor = 'grabbing'; });
    cv.addEventListener('pointermove', e => { if (!pts.has(e.pointerId)) return; const p = pts.get(e.pointerId), dx = e.clientX - p[0], dy = e.clientY - p[1]; pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2) { const [a, b] = [...pts.values()], dist = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) st.d = Math.max(o.dMin || 1, Math.min(o.dMax || 200, st.d * pinch / dist)); pinch = dist; }
      else { st.th -= dx * 0.008; st.ph = Math.max(0.12, Math.min(Math.PI / 2 - 0.02, st.ph - dy * 0.008)); }
      dirty = true; });
    const up = e => { pts.delete(e.pointerId); pinch = 0; cv.style.cursor = 'grab'; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', e => { e.preventDefault(); st.d = Math.max(o.dMin || 1, Math.min(o.dMax || 200, st.d * Math.exp(e.deltaY * 0.0012))); dirty = true; }, { passive: false });
    cv.addEventListener('dblclick', () => { st.d = st.d0; st.th = st.th0; st.ph = st.ph0; dirty = true; });
    cv.tabIndex = 0; cv.setAttribute('role', 'img');
    cv.addEventListener('keydown', e => { const k = { ArrowLeft: [-.12, 0], ArrowRight: [.12, 0], ArrowUp: [0, -.08], ArrowDown: [0, .08] }[e.key]; if (k) { e.preventDefault(); st.th += k[0]; st.ph = Math.max(0.12, Math.min(Math.PI / 2 - 0.02, st.ph + k[1])); dirty = true; }
      if (e.key === '+' || e.key === '=') { st.d *= 0.9; dirty = true; } if (e.key === '-') { st.d *= 1.1; dirty = true; } });
    const ro = new ResizeObserver(size); ro.observe(el); size(); raf = requestAnimationFrame(loop);
    const clear = () => { for (const ch of [...root.children]) { root.remove(ch); ch.traverse(x => { if (x.geometry) x.geometry.dispose(); if (x.material) { if (x.material.map) x.material.map.dispose(); x.material.dispose(); } }); } lbls = []; };
    return { scene, cam, root, st, el, add: (o3, px) => { root.add(o3); if (o3.isSprite) { o3.userData.px = px || 13; lbls.push(o3); } return o3; }, clear,
      dirty: () => { dirty = true; }, animate: f => { anim = f; dirty = true; },
      dispose: () => { alive = false; cancelAnimationFrame(raf); ro.disconnect(); clear(); r.dispose(); cv.remove(); } };
  }
  const line = (pts, color, op = 1) => { const g = new T.BufferGeometry().setFromPoints(pts.map(p => new T.Vector3(...p))); return new T.Line(g, new T.LineBasicMaterial({ color, transparent: op < 1, opacity: op })); };
  const segs = (arr, color, op = 1) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(arr, 3)); return new T.LineSegments(g, new T.LineBasicMaterial({ color, transparent: op < 1, opacity: op })); };

  /* ---------- Room: walls, stage, speakers, seats, and a coloured listening plane (coverage, bass or a room mode) ---------- */
  function room(el, m) {
    const s = stage(el, { th: -0.75, ph: 1.0, d: Math.max(m.L, m.W) * 1.9, tg: [0, m.H * 0.3, 0], dMin: 2, dMax: 400 });
    const draw = m => {
      s.clear(); const { L, W, H } = m, ink = cssv('--ink', '#e8eef2'), acc = cssv('--accent', '#3cc7b8'), mut = cssv('--muted', '#8d9ba6');
      const X = x => x - W / 2, Z = y => y - L / 2;
      // walls as a light glass box with edges, floor grid every metre
      const box = new T.Mesh(new T.BoxGeometry(W, H, L), new T.MeshBasicMaterial({ color: 0x8fb7ff, transparent: true, opacity: 0.04, side: T.BackSide, depthWrite: false })); box.position.set(0, H / 2, 0); s.add(box);
      const ed = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(W, H, L)), new T.LineBasicMaterial({ color: mut, transparent: true, opacity: 0.7 })); ed.position.set(0, H / 2, 0); s.add(ed);
      const gr = []; for (let x = 0; x <= W + 1e-6; x += 1) gr.push(X(x), 0, Z(0), X(x), 0, Z(L)); for (let y = 0; y <= L + 1e-6; y += 1) gr.push(X(0), 0, Z(y), X(W), 0, Z(y)); s.add(segs(gr, mut, 0.16));
      // stage along the front wall
      const sd = Math.min(L * 0.18, 5); const stg = new T.Mesh(new T.BoxGeometry(W, 0.06, sd), new T.MeshLambertMaterial({ color: 0x2a3340 })); stg.position.set(0, 0.03, Z(sd / 2)); s.add(stg);
      const sl = s.add(label(m.txt.stage, mut, 12), 12); sl.position.set(0, 0.25, Z(sd / 2));
      // listening plane
      if (m.plane) { const { nx, ny, vals, kind, lo, hi, z } = m.plane, geo = new T.PlaneGeometry(W, L, nx - 1, ny - 1); geo.rotateX(-Math.PI / 2);
        const col = new Float32Array(nx * ny * 3), c = [0, 0, 0];
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const v = vals[j * nx + i], k = (j * nx + i) * 3; kind === 'signed' ? signed(v, c) : level((v - lo) / (hi - lo), c); col[k] = c[0]; col[k + 1] = c[1]; col[k + 2] = c[2]; }
        geo.setAttribute('color', new T.BufferAttribute(col, 3)); const pm = new T.Mesh(geo, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.88, side: T.DoubleSide, depthWrite: false }));
        pm.position.set(0, z, 0); s.add(pm); s.planeMesh = pm; s.planeVals = vals; s.planeKind = kind; }
      // speakers: cabinets aimed into the room; subs low and wide
      m.spk.forEach(p => { const sub = p.k === 'S', g = sub ? new T.BoxGeometry(1.0, 0.6, 0.7) : new T.BoxGeometry(0.45, 0.7, 0.4);
        const mesh = new T.Mesh(g, new T.MeshLambertMaterial({ color: sub ? 0xb98cff : 0x20262c })); mesh.position.set(X(p.x), sub ? 0.3 : p.z, Z(p.y)); s.add(mesh);
        const e2 = new T.LineSegments(new T.EdgesGeometry(g), new T.LineBasicMaterial({ color: sub ? 0xe0ccff : acc })); e2.position.copy(mesh.position); s.add(e2);
        const lb = s.add(label(p.name, sub ? '#e0ccff' : acc, 12), 12); lb.position.set(X(p.x), (sub ? 0.6 : p.z + 0.35) + 0.35, Z(p.y)); });
      // seats: a stem to ear height and a sphere coloured like the plane
      m.seats.forEach(q => { const c = [0, 0, 0]; if (q.v != null) (m.plane && m.plane.kind === 'signed' ? signed(q.v, c) : level((q.v - (m.plane ? m.plane.lo : -12)) / ((m.plane ? m.plane.hi : 0) - (m.plane ? m.plane.lo : -12)), c));
        const col = q.v == null ? new T.Color(ink) : new T.Color(c[0], c[1], c[2]);
        const sp = new T.Mesh(new T.SphereGeometry(0.22, 18, 12), new T.MeshLambertMaterial({ color: col })); sp.position.set(X(q.x), 1.2, Z(q.y)); s.add(sp);
        s.add(line([[X(q.x), 0, Z(q.y)], [X(q.x), 1.2, Z(q.y)]], mut, 0.6));
        const lb = s.add(label(q.name + (q.t ? ' · ' + q.t : ''), ink, 12), 12); lb.position.set(X(q.x), 1.75, Z(q.y)); });
      // dimension labels
      const lw = s.add(label(`${m.txt.w} ${W.toFixed(1)} m`, mut, 11), 11); lw.position.set(0, 0.05, Z(L) + 0.6);
      const ll = s.add(label(`${m.txt.l} ${L.toFixed(1)} m`, mut, 11), 11); ll.position.set(X(W) + 0.6, 0.05, 0);
      const lh = s.add(label(`${m.txt.h} ${H.toFixed(1)} m`, mut, 11), 11); lh.position.set(X(W) + 0.3, H / 2, Z(L));
      // a room mode breathes: the plane colours swing with cos(ωt)
      if (m.plane && m.plane.kind === 'signed' && m.plane.animate) { const base = Float32Array.from(m.plane.vals), geo = s.planeMesh.geometry, attr = geo.getAttribute('color'), c = [0, 0, 0];
        s.animate(t => { const k = Math.cos(t * 2 * Math.PI * 0.5); for (let i = 0; i < base.length; i++) { signed(base[i] * k, c); attr.array[i * 3] = c[0]; attr.array[i * 3 + 1] = c[1]; attr.array[i * 3 + 2] = c[2]; } attr.needsUpdate = true; }); }
      else s.animate(null);
      s.dirty();
    };
    draw(m); return { update: draw, dispose: s.dispose, canvas: () => s.el.querySelector('canvas') };
  }

  /* ---------- Waterfall: level against log frequency and time (IR decay or live spectrum history) ---------- */
  function waterfall(el, d) {
    const s = stage(el, { th: -0.55, ph: 1.0, d: 17, tg: [0, 0.9, -0.3], dMin: 4, dMax: 60 });
    const WX = 10, DZ = 7, HY = 3.2, lfx = f => (Math.log10(f) - Math.log10(d.fmin)) / (Math.log10(d.fmax) - Math.log10(d.fmin)) * WX - WX / 2;
    let mesh = null, lines = null, built = false;
    const frame = () => { const mut = cssv('--muted', '#8d9ba6'), ink = cssv('--ink', '#e8eef2');
      const ax = []; ax.push(-WX / 2, 0, DZ / 2, WX / 2, 0, DZ / 2, -WX / 2, 0, DZ / 2, -WX / 2, 0, -DZ / 2, -WX / 2, 0, DZ / 2, -WX / 2, HY, DZ / 2); s.add(segs(ax, mut, 0.8));
      [31.5, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000].filter(f => f >= d.fmin && f <= d.fmax).forEach(f => { const x = lfx(f); s.add(segs([x, 0, DZ / 2, x, 0, -DZ / 2], mut, 0.14)); const l = s.add(label(f >= 1000 ? f / 1000 + 'k' : String(f), mut, 11), 11); l.position.set(x, -0.25, DZ / 2 + 0.35); });
      for (let k = 0; k <= 4; k++) { const v = d.top - k * (d.range / 4), y = HY * (1 - k / 4); const l = s.add(label(`${Math.round(v)} dB`, mut, 11), 11); l.position.set(-WX / 2 - 0.7, y, DZ / 2); }
      const t0 = s.add(label(d.t0, ink, 11), 11); t0.position.set(WX / 2 + 0.6, 0, DZ / 2); const t1 = s.add(label(d.t1, ink, 11), 11); t1.position.set(WX / 2 + 0.6, 0, -DZ / 2);
      const hz = s.add(label('Hz', mut, 11), 11); hz.position.set(0, -0.7, DZ / 2 + 0.9); };
    const build = d => {
      const nt = d.z.length, nf = d.freqs.length; if (!nt || !nf) return;
      if (!built || !mesh || mesh.userData.nt !== nt || mesh.userData.nf !== nf) { s.clear(); frame();
        const geo = new T.BufferGeometry(), pos = new Float32Array(nt * nf * 3), col = new Float32Array(nt * nf * 3), idx = [];
        for (let t = 0; t < nt - 1; t++) for (let f = 0; f < nf - 1; f++) { const a = t * nf + f, b = a + 1, c = a + nf, e = c + 1; idx.push(a, c, b, b, c, e); }
        geo.setIndex(idx); geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('color', new T.BufferAttribute(col, 3));
        mesh = new T.Mesh(geo, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, transparent: true, opacity: 0.92 })); mesh.userData = { nt, nf }; s.add(mesh);
        const lg = new T.BufferGeometry(), lp = new Float32Array(nt * (nf - 1) * 2 * 3); lg.setAttribute('position', new T.BufferAttribute(lp, 3));
        lines = new T.LineSegments(lg, new T.LineBasicMaterial({ color: 0x0b1116, transparent: true, opacity: 0.55 })); s.add(lines); built = true; }
      const pos = mesh.geometry.getAttribute('position'), col = mesh.geometry.getAttribute('color'), lp = lines.geometry.getAttribute('position'), c = [0, 0, 0];
      let li = 0;
      for (let t = 0; t < nt; t++) { const zz = DZ / 2 - t / Math.max(1, nt - 1) * DZ;
        for (let f = 0; f < nf; f++) { const v = Math.max(d.top - d.range, Math.min(d.top, d.z[t][f])), u = (v - (d.top - d.range)) / d.range, k = (t * nf + f) * 3;
          pos.array[k] = lfx(d.freqs[f]); pos.array[k + 1] = u * HY; pos.array[k + 2] = zz; level(u, c); col.array[k] = c[0]; col.array[k + 1] = c[1]; col.array[k + 2] = c[2]; }
        for (let f = 0; f < nf - 1; f++) { const k1 = (t * nf + f) * 3, k2 = k1 + 3; for (const k of [k1, k2]) { lp.array[li++] = pos.array[k]; lp.array[li++] = pos.array[k + 1] + 0.004; lp.array[li++] = pos.array[k + 2]; } } }
      pos.needsUpdate = col.needsUpdate = lp.needsUpdate = true; mesh.geometry.computeBoundingSphere(); s.dirty();
    };
    build(d); return { update: dd => { d = dd; build(dd); }, dispose: s.dispose };
  }

  /* ---------- Loudspeaker balloon: radius and colour = level (0 to −30 dB) in every direction ---------- */
  function balloon(el, fn, txt) {
    const s = stage(el, { th: -0.7, ph: 1.1, d: 5.2, tg: [0, 0, 0], dMin: 2, dMax: 20 });
    const draw = fn => {
      s.clear(); const mut = cssv('--muted', '#8d9ba6'), acc = cssv('--accent', '#3cc7b8'), ink = cssv('--ink', '#e8eef2');
      const NA = 72, NE = 36, pos = [], col = [], idx = [], c = [0, 0, 0], R = d => Math.max(0.02, (d + 30) / 30) * 1.5;
      // az: 0 = on axis (towards the audience, +z), positive to the right; el: positive up
      const dir = (az, el) => [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
      for (let j = 0; j <= NE; j++) { const el = -Math.PI / 2 + j / NE * Math.PI; for (let i = 0; i <= NA; i++) { const az = -Math.PI + i / NA * 2 * Math.PI, db = Math.max(-30, Math.min(0, fn(az, el))), r = R(db), v = dir(az, el);
        pos.push(v[0] * r, v[1] * r, v[2] * r); level((db + 30) / 30, c); col.push(c[0], c[1], c[2]); } }
      for (let j = 0; j < NE; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i, b = a + 1, cc = a + NA + 1, e = cc + 1; idx.push(a, cc, b, b, cc, e); }
      const g = new T.BufferGeometry(); g.setIndex(idx); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
      s.add(new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, transparent: true, opacity: 0.9 })));
      s.add(new T.LineSegments(new T.WireframeGeometry(g), new T.LineBasicMaterial({ color: 0x0b1116, transparent: true, opacity: 0.12 })));
      // horizontal and vertical cuts, reference sphere at 0 dB and −6 dB, axis towards the audience
      const cut = (f, colr) => { const p = []; for (let i = 0; i <= 180; i++) { const a = -Math.PI + i / 90 * Math.PI, [az, el] = f(a), r = R(Math.max(-30, Math.min(0, fn(az, el)))), v = dir(az, el); p.push([v[0] * r, v[1] * r, v[2] * r]); } s.add(line(p, colr)); };
      cut(a => [a, 0], acc); cut(a => [a > Math.PI / 2 || a < -Math.PI / 2 ? Math.PI : 0, a > Math.PI / 2 ? Math.PI - a : a < -Math.PI / 2 ? -Math.PI - a : a], '#f2b33d');
      [0, -6].forEach(db => { const p = []; for (let i = 0; i <= 96; i++) { const a = i / 96 * 2 * Math.PI, r = R(db); p.push([Math.sin(a) * r, 0, Math.cos(a) * r]); } s.add(line(p, mut, db ? 0.35 : 0.6)); });
      s.add(line([[0, 0, 0], [0, 0, 2.2]], ink, 0.8)); const fa = s.add(label(txt.front, ink, 12), 12); fa.position.set(0, 0.15, 2.45);
      const up = s.add(label(txt.up, mut, 11), 11); up.position.set(0, 1.8, 0);
      const box = new T.Mesh(new T.BoxGeometry(0.3, 0.45, 0.28), new T.MeshLambertMaterial({ color: 0x20262c })); box.position.set(0, 0, -0.2); s.add(box);
      s.dirty();
    };
    draw(fn); return { update: draw, dispose: s.dispose };
  }

  window.M3D = { ok, room, waterfall, balloon, level };
})();
