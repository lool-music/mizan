// Meezan – Stage 1 application logic
{
const LIB = window.MEEZAN_LIB, I = window.I18N, KEY = 'meezan.v1';

/* ---------- state ---------- */
const defaults = () => ({
  lang: 'en', theme: 'dark', projects: [], active: null, tools: {},
  hw: { iface: 'focusrite-scarlett-2i2', mic: 'behringer-ecm8000', ref: 0, micIn: 1, rate: 48000,
        serial: '', sens: -60, cal: null, devIn: '', devOut: '' },
  custom: { interfaces: [], mics: [] }
});
let S;
// desktop build: projects are kept in a file in the user's data folder (no browser storage limit); browser: localStorage
const DESK = window.meezanDesktop || null;
try { S = Object.assign(defaults(), JSON.parse((DESK ? DESK.load() : localStorage.getItem(KEY)) || '{}')); } catch (e) { S = defaults(); }
let saveErrT = 0;
const save = () => { try { if (DESK) DESK.save(JSON.stringify(S)); else localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {   // storage full or blocked: say so instead of losing work silently
  if (Date.now() - saveErrT > 8000) { saveErrT = Date.now(); setTimeout(() => toast(t('saveFail')), 0); } } };

const t = k => (I[S.lang][k] ?? I.en[k] ?? k);
const ltr = s => '\u2066' + s + '\u2069';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fx = (v, d = 1) => { if (v == null || !Number.isFinite(+v)) return '—'; const x = (+v).toFixed(d); return /^-0(\.0+)?$/.test(x) ? x.slice(1) : x.replace(/^-/, '\u2212'); };
const proj = () => S.projects.find(p => p.id === S.active) || null;
const temp = () => { const p = proj(); return p && Number.isFinite(+p.temp) ? +p.temp : 20; };
const C = () => 331.3 * Math.sqrt(1 + temp() / 273.15);           // speed of sound, m/s
const ifaces = () => LIB.interfaces.concat(S.custom.interfaces);
const mics = () => LIB.mics.concat(S.custom.mics);
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

// tool state lives in the active project (or globally when no project is open)
function st(name, def) {
  const p = proj(); const box = p ? (p.tools || (p.tools = {})) : S.tools;
  if (!box[name]) box[name] = JSON.parse(JSON.stringify(def));
  else for (const k in def) if (!(k in box[name])) box[name][k] = JSON.parse(JSON.stringify(def[k]));
  return box[name];
}

/* ---------- small UI helpers ---------- */
function field(k, label, val, o = {}) {
  const id = 'f_' + k;
  if (o.opts) return `<div class="f"><label for="${id}">${esc(label)}</label><select id="${id}" data-k="${k}">${
    o.opts.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(val) ? ' selected' : ''}>${esc(/^[\x00-\x7F]*$/.test(String(l)) ? ltr(l) : l)}</option>`).join('')}</select></div>`;
  const type = o.type || 'number';
  return `<div class="f"><label for="${id}">${esc(label)}</label><input id="${id}" data-k="${k}" type="${type}" value="${esc(val)}"${
    type === 'number' ? ` step="${o.step || 'any'}" inputmode="decimal"` : ''}${o.min != null ? ` min="${o.min}"` : ''}${o.max != null ? ` max="${o.max}"` : ''}></div>`;
}
const seg = (k, val, opts) => `<div class="seg" role="group">${opts.map(([v, l]) =>
  `<button type="button" data-seg="${k}" data-v="${esc(v)}" class="${String(v) === String(val) ? 'on' : ''}">${esc(/^[\x00-\x7F–−·|]*$/.test(String(l)) ? ltr(l) : l)}</button>`).join('')}</div>`;
// analogue score gauge: 240° scale with tick marks and a needle (value 0–100)
const gaugeSvg = v => { const a0 = -210, sw = 240, R = 50, P = (deg, r) => [60 + r * Math.cos(deg * Math.PI / 180), 60 + r * Math.sin(deg * Math.PI / 180)];
  const arc = (d0, d1, r) => { const [x0, y0] = P(d0, r), [x1, y1] = P(d1, r); return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${r} ${r} 0 ${d1 - d0 > 180 ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`; };
  let ticks = ''; for (let k = 0; k <= 20; k++) { const d = a0 + sw * k / 20, [x0, y0] = P(d, k % 5 ? 44 : 41), [x1, y1] = P(d, 47); ticks += `M${x0.toFixed(1)} ${y0.toFixed(1)}L${x1.toFixed(1)} ${y1.toFixed(1)}`; }
  const val = v == null ? 0 : Math.max(0, Math.min(100, v)), dn = a0 + sw * val / 100, [nx, ny] = P(dn, 47), [mx, my] = P(dn, 31);
  return `<svg class="gauge" viewBox="0 0 120 120" aria-hidden="true"><path class="g-trk" d="${arc(a0, a0 + sw, R)}"/>${v == null ? '' : `<path class="g-val" d="${arc(a0, Math.max(a0 + 0.5, dn), R)}"/>`}<path class="g-tk" d="${ticks}"/>${v == null ? '' : `<line class="g-nd" x1="${mx.toFixed(1)}" y1="${my.toFixed(1)}" x2="${nx.toFixed(1)}" y2="${ny.toFixed(1)}"/>`}</svg>`; };
const stat = (label, val, cls = '', id = '') => `<div class="stat ${cls}"><span>${esc(label)}</span><b${id ? ` id="${id}"` : ''}>${val}</b></div>`;
const PICK = {};
function optGroups(items, val, fmt) {
  const groups = {}; items.forEach(x => (groups[x.maker] || (groups[x.maker] = [])).push(x));
  return Object.entries(groups).map(([m, xs]) => `<optgroup label="${esc(m)}">${xs.map(x => `<option value="${esc(x.id)}"${x.id === val ? ' selected' : ''}>${esc((x.maker !== '—' ? x.maker + ' ' : '') + fmt(x))}</option>`).join('')}</optgroup>`).join('');
}
function pickSel(k, label, val, items, fmt) {
  PICK[k] = { items, fmt };
  const makers = new Set(items.map(x => x.maker)).size;
  return `<div class="f"><label for="f_${k}">${esc(label)} · <span class="num">${items.length}</span> ${esc(t('models'))} / <span class="num">${makers}</span> ${esc(t('makers'))}</label>
    <input type="search" data-pick="${k}" placeholder="${esc(t('searchLib'))}" aria-label="${esc(t('searchLib'))}" style="margin-bottom:6px">
    <select id="f_${k}" data-k="${k}">${optGroups(items, val, fmt)}</select></div>`;
}
function bindPick(root, getVal) {
  $$('[data-pick]', root).forEach(inp => inp.addEventListener('input', () => {
    const k = inp.dataset.pick, P = PICK[k], q = inp.value.trim().toLowerCase(), sel = $('#f_' + k, root), cur = getVal(k);
    const list = P.items.filter(x => !q || x.id === cur || `${x.maker} ${x.model}`.toLowerCase().includes(q));
    sel.innerHTML = optGroups(list, cur, P.fmt);
  }));
}
const theory = txt => `<details class="th"><summary>${esc(t('theory'))}</summary><p class="note">${esc(txt)}</p></details>`;

function toast(msg) { const el = $('#toast'); el.textContent = msg; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, 1600); }
function confirmBox(msg) {
  return new Promise(res => {
    const m = $('#modal'); $('#modalText').textContent = msg; $('#modalYes').textContent = t('yes'); $('#modalNo').textContent = t('cancel');
    m.hidden = false;
    const done = v => { m.hidden = true; $('#modalYes').onclick = $('#modalNo').onclick = null; res(v); };
    $('#modalYes').onclick = () => done(true); $('#modalNo').onclick = () => done(false);
  });
}
function download(name, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

// canvas sized to its box, redrawn on resize
let observers = [];
function canvasIn(fig, draw) {
  const cv = document.createElement('canvas'); fig.prepend(cv);
  const run = () => {
    const dpr = window.devicePixelRatio || 1, W = fig.clientWidth, H = fig.clientHeight;
    if (!W || !H) return;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); draw(g, W, H);
  };
  const ro = new ResizeObserver(run); ro.observe(fig); observers.push(ro);
  return run;
}
let probe;
const CSSC = {};
const css = v => { if (CSSC[v]) return CSSC[v]; if (!probe) { probe = document.createElement('i'); probe.style.display = 'none'; document.body.appendChild(probe); }
  probe.style.color = `var(${v})`; return (CSSC[v] = getComputedStyle(probe).color || '#888'); };

/* ---------- navigation ---------- */
const NAV = [
  ['grpSetup', [['project', '▣', 'navProject'], ['hardware', '⌁', 'navHardware'], ['gen', '∿', 'navGen']]],
  ['grpMeasure', [['compare', '⇄', 'navCompare'], ['align', '⧖', 'navAlign'], ['ring', '◉', 'navRing']]],
  ['grpRoom', [['room', '⌂', 'navRoom'], ['spk', '◐', 'navSpk']]],
  ['grpDesign', [['sub', '◎', 'navSub'], ['delay', '⇥', 'navDelay'], ['latency', '◷', 'navLatency'], ['power', 'Ω', 'navPower'], ['pag', '⟲', 'navPag']]]
];
function renderNav(cur) {
  $('#nav').innerHTML = NAV.map(([g, items]) => `<div class="grp">${esc(t(g))}</div>` +
    items.map(([id, ic, k]) => `<a href="#${id}" class="${id === cur ? 'on' : ''}"><i>${ic}</i>${esc(t(k))}</a>`).join('')).join('');
}
function renderTop() {
  const p = proj();
  $('#pchip').textContent = p ? `${p.name} · ${t(p.space)}` : t('noProject');
  $('#cchip').innerHTML = `${esc(t('speed'))} <b>${fx(C(), 1)} m/s</b> ${esc(t('at'))} <b>${fx(temp(), 0)} °C</b>`;
  $('#langBtn').textContent = t('lang');
  $$('[data-i18n]').forEach(el => el.textContent = t(el.dataset.i18n));
}
function applyLang() {
  document.documentElement.lang = S.lang; document.documentElement.dir = S.lang === 'ar' ? 'rtl' : 'ltr';
}
function applyTheme() { for (const k in CSSC) delete CSSC[k]; if (S.theme) document.documentElement.dataset.theme = S.theme; else delete document.documentElement.dataset.theme; }

// Space starts or stops the live measurement on the page you are on (not while typing or on a focused control)
document.addEventListener('keydown', e => {
  if (e.code !== 'Space' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  const tg = e.target; if (tg && (tg.closest('input,select,textarea,button,a,[contenteditable],canvas,[role=button]'))) return;
  const b = document.querySelector('#cmpBtn,#rgBtn'); if (!b || b.disabled) return; e.preventDefault(); b.click(); });
/* ---------- views ---------- */
const V = {};

/* Project */
V.project = {
  html() {
    const p = proj(); const n = st('_new', { name: '', venue: '', date: new Date().toISOString().slice(0, 10), space: 'indoor', temp: 20, hum: 50 });
    const spaces = [['indoor', t('indoor')], ['outdoor', t('outdoor')], ['studio', t('studio')]];
    const list = S.projects.length ? S.projects.map(q => `<div class="proj"><div><b>${esc(q.name)}</b> ${q.id === S.active ? `<span class="badge ok">${esc(t('active'))}</span>` : ''}
      <div class="meta">${esc(q.venue || '—')} · ${esc(q.date || '')} · ${esc(t(q.space))} · ${fx(q.temp, 0)} °C</div></div>
      <div class="row"><button class="ghost" data-open="${esc(q.id)}">${esc(t('open'))}</button><button class="ghost" data-exp="${esc(q.id)}">${esc(t('exportP'))}</button><button class="ghost" data-del="${esc(q.id)}">${esc(t('del'))}</button></div></div>`).join('')
      : `<p class="lead">${esc(t('projEmpty'))}</p>`;
    const act = p ? `<div class="card"><h2>${esc(p.name)}</h2>
      <div class="grid g2">${field('p_name', t('projName'), p.name, { type: 'text' })}${field('p_venue', t('venue'), p.venue, { type: 'text' })}
      ${field('p_date', t('date'), p.date, { type: 'date' })}${field('p_space', t('space'), p.space, { opts: spaces })}
      ${field('p_temp', t('temp'), p.temp)}${field('p_hum', t('hum'), p.hum)}</div>
      <div class="f"><label for="f_p_notes">${esc(t('notes'))}</label><textarea id="f_p_notes" data-k="p_notes" rows="2">${esc(p.notes || '')}</textarea></div>
      <h2>${esc(t('startHere'))}</h2><ol class="steps">${t('ord_' + p.space).map(x => `<li>${esc(x)}</li>`).join('')}</ol></div>` : '';
    return `<h1>${esc(t('projTitle'))}</h1><p class="lead">${esc(t('projLead'))}</p>
      <div class="split"><div class="grid">${act}<div class="card">${list}<div class="row" style="margin-top:12px">
        <label class="ghost" style="margin:0"><input type="file" id="impFile" accept=".json,.meezan" hidden><span class="ghost" role="button" tabindex="0" id="impBtn" style="display:inline-flex;align-items:center;min-height:42px;padding:9px 16px;border:1px solid var(--line);border-radius:9px;color:var(--ink);cursor:pointer">${esc(t('importP'))}</span></label></div></div></div>
      <div class="card"><h2>${esc(t('projNew'))}</h2>${field('name', t('projName'), n.name, { type: 'text' })}${field('venue', t('venue'), n.venue, { type: 'text' })}
        ${field('date', t('date'), n.date, { type: 'date' })}<label>${esc(t('space'))}</label>${seg('space', n.space, spaces)}<div style="height:12px"></div>
        <div class="grid g2">${field('temp', t('temp'), n.temp)}${field('hum', t('hum'), n.hum)}</div>
        <button class="big" id="createBtn">${esc(t('create'))}</button></div></div>`;
  },
  bind(root) {
    const n = st('_new', {});
    $$('[data-k]', root).forEach(el => el.addEventListener('input', () => {
      const k = el.dataset.k, v = el.type === 'number' ? parseFloat(el.value) : el.value;
      if (k.startsWith('p_')) { const p = proj(); p[k.slice(2)] = v; save(); renderTop(); if (k === 'p_space') go('project'); }
      else { n[k] = v; save(); }
    }));
    $$('[data-seg]', root).forEach(b => b.onclick = () => { n[b.dataset.seg] = b.dataset.v; save(); go('project'); });
    $('#createBtn').onclick = () => {
      const id = 'p' + Date.now().toString(36);
      S.projects.unshift({ id, name: (n.name || '').trim() || `${t('projNew')} ${S.projects.length + 1}`, venue: n.venue, date: n.date,
        space: n.space, temp: Number.isFinite(n.temp) ? n.temp : 20, hum: n.hum, notes: '', tools: {} });
      S.active = id; n.name = ''; n.venue = ''; save(); toast(t('saved')); go('project');
    };
    $$('[data-open]', root).forEach(b => b.onclick = () => { S.active = b.dataset.open; save(); go('project'); });
    $$('[data-exp]', root).forEach(b => b.onclick = () => {
      const q = S.projects.find(x => x.id === b.dataset.exp);
      download(`${(q.name || 'project').replace(/[^\w؀-ۿ-]+/g, '_')}.meezan.json`, JSON.stringify({ meezan: 1, project: q }, null, 2));
    });
    $$('[data-del]', root).forEach(b => b.onclick = async () => {
      if (!(await confirmBox(t('confirmDel')))) return;
      S.projects = S.projects.filter(x => x.id !== b.dataset.del); if (S.active === b.dataset.del) S.active = S.projects[0]?.id || null;
      save(); go('project');
    });
    $('#impBtn').onclick = () => $('#impFile').click();
    $('#impBtn').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') $('#impFile').click(); };
    $('#impFile').onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      try { const j = JSON.parse(await f.text()), q0 = j && j.project; if (!q0 || typeof q0 !== 'object' || !q0.name) throw new Error('project');
        const str = (v, n) => String(v ?? '').slice(0, n), num = (v, d) => Number.isFinite(+v) ? +v : d;
        const q = { name: str(q0.name, 80), venue: str(q0.venue, 120), date: str(q0.date, 10), space: ['indoor', 'outdoor', 'studio'].includes(q0.space) ? q0.space : 'indoor',
          temp: num(q0.temp, 20), hum: num(q0.hum, 50), notes: str(q0.notes, 2000), tools: q0.tools && typeof q0.tools === 'object' && !Array.isArray(q0.tools) ? JSON.parse(JSON.stringify(q0.tools)) : {} };
        q.id = 'p' + Date.now().toString(36); S.projects.unshift(q); S.active = q.id; save(); go('project'); toast(t('saved'));
      } catch (err) { toast('✕'); }
    };
  }
};

/* Hardware profile */
let scanned = null;
V.hardware = {
  html() {
    const h = S.hw, ifc = ifaces().find(x => x.id === h.iface) || ifaces()[0], m = mics().find(x => x.id === h.mic) || mics()[0];
    const ins = ifc.inputs || Array.from({ length: ifc.ins || 8 }, (_, i) => `In ${i + 1}`);
    const lang = S.lang;
    const complete = !!(ifc && m && h.cal);
    const ver = x => x.verified ? `<span class="badge ok">${esc(t('verified'))}</span>` : `<span class="badge warn">${esc(t('nominal'))}</span>`;
    const dev = scanned ? `<div class="grid g2" style="margin-top:10px">
      ${field('devIn', t('inputsL'), h.devIn, { opts: [['', t('sysDefault')]].concat(scanned.ins.map(d => [d.deviceId, d.label || d.deviceId.slice(0, 8)])) })}
      ${field('devOut', t('outputsL'), h.devOut, { opts: [['', t('sysDefault')]].concat(scanned.outs.map(d => [d.deviceId, d.label || d.deviceId.slice(0, 8)])) })}</div>
      ${scanned.match ? `<p class="ok">✓ ${esc(t('matched'))}: <b>${esc(scanned.match.maker + ' ' + scanned.match.model)}</b></p>` : ''}` : '';
    const cal = h.cal ? `<p class="ok">✓ ${esc(h.cal.name)} — ${h.cal.pts.length} ${esc(t('calPoints'))}, ${esc(t('calRange'))} ${fx(h.cal.pts[0][0], 0)} – ${fx(h.cal.pts[h.cal.pts.length - 1][0], 0)} Hz${h.cal.sens != null ? ` · Sens ${fx(h.cal.sens, 2)}` : ''}</p>
      <div class="fig short" id="calFig"></div>` : `<p class="warn">${esc(t('calNone'))}</p>`;
    return `<h1>${esc(t('hwTitle'))}</h1><p class="lead">${esc(t('hwIntro'))}</p>
    <div class="card" style="margin-bottom:16px"><div class="row"><span>${esc(t('status'))}:</span>
      <span class="badge ${complete ? 'ok' : 'warn'}">${esc(complete ? t('complete') : t('incomplete'))}</span>
      <span class="note" style="margin:0">${esc(ifc.maker + ' ' + ifc.model)} · ${esc(m.maker + ' ' + m.model)}${h.serial ? ' #' + esc(h.serial) : ''}</span></div></div>
    <div class="grid g2">
      <div class="card"><h2>${esc(t('iface'))} ${ver(ifc)}</h2>
        ${pickSel('iface', t('iface'), h.iface, ifaces(), x => `${x.model}${x.ins ? ` (${x.ins}×${x.outs})` : ''}${x.console ? ' · ' + t('mixerTag') : x.network ? ' · Dante' : ''}${x.verified && x.id !== 'generic' ? ' ✓' : ''}`)}
        ${ifc.note ? `<p class="note">${esc(ifc.note[lang] || ifc.note.en)}</p>` : ''}
        <div class="grid g2">${field('ref', t('refIn'), h.ref, { opts: ins.map((l, i) => [i, l]) })}${field('micIn', t('micIn'), h.micIn, { opts: ins.map((l, i) => [i, l]) })}</div>
        ${field('rate', t('sampleRate'), h.rate, { opts: (ifc.rates || [44100, 48000, 96000]).map(r => [r, r + ' Hz']) })}
        ${h.ref === h.micIn ? `<p class="bad">${esc(t('refIn'))} = ${esc(t('micIn'))} ✕</p>` : ''}
        <button class="ghost" id="scanBtn">${esc(t('scan'))}</button><p class="note">${esc(t('scanNote'))}</p>${dev}
      </div>
      <div class="card"><h2>${esc(t('mic'))} ${ver(m)}</h2>
        ${pickSel('mic', t('mic'), h.mic, mics(), x => `${x.model}${x.type === 'usb' ? ' (USB)' : x.type === 'iepe' ? ' (IEPE)' : ''}`)}
        ${m.note ? `<p class="note">${esc(m.note[lang] || m.note.en)}</p>` : ''}
        <p class="note">${esc(t('phantom'))}: <bdi>${esc(m.phantom || '—')}</bdi>${m.range ? ' · <bdi>' + esc(m.range) + '</bdi>' : ''}</p>
        <div class="grid g2">${field('serial', t('serial'), h.serial, { type: 'text' })}${field('sens', t('sens'), h.sens)}</div>
        <label>${esc(t('calFile'))}</label><input type="file" id="calIn" accept=".txt,.frd,.cal,.csv">
        ${cal}
        <p class="note"><b>${esc(t('splCal'))}:</b> ${esc(t('splCalNote'))}</p>
      </div>
    </div>
    <details class="th"><summary>${esc(t('addModel'))}</summary><div class="grid g3" style="margin-top:10px">
      ${field('cm_kind', '', 'iface', { opts: [['iface', t('iface')], ['mic', t('mic')]] })}${field('cm_maker', t('maker'), '', { type: 'text' })}${field('cm_model', t('model'), '', { type: 'text' })}
      ${field('cm_ins', t('ins'), 2)}${field('cm_outs', t('outs'), 2)}</div><button id="cmAdd">${esc(t('add'))}</button></details>`;
  },
  bind(root) {
    const h = S.hw;
    $$('[data-k]', root).forEach(el => {
      if (el.dataset.k.startsWith('cm_')) return;
      el.addEventListener('input', () => {
        const k = el.dataset.k; let v = el.value;
        if (['ref', 'micIn', 'rate', 'sens'].includes(k)) v = parseFloat(v);
        h[k] = v; save();
        if (k === 'iface') { const ifc = ifaces().find(x => x.id === v); if (ifc && ifc.roles) { h.ref = ifc.roles.reference; h.micIn = ifc.roles.mic; } }
        if (k === 'mic') { const m = mics().find(x => x.id === v); if (m && m.sens_dBV != null) h.sens = m.sens_dBV; }
        if (['iface', 'mic', 'ref', 'micIn'].includes(k)) go('hardware');
      });
    });
    bindPick(root, k => h[k]);
    $('#scanBtn').onclick = async () => {
      try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); s.getTracks().forEach(x => x.stop()); } catch (e) {}
      let d = [];
      try { d = await navigator.mediaDevices.enumerateDevices(); } catch (e) {}
      const ins = d.filter(x => x.kind === 'audioinput'), outs = d.filter(x => x.kind === 'audiooutput');
      const labels = d.map(x => (x.label || '').toLowerCase());
      const match = ifaces().find(f => (f.match || []).some(m => labels.some(l => l.includes(m))));
      scanned = { ins, outs, match };
      if (match && match.id !== h.iface) { h.iface = match.id; if (match.roles) { h.ref = match.roles.reference; h.micIn = match.roles.mic; } }
      if (match) { const di = ins.find(x => (match.match || []).some(m => x.label.toLowerCase().includes(m))); const dout = outs.find(x => (match.match || []).some(m => x.label.toLowerCase().includes(m)));
        if (di) h.devIn = di.deviceId; if (dout) h.devOut = dout.deviceId; }
      save(); go('hardware'); if (!ins.length && !outs.length) toast(t('none'));
    };
    $('#calIn').onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      const txt = await f.text(); const pts = []; let sens = null;
      txt.split(/\r?\n/).forEach(line => {
        const sm = line.match(/sens(?:itivity)?\s*(?:factor)?\s*[=:]\s*(-?[\d.]+)/i); if (sm) sens = parseFloat(sm[1]);
        const n = line.trim().replace(/[;,\t]+/g, ' ').split(/\s+/).map(Number);
        if (n.length >= 2 && Number.isFinite(n[0]) && Number.isFinite(n[1]) && n[0] > 0 && /^[\d.\s,;\t+-eE]+$/.test(line.trim())) pts.push([n[0], n[1]]);
      });
      if (pts.length < 5) { toast('✕ ' + t('calFile')); return; }
      pts.sort((a, b) => a[0] - b[0]);
      h.cal = { name: f.name, pts, sens }; save(); go('hardware');
    };
    $('#cmAdd').onclick = () => {
      const g = k => $('#f_' + k).value; const maker = g('cm_maker').trim(), model = g('cm_model').trim(); if (!model) return;
      const id = 'custom-' + Date.now().toString(36);
      if (g('cm_kind') === 'iface') { S.custom.interfaces.push({ id, maker, model, ins: +g('cm_ins') || 2, outs: +g('cm_outs') || 2, match: [model.toLowerCase()], verified: false }); h.iface = id; }
      else { S.custom.mics.push({ id, maker, model, type: 'analog', phantom: '—', sens_dBV: null, verified: false }); h.mic = id; }
      save(); go('hardware'); toast(t('saved'));
    };
    const fig = $('#calFig', root);
    if (fig) canvasIn(fig, (g, W, H) => plotCurve(g, W, H, S.hw.cal.pts, -12, 12, 'dB'));
  }
};

/* log-frequency plot helpers */
const LF = [20, 20000], FLAB = [31, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
const NOM = [20, 25, 31.5, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500, 16000, 20000];
const fLab = f => f >= 1000 ? +(f / 1000).toFixed(2) + 'k' : +f.toFixed(1);
function axes(g, W, H, pad, ymin, ymax, ystep, unit, fr = LF) {
  const lr = Math.log10(fr[1] / fr[0]);
  const x = f => pad.l + (Math.log10(f / fr[0]) / lr) * (W - pad.l - pad.r);
  const y = v => pad.t + (1 - (v - ymin) / (ymax - ymin)) * (H - pad.t - pad.b);
  g.clearRect(0, 0, W, H); g.font = '11px system-ui, sans-serif'; g.fillStyle = css('--muted'); g.strokeStyle = css('--grid'); g.lineWidth = 1;
  // choose label density from the visible span: octaves when wide, 1/3-octave nominals when zoomed in
  let labs = (lr > 2.2 ? FLAB : NOM).filter(f => f >= fr[0] && f <= fr[1]);
  const maxLabs = Math.max(4, Math.floor((W - pad.l - pad.r) / 46));
  if (labs.length > maxLabs) { const step = Math.ceil(labs.length / maxLabs); labs = labs.filter((_, i) => i % step === 0); }
  labs.forEach(f => { g.beginPath(); g.moveTo(x(f), pad.t); g.lineTo(x(f), H - pad.b); g.stroke(); g.textAlign = 'center'; g.fillText(fLab(f), x(f), H - pad.b + 14); });
  for (let v = ymin; v <= ymax + 1e-9; v += ystep) { g.beginPath(); g.moveTo(pad.l, y(v)); g.lineTo(W - pad.r, y(v)); g.stroke(); g.textAlign = 'right'; g.fillText(v + (v === ymax ? ' ' + unit : ''), pad.l - 6, y(v) + 4); }
  return { x, y, fOf: px => fr[0] * 10 ** (((px - pad.l) / (W - pad.l - pad.r)) * lr) };
}
function plotCurve(g, W, H, pts, ymin, ymax, unit) {
  const pad = { l: 46, r: 12, t: 12, b: 24 }; const { x, y } = axes(g, W, H, pad, ymin, ymax, 6, unit);
  g.strokeStyle = css('--accent'); g.lineWidth = 2; g.beginPath();
  pts.forEach(([f, v], i) => { if (f < LF[0] || f > LF[1]) return; const X = x(f), Y = y(Math.max(ymin, Math.min(ymax, v))); i ? g.lineTo(X, Y) : g.moveTo(X, Y); });
  g.stroke();
}

/* Signal generator */
const G = { ctx: null, src: null, gain: null, an: null, merger: null, raf: 0, playing: false, bufKey: '', buf: null, fileBuf: null, fileName: '' };
const NOISE = ['pink', 'white', 'speech'];
const PERIODS = [8192, 16384, 32768, 65536, 131072];

// in-place radix-2 FFT (inverse when inv = true; no 1/N scaling)
function fft(re, im, inv) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (inv ? 2 : -2) * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) { const a = i + k, b = a + len / 2, tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr; } }
  }
}
// IEC 60268-16 male speech spectrum, octave-band levels in dB (125 Hz – 8 kHz)
const SPEECH = [[125, 2.9], [250, 2.9], [500, -0.8], [1000, -6.8], [2000, -12.8], [4000, -18.8], [8000, -24.8]];
function speechOct(f) {
  if (f <= SPEECH[0][0]) return SPEECH[0][1] - 12 * Math.max(0, Math.log2(SPEECH[0][0] / f) - 0.5);
  if (f >= 8000) return SPEECH[6][1] - 12 * Math.max(0, Math.log2(f / 8000) - 0.5);
  for (let i = 1; i < SPEECH.length; i++) if (f <= SPEECH[i][0]) { const [f0, a] = SPEECH[i - 1], [f1, b] = SPEECH[i]; return a + (b - a) * Math.log2(f / f0) / Math.log2(f1 / f0); }
}
// periodic (pseudorandom) noise: exact spectrum, random phase, loops seamlessly; period = FFT size
function shapedNoise(N, fs, type) {
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let k = 1; k < N / 2; k++) {
    const f = k * fs / N; if (f < 10) continue;
    const a = type === 'white' ? 1 : type === 'pink' ? 1 / Math.sqrt(f) : Math.sqrt(10 ** (speechOct(f) / 10) / f);
    const ph = Math.random() * 2 * Math.PI; re[k] = a * Math.cos(ph); im[k] = a * Math.sin(ph); re[N - k] = re[k]; im[N - k] = -im[k];
  }
  fft(re, im, true);
  let ms = 0; for (let i = 0; i < N; i++) ms += re[i] * re[i]; const g = 1 / Math.sqrt(ms / N);
  const out = new Float32Array(N); for (let i = 0; i < N; i++) out[i] = re[i] * g; return out;
}
function genBuffer(s) {
  const ctx = G.ctx, fs = ctx.sampleRate, type = s.sig;
  if (NOISE.includes(type)) {
    const N = s.noiseType === 'periodic' ? s.period : 1 << 19;
    const b = ctx.createBuffer(1, N, fs);
    if (type === 'speech' || s.noiseType === 'periodic') { b.copyToChannel(shapedNoise(N, fs, type), 0); return b; }
    const d = b.getChannelData(0); let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < N; i++) {
      const w = Math.random() * 2 - 1; let v = w;
      if (type === 'pink') {
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        v = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362; b6 = w * 0.115926;
      }
      if (pass) d[i] = v;
    }
    let ms = 0; for (let i = 0; i < N; i++) ms += d[i] * d[i]; const k = 1 / Math.sqrt(ms / N); for (let i = 0; i < N; i++) d[i] *= k;
    return b;
  }
  if (type === 'sweep') {
    const T = Math.max(1, Math.min(30, s.sweepLen || 5)), f1 = Math.max(10, Math.min(s.sf1 || 20, (s.sf2 || 20000) - 1)), f2 = Math.min(fs / 2 - 100, Math.max(f1 + 1, s.sf2 || 20000));
    const n = Math.round((T + 0.5) * fs), b = ctx.createBuffer(1, n, fs), d = b.getChannelData(0);
    const L = T / Math.log(f2 / f1), fade = Math.round(0.01 * fs), m = Math.round(T * fs);
    for (let i = 0; i < m; i++) { const tt = i / fs; let v = Math.SQRT2 * Math.sin(2 * Math.PI * f1 * L * (Math.exp(tt / L) - 1));
      if (i < fade) v *= i / fade; if (i > m - fade) v *= (m - i) / fade; d[i] = v; }
    return b;
  }
  // polarity pulse: fast positive rise, slow decay, twice per second (peak normalised)
  const n = Math.round(0.5 * fs), b = ctx.createBuffer(1, n, fs), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) { const tt = i / fs; d[i] = Math.exp(-tt / 0.002) * (1 - Math.exp(-tt / 0.0001)); }
  let mx = 0; for (let i = 0; i < n; i++) mx = Math.max(mx, d[i]); for (let i = 0; i < n; i++) d[i] /= mx;
  return b;
}
const bufKeyOf = s => s.sig + (NOISE.includes(s.sig) ? `|${s.noiseType}|${s.period}` : s.sig === 'sweep' ? `|${s.sweepLen}|${s.sf1}|${s.sf2}` : '');
function ensureCtx() {
  if (G.ctx) return G.ctx;
  {
    G.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'playback' });
    G.gain = G.ctx.createGain(); G.gain.gain.value = 0;
    G.an = G.ctx.createAnalyser(); G.an.fftSize = 32768; G.an.smoothingTimeConstant = 0.85;
    G.merger = G.ctx.createChannelMerger(2); G.merger.connect(G.ctx.destination); G.gain.connect(G.an);
    G.trim = [G.ctx.createGain(), G.ctx.createGain()]; G.trim[0].connect(G.merger, 0, 0); G.trim[1].connect(G.merger, 0, 1);
    // band-limiting filters for noise: 24 dB/oct high-pass and low-pass (two 2nd-order stages each)
    G.f = ['highpass', 'highpass', 'lowpass', 'lowpass'].map(type => { const b = G.ctx.createBiquadFilter(); b.type = type; b.Q.value = Math.SQRT1_2; return b; });
    for (let i = 0; i < 3; i++) G.f[i].connect(G.f[i + 1]); G.f[3].connect(G.gain);
  }
  return G.ctx;
}
async function genStart(s) {
  ensureCtx();
  await G.ctx.resume();
  if (S.hw.devOut && G.ctx.setSinkId) { try { await G.ctx.setSinkId(S.hw.devOut); } catch (e) {} }
  genRoute(s); genFilters(s); genTrim(s);
  if (s.sig === 'sine') { const o = G.ctx.createOscillator(); o.frequency.value = s.freq; const k = G.ctx.createGain(); k.gain.value = Math.SQRT2; o.connect(k); k.connect(G.gain); o.start(); G.src = o; }
  else if (s.sig === 'file') {
    if (!G.fileBuf) return false;
    const b = G.ctx.createBufferSource(); b.buffer = G.fileBuf; b.loop = !!s.fileLoop; b.connect(G.gain); b.start(); G.src = b;
    b.onended = () => { if (G.src === b && G.playing) { genStop(); const pb = $('#playBtn'); if (pb) pb.textContent = t('play'); } };
  } else {
    const key = bufKeyOf(s);
    if (G.bufKey !== key || !G.buf || G.buf.sampleRate !== G.ctx.sampleRate) { G.buf = genBuffer(s); G.bufKey = key; }
    const b = G.ctx.createBufferSource(); b.buffer = G.buf; b.loop = true;
    b.connect(NOISE.includes(s.sig) ? G.f[0] : G.gain); b.start(); G.src = b;
  }
  const now = G.ctx.currentTime, target = 10 ** (s.level / 20), gp = G.gain.gain;
  gp.cancelScheduledValues(now);
  if (s.fade === 'exp15') { gp.setValueAtTime(target * 1e-3, now); gp.exponentialRampToValueAtTime(target, now + 1.5); }   // 60 dB rise over 1.5 s
  else { gp.setValueAtTime(0, now); gp.linearRampToValueAtTime(target, now + 0.5); }
  G.playing = true; return true;
}
function genRoute(s) {
  try { G.gain.disconnect(G.trim[0]); } catch (e) {} try { G.gain.disconnect(G.trim[1]); } catch (e) {}
  if (s.ch !== 'R') G.gain.connect(G.trim[0]);
  if (s.ch !== 'L') G.gain.connect(G.trim[1]);
}
function genTrim(s) { if (!G.trim) return; const now = G.ctx.currentTime; G.trim[0].gain.setTargetAtTime(10 ** ((s.trimL || 0) / 20), now, 0.03); G.trim[1].gain.setTargetAtTime(10 ** ((s.trimR || 0) / 20), now, 0.03); }
function genFilters(s) {
  if (!G.f) return; const now = G.ctx.currentTime, ny = G.ctx.sampleRate / 2 - 100;
  const hp = s.hpOn ? Math.max(10, Math.min(ny, s.hp)) : 5, lp = s.lpOn ? Math.max(20, Math.min(ny, s.lp)) : ny;
  G.f[0].frequency.setTargetAtTime(hp, now, 0.02); G.f[1].frequency.setTargetAtTime(hp, now, 0.02);
  G.f[2].frequency.setTargetAtTime(lp, now, 0.02); G.f[3].frequency.setTargetAtTime(lp, now, 0.02);
}
function genStop() {
  if (!G.playing) return; const now = G.ctx.currentTime, src = G.src;
  G.gain.gain.cancelScheduledValues(now); G.gain.gain.setValueAtTime(G.gain.gain.value, now); G.gain.gain.linearRampToValueAtTime(0, now + 0.15);
  setTimeout(() => { try { src.onended = null; src.stop(); } catch (e) {} }, 220); G.src = null; G.playing = false;
}

const RES = [['1', '1/1'], ['3', '1/3'], ['6', '1/6'], ['12', '1/12'], ['24', '1/24'], ['48', '1/48'], ['fft', 'FFT']];
const ZOOM = [['full', '20 Hz – 20 kHz', 20, 20000], ['sub', '20 – 200 Hz', 20, 200], ['low', '50 – 500 Hz', 50, 500], ['mid', '200 Hz – 5 kHz', 200, 5000], ['high', '2 – 20 kHz', 2000, 20000], ['custom', '', 0, 0]];
const BANDS = [['full', 20, 20000, false, false], ['subs', 20, 120, false, true], ['tops', 100, 20000, true, false], ['voice', 100, 8000, true, true], ['custom', 0, 0]];
const PRESET_KEYS = ['sig', 'freq', 'level', 'ch', 'sweepLen', 'sf1', 'sf2', 'band', 'hp', 'lp', 'hpOn', 'lpOn', 'noiseType', 'period', 'trimL', 'trimR', 'fade', 'fileLoop'];
const logPos = f => Math.round(1000 * Math.log10(f / 20) / 3), posLog = p => 20 * 10 ** (3 * p / 1000);
const kLab = n => (n / 1024) + 'K';
V.gen = {
  def: { sig: 'pink', freq: 1000, level: -30, ch: 'B', sweepLen: 5, sf1: 20, sf2: 20000, res: '12', zoom: 'full', zf1: 20, zf2: 20000, ymin: -90,
         band: 'full', hp: 20, lp: 20000, hpOn: false, lpOn: false, peak: false, noiseType: 'periodic', period: 32768,
         trimL: 0, trimR: 0, fade: 'exp15', fileLoop: true, slot: 0 },
  html() {
    const s = st('gen', this.def), noise = NOISE.includes(s.sig), fs = G.ctx ? G.ctx.sampleRate : (S.hw.rate || 48000);
    const P = S.genPresets || (S.genPresets = Array(10).fill(null));
    const ifc = ifaces().find(x => x.id === S.hw.iface) || {}; const on = S.hw.outNames || [];
    const nL = on[0] || (ifc.outputs || [])[0] || t('left'), nR = on[1] || (ifc.outputs || [])[1] || t('right');
    const steps = [['-1/3', -1 / 3, 'oct'], ['-1/12', -1 / 12, 'oct'], ['-1 Hz', -1, 'hz'], ['-0.1', -0.1, 'hz'], ['+0.1', 0.1, 'hz'], ['+1 Hz', 1, 'hz'], ['+1/12', 1 / 12, 'oct'], ['+1/3', 1 / 3, 'oct']];
    return `<h1>${esc(t('genTitle'))}</h1><p class="lead">${esc(t('genSafety'))}</p>
    <div class="split"><div>
      <div class="fig" id="specFig" style="min-height:400px"><div class="legend" id="specLeg" style="top:10px;bottom:auto"></div></div>
      <div class="card" style="margin-top:12px"><div class="grid g2">
        <div><label>${esc(t('resol'))}</label>${seg('res', s.res, RES)}</div>
        <div><label>${esc(t('dispRange'))}</label>${seg('zoom', s.zoom, ZOOM.map(([v, l]) => [v, l || t('custom')]))}</div></div>
        ${s.zoom === 'custom' ? `<div class="grid g3" style="margin-top:10px">${field('zf1', t('fromHz'), s.zf1, { min: 10, max: 20000 })}${field('zf2', t('toHz'), s.zf2, { min: 20, max: 24000 })}</div>` : ''}
        <div class="grid g3" style="margin-top:10px">${field('ymin', t('dbFloor'), s.ymin, { opts: [[-60, '−60 dB'], [-90, '−90 dB'], [-120, '−120 dB']] })}
          <div class="f"><label>&nbsp;</label><button class="ghost" id="peakBtn" style="width:100%">${esc(t('peakHold'))}: ${esc(s.peak ? t('on') : t('off'))}</button></div></div>
        <p class="note" style="margin-top:0">${esc(t('cursorHint'))}</p>
      </div>
      <div class="card" style="margin-top:12px"><h2>${esc(t('presets'))}</h2>
        <div class="seg">${P.map((p, i) => `<button type="button" data-preset-slot="${i}" class="${p ? '' : 'ghost'}" title="${esc(p ? p.name : t('emptySlot'))}" style="min-height:40px">${i + 1}${p ? ' · ' + esc(p.name) : ''}</button>`).join('')}</div>
        <div class="grid g3" style="margin-top:12px;align-items:end">
          ${field('slot', t('slot'), s.slot, { opts: P.map((p, i) => [i, `${i + 1}${p ? ' · ' + p.name : ' · ' + t('emptySlot')}`]) })}
          <div class="f"><label for="pName">${esc(t('presetName'))}</label><input id="pName" type="text" value="${esc(P[s.slot] ? P[s.slot].name : '')}"></div>
          <div class="f row"><button id="pSave">${esc(t('savePreset'))}</button>${P[s.slot] ? `<button class="ghost" id="pClear">${esc(t('del'))}</button>` : ''}</div></div>
        <p class="note" style="margin-top:0">${esc(t('presetNote'))}</p></div>
    </div>
    <div class="card">
      <label>${esc(t('signal'))}</label>${seg('sig', s.sig, [['pink', t('pink')], ['white', t('white')], ['speech', t('speechN')], ['sine', t('sine')], ['sweep', t('sweep')], ['pulse', t('pulse')], ['file', t('fileSig')]])}
      <div style="height:12px"></div>
      ${noise ? `<label>${esc(t('noiseType'))}</label>${seg('noiseType', s.sig === 'speech' ? 'periodic' : s.noiseType, s.sig === 'speech' ? [['periodic', t('periodic')]] : [['periodic', t('periodic')], ['random', t('random')]])}
        ${s.noiseType === 'periodic' || s.sig === 'speech' ? `<div style="height:10px"></div>${field('period', t('period'), s.period, { opts: PERIODS.map(n => [n, `${kLab(n)} · ${fx(n / fs, 2)} s`]) })}` : '<div style="height:12px"></div>'}
        <p class="note" style="margin-top:0">${esc(s.sig === 'speech' ? t('speechNote') : s.noiseType === 'periodic' ? t('periodicNote') : t('randomNote'))}</p>
        <label>${esc(t('bandLim'))}</label>${seg('band', s.band, [['full', t('bFull')], ['subs', t('bSubs')], ['tops', t('bTops')], ['voice', t('bVoice')], ['custom', t('custom')]])}
        <div class="grid g2" style="margin-top:10px">${field('hp', t('hpf') + (s.hpOn ? '' : ' · ' + t('off')), s.hp, { min: 10, max: 20000 })}${field('lp', t('lpf') + (s.lpOn ? '' : ' · ' + t('off')), s.lp, { min: 20, max: 24000 })}</div>` : ''}
      ${s.sig === 'sine' ? `${field('freq', t('freq'), s.freq, { min: 10, max: 22000, step: 0.1 })}
        <input type="range" id="freqSl" min="0" max="1000" step="1" value="${logPos(s.freq)}" aria-label="${esc(t('freq'))}">
        <div class="seg" style="margin:8px 0">${steps.map(([l, v, u]) => `<button type="button" class="ghost" data-step="${v}" data-u="${u}" style="min-height:36px;padding:6px 10px">${l}</button>`).join('')}</div>
        <div class="seg" style="margin-bottom:12px">${[31.5, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000].map(f => `<button type="button" data-preset="${f}" class="${s.freq === f ? 'on' : ''}" style="min-height:36px;padding:6px 10px">${fLab(f)}</button>`).join('')}</div>` : ''}
      ${s.sig === 'sweep' ? `<div class="grid g3">${field('sf1', t('fromHz'), s.sf1, { min: 10, max: 20000 })}${field('sf2', t('toHz'), s.sf2, { min: 20, max: 24000 })}${field('sweepLen', t('sweepLen'), s.sweepLen, { min: 1, max: 30 })}</div>` : ''}
      ${s.sig === 'file' ? `<label for="wavIn">${esc(t('fileLoad'))}</label><input type="file" id="wavIn" accept=".wav,.aif,.aiff,.flac,.mp3,audio/*">
        <p class="note">${G.fileBuf ? `✓ ${esc(G.fileName)} · ${fx(G.fileBuf.duration, 1)} s · ${G.fileBuf.sampleRate} Hz` : esc(t('fileNone'))}</p>
        <label class="row" style="color:var(--ink);font-size:15px;gap:8px;margin-bottom:12px"><input type="checkbox" id="fileLoop" style="width:22px;min-height:22px"${s.fileLoop ? ' checked' : ''}>${esc(t('loop'))}</label>` : ''}
      <div class="f"><label for="f_level">${esc(t('level'))} <b class="num" id="lvlOut">${fx(s.level, 1)}</b> ${s.sig === 'pulse' || s.sig === 'file' ? 'peak' : 'RMS'}</label>
        <input type="range" id="f_level" data-k="level" min="-60" max="-6" step="0.5" value="${s.level}"></div>
      <label>${esc(t('fadeIn'))}</label>${seg('fade', s.fade, [['exp15', t('fadeExp')], ['lin05', t('fadeLin')]])}
      <div style="height:12px"></div>
      <label>${esc(t('outCh'))}</label>${seg('ch', s.ch, [['L', nL], ['R', nR], ['B', t('both')]])}
      <div class="grid g2" style="margin-top:10px">
        <div class="f"><label for="oN0">${esc(t('outName'))} 1</label><input id="oN0" data-oname="0" type="text" value="${esc(nL)}"></div>
        <div class="f"><label for="oN1">${esc(t('outName'))} 2</label><input id="oN1" data-oname="1" type="text" value="${esc(nR)}"></div>
        ${field('trimL', t('trim') + ' 1 (dB)', s.trimL, { min: -40, max: 0, step: 0.5 })}${field('trimR', t('trim') + ' 2 (dB)', s.trimR, { min: -40, max: 0, step: 0.5 })}</div>
      ${field('devOut', t('outDev'), S.hw.devOut, { opts: [['', t('sysDefault')]].concat((scanned?.outs || []).map(d => [d.deviceId, d.label || d.deviceId.slice(0, 8)])) })}
      ${('setSinkId' in AudioContext.prototype) ? '' : `<p class="note">${esc(t('genNoSink'))}</p>`}
      <button class="big" id="playBtn" style="width:100%">${esc(G.playing ? t('stop') : t('play'))}</button>
    </div></div>`;
  },
  bind(root) {
    const s = st('gen', this.def), fig = $('#specFig', root), P = S.genPresets;
    G.peakArr = null; G.cursor = null;
    const draw = canvasIn(fig, (g, W, H) => drawSpec(g, W, H, s));
    const restart = () => { genStop(); setTimeout(() => genStart(s).then(() => go('gen')), 240); };
    $$('[data-seg]', root).forEach(b => b.onclick = () => {
      const k = b.dataset.seg; s[k] = b.dataset.v;
      if (k === 'zoom' && s.zoom !== 'custom') { const z = ZOOM.find(x => x[0] === s.zoom); s.zf1 = z[2]; s.zf2 = z[3]; }
      if (k === 'band' && s.band !== 'custom') { const z = BANDS.find(x => x[0] === s.band); s.hp = z[1]; s.lp = z[2]; s.hpOn = z[3]; s.lpOn = z[4]; if (G.playing) genFilters(s); }
      if (k === 'res') G.peakArr = null;
      save();
      if (k === 'ch' && G.playing) genRoute(s);
      if ((k === 'sig' || k === 'noiseType') && G.playing) return restart();
      go('gen');
    });
    $$('[data-k]', root).forEach(el => el.addEventListener('input', () => {
      const k = el.dataset.k;
      if (k === 'devOut') { S.hw.devOut = el.value; save(); if (G.ctx && G.ctx.setSinkId) G.ctx.setSinkId(el.value).catch(() => {}); return; }
      const v = parseFloat(el.value); if (!Number.isFinite(v)) return; s[k] = v;
      if (k === 'hp') { s.hpOn = v > 10; s.band = 'custom'; } if (k === 'lp') { s.lpOn = v < 20000; s.band = 'custom'; }
      save();
      if (k === 'slot') return go('gen');
      if (k === 'level') { $('#lvlOut').textContent = fx(s.level, 1); if (G.playing) G.gain.gain.setTargetAtTime(10 ** (s.level / 20), G.ctx.currentTime, 0.05); }
      if (k === 'freq') setFreq(s.freq, false);
      if ((k === 'hp' || k === 'lp') && G.playing) genFilters(s);
      if ((k === 'trimL' || k === 'trimR') && G.playing) genTrim(s);
      if (k === 'period') { if (G.playing) restart(); else go('gen'); }
      if (['zf1', 'zf2', 'ymin'].includes(k)) { G.peakArr = null; draw(); }
    }));
    $$('[data-oname]', root).forEach(el => el.addEventListener('change', () => { const o = S.hw.outNames || (S.hw.outNames = []); o[+el.dataset.oname] = el.value.trim(); save(); go('gen'); }));
    const setFreq = (f, updInput = true) => {
      s.freq = Math.round(Math.max(10, Math.min(22000, f)) * 10) / 10; save();
      if (updInput && $('#f_freq')) $('#f_freq').value = s.freq;
      if ($('#freqSl')) $('#freqSl').value = logPos(s.freq);
      if (G.playing && G.src && G.src.frequency) G.src.frequency.setTargetAtTime(s.freq, G.ctx.currentTime, 0.01);
      $$('[data-preset]', root).forEach(b => b.classList.toggle('on', +b.dataset.preset === s.freq));
    };
    const sl = $('#freqSl', root); if (sl) sl.oninput = () => setFreq(posLog(+sl.value));
    $$('[data-step]', root).forEach(b => b.onclick = () => { const v = +b.dataset.step; setFreq(b.dataset.u === 'oct' ? s.freq * 2 ** v : s.freq + v); });
    $$('[data-preset]', root).forEach(b => b.onclick = () => setFreq(+b.dataset.preset));
    // presets: recall on click, save to the selected slot
    $$('[data-preset-slot]', root).forEach(b => b.onclick = () => {
      const i = +b.dataset.presetSlot, p = P[i]; s.slot = i;
      if (p) { const was = G.playing, oldSig = s.sig, oldKey = bufKeyOf(s); Object.assign(s, JSON.parse(JSON.stringify(p.set))); save(); toast(`${i + 1} · ${p.name}`);
        if (was) { if (s.sig !== oldSig || bufKeyOf(s) !== oldKey) return restart(); genRoute(s); genFilters(s); genTrim(s); G.gain.gain.setTargetAtTime(10 ** (s.level / 20), G.ctx.currentTime, 0.05); if (G.src && G.src.frequency) G.src.frequency.setTargetAtTime(s.freq, G.ctx.currentTime, 0.01); } }
      save(); go('gen');
    });
    $('#pSave').onclick = () => { const set = {}; PRESET_KEYS.forEach(k => set[k] = s[k]); P[s.slot] = { name: $('#pName').value.trim() || `${t('presets')} ${s.slot + 1}`, set }; save(); toast(t('saved')); go('gen'); };
    const pc = $('#pClear', root); if (pc) pc.onclick = () => { P[s.slot] = null; save(); go('gen'); };
    const wi = $('#wavIn', root);
    if (wi) wi.onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      try { ensureCtx();
        G.fileBuf = await G.ctx.decodeAudioData(await f.arrayBuffer()); G.fileName = f.name; go('gen');
      } catch (err) { toast('✕ ' + t('fileBad')); }
    };
    const fl = $('#fileLoop', root); if (fl) fl.onchange = () => { s.fileLoop = fl.checked; save(); if (G.playing && G.src) G.src.loop = fl.checked; };
    $('#peakBtn').onclick = () => { s.peak = !s.peak; G.peakArr = null; save(); go('gen'); };
    fig.addEventListener('pointermove', e => { const r = fig.getBoundingClientRect(); G.cursor = e.clientX - r.left; if (!G.playing) draw(); });
    fig.addEventListener('pointerleave', () => { G.cursor = null; if (!G.playing) draw(); });
    $('#playBtn').onclick = async () => {
      if (G.playing) { genStop(); $('#playBtn').textContent = t('play'); }
      else { const ok = await genStart(s); if (ok === false) { toast(t('fileNone')); return; } $('#playBtn').textContent = t('stop'); loop(); }
    };
    const loop = () => { cancelAnimationFrame(G.raf); const tick = () => { draw(); if (G.playing || G.fade-- > 0) G.raf = requestAnimationFrame(tick); }; G.fade = 40; tick(); };
    if (G.playing) loop();
  }
};

// Analyser uses a Blackman window and 1/N scaling. These corrections make a sine read its RMS level in FFT view,
// and band sums read true RMS (dBFS) for both tones and noise.
const FFT_CORR = 20 * Math.log10((1 / Math.SQRT2) / 0.21), BAND_CORR = 10 * Math.log10(2 / 0.3046);
function drawSpec(g, W, H, s) {
  const fr = [Math.max(10, Math.min(s.zf1, s.zf2 - 1)), Math.max(s.zf1 + 1, s.zf2)], ymin = s.ymin || -90;
  const pad = { l: 46, r: 12, t: 14, b: 26 }; const { x, y, fOf } = axes(g, W, H, pad, ymin, 0, ymin <= -120 ? 20 : 15, 'dB', fr);
  const leg = $('#specLeg'); if (leg) leg.textContent = `${s.res === 'fft' ? 'FFT' : '1/' + s.res + ' oct'} · dBFS RMS`;
  if (!G.an || !G.ctx) return;
  const n = G.an.frequencyBinCount, d = new Float32Array(n); G.an.getFloatFrequencyData(d);
  const bw = G.ctx.sampleRate / G.an.fftSize, clamp = v => Math.max(ymin, Math.min(0, v));
  const bands = [];
  if (s.res === 'fft') {
    const k0 = Math.max(1, Math.floor(fr[0] / bw)), k1 = Math.min(n - 1, Math.ceil(fr[1] / bw));
    for (let k = k0; k <= k1; k++) bands.push({ f: k * bw, lo: (k - 0.5) * bw, hi: (k + 0.5) * bw, db: d[k] + FFT_CORR });
  } else {
    const N = +s.res, i0 = Math.floor(N * Math.log2(fr[0] / 1000)) - 1, i1 = Math.ceil(N * Math.log2(fr[1] / 1000)) + 1;
    for (let i = i0; i <= i1; i++) {
      const fc = 1000 * 2 ** (i / N), lo = fc / 2 ** (1 / (2 * N)), hi = fc * 2 ** (1 / (2 * N));
      if (hi < fr[0] || lo > fr[1] || fc > G.ctx.sampleRate / 2) continue;
      // sum power of FFT bins in the band; bands narrower than one bin take the nearest bin, scaled to the band width
      let p = 0; const ka = Math.ceil(lo / bw), kb = Math.floor(hi / bw);
      if (kb >= ka) for (let k = Math.max(1, ka); k <= Math.min(n - 1, kb); k++) p += 10 ** (d[k] / 10);
      else { const k = Math.min(n - 1, Math.max(1, Math.round(fc / bw))); p = 10 ** (d[k] / 10) * (hi - lo) / bw; }
      bands.push({ f: fc, lo, hi, db: p > 0 ? 10 * Math.log10(p) + BAND_CORR : -300 });
    }
  }
  if (s.peak) { if (!G.peakArr || G.peakArr.length !== bands.length) G.peakArr = bands.map(b => b.db); else bands.forEach((b, i) => G.peakArr[i] = Math.max(G.peakArr[i], b.db)); }
  const ac = css('--accent');
  if (s.res === 'fft') {
    g.strokeStyle = ac; g.lineWidth = 1.5; g.beginPath(); let started = false, lastX = -1;
    bands.forEach(b => { const X = x(Math.max(fr[0], b.f)); if (X - lastX < 0.5) return; lastX = X; const Y = y(clamp(b.db)); started ? g.lineTo(X, Y) : (g.moveTo(X, Y), started = true); }); g.stroke();
  } else {
    g.fillStyle = ac;
    bands.forEach(b => { const x0 = x(Math.max(fr[0], b.lo)), x1 = x(Math.min(fr[1], b.hi)), v = clamp(b.db); const gap = x1 - x0 > 4 ? 1 : 0; g.fillRect(x0 + gap, y(v), Math.max(1, x1 - x0 - 2 * gap), y(ymin) - y(v)); });
  }
  if (s.peak && G.peakArr) { g.fillStyle = css('--warn'); bands.forEach((b, i) => { const x0 = x(Math.max(fr[0], b.lo)), x1 = x(Math.min(fr[1], b.hi)); g.fillRect(x0, y(clamp(G.peakArr[i])) - 1, Math.max(1, x1 - x0), 2); }); }
  if (G.cursor != null && G.cursor > pad.l && G.cursor < W - pad.r) {
    const f = fOf(G.cursor), b = bands.find(q => f >= q.lo && f < q.hi);
    g.strokeStyle = css('--ink'); g.setLineDash([3, 3]); g.beginPath(); g.moveTo(G.cursor, pad.t); g.lineTo(G.cursor, H - pad.b); g.stroke(); g.setLineDash([]);
    const txt = `${f >= 1000 ? (f / 1000).toFixed(2) + ' kHz' : f.toFixed(1) + ' Hz'}${b && b.db > -300 ? ' · ' + fx(b.db, 1) + ' dB' : ''}`;
    g.font = '600 12px system-ui, sans-serif'; const tw = g.measureText(txt).width + 14, bx = Math.min(W - pad.r - tw, Math.max(pad.l, G.cursor + 8));
    g.fillStyle = css('--panel'); g.fillRect(bx, pad.t + 4, tw, 22); g.fillStyle = css('--ink'); g.textAlign = 'left'; g.fillText(txt, bx + 7, pad.t + 19);
  }
}

/* Live compare: source (reference) vs output (measurement mic) – dual-channel transfer function */
const M = { on: false, ring: 1 << 18, x: null, y: null, w: 0, node: null, stream: null, src: null, split: null, avg: null, cnt: 0,
            last: 0, lastTrack: 0, peak: [-120, -120], disp: null, err: '', raf: 0, delayInfo: null };
const CAP_CODE = `class Cap extends AudioWorkletProcessor{constructor(){super();this.n=0;this.a=new Float32Array(2048);this.b=new Float32Array(2048);}
process(inp){const r=inp[0]&&inp[0][0],m=inp[1]&&inp[1][0],L=(r||m||[]).length||128;for(let i=0;i<L;i++){this.a[this.n+i]=r?r[i]:0;this.b[this.n+i]=m?m[i]:0;}
this.n+=L;if(this.n>=2048){this.port.postMessage([this.a,this.b],[this.a.buffer,this.b.buffer]);this.a=new Float32Array(2048);this.b=new Float32Array(2048);this.n=0;}return true;}}
registerProcessor('meezan-cap',Cap);`;
function hann(N) { const w = new Float64Array(N); for (let i = 0; i < N; i++) w[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N); return w; }
const HANN = {};
function ringSeg(buf, end, N) { // last N samples of a ring buffer ending at absolute index `end`
  const out = new Float64Array(N), R = M.ring; for (let i = 0; i < N; i++) out[i] = buf[((end - N + i) % R + R) % R]; return out;
}
async function cmpStart(s) {
  M.err = ''; ensureCtx(); await G.ctx.resume();
  M.x = new Float32Array(M.ring); M.y = new Float32Array(M.ring); M.w = 0; M.avg = null; M.cnt = 0;
  const onBlock = (a, b) => { const R = M.ring; let pa = 0, pb = 0;
    for (let i = 0; i < a.length; i++) { const k = (M.w + i) % R; M.x[k] = a[i]; M.y[k] = b[i]; pa = Math.max(pa, Math.abs(a[i])); pb = Math.max(pb, Math.abs(b[i])); }
    M.w += a.length; M.peak = [Math.max(M.peak[0] - 1.5, 20 * Math.log10(pa + 1e-9)), Math.max(M.peak[1] - 1.5, 20 * Math.log10(pb + 1e-9))]; };
  // capture node: AudioWorklet where the page origin allows it, otherwise ScriptProcessor (works from file:// in the desktop app)
  M.merge = G.ctx.createChannelMerger(2);
  let worklet = false;
  if (location.protocol.startsWith('http') && G.ctx.audioWorklet) {
    try { if (!M.workletLoaded) { const url = URL.createObjectURL(new Blob([CAP_CODE], { type: 'text/javascript' })); await G.ctx.audioWorklet.addModule(url); M.workletLoaded = true; }
      M.node = new AudioWorkletNode(G.ctx, 'meezan-cap', { numberOfInputs: 2, numberOfOutputs: 1, outputChannelCount: [1] });
      M.node.port.onmessage = e => onBlock(e.data[0], e.data[1]); worklet = true;
    } catch (e) { worklet = false; }
  }
  if (!worklet) {
    M.node = G.ctx.createScriptProcessor(4096, 2, 1);
    M.node.onaudioprocess = e => { const ib = e.inputBuffer; onBlock(ib.getChannelData(0).slice(), ib.getChannelData(1).slice()); };
    M.merge.connect(M.node);
  }
  M.inRef = worklet ? [M.node, 0] : [M.merge, 0]; M.inMic = worklet ? [M.node, 1] : [M.merge, 1];
  const mute = G.ctx.createGain(); mute.gain.value = 0; M.node.connect(mute); mute.connect(G.ctx.destination); M.mute = mute;
  const needInput = true;
  if (needInput) {
    try {
      M.stream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: S.hw.devIn ? { exact: S.hw.devIn } : undefined, channelCount: { ideal: 2 },
        echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch (e) { M.stream = null; if (s.refSrc !== 'gen') { M.err = t('noInput'); cmpStop(); return false; } M.err = t('noInputGen'); }
    if (M.stream) {
    M.src = G.ctx.createMediaStreamSource(M.stream); M.split = G.ctx.createChannelSplitter(2); M.src.connect(M.split);
    const nch = M.stream.getAudioTracks()[0].getSettings().channelCount || 2; M.nch = nch;
    const micCh = Math.min(nch - 1, S.hw.micIn || 0), refCh = Math.min(nch - 1, S.hw.ref || 0);
    M.split.connect(M.inMic[0], micCh, M.inMic[1]);
    if (s.refSrc === 'input') M.split.connect(M.inRef[0], refCh, M.inRef[1]);
    }
  }
  if (s.refSrc === 'gen') G.gain.connect(M.inRef[0], 0, M.inRef[1]);
  M.on = true; return true;
}
function cmpStop() {
  M.on = false; cancelAnimationFrame(M.raf);
  try { G.gain && M.inRef && G.gain.disconnect(M.inRef[0]); } catch (e) {}
  try { if (M.node) { M.node.onaudioprocess = null; M.node.disconnect(); } M.merge && M.merge.disconnect(); M.split && M.split.disconnect(); M.src && M.src.disconnect(); M.mute && M.mute.disconnect(); } catch (e) {}
  if (M.stream) M.stream.getTracks().forEach(tr => tr.stop());
  M.node = M.stream = M.src = M.split = M.merge = null;
}
// one analysis frame: windowed FFT of both channels with the delay applied to the reference, then averaged cross/auto spectra
function cmpFrame(s) {
  const N = s.fftN, fs = G.ctx.sampleRate, Dt = s.delayMs / 1000 * fs, D = Math.round(Dt), frac = Dt - D;   // whole samples in time, the fraction as a phase rotation
  if (M.w < N + Math.max(0, D) + 4096) return false;
  const w = HANN[N] || (HANN[N] = hann(N));
  const end = M.w; const xr = ringSeg(M.x, end - Math.max(0, D), N), yr = ringSeg(M.y, end - Math.max(0, -D), N);
  const xi = new Float64Array(N), yi = new Float64Array(N);
  for (let i = 0; i < N; i++) { xr[i] *= w[i]; yr[i] *= w[i]; }
  fft(xr, xi, false); fft(yr, yi, false);
  const H = N / 2;
  if (!M.avg || M.avg.N !== N) { M.avg = { N, gxr: new Float64Array(H), gxi: new Float64Array(H), gxx: new Float64Array(H), gyy: new Float64Array(H) }; M.cnt = 0; }
  M.cnt++; const n = s.avgN === 'inf' ? M.cnt : Math.min(M.cnt, +s.avgN), a = 1 / n, A = M.avg;
  for (let k = 0; k < H; k++) {
    const c0 = xr[k] * yr[k] + xi[k] * yi[k], s0 = xr[k] * yi[k] - xi[k] * yr[k], th = 2 * Math.PI * k * frac / N;   // conj(X)·Y, then remove the fractional delay
    const cr = c0 * Math.cos(th) - s0 * Math.sin(th), ci = c0 * Math.sin(th) + s0 * Math.cos(th);
    A.gxr[k] += (cr - A.gxr[k]) * a; A.gxi[k] += (ci - A.gxi[k]) * a;
    A.gxx[k] += (xr[k] * xr[k] + xi[k] * xi[k] - A.gxx[k]) * a; A.gyy[k] += (yr[k] * yr[k] + yi[k] * yi[k] - A.gyy[k]) * a;
  }
  M.disp = cmpBands(s); w3Push(s); return true;
}
function calAt(f) { const c = S.hw.cal; if (!c) return 0; const p = c.pts; if (f <= p[0][0]) return p[0][1]; if (f >= p[p.length - 1][0]) return p[p.length - 1][1];
  let lo = 0, hi = p.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (p[m][0] < f) lo = m; else hi = m; }
  const t1 = Math.log(f / p[lo][0]) / Math.log(p[hi][0] / p[lo][0]); return p[lo][1] + (p[hi][1] - p[lo][1]) * t1; }
// fractional-octave smoothing on log-spaced points: complex sums give smoothed magnitude, phase and coherence
function cmpBands(s) {
  const A = M.avg, N = A.N, fs = G.ctx.sampleRate, bw = fs / N, nO = +s.smooth, pts = [], norm = 2 / (N * N * 0.375);
  const i0 = Math.floor(nO * Math.log2(15 / 1000)), i1 = Math.ceil(nO * Math.log2(Math.min(24000, fs / 2) / 1000));
  for (let i = i0; i <= i1; i++) {
    const f = 1000 * 2 ** (i / nO), lo = f / 2 ** (1 / (2 * nO)), hi = f * 2 ** (1 / (2 * nO));
    let ka = Math.max(1, Math.ceil(lo / bw)), kb = Math.min(N / 2 - 1, Math.floor(hi / bw)); if (kb < ka) ka = kb = Math.min(N / 2 - 1, Math.max(1, Math.round(f / bw)));
    let gr = 0, gi = 0, gx = 0, gy = 0; for (let k = ka; k <= kb; k++) { gr += A.gxr[k]; gi += A.gxi[k]; gx += A.gxx[k]; gy += A.gyy[k]; }
    const cal = s.useCal ? calAt(f) : 0;
    const mag = 10 * Math.log10((gr * gr + gi * gi) / (gx * gx + 1e-30) + 1e-30) - cal;
    pts.push({ f, mag, ph: Math.atan2(gi, gr) * 180 / Math.PI, coh: (gr * gr + gi * gi) / (gx * gy + 1e-30),
      rx: 10 * Math.log10(gx * norm + 1e-30), ry: 10 * Math.log10(gy * norm + 1e-30) - cal });
  }
  return pts;
}
// GCC-PHAT delay finder on the last 64K samples: returns delay of the mic relative to the reference
function findDelay() {
  const N = 65536; if (!M.on || M.w < N + 2048) return null;
  const xr = ringSeg(M.x, M.w, N), yr = ringSeg(M.y, M.w, N), xi = new Float64Array(N), yi = new Float64Array(N);
  fft(xr, xi, false); fft(yr, yi, false);
  const rr = new Float64Array(N), ri = new Float64Array(N);
  for (let k = 0; k < N; k++) { const cr = xr[k] * yr[k] + xi[k] * yi[k], ci = xr[k] * yi[k] - xi[k] * yr[k], m = Math.hypot(cr, ci) + 1e-20; rr[k] = cr / m; ri[k] = ci / m; }
  fft(rr, ri, true);
  let best = 0, bk = 0, sum = 0; for (let k = 0; k < N; k++) { const v = Math.abs(rr[k]); sum += v; if (v > best) { best = v; bk = k; } }
  const v = k => Math.abs(rr[(k + N) % N]), y0 = v(bk - 1), y1 = v(bk), y2 = v(bk + 1), den = y0 - 2 * y1 + y2;
  const sub = den ? 0.5 * (y0 - y2) / den : 0;   // parabolic interpolation for sub-sample precision
  const lag = (bk > N / 2 ? bk - N : bk) + sub, fs = G.ctx.sampleRate;
  return { ms: lag / fs * 1000, samples: Math.round(lag * 10) / 10, strength: best / (sum / N) };   // peak-to-mean ratio: above ~20 is a confident find
}

/* Surgical correction: find hidden points in the frequency × time × level surface and design the smallest filter for each */
const SG = { issues: [], sel: -1, rect: null, drag: null }; 
const levColor = u => { u = Math.max(0, Math.min(1, u)); const st = [[0, [20, 60, 90]], [0.35, [31, 150, 145]], [0.6, [150, 210, 110]], [0.8, [242, 193, 78]], [1, [242, 90, 58]]];
  for (let i = 1; i < st.length; i++) if (u <= st[i][0]) { const [a, ca] = st[i - 1], [b, cb] = st[i], f = (u - a) / (b - a); return `rgb(${ca.map((c, k) => Math.round(c + (cb[k] - c) * f))})`; } return 'rgb(242,90,58)'; };
// RBJ peaking-EQ magnitude in dB (the standard parametric filter used by consoles and processors)
function peakDb(f, fc, G, Q, fs = 48000) {
  if (!G || f <= 0) return 0; const A = 10 ** (G / 40), w0 = 2 * Math.PI * Math.min(fc, fs * 0.49) / fs, al = Math.sin(w0) / (2 * Q), cw = Math.cos(w0);
  const b0 = 1 + al * A, b1 = -2 * cw, b2 = 1 - al * A, a0 = 1 + al / A, a1 = -2 * cw, a2 = 1 - al / A;
  const w = 2 * Math.PI * Math.min(f, fs * 0.499) / fs, c1 = Math.cos(w), s1 = Math.sin(w), c2 = Math.cos(2 * w), s2 = Math.sin(2 * w);
  const nr = b0 + b1 * c1 + b2 * c2, ni = -(b1 * s1 + b2 * s2), dr = a0 + a1 * c1 + a2 * c2, di = -(a1 * s1 + a2 * s2);
  return 10 * Math.log10((nr * nr + ni * ni) / (dr * dr + di * di));
}
// fir = true uses the full Q each problem needs (a FIR processor is not limited by the console's Q range)
const corrDb = (f, s, fir) => (s.fix || []).reduce((a, x) => a + (x.on ? peakDb(f, x.fc, x.g, fir ? Math.max(x.q, x.qFir || x.q) : x.q) : 0), 0);
function filterStats(x) {
  const span = dir => { let f = x.fc; for (let i = 0; i < 4000; i++) { f *= dir > 0 ? 1.002 : 1 / 1.002; if (Math.abs(peakDb(f, x.fc, x.g, x.q)) < 0.5 || f < 5 || f > 30000) break; } return f; };
  const fl = span(-1), fh = span(1);
  return { oct: Math.log2(fh / fl), third: Math.max(Math.abs(peakDb(x.fc * 2 ** (1 / 3), x.fc, x.g, x.q)), Math.abs(peakDb(x.fc / 2 ** (1 / 3), x.fc, x.g, x.q))),
           ring: 1000 * x.q / (Math.PI * x.fc) };   // filter envelope time constant: the time cost of a narrow filter
}
function median(a) { const b = a.filter(Number.isFinite).sort((p, q) => p - q); return b.length ? b[b.length >> 1] : NaN; }
// residual = level minus its local ±1/3-octave median, frame by frame: what sticks out of the surrounding "terrain"
function sgResidual(s) {
  const F = W3.f, Hh = W3.hist, w = Math.max(2, Math.round(+s.smooth / 3));
  return Hh.map(row => Float32Array.from(row, (v, k) => Number.isFinite(v) ? v - median(Array.from(row.subarray(Math.max(0, k - w), Math.min(F.length, k + w + 1)))) : NaN));
}
function sgDetect(s, rect) {
  const F = W3.f, T = W3.hist.length; if (!F || T < 3) return [];
  const R = sgResidual(s), K = F.length, nO = +s.smooth;
  let k0 = 0, k1 = K - 1, t0 = 0, t1 = T - 1;
  if (rect) { k0 = Math.max(0, F.findIndex(f => f >= rect.f0)); k1 = F.length - 1 - [...F].reverse().findIndex(f => f <= rect.f1); t0 = Math.max(0, rect.t0); t1 = Math.min(T - 1, rect.t1); }
  const Rm = new Float32Array(K), Rx = new Float32Array(K).fill(-99), Ta = new Int32Array(K), P = new Float32Array(K), Ra = new Float32Array(K);
  for (let k = k0; k <= k1; k++) { let sum = 0, n = 0, act = 0, sa = 0;
    for (let t = t0; t <= t1; t++) { const v = R[t][k]; if (!Number.isFinite(v)) continue; sum += v; n++; if (v > Rx[k]) { Rx[k] = v; Ta[k] = t; } if (v > 3) { act++; sa += v; } }
    Rm[k] = n ? sum / n : 0; P[k] = n ? act / n : 0; Ra[k] = act ? sa / act : 0; }
  const cands = [];
  for (let k = Math.max(1, k0); k <= Math.min(K - 2, k1); k++) {
    const stat = Rm[k] >= 2 && Rm[k] >= Rm[k - 1] && Rm[k] >= Rm[k + 1], burst = Rx[k] >= 6 && Rx[k] >= Rx[k - 1] && Rx[k] >= Rx[k + 1];
    if (!stat && !burst && !rect) continue;
    const prof = stat ? Rm : R[Ta[k]], h = prof[k];
    let a = k, b = k; while (a > 0 && prof[a - 1] > h / 2) a--; while (b < K - 1 && prof[b + 1] > h / 2) b++;
    const edge = (i, j) => { const v1 = prof[i], v2 = prof[j]; const u = (h / 2 - v1) / ((v2 - v1) || 1e-9); return F[i] * (F[j] / F[i]) ** Math.max(0, Math.min(1, u)); };
    const fl = a > 0 ? edge(a - 1, a) : F[a], fh = b < K - 1 ? edge(b + 1, b) : F[b];
    const minBw = F[k] * (2 ** (1 / nO) - 1), bw = Math.max(minBw, fh - fl);
    const p = P[k], type = p >= 0.7 ? 'static' : p >= 0.15 ? 'dynamic' : 'transient';
    cands.push({ k, fc: F[k], height: stat ? Rm[k] : Rx[k], peak: Rx[k], active: Ra[k], p, type, q: F[k] / bw, resLimited: bw <= minBw * 1.01, tmax: Ta[k],
      hidden: (Rm[k] < 2 && Rx[k] >= 6) || bw / F[k] < 2 ** (1 / 6) - 1, impact: Math.max(stat ? Rm[k] : 0, Rx[k] * p) + (rect ? 100 : 0) });
  }
  if (rect && !cands.length) return [];
  cands.sort((x, y) => y.impact - x.impact);
  const out = []; for (const c of cands) if (!out.some(o => Math.abs(Math.log2(o.fc / c.fc)) < 1 / 6)) out.push(c);
  return out.slice(0, rect ? 1 : 8);
}
function sgFix(c, s) {   // turn a detected issue into a starting filter (values for the console or processor)
  const depth = c.type === 'static' ? c.height : c.active || c.peak;
  const g = -Math.min(12, Math.max(1, Math.round(depth * 2) / 2)), q = Math.round(Math.min(c.q, s.qMax) * 10) / 10;
  return { fc: Math.round(c.fc * 10) / 10, g, q, on: true, type: c.type, needQ: Math.round(c.q * 10) / 10, qFir: Math.round(c.q * 10) / 10,
    att: Math.round(Math.max(1, Math.min(30, 3000 / c.fc))), rel: Math.round(Math.max(40, Math.min(400, 30000 / c.fc))), thr: 2 };
}
// linear-phase FIR from the combined correction (frequency sampling + window)
function firDesign(s, N, fs) {
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let k = 0; k <= N / 2; k++) { const m = 10 ** (corrDb(Math.max(1, k * fs / N), s, true) / 20); re[k] = m; if (k > 0 && k < N / 2) re[N - k] = m; }
  fft(re, im, true);
  const h = new Float32Array(N); for (let n = 0; n < N; n++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * (n + 0.5) / N); h[n] = re[(n - N / 2 + N) % N] / N * w; }
  return h;
}
function firCheck(h, fs, f) {   // achieved magnitude of the FIR at f (direct DTFT)
  let r = 0, i = 0; const w = 2 * Math.PI * f / fs; for (let n = 0; n < h.length; n++) { r += h[n] * Math.cos(w * n); i -= h[n] * Math.sin(w * n); } return 20 * Math.log10(Math.hypot(r, i));
}
function wavF32(h, fs) {
  const buf = new ArrayBuffer(44 + h.length * 4), v = new DataView(buf); const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + h.length * 4, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 3, true); v.setUint16(22, 1, true);
  v.setUint32(24, fs, true); v.setUint32(28, fs * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 32, true); w(36, 'data'); v.setUint32(40, h.length * 4, true);
  h.forEach((x, i) => v.setFloat32(44 + i * 4, x, true)); return new Blob([buf], { type: 'audio/wav' });
}
function saveBlob(name, blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }

// top view: a contour map of the surface, like a mountain seen from above
function mapDraw(g, W, H, s) {
  g.clearRect(0, 0, W, H); const pad = { l: 46, r: 12, t: 14, b: 26 };
  const fr = W3.fr || [20, 20000], F = W3.f, Hh = W3.hist, T = Hh.length;
  const lr = Math.log10(fr[1] / fr[0]), X = f => pad.l + Math.log10(f / fr[0]) / lr * (W - pad.l - pad.r);
  const Y = t => pad.t + (t / Math.max(1, s.hist - 1)) * (H - pad.t - pad.b);
  const ax = axes(g, W, H, pad, 0, 1, 1, '', fr); g.clearRect(0, 0, pad.l - 2, H);
  g.fillStyle = css('--muted'); g.textAlign = 'right'; g.font = '11px system-ui, sans-serif'; g.fillText(t('older'), pad.l - 4, pad.t + 10); g.fillText(t('now'), pad.l - 4, H - pad.b);
  if (!T || !F) { g.textAlign = 'center'; g.fillText(t('needSignal'), W / 2, H / 2); return; }
  const off = s.hist - T, after = s.after && s.q3 !== 'rx', val = (t, k) => { const v = Hh[t][k]; return after ? v + corrDb(F[k], s) : v; };
  let lo = Infinity, hi = -Infinity; for (let t = 0; t < T; t++) for (let k = 0; k < F.length; k++) { const v = val(t, k); if (Number.isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; } }
  if (s.q3 === 'mag') { const m = Math.max(Math.abs(lo), Math.abs(hi), 3); lo = -m; hi = m; } else lo = Math.max(lo, hi - 45);
  const xe = k => k === 0 ? X(F[0]) : X(Math.sqrt(F[k - 1] * F[k]));
  for (let t = 0; t < T; t++) for (let k = 0; k < F.length; k++) { const v = val(t, k); if (!Number.isFinite(v)) continue;
    const x0 = xe(k), x1 = k < F.length - 1 ? X(Math.sqrt(F[k] * F[k + 1])) : X(F[k]); g.fillStyle = levColor((v - lo) / (hi - lo)); g.fillRect(x0, Y(t + off - 0.5), x1 - x0 + 0.6, Y(1) - Y(0) + 0.6); }
  // contour lines every 3 dB (marching squares)
  g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 0.8;
  for (let L = Math.ceil(lo / 3) * 3; L <= hi; L += 3) { g.beginPath();
    for (let t = 0; t < T - 1; t++) for (let k = 0; k < F.length - 1; k++) {
      const a = val(t, k), b = val(t, k + 1), c = val(t + 1, k + 1), d = val(t + 1, k); if (![a, b, c, d].every(Number.isFinite)) continue;
      const xA = X(F[k]), xB = X(F[k + 1]), yA = Y(t + off), yB = Y(t + 1 + off), e = [];
      const cut = (v1, v2, p1, p2) => { if ((v1 < L) !== (v2 < L)) { const u = (L - v1) / (v2 - v1); e.push([p1[0] + (p2[0] - p1[0]) * u, p1[1] + (p2[1] - p1[1]) * u]); } };
      cut(a, b, [xA, yA], [xB, yA]); cut(b, c, [xB, yA], [xB, yB]); cut(c, d, [xB, yB], [xA, yB]); cut(d, a, [xA, yB], [xA, yA]);
      for (let i = 0; i + 1 < e.length; i += 2) { g.moveTo(e[i][0], e[i][1]); g.lineTo(e[i + 1][0], e[i + 1][1]); }
    } g.stroke(); }
  // detected points and the selection
  SG.issues.forEach((c, i) => { const x = X(c.fc), y = Y(c.tmax + off), sel = i === SG.sel;
    if (c.type === 'static') { g.strokeStyle = 'rgba(255,255,255,.55)'; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(x, pad.t); g.lineTo(x, H - pad.b); g.stroke(); g.setLineDash([]); }
    g.beginPath(); g.arc(x, y, sel ? 12 : 10, 0, 7); g.fillStyle = sel ? '#ffffff' : 'rgba(10,14,16,.85)'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke();
    g.fillStyle = sel ? '#000' : '#fff'; g.font = '700 11px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(String(i + 1), x, y + 4); });
  if (SG.rect) { const r = SG.rect; g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.setLineDash([5, 4]); g.strokeRect(Math.min(r.x0, r.x1), Math.min(r.y0, r.y1), Math.abs(r.x1 - r.x0), Math.abs(r.y1 - r.y0)); g.setLineDash([]); }
  W3.mapGeom = { pad, X, Y, fr, lr, off, W, H };
}

function sgPanel(s) {
  const fs = 48000, iss = SG.issues;
  const tl = { static: t('tStatic'), dynamic: t('tDynamic'), transient: t('tTransient') };
  const fixes = (s.fix || []).map((x, i) => { const st = filterStats(x); return `<div class="fixrow">
      <div class="row" style="justify-content:space-between"><label class="row" style="color:var(--ink);gap:8px;margin:0"><input type="checkbox" data-fon="${i}" style="width:20px;min-height:20px"${x.on ? ' checked' : ''}><b>${i + 1}. ${esc(tl[x.type] || '')}</b></label><button class="ghost" data-fdel="${i}" style="min-height:34px;padding:4px 10px">✕</button></div>
      <div class="grid g3">${['fc', 'g', 'q'].map(k => `<div class="f"><label>${esc(t('fx_' + k))}</label><input type="number" step="any" inputmode="decimal" data-fx="${i}" data-fk="${k}" value="${x[k]}"></div>`).join('')}</div>
      ${x.type === 'dynamic' || x.type === 'transient' ? `<p class="note" style="margin:0 0 6px">${esc(t('dynVals'))}: ${esc(t('thrRel'))} +${x.thr} dB · ${esc(t('attack'))} <b class="num">${x.att} ms</b> · ${esc(t('release'))} <b class="num">${x.rel} ms</b> · ${esc(t('range'))} <b class="num">${x.g} dB</b></p>` : ''}
      <p class="note" style="margin:0">${esc(t('affects'))} <b class="num">${fx(st.oct, 2)} oct</b> · ${esc(t('at13'))} <b class="num">${fx(st.third, 2)} dB</b> · ${esc(t('ringT'))} <b class="num">${fx(st.ring, 1)} ms</b>${x.needQ > s.qMax ? ` · <span class="warn">${esc(t('qLimit'))} (Q ${x.needQ})</span>` : ''}</p></div>`; }).join('');
  const N = s.firN, ok = (s.fix || []).some(x => x.on);
  return `<div class="card"><h2>${esc(t('surgTitle'))}</h2><p class="note" style="margin-top:0">${esc(t('surgLead'))}</p>
    <div class="row"><button id="sgFind">${esc(t('sgFind'))}</button><span class="note" style="margin:0">${esc(t('sgDrag'))}</span></div>
    ${s.q3 !== 'mag' ? `<p class="warn" style="font-size:13.5px">${esc(t('sgUseMag'))}</p>` : ''}
    <div class="scroll" style="margin-top:10px">${iss.length ? `<table class="stack"><thead><tr><th>#</th><th class="n">${esc(t('freq'))}</th><th class="n">${esc(t('width'))}</th><th class="n">${esc(t('height'))}</th><th class="n">${esc(t('present'))}</th><th>${esc(t('type'))}</th><th></th></tr></thead><tbody>
      ${iss.map((c, i) => `<tr class="${i === SG.sel ? 'selrow' : ''}"><td><button class="ghost" data-isel="${i}" style="min-height:32px;padding:2px 10px">${i + 1}</button></td><td class="n">${c.fc >= 1000 ? fx(c.fc / 1000, 2) + ' kHz' : fx(c.fc, 1) + ' Hz'}</td>
        <td class="n">${c.resLimited ? '≤ ' : ''}${fx(Math.log2(1 + 1 / c.q), 2)} oct</td><td class="n">+${fx(c.height, 1)} dB</td><td class="n">${Math.round(c.p * 100)}%</td>
        <td>${esc(tl[c.type])}${c.hidden ? ` <span class="badge warn">${esc(t('hiddenTag'))}</span>` : ''}</td><td><button data-iadd="${i}" style="min-height:34px;padding:4px 12px">+ ${esc(t('addFix'))}</button></td></tr>`).join('')}</tbody></table>` : `<p class="note">${esc(t('sgNone'))}</p>`}</div>
    ${iss.some(c => c.type === 'transient') ? `<p class="note">${esc(t('transNote'))}</p>` : ''}
    <h2 style="margin-top:14px">${esc(t('corrections'))}</h2>
    <div class="grid g2">${field('qMax', t('qMax'), s.qMax, { min: 1, max: 100, step: 0.5 })}
      <label class="row" style="color:var(--ink);font-size:15px;gap:8px;align-self:end;margin-bottom:12px"><input type="checkbox" id="afterCb" style="width:22px;min-height:22px"${s.after ? ' checked' : ''}>${esc(t('showAfter'))}</label></div>
    ${fixes || `<p class="note">${esc(t('noFix'))}</p>`}
    ${ok ? `<h2 style="margin-top:14px">${esc(t('firTitle'))}</h2><p class="note" style="margin-top:0">${esc(t('firLead'))}</p>
      <label>${esc(t('taps'))}</label>${seg('firN', N, [1024, 2048, 4096, 8192, 16384].map(n => [n, String(n)]))}
      <p class="note">${esc(t('latency'))} <b class="num">${fx(N / 2 / fs * 1000, 1)} ms</b> · ${esc(t('fftRes'))} <b class="num">${fx(fs / N, 1)} Hz</b> · 48 kHz <span id="firChk"></span></p>
      <div class="row"><button class="ghost" id="firTxt">${esc(t('exportTxt'))}</button><button class="ghost" id="firWav">${esc(t('exportWav'))}</button><button class="ghost" id="peqTxt">${esc(t('exportPeq'))}</button></div>` : ''}
  </div>`;
}
function sgBind(s, root, redraw) {
  const re = () => go('compare');
  $('#sgFind').onclick = () => { if (W3.hist.length < 3) { toast(t('needSignal')); return; } SG.issues = sgDetect(s); SG.sel = SG.issues.length ? 0 : -1; SG.rect = null; re(); };
  $$('[data-isel]', root).forEach(b => b.onclick = () => { SG.sel = +b.dataset.isel; re(); });
  $$('[data-iadd]', root).forEach(b => b.onclick = () => { (s.fix || (s.fix = [])).push(sgFix(SG.issues[+b.dataset.iadd], s)); save(); re(); });
  $$('[data-fon]', root).forEach(c => c.onchange = () => { s.fix[+c.dataset.fon].on = c.checked; save(); re(); });
  $$('[data-fdel]', root).forEach(b => b.onclick = () => { s.fix.splice(+b.dataset.fdel, 1); save(); re(); });
  $$('[data-fx]', root).forEach(el => el.addEventListener('change', () => { const v = parseFloat(el.value); if (!Number.isFinite(v)) return; const x = s.fix[+el.dataset.fx], k = el.dataset.fk;
    if (k === 'q') x.qFir = Math.max(0.1, v);
    x[k] = k === 'q' ? Math.max(0.1, v) : k === 'fc' ? Math.max(10, Math.min(23000, v)) : Math.max(-24, Math.min(12, v)); save(); re(); }));
  const qm = $('#f_qMax', root); if (qm) qm.addEventListener('change', () => { s.qMax = Math.max(1, parseFloat(qm.value) || 10); save(); });
  $('#afterCb').onchange = e => { s.after = e.target.checked; save(); redraw(); };
  const fs = 48000;
  if ($('#firTxt', root)) {
    const h = firDesign(s, s.firN, fs), c = s.fix.filter(x => x.on);
    const worst = Math.max(...c.map(x => Math.abs(firCheck(h, fs, x.fc) - corrDb(x.fc, s, true))));
    $('#firChk').innerHTML = ` · ${esc(t('firErr'))} <b class="num ${worst > 1 ? 'warn' : 'ok'}">${fx(worst, 2)} dB</b>${worst > 1 ? ' – ' + esc(t('moreTaps')) : ''}`;
    const name = (proj()?.name || 'meezan').replace(/[^\w؀-ۿ-]+/g, '_');
    $('#firTxt').onclick = () => saveBlob(`${name}_FIR_${s.firN}taps_48k.txt`, new Blob([Array.from(h, v => v.toExponential(9)).join('\n')], { type: 'text/plain' }));
    $('#firWav').onclick = () => saveBlob(`${name}_FIR_${s.firN}taps_48k.wav`, wavF32(h, fs));
    $('#peqTxt').onclick = () => saveBlob(`${name}_PEQ.txt`, new Blob([s.fix.filter(x => x.on).map((x, i) =>
      `${i + 1}\tPEQ\t${x.fc} Hz\t${x.g} dB\tQ ${x.q}${x.type !== 'static' ? `\tDynamic: threshold +${x.thr} dB above normal, attack ${x.att} ms, release ${x.rel} ms` : ''}`).join('\n')], { type: 'text/plain' }));
  }
}

/* 3D waterfall: width = frequency, length = time, height = level */
const W3 = { hist: [], f: null, key: '', drag: null };
function w3Push(s) {
  if (!M.disp) return; const fr = (ZOOM.find(x => x[0] === s.zoom) || ZOOM[0]).slice(2, 4);
  const pts = M.disp.filter(p => p.f >= fr[0] && p.f <= fr[1]);   // full resolution: narrow points must stay visible to the surgical tool
  const key = `${s.q3}|${pts.length}|${s.smooth}|${s.zoom}`;
  if (key !== W3.key) { W3.hist = []; W3.key = key; W3.f = pts.map(p => p.f); W3.fr = fr; SG.issues = []; SG.sel = -1; }
  W3.hist.push(Float32Array.from(pts, p => s.q3 === 'mag' ? (p.coh < s.cohMin ? NaN : p.mag) : p[s.q3]));
  while (W3.hist.length > s.hist) W3.hist.shift();
}
function w3Draw(g, W, H, s) {
  g.clearRect(0, 0, W, H);
  // height scale follows the data so that differences are visible: 45 dB tall for spectra, ±6/12/24 dB for the difference
  const after = s.after && s.q3 !== 'rx', corr = W3.f ? W3.f.map(f => after ? corrDb(f, s) : 0) : [];
  let lo, hi, mx = -Infinity, ma = 0; W3.hist.forEach(r => r.forEach((v, k) => { if (Number.isFinite(v)) { v += corr[k]; if (v > mx) mx = v; if (Math.abs(v) > ma) ma = Math.abs(v); } }));
  if (s.q3 === 'mag') { const m = mx === -Infinity ? 24 : ma; hi = m <= 5 ? 6 : m <= 11 ? 12 : 24; lo = -hi; }
  else { if (mx === -Infinity) mx = -10; hi = Math.ceil((mx + 3) / 5) * 5; lo = hi - 45; }
  const az = s.az * Math.PI / 180, el = s.el * Math.PI / 180;
  const ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(el), se = Math.sin(el), sc = Math.min(W, H) * 0.36 * s.z3, cx = W / 2, cy = H * 0.56;
  // world: x across frequency (-1..1), z along time (-1 oldest .. 1 newest), y = level (0..hs)
  const P = (x, y, z) => { const X = x * ca - z * sa, Z = x * sa + z * ca, Y = y * ce - Z * se, D = y * se + Z * ce, k = 1 / (1 - D * 0.18);
    return [cx + X * sc * k, cy - Y * sc * k, D]; };
  const hs = 0.9, lev = v => Math.max(0, Math.min(1, (v - lo) / (hi - lo))) * hs;
  const ink = css('--ink'), mu = css('--muted'), grid = css('--grid'), bg = css('--panel2');
  g.lineWidth = 1; g.strokeStyle = grid; g.font = '11px system-ui, sans-serif'; g.fillStyle = mu;
  const fx3 = f => -1 + 2 * Math.log(f / W3.fr[0]) / Math.log(W3.fr[1] / W3.fr[0]);
  // floor grid with frequency lines and labels on the newest edge
  const fr = W3.fr || [20, 20000]; if (!W3.fr) W3.fr = fr;
  (Math.log10(fr[1] / fr[0]) > 2.2 ? FLAB : NOM).filter(f => f >= fr[0] && f <= fr[1]).forEach((f, i, arr) => {
    if (arr.length > 12 && i % 2) return; const x = fx3(f), a = P(x, 0, -1), b = P(x, 0, 1); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
    g.textAlign = 'center'; g.fillText(fLab(f), b[0], b[1] + 14); });
  [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]].forEach(([x1, z1, x2, z2]) => { const a = P(x1, 0, z1), b = P(x2, 0, z2); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); });
  // level scale on the back-left edge
  { const a = P(-1, 0, -1), b = P(-1, hs, -1); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
  for (let v = lo; v <= hi + 1e-9; v += s.q3 === 'mag' ? hi / 2 : 15) { const a = P(-1, lev(v), -1), b = P(-1.06, lev(v), -1); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); g.textAlign = 'right'; g.fillText(String(v), b[0] - 3, b[1] + 4); }
  { const tA = P(0, 0, -1); g.textAlign = 'center'; g.fillText(`↑ ${t('older')}`, tA[0], tA[1] - 6); const d = P(-1, hs, -1); g.textAlign = 'center'; g.fillText('dB', d[0], d[1] - 8); }
  const n = W3.hist.length; if (!n || !W3.f) { g.textAlign = 'center'; g.fillStyle = mu; g.fillText(t('needSignal'), W / 2, H / 2); return; }
  const step = Math.ceil(W3.f.length / 160), IDX = W3.f.map((_, i) => i).filter(i => i % step === 0), xs = IDX.map(i => fx3(W3.f[i])), zOf = i => n === 1 ? 1 : -1 + 2 * i / (s.hist - 1) + 2 * (s.hist - n) / (s.hist - 1);
  // paint far slices first so nearer ones hide them
  const order = [...Array(n).keys()].sort((a, b) => P(0, 0, zOf(a))[2] - P(0, 0, zOf(b))[2]);
  const colr = levColor;
  for (const i of order) {
    const full = W3.hist[i], row = IDX.map(j => full[j] + corr[j]), z = zOf(i), age = (i + 1) / n;
    const pts = xs.map((x, k) => Number.isFinite(row[k]) ? P(x, lev(row[k]), z) : null);
    // occluding fill under the line
    g.beginPath(); let started = false, first = null, last = null;
    pts.forEach(p => { if (!p) return; if (!started) { const b = P(xs[pts.indexOf(p)], 0, z); g.moveTo(b[0], b[1]); first = b; started = true; } g.lineTo(p[0], p[1]); last = p; });
    if (started) { const lastIdx = pts.length - 1 - [...pts].reverse().findIndex(p => p); const b = P(xs[lastIdx], 0, z); g.lineTo(b[0], b[1]); g.closePath(); g.globalAlpha = 0.92; g.fillStyle = bg; g.fill(); g.globalAlpha = 1; }
    g.lineWidth = i === n - 1 ? 2.2 : 1.2; g.globalAlpha = 0.35 + 0.65 * age;
    for (let k = 1; k < pts.length; k++) { const a = pts[k - 1], b = pts[k]; if (!a || !b) continue;
      g.strokeStyle = colr((row[k] - lo) / (hi - lo)); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
    g.globalAlpha = 1;
  }
}

const TGT = { flat: [[20, 0], [20000, 0]], house: [[20, 6], [60, 6], [150, 3], [400, 0], [2000, 0], [10000, -3], [20000, -6]], speech: [[20, -12], [80, -6], [150, 0], [4000, 0], [10000, -4], [20000, -8]] };
function interpTgt(pts, f) { if (f <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (f <= pts[i][0]) { const [f0, v0] = pts[i - 1], [f1, v1] = pts[i]; return v0 + (v1 - v0) * Math.log(f / f0) / Math.log(f1 / f0); } return pts[pts.length - 1][1]; }
V.compare = {
  def: { refSrc: 'input', fftN: 16384, avgN: '8', smooth: '12', delayMs: 0, track: false, cohMin: 0.5, useCal: true, zoom: 'full', zf1: 20, zf2: 20000, traces: [],
         view: '2d', q3: 'ry', hist: 60, az: -32, el: 28, z3: 1, fix: [], qMax: 10, after: false, firN: 4096 },
  html() {
    const s = st('compare', this.def), fs = G.ctx ? G.ctx.sampleRate : (S.hw.rate || 48000); if (trMigrate(s.traces)) save();
    const ifc = ifaces().find(x => x.id === S.hw.iface) || {}; const ins = ifc.inputs || ['In 1', 'In 2'];
    return `<h1>${esc(t('cmpTitle'))}</h1><p class="lead">${esc(t('cmpLead'))}</p>
    <div class="card" style="margin-bottom:12px"><div class="row" style="justify-content:space-between">
      <div class="row">${s.refSrc === 'input' ? `<span>${esc(t('refShort'))}: <b>${esc(ins[S.hw.ref] || 'In ' + (S.hw.ref + 1))}</b></span>` : `<span>${esc(t('refShort'))}: <b>${esc(t('navGen'))}</b></span>`}
        <div class="meter"><span>REF</span><s class="led"><i id="mtA"></i></s><b class="num" id="mvA">—</b></div>
        <span>${esc(t('micShort'))}: <b>${esc(ins[S.hw.micIn] || 'In ' + (S.hw.micIn + 1))}</b></span>
        <div class="meter"><span>MIC</span><s class="led"><i id="mtB"></i></s><b class="num" id="mvB">—</b></div></div>
      <button class="big" id="cmpBtn">${esc(M.on ? t('stop') : t('startMeas'))}</button><kbd class="hidem" title="Space">␣ Space</kbd></div>
      <p class="bad" id="cmpErr" style="margin:8px 0 0">${esc(M.err)}</p></div>
    <div class="row" style="margin-bottom:12px">${seg('view', s.view, [['2d', t('view2d')], ['3d', t('view3d')], ['map', t('viewMap')]])}</div>
    <div class="split"><div class="grid" style="gap:10px">
      ${s.view !== '2d' ? `${s.view === '3d' ? `<div class="fig" id="f3d" style="min-height:540px;touch-action:none;cursor:grab"><div class="legend" style="top:8px;bottom:auto">${esc(t('w3Legend'))}</div></div>`
        : `<div class="fig" id="fMap" style="min-height:520px;touch-action:none;cursor:crosshair"><div class="legend" style="top:8px;bottom:auto">${esc(t('mapLegend'))}</div></div>`}
      <div class="card"><div class="grid g2"><div><label>${esc(t('show3d'))}</label>${seg('q3', s.q3, [['ry', t('micShort')], ['rx', t('refShort')], ['mag', t('magnitude')]])}</div>
        <div><label>${esc(t('history'))}</label>${seg('hist', s.hist, [[30, '30'], [60, '60'], [120, '120']])}</div></div>
        ${s.view === '3d' ? `<div class="grid g2" style="margin-top:10px"><div><label>${esc(t('angle'))}</label>${seg('cam', '', [['iso', t('camIso')], ['front', t('camFront')], ['top', t('camTop')], ['side', t('camSide')]])}</div>
        <div class="f"><label for="z3Sl">${esc(t('zoom3'))}</label><input type="range" id="z3Sl" min="0.6" max="2" step="0.05" value="${s.z3}"></div></div>
        <p class="note" style="margin-top:0">${esc(t('w3Hint'))}</p>` : `<p class="note">${esc(t('mapHint'))}</p>`}</div>
      ${sgPanel(s)}` : `
      <div class="fig short" id="fSpec" style="min-height:240px"><div class="legend" style="top:8px;bottom:auto"><span style="color:var(--muted)">■ ${esc(t('refShort'))}</span> · <span style="color:var(--accent)">■ ${esc(t('micShort'))}</span> · dBFS</div></div>
      <div class="fig short" id="fMag" style="min-height:260px"><div class="legend" style="top:8px;bottom:auto">${esc(t('magnitude'))} · <span style="color:var(--warn)">${esc(t('coherence'))}</span></div></div>
      <div class="fig short" id="fPh" style="min-height:220px"><div class="legend" style="top:8px;bottom:auto">${esc(t('phase'))}</div></div>`}
    </div>
    <div class="card">
      <label>${esc(t('refSource'))}</label>${seg('refSrc', s.refSrc, [['input', t('refInput')], ['gen', t('refGen')]])}
      <p class="note" style="margin-top:6px">${esc(s.refSrc === 'input' ? t('refInputNote') : t('refGenNote'))}</p>
      <label>${esc(t('fftSize'))}</label>${seg('fftN', s.fftN, [4096, 8192, 16384, 32768, 65536].map(n => [n, kLab(n)]))}
      <p class="note" style="margin-top:6px">${esc(t('fftRes'))}: <b class="num">${fx(fs / s.fftN, 2)} Hz</b> · ${esc(t('frameLen'))} <b class="num">${fx(s.fftN / fs * 1000, 0)} ms</b></p>
      <label>${esc(t('averaging'))}</label>${seg('avgN', s.avgN, [['1', '1'], ['2', '2'], ['4', '4'], ['8', '8'], ['16', '16'], ['inf', '∞']])}
      <div style="height:10px"></div><label>${esc(t('smoothing'))}</label>${seg('smooth', s.smooth, [['3', '1/3'], ['6', '1/6'], ['12', '1/12'], ['24', '1/24'], ['48', '1/48']])}
      <div style="height:10px"></div><label>${esc(t('dispRange'))}</label>${seg('zoom', s.zoom, ZOOM.filter(z => z[0] !== 'custom').map(([v, l]) => [v, l]))}
      <div style="height:10px"></div><label>${esc(t('tgtCurve'))}</label>${seg('tgt', s.tgt || 'none', [['none', t('tgt_none')], ['flat', t('tgt_flat')], ['house', t('tgt_house')], ['speech', t('tgt_speech')]])}
      ${(s.tgt || 'none') !== 'none' ? `<div class="grid g2" style="margin-top:8px">${field('tol', t('tgtTol'), s.tol ?? 3, { min: 1, max: 10, step: 0.5 })}<div class="stat"><span>${esc(t('tgtIn'))}</span><b id="tgtIn">—</b></div></div>` : ''}
      <h2 style="margin-top:16px">${esc(t('delayComp'))}</h2>
      <div class="grid g2">${field('delayMs', t('delay') + ' (ms)', s.delayMs, { step: 0.001 })}<div class="stat"><span>${esc(t('equiv'))}</span><b id="dDist">${fx(s.delayMs / 1000 * C(), 2)} m</b></div></div>
      <div class="row"><button class="ghost" id="findBtn">${esc(t('findDelay'))}</button>
        <label class="row" style="color:var(--ink);font-size:15px;gap:8px;margin:0"><input type="checkbox" id="trackCb" style="width:22px;min-height:22px"${s.track ? ' checked' : ''}>${esc(t('trackDelay'))}</label></div>
      <p class="note" id="findOut"></p>
      <div class="f"><label for="cohSl">${esc(t('cohThresh'))} <b class="num" id="cohOut">${Math.round(s.cohMin * 100)}%</b></label>
        <input type="range" id="cohSl" min="0" max="0.95" step="0.05" value="${s.cohMin}"></div>
      <label class="row" style="color:var(--ink);font-size:15px;gap:8px"><input type="checkbox" id="calCb" style="width:22px;min-height:22px"${s.useCal ? ' checked' : ''}${S.hw.cal ? '' : ' disabled'}>${esc(t('applyCal'))}${S.hw.cal ? '' : ' · ' + esc(t('calNone'))}</label>
      <h2 style="margin-top:16px">${esc(t('traces'))}</h2>
      <div class="row"><input id="trName" type="text" placeholder="${esc(t('traceName'))}" style="flex:1"><button id="capBtn">${esc(t('capture'))}</button><button class="ghost" id="resetBtn">${esc(t('resetAvg'))}</button></div>
      <div id="trList" style="margin-top:8px">${s.traces.map((tr, i) => `<div class="row" style="justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--line)">
        <label class="row" style="color:var(--ink);gap:8px;margin:0"><input type="checkbox" data-trv="${i}" style="width:20px;min-height:20px"${tr.show ? ' checked' : ''}><i style="width:14px;height:4px;background:${trCol(tr, i)};display:inline-block"></i>${esc(tr.name)}${tr.avg ? ' <span class="badge">' + esc(t('trAvgTag')) + '</span>' : ''}</label>
        <button class="ghost" data-trd="${i}" style="min-height:34px;padding:4px 10px">✕</button></div>`).join('')}</div>
      ${s.traces.filter(x => x.show && !x.avg).length >= 2 ? `<div class="row" style="margin-top:8px"><button class="ghost" id="avgBtn">${esc(t('avgBtn'))}</button></div><p class="note" style="margin-top:4px">${esc(t('avgNote'))}</p>` : ''}
      ${this.eqBox(s)}
      ${this.symBox(s)}
      ${this.saveBox(s)}
    </div></div>
    ${theory(S.lang === 'ar'
      ? 'دالة النقل تقسم ما يسمعه المايكروفون على الإشارة المرجعية، فتُظهر بالضبط ما أضافه النظام والقاعة أو أزالاه، بغضّ النظر عن نوع الإشارة. التماسك (Coherence) يبيّن مدى موثوقية القياس عند كل تردد: القيم المنخفضة سببها الضجيج أو الانعكاسات أو تأخير غير مضبوط. اضبط التأخير أولاً حتى يستوي الطور ويرتفع التماسك.'
      : 'The transfer function divides what the mic hears by the reference signal, so it shows exactly what the system and room added or removed, whatever the programme material. Coherence shows how trustworthy the result is at each frequency: low values come from noise, reflections or an uncompensated delay. Set the delay first, so the phase flattens and coherence rises.')}`;
  },
  bind(root) {
    const s = st('compare', this.def), me = this;
    const range = () => { const z = ZOOM.find(x => x[0] === s.zoom) || ZOOM[0]; return [z[2], z[3]]; };
    let drawAll;
    if (s.view === 'map') {
      const fm = $('#fMap', root), dm = canvasIn(fm, (g, W, H) => mapDraw(g, W, H, s)); drawAll = dm;
      const toData = (x, y) => { const G2 = W3.mapGeom; if (!G2) return null; const { pad, fr, lr, off, W, H } = G2;
        return { f: fr[0] * 10 ** ((x - pad.l) / (W - pad.l - pad.r) * lr), t: Math.round((y - pad.t) / (H - pad.t - pad.b) * (s.hist - 1)) - off }; };
      fm.addEventListener('pointerdown', e => { const r = fm.getBoundingClientRect(); SG.rect = { x0: e.clientX - r.left, y0: e.clientY - r.top, x1: e.clientX - r.left, y1: e.clientY - r.top }; fm.setPointerCapture(e.pointerId); });
      fm.addEventListener('pointermove', e => { if (!SG.rect || !e.buttons) return; const r = fm.getBoundingClientRect(); SG.rect.x1 = e.clientX - r.left; SG.rect.y1 = e.clientY - r.top; if (!M.on) dm(); });
      fm.addEventListener('pointerup', () => { const R2 = SG.rect; if (!R2) return;
        if (Math.abs(R2.x1 - R2.x0) < 6 && Math.abs(R2.y1 - R2.y0) < 6) { R2.x0 -= 12; R2.x1 += 12; R2.y0 -= 12; R2.y1 += 12; }   // a click selects a small area around the point
        const a2 = toData(Math.min(R2.x0, R2.x1), Math.min(R2.y0, R2.y1)), b2 = toData(Math.max(R2.x0, R2.x1), Math.max(R2.y0, R2.y1));
        if (a2 && W3.hist.length >= 3) { const found = sgDetect(s, { f0: a2.f, f1: b2.f, t0: Math.max(0, a2.t), t1: b2.t });
          if (found.length) { SG.issues = SG.issues.filter(c => Math.abs(Math.log2(c.fc / found[0].fc)) >= 1 / 12); SG.issues.unshift(found[0]); SG.sel = 0; } else toast(t('sgNothing')); }
        go('compare'); });
    } else if (s.view === '3d') {
      const f3 = $('#f3d', root), d3 = canvasIn(f3, (g, W, H) => w3Draw(g, W, H, s)); drawAll = d3;
      f3.addEventListener('pointerdown', e => { W3.drag = [e.clientX, e.clientY, s.az, s.el]; f3.setPointerCapture(e.pointerId); f3.style.cursor = 'grabbing'; });
      f3.addEventListener('pointermove', e => { if (!W3.drag) return; s.az = W3.drag[2] + (e.clientX - W3.drag[0]) * 0.4 * (S.lang === 'ar' ? 1 : 1);
        s.el = Math.max(0, Math.min(89, W3.drag[3] + (e.clientY - W3.drag[1]) * 0.3)); if (!M.on) d3(); });
      const end = () => { if (W3.drag) { W3.drag = null; f3.style.cursor = 'grab'; save(); } }; f3.addEventListener('pointerup', end); f3.addEventListener('pointercancel', end);
      f3.addEventListener('wheel', e => { e.preventDefault(); s.z3 = Math.max(0.6, Math.min(2, s.z3 * (e.deltaY < 0 ? 1.08 : 0.93))); $('#z3Sl').value = s.z3; if (!M.on) d3(); }, { passive: false });
      $('#z3Sl').oninput = e => { s.z3 = +e.target.value; save(); if (!M.on) d3(); };
    } else {
      const dSpec = canvasIn($('#fSpec', root), (g, W, H) => me.drawSpec(g, W, H, s, range()));
      const dMag = canvasIn($('#fMag', root), (g, W, H) => me.drawMag(g, W, H, s, range()));
      const dPh = canvasIn($('#fPh', root), (g, W, H) => me.drawPh(g, W, H, s, range()));
      drawAll = () => { dSpec(); dMag(); dPh(); };
    }
    const meters = () => { [['A', 0], ['B', 1]].forEach(([k, i]) => { const v = M.peak[i], el = $('#mt' + k), tx = $('#mv' + k); if (!el) return;
      el.style.width = Math.max(0, Math.min(100, (v + 60) / 60 * 100)) + '%'; el.parentNode.classList.toggle('clip', v > -1); tx.textContent = M.on ? fx(v, 0) : '—'; }); };
    const loop = () => { cancelAnimationFrame(M.raf); const tick = now => {
      if (!M.on) return; if (now - M.last > 90) { M.last = now; if (cmpFrame(s)) drawAll(); meters(); }
      if (s.track && now - M.lastTrack > 1000) { M.lastTrack = now; const r = findDelay(); if (r && r.strength > 20) { s.delayMs = Math.round(r.ms * 1000) / 1000; $('#f_delayMs').value = s.delayMs; $('#dDist').textContent = fx(s.delayMs / 1000 * C(), 2) + ' m'; } showFind(r); }
      M.raf = requestAnimationFrame(tick); }; M.raf = requestAnimationFrame(tick); };
    const showFind = r => { const o = $('#findOut'); if (!o) return; o.className = 'note ' + (r && r.strength > 20 ? 'ok' : 'warn');
      o.textContent = r ? `${fx(r.ms, 3)} ms · ${r.samples} ${t('samples')} · ${fx(r.ms / 1000 * C(), 2)} m · ${t('confidence')} ${fx(r.strength, 0)}${r.strength > 20 ? '' : ' – ' + t('lowConf')}` : t('needSignal'); };
    const reset = () => { M.avg = null; M.cnt = 0; };
    $$('[data-seg]', root).forEach(b => b.onclick = async () => {
      const k = b.dataset.seg;
      if (k === 'cam') { const c = { iso: [-32, 28], front: [0, 8], top: [0, 89], side: [-88, 12] }[b.dataset.v]; s.az = c[0]; s.el = c[1]; save(); go('compare'); return; }
      if (k === 'tgt' || k === 'irCh') { s[k] = b.dataset.v; save(); go('compare'); return; }   // display choices: keep the running average
      if (k === 'view' || k === 'q3' || k === 'hist' || k === 'firN') { s[k] = k === 'hist' || k === 'firN' ? +b.dataset.v : b.dataset.v; if (k === 'q3') W3.key = ''; save(); go('compare'); return; }
      s[k] = k === 'fftN' ? +b.dataset.v : b.dataset.v; save(); reset();
      if (k === 'refSrc' && M.on) { cmpStop(); await cmpStart(s); loop(); }
      go('compare');
    });
    $$('[data-k]', root).forEach(el => el.addEventListener('input', () => { const v = parseFloat(el.value); if (!Number.isFinite(v)) return; if (el.dataset.k === 'tol') { s.tol = Math.max(0.5, Math.min(10, v)); save(); drawAll(); return; } s[el.dataset.k] = v; save(); reset();
      $('#dDist').textContent = fx(s.delayMs / 1000 * C(), 2) + ' m'; }));
    $('#cmpBtn').onclick = async () => {
      if (M.on) { cmpStop(); go('compare'); return; }
      $('#cmpBtn').disabled = true; let ok = false; try { ok = await cmpStart(s); } catch (e) { M.err = String(e.message || e); cmpStop(); } $('#cmpBtn') && ($('#cmpBtn').disabled = false);
      if (cur !== 'compare') { if (M.on) cmpStop(); return; }   // the page changed while the input was opening
      if (!ok) { $('#cmpErr').textContent = M.err; return; } $('#cmpBtn').textContent = t('stop'); $('#cmpErr').textContent = ''; loop();
    };
    $('#findBtn').onclick = () => { const r = findDelay(); showFind(r); if (r && r.strength > 20) { s.delayMs = Math.round(r.ms * 1000) / 1000; $('#f_delayMs').value = s.delayMs; $('#dDist').textContent = fx(s.delayMs / 1000 * C(), 2) + ' m'; save(); reset(); } };
    $('#trackCb').onchange = e => { s.track = e.target.checked; save(); };
    $('#cohSl').oninput = e => { s.cohMin = +e.target.value; $('#cohOut').textContent = Math.round(s.cohMin * 100) + '%'; save(); if (!M.on) drawAll(); };
    $('#calCb').onchange = e => { s.useCal = e.target.checked; save(); };
    $('#resetBtn').onclick = reset;
    const ab = $('#avgBtn', root); if (ab) ab.onclick = async () => { const r = trAverage(s.traces.filter(x => x.show && !x.avg)); if (!r) { toast(t('avgGrid')); return; }
      if (s.traces.length >= 8) { if (!(await confirmBox(t('trFull').replace('{n}', s.traces[0].name)))) return; s.traces.shift(); }
      r.id = trId(); r.c = trFree(s.traces); s.traces.push(r); s.eqId = r.id; save(); go('compare'); };
    const eqs = $('#eqSel', root); if (eqs) eqs.onchange = () => { s.eqId = eqs.value; save(); go('compare'); };
    const eqc = $('#eqCopy', root); if (eqc) eqc.onclick = () => { const E = this.eqRes(s); if (E) copyText(eqText(E)); };
    $('#capBtn').onclick = async () => { if (!M.disp) { toast(t('needSignal')); return; }
      if (s.traces.length >= 8) { if (!(await confirmBox(t('trFull').replace('{n}', s.traces[0].name)))) return; s.traces.shift(); }
      s.traces.push({ id: trId(), c: trFree(s.traces), name: $('#trName').value.trim() || `${t('traces')} ${s.traces.length + 1}`, show: true, dly: +s.delayMs || 0, fftN: +s.fftN, sm: s.smooth, pts: M.disp.map(p => [Math.round(p.f * 10) / 10, +p.mag.toFixed(2), +p.ph.toFixed(1), +p.coh.toFixed(3)]) });
      save(); go('compare'); };
    $$('[data-trv]', root).forEach(c => c.onchange = () => { s.traces[+c.dataset.trv].show = c.checked; save(); drawAll(); });
    $$('[data-trd]', root).forEach(b => b.onclick = () => { s.traces.splice(+b.dataset.trd, 1); save(); go('compare'); });
    $('#irLab').onchange = e => { s.irLab = e.target.value.trim().slice(0, 40); save(); };
    $('#irSave').onclick = () => { const r = st('room', V.room.def), need = spaceOf() === 'outdoor' ? 0.3 : Math.max(...roomPredict(r).bands.map(b => b.ey)), res = irFromCompare(need);
      if (res.err) { toast(res.err === 'rmIrShort' ? t('rmIrShort').replace('{len}', fx(res.len, 2)).replace('{need}', fx(2 * need, 1)) : t(res.err)); return; }
      const lab = ($('#irLab').value || '').trim() || `${t('rmSeat')} ${r.meas.length + 1}`, ch = s.irCh || 'all';
      try { const m = analyseIR(res.ir, res.fs, lab, 'cmp'); m.ch = ch; r.meas.push(m); r.sel = r.meas.length - 1; } catch (e) { toast(t('irBad')); return; }
      // next step of a guided L → R sequence: same position for R, then the next position
      if (ch === 'L') s.irCh = 'R'; else { if (ch === 'R') s.irCh = 'L'; const m2 = lab.match(/^(.*?)(\d+)$/); s.irLab = m2 ? m2[1] + (+m2[2] + 1) : lab + ' 2'; }
      save(); toast(t('irSaved').replace('{lab}', lab + (ch !== 'all' ? ' · ' + ch : ''))); go('compare'); };
    ['symA', 'symB'].forEach(k => { const el = $('#' + k, root); if (el) el.onchange = () => { s[k] = +el.value; s[k + 'id'] = (s.traces[+el.value] || {}).id; save(); go('compare'); }; });
    const sf = $('#symFig', root); if (sf) canvasIn(sf, (g, W, H) => { const R = me.symRes(s); if (R && R.r) drawSym(g, W, H, [{ r: R.r, col: css('--accent') }]); });
    if (s.view === '2d') ['#fSpec', '#fMag', '#fPh'].forEach(id => { const f = $(id, root);
      f.addEventListener('pointermove', e => { M.cursor = e.clientX - f.getBoundingClientRect().left; if (!M.on) drawAll(); });
      f.addEventListener('pointerleave', () => { M.cursor = null; if (!M.on) drawAll(); }); });
    if (s.view !== '2d') sgBind(s, root, () => drawAll());
    meters(); if (M.on) loop();
  },
  // target curve with a tolerance band, aligned to the measurement's 500 Hz – 2 kHz average; reports the share of coherent points inside it
  target(g, W, H, s, x, y, pad, fr) {
    const id = s.tgt || 'none'; if (id === 'none') return; const pts = TGT[id], tol = Math.max(0.5, +s.tol || 3);
    const src = M.disp ? M.disp.map(p => [p.f, p.mag, p.coh]) : (s.traces.find(tr => tr.show) || {}).pts?.map(p => [p[0], p[1], p[3]]);
    const tv = f => interpTgt(pts, f); let off = 0;
    if (src) { const r = src.filter(p => p[0] >= 500 && p[0] <= 2000 && (p[2] ?? 1) >= 0.5); if (r.length) off = r.reduce((a, p) => a + p[1] - tv(p[0]), 0) / r.length; }
    const fs = []; for (let f = fr[0]; f <= fr[1]; f *= 2 ** (1 / 24)) fs.push(f);
    g.fillStyle = 'rgba(141,155,166,.16)'; g.beginPath(); fs.forEach((f, i) => { const Y = y(tv(f) + off + tol); i ? g.lineTo(x(f), Y) : g.moveTo(x(f), Y); });
    fs.slice().reverse().forEach(f => g.lineTo(x(f), y(tv(f) + off - tol))); g.closePath(); g.fill();
    g.strokeStyle = css('--ink'); g.lineWidth = 1.4; g.setLineDash([6, 4]); g.beginPath(); fs.forEach((f, i) => { const Y = y(tv(f) + off); i ? g.lineTo(x(f), Y) : g.moveTo(x(f), Y); }); g.stroke(); g.setLineDash([]);
    const el = $('#tgtIn'); if (el && src) { const c = src.filter(p => p[0] >= 63 && p[0] <= 12000 && (p[2] ?? 1) >= (s.cohMin ?? 0.5)); const inn = c.filter(p => Math.abs(p[1] - tv(p[0]) - off) <= tol).length;
      el.textContent = c.length ? Math.round(inn / c.length * 100) + '%' : '—'; }
  },
  saveBox(s) {
    const r = st('room', V.room.def), ch = s.irCh || 'all', lab = s.irLab || `${t('rmSeat')} ${r.meas.length + 1}`;
    return `<h2 style="margin-top:16px">${esc(t('irSaveTitle'))}</h2><p class="note" style="margin-top:0">${esc(t('irSaveNote'))}</p>
      <div class="grid g2"><div class="f"><label for="irLab">${esc(t('rmPos'))}</label><input id="irLab" type="text" value="${esc(lab)}"></div><div><label>${esc(t('rmCh'))}</label>${seg('irCh', ch, [['all', t('chAll')], ['L', 'L'], ['R', 'R'], ['S', 'Sub']])}</div></div>
      <button id="irSave">${esc(t('irSave'))}</button>`;
  },
  eqRes(s) {
    const id = s.tgt || 'none'; if (id === 'none' || !s.traces.length) return null;
    const k = trIx(s.traces, s.eqId, s.traces.length - 1), tr = s.traces[k]; if (!tr) return null;
    return { k, tr, ...eqSuggest(tr.pts.map(p => [p[0], p[1], p[3]]), f => interpTgt(TGT[id], f), Math.max(1, +s.tol || 3)) };
  },
  eqBox(s) {
    if ((s.tgt || 'none') === 'none') return s.traces.length ? `<h2 style="margin-top:16px">${esc(t('eqTitle'))}</h2><p class="note" style="margin-top:0">${esc(t('eqNeedTgt'))}</p>` : '';
    if (!s.traces.length) return `<h2 style="margin-top:16px">${esc(t('eqTitle'))}</h2><p class="note" style="margin-top:0">${esc(t('eqNeedTr'))}</p>`;
    const E = this.eqRes(s); if (!E) return '';
    const opt = s.traces.map((x, i) => `<option value="${esc(x.id)}"${i === E.k ? ' selected' : ''}>${esc(x.name)}</option>`).join('');
    const rows = E.bands.map((b, i) => `<tr><td class="n">${i + 1}</td><td>${esc(t(b.g < 0 ? 'eqCut' : 'eqBoost'))}</td><td class="n">${ltr(fx(b.f, b.f < 1000 ? 0 : 0) + ' Hz')}</td><td class="n ${b.g < 0 ? '' : 'ok'}">${ltr((b.g > 0 ? '+' : '') + fx(b.g, 1) + ' dB')}</td><td class="n">${fx(b.q, 1)}</td></tr>`).join('');
    return `<h2 style="margin-top:16px">${esc(t('eqTitle'))}</h2>
      <div class="f"><label for="eqSel">${esc(t('eqFor'))}</label><select id="eqSel">${opt}</select></div>
      ${E.bands.length ? `<table class="tight" style="margin-top:8px"><thead><tr><th class="n">#</th><th>${esc(t('eqType'))}</th><th class="n">${esc(t('eqFreq'))}</th><th class="n">${esc(t('eqGain'))}</th><th class="n">Q</th></tr></thead><tbody>${rows}</tbody></table>
        <div class="grid g2" style="margin-top:8px">${stat(t('eqBefore'), ltr('±' + fx(E.rms0, 1) + ' dB'))}${stat(t('eqAfter'), ltr('±' + fx(E.rms1, 1) + ' dB'), 'ok')}</div>
        <div class="row" style="margin-top:8px"><button class="ghost" id="eqCopy">${esc(t('eqCopy'))}</button></div>` : `<p class="note">${esc(t('eqNone'))}</p>`}
      ${E.narrow.map(f => `<p class="note warn" style="margin:6px 0 0">${esc(t('eqNarrow').replace('{f}', fx(f, 0)))}</p>`).join('')}
      <p class="note" style="margin-top:6px">${esc(tr0(E.tr) ? t('eqNoteAvg') : t('eqNote1'))}</p>`;
  },
  symRes(s) {
    const n = s.traces.length; if (n < 2) return null;
    const a = trIx(s.traces, s.symAid, s.symA ?? 0), b = trIx(s.traces, s.symBid, s.symB ?? 1); s.symAid = s.traces[a].id; s.symBid = s.traces[b].id; if (a === b) return { a, b, r: null };
    const A = s.traces[a], B = s.traces[b];
    let pol = null;   // polarity: remove the linear phase (arrival-time difference) first, then look for a consistent ~180° offset
    if (A.pts.length === B.pts.length) {
      const pts = []; A.pts.forEach((p, i) => { const q = B.pts[i]; if (p[0] >= 300 && p[0] <= 3000 && p[3] >= 0.6 && q[3] >= 0.6) { let d = (p[2] - q[2]) * Math.PI / 180; d = Math.atan2(Math.sin(d), Math.cos(d)); pts.push([p[0], d]); } });
      if (pts.length >= 6) { let off = 0, prev = pts[0][1]; const u = pts.map(([f, d], i) => { if (i) { const dd = d - prev; if (dd > Math.PI) off -= 2 * Math.PI; if (dd < -Math.PI) off += 2 * Math.PI; } prev = d; return [f, d + off]; });
        const n = u.length, sx = u.reduce((a, p) => a + p[0], 0), sy = u.reduce((a, p) => a + p[1], 0), sxx = u.reduce((a, p) => a + p[0] * p[0], 0), sxy = u.reduce((a, p) => a + p[0] * p[1], 0);
        const sl = (n * sxy - sx * sy) / (n * sxx - sx * sx || 1); let cx = 0, cy = 0; u.forEach(([f, d]) => { const r = d - sl * f; cx += Math.cos(r); cy += Math.sin(r); });
        const R = Math.hypot(cx, cy) / n, ang = Math.abs(Math.atan2(cy, cx)); pol = R > 0.7 ? (ang > 2.36 ? 'inv' : ang < 0.78 ? 'ok' : null) : null; } }
    return { a, b, r: symCheck(toThird(A.pts.map(p => [p[0], p[1], p[3]])), toThird(B.pts.map(p => [p[0], p[1], p[3]])), pol) };
  },
  symBox(s) {
    if (s.traces.length < 2) return `<h2 style="margin-top:16px">${esc(t('symTitle'))}</h2><p class="note" style="margin-top:0">${esc(t('symHowCmp'))}</p>`;
    const R = this.symRes(s), opt = sel => s.traces.map((tr, i) => `<option value="${i}"${i === sel ? ' selected' : ''}>${esc(tr.name)}</option>`).join('');
    return `<h2 style="margin-top:16px">${esc(t('symTitle'))}</h2><div class="grid g2"><div class="f"><label for="symA">L</label><select id="symA">${opt(R.a)}</select></div><div class="f"><label for="symB">R</label><select id="symB">${opt(R.b)}</select></div></div>
      ${R.r ? `<div class="fig short" id="symFig" style="min-height:180px"></div><p class="note" style="margin-top:6px">${esc(t('symLeg'))}</p>
      <div class="row" style="margin-top:8px">${symBadge(R.r.sev)}</div>${symText(R.r, s.traces[R.a].name, s.traces[R.b].name).map(x => `<p class="note" style="margin:6px 0 0">${esc(x)}</p>`).join('')}`
      : `<p class="note">${esc(t('symSame'))}</p>`}`;
  },
  cursor(g, W, H, pad, fOf, lines) {
    if (M.cursor == null || M.cursor < pad.l || M.cursor > W - pad.r) return;
    const f = fOf(M.cursor); g.strokeStyle = css('--ink'); g.setLineDash([3, 3]); g.beginPath(); g.moveTo(M.cursor, pad.t); g.lineTo(M.cursor, H - pad.b); g.stroke(); g.setLineDash([]);
    const p = M.disp ? M.disp.reduce((a, b) => Math.abs(Math.log(b.f / f)) < Math.abs(Math.log(a.f / f)) ? b : a) : null;
    const txt = (f >= 1000 ? (f / 1000).toFixed(2) + ' kHz' : f.toFixed(1) + ' Hz') + (p ? ' · ' + lines(p) : '');
    g.font = '600 12px system-ui, sans-serif'; const tw = g.measureText(txt).width + 14, bx = Math.min(W - pad.r - tw, Math.max(pad.l, M.cursor + 8));
    g.fillStyle = css('--panel'); g.fillRect(bx, H - pad.b - 28, tw, 22); g.fillStyle = css('--ink'); g.textAlign = 'left'; g.fillText(txt, bx + 7, H - pad.b - 13);
  },
  line(g, pts, x, y, key, col, lw, cohMin) {
    g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); let pen = false;
    for (const p of pts) { if (cohMin != null && p.coh < cohMin) { pen = false; continue; } const X = x(p.f), Y = y(p[key]); if (!Number.isFinite(Y)) { pen = false; continue; } pen ? g.lineTo(X, Y) : g.moveTo(X, Y); pen = true; }
    g.stroke();
  },
  drawSpec(g, W, H, s, fr) {
    const pad = { l: 46, r: 12, t: 26, b: 24 }; const { x, y, fOf } = axes(g, W, H, pad, -100, -10, 15, 'dB', fr);
    if (!M.disp) return; const pts = M.disp.map(p => ({ ...p, rx: Math.max(-100, Math.min(-10, p.rx)), ry: Math.max(-100, Math.min(-10, p.ry)) }));
    g.save(); g.beginPath(); g.rect(pad.l, pad.t - 2, W - pad.l - pad.r, H - pad.t - pad.b + 4); g.clip();
    this.line(g, pts, x, y, 'rx', css('--muted'), 1.6); this.line(g, pts, x, y, 'ry', css('--accent'), 2); g.restore();
    this.cursor(g, W, H, pad, fOf, p => `REF ${fx(p.rx, 1)} · MIC ${fx(p.ry, 1)} dB`);
  },
  drawMag(g, W, H, s, fr) {
    const pad = { l: 46, r: 12, t: 26, b: 24 }; const { x, y, fOf } = axes(g, W, H, pad, -24, 24, 6, 'dB', fr);
    g.save(); g.beginPath(); g.rect(pad.l, pad.t - 2, W - pad.l - pad.r, H - pad.t - pad.b + 4); g.clip();
    g.strokeStyle = css('--muted'); g.lineWidth = 1; g.beginPath(); g.moveTo(pad.l, y(0)); g.lineTo(W - pad.r, y(0)); g.stroke();
    s.traces.forEach((tr, i) => { if (tr.show) this.line(g, tr.pts.map(([f, mag]) => ({ f, mag, coh: 1 })), x, y, 'mag', trCol(tr, i), tr.avg ? 2.2 : 1.4); });
    this.target(g, W, H, s, x, y, pad, fr);
    if (M.disp) {
      const yc = v => pad.t + (1 - v) * (H - pad.t - pad.b) * 0.35;   // coherence 0–1 drawn in the top third
      this.line(g, M.disp.map(p => ({ f: p.f, c: yc(p.coh), coh: 1 })), x, v => v, 'c', css('--warn'), 1.2);
      this.line(g, M.disp.map(p => ({ ...p, mag: Math.max(-24, Math.min(24, p.mag)) })), x, y, 'mag', css('--accent'), 2.2, s.cohMin);
    }
    g.restore();
    this.cursor(g, W, H, pad, fOf, p => `${fx(p.mag, 1)} dB · ${t('coherence')} ${Math.round(p.coh * 100)}%`);
  },
  drawPh(g, W, H, s, fr) {
    const pad = { l: 46, r: 12, t: 26, b: 24 }; const { x, y, fOf } = axes(g, W, H, pad, -180, 180, 90, '°', fr);
    g.save(); g.beginPath(); g.rect(pad.l, pad.t - 2, W - pad.l - pad.r, H - pad.t - pad.b + 4); g.clip();
    s.traces.forEach((tr, i) => { if (tr.show && !tr.avg) this.dots(g, tr.pts.map(([f, , ph]) => ({ f, ph, coh: 1 })), x, y, trCol(tr, i), 0); });
    if (M.disp) this.dots(g, M.disp, x, y, css('--accent'), s.cohMin);
    g.restore();
    this.cursor(g, W, H, pad, fOf, p => `${fx(p.ph, 0)}°`);
  },
  dots(g, pts, x, y, col, cohMin) {   // phase drawn as connected segments that break at the ±180° wrap
    g.strokeStyle = col; g.lineWidth = 1.8; g.beginPath(); let prev = null;
    for (const p of pts) { if (p.coh < cohMin) { prev = null; continue; } const X = x(p.f), Y = y(p.ph);
      if (prev && Math.abs(p.ph - prev) < 180) g.lineTo(X, Y); else g.moveTo(X, Y); prev = p.ph; }
    g.stroke();
  }
};
/* spatial average: power average of magnitude over the shown traces (same grid only); phase is not averaged because
   it means nothing across positions; coherence keeps the worst value so weak bins stay weak */
function trAverage(T) {
  if (T.length < 2) return null; const n = T[0].pts.length; if (T.some(x => x.pts.length !== n || Math.abs(x.pts[0][0] - T[0].pts[0][0]) > 0.5)) return null;
  const pts = T[0].pts.map((p, i) => { let e = 0, c = 1; T.forEach(x => { e += 10 ** (x.pts[i][1] / 10); c = Math.min(c, x.pts[i][3] ?? 1); }); return [p[0], +(10 * Math.log10(e / T.length)).toFixed(2), 0, +c.toFixed(3)]; });
  return { name: `${t('trAvg')} (${T.length})`, avg: true, show: true, dly: 0, fftN: T[0].fftN, sm: T[0].sm, of: T.map(x => x.name), pts };
}
const tr0 = tr => !!(tr && tr.avg);
// RBJ peaking filter magnitude in dB at f (48 kHz reference, as on most consoles)
function peqDb(f, f0, g, q) { const fs = 48000, A = 10 ** (g / 40), w0 = 2 * Math.PI * f0 / fs, al = Math.sin(w0) / (2 * q), w = 2 * Math.PI * f / fs;
  const b0 = 1 + al * A, b1 = -2 * Math.cos(w0), b2 = 1 - al * A, a0 = 1 + al / A, a1 = b1, a2 = 1 - al / A;
  const H = (c0, c1, c2) => { const re = c0 + c1 * Math.cos(w) + c2 * Math.cos(2 * w), im = -(c1 * Math.sin(w) + c2 * Math.sin(2 * w)); return re * re + im * im; };
  return 10 * Math.log10(H(b0, b1, b2) / H(a0, a1, a2)); }
/* EQ suggestions from the deviation to the target, per 1/3 octave from 40 Hz to 16 kHz.
   Cuts for peaks (down to −12 dB); boosts only for broad dips (≥ 1 octave) and never above +3 dB — a narrow dip is usually
   a cancellation from timing or placement, which EQ cannot fill. At most 5 bands, greedy: the largest error first. */
const EQF = NOM.filter(f => f >= 40 && f <= 16000);
function eqSuggest(pts, tgt, tol) {
  const lv = EQF.map(fc => { const lo = fc / 2 ** (1 / 6), hi = fc * 2 ** (1 / 6); let p = 0, n = 0; for (const q of pts) if (q[0] >= lo && q[0] < hi && (q[2] == null || q[2] >= 0.5) && Number.isFinite(q[1])) { p += 10 ** (q[1] / 10); n++; } return n ? 10 * Math.log10(p / n) : null; });
  const raw = EQF.map((f, i) => lv[i] == null ? null : lv[i] - tgt(f)); const mid = raw.filter((v, i) => v != null && EQF[i] >= 100 && EQF[i] <= 8000).sort((a, b) => a - b);
  if (mid.length < 6) return { bands: [], narrow: [], rms0: 0, rms1: 0 };
  const off = mid[mid.length >> 1], dev = raw.map(v => v == null ? null : v - off), rms = d => { const v = d.filter(x => x != null); return Math.sqrt(v.reduce((a, x) => a + x * x, 0) / v.length); };
  const rms0 = rms(dev), bands = [], narrow = [], skip = new Set();
  for (let it = 0; it < 12 && bands.length < 5; it++) {
    let bi = -1; dev.forEach((v, i) => { if (v != null && !skip.has(i) && Math.abs(v) > tol && (bi < 0 || Math.abs(v) > Math.abs(dev[bi]))) bi = i; }); if (bi < 0) break;
    const pk = dev[bi], sg = Math.sign(pk); let lo = bi, hi = bi;
    while (lo > 0 && dev[lo - 1] != null && dev[lo - 1] * sg >= Math.abs(pk) / 2) lo--; while (hi < dev.length - 1 && dev[hi + 1] != null && dev[hi + 1] * sg >= Math.abs(pk) / 2) hi++;
    const bw = (hi - lo + 1) / 3;
    if (sg < 0 && bw < 1) { narrow.push(EQF[bi]); for (let i = lo; i <= hi; i++) skip.add(i); continue; }
    const g = sg > 0 ? Math.max(-12, -pk) : Math.min(3, -pk), r = 2 ** Math.max(1 / 3, bw), q = Math.max(0.5, Math.min(6, Math.sqrt(r) / (r - 1)));
    const f0 = EQF[bi]; bands.push({ f: f0, g: +g.toFixed(1), q: +q.toFixed(1) });
    for (let i = 0; i < dev.length; i++) if (dev[i] != null) dev[i] += peqDb(EQF[i], f0, g, q);
    if (sg < 0) for (let i = lo; i <= hi; i++) skip.add(i);   // one boost per dip, whatever is left is placement
  }
  bands.sort((a, b) => a.f - b.f); return { bands, narrow: narrow.sort((a, b) => a - b), rms0, rms1: rms(dev) };
}
const eqText = E => `${E.tr.name}\n` + E.bands.map((b, i) => `${i + 1}. ${b.f} Hz  ${b.g > 0 ? '+' : ''}${b.g} dB  Q ${b.q}`).join('\n');
const trId = () => 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const trFree = T => { const used = new Set(T.map(x => x.c)); for (let k = 0; k < 8; k++) if (!used.has(k)) return k; return T.length % 8; };
const trCol = (tr, i) => TRC[(tr.c ?? i) % TRC.length];
function trMigrate(T) { let ch = false; T.forEach((tr, i) => { if (!tr.id) { tr.id = trId() + i; ch = true; } if (tr.c == null) { tr.c = i % 8; ch = true; } }); return ch; }
const trIx = (T, id, def) => { const k = id ? T.findIndex(x => x.id === id) : -1; return k >= 0 ? k : Math.min(T.length - 1, def); };
const TRC = ['#f2b33d', '#ff6b9a', '#8fb7ff', '#b98cff', '#ffffff', '#ff9f5a', '#7fe0a0', '#e0e07f'];

/* Sub arrays */
V.sub = {
  def: { mode: 'gradient', n: 4, d: 1.1, r: 10, rear: 0, f: 63, w: 30, depth: 30 },
  els(s) {
    const c = C(), n = Math.max(1, Math.min(16, Math.round(s.n || 1))), d = Math.max(0.05, s.d || 0.1), e = [];
    if (s.mode === 'endfire') for (let i = 0; i < n; i++) e.push({ x: 0, y: i * d, dl: i * d / c * 1000, pol: 1, g: 1, lab: `${t('sub')} ${i + 1}` });
    else if (s.mode === 'gradient') { e.push({ x: 0, y: 0, dl: 0, pol: 1, g: 1, lab: t('frontL') }); e.push({ x: 0, y: -d, dl: d / c * 1000, pol: -1, g: 10 ** ((s.rear || 0) / 20), lab: t('rearL') }); }
    else {
      for (let i = 0; i < n; i++) e.push({ x: (i - (n - 1) / 2) * d, y: 0, dl: 0, pol: 1, g: 1, lab: `${t('sub')} ${i + 1}` });
      if (s.mode === 'arc') { const R = Math.max(s.r || 1, (n - 1) * d / 2 + 0.01); e.forEach(o => { o.dl = (R - Math.sqrt(R * R - o.x * o.x)) / c * 1000; }); }
    }
    return e;
  },
  p(e, s, X, Y) {   // complex pressure sum at (X,Y)
    const k = 2 * Math.PI * s.f / C(), w = 2 * Math.PI * s.f; let re = 0, im = 0;
    for (const o of e) { const r = Math.max(0.5, Math.hypot(X - o.x, Y - o.y)); const ph = -(k * r + w * o.dl / 1000); const a = o.g * o.pol / r; re += a * Math.cos(ph); im += a * Math.sin(ph); }
    return Math.hypot(re, im);
  },
  html() {
    const s = st('sub', this.def), e = this.els(s), c = C();
    const fr = this.frontRear(s, e);
    return `<h1>${esc(t('subTitle'))}</h1><p class="lead">${esc(t('mapNote'))}</p>
    <div class="split"><div class="fig" id="subFig"><div class="legend">${esc(t('mapLeg'))} · ${fx(s.f, 0)} Hz</div></div>
    <div class="card">
      <label>${esc(t('mode'))}</label>${seg('mode', s.mode, [['gradient', t('gradient')], ['endfire', t('endfire')], ['broadside', t('broadside')], ['arc', t('arc')]])}
      <div style="height:12px"></div>
      <div class="grid g2">
        ${s.mode !== 'gradient' ? field('n', t('count'), s.n, { min: 1, max: 16, step: 1 }) : field('rear', t('rearGain'), s.rear, { step: 0.5 })}
        ${field('d', t('spacing'), s.d, { min: 0.05, step: 0.05 })}
        ${s.mode === 'arc' ? field('r', t('radius'), s.r, { min: 1 }) : ''}
        ${field('f', t('mapFreq'), s.f, { min: 20, max: 200 })}
        ${field('w', t('mapW'), s.w, { min: 5 })}${field('depth', t('mapD'), s.depth, { min: 5 })}
      </div>
      <p class="note">${esc(t('optSpacing'))} (λ/4): <b class="num" id="opt">${fx(c / (4 * s.f), 2)} m</b></p>
    </div></div>
    <div class="grid g2" style="margin-top:16px">
      <div class="card"><h2>${esc(t('result'))}</h2><table class="stack"><thead><tr><th>${esc(t('sub'))}</th><th class="n">${esc(t('pos'))} x / y</th><th class="n">${esc(t('delayMs'))}</th><th>${esc(t('polarity'))}</th></tr></thead>
        <tbody id="subRows">${this.rows(e)}</tbody></table></div>
      <div class="card"><h2>${esc(t('frontRear'))}</h2><div class="grid g2">${stat(t('frontL') + ' − ' + t('rearL'), fx(fr, 1) + ' dB', 'hero', 'fr')}</div></div>
    </div>${theory(S.lang === 'ar'
      ? 'الكارديويد المتدرّج: صندوق خلفي معكوس القطبية ومؤخَّر بزمن المسافة بينه وبين الأمامي، فيُلغى الصوت خلف المصفوفة. End-fire: كل صف أمامي يؤخَّر بزمن مسافته عن الصف الخلفي، فتتجمع الطاقة نحو الأمام. القوس الافتراضي: تأخير الأطراف يعطي واجهة موجية محدبة ويوسّع التغطية ويخفف "ممر الطاقة" في الوسط.'
      : 'Gradient cardioid: a rear box in reversed polarity, delayed by the travel time between the boxes, cancels sound behind the array. End-fire: each forward row is delayed by its distance from the rear row so energy adds toward the audience. Arc delay: delaying the outer subs makes a curved wavefront, widening coverage and reducing the centre "power alley".')}`;
  },
  rows: e => e.map(o => `<tr><td>${esc(o.lab)}</td><td class="n">${fx(o.x, 2)} / ${fx(o.y, 2)}</td><td class="n"><b>${fx(o.dl, 2)}</b></td><td>${o.pol < 0 ? `<span class="warn">${esc(t('inverted'))}</span>` : esc(t('normal'))}</td></tr>`).join(''),
  frontRear(s, e) { const yc = e.reduce((a, o) => a + o.y, 0) / e.length; return 20 * Math.log10(this.p(e, s, 0, yc + 10) / Math.max(1e-9, this.p(e, s, 0, yc - 10))); },
  bind(root) {
    const s = st('sub', this.def), me = this;
    const draw = canvasIn($('#subFig', root), (g, W, H) => me.draw(g, W, H, s));
    $$('[data-seg]', root).forEach(b => b.onclick = () => { s[b.dataset.seg] = b.dataset.v; save(); go('sub'); });
    $$('[data-k]', root).forEach(el => el.addEventListener('input', () => {
      const v = parseFloat(el.value); if (!Number.isFinite(v)) return; s[el.dataset.k] = v; save();
      const e = me.els(s); $('#subRows').innerHTML = me.rows(e); $('#fr').textContent = fx(me.frontRear(s, e), 1) + ' dB';
      $('#opt').textContent = fx(C() / (4 * s.f), 2) + ' m'; $('.legend', root).textContent = t('mapLeg') + ` · ${fx(s.f, 0)} Hz`; draw();
    }));
  },
  draw(g, W, H, s) {
    const e = this.els(s), wd = Math.max(5, s.w || 30), dp = Math.max(5, s.depth || 30);
    const yMin = -dp * 0.35, yMax = dp, sx = W / wd, sy = H / (yMax - yMin), sc = Math.min(sx, sy);
    const ox = W / 2, oy = (v) => H - (v - yMin) * (H / (yMax - yMin));   // audience at top
    const cell = W > 700 ? 5 : 4, cols = Math.ceil(W / cell), rows = Math.ceil(H / cell), vals = new Float32Array(cols * rows); let mx = 0;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const X = (i * cell + cell / 2 - ox) / sx, Y = yMin + (H - (j * cell + cell / 2)) / (H / (yMax - yMin));
      vals[j * cols + i] = this.p(e, s, X, Y);
    }
    { const yc = Math.max(...e.map(o => o.y)); mx = this.p(e, s, 0, yc + 5) * 2; }   // 0 dB = +6 dB above level 5 m on axis
    const stops = [[-24, [12, 30, 44]], [-18, [20, 80, 110]], [-12, [31, 150, 145]], [-6, [150, 210, 110]], [-3, [242, 193, 78]], [0, [242, 107, 58]]];
    const col = db => { db = Math.max(-24, Math.min(0, db)); for (let i = 1; i < stops.length; i++) if (db <= stops[i][0]) { const [a, ca] = stops[i - 1], [b, cb] = stops[i], f = (db - a) / (b - a); return ca.map((c, k) => Math.round(c + (cb[k] - c) * f)); } return stops[stops.length - 1][1]; };
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const c = col(20 * Math.log10(vals[j * cols + i] / mx)); g.fillStyle = `rgb(${c})`; g.fillRect(i * cell, j * cell, cell, cell); }
    // stage line and labels
    g.strokeStyle = 'rgba(255,255,255,.7)'; g.setLineDash([6, 5]); g.beginPath(); g.moveTo(0, oy(0)); g.lineTo(W, oy(0)); g.stroke(); g.setLineDash([]);
    g.font = '600 12px system-ui, sans-serif'; g.fillStyle = 'rgba(255,255,255,.92)'; g.textAlign = 'left';
    g.fillText('↑ ' + t('audience'), 10, 20); g.fillText('↓ ' + t('stage'), 10, oy(0) + 18);
    e.forEach(o => { const X = ox + o.x * sx, Y = oy(o.y); g.beginPath(); g.arc(X, Y, Math.max(4, Math.min(8, sc * 0.25)), 0, 7); g.fillStyle = o.pol < 0 ? '#ff6b6b' : '#ffffff'; g.fill(); g.strokeStyle = '#000'; g.lineWidth = 1; g.stroke(); });
    g.textAlign = 'right'; g.fillStyle = 'rgba(255,255,255,.85)'; g.font = '11px system-ui, sans-serif'; g.fillText(`${wd} × ${dp} m`, W - 10, 20);
  }
};

/* Delays & fills */
V.delay = {
  def: { rows: [{ name: 'Front fill', dm: 14, df: 3, h: 5 }, { name: 'Out fill L', dm: 18, df: 6, h: 5 }, { name: 'Delay tower', dm: 48, df: 10, h: 8 }] },
  calc(r) { const c = C(); return { dl: (r.dm - r.df) / c * 1000 + (+r.h || 0), drop: 20 * Math.log10(r.dm / r.df), tm: r.dm / c * 1000, tf: r.df / c * 1000 + (r.dm - r.df) / c * 1000 + (+r.h || 0) }; },
  html() {
    const s = st('delay', this.def);
    return `<h1>${esc(t('dlyTitle'))}</h1><p class="lead">${esc(t('dlyIntro'))}</p>
    <div class="card" id="arrivals"></div>
    <div class="card" style="margin-top:16px"><div class="scroll"><table class="stack"><thead><tr><th>${esc(t('name'))}</th><th>${esc(t('dMain'))}</th><th>${esc(t('dFill'))}</th><th>${esc(t('haas'))}</th><th class="n">${esc(t('delay'))}</th><th class="n">${esc(t('levelDiff'))}</th><th></th></tr></thead>
      <tbody>${s.rows.map((r, i) => `<tr><td><input data-r="${i}" data-f="name" type="text" value="${esc(r.name)}"></td>
        <td><input data-r="${i}" data-f="dm" type="number" step="any" inputmode="decimal" value="${r.dm}"></td><td><input data-r="${i}" data-f="df" type="number" step="any" inputmode="decimal" value="${r.df}"></td>
        <td><input data-r="${i}" data-f="h" type="number" step="any" inputmode="decimal" value="${r.h}"></td>
        <td class="n"><b class="ok" id="dl${i}"></b></td><td class="n" id="dr${i}"></td><td><button class="ghost" data-rm="${i}" aria-label="${esc(t('remove'))}">✕</button></td></tr>`).join('')}</tbody></table></div>
      <button class="ghost" id="addRow" style="margin-top:10px">+ ${esc(t('addRow'))}</button><p class="note">${esc(t('dlyNote'))}</p></div>`;
  },
  upd(s) {
    const c = s.rows.map(r => this.calc(r)); const mx = Math.max(1, ...c.map(x => Math.max(x.tm, x.tf)));
    s.rows.forEach((r, i) => { const x = c[i]; const a = $('#dl' + i), b = $('#dr' + i); if (a) a.textContent = r.dm > r.df ? fx(x.dl, 2) + ' ms' : '—'; if (b) b.textContent = r.dm > 0 && r.df > 0 ? '−' + fx(x.drop, 1) + ' dB' : '—'; });
    $('#arrivals').innerHTML = `<h2>${esc(t('delay'))} · ${fx(C(), 1)} m/s</h2>` + s.rows.map((r, i) => { const x = c[i]; return `<div style="margin:10px 0">
      <div class="row" style="justify-content:space-between"><b>${esc(r.name)}</b><span class="num">${fx(x.dl, 2)} ms</span></div>
      <div style="position:relative;height:26px;background:var(--panel2);border-radius:6px;border:1px solid var(--line)">
        <div title="main" style="position:absolute;inset-block:3px;inset-inline-start:${(x.tm / mx * 100).toFixed(2)}%;width:3px;background:var(--muted)"></div>
        <div title="fill" style="position:absolute;inset-block:3px;inset-inline-start:${(Math.min(x.tf, mx) / mx * 100).toFixed(2)}%;width:3px;background:var(--accent)"></div></div>
      <div class="note" style="margin-top:4px">▏${esc(t('dMain').split('→')[0])}: ${fx(x.tm, 1)} ms · <span class="ok">▏${esc(t('dFill').split('→')[0])}: ${fx(x.tf, 1)} ms</span></div></div>`; }).join('');
  },
  bind(root) {
    const s = st('delay', this.def);
    $$('[data-r]', root).forEach(el => el.addEventListener('input', () => { const r = s.rows[+el.dataset.r]; r[el.dataset.f] = el.type === 'number' ? parseFloat(el.value) : el.value; save(); this.upd(s); }));
    $$('[data-rm]', root).forEach(b => b.onclick = () => { s.rows.splice(+b.dataset.rm, 1); save(); go('delay'); });
    $('#addRow').onclick = () => { s.rows.push({ name: t('addRow') + ' ' + (s.rows.length + 1), dm: 20, df: 5, h: 5 }); save(); go('delay'); };
    this.upd(s);
  }
};

/* System latency */
V.latency = {
  def: { rows: [{ n: 'Console (input to output)', ms: 0.8 }, { n: 'Network link (AES50 / Dante)', ms: 1.0 }, { n: 'System processor', ms: 1.5 }, { n: 'Amplifier DSP', ms: 1.0 }], smp: 64, fs: 48000 },
  html() {
    const s = st('latency', this.def);
    return `<h1>${esc(t('latTitle'))}</h1><p class="lead">${esc(t('latNote'))}</p>
    <div class="card"><div class="chain" id="chain"></div><div class="grid g3">${stat(t('total'), '', 'hero', 'latT')}${stat(t('equiv'), '', '', 'latD')}</div></div>
    <div class="split" style="margin-top:16px"><div class="card"><table><thead><tr><th>${esc(t('device'))}</th><th class="n">${esc(t('ms'))}</th><th></th></tr></thead><tbody>
      ${s.rows.map((r, i) => `<tr><td><input data-r="${i}" data-f="n" type="text" value="${esc(r.n)}"></td><td style="width:120px"><input data-r="${i}" data-f="ms" type="number" step="any" inputmode="decimal" value="${r.ms}"></td><td><button class="ghost" data-rm="${i}">✕</button></td></tr>`).join('')}
      </tbody></table><button class="ghost" id="addLat" style="margin-top:10px">+ ${esc(t('add'))}</button>
      <p class="note">${S.lang === 'ar' ? 'القيم الأولية أمثلة فقط؛ استبدلها بالقيم من أدلة أجهزتك.' : 'Starting values are examples only; replace them with the figures from your equipment manuals.'}</p></div>
    <div class="card"><h2>${esc(t('conv'))}</h2><div class="grid g2">${field('smp', t('samples'), s.smp, { min: 0, step: 1 })}${field('fs', t('fs'), s.fs, { opts: [[44100, '44100'], [48000, '48000'], [96000, '96000']] })}</div>
      ${stat(t('ms'), '', '', 'convOut')}</div></div>`;
  },
  upd(s) {
    const tot = s.rows.reduce((a, r) => a + (+r.ms || 0), 0);
    $('#latT').textContent = fx(tot, 2) + ' ms'; $('#latD').textContent = fx(tot / 1000 * C(), 2) + ' m';
    $('#chain').innerHTML = s.rows.map(r => `<div>${esc(r.n)} <b>${fx(r.ms, 2)}</b></div>`).join('<span aria-hidden="true">→</span>');
    $('#convOut').textContent = fx(s.smp / s.fs * 1000, 3) + ' ms';
  },
  bind(root) {
    const s = st('latency', this.def);
    $$('[data-r]', root).forEach(el => el.addEventListener('input', () => { s.rows[+el.dataset.r][el.dataset.f] = el.type === 'number' ? parseFloat(el.value) : el.value; save(); this.upd(s); }));
    $$('[data-rm]', root).forEach(b => b.onclick = () => { s.rows.splice(+b.dataset.rm, 1); save(); go('latency'); });
    $('#addLat').onclick = () => { s.rows.push({ n: t('device'), ms: 0 }); save(); go('latency'); };
    $$('[data-k]', root).forEach(el => el.addEventListener('input', () => { s[el.dataset.k] = parseFloat(el.value); save(); this.upd(s); }));
    this.upd(s);
  }
};

/* Power & cabling */
V.power = {
  def: { n: 4, z: 8, wire: 'parallel', amin: 4, len: 30, csa: 2.5, lz: 8, lv: 100, taps: '10,10,10,10,6,6,6,6', an: 4, ad: 450, other: 3000, pf: 0.8, hr: 25 },
  html() {
    const s = st('power', this.def);
    return `<h1>${esc(t('pwrTitle'))}</h1><p class="lead">${esc(t('genNote'))}</p>
    <div class="grid g2">
      <div class="card"><h2>${esc(t('spkLoad'))}</h2>${seg('wire', s.wire, [['parallel', t('parallel')], ['series', t('series')]])}<div style="height:12px"></div>
        <div class="grid g3">${field('n', t('spkCount'), s.n, { min: 1, step: 1 })}${field('z', t('spkZ'), s.z, { min: 1 })}${field('amin', t('ampMin'), s.amin, { min: 1 })}</div>
        <div class="grid g2">${stat(t('totalZ'), '', 'hero', 'zT')}<div class="stat"><span>&nbsp;</span><b id="zV" style="font-size:16px;white-space:normal"></b></div></div></div>
      <div class="card"><h2>${esc(t('cl'))}</h2><div class="grid g3">${field('len', t('len'), s.len, { min: 1 })}${field('csa', t('csa'), s.csa, { opts: [[0.75, '0.75'], [1.5, '1.5'], [2.5, '2.5'], [4, '4'], [6, '6'], [10, '10']] })}${field('lz', t('loadZ'), s.lz, { min: 1 })}</div>
        <div class="grid g2">${stat(t('loss'), '', 'hero', 'clL')}${stat(t('df'), '', '', 'clD')}</div><p class="note" id="clV"></p></div>
      <div class="card"><h2>${esc(t('line'))}</h2>${seg('lv', s.lv, [[70, '70 V'], [100, '100 V']])}<div style="height:12px"></div>${field('taps', t('taps'), s.taps, { type: 'text' })}
        <div class="grid g3">${stat(t('tapTotal'), '', '', 'tT')}${stat(t('ampNeed'), '', 'hero', 'tA')}${stat(t('minZ'), '', '', 'tZ')}</div></div>
      <div class="card"><h2>${esc(t('gen'))}</h2><div class="grid g3">${field('an', t('ampN'), s.an, { min: 0, step: 1 })}${field('ad', t('ampDraw'), s.ad, { min: 0 })}${field('other', t('other'), s.other, { min: 0 })}
        ${field('pf', t('pf'), s.pf, { min: 0.5, max: 1, step: 0.05 })}${field('hr', t('headroom'), s.hr, { min: 0 })}</div>
        <div class="grid g2">${stat(t('kva'), '', 'hero', 'gK')}${stat(t('kw'), '', '', 'gW')}${stat(t('i1'), '', '', 'gI1')}${stat(t('i3'), '', '', 'gI3')}</div></div>
    </div>`;
  },
  upd(s) {
    const n = Math.max(1, Math.round(s.n || 1)), zt = s.wire === 'parallel' ? s.z / n : s.z * n;
    $('#zT').textContent = fx(zt, 2) + ' Ω'; const ok = zt >= s.amin; $('#zV').className = ok ? 'ok' : 'bad'; $('#zV').textContent = ok ? t('zOk') : t('zLow');
    const R = 2 * s.len * 0.0172 / s.csa, loss = 20 * Math.log10(s.lz / (s.lz + R));
    $('#clL').textContent = fx(loss, 2) + ' dB'; $('#clD').textContent = fx(s.lz / R, 0);
    $('#clV').className = 'note ' + (loss > -0.5 ? 'ok' : 'warn'); $('#clV').textContent = (loss > -0.5 ? t('clOk') : t('clBad')) + ` · R = ${fx(R, 3)} Ω`;
    const P = String(s.taps).split(/[,،\s]+/).map(Number).filter(x => x > 0).reduce((a, b) => a + b, 0);
    $('#tT').textContent = fx(P, 0) + ' W'; $('#tA').textContent = fx(P * 1.2, 0) + ' W'; $('#tZ').textContent = P ? fx(s.lv * s.lv / P, 1) + ' Ω' : '—';
    const kw = ((s.an || 0) * (s.ad || 0) + (s.other || 0)) / 1000, pf = Math.min(1, Math.max(0.5, s.pf || 0.8));
    $('#gW').textContent = fx(kw, 2) + ' kW'; $('#gK').textContent = fx(kw / pf * (1 + (s.hr || 0) / 100), 1) + ' kVA';
    $('#gI1').textContent = fx(kw * 1000 / (230 * pf), 1) + ' A'; $('#gI3').textContent = fx(kw * 1000 / (Math.sqrt(3) * 400 * pf), 1) + ' A';
  },
  bind(root) {
    const s = st('power', this.def);
    $$('[data-seg]', root).forEach(b => b.onclick = () => { const k = b.dataset.seg; s[k] = k === 'lv' ? +b.dataset.v : b.dataset.v; save(); go('power'); });
    $$('[data-k]', root).forEach(el => el.addEventListener('input', () => { s[el.dataset.k] = el.dataset.k === 'taps' ? el.value : parseFloat(el.value); save(); this.upd(s); }));
    this.upd(s);
  }
};

/* PAG / NAG */
V.pag = {
  def: { d0: 20, d1: 6, d2: 22, ds: 0.3, ead: 2, nom: 1, fsm: 6 },
  res(s) { const pag = 20 * Math.log10(s.d0 * s.d1 / (s.ds * s.d2)) - 10 * Math.log10(Math.max(1, s.nom)) - s.fsm, nag = 20 * Math.log10(s.d0 / s.ead); return { pag, nag, m: pag - nag }; },
  html() {
    const s = st('pag', this.def);
    return `<h1>${esc(t('pagTitle'))}</h1><p class="lead">${esc(t('pagNote'))}</p>
    <div class="split"><div class="fig short" id="pagFig" style="min-height:300px"></div>
    <div class="card"><div class="grid g2">${['d0', 'd1', 'd2', 'ds', 'ead', 'nom', 'fsm'].map(k => field(k, t(k), s[k], { min: k === 'nom' ? 1 : 0.05, step: k === 'nom' ? 1 : 'any' })).join('')}</div></div></div>
    <div class="card" style="margin-top:16px"><div class="grid g3">${stat(t('pag'), '', '', 'rP')}${stat(t('nag'), '', '', 'rN')}${stat(t('margin'), '', 'hero', 'rM')}</div><p id="rV" style="margin:12px 0 0"></p></div>`;
  },
  upd(s) { const r = this.res(s); $('#rP').textContent = fx(r.pag, 1) + ' dB'; $('#rN').textContent = fx(r.nag, 1) + ' dB'; $('#rM').textContent = (r.m >= 0 ? '+' : '') + fx(r.m, 1) + ' dB';
    $('#rM').style.color = r.m >= 0 ? 'var(--good)' : 'var(--bad)'; $('#rV').className = r.m >= 0 ? 'ok' : 'bad'; $('#rV').textContent = r.m >= 0 ? t('pagOk') : t('pagBad'); },
  draw(g, W, H, s) {
    g.clearRect(0, 0, W, H); const ink = css('--ink'), mu = css('--muted'), ac = css('--accent');
    const P = { T: [W * 0.1, H * 0.62], M: [W * 0.1 + Math.min(60, W * 0.08), H * 0.62], S: [W * 0.33, H * 0.25], L: [W * 0.88, H * 0.62] };
    const line = (a, b, lab, dy) => { g.strokeStyle = mu; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(...P[a]); g.lineTo(...P[b]); g.stroke(); g.setLineDash([]); g.fillStyle = ink; g.font = '600 12px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(lab, (P[a][0] + P[b][0]) / 2, (P[a][1] + P[b][1]) / 2 + dy); };
    line('T', 'L', `D0 ${s.d0} m`, -10); line('M', 'S', `D1 ${s.d1} m`, -8); line('S', 'L', `D2 ${s.d2} m`, -8);
    const dot = (k, lab, c, up) => { g.beginPath(); g.arc(...P[k], 9, 0, 7); g.fillStyle = c; g.fill(); g.fillStyle = ink; g.font = '12px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(lab, P[k][0], P[k][1] + (up ? -18 : 28)); };
    dot('T', t('talker'), mu); dot('M', `${t('micW')} (Ds ${s.ds} m)`, ac, true); dot('S', t('speaker'), ink, true); dot('L', t('listener'), mu);
  },
  bind(root) {
    const s = st('pag', this.def), me = this; const draw = canvasIn($('#pagFig', root), (g, W, H) => me.draw(g, W, H, s));
    $$('[data-k]', root).forEach(el => el.addEventListener('input', () => { const v = parseFloat(el.value); if (!(v > 0)) return; s[el.dataset.k] = v; save(); me.upd(s); draw(); }));
    this.upd(s);
  }
};

/* ---------- Room & venue acoustics ----------
   1) prediction from dimensions and surfaces (Sabine / Eyring, ISO 9613-1 air absorption, DIN 18041 / EBU 3276 targets)
   2) plan: speakers and seats, distances, arrival times, boundary notches, modal bass prediction at every seat
   3) measured impulse responses: Schroeder decay (EDT, T20, T30), C50, C80, D50, ETC echoes, seat-to-seat response
   4) diagnosis: each finding is filed as EQ, placement or acoustic treatment, with a room score from stated formulas */
const OCT = [125, 250, 500, 1000, 2000, 4000], OCTM = [125, 250, 500, 1000, 2000, 4000, 8000];
const MAT = {   // random-incidence absorption coefficients, 125 Hz – 4 kHz (typical published values)
  concrete: [.01, .01, .02, .02, .02, .03], block: [.10, .05, .06, .07, .09, .08], plaster: [.01, .02, .02, .03, .04, .05],
  gypsum: [.29, .10, .05, .04, .07, .09], woodPanel: [.42, .21, .10, .08, .06, .06], woodFloor: [.15, .11, .10, .07, .06, .07],
  tile: [.01, .01, .01, .01, .02, .02], carpet: [.02, .06, .14, .37, .60, .65], glass: [.18, .06, .04, .03, .02, .02],
  curtain: [.14, .35, .55, .72, .70, .65], acTile: [.70, .66, .72, .92, .88, .75], absorber: [.15, .55, .90, .99, .95, .90],
  bassTrap: [.60, .85, .95, .99, .95, .90], diffuser: [.15, .20, .25, .25, .25, .25], open: [.99, .99, .99, .99, .99, .99]
};
const SEATMAT = { none: [0, 0, 0, 0, 0, 0], empty: [.49, .66, .80, .88, .82, .70], full: [.60, .74, .88, .96, .93, .85], hard: [.57, .61, .75, .86, .91, .86] };
const SURF = ['floor', 'ceiling', 'front', 'back', 'sides'];

// ISO 9613-1 atmospheric absorption, dB per metre (101.325 kPa)
function airDb(f, T, RH) {
  const Tk = T + 273.15, T0 = 293.15, T01 = 273.16, psat = 10 ** (-6.8346 * (T01 / Tk) ** 1.261 + 4.6151), h = RH * psat;
  const frO = 24 + 4.04e4 * h * (0.02 + h) / (0.391 + h), frN = (Tk / T0) ** -0.5 * (9 + 280 * h * Math.exp(-4.170 * ((Tk / T0) ** (-1 / 3) - 1)));
  return 8.686 * f * f * (1.84e-11 * (Tk / T0) ** 0.5 + (Tk / T0) ** -2.5 * (0.01275 * Math.exp(-2239.1 / Tk) / (frO + f * f / frO) + 0.1068 * Math.exp(-3352 / Tk) / (frN + f * f / frN)));
}
const hum = () => { const p = proj(); return p && Number.isFinite(+p.hum) ? +p.hum : 50; };
const spaceOf = () => (proj() || {}).space || 'indoor';

// reverberation target for the use of the room (occupied, 500 Hz – 1 kHz) and its tolerance per octave
function rtTarget(use, V) {
  const lv = Math.log10(Math.max(10, V));
  const Tm = Math.max(0.15, use === 'music' ? 0.45 * lv + 0.07 : use === 'speech' ? 0.37 * lv - 0.14 : use === 'multi' ? 0.41 * lv - 0.035 : 0.25 * Math.cbrt(V / 100));
  const tol = use === 'studio' ? [[-0.05, 0.2], [-0.05, 0.05], [-0.05, 0.05], [-0.05, 0.05], [-0.05, 0.05], [-0.1, 0.05]].map(([a, b]) => [Tm + a, Tm + b])
    : [[0.65, 1.45], [0.8, 1.2], [0.8, 1.2], [0.8, 1.2], [0.8, 1.2], [0.65, 1.2]].map(([a, b]) => [Tm * a, Tm * b]);
  return { Tm, tol };
}

function roomPredict(s) {
  const cl = v => Math.max(2, Math.min(150, +v || 2));
  const L = cl(s.L), W = cl(s.W), H = Math.max(2, Math.min(40, +s.H || 2)), V = L * W * H;
  const area = { floor: L * W, ceiling: L * W, front: W * H, back: W * H, sides: 2 * L * H }, S = 2 * (L * W + W * H + L * H);
  const seatA = Math.min(area.floor * 0.95, Math.max(0, +s.seatArea || 0));
  const cover = {}; (s.extras || []).forEach(x => { cover[x.on] = (cover[x.on] || 0) + Math.max(0, +x.area || 0); });
  const bands = OCT.map((f, i) => {
    let A = 0;
    for (const k of SURF) { const left = Math.max(0, area[k] - (cover[k] || 0) - (k === 'floor' ? seatA : 0)); A += left * (MAT[s.mat[k]] || MAT.concrete)[i]; }
    (s.extras || []).forEach(x => { const on = Math.min(Math.max(0, +x.area || 0), area[x.on] || 0); A += on * (MAT[x.mat] || MAT.absorber)[i]; });
    A += seatA * (SEATMAT[s.seats] || SEATMAT.none)[i];
    const m4V = 4 * airDb(f, temp(), hum()) / 4.343 * V, a = Math.min(0.99, A / S);
    return { f, A, alpha: a, sab: 0.161 * V / (A + m4V), ey: 0.161 * V / (-S * Math.log(1 - a) + m4V) };
  });
  const Tmid = (bands[2].ey + bands[3].ey) / 2, Q = Math.max(1, +s.Q || 10);
  return { L, W, H, V, S, seatA, bands, Tmid, fsch: 2000 * Math.sqrt(Tmid / V), dc: 0.057 * Math.sqrt(Q * V / Tmid), bassRatio: (bands[0].ey + bands[1].ey) / 2 / Tmid };
}
// a reverberation time measured in the empty room, converted to the occupied room: the seats gain the absorption of an audience
function toOccupied(T, i, P, s) {
  if (!Number.isFinite(T) || !(P.seatA > 0)) return T;
  const dA = P.seatA * Math.max(0, SEATMAT.full[i] - (SEATMAT[s.seats === 'full' ? 'empty' : s.seats] || SEATMAT.empty)[i]);
  return 1 / (1 / T + dA / (0.161 * P.V));
}
const MCACHE = {};
function roomModes(L, W, H, fmax) {
  const key = [L, W, H, fmax, C().toFixed(2)].join('|'); if (MCACHE[key]) return MCACHE[key];
  const c = C(), out = [], n = d => Math.ceil(2 * d * fmax / c);
  for (let a = 0; a <= n(L); a++) for (let b = 0; b <= n(W); b++) for (let z = 0; z <= n(H); z++) {
    if (!a && !b && !z) continue; const f = c / 2 * Math.hypot(a / L, b / W, z / H);
    if (f <= fmax) out.push({ f, n: [a, b, z], type: (a > 0) + (b > 0) + (z > 0) });
  }
  out.sort((p, q) => p.f - q.f); const ks = Object.keys(MCACHE); if (ks.length > 6) delete MCACHE[ks[0]]; return (MCACHE[key] = out);
}
function modeIssues(modes, fsch, fmax) {
  const ax = modes.filter(m => m.type === 1 && m.f < Math.max(120, fsch)), coinc = [];
  for (let i = 1; i < ax.length; i++) if (ax[i].f / ax[i - 1].f < 1.03) coinc.push([ax[i - 1], ax[i]]);
  // only third-octave bands whose upper edge is inside the computed range, so the last count is never cut short
  const centres = [20, 25, 31.5, 40, 50, 63, 80, 100, 125, 160, 200].filter(f => f < Math.max(100, fsch) && f * 2 ** (1 / 6) <= fmax), counts = centres.map(fc => modes.filter(m => m.f >= fc / 2 ** (1 / 6) && m.f < fc * 2 ** (1 / 6)).length);
  const bonello = []; for (let i = 1; i < counts.length; i++) if (counts[i] < counts[i - 1] && counts[i - 1] > 0) bonello.push(centres[i]);
  return { coinc, bonello, centres, counts };
}
// modal sum: low-frequency pressure at a seat from a source (x = across width, y = from the front wall, z = height)
// modal sum: complex low-frequency pressure at a seat from one source (x = across width, y = from the front wall, z = height)
function modalAt(P, modes, src, rcv, freqs, T) {
  const dl = 6.91 / Math.max(0.1, T), re = new Float64Array(freqs.length), im = new Float64Array(freqs.length);
  const terms = modes.map(m => { const [a, b, z] = m.n, cs = (k, p, d) => Math.cos(k * Math.PI * p / d);
    const lam = (a ? 0.5 : 1) * (b ? 0.5 : 1) * (z ? 0.5 : 1);
    return { wn: 2 * Math.PI * m.f, g: cs(a, src.y, P.L) * cs(b, src.x, P.W) * cs(z, src.z, P.H) * cs(a, rcv.y, P.L) * cs(b, rcv.x, P.W) * cs(z, rcv.z, P.H) / lam }; });
  freqs.forEach((f, k) => { const w = 2 * Math.PI * f; let r = 0, i = 0;
    for (const m of terms) { const dr = m.wn * m.wn - w * w, di = 2 * dl * w, d = dr * dr + di * di; r += m.g * dr / d; i += m.g * di / d; }
    re[k] = r; im[k] = i; });
  return { re, im };
}
/* impulse response analysis */
const fz = (v, d) => v == null || !Number.isFinite(+v) ? '—' : fx(v, d);
const pow2 = n => { let p = 1; while (p < n) p <<= 1; return p; };
function bandIR(ir, fs, fc, hi) {   // zero-phase band filter: octave band around fc (6th-order Butterworth shape), or a band-pass fc–hi
  const N = pow2(ir.length * 2), re = new Float64Array(N), im = new Float64Array(N); re.set(ir); fft(re, im, false);
  const B = Math.SQRT2 - Math.SQRT1_2;
  for (let k = 0; k < N; k++) { const f = (k <= N / 2 ? k : N - k) * fs / N;
    const g = hi ? (f > 0 ? 1 / Math.sqrt((1 + (fc / f) ** 8) * (1 + (f / hi) ** 8)) : 0) : 1 / Math.sqrt(1 + (f > 0 ? (f / fc - fc / f) / B : 1e9) ** 6);
    re[k] *= g; im[k] *= g; }
  fft(re, im, true); const out = new Float64Array(ir.length); for (let i = 0; i < ir.length; i++) out[i] = re[i] / N; return out;
}
// Schroeder decay with an iterative (Lundeby-style) noise crosspoint and tail compensation. EDT, T20 and T30 are given only when the
// impulse-to-noise ratio allows them (ISO 3382-1: 20, 35 and 45 dB); otherwise they stay empty instead of showing a wrong number.
/* ---------- speech transmission index (IEC 60268-16 ed. 4, male speech) ----------
   indirect method: m(F) per octave from a measured IR (or from T for a prediction), then corrected for the speech level,
   the background noise, auditory masking and the hearing threshold. Levels are typed in by the user (dBA at the listener),
   because a mic like the ECM8000 is not calibrated: the result is only as good as those two numbers. */
const STIF = [0.63, 0.8, 1, 1.25, 1.6, 2, 2.5, 3.15, 4, 5, 6.3, 8, 10, 12.5];
const STI_A = [0.085, 0.127, 0.230, 0.233, 0.309, 0.224, 0.173], STI_B = [0.085, 0.078, 0.065, 0.011, 0.047, 0.095];
const STI_SP = [2.9, 2.9, -0.8, -6.8, -12.8, -18.8, -24.8];      // male test-signal spectrum re its A-weighted level
const STI_NZ = (() => { const sh = [9, 5, 1, -3, -7, -11, -15], aw = [-16.1, -8.6, -3.2, 0, 1.2, 1, -1.1];   // background noise shape (ventilation-like, −4 dB/octave)
  const la = 10 * Math.log10(sh.reduce((a, v, k) => a + 10 ** ((v + aw[k]) / 10), 0)); return sh.map(v => v - la); })();
const STI_RT = [46, 27, 12, 6.5, 7.5, 8, 12];                    // absolute speech reception threshold per octave, dB SPL
const amfDb = L => L < 63 ? 0.5 * L - 65 : L < 67 ? 1.8 * L - 146.9 : L < 100 ? 0.5 * L - 59.8 : -10;
function stiCalc(mtf, sp, nz) {            // mtf: 7 octaves (125 Hz – 8 kHz) × 14 modulation frequencies
  if (!mtf || mtf.length < 7 || mtf.some(r => !r)) return null;
  const Ls = STI_SP.map(v => sp + v), Ln = STI_NZ.map(v => nz + v), I = Ls.map(L => 10 ** (L / 10)), In = Ln.map(L => 10 ** (L / 10)), Irt = STI_RT.map(L => 10 ** (L / 10));
  const mti = mtf.map((row, k) => { const Iam = k ? I[k - 1] * 10 ** (amfDb(Ls[k - 1]) / 10) : 0, c = I[k] / (I[k] + In[k] + Iam + Irt[k]);
    return row.reduce((a, m0) => { const m = Math.min(0.9999, Math.max(1e-4, m0 * c)), snr = Math.max(-15, Math.min(15, 10 * Math.log10(m / (1 - m)))); return a + (snr + 15) / 30; }, 0) / row.length; });
  let v = 0; mti.forEach((x, k) => { v += STI_A[k] * x; if (k < 6) v -= STI_B[k] * Math.sqrt(x * mti[k + 1]); });
  return { sti: Math.max(0, Math.min(1, v)), mti };
}
const stiMtfT = T => STIF.map(F => 1 / Math.sqrt(1 + (2 * Math.PI * F * T / 13.8) ** 2));    // reverberant field only (beyond the critical distance)
const stiQual = v => v >= 0.75 ? 'exc' : v >= 0.6 ? 'good' : v >= 0.45 ? 'fair' : v >= 0.3 ? 'poor' : 'bad';
const stiCat = v => { const c = [[0.76, 'A+'], [0.72, 'A'], [0.68, 'B'], [0.64, 'C'], [0.60, 'D'], [0.56, 'E'], [0.52, 'F'], [0.48, 'G'], [0.44, 'H'], [0.40, 'I'], [0.36, 'J']]; for (const [x, n] of c) if (v >= x) return n; return 'U'; };
function decayOf(h, fs) {
  const n = h.length, blk = Math.max(1, Math.round(fs * 0.01)), nb = Math.floor(n / blk); if (nb < 8) return null;
  const e = new Float64Array(n); for (let i = 0; i < n; i++) e[i] = h[i] * h[i];
  const L = new Float64Array(nb); for (let b = 0; b < nb; b++) { let s = 0; for (let j = 0; j < blk; j++) s += e[b * blk + j]; L[b] = 10 * Math.log10(s / blk + 1e-30); }
  let pb = 0; for (let b = 1; b < nb; b++) if (L[b] > L[pb]) pb = b;
  const tailN = Math.max(2, Math.floor(nb * 0.1)); let noise = 0; for (let b = nb - tailN; b < nb; b++) noise += 10 ** (L[b] / 10); noise /= tailN;
  let cross = nb - 1, slope = 0, icpt = L[pb];
  for (let it = 0; it < 5; it++) {
    const nDb = 10 * Math.log10(noise + 1e-30); let b1 = pb; while (b1 < nb - 1 && L[b1] > nDb + 10) b1++;
    if (b1 - pb < 3) break;
    let sx = 0, sy = 0, sxx = 0, sxy = 0, k = 0; for (let b = pb; b <= b1; b++) { sx += b; sy += L[b]; sxx += b * b; sxy += b * L[b]; k++; }
    const sl = (k * sxy - sx * sy) / (k * sxx - sx * sx), ic = (sy - sl * sx) / k; if (!(sl < 0)) break;
    slope = sl; icpt = ic; cross = Math.min(nb - 1, Math.max(pb + 3, Math.round((nDb - ic) / sl)));
    const from = Math.min(nb - tailN, cross + Math.round(10 / -sl)); let s = 0, c = 0;
    for (let b = Math.max(from, cross); b < nb; b++) { s += 10 ** (L[b] / 10); c++; } if (c >= 2) noise = s / c;
  }
  const end = Math.min(n, (cross + 1) * blk), kdec = slope < 0 ? -slope / blk * Math.LN10 / 10 : 0;
  const lc = slope < 0 ? 10 ** ((icpt + slope * cross) / 10) : 0;   // decay level at the crosspoint from the regression, not the noisy block
  let acc = kdec > 0 ? lc / kdec : 0;   // energy of the exponential tail beyond the crosspoint
  const sch = new Float64Array(end); for (let i = end - 1; i >= 0; i--) { acc += e[i] - noise; sch[i] = Math.max(acc, 1e-30); }   // noise removed from the sum, not clamped per sample
  const l0 = slope < 0 ? icpt + slope * pb : L[pb], tot = sch[0] || 1e-30, db = Array.from(sch, v => 10 * Math.log10(v / tot + 1e-30)), inr = l0 - 10 * Math.log10(noise + 1e-30);
  const fit = (a, b, need) => { if (inr < need) return null; const i0 = db.findIndex(v => v <= a), i1 = db.findIndex(v => v <= b); if (i0 < 0 || i1 < 0 || i1 - i0 < 4) return null;
    let sx = 0, sy = 0, sxx = 0, sxy = 0; const k = i1 - i0; for (let i = i0; i < i1; i++) { const x = i / fs; sx += x; sy += db[i]; sxx += x * x; sxy += x * db[i]; }
    const sl = (k * sxy - sx * sy) / (k * sxx - sx * sx); return sl < 0 ? -60 / sl : null; };
  const ratio = ms => { const m = Math.min(n, Math.round(fs * ms / 1000)); let a = 0, b = 0; for (let i = 0; i < end; i++) { const v = Math.max(0, e[i] - noise); i < m ? (a += v) : (b += v); } return { a, b }; };
  const r50 = ratio(50), r80 = ratio(80);
  // modulation transfer function m(F) for STI (IEC 60268-16, indirect method): normalised Fourier transform of the squared IR
  let tot0 = 0; for (let i = 0; i < end; i++) tot0 += e[i] - noise; const tailE = kdec > 0 ? lc / kdec : 0;
  const mtf = inr < 20 || !(tot0 + tailE > 0) ? null : STIF.map(F => { const w = 2 * Math.PI * F / fs; let re = 0, im = 0;
    for (let i = 0; i < end; i++) { const v = e[i] - noise; re += v * Math.cos(w * i); im -= v * Math.sin(w * i); }
    if (kdec > 0) { const d = kdec * kdec + w * w, c = Math.cos(w * end), sn = Math.sin(w * end), ar = lc * kdec / d, ai = -lc * w / d; re += ar * c + ai * sn; im += ai * c - ar * sn; }
    return +Math.min(1, Math.hypot(re, im) / (tot0 + tailE)).toFixed(4); });
  const step = Math.max(Math.round(fs * 0.005), Math.ceil(db.length / 200)), curve = []; for (let i = 0; i < db.length; i += step) curve.push(Math.round(db[i] * 10) / 10);
  return { edt: fit(0, -10, 20), t20: fit(-5, -25, 35), t30: fit(-5, -35, 45), c50: 10 * Math.log10(r50.a / (r50.b + 1e-30)), c80: 10 * Math.log10(r80.a / (r80.b + 1e-30)),
    d50: 100 * r50.a / (r50.a + r50.b + 1e-30), mtf, inr: Math.round(inr), range: Math.round(inr), curve, stepMs: step / fs * 1000 };
}
function analyseIR(raw, fs, label, src) {
  if (raw.length > fs * 6) raw = raw.subarray ? raw.subarray(0, Math.round(fs * 6)) : raw.slice(0, Math.round(fs * 6));   // 6 s is enough for any hall and keeps the page responsive
  let pk = 0, pi = 0; for (let i = 0; i < raw.length; i++) { const v = Math.abs(raw[i]); if (v > pk) { pk = v; pi = i; } }
  if (raw.length < 64 || !(pk > 1e-6)) throw new Error('ir');
  let st0 = 0; while (st0 < pi && Math.abs(raw[st0]) < pk * 0.1) st0++;   // ISO 3382-1 onset: the first sample within 20 dB of the peak
  st0 = Math.max(0, st0 - Math.round(fs * 0.0005));
  const ir = Float64Array.from(raw.subarray ? raw.subarray(st0) : raw.slice(st0)), bb = decayOf(ir, fs); if (!bb) throw new Error('ir');
  const bands = OCTM.filter(f => f < fs / 2.4).map(f => ({ f, ...(decayOf(bandIR(ir, fs, f), fs) || {}) }));
  // ETC in 1 ms bins (first 400 ms) and echoes: spikes 10 dB above the local median, after 50 ms
  const bin = Math.max(1, Math.round(fs * 0.001)), etc = []; let mx = 0;
  for (let i = 0; i < Math.min(ir.length, fs * 0.4); i += bin) { let s = 0; for (let j = 0; j < bin && i + j < ir.length; j++) s += ir[i + j] * ir[i + j]; etc.push(s); if (s > mx) mx = s; }
  const etcDb = etc.map(v => Math.round(10 * Math.log10(v / mx + 1e-12) * 10) / 10), echoes = [];
  for (let i = 50; i < etcDb.length - 1; i++) { if (etcDb[i] < -30 || etcDb[i] < etcDb[i - 1] || etcDb[i] < etcDb[i + 1]) continue;
    const nb = etcDb.slice(Math.max(0, i - 20), i + 21).sort((a, b) => a - b), med = nb[nb.length >> 1];
    if (etcDb[i] > med + 10 && !echoes.some(x => Math.abs(x.ms - i) < 10)) echoes.push({ ms: i, db: etcDb[i] }); }
  // 1/3-octave responses: 300 ms (direct sound and early field, for the seats) and gated 5 ms above 1 kHz (direct sound only, for L/R)
  const third = (nW, fmin) => { nW = Math.min(ir.length, nW); const N = pow2(Math.max(nW * 2, 1024)), re = new Float64Array(N), im = new Float64Array(N);
    for (let i = 0; i < nW; i++) re[i] = ir[i] * (i > nW * 0.8 ? 0.5 + 0.5 * Math.cos(Math.PI * (i - nW * 0.8) / (nW * 0.2)) : 1);
    fft(re, im, false); const bw = fs / N;
    return NOM.filter(f => f >= fmin && f <= Math.min(16000, fs / 2.4)).map(f => { const a = Math.max(1, Math.ceil(f / 2 ** (1 / 6) / bw)), b = Math.max(a, Math.floor(f * 2 ** (1 / 6) / bw)); let p = 0;
      for (let k = a; k <= b; k++) p += re[k] * re[k] + im[k] * im[k]; return [f, 10 * Math.log10(p / (b - a + 1) + 1e-30)]; }); };
  const t3 = third(Math.round(fs * 0.3), 31.5), tG = third(Math.round(fs * 0.005), 1000);
  const ref = t3.filter(([f]) => f >= 500 && f <= 2000), off = ref.reduce((a, x) => a + x[1], 0) / (ref.length || 1);
  const thirdG = t3.map(([f, v]) => { const g = tG.find(x => x[0] === f); return [f, Math.round(((g && f >= 1000 ? g[1] : v) - off) * 10) / 10]; });
  // polarity snippet: 300 Hz – 3 kHz, −2 … +8 ms around the arrival, for cross-correlation with the other side
  const bp = bandIR(ir.subarray(0, Math.min(ir.length, Math.round(fs * 0.05))), fs, 300, 3000), p0 = Math.max(0, pi - st0 - Math.round(fs * 0.002));
  const pol = Array.from(bp.subarray(p0, Math.min(bp.length, p0 + Math.round(fs * 0.01))), v => Math.round(v / pk * 1000) / 1000);
  return { id: 'm' + Date.now().toString(36), label, src: src || 'cmp', ch: 'all', lvl: Math.round(off * 10) / 10, pol, fs, len: +(raw.length / fs).toFixed(2), bb, bands,
    etc: etcDb, etcMs: 1, csd: csdOf(ir, fs), echoes: echoes.slice(0, 6), third: t3.map(([f, v]) => [f, Math.round((v - off) * 10) / 10]), thirdG };
}
function parseWav(buf) {
  const v = new DataView(buf); if (v.byteLength < 44 || v.getUint32(0, false) !== 0x52494646) throw new Error('wav');
  let p = 12, fmt = null, data = null;
  while (p + 8 <= v.byteLength) { const id = v.getUint32(p, false), sz = v.getUint32(p + 4, true);
    if (id === 0x666d7420) { fmt = { tag: v.getUint16(p + 8, true), ch: v.getUint16(p + 10, true), fs: v.getUint32(p + 12, true), bits: v.getUint16(p + 22, true) };
      if (fmt.tag === 0xFFFE && sz >= 40) fmt.tag = v.getUint16(p + 32, true); }   // WAVE_FORMAT_EXTENSIBLE: the real format is the first word of the SubFormat GUID
    if (id === 0x64617461) data = [p + 8, Math.min(sz, v.byteLength - p - 8)]; p += 8 + sz + (sz & 1); }
  if (!fmt || !data || !fmt.ch || !fmt.fs || ![1, 3].includes(fmt.tag)) throw new Error('wav');
  const bps = fmt.bits / 8, fr = fmt.ch * bps, n = Math.min(Math.floor(data[1] / fr), fmt.fs * 6), out = new Float32Array(n);
  for (let i = 0; i < n; i++) { const o = data[0] + i * fr;
    out[i] = fmt.tag === 3 ? (bps === 8 ? v.getFloat64(o, true) : v.getFloat32(o, true)) : bps === 2 ? v.getInt16(o, true) / 32768 : bps === 3 ? ((v.getUint8(o) | v.getUint8(o + 1) << 8 | v.getInt8(o + 2) << 16) / 8388608) : bps === 4 ? v.getInt32(o, true) / 2147483648 : (v.getUint8(o) - 128) / 128; }
  return { ir: out, fs: fmt.fs, chans: fmt.ch };
}
// impulse response from the averaged live transfer function: IFFT(Gxy / Gxx). Refused when the frame is too short for the room,
// because the reverberant tail would wrap around and every decay figure would be wrong.
function irFromCompare(needT) {
  const A = M.avg; if (!A || !M.cnt || !G.ctx) return { err: 'rmCmpNone' }; if (M.cnt < 8) return { err: 'rmIrAvg' };
  const N = A.N, fs = G.ctx.sampleRate, len = N / fs; if (len < 2 * needT) return { err: 'rmIrShort', len, needT };
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let k = 1; k < N / 2; k++) { const d = A.gxx[k] + 1e-20, coh = (A.gxr[k] ** 2 + A.gxi[k] ** 2) / (A.gxx[k] * A.gyy[k] + 1e-30), w = Math.min(1, coh / 0.5) ** 2;   // soft weight: incoherent bins fade out
    re[k] = w * A.gxr[k] / d; im[k] = w * A.gxi[k] / d; re[N - k] = re[k]; im[N - k] = -im[k]; }
  fft(re, im, true); const pre = Math.round(N / 32), out = new Float32Array(N);
  // the Hann-windowed frames weight the response by the window's autocorrelation R(τ); divide it out where R is large enough
  const R = x => (1 - x) * (2 + Math.cos(2 * Math.PI * x)) / 3 + Math.sin(2 * Math.PI * x) / (2 * Math.PI);
  for (let i = 0; i < N; i++) { const lag = i - pre, r = lag >= 0 ? R(lag / N) : 1; out[i] = re[(i - pre + N) % N] / N / (lag >= 0 && lag < 0.6 * N && r > 0.35 ? r : 1); }
  return { ir: out, fs };
}
/* L/R symmetry: one position measured with L alone and with R alone should match. A wide difference is the speaker, its aim or
   its wiring, not the room, and EQ must not hide it. */
const SYMF = NOM.filter(f => f >= 63 && f <= 16000);
function toThird(pts) {   // [[f, dB, coherence?]] → absolute dB per 1/3 octave on SYMF (power average, low-coherence points left out)
  return SYMF.map(fc => { const lo = fc / 2 ** (1 / 6), hi = fc * 2 ** (1 / 6); let p = 0, n = 0;
    for (const q of pts) if (q[0] >= lo && q[0] < hi && (q[2] == null || q[2] >= 0.5) && Number.isFinite(q[1])) { p += 10 ** (q[1] / 10); n++; }
    return n ? 10 * Math.log10(p / n) : null; });
}
function symCheck(a, b, pol, lvlKnown = true) {
  const d = SYMF.map((f, i) => a[i] != null && b[i] != null ? a[i] - b[i] : null);
  const mid = d.filter((v, i) => v != null && SYMF[i] >= 200 && SYMF[i] <= 5000).sort((x, y) => x - y);
  if (mid.length < 4) return null;
  const lvl = mid[mid.length >> 1], rel = d.map(v => v == null ? null : v - lvl), regions = []; let run = [];
  const flush = () => { if (run.length >= 3) { const v = run.map(i => rel[i]), f1 = SYMF[run[0]], f2 = SYMF[run[run.length - 1]], fc = Math.sqrt(f1 * f2);
      regions.push({ f1, f2, d: v.reduce((x, y) => x + y, 0) / v.length, max: Math.max(...v.map(Math.abs)), zone: fc >= 2000 ? 'hf' : fc >= 300 ? 'mid' : 'low' }); } run = []; };
  rel.forEach((v, i) => { const big = v != null && Math.abs(v) > 3;
    if (big && (!run.length || Math.sign(rel[run[0]]) === Math.sign(v))) run.push(i); else { flush(); if (big) run.push(i); } });
  flush();
  const spk = regions.filter(r => r.zone !== 'low'), L = lvlKnown ? Math.abs(lvl) : 0;
  // polarity alone is only "possible" (warn): a wrong "reversed" must never send someone rewiring a correct system mid-show
  const sev = spk.some(r => r.max > 6) || L > 3 ? 'bad' : spk.length || L > 1.5 || pol === 'inv' ? 'warn' : 'ok';
  return { rel, lvl, lvlKnown, regions, pol: pol || null, sev };
}
function symText(r, A, B) {
  const ar = S.lang === 'ar', out = []; A = ltr(A); B = ltr(B);
  const kf = f => f >= 1000 ? +(f / 1000).toFixed(f >= 10000 ? 0 : 1) : f, unit = f => f >= 1000 ? 'kHz' : 'Hz';
  const rng = (a, b) => ltr(unit(a) === unit(b) ? `${kf(a)}–${kf(b)} ${unit(b)}` : `${kf(a)} ${unit(a)}–${kf(b)} ${unit(b)}`);
  if (r.pol === 'inv') out.push(ar ? `قد تكون القطبية معكوسة بين ${A} و${B} (نتيجة محتملة). تأكد بجهاز فحص القطبية أو بقياس كل سماعة على بعد متر واحد قبل تغيير أي توصيل.` : `Polarity may be reversed between ${A} and ${B} (possible result). Confirm with a polarity tester or a 1 m measurement of each box before changing any wiring.`);
  if (r.lvlKnown && Math.abs(r.lvl) > 1.5) { const hi = r.lvl > 0 ? A : B, lo = r.lvl > 0 ? B : A;
    out.push(ar ? `${hi} أعلى من ${lo} بـ ${fx(Math.abs(r.lvl), 1)} dB على كامل المدى: افحص كسب المضخم والمعالج وإعدادات السماعة (مفتاح EQ أو contour)، وتأكد أن الميكروفون في المنتصف.` : `${hi} is ${fx(Math.abs(r.lvl), 1)} dB louder than ${lo} across the range: check amplifier and processor gain and the speaker settings (EQ or contour switch), and that the mic is centred.`); }
  r.regions.forEach(g => { const weak = g.d < 0 ? A : B, range = rng(g.f1, g.f2), v = fx(Math.abs(g.d), 1);
    if (g.zone === 'hf') out.push(ar ? `بين ${range}، ${weak} أخفض بـ ${v} dB على مدى عريض. إذا كان المايك على خط المنتصف فالسبب غالباً السماعة لا القاعة: افحص التويتر أو درايفر البوق، وزاوية التوجيه، وأي عائق أمامها، وتوصيل وحدة الترددات العالية. لا تعوّضه بالـ EQ.` : `Between ${range}, ${weak} is ${v} dB lower over a wide band. With the mic on the centre line this is most likely the speaker, not the room: check the tweeter or horn driver, the aim, anything blocking it and the HF wiring. Do not EQ it away.`);
    else if (g.zone === 'mid') out.push(ar ? `بين ${range}، ${weak} أخفض بـ ${v} dB: افحص الدرايفر المتوسط والكروس أوفر، أو سطحاً عاكساً قريباً من سماعة واحدة فقط.` : `Between ${range}, ${weak} is ${v} dB lower: check the mid driver and crossover, or a reflective surface close to one speaker only.`);
    else out.push(ar ? `بين ${range} يختلف الجهير بـ ${v} dB: غالباً من اختلاف بعد السماعتين عن الجدران والزوايا. عالجه بالأماكن، وهو ليس عطلاً.` : `Between ${range} the bass differs by ${v} dB: usually the two speakers sit at different distances from walls and corners. Fix it with placement; it is not a fault.`); });
  if (!r.lvlKnown) out.push(ar ? 'ملفات WAV المستوردة تكون غالباً مسوّاة المستوى، فلم يُقارن المستوى الكلي، بل شكل الاستجابة فقط.' : 'Imported WAV files are usually normalised, so the overall level was not compared, only the shape of the response.');
  if (!out.length || (out.length === 1 && !r.lvlKnown)) out.unshift(ar ? `${A} و${B} متناظرتان: لا يوجد فرق عريض أكبر من 3 dB${r.lvlKnown ? `، وفرق المستوى ${fx(Math.abs(r.lvl), 1)} dB` : ''}.` : `${A} and ${B} match: no wide difference above 3 dB${r.lvlKnown ? `, level difference ${fx(Math.abs(r.lvl), 1)} dB` : ''}.`);
  return out;
}
// polarity by cross-correlating the 300 Hz – 3 kHz snippets of the two sides: "inv" only when the negative peak clearly wins
function polCompare(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length < 16 || b.length < 16) return null;
  let pos = 0, neg = 0; const L = Math.min(a.length, b.length), lag = Math.floor(L / 3);
  for (let l = -lag; l <= lag; l++) { let r = 0; for (let i = 0; i < L; i++) { const j = i + l; if (j >= 0 && j < L) r += a[i] * b[j]; } if (r > pos) pos = r; if (-r > neg) neg = -r; }
  return neg >= 1.5 * pos ? 'inv' : pos >= 1.5 * neg ? 'ok' : null;
}
const symBadge = sev => `<span class="badge ${sev === 'bad' ? 'bad' : sev === 'warn' ? 'warn' : 'ok'}">${esc(t('sym_' + sev))}</span>`;
function drawSym(g, W, H, list) {
  g.direction = 'ltr'; const pad = { l: 46, r: 12, t: 14, b: 24 }, fr = [63, 16000], { x, y } = axes(g, W, H, pad, -12, 12, 6, 'dB', fr);
  g.fillStyle = 'rgba(60,199,184,.10)'; g.fillRect(pad.l, y(3), W - pad.l - pad.r, y(-3) - y(3));
  list.forEach(({ r, col }) => { g.strokeStyle = col; g.lineWidth = 2.2; g.beginPath(); let on = false;
    r.rel.forEach((v, i) => { if (v == null) { on = false; return; } const X = x(SYMF[i]), Y = y(Math.max(-12, Math.min(12, v))); on ? g.lineTo(X, Y) : g.moveTo(X, Y); on = true; }); g.stroke();
    g.fillStyle = 'rgba(255,107,107,.85)'; r.regions.filter(q => q.zone !== 'low').forEach(q => { g.fillRect(x(q.f1 / 2 ** (1 / 6)), H - pad.b - 5, x(q.f2 * 2 ** (1 / 6)) - x(q.f1 / 2 ** (1 / 6)), 5); }); });
}
// pairs of L-only and R-only measurements at the same position, in the Room page
function roomPairs(s) {
  const byPos = new Map(); (s.meas || []).forEach(m => { if (m.ch === 'L' || m.ch === 'R') { if (!byPos.has(m.label)) byPos.set(m.label, {}); byPos.get(m.label)[m.ch] = m; } });
  return [...byPos.entries()].filter(([, v]) => v.L && v.R).map(([pos, v]) => {
    const known = v.L.lvl != null && v.R.lvl != null && v.L.src !== 'wav' && v.R.src !== 'wav';
    const ab = m => toThird((m.thirdG || m.third).map(([f, d]) => [f, d + (known ? m.lvl : 0)]));
    return { pos, r: symCheck(ab(v.L), ab(v.R), polCompare(v.L.pol, v.R.pol), known), lvlKnown: known };
  }).filter(x => x.r);
}
/* diagnosis and score */
const seatSet = meas => { const a = meas.filter(m => !m.ch || m.ch === 'all'); return a.length >= 2 ? a : meas.filter(m => m.ch === 'L'); };
let DIAGC = { k: '', v: null };
function roomDiag(s) {
  const key = JSON.stringify(s) + S.lang + temp() + hum() + spaceOf(); if (DIAGC.k === key) return DIAGC.v;
  const v = roomDiag0(s); DIAGC = { k: key, v }; return v;
}
function roomDiag0(s) {
  const out = [], ar = S.lang === 'ar', P = roomPredict(s), sp = spaceOf(), c = C(), meas = s.meas || [], occ = s.occ || 'empty';
  // who: 'show' = can be done on show day (drapes, aim, placement); 'owner' = permanent work for the venue owner
  const add = (cat, sev, text, who) => out.push({ cat, sev, text, who });
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  const mT = k => { const i = OCT.indexOf(k), v = meas.filter(m => m.ch !== 'S').map(m => m.bands.find(b => b.f === k)).filter(Boolean).map(b => b.t30 ?? b.t20).filter(Number.isFinite);
    if (!v.length) return null; const T = mean(v); return occ === 'empty' && s.use !== 'studio' && i >= 0 ? toOccupied(T, i, P, s) : T; };
  const part = {}; let measured = 0;
  if (sp !== 'outdoor') {
    const tg = rtTarget(s.use, P.V), hasM = mT(500) != null && mT(1000) != null, Tm = hasM ? (mT(500) + mT(1000)) / 2 : P.Tmid;
    const src = hasM ? (ar ? (occ === 'empty' && s.use !== 'studio' ? 'مقيس والقاعة فارغة، محوَّل إلى قاعة مشغولة' : 'مقيس') : (occ === 'empty' && s.use !== 'studio' ? 'measured empty, converted to occupied' : 'measured')) : (ar ? 'محسوب' : 'predicted');
    if (hasM) { measured++; part.rtM = true; }
    const dev = Tm / tg.Tm;
    if (Tm > tg.tol[2][1]) { const Aneed = 0.161 * P.V / tg.Tm - 0.161 * P.V / Tm;
      add('treat', dev > 1.5 ? 'bad' : 'warn', ar ? `زمن الارتداد ${fx(Tm, 2)} ث (${src}) أطول من المستهدف ${fx(tg.Tm, 2)} ث. تحتاج القاعة حوالي ${fx(Aneed, 0)} م² امتصاص إضافي (≈ ${fx(Aneed / 0.9, 0)} م² من ألواح الامتصاص 50 مم). الـ EQ لا يقصّر الارتداد.`
        : `Reverberation ${fx(Tm, 2)} s (${src}) is longer than the ${fx(tg.Tm, 2)} s target. The room needs about ${fx(Aneed, 0)} m² of extra absorption (≈ ${fx(Aneed / 0.9, 0)} m² of 50 mm panels). EQ cannot shorten reverberation.`, 'owner');
      add('treat', 'info', ar ? 'ليوم العرض: ستائر ثقيلة على الجدران الجانبية والخلفية، وتوجيه السماعات نحو الجمهور بعيداً عن الجدران والسقف، وتقريب الصوت المباشر بسماعات مساعدة.' : 'For show day: heavy drapes on side and back walls, aim the speakers at the audience and away from walls and ceiling, and bring direct sound closer with fill speakers.', 'show'); }
    else if (Tm < tg.tol[2][0]) add('treat', 'warn', ar ? `القاعة جافة: ${fx(Tm, 2)} ث مقابل ${fx(tg.Tm, 2)} ث مستهدف. مناسب للكلام والـ PA، لكن الموسيقى الأكوستيكية ستبدو باهتة.` : `The room is dry: ${fx(Tm, 2)} s against a ${fx(tg.Tm, 2)} s target. Fine for speech and PA; acoustic music will sound thin.`, 'owner');
    else add('treat', 'ok', ar ? `زمن الارتداد ${fx(Tm, 2)} ث (${src}) ضمن المجال المناسب للاستخدام.` : `Reverberation ${fx(Tm, 2)} s (${src}) is within the range for this use.`);
    const lim = { music: 1000, speech: 5000, multi: 3000 }[s.use];
    if (lim && P.V > lim) add('treat', 'info', ar ? `حجم القاعة ${fx(P.V, 0)} م³ أكبر من مجال صيغ DIN 18041 (حتى ${lim} م³${s.use === 'multi' ? '؛ «متعددة الأغراض» استيفاء بين الكلام والموسيقى' : ''}): اعتبر المستهدف إرشادياً.` : `The room volume ${fx(P.V, 0)} m³ is above the range of the DIN 18041 formulas (up to ${lim} m³${s.use === 'multi' ? '; "multi-purpose" is an interpolation between speech and music' : ''}): treat the target as a guide.`);
    part.rt = Math.max(0, Math.min(100, 100 - 120 * Math.max(0, Math.abs(Math.log(dev)) - 0.1)));
    const T125 = mT(125) ?? P.bands[0].ey, br = T125 / Tm;
    if (T125 > tg.tol[0][1]) add('treat', 'warn', ar ? `الجهير يرتد أطول من الوسط (${fx(T125, 2)} ث عند 125 Hz، النسبة ${fx(br, 2)}). يحتاج مصائد جهير في الزوايا؛ الـ EQ يخفف الطاقة فقط ولا يقصّر الارتداد.` : `Bass rings longer than the mids (${fx(T125, 2)} s at 125 Hz, ratio ${fx(br, 2)}). Corner bass traps are needed; EQ only lowers the energy, not the decay.`, 'owner');
    // room-mode diagnostics only where modes matter: small rooms (≤ 300 m³) with a high Schroeder frequency
    if (P.V <= 300) {
      const fmax = Math.min(300, Math.max(150, P.fsch * 1.5)), mi = modeIssues(roomModes(P.L, P.W, P.H, fmax), P.fsch, fmax);
      mi.coinc.slice(0, 3).forEach(([a, b]) => add('place', 'warn', ar ? `نمطان رنينيان محوريان متطابقان قرب ${fx((a.f + b.f) / 2, 0)} Hz (${a.n.join(',')} و${b.n.join(',')}): يتراكم الجهير هنا. غيّر مكان الساب أو المستمع، ثم قلّل القمة بـ EQ إن بقيت ثابتة في كل المقاعد.` : `Two axial modes coincide near ${fx((a.f + b.f) / 2, 0)} Hz (${a.n.join(',')} and ${b.n.join(',')}): bass piles up there. Move the sub or the seats, then cut the peak with EQ only if it is the same at every seat.`, 'show'));
      if (mi.bonello.length) add('treat', 'warn', ar ? `توزيع الأنماط الرنينية للغرفة غير منتظم (معيار Bonello) عند ${mi.bonello.map(f => fx(f, 0)).join('، ')} Hz: نسب الأبعاد غير مثالية.` : `Uneven room-mode spacing (Bonello criterion) at ${mi.bonello.map(f => fx(f, 0)).join(', ')} Hz: the room proportions are not ideal.`, 'owner');
      part.modes = Math.max(0, 100 - 15 * mi.coinc.length - 8 * mi.bonello.length - Math.max(0, br - 1.2) * 80);
    } else part.modes = Math.max(0, 100 - Math.max(0, br - 1.2) * 80);
    const pl = planCalc(s, P), sdB = pl.bassSD;
    if (Number.isFinite(sdB)) { if (sdB > 4) add('place', sdB > 6 ? 'bad' : 'warn', ar ? `الجهير (40–120 Hz) يختلف بين المقاعد بانحراف ${fx(sdB, 1)} dB (تقدير). هذا لا يصلحه الـ EQ: جرّب مكاناً آخر للساب، أو ساباً ثانياً في الجهة المقابلة.` : `Bass (40–120 Hz) varies between seats by ${fx(sdB, 1)} dB SD (estimate). EQ cannot fix this: try another sub position, or a second sub on the opposite side.`, 'show');
      part.seatsP = Math.max(0, Math.min(100, 100 - 12 * Math.max(0, sdB - 2))); }
    pl.sbir.forEach(x => add('place', 'warn', ar ? `${x.spk} على بعد ${fx(x.d, 2)} م من ${x.wallAr}، فيكون الإلغاء قرب ${fx(x.f, 0)} Hz (تداخل الحدود SBIR). قرّبها لأقل من ${fx(c / 4 / 300, 2)} م أو أبعدها لأكثر من ${fx(c / 4 / 50, 1)} م. لا يُملأ هذا الإلغاء بالـ EQ.` : `${x.spk} is ${fx(x.d, 2)} m from the ${x.wall}, so the cancellation falls near ${fx(x.f, 0)} Hz (boundary interference, SBIR). Move it closer than ${fx(c / 4 / 300, 2)} m or further than ${fx(c / 4 / 50, 1)} m. Do not boost this dip with EQ.`, 'show'));
    if (pl.beyond > 0.5) add('place', 'warn', ar ? `${fx(pl.beyond * 100, 0)}% من المقاعد أبعد من المسافة الحرجة (${fx(P.dc, 1)} م): الصوت المرتد يغلب المباشر. استخدم سماعات أكثر توجيهاً أو سماعات تأخير.` : `${fx(pl.beyond * 100, 0)}% of the seats are beyond the critical distance (${fx(P.dc, 1)} m): reverberant sound dominates. Use more directional speakers or delay fills.`, 'show');
  } else {
    const far = Math.max(10, +s.far || 60), loss = airDb(8000, temp(), hum()) * far - airDb(1000, temp(), hum()) * far;
    add('eq', loss > 3 ? 'warn' : 'ok', ar ? `على بعد ${fx(far, 0)} م يمتص الهواء ${fx(loss, 1)} dB إضافية عند 8 kHz مقارنة بـ 1 kHz. عوّضها برفع عريض (high shelf) على سماعات التأخير البعيدة فقط، لا على النظام كله.` : `At ${fx(far, 0)} m the air removes ${fx(loss, 1)} dB more at 8 kHz than at 1 kHz. Compensate with a broad high shelf on the far delay speakers only, not on the whole system.`);
  }
  if (meas.length) {
    // clarity from band values, not broadband (low frequencies would dominate): C50 over 500 Hz – 4 kHz, C80 over 500 Hz – 1 kHz
    const bandMean = (m, k, fs) => { const v = m.bands.filter(b => fs.includes(b.f)).map(b => b[k]).filter(Number.isFinite); return v.length ? mean(v) : null; };
    const full = meas.filter(m => m.ch !== 'S'), c50 = full.map(m => bandMean(m, 'c50', [500, 1000, 2000, 4000])).filter(Number.isFinite), c80 = full.map(m => bandMean(m, 'c80', [500, 1000])).filter(Number.isFinite);
    if (c50.length) { const v = mean(c50), speech = s.use === 'speech' || s.use === 'multi'; measured++;
      if (speech && v < 0) add('treat', v < -3 ? 'bad' : 'warn', ar ? `وضوح الكلام منخفض: C50 = ${fx(v, 1)} dB (متوسط 500 Hz–4 kHz، الهدف ≥ 0). قلّل الارتداد أو قرّب الصوت المباشر من الجمهور.` : `Speech clarity is low: C50 = ${fx(v, 1)} dB (500 Hz–4 kHz mean, aim ≥ 0). Reduce reverberation or bring direct sound closer to the audience.`, 'show');
      part.clar = Math.max(0, Math.min(100, speech ? 70 + 10 * v : 70 + 10 * (mean(c80) + 1))); }
    { const sp = Math.max(30, Math.min(110, +s.stiSp || 60)), nz = Math.max(0, Math.min(100, +s.stiNz || 0)), th = +s.stiTh || (s.use === 'speech' ? 0.6 : 0.5);
      const sv = full.map(m => stiCalc(OCTM.map(f => (m.bands.find(b => b.f === f) || {}).mtf), sp, nz)).filter(Boolean).map(r => r.sti);
      if (sv.length && (s.use === 'speech' || s.use === 'multi')) { const lo = Math.min(...sv), mn = mean(sv);
        if (lo < th) add('treat', mn < th ? 'bad' : 'warn', ar ? `مؤشر نقل الكلام STI أقل من الحد (${fx(th, 2)}): المتوسط ${fx(mn, 2)} والأدنى ${fx(lo, 2)}، بمستوى كلام ${fx(sp, 0)} dBA وضجيج ${fx(nz, 0)} dBA. إن كان الضجيج هو السبب فخفّضه أو ارفع مستوى الكلام؛ وإن كان الارتداد فعالج القاعة أو استخدم سماعات أكثر توجيهاً وأقرب إلى الجمهور.` : `Speech transmission index is below the limit (${fx(th, 2)}): mean ${fx(mn, 2)}, lowest ${fx(lo, 2)}, at ${fx(sp, 0)} dBA speech and ${fx(nz, 0)} dBA noise. If noise is the cause, lower it or raise the speech level; if reverberation is, treat the room or use more directional loudspeakers closer to the audience.`, 'show'); } }
    const ech = full.flatMap(m => m.echoes.map(e => ({ ...e, lab: m.label }))).filter(e => e.ms > 50);
    ech.slice(0, 3).forEach(e => add('treat', 'warn', ar ? `انعكاس متأخر قوي عند ${fx(e.ms, 0)} ms (${fx(e.db, 1)} dB) في «${e.lab}»: المسار المنعكس أطول بـ ${fx(e.ms / 1000 * c, 1)} م من المباشر. ارسم المسار من السماعة إلى سطح عاكس ثم إلى المقعد، وعالج ذلك السطح أو غيّر توجيه السماعة.` : `Strong late reflection at ${fx(e.ms, 0)} ms (${fx(e.db, 1)} dB) at "${e.lab}": the reflected path is ${fx(e.ms / 1000 * c, 1)} m longer than the direct one. Trace the path speaker → reflecting surface → seat, then treat that surface or re-aim the speaker.`, 'show'));
    const seatM = seatSet(meas);
    if (seatM.length >= 2) { measured++;
      const fs3 = seatM[0].third.map(x => x[0]), rows = fs3.map((f, i) => { const v = seatM.map(m => (m.third[i] || [0, NaN])[1]).filter(Number.isFinite); const mu = mean(v); return { f, mu, sd: Math.sqrt(mean(v.map(x => (x - mu) ** 2))) }; });
      const mid = rows.filter(r => r.f >= 125 && r.f <= 8000), sdMid = mean(mid.map(r => r.sd));
      part.seatsM = Math.max(0, Math.min(100, 100 - 15 * Math.max(0, sdMid - 1.5)));
      const trend = f => { const near = rows.filter(r => r.f >= f / 2 && r.f <= f * 2); return mean(near.map(r => r.mu)); };
      mid.forEach(r => { const d = r.mu - trend(r.f);
        if (Math.abs(d) > 3 && r.sd < 2.5) add('eq', 'warn', ar ? `${d > 0 ? 'قمة' : 'انخفاض'} ${fx(Math.abs(d), 1)} dB عند ${fx(r.f, 0)} Hz متشابه في كل المقاعد (انحراف ${fx(r.sd, 1)} dB): ${d > 0 ? 'صحّحه بـ EQ للنظام.' : 'رفع خفيف وعريض فقط إن لزم.'}` : `${d > 0 ? 'Peak' : 'Dip'} of ${fx(Math.abs(d), 1)} dB at ${fx(r.f, 0)} Hz, the same at every seat (SD ${fx(r.sd, 1)} dB): ${d > 0 ? 'correct it with system EQ.' : 'a small broad boost only, if needed.'}`);
        else if (Math.abs(d) > 3 && r.sd > 4) add('place', 'warn', ar ? `عند ${fx(r.f, 0)} Hz يختلف الصوت كثيراً بين المقاعد (انحراف ${fx(r.sd, 1)} dB): لا تصححه بالـ EQ، فالتصحيح يفيد مقعداً ويضر آخر.` : `At ${fx(r.f, 0)} Hz the sound differs a lot between seats (SD ${fx(r.sd, 1)} dB): do not EQ it, the fix helps one seat and hurts another.`, 'show'); });
    } else add('place', 'info', ar ? 'قِس موقعين على الأقل حتى يميّز ميزان بين ما يصلحه الـ EQ وما يختلف من مقعد لآخر.' : 'Measure at least two positions so Meezan can tell what EQ can fix from what changes seat to seat.');
    const low = full.filter(m => m.bb && m.bb.inr < 35); if (low.length) add('sys', 'info', ar ? `مدى التلاشي منخفض في ${low.length} قياس (أقل من 35 dB): لم تُحسب قيم T20/T30 التي لا يسمح بها المدى. استخدم مستوى أعلى أو قياساً أطول أو مكاناً أهدأ.` : `Low decay range in ${low.length} measurement(s) (under 35 dB): T20/T30 values the range cannot support were left out. Use a higher level, a longer measurement or a quieter moment.`);
  }
  const pairs = roomPairs(s);
  pairs.forEach(p => { const tx = symText(p.r, `L (${p.pos})`, `R (${p.pos})`); tx.forEach((txt, i) => out.some(o => o.text === txt) ? 0 : add('sys', !p.r.lvlKnown && i === tx.length - 1 ? 'info' : p.r.sev === 'ok' ? 'ok' : p.r.sev, txt)); });
  const W8 = { rt: 30, modes: 20, seats: 25, clar: 25 }, comp = { rt: part.rt, modes: part.modes, seats: part.seatsM ?? part.seatsP, clar: part.clar };
  let sw = 0, sv = 0; for (const k in W8) if (Number.isFinite(comp[k])) { sw += W8[k]; sv += W8[k] * comp[k]; }
  const order = { bad: 0, warn: 1, info: 2, ok: 3 }; out.sort((a, b) => order[a.sev] - order[b.sev]);
  let score = sw ? Math.round(sv / sw) : null, cap = null;
  if (score != null && pairs.some(p => p.r.sev === 'bad')) cap = 50; else if (score != null && pairs.some(p => p.r.sev === 'warn')) cap = 70;
  if (cap != null && score > cap) score = cap; else cap = null;
  const basis = !measured ? 'pred' : part.rtM && part.seatsM != null && part.clar != null ? 'meas' : 'mix';   // modes are always predicted from the dimensions
  return { items: out, score, cap, comp, P, pairs, basis };
}
function planCalc(s, P) {
  const pl = s.plan, c = C(), outd = spaceOf() === 'outdoor';
  const clamp = o => ({ ...o, x: Math.max(0.1, Math.min(P.W - 0.1, +o.x || 0)), y: Math.max(0.1, Math.min(P.L - 0.1, +o.y || 0)) });   // keep everything inside the room
  const spk = pl.spk.map(clamp), mains = spk.filter(x => x.k !== 'S'), subs = spk.filter(x => x.k === 'S');
  const d3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z ?? 1.2) - (b.z ?? 1.2));
  const freqs = []; for (let f = 25; f <= 200; f *= 2 ** (1 / 24)) freqs.push(f);
  const modes = outd ? [] : roomModes(P.L, P.W, P.H, 250), Tlow = P.bands[0].ey;
  const seats = pl.seats.map(clamp).map((q, i) => { const r = { ...q, z: 1.2 }, ds = mains.map(m => d3(m, r));
    const L = mains.find(m => m.k === 'L'), R = mains.find(m => m.k === 'R');
    const lr = L && R ? (d3(L, r) - d3(R, r)) / c * 1000 : null;
    let bass = null;
    if (subs.length) { const re = new Float64Array(freqs.length), im = new Float64Array(freqs.length);
      subs.forEach(sb => { const h = outd ? (() => { const d = Math.max(0.3, d3({ ...sb, z: sb.z ?? 0.4 }, r)), o = { re: new Float64Array(freqs.length), im: new Float64Array(freqs.length) }; freqs.forEach((f, k) => { const kk = 2 * Math.PI * f / c; o.re[k] = Math.cos(-kk * d) / d; o.im[k] = Math.sin(-kk * d) / d; }); return o; })()
          : modalAt(P, modes, { x: sb.x, y: sb.y, z: sb.z ?? 0.4 }, r, freqs, Tlow);
        const dl = (+sb.dly || 0) / 1000, sg = sb.pol === -1 ? -1 : 1;
        for (let k = 0; k < freqs.length; k++) { const w = -2 * Math.PI * freqs[k] * dl, cr = sg * Math.cos(w), ci = sg * Math.sin(w); re[k] += h.re[k] * cr - h.im[k] * ci; im[k] += h.re[k] * ci + h.im[k] * cr; } });
      const raw = Array.from(re, (v, k) => 10 * Math.log10(v * v + im[k] * im[k] + 1e-60));
      bass = raw.map((_, k) => { let a = 0, n = 0; for (let j = Math.max(0, k - 2); j <= Math.min(raw.length - 1, k + 2); j++) { a += 10 ** (raw[j] / 10); n++; } return 10 * Math.log10(a / n); }); }
    return { i, name: q.name || `${i + 1}`, dmin: ds.length ? Math.min(...ds) : NaN, dmean: ds.length ? ds.reduce((a, b) => a + b, 0) / ds.length : NaN, lr, bass }; });
  const best = Math.min(...seats.map(q => q.dmean));
  seats.forEach(q => q.lvl = 20 * Math.log10(best / q.dmean));
  let bassSD = NaN;
  if (subs.length && seats.length >= 2) { const idx = freqs.map((f, i) => f >= 40 && f <= 120 ? i : -1).filter(i => i >= 0), allM = seats.map(q => idx.reduce((a, i) => a + q.bass[i], 0) / idx.length), g = allM.reduce((a, b) => a + b, 0) / allM.length;
    seats.forEach((q, k) => { q.bassOff = allM[k] - g; q.bass = q.bass.map(v => v - g); });
    let acc = 0, n = 0; idx.forEach(i => { const v = seats.map(q => q.bass[i]), mu = v.reduce((a, b) => a + b, 0) / v.length; acc += v.reduce((a, x) => a + (x - mu) ** 2, 0) / v.length; n++; }); bassSD = Math.sqrt(acc / n); }
  else if (subs.length && seats.length) { const g = seats[0].bass.reduce((a, b) => a + b, 0) / seats[0].bass.length; seats[0].bass = seats[0].bass.map(v => v - g); }
  const sbir = [];
  if (!outd) spk.forEach(x => { const walls = [['front', 'الجدار الأمامي', x.y], ['side', 'الجدار الجانبي', Math.min(x.x, P.W - x.x)]];
    walls.forEach(([w, wa, d]) => { const f = c / (4 * Math.max(0.05, d)); if (f >= 50 && f <= (x.k === 'S' ? 120 : 300) && d >= 0.3) sbir.push({ spk: spkName(x.k), wall: w === 'front' ? 'front wall' : 'side wall', wallAr: wa, d, f }); }); });
  return { seats, freqs, bassSD, sbir, beyond: seats.length && !outd ? seats.filter(q => q.dmin > P.dc).length / seats.length : 0 };
}
const spkName = k => k === 'S' ? (S.lang === 'ar' ? 'الساب' : 'Sub') : (S.lang === 'ar' ? { L: 'السماعة اليسرى', R: 'السماعة اليمنى' } : { L: 'Left speaker', R: 'Right speaker' })[k];

V.room = {
  def: { tab: 'data', use: 'multi', stiSp: 60, stiNz: 35, stiTh: 0, L: 23, W: 14.5, H: 6.8, Q: 10, seats: 'empty', seatArea: 180, far: 60,
    mat: { floor: 'woodFloor', ceiling: 'gypsum', front: 'woodPanel', back: 'plaster', sides: 'plaster' },
    extras: [{ mat: 'curtain', area: 40, on: 'sides' }],
    plan: { spk: [{ k: 'L', x: 2.5, y: 1.2, z: 3 }, { k: 'R', x: 12, y: 1.2, z: 3 }, { k: 'S', x: 7.25, y: 0.8, z: 0.4 }],
            seats: [{ x: 7.25, y: 7, name: 'A' }, { x: 4, y: 12, name: 'B' }, { x: 10.5, y: 16, name: 'C' }, { x: 7.25, y: 20.5, name: 'D' }] },
    meas: [], sel: 0, band: 1000 },
  html() {
    const s = st('room', this.def); s.meas = (Array.isArray(s.meas) ? s.meas : []).filter(m => m && m.bb && Array.isArray(m.bands) && Array.isArray(m.third) && Array.isArray(m.etc));
    const sp = spaceOf(), D = roomDiag(s), P = D.P;
    const tabs = [['data', sp === 'outdoor' ? t('rmAir') : t('rmData')], ['plan', t('rmPlan')], ['v3d', t('rm3d')], ['meas', t('rmMeas')], ['diag', t('rmDiag')]];
    const sc = D.score, scCls = sc == null ? '' : sc >= 80 ? 'ok' : sc >= 60 ? 'warn' : 'bad';
    const head = `<div class="card rmhead"><div class="rmscore ${scCls}">${gaugeSvg(sc)}<b>${sc == null ? '—' : sc}</b><span>${esc(t('rmScore'))}</span><small>${esc(t('basis_' + D.basis))}</small></div>
      <div class="grid g3" style="flex:1">${sp !== 'outdoor' ? stat(t('rmVol'), fx(P.V, 0) + ' m³') + stat(t('rmRT'), fx(P.Tmid, 2) + ' s') + stat(t('rmSch'), fx(P.fsch, 0) + ' Hz')
        : stat(t('speed'), fx(C(), 1) + ' m/s') + stat(t('temp'), fx(temp(), 0) + ' °C') + stat(t('hum'), fx(hum(), 0) + ' %')}</div>
      <div class="rmcats">${D.items.some(x => x.cat === 'sys' && x.sev !== 'ok') ? `<span class="cat sys">${esc(t('cat_sys'))} <b>${D.items.filter(x => x.cat === 'sys' && x.sev !== 'ok').length}</b></span>` : ''}${['eq', 'place', 'treat'].map(k => `<span class="cat ${k}">${esc(t('cat_' + k))} <b>${D.items.filter(x => x.cat === k && (x.sev === 'warn' || x.sev === 'bad')).length}</b></span>`).join('')}</div></div>`;
    return `<h1>${esc(t('rmTitle'))}</h1><p class="lead">${esc(t('rmLead'))}</p>${head}
      <div class="row noprint" style="margin:14px 0">${seg('tab', s.tab, tabs)}</div>
      ${this['t_' + s.tab](s, D, P, sp)}`;
  },

  t_data(s, D, P, sp) {
    if (sp === 'outdoor') {
      const ds = [25, 50, 100, 150, 200];
      return `<div class="split"><div class="card"><h2>${esc(t('rmAirTitle'))}</h2><div class="scroll"><table><thead><tr><th>${esc(t('rmDist'))}</th>${OCTM.concat([16000]).map(f => `<th class="n">${fLab(f)}</th>`).join('')}</tr></thead><tbody>
        ${ds.map(d => `<tr><td class="n">${d} m</td>${OCTM.concat([16000]).map(f => { const v = airDb(f, temp(), hum()) * d; return `<td class="n ${v > 6 ? 'bad' : v > 3 ? 'warn' : ''}">${v < 0.05 ? '0.0' : '−' + fx(v, 1)}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>
        <p class="note">${esc(t('rmAirNote'))}</p></div>
        <div class="card"><h2>${esc(t('rmFar'))}</h2>${field('far', t('rmFarD'), s.far, { min: 10 })}<p class="note">${esc(t('rmOutNote'))}</p></div></div>
        ${theory(S.lang === 'ar' ? 'يمتص الهواء الترددات العالية أكثر كلما زادت المسافة، ويتغير ذلك مع الحرارة والرطوبة (ISO 9613-1). في الهواء الجاف يزداد الامتصاص عند 4–8 kHz بشكل واضح. الحرارة تغيّر سرعة الصوت أيضاً، فتتغير أزمنة التأخير بين المسرح وأبراج التأخير خلال اليوم.' : 'Air absorbs high frequencies more with distance, and the amount changes with temperature and humidity (ISO 9613-1). Dry air absorbs much more at 4–8 kHz. Temperature also changes the speed of sound, so delay times between the stage and delay towers drift during the day.')}`;
    }
    const tg = rtTarget(s.use, P.V), matOpts = Object.keys(MAT).map(k => [k, t('mat_' + k)]), surfOpts = SURF.map(k => [k, t('srf_' + k)]);
    return `<div class="split"><div class="grid" style="gap:16px">
      <div class="fig short" id="rtFig" style="min-height:280px"><div class="legend" style="top:8px;bottom:auto"><span style="color:var(--accent)">■ ${esc(t('rmPred'))}</span> · <span style="color:var(--warn)">● ${esc(t('rmMeasd'))}</span> · <span style="color:var(--muted)">▒ ${esc(t('rmTarget'))}</span></div></div>
      <div class="fig short" id="modeFig" style="min-height:220px"><div class="legend" style="top:8px;bottom:auto"><span style="color:var(--warn)">▮ ${esc(t('ax'))}</span> · <span style="color:var(--accent)">▮ ${esc(t('tang'))}</span> · <span style="color:var(--muted)">▮ ${esc(t('obl'))}</span> · ${esc(t('rmModesLeg'))}</div></div>
      <div class="card"><h2>${esc(t('rmSurf'))}</h2><table class="stack"><thead><tr><th>${esc(t('rmSurface'))}</th><th class="n">${esc(t('rmArea'))}</th><th>${esc(t('rmMat'))}</th></tr></thead><tbody>
        ${SURF.map(k => `<tr><td>${esc(t('srf_' + k))}</td><td class="n">${fx({ floor: P.L * P.W, ceiling: P.L * P.W, front: P.W * P.H, back: P.W * P.H, sides: 2 * P.L * P.H }[k], 0)} m²</td><td>${field('mat_' + k, '', s.mat[k], { opts: matOpts })}</td></tr>`).join('')}</tbody></table>
        <h2 style="margin-top:12px">${esc(t('rmExtras'))}</h2>
        ${s.extras.map((x, i) => `<div class="grid g3" style="align-items:end"><div class="f"><label>${esc(t('rmMat'))}</label><select data-x="${i}" data-f="mat">${matOpts.map(([v, l]) => `<option value="${v}"${v === x.mat ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
          <div class="f"><label>${esc(t('rmArea'))} (m²)</label><input data-x="${i}" data-f="area" type="number" step="any" value="${fx(+x.area || 0, 1)}"></div>
          <div class="f"><label>${esc(t('rmOn'))}</label><div class="row" style="flex-wrap:nowrap"><select data-x="${i}" data-f="on">${surfOpts.map(([v, l]) => `<option value="${v}"${v === x.on ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select><button class="ghost" data-xrm="${i}" aria-label="${esc(t('remove'))}">✕</button></div></div></div>`).join('')}
        <button class="ghost" id="xAdd">+ ${esc(t('rmAddTreat'))}</button></div></div>
      <div class="grid" style="gap:16px"><div class="card"><h2>${esc(t('rmDims'))}</h2>
        <label>${esc(t('rmUse'))}</label>${seg('use', s.use, [['speech', t('use_speech')], ['multi', t('use_multi')], ['music', t('use_music')], ['studio', t('use_studio')]])}<div style="height:12px"></div>
        <div class="grid g3">${field('L', t('rmL'), s.L, { min: 2 })}${field('W', t('rmW'), s.W, { min: 2 })}${field('H', t('rmH'), s.H, { min: 2 })}</div>
        <div class="grid g2">${field('seats', t('rmSeats'), s.seats, { opts: [['none', t('st_none')], ['empty', t('st_empty')], ['full', t('st_full')], ['hard', t('st_hard')]] })}${field('seatArea', t('rmSeatA'), s.seatArea, { min: 0 })}</div>
        ${field('Q', t('rmQ'), s.Q, { min: 1 })}</div>
        <div class="card"><h2>${esc(t('rmPredTitle'))}</h2><table><thead><tr><th>Hz</th><th class="n">Sabine</th><th class="n">Eyring</th><th class="n">${esc(t('rmTarget'))}</th></tr></thead><tbody>
          ${P.bands.map((b, i) => { const [lo, hi] = tg.tol[i], cl = b.ey > hi ? 'bad' : b.ey < lo ? 'warn' : 'ok'; return `<tr><td class="n">${fLab(b.f)}</td><td class="n">${fx(b.sab, 2)}</td><td class="n ${cl}"><b>${fx(b.ey, 2)}</b></td><td class="n">${fx(lo, 2)}–${fx(hi, 2)}</td></tr>`; }).join('')}</tbody></table>
          <div class="grid g2" style="margin-top:12px">${stat(t('rmDc'), fx(P.dc, 1) + ' m')}${stat(t('rmBR'), fx(P.bassRatio, 2))}</div>
          <p class="note">${esc(t('rmPredNote'))}</p></div></div></div>
      ${theory(S.lang === 'ar' ? 'سابين: T = 0.161·V/A. آيرنغ أدق في القاعات كثيرة الامتصاص: T = 0.161·V/(−S·ln(1−ᾱ) + 4mV)، حيث 4mV امتصاص الهواء. الهدف من DIN 18041 للقاعات المشغولة (موسيقى 0.45·log V + 0.07، كلام 0.37·log V − 0.14) ومن EBU Tech 3276 للاستوديو (0.25·(V/100)^⅓). تردد Schroeder = 2000·√(T/V): تحته تسيطر رنينات الغرفة وفوقه تسيطر السماعة. المسافة الحرجة = 0.057·√(Q·V/T): بعدها يصبح الصوت المرتد أقوى من المباشر.' : 'Sabine: T = 0.161·V/A. Eyring is more accurate in absorbent rooms: T = 0.161·V/(−S·ln(1−ᾱ) + 4mV), where 4mV is air absorption. Targets from DIN 18041 for occupied rooms (music 0.45·log V + 0.07, speech 0.37·log V − 0.14) and EBU Tech 3276 for studios (0.25·(V/100)^⅓). Schroeder frequency = 2000·√(T/V): below it room modes dominate, above it the speaker does. Critical distance = 0.057·√(Q·V/T): beyond it reverberant sound is louder than direct sound.')}`;
  },

  t_v3d(s, D, P, sp) {
    const ok = window.M3D && M3D.ok, ly = s.layer || 'cov', outd = sp === 'outdoor';
    const modes = outd ? [] : roomModes(P.L, P.W, P.H, Math.min(200, Math.max(80, P.fsch * 1.5))).slice(0, 24);
    const layers = [['cov', t('ly_cov')], ['bass', t('ly_bass')], ...(outd ? [] : [['mode', t('ly_mode')]]), ['none', t('ly_none')]];
    return `<div class="split"><div class="grid" style="gap:12px"><div class="fig v3d" id="r3d" style="min-height:480px">${ok ? '' : `<p class="note" style="padding:20px">${esc(t('no3d'))}</p>`}<div class="legend">${esc(t('v3dHint'))}</div></div>
      ${ly !== 'none' ? `<div class="card" style="padding:12px 16px"><div class="cbarH ${ly === 'mode' ? 'signed' : ''}"><i></i></div><div class="row" style="justify-content:space-between"><span class="num">${ly === 'mode' ? '−' : ly === 'cov' ? '−24 dB' : '−15 dB'}</span><span>${esc(t('lyl_' + ly))}</span><span class="num">${ly === 'mode' ? '+' : ly === 'cov' ? '0 dB' : '+9 dB'}</span></div></div>` : ''}</div>
      <div class="grid" style="gap:16px"><div class="card"><h2>${esc(t('rm3dLayer'))}</h2>${seg('layer', ly, layers)}<div style="height:12px"></div>
        ${ly === 'cov' ? `<label>${esc(t('spBand'))}</label>${seg('cband', String(s.cband || 2000), [500, 1000, 2000, 4000, 8000].map(f => [String(f), fLab(f)]))}` : ''}
        ${ly === 'bass' ? `<label for="bassF">${esc(t('rmBassF'))}: <b class="num" id="bassFv">${s.bassF || 63} Hz</b></label><input id="bassF" type="range" min="25" max="160" step="1" value="${s.bassF || 63}" style="width:100%">` : ''}
        ${ly === 'mode' ? `<div class="f"><label for="modeSel">${esc(t('ly_mode'))}</label><select id="modeSel">${modes.map((m, i) => `<option value="${i}"${i === (s.modeI || 0) ? ' selected' : ''}>${fx(m.f, 1)} Hz · (${m.n.join(',')}) · ${esc(t(['', 'ax', 'tang', 'obl'][m.type]))}</option>`).join('')}</select></div>` : ''}
        <p class="note">${esc(t('lyd_' + ly))}</p></div>
        <div class="card"><h2>${esc(t('rmSpk'))}</h2><p class="note" style="margin-top:0">${esc(t('rm3dSpkNote'))}</p><a href="#spk">${esc(t('navSpk'))}</a></div></div></div>`;
  },
  t_plan(s, D, P) {
    const pl = planCalc(s, P);
    return `<div class="split"><div class="grid" style="gap:16px"><div class="fig" id="planFig" style="min-height:440px;touch-action:none;cursor:grab"><div class="legend">${esc(t('rmPlanLeg'))}</div></div>
      <div class="fig short" id="bassFig" style="min-height:240px"><div class="legend" style="top:8px;bottom:auto">${esc(t('rmBassLeg'))}</div></div></div>
      <div class="grid" style="gap:16px"><div class="card"><h2>${esc(t('rmSeatTbl'))}</h2><div class="scroll"><table class="tight"><thead><tr><th>${esc(t('rmSeat'))}</th><th class="n">${esc(t('rmDistS'))}</th><th class="n">L−R</th><th class="n">${esc(t('rmLvl'))}</th><th class="n">${esc(t('rmBass'))}</th></tr></thead><tbody id="seatRows">${this.seatRows(pl, P)}</tbody></table></div>
        <button class="ghost" id="seatAdd" style="margin-top:10px"${s.plan.seats.length >= 8 ? ' disabled' : ''}>+ ${esc(t('rmAddSeat'))}</button><p class="note">${esc(t('rmPlanNote'))}</p></div>
        <div class="card"><h2>${esc(t('rmSpk'))}</h2>${s.plan.spk.map((x, i) => `<div class="grid g3"><div class="f"><label>${esc(spkName(x.k))} · x (m)</label><input data-sp="${i}" data-f="x" type="number" step="0.1" value="${fx(x.x, 2)}"></div>
          <div class="f"><label>y (m)</label><input data-sp="${i}" data-f="y" type="number" step="0.1" value="${fx(x.y, 2)}"></div><div class="f"><label>${esc(t('rmHgt'))}</label><div class="row" style="flex-wrap:nowrap"><input data-sp="${i}" data-f="z" type="number" step="0.1" value="${fx(x.z, 2)}">${x.k === 'S' && s.plan.spk.filter(o => o.k === 'S').length > 1 ? `<button class="ghost" data-sprm="${i}" aria-label="${esc(t('remove'))}">✕</button>` : ''}</div></div></div>
          <div class="grid g3" style="margin:-4px 0 12px"><div class="f"><label>${esc(t('spType'))}</label><select data-spt="${i}">${Object.keys(SPK).filter(k => (x.k === 'S') === (SPK[k].kind !== 'horn')).map(k => `<option value="${k}"${k === (x.type || (x.k === 'S' ? 'sub' : 'pt90x60')) ? ' selected' : ''}>${esc(t('spk_' + k))}</option>`).join('')}</select></div>
          ${x.k === 'S' ? `<div class="f"><label>${esc(t('alDelay'))}</label><input data-sp="${i}" data-f="dly" type="number" step="0.1" value="${fx(+x.dly || 0, 2)}"></div><div class="f"><label>${esc(t('polarity'))}</label><select data-spp="${i}"><option value="1"${x.pol !== -1 ? ' selected' : ''}>${esc(t('normal'))}</option><option value="-1"${x.pol === -1 ? ' selected' : ''}>${esc(t('inverted'))}</option></select></div>` : ''}</div>`).join('')}
        <button class="ghost" id="subAdd"${s.plan.spk.filter(o => o.k === 'S').length >= 4 ? ' disabled' : ''}>+ ${esc(t('rmAddSub'))}</button><p class="note">${esc(t('rmSubNote'))}</p></div></div></div>
      ${theory(S.lang === 'ar' ? 'المحور x عبر عرض القاعة، والمحور y من الجدار الأمامي نحو الخلف. الجهير في كل مقعد محسوب من مجموع رنينات الغرفة (كل ساب يُجمع بطوره) مع تخميد من زمن الارتداد عند 125 Hz، وهو تقدير للمقارنة بين المقاعد وليس قياساً. الفرق L−R أكبر من 1 ms ينقل الصورة نحو السماعة الأقرب. إلغاء الحدود (SBIR) يحدث عند c/(4d) حيث d بعد السماعة عن الجدار.' : 'x runs across the width, y from the front wall to the back. Bass at each seat comes from a modal sum of the room modes (every sub added with its phase), damped by the 125 Hz reverberation time: an estimate for comparing seats, not a measurement. An L−R difference above 1 ms pulls the image toward the nearer speaker. Boundary cancellation (SBIR) falls at c/(4d), where d is the speaker distance to the wall.')}`;
  },
  seatRows(pl, P) {
    return pl.seats.map(q => `<tr><td><div class="row" style="flex-wrap:nowrap;gap:6px"><button class="ghost" data-srm="${q.i}" aria-label="${esc(t('remove'))}" style="min-height:30px;padding:2px 8px">✕</button><b>${esc(q.name)}</b></div></td><td class="n ${q.dmin > P.dc ? 'warn' : ''}">${q.dmin > P.dc ? '! ' : ''}${fx(q.dmin, 1)}</td><td class="n ${q.lr != null && Math.abs(q.lr) > 1 ? 'warn' : ''}">${q.lr == null ? '—' : fx(q.lr, 1) + ' ms'}</td>
      <td class="n">${fx(q.lvl, 1)} dB</td><td class="n ${Math.abs(q.bassOff || 0) > 4 ? 'warn' : ''}">${q.bassOff == null ? '—' : (q.bassOff > 0 ? '+' : '') + fx(q.bassOff, 1) + ' dB'}</td></tr>`).join('');
  },

  stiCard(s) {
    const sp = Math.max(30, Math.min(110, +s.stiSp || 60)), nz = Math.max(0, Math.min(100, +s.stiNz || 0)), th = +s.stiTh || (s.use === 'speech' ? 0.6 : 0.5);
    const P = roomPredict(s), Tb = OCTM.map(f => (P.bands.find(b => b.f === f) || P.bands[P.bands.length - 1]).ey), pr = stiCalc(Tb.map(stiMtfT), sp, nz);
    const rows = (s.meas || []).filter(m => m.ch !== 'S').map(m => { const mt = OCTM.map(f => (m.bands.find(b => b.f === f) || {}).mtf); return { m, r: stiCalc(mt, sp, nz) }; });
    const ok = rows.filter(x => x.r), mean = ok.length ? ok.reduce((a, x) => a + x.r.sti, 0) / ok.length : null, low = ok.length ? Math.min(...ok.map(x => x.r.sti)) : null;
    const pass = v => v >= th ? `<span class="ok">${esc(t('stiPass'))}</span>` : `<span class="bad">${esc(t('stiFail'))}</span>`;
    const cell = r => `<td class="n"><b>${fx(r.sti, 2)}</b></td><td class="n">${stiCat(r.sti)}</td><td>${esc(t('stiQ_' + stiQual(r.sti)))}</td><td>${pass(r.sti)}</td>`;
    return `<div class="card"><h2>${esc(t('stiTitle'))}</h2>
      <div class="grid g3">${field('stiSp', t('stiSp'), sp)}${field('stiNz', t('stiNz'), nz)}${field('stiTh', t('stiTh'), th)}</div>
      ${ok.length ? `<div class="grid g3" style="margin-top:8px">${stat(t('stiMean'), fx(mean, 2), mean >= th ? 'ok' : 'bad')}${stat(t('stiLow'), fx(low, 2), low >= th ? 'ok' : 'bad')}${stat(t('stiCatL'), stiCat(mean))}</div>` : ''}
      <div class="scroll" style="margin-top:8px"><table class="tight"><thead><tr><th>${esc(t('stiWhere'))}</th><th class="n">STI</th><th class="n">${esc(t('stiCatS'))}</th><th>${esc(t('stiQual'))}</th><th>${esc(t('stiRes'))}</th></tr></thead><tbody>
        ${rows.map(x => `<tr><td>${esc(x.m.label)}</td>${x.r ? cell(x.r) : `<td colspan="4" class="note">${esc(t('stiOld'))}</td>`}</tr>`).join('')}
        ${pr ? `<tr><td><i>${esc(t('stiPred'))}</i></td>${cell(pr)}</tr>` : ''}</tbody></table></div>
      <p class="note">${esc(t('stiNote'))}</p>
      ${theory(t('stiTheory'))}</div>`;
  },
  t_meas(s) {
    const m = s.meas[s.sel] || s.meas[0], has = !!(M.avg && M.cnt);
    return `<div class="split"><div class="grid" style="gap:16px">
      <div class="fig short" id="decFig" style="min-height:280px"><div class="legend" style="top:8px;bottom:auto">${esc(t('rmDecLeg'))}</div></div>
      ${m && m.csd ? `<div class="fig v3d" id="csd3d" style="min-height:360px"><div class="legend">${esc(t('rmCsd'))} · ${esc(t('v3dHint'))}</div></div>` : m ? `<p class="note">${esc(t('rmCsdOld'))}</p>` : ''}
      <div class="fig short" id="etcFig" style="min-height:220px"><div class="legend" style="top:8px;bottom:auto">ETC · ${esc(t('rmEtcLeg'))}</div></div>
      <div class="fig short" id="seatFig" style="min-height:240px"><div class="legend" style="top:8px;bottom:auto">${esc(t('rmSeatLeg'))}</div></div></div>
      <div class="grid" style="gap:16px"><div class="card"><h2>${esc(t('rmAddMeas'))}</h2>${field('mlabel', t('rmPos'), s.mlabel || `${t('rmSeat')} ${s.meas.length + 1}`, { type: 'text' })}
        <label>${esc(t('rmCh'))}</label>${seg('mch', s.mch || 'all', [['all', t('chAll')], ['L', 'L'], ['R', 'R'], ['S', 'Sub']])}<div style="height:12px"></div>
        <label>${esc(t('rmOcc'))}</label>${seg('occ', s.occ || 'empty', [['empty', t('occ_empty')], ['full', t('occ_full')]])}<div style="height:12px"></div>
        <div class="row"><button id="fromCmp"${has ? '' : ' disabled'}>${esc(t('rmFromCmp'))}</button><label style="margin:0"><input type="file" id="irFile" accept=".wav" hidden><span class="ghost" role="button" tabindex="0" id="irBtn" style="display:inline-flex;align-items:center;min-height:42px;padding:9px 16px;border:1px solid var(--line);border-radius:9px;color:var(--ink);cursor:pointer">${esc(t('rmFromWav'))}</span></label></div>
        <p class="note">${esc(has ? t('rmCmpReady').replace('{n}', fx(M.avg.N / (G.ctx ? G.ctx.sampleRate : 48000), 2)) : t('rmCmpNone'))}</p></div>
      <div class="card"><h2>${esc(t('rmList'))}</h2>${s.meas.length ? `<table><tbody>${s.meas.map((x, i) => `<tr class="${x === m ? 'selrow' : ''}"><td><button class="ghost" data-msel="${i}" style="min-height:34px;padding:4px 10px">${esc(x.label)}</button>${x.ch && x.ch !== 'all' ? ` <span class="badge">${esc(x.ch === 'S' ? t('sub') : x.ch)}</span>` : ''}</td><td class="n">${fx(x.len, 2)} s</td><td class="n">${x.bb && x.bb.t30 ? fx(x.bb.t30, 2) + ' s' : '—'}</td><td><button class="ghost" data-mrm="${i}" aria-label="${esc(t('remove'))}">✕</button></td></tr>`).join('')}</tbody></table>` : `<p class="note">${esc(t('rmNoMeas'))}</p>`}</div>
      ${this.symCard(s)}
      ${this.stiCard(s)}
      ${m ? `<div class="card"><h2>${esc(m.label)}</h2><div class="scroll"><table><thead><tr><th>Hz</th><th class="n">EDT</th><th class="n">T20</th><th class="n">T30</th><th class="n">C50</th><th class="n">C80</th><th class="n">INR</th></tr></thead><tbody>
        ${m.bands.map(b => `<tr><td class="n">${fLab(b.f)}</td><td class="n">${fz(b.edt, 2)}</td><td class="n">${fz(b.t20, 2)}</td><td class="n">${fz(b.t30, 2)}</td><td class="n">${fx(b.c50, 1)}</td><td class="n">${fx(b.c80, 1)}</td><td class="n ${b.inr < 35 ? 'warn' : ''}">${fz(b.inr, 0)}</td></tr>`).join('')}
        <tr><td><b>${esc(t('rmBroad'))}</b></td><td class="n">${fz(m.bb.edt, 2)}</td><td class="n">${fz(m.bb.t20, 2)}</td><td class="n">${fz(m.bb.t30, 2)}</td><td class="n">${fx(m.bb.c50, 1)}</td><td class="n">${fx(m.bb.c80, 1)}</td><td class="n ${m.bb.inr < 35 ? 'warn' : ''}">${fz(m.bb.inr, 0)}</td></tr></tbody></table></div>
        <p class="note">D50 ${fx(m.bb.d50, 0)}% · ${esc(t('rmRange'))} ${fx(m.bb.range, 0)} dB${m.bb.range < 45 ? ' · <span class="warn">' + esc(t('rmLowRange')) + '</span>' : ''}${m.src === 'wav' ? ' · ' + esc(t('rmWavNote')) : ''}</p></div>` : ''}</div></div>
      ${theory(S.lang === 'ar' ? 'من الاستجابة النبضية: منحنى Schroeder هو التكامل العكسي للطاقة. EDT من 0 إلى −10 dB، وT20 من −5 إلى −25، وT30 من −5 إلى −35 (ISO 3382-1). لا تُعرض القيمة إلا إذا سمح بها مدى التلاشي فوق الضجيج (INR): 20 dB لـ EDT و35 لـ T20 و45 لـ T30، ويُحدَّد نهاية التلاشي بنقطة التقاطع مع الضجيج (طريقة Lundeby) مع تعويض الذيل. C50 = نسبة طاقة أول 50 ms إلى ما بعدها (للكلام)، وC80 لأول 80 ms (للموسيقى). الاستجابة من المقارنة الحية = IFFT(Gxy/Gxx): استخدم FFT بحجم 64K وضجيجاً دورياً بنفس الدورة، وفي القاعات الكبيرة استورد ملف WAV أطول من REW أو Smaart.' : 'From the impulse response: the Schroeder curve is the backward-integrated energy. EDT from 0 to −10 dB, T20 from −5 to −25, T30 from −5 to −35 (ISO 3382-1). A value is shown only when the impulse-to-noise ratio (INR) allows it: 20 dB for EDT, 35 for T20, 45 for T30; the end of the decay is the noise crosspoint (Lundeby method) with tail compensation. C50 = energy in the first 50 ms over the rest (speech), C80 the first 80 ms (music). The IR from Live compare is IFFT(Gxy/Gxx): use a 64K FFT and periodic noise with the same period; in large halls import a longer WAV from REW or Smaart.')}`;
  },

  symCard(s) {
    const pairs = roomPairs(s);
    return `<div class="card"><h2>${esc(t('symTitle'))}</h2>${pairs.length ? `<div class="fig short" id="symFig" style="min-height:200px"></div><p class="note" style="margin-top:6px">${esc(t('symLeg'))}</p>
      ${pairs.map((p, i) => `<div class="sympair"><div class="row" style="justify-content:space-between"><b style="color:${TRC[i % TRC.length]}">${esc(p.pos)}</b>${symBadge(p.r.sev)}</div>
        ${symText(p.r, 'L', 'R').map(x => `<p class="note" style="margin:6px 0 0">${esc(x)}</p>`).join('')}</div>`).join('')}`
      : `<p class="note" style="margin-top:0">${esc(t('symHow'))}</p>`}</div>`;
  },
  t_diag(s, D) {
    const ic = { bad: '✕', warn: '!', info: 'i', ok: '✓' }, cmp = D.comp;
    const bar = (k, w) => `<div class="cbar"><span>${esc(t('sc_' + k))} <small>(${w}%)</small></span><i><em style="width:${Number.isFinite(cmp[k]) ? cmp[k] : 0}%"></em></i><b class="num">${Number.isFinite(cmp[k]) ? Math.round(cmp[k]) : '—'}</b></div>`;
    const sys = D.items.filter(x => x.cat === 'sys');
    const sysCard = sys.length ? `<div class="card dcol sys" style="margin-bottom:16px"><h2>${esc(t('cat_sys'))}</h2><p class="note" style="margin-top:0">${esc(t('catd_sys'))}${D.cap ? ' ' + esc(t('symCap').replace('{n}', D.cap)) : ''}</p>
      ${sys.map(x => `<div class="fnd ${x.sev}"><i>${ic[x.sev]}</i><p>${esc(x.text)}</p></div>`).join('')}</div>` : '';
    return `${sysCard}<div class="grid g3 diag">${['eq', 'place', 'treat'].map(k => `<div class="card dcol ${k}"><h2>${esc(t('cat_' + k))}</h2><p class="note" style="margin-top:0">${esc(t('catd_' + k))}</p>
      ${D.items.filter(x => x.cat === k).map(x => `<div class="fnd ${x.sev}"><i>${ic[x.sev]}</i><p>${x.who ? `<span class="who ${x.who}">${esc(t('who_' + x.who))}</span> ` : ''}${esc(x.text)}</p></div>`).join('') || `<p class="note">${esc(t('rmNothing'))}</p>`}</div>`).join('')}</div>
      <div class="split" style="margin-top:16px"><div class="card"><h2>${esc(t('rmScoreHow'))}</h2>${bar('rt', 30)}${bar('modes', 20)}${bar('seats', 25)}${bar('clar', 25)}
        <p class="note">${esc(t('rmScoreNote'))}</p></div>
        <div class="card noprint"><h2>${esc(t('rmReport'))}</h2><p class="note" style="margin-top:0">${esc(t('rmReportNote'))}</p><div class="row"><button id="copyRep">${esc(t('rmCopy'))}</button>${window.self === window.top ? `<button class="ghost" id="printBtn">${esc(t('rmPrint'))}</button>` : ''}</div></div></div>`;
  },

  bind(root) {
    const s = st('room', this.def), me = this, P = roomPredict(s), sp = spaceOf();
    $$('[data-seg]', root).forEach(b => b.onclick = () => { s[b.dataset.seg] = b.dataset.seg === 'cband' ? +b.dataset.v : b.dataset.v; save(); go('room'); });
    $$('[data-k]', root).forEach(el => el.addEventListener('change', () => { const k = el.dataset.k;
      if (k.startsWith('mat_')) s.mat[k.slice(4)] = el.value; else if (k === 'seats' || k === 'mlabel') s[k] = el.value; else { const v = parseFloat(el.value); if (!Number.isFinite(v)) return; s[k] = v; }
      save(); if (k !== 'mlabel') go('room'); }));
    $$('[data-x]', root).forEach(el => el.addEventListener('change', () => { const x = s.extras[+el.dataset.x]; x[el.dataset.f] = el.dataset.f === 'area' ? parseFloat(el.value) || 0 : el.value; save(); go('room'); }));
    $$('[data-xrm]', root).forEach(b => b.onclick = () => { s.extras.splice(+b.dataset.xrm, 1); save(); go('room'); });
    const xa = $('#xAdd', root); if (xa) xa.onclick = () => { s.extras.push({ mat: 'absorber', area: 20, on: 'back' }); save(); go('room'); };
    if (s.tab === 'data' && sp !== 'outdoor') {
      canvasIn($('#rtFig', root), (g, W, H) => me.drawRT(g, W, H, s, P));
      canvasIn($('#modeFig', root), (g, W, H) => me.drawModes(g, W, H, P));
    }
    if (s.tab === 'plan') this.bindPlan(root, s, P);
    if (s.tab === 'v3d' && window.M3D && M3D.ok) {
      const ly = s.layer || 'cov', outd = sp === 'outdoor', modes = outd ? [] : roomModes(P.L, P.W, P.H, Math.min(200, Math.max(80, P.fsch * 1.5))).slice(0, 24);
      const model = () => { const pl = roomLayer(s, P, ly, { band: s.cband || 2000, f: s.bassF || 63, n: (modes[s.modeI || 0] || {}).n }), cl = o => ({ ...o, x: Math.max(0.1, Math.min(P.W - 0.1, +o.x)), y: Math.max(0.1, Math.min(P.L - 0.1, +o.y)) });
        return { L: P.L, W: P.W, H: P.H, plane: pl, txt: { stage: t('stage'), w: t('rmW').replace(/ \(.*/, ''), l: t('rmL').replace(/ \(.*/, ''), h: t('rmH').replace(/ \(.*/, '') },
          spk: s.plan.spk.map(cl).map(p => ({ ...p, name: p.k === 'S' ? t('sub') : p.k, cov: p.k !== 'S' ? (() => { const d = dirStats(p.type || 'pt90x60', s.cband || 2000); return { h: Math.min(170, d.h), v: Math.min(170, d.v) }; })() : null })),
          seats: s.plan.seats.map(cl).map(q => { const v = layerAt(pl, P, q.x, q.y); return { ...q, v, t: v == null || ly === 'mode' ? '' : (v > 0 ? '+' : '') + fx(v, 1) + ' dB' }; }) }; };
      const h = M3D.room($('#r3d', root), model()); V3D.push(h);
      const bf = $('#bassF', root); if (bf) { bf.oninput = () => { $('#bassFv').textContent = bf.value + ' Hz'; }; bf.onchange = () => { s.bassF = +bf.value; save(); h.update(model()); }; }
      const ms = $('#modeSel', root); if (ms) ms.onchange = () => { s.modeI = +ms.value; save(); h.update(model()); };
    }
    if (s.tab === 'meas') {
      const add = (r, src) => { if (!r) return; if (r.err) { toast(r.err === 'rmIrShort' ? t('rmIrShort').replace('{len}', fx(r.len, 2)).replace('{need}', fx(2 * r.needT, 1)) : t(r.err)); return; }
        const lab = ($('#f_mlabel', root).value || '').trim() || `${t('rmSeat')} ${s.meas.length + 1}`; toast(t('working'));
        setTimeout(() => { try { const mm = analyseIR(r.ir, r.fs, lab, src); mm.ch = s.mch || 'all'; s.meas.push(mm); s.sel = s.meas.length - 1; s.mlabel = lab; save(); go('room'); toast(t('saved')); }
          catch (e) { toast(t('irBad')); } }, 30); };   // let the page paint "working" before the analysis
      $('#fromCmp', root).onclick = () => add(irFromCompare(sp === 'outdoor' ? 0.3 : Math.max(...P.bands.map(b => b.ey))), 'cmp');
      $('#irBtn', root).onclick = () => $('#irFile', root).click();
      $('#irBtn', root).onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') $('#irFile', root).click(); };
      $('#irFile', root).onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const lf = $('#f_mlabel', root); if (!s.mlabel) lf.value = f.name.replace(/\.wav$/i, ''); add(parseWav(await f.arrayBuffer()), 'wav'); } catch (err) { toast(t('wavBad')); } };
      $$('[data-msel]', root).forEach(b => b.onclick = () => { s.sel = +b.dataset.msel; save(); go('room'); });
      $$('[data-mrm]', root).forEach(b => b.onclick = async () => { if (!(await confirmBox(t('rmDelMeas')))) return; s.meas.splice(+b.dataset.mrm, 1); s.sel = 0; save(); go('room'); });
      const m = s.meas[s.sel] || s.meas[0];
      canvasIn($('#decFig', root), (g, W, H) => me.drawDecay(g, W, H, m));
      canvasIn($('#etcFig', root), (g, W, H) => me.drawETC(g, W, H, m));
      const cw = $('#csd3d', root); if (cw && window.M3D && M3D.ok) { const c = m.csd; V3D.push(M3D.waterfall(cw, { freqs: c.freqs, z: c.z, fmin: 20, fmax: 20000, top: 0, range: 60, t0: '0 ms', t1: `${Math.round((c.z.length - 1) * c.dt)} ms` })); }
      canvasIn($('#seatFig', root), (g, W, H) => me.drawSeats(g, W, H, s));
      const sf = $('#symFig', root); if (sf) canvasIn(sf, (g, W, H) => drawSym(g, W, H, roomPairs(s).map((p, i) => ({ r: p.r, col: TRC[i % TRC.length] }))));
    }
    const pb = $('#printBtn', root); if (pb) pb.onclick = () => window.print();
    const cr = $('#copyRep', root); if (cr) cr.onclick = async () => { const D = roomDiag(s), p = proj() || {}, P = D.P;
      const txt = [`${t('rmTitle')} — ${p.name || ''}${p.venue ? ' · ' + p.venue : ''} · ${p.date || ''}`, `${t('rmScore')}: ${D.score ?? '—'}/100`,
        sp !== 'outdoor' ? `${t('rmVol')}: ${fx(P.V, 0)} m³ · ${t('rmRT')}: ${fx(P.Tmid, 2)} s · ${t('rmSch')}: ${fx(P.fsch, 0)} Hz · ${t('rmDc')}: ${fx(P.dc, 1)} m` : `${t('speed')}: ${fx(C(), 1)} m/s`,
        ...['eq', 'place', 'treat'].flatMap(k => ['', '■ ' + t('cat_' + k), ...D.items.filter(x => x.cat === k).map(x => '• ' + x.text)])].join('\n');
      try { await navigator.clipboard.writeText(txt); toast(t('rmCopied')); } catch (e) { toast('✕'); } };
  },

  bindPlan(root, s, P) {
    const me = this, pl = s.plan; let geo = null, drag = null, calc = planCalc(s, P);
    const draw = canvasIn($('#planFig', root), (g, W, H) => { geo = me.drawPlan(g, W, H, s, P, calc); });
    const bassDraw = canvasIn($('#bassFig', root), (g, W, H) => me.drawBass(g, W, H, calc));
    const refresh = () => { calc = planCalc(s, P); $('#seatRows').innerHTML = me.seatRows(calc, P); bindRm(); bassDraw(); draw(); };
    const bindRm = () => $$('[data-srm]', root).forEach(b => b.onclick = () => { pl.seats.splice(+b.dataset.srm, 1); save(); go('room'); });
    bindRm();
    const fig = $('#planFig', root), cv = fig.querySelector('canvas');
    const pick = e => { const r = cv.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top; let best = null, bd = 20;
      [...pl.spk.map((o, i) => ['spk', i, o]), ...pl.seats.map((o, i) => ['seat', i, o])].forEach(([k, i, o]) => { const [X, Y] = geo.to(o.x, o.y), d = Math.hypot(X - px, Y - py); if (d < bd) { bd = d; best = { k, i }; } });
      return { best, px, py }; };
    cv.addEventListener('pointerdown', e => { const { best } = pick(e); if (best) { drag = best; cv.setPointerCapture(e.pointerId); fig.style.cursor = 'grabbing'; } });
    cv.addEventListener('pointermove', e => { if (!drag) return; const r = cv.getBoundingClientRect(), [x, y] = geo.from(e.clientX - r.left, e.clientY - r.top);
      const o = (drag.k === 'spk' ? pl.spk : pl.seats)[drag.i]; o.x = Math.max(0.1, Math.min(P.W - 0.1, Math.round(x * 10) / 10)); o.y = Math.max(0.1, Math.min(P.L - 0.1, Math.round(y * 10) / 10)); draw(); });
    const up = () => { if (!drag) return; drag = null; fig.style.cursor = 'grab'; save(); refresh(); };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    $$('[data-spt]', root).forEach(el => el.onchange = () => { pl.spk[+el.dataset.spt].type = el.value; save(); refresh(); });
    $$('[data-spp]', root).forEach(el => el.onchange = () => { pl.spk[+el.dataset.spp].pol = +el.value; save(); refresh(); });
    $$('[data-sp]', root).forEach(el => el.addEventListener('change', () => { const v = parseFloat(el.value); if (!Number.isFinite(v)) return; pl.spk[+el.dataset.sp][el.dataset.f] = v; save(); draw(); refresh(); }));
    $$('[data-sprm]', root).forEach(b => b.onclick = () => { pl.spk.splice(+b.dataset.sprm, 1); save(); go('room'); });
    $('#subAdd', root).onclick = () => { const sb = pl.spk.filter(o => o.k === 'S'); pl.spk.push({ k: 'S', x: Math.min(P.W - 0.5, (sb.length ? sb[sb.length - 1].x : 0) + P.W / 4), y: 0.8, z: 0.4 }); save(); go('room'); };
    $('#seatAdd', root).onclick = () => { const n = pl.seats.length; pl.seats.push({ x: P.W / 2, y: Math.min(P.L - 0.5, P.L * (0.3 + 0.1 * n)), name: String.fromCharCode(65 + n) }); save(); go('room'); };
  },

  drawPlan(g, W, H, s, P, calc) {
    g.direction = 'ltr';
    const pad = 34, sc = Math.min((W - 2 * pad) / P.W, (H - 2 * pad) / P.L), ox = (W - P.W * sc) / 2, oy = (H - P.L * sc) / 2;
    const to = (x, y) => [ox + x * sc, oy + y * sc], from = (X, Y) => [(X - ox) / sc, (Y - oy) / sc];
    g.clearRect(0, 0, W, H); const ink = css('--ink'), mu = css('--muted'), ac = css('--accent'), wn = css('--warn'), ln = css('--line');
    // critical-distance rings around the mains
    if (spaceOf() !== 'outdoor') { g.save(); g.beginPath(); g.rect(ox, oy, P.W * sc, P.L * sc); g.clip(); g.fillStyle = 'rgba(60,199,184,.09)'; s.plan.spk.filter(x => x.k !== 'S').forEach(x => { const [X, Y] = to(x.x, x.y); g.beginPath(); g.arc(X, Y, P.dc * sc, 0, 7); g.fill(); }); g.restore(); }
    g.strokeStyle = ink; g.lineWidth = 2; g.strokeRect(ox, oy, P.W * sc, P.L * sc);
    g.fillStyle = mu; g.fillRect(ox, oy, P.W * sc, 4); g.font = '600 12px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(t('stage'), W / 2, oy - 10);
    g.font = '11px system-ui, sans-serif'; g.fillText(`${fx(P.W, 1)} m`, W / 2, oy + P.L * sc + 18);
    g.save(); g.translate(ox - 14, H / 2); g.rotate(-Math.PI / 2); g.fillText(`${fx(P.L, 1)} m`, 0, 0); g.restore();
    const pl = calc || planCalc(s, P);
    s.plan.seats.forEach((q, i) => { const [X, Y] = to(q.x, q.y); g.setLineDash([4, 4]); g.strokeStyle = ln; s.plan.spk.filter(x => x.k !== 'S').forEach(x => { const [a, b] = to(x.x, x.y); g.beginPath(); g.moveTo(a, b); g.lineTo(X, Y); g.stroke(); }); g.setLineDash([]);
      const off = pl.seats[i] && pl.seats[i].bassOff, cl = off != null && Math.abs(off) > 4 ? wn : ac;
      g.beginPath(); g.arc(X, Y, 11, 0, 7); g.fillStyle = cl; g.fill(); g.fillStyle = css('--on-accent'); g.font = '700 11px system-ui, sans-serif'; g.fillText(q.name || i + 1, X, Y + 4); });
    s.plan.spk.forEach(x => { const [X, Y] = to(x.x, x.y); g.fillStyle = x.k === 'S' ? '#b98cff' : ink; g.fillRect(X - 10, Y - 8, 20, 16); g.fillStyle = css('--panel'); g.font = '700 11px system-ui, sans-serif'; g.fillText(x.k, X, Y + 4); });
    return { to, from };
  },
  drawBass(g, W, H, pl) {
    g.direction = 'ltr';
    const pad = { l: 46, r: 12, t: 26, b: 24 }, fr = [25, 200], { x, y } = axes(g, W, H, pad, -18, 12, 6, 'dB', fr);
    pl.seats.forEach((q, i) => { if (!q.bass) return; g.strokeStyle = TRC[i % TRC.length]; g.lineWidth = 2; g.beginPath(); pl.freqs.forEach((f, k) => { const Y = y(Math.max(-18, Math.min(12, q.bass[k]))); k ? g.lineTo(x(f), Y) : g.moveTo(x(f), Y); }); g.stroke();
      g.fillStyle = TRC[i % TRC.length]; g.font = '600 11px system-ui, sans-serif'; g.textAlign = 'left'; g.fillText(q.name, pad.l + 8 + i * 26, pad.t - 8); });
    if (Number.isFinite(pl.bassSD)) { g.fillStyle = css('--muted'); g.textAlign = 'right'; g.fillText(`SD 40–120 Hz: ${fx(pl.bassSD, 1)} dB`, W - pad.r - 4, pad.t - 8); }
  },
  drawRT(g, W, H, s, P) {
    g.direction = 'ltr';
    const tg = rtTarget(s.use, P.V), meas = s.meas || [], mx = Math.max(1, ...P.bands.map(b => b.ey), ...tg.tol.map(x => x[1]), ...meas.flatMap(m => m.bands.map(b => b.t30 || b.t20 || 0))) * 1.15;
    const pad = { l: 46, r: 12, t: 28, b: 26 }, iw = W - pad.l - pad.r, ih = H - pad.t - pad.b, n = OCT.length, cw = iw / n, y = v => pad.t + ih * (1 - v / mx);
    g.clearRect(0, 0, W, H); g.font = '11px system-ui, sans-serif'; g.strokeStyle = css('--grid'); g.fillStyle = css('--muted');
    const stp = mx > 3 ? 1 : mx > 1.5 ? 0.5 : 0.25; for (let v = 0; v <= mx; v += stp) { g.beginPath(); g.moveTo(pad.l, y(v)); g.lineTo(W - pad.r, y(v)); g.stroke(); g.textAlign = 'right'; g.fillText(fx(v, 2) + (v === 0 ? ' s' : ''), pad.l - 6, y(v) + 4); }
    OCT.forEach((f, i) => { const X = pad.l + i * cw; g.fillStyle = 'rgba(141,155,166,.22)'; g.fillRect(X + 4, y(tg.tol[i][1]), cw - 8, y(tg.tol[i][0]) - y(tg.tol[i][1]));
      g.fillStyle = css('--accent'); const b = P.bands[i]; g.fillRect(X + cw * 0.3, y(b.ey), cw * 0.4, y(0) - y(b.ey));
      const mv = meas.map(m => m.bands.find(q => q.f === f)).filter(Boolean).map(q => q.t30 || q.t20).filter(Number.isFinite);
      mv.forEach(v => { g.beginPath(); g.arc(X + cw / 2, y(v), 4.5, 0, 7); g.fillStyle = css('--warn'); g.fill(); });
      g.fillStyle = css('--muted'); g.textAlign = 'center'; g.fillText(fLab(f), X + cw / 2, H - pad.b + 16); });
  },
  drawModes(g, W, H, P) {
    g.direction = 'ltr';
    const fmax = Math.min(300, Math.max(100, P.fsch * 2.5)), modes = roomModes(P.L, P.W, P.H, fmax), pad = { l: 46, r: 12, t: 26, b: 24 }, fr = [20, fmax];
    const { x, y } = axes(g, W, H, pad, 0, 1, 0.5, '', fr); g.clearRect(0, 0, pad.l - 2, H - pad.b + 2);
    const col = [null, css('--warn'), css('--accent'), css('--muted')], ht = [0, 1, 0.55, 0.3];
    modes.slice().reverse().forEach(m => { g.strokeStyle = col[m.type]; g.lineWidth = m.type === 1 ? 2.5 : 1.5; g.beginPath(); g.moveTo(x(m.f), y(0)); g.lineTo(x(m.f), y(ht[m.type])); g.stroke(); });
    const mi = modeIssues(modes, P.fsch); g.fillStyle = css('--bad'); mi.coinc.forEach(([a]) => { g.beginPath(); g.arc(x(a.f), y(1) - 6, 4, 0, 7); g.fill(); });
    if (P.fsch < fmax) { g.strokeStyle = css('--ink'); g.setLineDash([5, 4]); g.beginPath(); g.moveTo(x(P.fsch), pad.t); g.lineTo(x(P.fsch), H - pad.b); g.stroke(); g.setLineDash([]); g.fillStyle = css('--ink'); g.textAlign = 'left'; g.fillText('Schroeder', x(P.fsch) + 4, pad.t + 10); }
  },
  drawDecay(g, W, H, m) {
    g.direction = 'ltr';
    const pad = { l: 46, r: 12, t: 26, b: 26 }; g.clearRect(0, 0, W, H);
    if (!m) { g.fillStyle = css('--muted'); g.font = '13px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(t('rmNoMeas'), W / 2, H / 2); return; }
    const all = [m.bb, ...m.bands], tmax = Math.max(0.1, ...all.map(c => c.curve.length * c.stepMs / 1000)), x = v => pad.l + v / tmax * (W - pad.l - pad.r), y = v => pad.t + (-v / 60) * (H - pad.t - pad.b);
    g.font = '11px system-ui, sans-serif'; g.strokeStyle = css('--grid'); g.fillStyle = css('--muted');
    for (let v = 0; v >= -60; v -= 10) { g.beginPath(); g.moveTo(pad.l, y(v)); g.lineTo(W - pad.r, y(v)); g.stroke(); g.textAlign = 'right'; g.fillText(v + (v === 0 ? ' dB' : ''), pad.l - 6, y(v) + 4); }
    const ts = tmax > 2 ? 0.5 : tmax > 0.8 ? 0.2 : 0.1; for (let v = 0; v <= tmax + 1e-9; v += ts) { g.beginPath(); g.moveTo(x(v), pad.t); g.lineTo(x(v), H - pad.b); g.stroke(); g.textAlign = 'center'; g.fillText(fx(v, 1) + ' s', x(v), H - pad.b + 16); }
    all.forEach((c, i) => { g.strokeStyle = i ? TRC[(i - 1) % TRC.length] : css('--ink'); g.lineWidth = i ? 1.5 : 2.5; g.beginPath(); c.curve.forEach((v, k) => { const X = x(k * c.stepMs / 1000), Y = y(Math.max(-60, v)); k ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.stroke(); });
    g.textAlign = 'left'; g.font = '600 11px system-ui, sans-serif'; g.fillStyle = css('--ink'); g.fillText(t('rmBroad'), pad.l + 6, pad.t - 10);
    m.bands.forEach((b, i) => { g.fillStyle = TRC[i % TRC.length]; g.fillText(fLab(b.f), pad.l + 70 + i * 40, pad.t - 10); });
  },
  drawETC(g, W, H, m) {
    g.direction = 'ltr';
    const pad = { l: 46, r: 12, t: 14, b: 26 }; g.clearRect(0, 0, W, H); if (!m) return;
    const stp = m.etcMs || 0.5, n = m.etc.length, tmax = n * stp, x = v => pad.l + v / tmax * (W - pad.l - pad.r), y = v => pad.t + (-v / 60) * (H - pad.t - pad.b);
    g.font = '11px system-ui, sans-serif'; g.strokeStyle = css('--grid'); g.fillStyle = css('--muted');
    for (let v = 0; v >= -60; v -= 20) { g.beginPath(); g.moveTo(pad.l, y(v)); g.lineTo(W - pad.r, y(v)); g.stroke(); g.textAlign = 'right'; g.fillText(v + (v === 0 ? ' dB' : ''), pad.l - 6, y(v) + 4); }
    for (let v = 0; v <= tmax - 20; v += 50) { g.textAlign = 'center'; g.fillText(v + ' ms', x(v), H - pad.b + 16); }
    g.fillStyle = 'rgba(242,179,61,.12)'; g.fillRect(x(50), pad.t, W - pad.r - x(50), H - pad.t - pad.b);
    g.strokeStyle = css('--accent'); g.lineWidth = 1; g.beginPath(); m.etc.forEach((v, i) => { const X = x(i * stp); g.moveTo(X, y(-60)); g.lineTo(X, y(Math.max(-60, v))); }); g.stroke();
    g.fillStyle = css('--bad'); m.echoes.filter(e => e.ms > 50).forEach(e => { g.beginPath(); g.arc(x(e.ms), y(e.db) - 6, 4, 0, 7); g.fill(); });
  },
  drawSeats(g, W, H, s) {
    g.direction = 'ltr';
    const pad = { l: 46, r: 12, t: 26, b: 24 }, fr = [31.5, 16000], { x, y } = axes(g, W, H, pad, -18, 12, 6, 'dB', fr);
    seatSet(s.meas).forEach((m, i) => { g.strokeStyle = TRC[i % TRC.length]; g.lineWidth = 1.8; g.beginPath(); m.third.forEach(([f, v], k) => { const Y = y(Math.max(-18, Math.min(12, v))); k ? g.lineTo(x(f), Y) : g.moveTo(x(f), Y); }); g.stroke();
      g.fillStyle = TRC[i % TRC.length]; g.font = '600 11px system-ui, sans-serif'; g.textAlign = 'left'; g.fillText(m.label, pad.l + 8 + i * 70, pad.t - 8); });
  }
};

/* Ring-out assistant: listens while the gain is raised, finds the frequencies that start to ring and proposes the notch
   filters to set on the console, one list per monitor mix. Meezan only listens: it is never in the audio path. */
const RG = { tracks: [], raf: 0, last: 0, avg: null, spec: null, ref: null, cur: null, curT: 0, dirty: false, starting: false, learnUntil: 0, full: false, mono: false };
const GEQ31 = [20, 25, 31.5, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500, 16000, 20000];
const RG_N = 8192;
// console profiles: PEQ bands per output, highest Q, graphic EQ. Starting values only: check your console's manual.
const CONSOLES = { generic: { bands: 8, q: 14.4 }, m32: { bands: 6, q: 10 }, cl: { bands: 8, q: 14.4 }, sq: { bands: 4, q: 14.4 }, dlive: { bands: 4, q: 14.4 } };
function rgSpec(buf) {
  const N = RG_N, re = ringSeg(buf, M.w, N), im = new Float64Array(N), w = HANN[N] || (HANN[N] = hann(N));
  for (let i = 0; i < N; i++) re[i] *= w[i];
  fft(re, im, false); const P = new Float64Array(N / 2);
  for (let k = 0; k < N / 2; k++) P[k] = 10 * Math.log10(re[k] * re[k] + im[k] * im[k] + 1e-20);
  return P;
}
function rgProm(P, k) {   // height of a bin above the median of its 1/3-octave neighbourhood (the bin's own ±3 bins left out)
  const half = Math.max(5, Math.round(k * (2 ** (1 / 6) - 1))), nb = [];
  for (let j = k - half; j <= k + half; j++) if (j > 0 && j < P.length && Math.abs(j - k) > 3) nb.push(P[j]);
  nb.sort((a, b) => a - b); return P[k] - nb[nb.length >> 1];
}
const lsq = h => { const n = h.length; if (n < 3) return 0; const t0 = h[0][0]; let sx = 0, sy = 0, sxx = 0, sxy = 0; h.forEach(([x, y]) => { x -= t0; sx += x; sy += y; sxx += x * x; sxy += x * y; }); return (n * sxy - sx * sy) / (n * sxx - sx * sx || 1); };
const rgMix = s => s.mixes[Math.min(s.mixes.length - 1, s.mix || 0)];
function rgFrame(s) {
  const N = RG_N; if (!G.ctx || M.w < N + 4096) return false;
  const fs = G.ctx.sampleRate, bw = fs / N, P = rgSpec(M.y), useR = s.refSrc !== 'none' && !RG.mono, R = useR ? rgSpec(M.x) : null, now = performance.now() / 1000;
  RG.spec = P; RG.ref = R;
  if (!RG.avg || RG.avg.length !== P.length) RG.avg = Float64Array.from(P); else for (let k = 0; k < P.length; k++) RG.avg[k] += (P[k] - RG.avg[k]) * 0.05;
  const thr = { low: 20, normal: 15, high: 11 }[s.sens] || 15;
  const k0 = Math.ceil(60 / bw), k1 = Math.min(N / 2 - 2, Math.floor(14000 / bw)); let mx = -Infinity;
  for (let k = k0; k <= k1; k++) if (P[k] > mx) mx = P[k];
  const found = [];
  for (let k = k0; k <= k1; k++) {
    if (P[k] < P[k - 1] || P[k] < P[k + 1] || P[k] < mx - 45) continue;
    const pr = rgProm(P, k); if (pr < thr) continue;
    const n24 = Math.max(2, Math.round(k * (2 ** (1 / 24) - 1)));   // narrow: 1/24 octave away it is already 8 dB down
    if (P[k] - P[Math.max(1, k - n24)] < 8 || P[k] - P[Math.min(N / 2 - 1, k + n24)] < 8) continue;
    const a = P[k - 1], b = P[k], c = P[k + 1], den = a - 2 * b + c, d = den ? 0.5 * (a - c) / den : 0;
    found.push({ f: (k + d) * bw, lv: b, pr, rp: R ? rgProm(R, k) : null });
  }
  // a harmonic series (3 or more multiples of one fundamental) is a note or a voice
  found.forEach(p => { for (let n = 1; n <= 4; n++) { const f0 = p.f / n; if (f0 < 50) break;
    const mem = found.filter(q => { const r = q.f / f0, m = Math.round(r); return m >= 1 && m <= 10 && Math.abs(r - m) < 0.015 * m; });
    if (mem.length >= 3) { mem.forEach(q => q.harm = true); break; } } });
  for (const p of found) {
    let tr = RG.tracks.find(x => Math.abs(Math.log2(p.f / x.f)) < 1 / 48);
    if (!tr) { tr = { f: p.f, hist: [], rh: [], fq: [], first: now, hn: 0 }; RG.tracks.push(tr); }
    tr.hist.push([now, p.pr]); tr.fq.push(Math.log2(p.f)); if (p.rp != null) tr.rh.push([now, p.rp]);
    if (tr.hist.length > 30) { tr.hist.shift(); tr.fq.shift(); } if (tr.rh.length > 30) tr.rh.shift();
    tr.f = tr.f * 0.7 + p.f * 0.3; tr.last = now; tr.pr = p.pr; tr.hn += p.harm ? 1 : 0; tr.harm = tr.hn > 0.2 * tr.hist.length;
    if (now < RG.learnUntil && now - tr.first > 1 && !s.ignore.some(f => Math.abs(Math.log2(f / tr.f)) < 1 / 48)) { if (s.ignore.length < 12) { s.ignore.push(Math.round(tr.f)); RG.dirty = true; } }
  }
  RG.tracks = RG.tracks.filter(x => now - x.last < 0.6);
  let cur = null;
  for (const tr of RG.tracks) {
    const n = tr.hist.length, dur = now - tr.first; if (n < 5 || dur < 0.4 || now < RG.learnUntil) continue;
    const slope = lsq(tr.hist), mu = tr.fq.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(tr.fq.reduce((a, b) => a + (b - mu) ** 2, 0) / n);
    tr.slope = slope;   // growth of the prominence, not of the level: raising the fader lifts every tone, feedback grows faster than the rest
    if (tr.harm && !(dur > 1.5 && slope > 6) && !(dur > 2 && sd < 1 / 400 && tr.pr > thr + 10)) continue;   // a clipping howl: harmonics, but a fundamental of rock-steady pitch   // a harmonic series is a note or a voice; only a long, steadily growing one (clipping feedback) is kept
    if (s.ignore.some(f => Math.abs(Math.log2(f / tr.f)) < 1 / 48) && slope < 3) continue;   // learned room tone (hum, LED driver, HVAC)
    if (tr.rh.length) { const rp = tr.rh.reduce((a, x) => a + x[1], 0) / tr.rh.length; if (rp > thr * 0.7) continue; }   // the tone is in the playback (outside the loop): a note, not feedback
    if (sd < 1 / 96 && (slope > 3 || (dur > 1 && tr.pr > thr + 5))) { if (!cur || tr.pr > cur.pr) cur = tr; if (!tr.logged) { tr.logged = true; rgAdd(s, tr.f, slope); } }
  }
  if (cur) { RG.cur = cur; RG.curT = now; } else if (now - RG.curT > 1.5) RG.cur = null;
  return true;
}
function rgAdd(s, f, slope) {
  const mix = rgMix(s), F = mix.filters, bw = G.ctx ? G.ctx.sampleRate / RG_N : 6, ex = F.find(x => Math.abs(f - x.f) < Math.max(x.st === 'proposed' ? x.f * (2 ** (1 / 40) - 1) : x.f * (2 ** (1 / 20) - 1), 1.5 * bw));   // same ring: within the notch width (wider once applied, the ring moves to its skirt), never under 1.5 FFT bins
  if (ex) { ex.n++; ex.t = Date.now(); if (ex.st !== 'proposed') ex.na = (ex.na || 0) + 1; if (ex.st === 'applied') { ex.g = Math.max(-12, ex.g - 3); ex.st = 'again'; } }   // deepen only a filter that is really on the console
  else { if (F.length >= (+s.maxF || 8) + 4) { RG.full = true; return; } F.push({ f: Math.round(f), g: slope > 10 ? -6 : -3, n: 1, t: Date.now(), st: 'proposed' }); }
  F.sort((a, b) => a.f - b.f); save(); RG.dirty = true;
}
const rgQ = s => Math.max(1, Math.min(+s.qMax || 10, 14.4));   // 1/10 octave (Q 14.4) is narrow enough; never narrower than the console allows
const geqBand = f => GEQ31.reduce((a, b) => Math.abs(Math.log2(f / b)) < Math.abs(Math.log2(f / a)) ? b : a);
const geqText = f => { const a = geqBand(f); if (Math.abs(Math.log2(f / a)) <= 1 / 12) return fLab(a); const b = GEQ31[GEQ31.indexOf(a) + (f > a ? 1 : -1)]; return b ? `${fLab(Math.min(a, b))} / ${fLab(Math.max(a, b))}` : fLab(a); };
function rgWarn(s) {
  const ar = S.lang === 'ar', out = [], F = rgMix(s).filters, maxF = Math.max(1, +s.maxF || 8);
  if (RG.mono) out.push(['warn', t('rgMono')]);
  if (RG.full) out.push(['bad', ar ? 'توقّف ميزان عن إضافة فلاتر جديدة لهذا الميكس: القائمة تجاوزت الحد بكثير.' : 'Meezan stopped adding filters to this mix: the list is well past the limit.']);
  if (F.length >= maxF) out.push(['bad', ar ? `وصلت إلى ${F.length} فلاتر، وهذا حد الميكسر لهذا المخرج. توقف عن إضافة الفلاتر: كل فلتر إضافي يغيّر لون الصوت ويعطي فائدة أقل من سابقه. حسّن مكان المايك والسماعات، أو قرّب المايك من المصدر، أو قلّل عدد المايكات المفتوحة.` : `You have ${F.length} filters, the console limit for this output. Stop adding filters: each new one colours the sound and gains less than the last. Improve mic and speaker placement, bring the mic closer to the source, or reduce the number of open mics.`]);
  for (let i = 0; i < F.length; i++) { const g = F.filter(x => x.f >= F[i].f && x.f < F[i].f * 2); if (g.length >= 3) { out.push(['warn', ar ? `${g.length} رنينات ضمن أوكتاف واحد (${ltr(fLab(g[0].f) + '–' + fLab(g[g.length - 1].f) + ' Hz')}): هذا تلوين عريض من الغرفة أو من مكان المونيتور، وليس رنينات منفصلة. جرّب قطعاً عريضاً واحداً أو حرّك المونيتور.` : `${g.length} rings within one octave (${fLab(g[0].f)}–${fLab(g[g.length - 1].f)} Hz): a broad colouration from the room or the monitor position, not separate rings. Try one wider cut or move the monitor.`]); break; } }
  if (F.some(x => x.f < 250)) out.push(['info', ar ? 'رنين تحت 250 Hz يأتي غالباً من قرب المونيتور أو أرضية المسرح أو الساب من المايك. افحص المسافات قبل القطع العميق.' : 'A ring below 250 Hz usually comes from a monitor, the stage floor or a sub close to the mic. Check distances before a deep cut.']);
  if (F.some(x => (x.na || 0) >= 2)) out.push(['warn', ar ? 'تردد عاد للرنين ثلاث مرات أو أكثر بعد تطبيق الفلتر: القطع الأعمق لن يحل المشكلة؛ السبب في المكان أو في زاوية المايك.' : 'A frequency has rung three times or more after its filter was applied: a deeper cut will not solve it; the cause is placement or the mic angle.']);
  if (F.some(x => x.st === 'proposed' && x.n >= 2)) out.push(['info', ar ? 'بعض الفلاتر المقترحة رنّت مرة أخرى قبل أن تضعها على الميكسر. ضعها، ثم اضغط «طبّقته» حتى يتابعها ميزان.' : 'Some proposed filters rang again before you set them on the console. Set them, then press "Applied" so Meezan can follow them.']);
  return out;
}
function rgText(s) {
  const q = rgQ(s), mix = rgMix(s), con = t('con_' + (s.console || 'generic'));
  return `${t('rgTitle')} — ${(proj() || {}).name || ''}\n${t('rgMixL')}: ${mix.name} · ${con}\n` + mix.filters.map((x, i) => `${i + 1}. ${Math.round(+x.f)} Hz · Q ${fx(q, 1)} · ${fx(+x.g, 0)} dB · GEQ ${geqText(+x.f)} Hz · ${t('st_' + x.st)}${x.n > 1 ? ` · ×${+x.n}` : ''}`).join('\n');
}
async function copyText(txt) {   // clipboard where allowed, otherwise the old textarea method
  try { await navigator.clipboard.writeText(txt); return true; } catch (e) {
    try { const ta = document.createElement('textarea'); ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return ok; } catch (e2) { return false; } }
}
const rgMigrate = s => { if (!Array.isArray(s.mixes)) s.mixes = []; s.mixes = s.mixes.filter(m => m && typeof m === 'object');
  if (!s.mixes.length) s.mixes = [{ name: 'FOH', filters: [] }]; delete s.filters;
  s.mixes.forEach(m => { m.name = String(m.name || 'FOH').slice(0, 40); m.filters = (Array.isArray(m.filters) ? m.filters : []).filter(x => x && Number.isFinite(+x.f)).map(x => ({ f: +x.f, g: Number.isFinite(+x.g) ? +x.g : -3, n: Math.max(1, +x.n || 1), na: Math.max(0, +x.na || 0), t: +x.t || 0, st: ['proposed', 'applied', 'again'].includes(x.st) ? x.st : 'proposed' })); });
  if (!Array.isArray(s.ignore)) s.ignore = []; s.ignore = s.ignore.filter(Number.isFinite).slice(-12); s.mix = Math.max(0, Math.min(s.mixes.length - 1, +s.mix || 0)); };
// v0.9 kept one list in 'filters': move it into the first mix BEFORE st() adds the default empty mix
function rgState(def) { const p = proj(), box = p ? (p.tools || (p.tools = {})) : S.tools, raw = box.ring;
  if (raw && Array.isArray(raw.filters) && !Array.isArray(raw.mixes)) { raw.mixes = [{ name: 'FOH', filters: raw.filters }]; delete raw.filters; }
  const s = st('ring', def); rgMigrate(s); return s; }

V.ring = {
  def: { refSrc: 'none', sens: 'normal', qMax: 10, maxF: 8, console: 'generic', mixes: [{ name: 'FOH', filters: [] }], mix: 0, ignore: [] },
  html() {
    const s = rgState(this.def);
    const ifc = ifaces().find(x => x.id === S.hw.iface) || {}, ins = ifc.inputs || ['In 1', 'In 2'], mix = rgMix(s);
    const pg = V.pag.res(st('pag', V.pag.def)), steps = t('rgSteps');
    return `<h1>${esc(t('rgTitle'))}</h1><p class="lead">${esc(t('rgLead'))}</p>
    <div class="card rgbar"><div id="rgStat" class="rgstat"><b id="rgBig">${esc(t(M.on ? 'rgListen' : 'rgIdle'))}</b><span id="rgSub">${esc(t('micShort'))}: ${esc(ins[S.hw.micIn] || 'In ' + (S.hw.micIn + 1))} · ${esc(t('rgMixL'))}: ${esc(mix.name)}</span></div>
      <div class="meter"><span>MIC</span><s class="led"><i id="rgMt"></i></s><b class="num" id="rgMv">—</b></div>
      <button class="ghost" id="rgLearn"${M.on ? '' : ' disabled'}>${esc(t('rgLearn'))}</button>
      <button class="big" id="rgBtn">${esc(M.on ? t('stop') : t('rgStart'))}</button><kbd class="hidem" title="Space">␣ Space</kbd></div>
    <p class="bad" id="rgErr" style="margin:8px 0 0">${esc(M.err)}</p>
    <div class="split" style="margin-top:14px"><div class="grid" style="gap:16px">
      <div class="fig" id="rgFig" style="min-height:320px"><div class="legend"><span style="color:var(--accent)">— ${esc(t('micShort'))}</span> · <span style="color:var(--muted)">— ${esc(t('rgAvg'))}</span> · <span style="color:var(--warn)">┊ ${esc(t('st_proposed'))}</span> · <span style="color:var(--bad)">┊ ${esc(t('st_applied'))}</span></div></div>
      <div class="row" style="justify-content:flex-end;margin:-6px 0 -6px">${seg('spgMode', s.spgMode || '2d', [['2d', t('rgSpg2d')], ['3d', t('rgSpg3d')]])}</div>
      ${(s.spgMode || '2d') === '3d' && window.M3D && M3D.ok ? `<div class="fig v3d" id="rgWf" style="min-height:300px"><div class="legend">${esc(t('rgWf'))} · ${esc(t('v3dHint'))}</div></div>` : `<div class="fig short" id="rgSpg" style="min-height:130px"><canvas id="rgSpgC"></canvas><div class="legend" style="top:6px;bottom:auto">${esc(t('rgSpg'))}</div></div>`}
      <div class="card"><div class="row" style="justify-content:space-between;align-items:flex-end"><div class="row" style="align-items:flex-end">
          <div class="f" style="margin:0;min-width:160px"><label for="rgMixSel">${esc(t('rgMixL'))}</label><select id="rgMixSel">${s.mixes.map((m, i) => `<option value="${i}"${i === (s.mix || 0) ? ' selected' : ''}>${esc(m.name)} (${m.filters.length})</option>`).join('')}</select></div>
          <div class="f" style="margin:0;min-width:130px"><label for="rgMixName">${esc(t('rgMixName'))}</label><input id="rgMixName" type="text" value="${esc(mix.name)}"></div>
          <button class="ghost" id="rgMixAdd">+ ${esc(t('rgMixAdd'))}</button>${s.mixes.length > 1 ? `<button class="ghost" id="rgMixDel" aria-label="${esc(t('remove'))}">✕</button>` : ''}</div>
        <div class="row"><button class="ghost" id="rgCopy"${mix.filters.length ? '' : ' disabled'}>${esc(t('rgCopy'))}</button><button class="ghost" id="rgClear"${mix.filters.length ? '' : ' disabled'}>${esc(t('rgClear'))}</button></div></div>
        <h2 style="margin:14px 0 6px">${esc(t('rgFilters'))} <span class="num" id="rgCount">${mix.filters.length}/${s.maxF}</span></h2>
        <div id="rgTbl">${this.table(s)}</div><div id="rgWarn">${this.warns(s)}</div></div></div>
      <div class="grid" style="gap:16px">
      <div class="card"><h2>${esc(t('rgHow'))}</h2><ol class="steps">${steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol></div>
      <div class="card"><h2>${esc(t('rgSet'))}</h2>
        <label>${esc(t('refSource'))}</label>${seg('refSrc', s.refSrc, [['none', t('rgMicOnly')], ['input', t('rgRefTrack')], ['gen', t('navGen')]])}
        <p class="note" style="margin-top:6px">${esc(t('rgRef_' + s.refSrc))}</p>
        <label>${esc(t('rgSens'))}</label>${seg('sens', s.sens, [['low', t('rgLow')], ['normal', t('rgNorm')], ['high', t('rgHigh')]])}<div style="height:12px"></div>
        ${field('console', t('rgConsole'), s.console, { opts: Object.keys(CONSOLES).map(k => [k, t('con_' + k)]) })}
        <div class="grid g2">${field('qMax', t('qMax'), s.qMax, { min: 1, max: 40 })}${field('maxF', t('rgMaxF'), s.maxF, { min: 1, max: 16, step: 1 })}</div>
        <p class="note" style="margin-top:0">${esc(t('rgQNote').replace('{q}', fx(rgQ(s), 1)))}</p>
        ${s.ignore.length ? `<p class="note">${esc(t('rgIgnored'))}: <span class="num">${s.ignore.map(f => fLab(f)).join(' · ')}</span> Hz <button class="ghost" id="rgIgnClr" style="min-height:30px;padding:2px 10px">${esc(t('rgClear'))}</button></p>` : ''}</div>
      <div class="card"><h2>${esc(t('navPag'))}</h2><div class="grid g2">${stat(t('margin'), (pg.m >= 0 ? '+' : '') + fx(pg.m, 1) + ' dB', pg.m >= 0 ? '' : 'bad')}${stat(t('pag'), fx(pg.pag, 1) + ' dB')}</div>
        <p class="note">${esc(t('rgPagNote'))} <a href="#pag">${esc(t('navPag'))}</a></p></div></div></div>
    ${theory(S.lang === 'ar' ? 'يبحث ميزان في طيف المايك (FFT بحجم 8192، كل 100 ms تقريباً) عن قمة ضيقة: أعلى من وسيط ثلث الأوكتاف حولها بـ 11 إلى 20 dB حسب الحساسية، وتنخفض 8 dB على بعد 1/24 أوكتاف. يتابعها عبر الزمن، ويعدّها تغذية راجعة إذا بقي ترددها ثابتاً (انحراف أقل من 1/96 أوكتاف) وبروزها عن محيطها ينمو أسرع من 3 dB/ث، أو بقيت بارزة أكثر من ثانية. رفع الفيدر يرفع كل النغمات معاً، أما التغذية الراجعة فتنمو أسرع من غيرها، لذلك يُقاس نمو البروز لا المستوى. مع إشارة تشغيل من خارج الحلقة يتجاهل النغمات الثابتة الموجودة فيها، وبدونها يتجاهل سلاسل الهارمونيات والنغمات التي تعلّمها من المكان. الفلتر المقترح: Q = 14.4 (عُشر أوكتاف) أو أعلى ما يسمح به الميكسر، وعمق −3 dB، ويزيد 3 dB كلما عاد التردد للرنين بعد تطبيقه، حتى −12 dB.' : 'Meezan looks in the mic spectrum (8192-point FFT, about every 100 ms) for a narrow peak: 11 to 20 dB above the median of the surrounding third octave, depending on sensitivity, and 8 dB down within 1/24 octave. It follows the peak over time and calls it feedback when the frequency stays fixed (under 1/96 octave of drift) while its prominence grows faster than 3 dB/s, or stays prominent for over a second. Raising a fader lifts every tone together, while feedback grows faster than the rest, so prominence growth is used, not level. With playback from outside the loop it ignores steady tones in that playback; without it, it ignores harmonic series and tones learned from the room. Suggested filter: Q 14.4 (1/10 octave) or the highest your console allows, −3 dB deep, 3 dB deeper each time the frequency rings again after the filter is applied, down to −12 dB.')}`;
  },
  table(s) {
    const F = rgMix(s).filters; if (!F.length) return `<p class="note">${esc(t('rgNone'))}</p>`;
    const q = rgQ(s), nxt = { proposed: 'applied', applied: 'proposed', again: 'applied' };
    return `<div class="scroll"><table class="tight"><thead><tr><th>#</th><th class="n">${esc(t('fx_fc'))}</th><th class="n">Q</th><th class="n">${esc(t('fx_g'))}</th><th class="n">GEQ</th><th class="n">${esc(t('rgWidth'))}</th><th class="n">${esc(t('rgTimes'))}</th><th>${esc(t('rgState'))}</th><th></th></tr></thead><tbody>
      ${F.map((x, i) => `<tr><td>${i + 1}</td><td class="n"><b>${Math.round(+x.f)} Hz</b></td><td class="n">${fx(q, 1)}</td><td class="n bad">${fx(+x.g, 0)}</td><td class="n">${esc(geqText(+x.f))}</td><td class="n">±${fx(+x.f / q / 2, 0)} Hz</td><td class="n ${+x.n >= 3 ? 'warn' : ''}">${+x.n || 1}</td>
        <td><button class="ghost st-${esc(x.st)}" data-rgs="${i}" data-nx="${nxt[x.st] || 'applied'}" style="min-height:32px;padding:2px 10px">${esc(t('st_' + x.st))}</button></td>
        <td><button class="ghost" data-rgd="${i}" aria-label="${esc(t('remove'))}" style="min-height:32px;padding:2px 8px">✕</button></td></tr>`).join('')}</tbody></table></div>`;
  },
  warns(s) { const ic = { bad: '✕', warn: '!', info: 'i' }; return rgWarn(s).map(([sev, txt]) => `<div class="fnd ${sev}"><i>${ic[sev]}</i><p>${esc(txt)}</p></div>`).join(''); },
  bind(root) {
    const s = rgState(this.def), me = this;
    const draw = canvasIn($('#rgFig', root), (g, W, H) => me.draw(g, W, H, s));
    const spg = $('#rgSpgC', root), spgFit = () => { if (!spg) return; const r = spg.parentElement; spg.width = r.clientWidth; spg.height = r.clientHeight; }; spgFit();
    const wfEl = $('#rgWf', root), WFF = []; for (let i = 0; i < 96; i++) WFF.push(60 * (14000 / 60) ** (i / 95));
    let wf = null; const wfData = () => ({ freqs: WFF, z: RG.wf.length ? RG.wf : [WFF.map(() => -80)], fmin: 60, fmax: 14000, top: RG.wfTop ?? 0, range: 60, t0: t('rgNow'), t1: `−${fx(Math.max(1, RG.wf.length - 1) * 0.1, 1)} s` });
    if (wfEl) { RG.wf = RG.wf || []; wf = M3D.waterfall(wfEl, wfData()); V3D.push(wf); }
    const wfPush = () => { const P = RG.spec; if (!wf || !P || !G.ctx) return; const bw = G.ctx.sampleRate / RG_N, row = WFF.map(f => P[Math.min(P.length - 1, Math.round(f / bw))]);
      const mx = Math.max(...row); RG.wfTop = Math.max(mx, (RG.wfTop ?? mx) - 0.3); RG.wf.unshift(row); if (RG.wf.length > 40) RG.wf.pop(); wf.update(wfData()); };
    const refreshTbl = () => { const F = rgMix(s).filters; $('#rgTbl').innerHTML = me.table(s); $('#rgWarn').innerHTML = me.warns(s); bindRows();
      $('#rgCount').textContent = `${F.length}/${s.maxF}`; $('#rgCopy').disabled = $('#rgClear').disabled = !F.length; };
    const bindRows = () => {
      $$('[data-rgd]', root).forEach(b => b.onclick = () => { rgMix(s).filters.splice(+b.dataset.rgd, 1); RG.full = false; save(); refreshTbl(); draw(); });
      $$('[data-rgs]', root).forEach(b => b.onclick = () => { rgMix(s).filters[+b.dataset.rgs].st = b.dataset.nx; save(); refreshTbl(); draw(); }); };
    bindRows();
    const status = () => { const big = $('#rgBig'), st0 = $('#rgStat'); if (!big) return;
      if (!M.on) { big.textContent = t('rgIdle'); st0.className = 'rgstat'; return; }
      if (performance.now() / 1000 < RG.learnUntil) { big.textContent = t('rgLearning'); st0.className = 'rgstat on'; }
      else if (RG.cur) { big.textContent = `${t('rgRing')} ${ltr(Math.round(RG.cur.f) + ' Hz')}`; st0.className = 'rgstat ring'; }
      else { big.textContent = t('rgListen'); st0.className = 'rgstat on'; }
      const v = M.peak[1], el = $('#rgMt'), tx = $('#rgMv'); if (el) { el.style.width = Math.max(0, Math.min(100, (v + 60) / 60 * 100)) + '%'; el.parentNode.classList.toggle('clip', v > -1); tx.textContent = v > -1 ? t('clip') : fx(v, 0); } };
    const loop = () => { if (!M.on) { RG.raf = 0; status(); return; } RG.raf = requestAnimationFrame(loop); const now = performance.now();
      if (now - RG.last < 95) return; RG.last = now;
      if (rgFrame(s)) { draw(); if (spg) me.spgPush(spg, s); wfPush(); status(); if (RG.dirty) { RG.dirty = false; refreshTbl(); } } };
    const stop = () => { cmpStop(); cancelAnimationFrame(RG.raf); RG.cur = null; $('#rgBtn').textContent = t('rgStart'); $('#rgLearn').disabled = true; status(); };
    $('#rgBtn').onclick = async () => {
      if (RG.starting) return;
      if (M.on) { stop(); return; }
      if (s.refSrc === 'gen' && !G.playing) { M.err = t('rgNeedGen'); $('#rgErr').textContent = M.err; return; }
      RG.tracks = []; RG.avg = null; RG.cur = null; RG.full = false; RG.starting = true; $('#rgBtn').disabled = true;
      let ok = false; try { ok = await cmpStart({ refSrc: s.refSrc === 'none' ? 'none' : s.refSrc }); } catch (e) { M.err = t('noInput'); ok = false; }
      RG.starting = false; $('#rgBtn') && ($('#rgBtn').disabled = false);
      if (cur !== 'ring') { if (M.on) cmpStop(); return; }   // the page changed while the input was opening
      if (!ok) { $('#rgErr').textContent = M.err; return; }
      RG.mono = s.refSrc === 'input' && (M.nch || 1) < 2;   // one-channel input: the "reference" would be the mic itself
      $('#rgErr').textContent = M.err || ''; $('#rgBtn').textContent = t('stop'); $('#rgLearn').disabled = false; if (RG.mono) refreshTbl(); loop();
    };
    $('#rgLearn').onclick = () => { RG.learnUntil = performance.now() / 1000 + 6; toast(t('rgLearning')); };
    const ic = $('#rgIgnClr', root); if (ic) ic.onclick = () => { s.ignore = []; save(); go('ring'); };
    $$('[data-seg]', root).forEach(b => b.onclick = () => { if (M.on && b.dataset.seg === 'refSrc') stop(); s[b.dataset.seg] = b.dataset.v; save(); go('ring'); });   // spgMode keeps listening: go() to the same page does not stop capture
    $$('[data-k]', root).forEach(el => el.addEventListener('change', () => { const k = el.dataset.k;
      if (k === 'console') { s.console = el.value; const p = CONSOLES[el.value]; if (p) { s.maxF = p.bands; s.qMax = p.q; } }
      else { const v = parseFloat(el.value); if (!Number.isFinite(v)) return; s[k] = k === 'maxF' ? Math.max(1, Math.min(16, Math.round(v))) : Math.max(1, Math.min(40, v)); }
      save(); go('ring'); }));
    $('#rgMixSel').onchange = e => { s.mix = +e.target.value; RG.full = false; save(); go('ring'); };
    $('#rgMixName').onchange = e => { rgMix(s).name = e.target.value.trim().slice(0, 40) || rgMix(s).name; save(); go('ring'); };
    $('#rgMixAdd').onclick = () => { s.mixes.push({ name: `${t('rgMixNew')} ${s.mixes.length}`, filters: [] }); s.mix = s.mixes.length - 1; save(); go('ring'); };
    const md = $('#rgMixDel', root); if (md) md.onclick = async () => { if (!(await confirmBox(t('rgMixDelQ')))) return; s.mixes.splice(s.mix || 0, 1); s.mix = 0; save(); go('ring'); };
    $('#rgCopy').onclick = async () => toast((await copyText(rgText(s))) ? t('rgCopied') : '✕');
    $('#rgClear').onclick = async () => { if (!(await confirmBox(t('rgClearQ')))) return; rgMix(s).filters = []; RG.full = false; save(); refreshTbl(); draw(); };
    status(); if (M.on) { $('#rgLearn').disabled = false; loop(); }
  },
  spgPush(cv, s) {   // scrolling spectrogram: time to the left, frequency upward (log), a ring shows as a bright horizontal line
    const P = RG.spec; if (!P || !cv.width) return; const g = cv.getContext('2d'), W = cv.width, H = cv.height, dx = 2;
    g.drawImage(cv, -dx, 0); const bw = G.ctx.sampleRate / RG_N; let mx = -Infinity; for (let k = 2; k < P.length; k++) if (P[k] > mx) mx = P[k];
    for (let y = 0; y < H; y++) { const f = 50 * (16000 / 50) ** (1 - y / H), k = Math.round(f / bw), v = Math.max(0, Math.min(1, (P[Math.min(P.length - 1, k)] - mx + 60) / 60));
      const r = Math.round(255 * Math.min(1, v * 1.6)), gg = Math.round(255 * Math.max(0, v * 1.6 - 0.6)), b = Math.round(60 * (1 - v)); g.fillStyle = `rgb(${r},${gg},${b})`; g.fillRect(W - dx, y, dx, 1); }
  },
  draw(g, W, H, s) {
    g.direction = 'ltr'; const pad = { l: 46, r: 12, t: 30, b: 24 }, fr = [50, 16000], { x, y } = axes(g, W, H, pad, -80, 0, 10, 'dB', fr);
    const q = rgQ(s), bad = css('--bad'), warn = css('--warn');
    rgMix(s).filters.forEach(f => { const X = x(+f.f), w = Math.max(3, x(+f.f * (1 + 1 / (2 * q))) - X), col = f.st === 'proposed' ? warn : bad;
      g.fillStyle = f.st === 'proposed' ? 'rgba(242,179,61,.14)' : 'rgba(255,107,107,.16)'; g.fillRect(X - w, pad.t, 2 * w, H - pad.t - pad.b);
      g.strokeStyle = col; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(X, pad.t); g.lineTo(X, H - pad.b); g.stroke(); g.setLineDash([]);
      g.fillStyle = col; g.font = '600 10.5px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(fLab(+f.f), X, pad.t - 4); });
    const P = RG.spec; if (!P || !G.ctx) { g.fillStyle = css('--muted'); let fz0 = 13; g.font = fz0 + 'px system-ui, sans-serif'; while (fz0 > 9 && g.measureText(t('rgPress')).width > W - 30) { fz0--; g.font = fz0 + 'px system-ui, sans-serif'; } g.textAlign = 'center'; g.fillText(t('rgPress'), W / 2, H / 2); return; }
    const bw = G.ctx.sampleRate / RG_N; let mx = -Infinity; for (let k = 2; k < P.length; k++) if (k * bw >= 50 && k * bw <= 16000 && P[k] > mx) mx = P[k];
    const line = (A, col, lw) => { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); let st0 = false;
      for (let k = Math.ceil(50 / bw); k * bw <= 16000 && k < A.length; k++) { const X = x(k * bw), Y = y(Math.max(-80, A[k] - mx)); st0 ? g.lineTo(X, Y) : g.moveTo(X, Y); st0 = true; } g.stroke(); };
    if (RG.avg) line(RG.avg, css('--muted'), 1.2);
    line(P, css('--accent'), 1.6);
    RG.tracks.forEach(tr => { if (tr.hist.length < 3) return; g.fillStyle = tr === RG.cur ? bad : warn; g.beginPath(); g.arc(x(tr.f), pad.t + 8, tr === RG.cur ? 6 : 4, 0, 7); g.fill(); });
  }
};

/* Alignment: virtual processing on stored traces (gain, polarity, delay) and their acoustic sum, with a search for the best delay and
   polarity over the crossover region. It predicts the result before anything is changed on the real processor. */
V.align = {
  def: { a: 0, b: 1, ga: 0, gb: 0, da: 0, db: 0, pa: 1, pb: 1, f1: 60, f2: 120, res: null },
  traces: () => st('compare', V.compare.def).traces,
  tr(i, g, d, p) { const T = this.traces()[i]; if (!T) return null; d += +T.dly || 0;   // the delay compensation used when the trace was stored is part of its timing
    return T.pts.map(([f, mag, ph, coh]) => { const a = 10 ** ((mag + g) / 20) * p, th = ph * Math.PI / 180 - 2 * Math.PI * f * d / 1000; return { f, re: a * Math.cos(th), im: a * Math.sin(th), coh: coh ?? 1 }; }); },
  calc(s, db = s.db, pb = s.pb) {
    const A = this.tr(s.a, s.ga, s.da, s.pa); let B = this.tr(s.b, s.gb, db, pb); if (!A || !B) return null;
    if (A.length !== B.length || A.some((p, i) => Math.abs(p.f - B[i].f) > p.f * 0.01)) {   // different smoothing: nearest point of B within 3 %
      const Bs = B; B = A.map(p => { const q = Bs.reduce((x, y) => Math.abs(Math.log(y.f / p.f)) < Math.abs(Math.log(x.f / p.f)) ? y : x); return Math.abs(Math.log(q.f / p.f)) < 0.03 ? q : null; });
      if (B.some(q => !q)) return null; }
    return { A, B, sum: A.map((p, i) => ({ f: p.f, re: p.re + B[i].re, im: p.im + B[i].im, coh: Math.min(p.coh, B[i].coh) })) };
  },
  // summation efficiency over the crossover: 20·log(|A+B| / (|A|+|B|)), 0 dB = perfect addition, −3 dB = 90°, below −6 dB = cancelling
  eff(c, f1, f2) { let a = 0, n = 0; c.sum.forEach((p, i) => { if (p.f < f1 || p.f > f2 || p.coh < 0.5) return; const A = c.A[i], B = c.B[i], ma = Math.hypot(A.re, A.im), mb = Math.hypot(B.re, B.im), w = Math.min(ma, mb) / Math.max(ma, mb, 1e-12);   // weighted: where one source dominates the phase hardly matters
      a += w * 20 * Math.log10(Math.hypot(p.re, p.im) / (ma + mb + 1e-12) + 1e-12); n += w; }); return n > 1e-6 ? a / n : null; },
  search(s) {
    const f1 = Math.max(10, +s.f1 || 60), f2 = Math.max(f1 * 1.2, +s.f2 || 120), fc = Math.sqrt(f1 * f2), per = 1000 / fc, res = [];
    const c0 = this.calc(s, 0, 1); if (!c0) return null;
    // only the crossover points, in typed arrays: B rotated by each trial delay, summed with A
    const idx = c0.A.map((p, i) => i).filter(i => c0.A[i].f >= f1 && c0.A[i].f <= f2 && c0.sum[i].coh >= 0.5); if (!idx.length) return null;
    const n = idx.length, F = new Float64Array(n), ar = new Float64Array(n), ai = new Float64Array(n), br = new Float64Array(n), bi = new Float64Array(n), W = new Float64Array(n);
    idx.forEach((i, j) => { F[j] = c0.A[i].f; ar[j] = c0.A[i].re; ai[j] = c0.A[i].im; br[j] = c0.B[i].re; bi[j] = c0.B[i].im; const ma = Math.hypot(ar[j], ai[j]), mb = Math.hypot(br[j], bi[j]); W[j] = Math.min(ma, mb) / Math.max(ma, mb, 1e-12); });
    for (const p of [1, -1]) for (let d = -30; d <= 30.0001; d += 0.02) { let a = 0, wsum = 0;
      for (let j = 0; j < n; j++) { const th = -2 * Math.PI * F[j] * d / 1000, c = Math.cos(th), sn = Math.sin(th), xr = p * (br[j] * c - bi[j] * sn), xi = p * (br[j] * sn + bi[j] * c);
        const m = Math.hypot(ar[j] + xr, ai[j] + xi) / (Math.hypot(ar[j], ai[j]) + Math.hypot(xr, xi) + 1e-12); a += W[j] * 20 * Math.log10(m + 1e-12); wsum += W[j]; }
      if (wsum > 1e-6) res.push({ d: Math.round(d * 100) / 100, p, e: a / wsum }); }
    res.sort((x, y) => y.e - x.e); if (!res.length) return null;
    const best = res[0], alt = res.find(r => (r.p !== best.p ? Math.abs(r.d - best.d) > per * 0.3 : Math.abs(r.d - best.d) > per * 0.7) && r.e > best.e - 1);   // the half-period + flip or one-period alternative
    return { best, alt, fc, per };
  },
  html() {
    const s = st('align', this.def), T = this.traces();
    if (T.length < 2) return `<h1>${esc(t('alTitle'))}</h1><p class="lead">${esc(t('alLead'))}</p><div class="card"><p class="note" style="margin-top:0">${esc(t('alNeed'))}</p><a href="#compare">${esc(t('navCompare'))}</a></div>`;
    trMigrate(T); s.a = trIx(T, s.aid, s.a); s.b = trIx(T, s.bid, s.b); s.aid = T[s.a].id; s.bid = T[s.b].id;
    const c = this.calc(s), e = c ? this.eff(c, +s.f1, +s.f2) : null, opt = sel => T.map((tr, i) => `<option value="${i}"${i === sel ? ' selected' : ''}>${esc(tr.name)}</option>`).join('');
    const box = (k, lab) => `<div class="card"><h2>${esc(lab)}</h2><div class="f"><label for="al_${k}">${esc(t('alTrace'))}</label><select id="al_${k}" data-al="${k}">${opt(s[k])}</select></div>
      <div class="grid g2">${field('g' + k, t('alGain'), s['g' + k], { step: 0.5 })}${field('d' + k, t('alDelay'), s['d' + k], { step: 0.01 })}</div>
      <label>${esc(t('polarity'))}</label>${seg('p' + k, s['p' + k], [[1, t('normal')], [-1, t('inverted')]])}</div>`;
    const r = s.res, fcx = Math.sqrt(+s.f1 * +s.f2);
    let ph = null; if (c) { const i = c.A.reduce((bi, p, j) => Math.abs(Math.log(p.f / fcx)) < Math.abs(Math.log(c.A[bi].f / fcx)) ? j : bi, 0); const d = Math.atan2(c.A[i].im, c.A[i].re) - Math.atan2(c.B[i].im, c.B[i].re); ph = Math.atan2(Math.sin(d), Math.cos(d)) * 180 / Math.PI; }
    return `<h1>${esc(t('alTitle'))}</h1><p class="lead">${esc(t('alLead'))}</p>
    ${c ? '' : `<p class="bad">${esc(t('alGrid'))}</p>`}${(() => { const A = T[s.a], B = T[s.b]; return A && B && (A.dly == null || B.dly == null) ? `<p class="bad">${esc(t('alDly').replace('{a}', fx(A.dly, 2)).replace('{b}', fx(B.dly, 2)))}</p>` : ''; })()}
    <div class="split"><div class="grid" style="gap:12px">
      <div class="fig short" id="alMag" style="min-height:280px"><div class="legend" style="top:8px;bottom:auto"><span style="color:${TRC[0]}">— A</span> · <span style="color:${TRC[2]}">— B</span> · <span style="color:var(--accent)">— ${esc(t('alSum'))}</span></div></div>
      <div class="fig short" id="alPh" style="min-height:200px"><div class="legend" style="top:8px;bottom:auto">${esc(t('phase'))} · <span style="color:${TRC[0]}">A</span> · <span style="color:${TRC[2]}">B</span></div></div>
      <div class="card"><div class="grid g3">${stat(t('alEff'), e == null ? '—' : fx(e, 1) + ' dB', e != null && e < -3 ? 'bad' : 'hero')}${stat(t('alPhDiff') + ' ' + ltr(fx(fcx, 0) + ' Hz'), ph == null ? '—' : fx(ph, 0) + '°')}${stat(t('alDist'), fx((+s.db - +s.da) / 1000 * C(), 2) + ' m')}</div>
        <p class="note">${esc(t('alEffNote'))}</p></div></div>
    <div class="grid" style="gap:12px">${box('a', 'A')}${box('b', 'B')}
      <div class="card"><h2>${esc(t('alXo'))}</h2><div class="grid g2">${field('f1', t('fromHz'), s.f1, { min: 10 })}${field('f2', t('toHz'), s.f2, { min: 20 })}</div>
        <button id="alFind">${esc(t('alFind'))}</button>
        ${r ? `<div class="fnd ok" style="margin-top:10px"><i>✓</i><p>${esc(this.resText(r))}</p></div>${r.alt ? `<div class="fnd info"><i>i</i><p>${esc(this.altText(r))}</p></div>` : ''}<button class="ghost" id="alApply">${esc(t('alApply'))}</button>` : ''}</div></div></div>
    ${theory(S.lang === 'ar' ? 'يحسب ميزان الجمع الصوتي للمنحنيين المحفوظين كما يحدث في الهواء: كل منحنى بمقداره وطوره، مع الكسب والقطبية والتأخير الافتراضي (طور إضافي = −360°·f·t). كفاءة الجمع = 20·log(|A+B| / (|A|+|B|)): صفر يعني جمعاً كاملاً، و−3 dB فرق 90°، وما دون −6 dB إلغاء. البحث يجرّب تأخيرات من −15 إلى +15 ms والقطبيتين في مجال الكروس أوفر. قد يوجد حل ثانٍ على بعد دورة كاملة: اختر الأقرب لفرق المسافة الحقيقي. احفظ المنحنيين في المقارنة الحية بنفس موقع المايك ونفس التنعيم، وكل سماعة وحدها.' : 'Meezan sums the two stored traces as the air does: each with its magnitude and phase, plus the virtual gain, polarity and delay (extra phase = −360°·f·t). Summation efficiency = 20·log(|A+B| / (|A|+|B|)): 0 means full addition, −3 dB a 90° offset, below −6 dB cancellation. The search tries delays from −15 to +15 ms and both polarities over the crossover range. A second solution may sit one full period away: choose the one closest to the real distance difference. Store both traces in Live compare at the same mic position and smoothing, each speaker playing alone.')}`;
  },
  resText(r) { const b = r.best, ar = S.lang === 'ar', rel = b.d - (r.da || 0), d = Math.abs(rel), who = rel >= 0 ? 'B' : 'A';
    return (ar ? `الأفضل: أخّر ${who} بـ ${fx(d, 2)} ms (${fx(d / 1000 * C(), 2)} م)${b.p < 0 ? ' واعكس قطبية B' : ''}. الكفاءة ${fx(b.e, 1)} dB حول ${fx(r.fc, 0)} Hz.` : `Best: delay ${who} by ${fx(d, 2)} ms (${fx(d / 1000 * C(), 2)} m)${b.p < 0 ? ' and invert B' : ''}. Efficiency ${fx(b.e, 1)} dB around ${fx(r.fc, 0)} Hz.`); },
  altText(r) { const a = r.alt, ar = S.lang === 'ar', rel = a.d - (r.da || 0), d = Math.abs(rel), who = rel >= 0 ? 'B' : 'A', flip = a.p !== r.best.p;
    return ar ? `حل آخر قريب: أخّر ${who} بـ ${fx(d, 2)} ms${a.p < 0 ? ' واعكس قطبية B' : ''} (${fx(a.e, 1)} dB). ${flip ? 'الفرق بين الحلين نصف دورة مع عكس القطبية' : 'الفرق بين الحلين دورة كاملة تقريباً'} (الدورة ${fx(r.per, 1)} ms): اختر الأقرب لفرق المسافة الحقيقي بين السماعتين.`
      : `Another close solution: delay ${who} by ${fx(d, 2)} ms${a.p < 0 ? ' and invert B' : ''} (${fx(a.e, 1)} dB). ${flip ? 'The two differ by half a period plus a polarity flip' : 'The two are about one period apart'} (period ${fx(r.per, 1)} ms): choose the one closest to the real distance difference.`; },
  bind(root) {
    const s = st('align', this.def), me = this; if (this.traces().length < 2) return;
    const dm = canvasIn($('#alMag', root), (g, W, H) => me.draw(g, W, H, s, 'mag')), dp = canvasIn($('#alPh', root), (g, W, H) => me.draw(g, W, H, s, 'ph'));
    $$('[data-al]', root).forEach(el => el.onchange = () => { s[el.dataset.al] = +el.value; s[el.dataset.al + 'id'] = (me.traces()[+el.value] || {}).id; s.res = null; save(); go('align'); });
    $$('[data-seg]', root).forEach(b => b.onclick = () => { s[b.dataset.seg] = +b.dataset.v; s.res = null; save(); go('align'); });
    $$('[data-k]', root).forEach(el => el.addEventListener('change', () => { const v = parseFloat(el.value); if (!Number.isFinite(v)) return; const k = el.dataset.k;
      s[k] = k[0] === 'd' ? Math.max(-50, Math.min(50, v)) : k[0] === 'g' ? Math.max(-40, Math.min(40, v)) : Math.max(10, Math.min(20000, v)); s.res = null; save(); go('align'); }));
    $('#alFind').onclick = () => { const r = me.search(s); if (!r) { toast(t('alGrid')); return; } r.da = +s.da || 0; r.pa = s.pa; s.res = r; save(); go('align'); };
    const ap = $('#alApply', root); if (ap) ap.onclick = () => { const b = s.res.best, rel = Math.round((b.d - (s.res.da || 0)) * 100) / 100; if (rel >= 0) { s.da = 0; s.db = rel; } else { s.da = -rel; s.db = 0; } s.pa = s.res.pa ?? s.pa; s.pb = b.p; s.res = null; save(); go('align'); };
  },
  draw(g, W, H, s, kind) {
    g.direction = 'ltr'; const c = this.calc(s), pad = { l: 46, r: 12, t: 26, b: 24 }, fr = [20, 20000];
    const ax = kind === 'mag' ? axes(g, W, H, pad, -30, 18, 6, 'dB', fr) : axes(g, W, H, pad, -180, 180, 90, '°', fr); if (!c) return;
    g.fillStyle = 'rgba(60,199,184,.10)'; g.fillRect(ax.x(Math.max(20, +s.f1)), pad.t, ax.x(Math.min(20000, +s.f2)) - ax.x(Math.max(20, +s.f1)), H - pad.t - pad.b);
    const line = (P, col, lw, fn) => { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); let pen = false, prev = null;
      P.forEach(p => { if (p.coh < 0.3) { pen = false; return; } const v = fn(p); const X = ax.x(p.f), Y = ax.y(Math.max(kind === 'mag' ? -30 : -180, Math.min(kind === 'mag' ? 18 : 180, v)));
        if (pen && kind === 'ph' && Math.abs(v - prev) > 180) pen = false; pen ? g.lineTo(X, Y) : g.moveTo(X, Y); pen = true; prev = v; }); g.stroke(); };
    const mag = p => 20 * Math.log10(Math.hypot(p.re, p.im) + 1e-12), ph = p => Math.atan2(p.im, p.re) * 180 / Math.PI;
    if (kind === 'mag') { line(c.A, TRC[0], 1.4, mag); line(c.B, TRC[2], 1.4, mag); line(c.sum, css('--accent'), 2.4, mag); }
    else { line(c.A, TRC[0], 1.6, ph); line(c.B, TRC[2], 1.6, ph); }
  }
};

/* ---------- Loudspeaker directivity model (from nominal coverage; not a measurement) ----------
   Above the pattern-control frequency fc the −6 dB beamwidth is the nominal one; below it the pattern widens as (fc/f)^0.9.
   Level off axis: −6·((θh/(bwH/2))² + (θv/(bwV/2))²) dB, limited to −30 dB. Subs: omni or cardioid. */
const SPK = {
  pt90x60: { h: 90, v: 60, fc: 1500, kind: 'horn' }, pt60x40: { h: 60, v: 40, fc: 2000, kind: 'horn' }, pt120x60: { h: 120, v: 60, fc: 1200, kind: 'horn' },
  col: { h: 120, v: 20, fc: 1800, kind: 'horn' }, line: { h: 100, v: 10, fc: 1500, kind: 'horn' }, sub: { kind: 'omni' }, subc: { kind: 'card' }
};
function bwAt(nom, fc, f) { return Math.min(320, nom * Math.max(1, (fc / f) ** 0.9)); }
function dirDb(type, az, el, f) {   // az/el in radians from the speaker axis; az + = to the right, el + = up
  const m = SPK[type] || SPK.pt90x60;
  if (m.kind === 'omni') return 0;
  const cosA = Math.cos(az) * Math.cos(el);
  if (m.kind === 'card') return Math.max(-30, 20 * Math.log10(Math.max(0.03, 0.5 + 0.5 * cosA)));
  const h = bwAt(m.h, m.fc, f) * Math.PI / 360, v = bwAt(m.v, m.fc, f) * Math.PI / 360;
  return Math.max(-30, -6 * ((az / h) ** 2 + (el / v) ** 2));
}
function dirStats(type, f) {   // −6 dB beamwidths and directivity index / Q by integrating the model over the sphere
  const m = SPK[type] || SPK.pt90x60; let s = 0, w = 0;
  for (let j = 0; j < 90; j++) { const el = -Math.PI / 2 + (j + 0.5) / 90 * Math.PI, ce = Math.cos(el);
    for (let i = 0; i < 180; i++) { const az = -Math.PI + (i + 0.5) / 180 * 2 * Math.PI; s += 10 ** (dirDb(type, az, el, f) / 10) * ce; w += ce; } }
  const Q = 1 / (s / w);
  return { h: m.kind === 'horn' ? bwAt(m.h, m.fc, f) : 360, v: m.kind === 'horn' ? bwAt(m.v, m.fc, f) : 360, Q, di: 10 * Math.log10(Q) };
}
// a main speaker's aim: by default towards the centre line at 60 % of the room depth, ear height 1.2 m
function aimOf(p, P) { const tx = P.W / 2, ty = P.L * 0.6; return { az: p.aim != null ? p.aim * Math.PI / 180 : Math.atan2(tx - p.x, Math.max(0.5, ty - p.y)), el: Math.atan2(1.2 - (p.z ?? 3), Math.hypot(tx - p.x, ty - p.y)) }; }
function relAngles(p, P, x, y, z) {   // direction to a point relative to the speaker's aim
  const a = aimOf(p, P), dx = x - p.x, dy = y - p.y, dz = z - (p.z ?? 3), az = Math.atan2(dx, dy) - a.az, el = Math.atan2(dz, Math.hypot(dx, dy)) - a.el;
  return { az: Math.atan2(Math.sin(az), Math.cos(az)), el, d: Math.max(0.3, Math.hypot(dx, dy, dz)) };
}

/* ---------- Cumulative spectral decay (waterfall) from an impulse response ---------- */
function csdOf(ir, fs) {
  const nt = 24, dt = 0.015, win = Math.round(fs * 0.3), N = pow2(win * 2), fr = []; for (let i = 0; i < 64; i++) fr.push(20 * 1000 ** (i / 63));
  const z = []; let ref = -Infinity;
  for (let k = 0; k < nt; k++) { const s0 = Math.round(k * dt * fs); if (s0 + 32 >= ir.length) break;
    const re = new Float64Array(N), im = new Float64Array(N), n = Math.min(win, ir.length - s0);
    for (let i = 0; i < n; i++) re[i] = ir[s0 + i] * (i > n * 0.7 ? 0.5 + 0.5 * Math.cos(Math.PI * (i - n * 0.7) / (n * 0.3)) : 1);
    fft(re, im, false); const bw = fs / N;
    const row = fr.map(f => { const a = Math.max(1, Math.floor(f / 2 ** (1 / 12) / bw)), b = Math.max(a, Math.ceil(f * 2 ** (1 / 12) / bw)); let p = 0; for (let j = a; j <= Math.min(N / 2 - 1, b); j++) p += re[j] * re[j] + im[j] * im[j]; return 10 * Math.log10(p / (b - a + 1) + 1e-30); });
    if (!k) ref = Math.max(...row); z.push(row.map(v => Math.round((v - ref) * 10) / 10)); }
  return { freqs: fr.map(f => Math.round(f * 10) / 10), dt: dt * 1000, z };
}

/* ---------- Loudspeaker dispersion page: 3D balloon from the model, H and V polar plots, Q for the room ---------- */
V.spk = {
  def: { type: 'pt90x60', f: 2000 },
  html() {
    const s = st('spk', this.def), d = dirStats(s.type, s.f), ok = window.M3D && M3D.ok;
    return `<h1>${esc(t('spTitle'))}</h1><p class="lead">${esc(t('spLead'))}</p>
    <div class="split"><div class="grid" style="gap:16px">
      <div class="fig v3d" id="spBal" style="min-height:420px">${ok ? '' : `<p class="note" style="padding:20px">${esc(t('no3d'))}</p>`}<div class="legend">${esc(t('v3dHint'))}</div></div>
      <div class="grid g2"><div class="fig short" id="spH" style="min-height:260px"><div class="legend" style="top:8px;bottom:auto">${esc(t('spHcut'))}</div></div><div class="fig short" id="spV" style="min-height:260px"><div class="legend" style="top:8px;bottom:auto">${esc(t('spVcut'))}</div></div></div></div>
      <div class="grid" style="gap:16px"><div class="card"><h2>${esc(t('spType'))}</h2>${field('type', t('spType'), s.type, { opts: Object.keys(SPK).map(k => [k, t('spk_' + k)]) })}
        <label>${esc(t('spBand'))}</label>${seg('f', String(s.f), [125, 250, 500, 1000, 2000, 4000, 8000].map(f => [String(f), fLab(f)]))}</div>
        <div class="card"><div class="grid g2">${stat(t('spBwH'), d.h >= 360 ? '360°' : fx(d.h, 0) + '°')}${stat(t('spBwV'), d.v >= 360 ? '360°' : fx(d.v, 0) + '°')}${stat('Q', fx(d.Q, 1), 'hero')}${stat(t('spDI'), fx(d.di, 1) + ' dB')}</div>
          <button id="spUse" style="margin-top:12px">${esc(t('spUse'))}</button><p class="note">${esc(t('spNote'))}</p></div>
        <div class="card"><h2>${esc(t('spScale'))}</h2><div class="cbarH"><i></i></div><div class="row" style="justify-content:space-between"><span class="num">−30 dB</span><span class="num">−15</span><span class="num">0 dB</span></div></div></div></div>
    ${theory(S.lang === 'ar' ? 'المجسّم يبيّن مستوى السماعة في كل اتجاه: البعد عن المركز واللون يساويان المستوى من 0 إلى −30 dB. النموذج مبني على زاوية التغطية الاسمية (−6 dB): فوق تردد التحكم بالنمط يثبت عرض الحزمة، وتحته يتسع تدريجياً لأن الطول الموجي يصبح أكبر من البوق. معامل التوجيه Q = 1 / متوسط الطاقة على الكرة، ومؤشر التوجيه DI = 10·log Q، ويدخلان في حساب المسافة الحرجة. هذا تقدير تعليمي، وليس بديلاً عن بيانات المصنّع أو القياس.' : 'The balloon shows the speaker level in every direction: distance from the centre and colour both equal the level from 0 to −30 dB. The model is built from the nominal (−6 dB) coverage: above the pattern-control frequency the beamwidth holds, below it the pattern widens because the wavelength grows larger than the horn. Directivity factor Q = 1 / mean power over the sphere, and directivity index DI = 10·log Q; both feed the critical distance. This is a teaching estimate, not a replacement for manufacturer data or measurement.')}`;
  },
  bind(root) {
    const s = st('spk', this.def), me = this, fn = (az, el) => dirDb(s.type, az, el, s.f);
    if (window.M3D && M3D.ok) { const h = M3D.balloon($('#spBal', root), fn, { front: t('spFront'), up: t('spUp') }); V3D.push(h); }
    canvasIn($('#spH', root), (g, W, H) => me.polar(g, W, H, a => fn(a, 0)));
    canvasIn($('#spV', root), (g, W, H) => me.polar(g, W, H, a => fn(Math.abs(a) > Math.PI / 2 ? Math.PI : 0, Math.abs(a) > Math.PI / 2 ? Math.sign(a) * (Math.PI - Math.abs(a)) : a)));
    $$('[data-seg]', root).forEach(b => b.onclick = () => { s[b.dataset.seg] = +b.dataset.v; save(); go('spk'); });
    $$('[data-k]', root).forEach(el => el.addEventListener('change', () => { s[el.dataset.k] = el.value; save(); go('spk'); }));
    $('#spUse', root).onclick = () => { const r = st('room', V.room.def); r.Q = Math.round(dirStats(s.type, 2000).Q * 10) / 10; r.plan.spk.forEach(p => { if (p.k !== 'S' && SPK[s.type].kind === 'horn') p.type = s.type; if (p.k === 'S' && SPK[s.type].kind !== 'horn') p.type = s.type; }); save(); toast(t('spUsed').replace('{q}', fx(r.Q, 1))); };
  },
  polar(g, W, H, fn) {   // polar plot, 0° up, rings every 6 dB
    g.direction = 'ltr'; g.clearRect(0, 0, W, H); const cx = W / 2, cy = H / 2 + 8, R = Math.min(W, H - 30) / 2 - 10, r = db => R * Math.max(0, (db + 30) / 30);
    g.strokeStyle = css('--grid'); g.fillStyle = css('--muted'); g.font = '11px system-ui, sans-serif'; g.textAlign = 'center';
    for (let db = 0; db >= -30; db -= 6) { g.beginPath(); g.arc(cx, cy, r(db), 0, 7); g.stroke(); if (db > -30) g.fillText(db + '', cx + 4, cy - r(db) + 12); }
    for (let a = 0; a < 360; a += 30) { const t0 = a * Math.PI / 180; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + R * Math.sin(t0), cy - R * Math.cos(t0)); g.stroke(); }
    g.strokeStyle = css('--accent'); g.lineWidth = 2.2; g.beginPath();
    for (let i = 0; i <= 360; i++) { const a = (i - 180) * Math.PI / 180, rr = r(Math.max(-30, fn(a))), X = cx + rr * Math.sin(a), Y = cy - rr * Math.cos(a); i ? g.lineTo(X, Y) : g.moveTo(X, Y); }
    g.stroke(); g.lineWidth = 1;
  }
};

/* ---------- Room 3D: plane layers ---------- */
function roomLayer(s, P, layer, opt) {
  const W = P.W, L = P.L, nx = Math.max(12, Math.min(48, Math.round(W / 0.5) + 1)), ny = Math.max(12, Math.min(48, Math.round(L / 0.5) + 1)), vals = new Float32Array(nx * ny), c = C();
  const spk = s.plan.spk, mains = spk.filter(p => p.k !== 'S'), subs = spk.filter(p => p.k === 'S'), outd = spaceOf() === 'outdoor', z = 1.2;
  const at = (i, j) => [i / (nx - 1) * W, j / (ny - 1) * L];
  if (layer === 'cov') {   // direct sound from the mains: inverse square + directivity, powers added (no interference ripple)
    const f = opt.band || 2000; let mx = -Infinity;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const [x, y] = at(i, j); let p = 0;
      mains.forEach(m => { const a = relAngles(m, P, x, y, z); p += 10 ** ((dirDb(m.type || 'pt90x60', a.az, a.el, f) - 20 * Math.log10(a.d)) / 10); });
      const v = 10 * Math.log10(p + 1e-12); vals[j * nx + i] = v; if (v > mx) mx = v; }
    for (let k = 0; k < vals.length; k++) vals[k] -= mx;
    return { nx, ny, vals, kind: 'level', lo: -24, hi: 0, z, unit: 'dB' };
  }
  if (layer === 'bass') {   // subs at one frequency: modal sum indoors, free field outdoors; each sub with its delay and polarity
    const f = opt.f || 63, w = 2 * Math.PI * f, k = w / c, modes = outd ? null : roomModes(P.L, P.W, P.H, Math.max(250, f * 2)), T = P.bands[0].ey;
    let sum = 0; const ph = sb => { const d = (+sb.dly || 0) / 1000, sg = sb.pol === -1 ? -1 : 1; return [sg * Math.cos(-w * d), sg * Math.sin(-w * d)]; };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const [x, y] = at(i, j); let re = 0, im = 0;
      subs.forEach(sb => { const [pr, pi] = ph(sb); let hr, hi;
        if (outd) { const d = Math.max(0.3, Math.hypot(x - sb.x, y - sb.y, z - (sb.z ?? 0.4))); hr = Math.cos(-k * d) / d; hi = Math.sin(-k * d) / d; }
        else { const h = modalAt(P, modes, { x: sb.x, y: sb.y, z: sb.z ?? 0.4 }, { x, y, z }, [f], T); hr = h.re[0]; hi = h.im[0]; }
        re += hr * pr - hi * pi; im += hr * pi + hi * pr; });
      const v = 10 * Math.log10(re * re + im * im + 1e-60); vals[j * nx + i] = v; sum += v; }
    const mu = sum / vals.length; for (let q = 0; q < vals.length; q++) vals[q] -= mu;
    return { nx, ny, vals, kind: 'level', lo: -15, hi: 9, z, unit: 'dB' };
  }
  if (layer === 'mode') {   // pressure pattern of one room mode at ear height, −1 … +1, breathing with cos(ωt)
    const [a, b, zz] = opt.n || [1, 0, 0], cz = Math.cos(zz * Math.PI * z / P.H);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const [x, y] = at(i, j); vals[j * nx + i] = Math.cos(a * Math.PI * y / P.L) * Math.cos(b * Math.PI * x / P.W) * cz; }
    return { nx, ny, vals, kind: 'signed', lo: -1, hi: 1, z, animate: true };
  }
  return null;
}
// value of a layer at a seat (for the seat colour and label)
function layerAt(pl, P, x, y) { if (!pl) return null; const i = Math.round(x / P.W * (pl.nx - 1)), j = Math.round(y / P.L * (pl.ny - 1)); return pl.vals[Math.max(0, Math.min(pl.ny - 1, j)) * pl.nx + Math.max(0, Math.min(pl.nx - 1, i))]; }
const V3D = [];   // open 3D views, released on every page change

/* ---------- router ---------- */
let cur = '';
function go(view) {
  if (!V[view]) view = 'project';
  observers.forEach(o => o.disconnect()); observers = []; cancelAnimationFrame(G.raf);
  cancelAnimationFrame(RG.raf); while (V3D.length) { try { V3D.pop().dispose(); } catch (e) {} }
  if (M.on && view !== cur) { cmpStop(); RG.cur = null; }
  cur = view; const root = $('#view');
  try { root.innerHTML = V[view].html(); V[view].bind(root); }
  catch (e) { console.error(e); root.innerHTML = `<div class="card"><h2>${esc(t('pageErr'))}</h2><p class="note">${esc(String(e && e.message || e))}</p><button id="errHome">${esc(t('navProject'))}</button></div>`; const b = $('#errHome'); if (b) b.onclick = () => go('project'); }
  renderNav(view); renderTop(); $('#side').classList.remove('open');
  if (location.hash.slice(1) !== view) history.replaceState(null, '', '#' + view);
}
window.addEventListener('hashchange', () => { const v = location.hash.slice(1); if (v !== cur) go(v); });
$('#langBtn').onclick = () => { S.lang = S.lang === 'en' ? 'ar' : 'en'; save(); applyLang(); go(cur); };
$('#themeBtn').onclick = () => { S.theme = S.theme === 'dark' ? 'light' : 'dark'; save(); applyTheme(); go(cur); };
$('#menuBtn').onclick = () => $('#side').classList.toggle('open');
applyLang(); applyTheme();
go(location.hash.slice(1) || (S.projects.length ? 'project' : 'project'));
}
