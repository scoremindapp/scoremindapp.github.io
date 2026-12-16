// ScoreMind · SOLO PÁGINA DE PRUEBA (prueba.html). Cambios para revisar antes de pasarlos a la app real.
window.SM_PRUEBA = true;   // activa en volt.js los cambios que están en prueba
(function () {
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nom = (g, k) => k === 'h' ? g.home : k === 'a' ? g.away : 'Empate';

  // 1) Cuadro "Veredicto IA" de arriba: en partidos parejos muestra la jugada segura y debajo el posible ganador.
  function veredicto() {
    const el = $('gauge'); if (!el || el.hidden) return;
    const s = window.SMD && SMD(), g = s && s.cur; if (!g || !g.ia || !g.ia.prob || !window.SMPick) return;
    const pk = SMPick(g); if (!pk || pk.tipo === 'ganador') return;
    const k = g.ia.ganador, firma = g.id + '|' + pk.nombre;
    if (el.dataset.pk === firma && el.querySelector('.gpg')) return;
    el.dataset.pk = firma;
    const v = Math.round(pk.prob), C = 2 * Math.PI * 52;
    const arco = el.querySelector('.g1'); if (arco) arco.setAttribute('stroke-dasharray', `${(C * v / 100).toFixed(1)} ${C.toFixed(1)}`);
    const gt = el.querySelector('.gt'); if (gt) gt.innerHTML = `<b>${v}%</b><small>JUGADA SEGURA</small>`;
    const gv = el.querySelector('.gv');
    if (gv) gv.innerHTML = `<small>VEREDICTO IA</small><b>🎯 ${esc(pk.nombre)}</b><span class="gpg">🏆 Posible ganador: <b>${esc(nom(g, k))}</b> ${Math.round(g.ia.prob[k])}%</span>`;
  }

  // 2) Top Seguros (usuarios básicos): los 2 regalos del día juntos en una combinada gratis de 2 jugadas.
  function comboGratis() {
    const z = $('zvip'); if (!z || z.hidden || !window.SMPick) return;
    const vip = !!(window.SMAuth && SMAuth.esVip && SMAuth.esVip());
    const h = [...z.querySelectorAll('h2.zv-s')].find(x => /Regalos del día/.test(x.textContent));
    if (vip || !h || z.querySelector('.zv-cg')) return;
    const D = window.SMD && SMD().D, regs = ((D && D.games) || []).filter(g => g.regalo && g.ia && g.ia.prob);
    if (regs.length < 2) return;
    const picks = regs.slice(0, 2).map(g => ({ g, pk: SMPick(g) })).filter(x => x.pk);
    if (picks.length < 2) return;
    const tot = picks.reduce((s, x) => s * x.pk.prob / 100, 1);
    const box = document.createElement('div'); box.className = 'zv-cg';
    box.innerHTML = `<h2 class="zv-s">🎁 Combinada gratis del día</h2><p class="zv-i">Las 2 jugadas regaladas de hoy juntas. Para ganarla tienen que salir las dos.</p>
      ${picks.map(({ g, pk }) => `<div class="zv-cgi"><span class="zv-l">${esc(g.league || '')} · ${esc(g.time || '')}</span><b>${esc(g.home)} vs ${esc(g.away)}</b>
        <div><span>🎯 ${esc(pk.nombre)}</span><b>${Math.round(pk.prob)}%</b></div>${pk.tipo !== 'ganador' ? `<small>🏆 Posible ganador: ${esc(nom(g, g.ia.ganador))} ${Math.round(g.ia.prob[g.ia.ganador])}%</small>` : ''}</div>`).join('')}
      <div class="zv-cb">Probabilidad de que salgan las dos: <b>${Math.round(tot * 100)}%</b><small>Juega con responsabilidad.</small></div>
      <button class="zv-cta" data-vip="1">Hazte VIP para la combinada completa del día</button>`;
    h.parentNode.insertBefore(box, h);
  }

  const css = document.createElement('style');
  css.textContent = `#gauge .gv .gpg{display:block;margin-top:6px;font-size:13px;font-weight:500;color:#c3d0ea}#gauge .gv .gpg b{font-size:14px;display:inline;color:#fff}
.zv-cg{margin-bottom:6px}.zv-cgi{border:1px solid rgba(172,206,66,.35);border-radius:14px;padding:11px 13px;margin:8px 0;background:rgba(172,206,66,.06)}
.zv-cgi>b{display:block;font-size:15px;margin:2px 0 6px}.zv-cgi div{display:flex;justify-content:space-between;gap:10px;font-weight:700}.zv-cgi div b{color:#acce42;font-size:18px}
.zv-cgi small{display:block;color:#93a4c3;margin-top:4px;font-size:12.5px}`;
  document.head.appendChild(css);

  let pend = false;
  const tick = () => { if (pend) return; pend = true; requestAnimationFrame(() => { pend = false; veredicto(); comboGratis(); }); };
  const iniciar = () => new MutationObserver(tick).observe(document.body, { childList: true, subtree: true });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();

// ===== Soporte técnico (todos los usuarios) y espacios para anuncios (solo usuarios sin VIP) — EN PRUEBA =====
(function () {
  const $ = id => document.getElementById(id);
  const SOPORTE = 'asyteocompanyyustiz@gmail.com';
  // Cuando tengas el código de Adsterra se pone aquí: { key: 'xxxx', w: 320, h: 50, src: 'https://.../invoke.js' }
  const ADS = window.SM_ADS || { key: '79531f0bdfb4e8350ffe01a9da445ebc', w: 320, h: 50, src: 'https://bauval.org/22/79531f0bdfb4e8350ffe01a9da445ebc' };

  function soporte() {
    const um = $('um'); if (!um || $('smsop')) return;
    const b = document.createElement('a'); b.id = 'smsop'; b.className = 'smsop'; b.textContent = '✉️ Contactar soporte técnico';
    b.addEventListener('click', () => {
      const u = window.SMAuth && SMAuth.st.user, vip = window.SMAuth && SMAuth.esVip && SMAuth.esVip();
      const cuerpo = `Hola, necesito ayuda con ScoreMind.\n\nCuéntanos qué pasó:\n\n\n---\nCuenta: ${u ? u.email : 'sin sesión'}\nPlan: ${vip ? 'VIP' : 'Gratis'}\nTeléfono/navegador: ${navigator.userAgent.slice(0, 120)}`;
      b.href = `mailto:${SOPORTE}?subject=${encodeURIComponent('Soporte ScoreMind')}&body=${encodeURIComponent(cuerpo)}`;
    });
    const uo = $('uo'); if (uo && uo.parentNode === um) um.insertBefore(b, uo.nextSibling); else um.appendChild(b);
  }

  const esVip = () => !!(window.SMAuth && SMAuth.esVip && SMAuth.esVip());
  function slot() {
    const d = document.createElement('div'); d.className = 'adsm';
    if (ADS && ADS.key) {
      const f = document.createElement('iframe');
      f.width = ADS.w; f.height = ADS.h; f.setAttribute('scrolling', 'no'); f.style.border = '0';
      f.src = 'anuncio.html?v=1';
      d.appendChild(f);
    } else if (window.SM_PRUEBA) {
      d.innerHTML = '<div class="adph">Aquí va un anuncio · 320 × 50</div>';
    } else return null;
    return d;
  }
  function anuncios() {
    const vip = esVip();
    document.querySelectorAll('.adsm').forEach(a => { if (vip) a.remove(); });
    if (vip) return;
    const list = $('list');
    if (list && !list.querySelector(':scope > .adsm')) {
      const bloques = list.querySelectorAll(':scope > .lgb');
      bloques.forEach(b => { const s = slot(); if (s) b.after(s); });   // un anuncio debajo de cada liga
    }
    const pp = document.querySelector('.fpp[data-p="partido"]');
    if (pp && !pp.hidden && !pp.querySelector('.adsm')) { const s = slot(); if (s) pp.appendChild(s); }
  }

  const css = document.createElement('style');
  css.textContent = `.smsop{display:block;width:100%;margin-top:10px;text-align:center;background:rgba(63,163,185,.12);border:1px solid rgba(63,163,185,.45);color:#7fd3e6;border-radius:10px;padding:9px;font:700 14px Inter,system-ui,sans-serif;cursor:pointer;text-decoration:none}
.adsm{margin:14px auto;text-align:center;max-width:340px}.adsm small{display:block;color:#5d6f91;font-size:10.5px;letter-spacing:.6px;text-transform:uppercase;margin-bottom:4px}
.adsm iframe{display:block;margin:0 auto;max-width:100%}.adph{height:50px;border:1px dashed rgba(147,164,195,.5);border-radius:8px;display:flex;align-items:center;justify-content:center;color:#93a4c3;font-size:13px;background:rgba(255,255,255,.03)}`;
  document.head.appendChild(css);
  let pend = false;
  const tick = () => { if (pend) return; pend = true; setTimeout(() => { pend = false; soporte(); anuncios(); }, 120); };
  const iniciar = () => { new MutationObserver(tick).observe(document.body, { childList: true, subtree: true }); tick(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();

// ===== Últimos enfrentamientos entre los dos equipos (pestaña Partido) — EN PRUEBA =====
(() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const CACHE = {}, PEND = {};
  const fecha = d => { try { return new Date(d).toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit', year: '2-digit' }); } catch (e) { return ''; } };
  const corto = (n, ab) => (n && n.length > 16 && ab) ? ab : n;

  async function traer(g) {
    if (CACHE[g.eid] !== undefined) return CACHE[g.eid];
    if (PEND[g.eid]) return PEND[g.eid];
    PEND[g.eid] = (async () => {
      let out = null;
      try {
        if (window.SM_H2H_DEMO && window.SM_H2H_DEMO[g.eid]) { out = window.SM_H2H_DEMO[g.eid]; }
        else if (g.ruta && g.eid && !/^(tsdb|mlbapi)$/.test(g.ruta)) {
          const s = await (await fetch(`https://site.api.espn.com/apis/site/v2/sports/${g.ruta}/summary?event=${encodeURIComponent(g.eid)}`)).json();
          const ser = (s.seasonseries || []).find(x => (x.events || []).length) || null;
          if (ser) {
            const evs = ser.events.filter(e => (e.statusType || {}).completed || e.status === 'post')
              .sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 5)
              .map(e => ({ date: e.date, c: (e.competitors || []).map(c => ({ id: (c.team || {}).id, n: (c.team || {}).shortDisplayName || (c.team || {}).displayName, full: (c.team || {}).displayName, lado: c.homeAway, gol: c.score, gana: !!c.winner })) }));
            out = { tipo: ser.type, evs };
          }
        }
      } catch (e) { out = null; }
      CACHE[g.eid] = out; delete PEND[g.eid];
      return out;
    })();
    return PEND[g.eid];
  }

  function html(g, d) {
    if (!d || !d.evs.length) return '';
    const tot = {}, nom = {}, full = {}; let emp = 0;
    for (const e of d.evs) {
      for (const c of e.c) { nom[c.id] = nom[c.id] || c.n; full[c.id] = full[c.id] || c.full || c.n; tot[c.id] = tot[c.id] || 0; }
      const w = e.c.find(c => c.gana);
      if (w) tot[w.id]++; else emp++;
    }
    const ids = Object.keys(tot).slice(0, 2).sort((x, y) => (full[y] === g.home) - (full[x] === g.home));
    const filas = d.evs.map(e => {
      const L = e.c.find(c => c.lado === 'home') || e.c[0], V = e.c.find(c => c.lado === 'away') || e.c[1] || {};
      const w = e.c.find(c => c.gana);
      const res = w ? `<span class="h2w">Ganó ${esc(w.n)}</span>` : '<span class="h2e">Empate</span>';
      return `<div class="h2r"><small>${esc(fecha(e.date))}</small><span class="h2m"><span>${esc(L.n)}</span><b>${esc(L.gol ?? '-')} - ${esc(V.gol ?? '-')}</b><span>${esc(V.n)}</span></span>${res}</div>`;
    }).join('');
    const tit = d.tipo === 'head-to-head' ? `Últimos ${d.evs.length} partidos entre los dos` : 'Partidos entre los dos esta temporada';
    const res = ids.length === 2 ? `<div class="h2t"><span><b>${tot[ids[0]]}</b>${esc(nom[ids[0]])}</span><span><b>${emp}</b>Empates</span><span><b>${tot[ids[1]]}</b>${esc(nom[ids[1]])}</span></div>` : '';
    return `<section class="sec h2h"><h3>Cara a cara</h3><p class="muted" style="margin:0 0 8px">${tit}. El más reciente arriba.</p>${res}${filas}</section>`;
  }

  let ultimo = null, ocupado = false;
  async function pintar() {
    const st = window.SMD && window.SMD(); const g = st && st.cur;
    const forma = document.getElementById('fpforma'); if (!forma || !g) return;
    let box = document.getElementById('fph2h');
    if (!box) { box = document.createElement('div'); box.id = 'fph2h'; forma.after(box); ultimo = null; }
    else if (box.previousElementSibling !== forma) forma.after(box);
    if (ultimo === g.eid || ocupado) return;
    ocupado = true; const eid = g.eid; box.innerHTML = '';
    const d = await traer(g);
    ocupado = false;
    const g2 = (window.SMD() || {}).cur;
    if (!g2 || g2.eid !== eid) { ultimo = null; return pintar(); }
    box.innerHTML = html(g, d); ultimo = eid;
  }

  const css = document.createElement('style');
  css.textContent = `.h2h .h2t{display:grid;grid-template-columns:1fr auto 1fr;gap:8px;text-align:center;margin-bottom:10px}
.h2h .h2t span{display:flex;flex-direction:column;font-size:12px;color:var(--mut)}.h2h .h2t b{font:800 24px "Barlow Condensed",Inter;color:var(--ink)}
.h2h .h2r{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:8px;padding:8px 0;border-top:1px solid var(--line);font-size:13px}
.h2h .h2r small{color:var(--mut);font-size:11px}.h2h .h2m{display:grid;grid-template-columns:1fr auto 1fr;gap:6px;align-items:center}
.h2h .h2m span:first-child{text-align:right}.h2h .h2m b{font-weight:800;white-space:nowrap}
.h2h .h2w{font-size:11px;font-weight:700;color:#3fbf8a;text-align:right;max-width:90px}.h2h .h2e{font-size:11px;font-weight:700;color:var(--mut)}
#tabs .finb{opacity:.85}`;
  document.head.appendChild(css);

  let t = null;
  const tick = () => { clearTimeout(t); t = setTimeout(pintar, 150); };
  const iniciar = () => { new MutationObserver(tick).observe(document.body, { childList: true, subtree: true }); tick(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();

// ===== Pick con mejor pago (favoritos muy claros: ganar directo paga poco) — EN PRUEBA =====
(() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Busca entre las "otras formas" una jugada que gane el favorito con más exigencia (paga más que ganar directo)
  function pickValor(g) {
    const ia = g && g.ia; if (!ia || !ia.prob) return [];
    const fav = ia.ganador; if (fav !== 'h' && fav !== 'a') return [];
    if ((ia.prob[fav] || 0) < 70) return [];                       // solo cuando el favorito es muy claro
    const sirve = o => o && o.nombre && o.prob != null && o.prob >= 55 && o.prob <= 88 && (
      (o.equipo === fav && (o.tipo === 'gana_y_mas' || (o.tipo === 'handicap' && o.linea < 0) || (o.tipo === 'equipo_mas' && o.linea >= 1.5))) ||
      ((o.tipo === 'goles_mas' || o.tipo === 'puntos_mas') && o.linea >= 1.5));
    const orden = { handicap: 0, gana_y_mas: 1, equipo_mas: 2, goles_mas: 3, puntos_mas: 3 };
    const vistos = new Set(), out = [];
    (ia.opciones || []).concat(ia.mercados || []).filter(sirve)
      .sort((a, b) => b.prob - a.prob || orden[a.tipo] - orden[b.tipo])
      .forEach(o => { if (out.length < 3 && !vistos.has(o.tipo) && !out.some(x => x.nombre === o.nombre)) { vistos.add(o.tipo); out.push(o); } });
    return out;
  }
  window.SMPickValor = pickValor;

  function pintar() {
    const box = document.getElementById('fppick'); const st = window.SMD && window.SMD(); const g = st && st.cur;
    if (!box || !g) return;
    const sec = box.querySelector('.fppk'); if (!sec) return;
    const v = pickValor(g), id = v.length ? g.eid + '|' + v.map(o => o.nombre).join('|') : '';
    const ya = sec.querySelector('.fpval');
    if (ya && ya.dataset.k === id) return;
    if (ya) ya.remove();
    if (!v.length) return;
    const d = document.createElement('div'); d.className = 'fpval'; d.dataset.k = id;
    d.innerHTML = `<small>💰 Picks con mejor pago</small>${v.map(o => `<div><b>${esc(o.nombre)}</b><span>${Math.round(o.prob)}%</span></div>`).join('')}<p>Ganar directo paga muy poco cuando el favorito es tan claro. Estas jugadas pagan más y la IA las ve probables.</p>`;
    const ref = sec.querySelector('p'); if (ref) ref.after(d); else sec.appendChild(d);
  }
  const css = document.createElement('style');
  css.textContent = `.fppk div.fpval{display:block!important;border-top:1px solid rgba(120,170,255,.12);margin:10px 0 0!important;padding-top:10px}
.fppk .fpval small{display:block;margin-bottom:4px}.fppk .fpval>div+div{border-top:1px dashed rgba(255,213,74,.18)}
.fppk .fpval>div{margin:0!important}.fppk .fpval>div b{flex:1;min-width:0}.fppk .fpval>div span{flex:none}
.fppk .fpval small{color:#ffd54a;letter-spacing:.04em}.fppk .fpval div{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:4px 0}
.fppk .fpval b{font-size:16px}.fppk .fpval span{font:800 22px "Barlow Condensed",Inter;color:#ffd54a}.fppk .fpval p{margin:4px 0 0;font-size:12px;color:var(--mut)}`;
  document.head.appendChild(css);
  let t = null; const tick = () => { clearTimeout(t); t = setTimeout(pintar, 120); };
  const ini = () => { new MutationObserver(tick).observe(document.body, { childList: true, subtree: true }); tick(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ini); else ini();
})();
