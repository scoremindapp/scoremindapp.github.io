// ScoreMind · envivo.js
// 1) Al actualizar la página, vuelve a donde estabas (pestaña, partido abierto y su pestaña interna).
// 2) Marcadores rápidos: cada 15 segundos lee el marcador de todas las ligas en juego con UNA consulta por liga
//    (antes era una consulta pesada por cada partido, cada 45 segundos).
(() => {
  const S = () => (window.SMD && window.SMD()) || {};
  const KEY = 'sm-estado';
  const $ = id => document.getElementById(id);

  // ---------- 1) Recordar dónde estabas ----------
  let restaurado = false;
  function guardar() {
    if (!restaurado) return;
    try {
      const s = S(); if (!s.D) return;
      const tb = document.querySelector('#tabs button[aria-pressed="true"]');
      const sh = $('sheet'), abierto = !!(sh && sh.classList.contains('on') && s.cur);
      const pt = document.querySelector('#fpt button[aria-selected="true"]');
      sessionStorage.setItem(KEY, JSON.stringify({
        fecha: s.D.date, tab: tb ? tb.dataset.t : 'todos',
        id: abierto ? String(s.cur.id) : null, p: abierto && pt ? pt.dataset.p : null,
        y: abierto ? null : Math.round(scrollY), sy: abierto ? Math.round(sh.scrollTop) : null,
      }));
    } catch (e) { }
  }
  let tg = null; const guardarPronto = () => { clearTimeout(tg); tg = setTimeout(guardar, 250); };
  document.addEventListener('click', guardarPronto, true);
  addEventListener('scroll', guardarPronto, { passive: true });
  document.addEventListener('scroll', e => { if (e.target && e.target.id === 'sheet') guardarPronto(); }, true);
  addEventListener('pagehide', guardar);
  document.addEventListener('visibilitychange', () => { if (document.hidden) guardar(); });

  function restaurar() {
    const s = S();
    if (!s.D || !document.querySelector('#tabs button') || !document.querySelector('#list')) return setTimeout(restaurar, 200);
    let e = null; try { e = JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (x) { }
    if (!e || e.fecha !== s.D.date) { restaurado = true; return; }
    const pestaña = t => { const b = document.querySelector(`#tabs button[data-t="${t}"]`); if (b) b.click(); return !!b; };
    if (e.tab && e.tab !== 'todos') pestaña(e.tab);
    if (e.id && s.D.games.some(g => String(g.id) === e.id) && typeof window.openG === 'function') {
      window.openG(e.id);
      if (e.p) setTimeout(() => { const b = document.querySelector(`#fpt button[data-p="${e.p}"]`); if (b) b.click(); }, 350);
      if (e.sy) setTimeout(() => { const sh = $('sheet'); if (sh) sh.scrollTop = e.sy; }, 700);
    } else if (e.y) {
      setTimeout(() => scrollTo(0, e.y), 300);
    }
    setTimeout(() => { restaurado = true; guardar(); }, 900);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', restaurar); else restaurar();

  // ---------- 2) Marcadores rápidos ----------
  const CADA = 15000;
  const fechaET = iso => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }).replace(/-/g, '');
  const num = v => parseInt(v || 0, 10) || 0;

  function aplicar(g, n) {
    const r = g.res || {};
    if (n.estado === 'pre' && (!r.estado || r.estado === 'pre')) return false;
    if (r.h === n.h && r.a === n.a && r.estado === n.estado && r.detalle === n.detalle) return false;
    g.res = Object.assign({}, r, n);
    if (n.estado !== 'post') delete g.check;
    try { if (typeof window.calificar === 'function') window.calificar(g); } catch (x) { }
    return true;
  }

  async function espn(ruta, juegos) {
    const fechas = [...new Set(juegos.map(g => fechaET(g.inicio)))];
    let cambio = false;
    for (const f of fechas) {
      try {
        const j = await (await fetch(`https://site.api.espn.com/apis/site/v2/sports/${ruta}/scoreboard?dates=${f}&limit=400`)).json();
        const ev = {}; for (const x of j.events || []) ev[String(x.id)] = x;
        for (const g of juegos) {
          const x = ev[String(g.eid)]; if (!x) continue;
          const c = (x.competitions || [])[0] || {}, st = c.status || x.status || {}, ty = st.type || {}, sc = {};
          for (const t of c.competitors || []) sc[t.homeAway] = num(t.score);
          if (aplicar(g, { h: sc.home || 0, a: sc.away || 0, estado: ty.state || 'pre', detalle: ty.shortDetail || '', reloj: st.displayClock || '', periodo: st.period })) cambio = true;
        }
      } catch (e) { }
    }
    return cambio;
  }

  async function mlb(juegos) {
    try {
      const pks = juegos.map(g => String(g.eid).slice(4)).filter(Boolean).join(',');
      if (!pks) return false;
      const j = await (await fetch(`https://statsapi.mlb.com/api/v1/schedule?gamePks=${encodeURIComponent(pks)}&hydrate=linescore`)).json();
      const por = {}; for (const d of j.dates || []) for (const gm of d.games || []) por[String(gm.gamePk)] = gm;
      let cambio = false;
      for (const g of juegos) {
        const gm = por[String(g.eid).slice(4)]; if (!gm) continue;
        const ds = (gm.status || {}).detailedState || '';
        if (/Postponed|Cancelled|Suspended/.test(ds)) continue; // eso lo maneja la página
        const ab = (gm.status || {}).abstractGameState, ls = gm.linescore || {}, T = ls.teams || {};
        const lado = { Top: 'Alta', Bottom: 'Baja', Middle: 'Mitad', End: 'Final' }[ls.inningState] || '';
        if (aplicar(g, { h: num((T.home || {}).runs), a: num((T.away || {}).runs), estado: ab === 'Live' ? 'in' : ab === 'Final' ? 'post' : 'pre',
          detalle: ab === 'Final' ? 'Final' : ab === 'Live' ? `${lado} ${ls.currentInning || ''}ª` : '' })) cambio = true;
      }
      return cambio;
    } catch (e) { return false; }
  }

  let ocupado = false;
  async function rapido() {
    if (ocupado || document.hidden) return;
    const s = S(); if (!s.D || !s.D.games) return;
    if (window.SMHoy && s.D.date !== window.SMHoy()) return; // viendo otro día
    const ahora = Date.now();
    const act = s.D.games.filter(g => g.ruta && g.eid && g.inicio && new Date(g.inicio).getTime() <= ahora + 5 * 60000 &&
      !(g.res && (g.res.estado === 'post' || g.res.estado === 'susp')));
    if (!act.length) return;
    ocupado = true;
    try {
      const grupos = {};
      for (const g of act) { if (g.ruta === 'tsdb') continue; (grupos[g.ruta] = grupos[g.ruta] || []).push(g); }
      const r = await Promise.all(Object.entries(grupos).map(([ruta, js]) => ruta === 'mlbapi' ? mlb(js) : espn(ruta, js)));
      if (r.some(Boolean)) {
        const y = scrollY, sh = $('sheet'), sy = sh ? sh.scrollTop : 0;
        try { window.recBanner && window.recBanner(); window.tabs && window.tabs(); window.list && window.list(); } catch (x) { }
        const c = S().cur;
        if (c && sh && sh.classList.contains('on')) { try { window.openG(c.id, true); } catch (x) { } sh.scrollTop = sy; }
        else scrollTo(0, y);
      }
    } finally { ocupado = false; }
  }
  setInterval(rapido, CADA);
  setTimeout(rapido, 3000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) rapido(); });
})();
