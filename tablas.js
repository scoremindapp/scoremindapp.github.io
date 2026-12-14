// ScoreMind: tablas de posiciones (en vivo desde ESPN y MLB) y fichas de equipo (reseña, noticias y fichajes).
(function () {
  const ESPN = 'https://site.api.espn.com/apis';
  const MLB = 'https://statsapi.mlb.com/api/v1';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const cache = new Map();
  const TTL = 5 * 60e3; // las tablas se vuelven a pedir cada 5 minutos: se actualizan solas
  async function pedir(url) {
    const c = cache.get(url);
    if (c && Date.now() - c.t < TTL) return c.v;
    const r = await fetch(url);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const v = await r.json();
    cache.set(url, { t: Date.now(), v });
    return v;
  }

  // ---------- Estilos ----------
  const css = document.createElement('style');
  css.textContent = `
.tbw{overflow-x:auto;-webkit-overflow-scrolling:touch;margin:0 -4px}
.tb{width:100%;border-collapse:collapse;font-size:14px;font-variant-numeric:tabular-nums}
.tb th{font:700 12px Inter;color:var(--mut);text-align:center;padding:6px 5px;border-bottom:1px solid var(--line);white-space:nowrap}
.tb th:nth-child(2){text-align:start}
.tb td{padding:7px 5px;border-bottom:1px solid var(--line);text-align:center;white-space:nowrap}
.tb td.eq{text-align:start;max-width:170px;overflow:hidden;text-overflow:ellipsis}
.tb td.eq button{all:unset;cursor:pointer;display:inline-flex;align-items:center;gap:7px;font-weight:600;max-width:100%}
.tb td.eq img{width:20px;height:20px;object-fit:contain;flex:none}
.tb td.ps{font-weight:800;width:26px;border-left:3px solid transparent}
.tb td.pt{font-weight:800}
.tb tr.me td{background:light-dark(#e5f3ff,#0f2b57)}
.tb .G{color:#1fbf72;font-weight:700}.tb .P{color:var(--live);font-weight:700}
.tbg{font:800 15px Inter;margin:14px 0 6px}
.tbn{display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:8px;font-size:12px;color:var(--mut)}
.tbn i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:5px;vertical-align:-1px}
.tbl{display:flex;gap:8px;overflow-x:auto;padding:2px 0 10px;scrollbar-width:none}
.tbl button{flex:none;min-height:38px;padding:0 14px;border-radius:19px;border:1px solid var(--line);background:var(--card);color:var(--ink);font:600 14px Inter}
.tbl button[aria-pressed=true]{background:var(--acc);color:#04102e;border-color:var(--acc)}
.tbbox{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:12px 14px;margin-bottom:12px}
.tbbox h2{font:800 18px Inter;margin:0 0 4px}
.tbup{font-size:12px;color:var(--mut);margin:2px 0 0}
#team{position:fixed;inset:0;z-index:30;background:var(--bg);overflow-y:auto;display:none}
#team.on{display:block}
#team .th{background:linear-gradient(160deg,var(--top),var(--top2));color:#fff;padding:14px 0 18px}
#team .th .wrap{display:grid;gap:10px}
#team .tback{all:unset;cursor:pointer;font-weight:700;color:#bfe8ff;min-height:40px;display:flex;align-items:center}
#team .tid{display:flex;align-items:center;gap:14px}
#team .tid img{width:64px;height:64px;object-fit:contain;background:rgba(255,255,255,.08);border-radius:14px;padding:6px}
#team .tid h2{margin:0;font:800 24px Inter;line-height:1.15}
#team .tid p{margin:2px 0 0;color:#cfe3ff;font-size:14px}
#team .chips{display:flex;flex-wrap:wrap;gap:8px}
#team .chips span{background:rgba(255,255,255,.12);border-radius:10px;padding:6px 10px;font-size:14px}
#team .chips b{color:#7fe0ff}
.nw{display:grid;gap:10px}
.nw a{display:grid;grid-template-columns:96px 1fr;gap:10px;color:inherit;text-decoration:none;align-items:start}
.nw a img{width:96px;height:62px;object-fit:cover;border-radius:8px;background:var(--card2)}
.nw a b{display:block;font-size:15px;line-height:1.3}
.nw a small{color:var(--mut);font-size:12px}
.rs p{margin:0 0 8px}.rs img{float:right;width:84px;height:84px;object-fit:contain;margin:0 0 8px 10px}
.rs a{color:var(--bar);font-weight:600}
#sht,#sha{text-decoration:underline dotted 1px;text-underline-offset:5px}
`;
  document.head.appendChild(css);

  // ---------- Columnas por deporte ----------
  const COLS = {
    futbol: [['PJ', 'gamesPlayed'], ['G', 'wins'], ['E', 'ties'], ['P', 'losses'], ['GF', 'pointsFor'], ['GC', 'pointsAgainst'], ['DG', 'pointDifferential', 1], ['Pts', 'points', 0, 'pt']],
    hockey: [['PJ', 'gamesPlayed'], ['G', 'wins'], ['P', 'losses'], ['PP', 'otLosses'], ['Pts', 'points', 0, 'pt'], ['Racha', 'streak']],
    otros: [['G', 'wins'], ['P', 'losses'], ['E', 'ties'], ['%', 'winPercent'], ['JD', 'gamesBehind'], ['Racha', 'streak']],
  };
  const colsDe = dep => COLS[dep] || COLS.otros;
  const racha = v => { const m = /^([WLT])(\d+)$/.exec(String(v || '')); return m ? { W: 'G', L: 'P', T: 'E' }[m[1]] + m[2] : (v || '-') };

  // ESPN: grupos (conferencias, grupos de Champions…) con filas normalizadas
  function deEspn(j) {
    const grupos = [];
    const walk = (n, padre) => {
      if (n.standings && n.standings.entries && n.standings.entries.length) grupos.push({ nombre: n.name || padre || '', filas: n.standings.entries.map(filaEspn) });
      for (const c of n.children || []) walk(c, n.name);
    };
    walk(j, '');
    for (const g of grupos) {
      const k = f => f.s.rank ?? f.s.playoffSeed;
      g.filas.sort((a, b) => (k(a) != null && k(b) != null) ? k(a) - k(b) : ((b.s.points ?? 0) - (a.s.points ?? 0) || (b.s.winPercent ?? 0) - (a.s.winPercent ?? 0)));
      g.filas.forEach((f, i) => f.pos = i + 1);
    }
    return grupos;
  }
  function filaEspn(e) {
    const s = {}, d = {};
    for (const x of e.stats || []) { if (x.value != null) s[x.name] = x.value; d[x.name] = x.displayValue ?? x.summary; }
    if (s.ties == null && s.otLosses != null) s.otl = s.otLosses;
    const t = e.team || {};
    const n = e.note || {};
    return { id: t.id, nombre: t.displayName || t.name, corto: t.shortDisplayName || t.abbreviation, logo: ((t.logos || [])[0] || {}).href, s, d, nota: n.description, color: n.color ? '#' + String(n.color).replace(/#/g, '') : null };
  }
  // MLB Stats API (ligas de invierno, NPB, LMB)
  const gb = t => { for (const k of ['gamesBack', 'leagueGamesBack', 'sportGamesBack', 'divisionGamesBack']) { const v = parseFloat(t[k]); if (!isNaN(v) && v > 0) return v; } return 0; };
  function deMlb(j) {
    const out = deMlb0(j);
    for (const g of out) {
      const L = g.filas[0];
      if (!L) continue;
      for (const f of g.filas) { const v = ((L.s.wins - f.s.wins) + (f.s.losses - L.s.losses)) / 2; f.s.gamesBehind = v; f.d.gamesBehind = v > 0 ? String(v) : '-'; }
    }
    return out;
  }
  function deMlb0(j) {
    return (j.records || []).map(r => ({
      nombre: (r.division && r.division.name) || '',
      filas: (r.teamRecords || []).sort((a, b) => (+a.leagueRank || 99) - (+b.leagueRank || 99)).map((t, i) => ({
        id: t.team.id, nombre: t.team.name, corto: t.team.teamName || t.team.name, logo: `https://www.mlbstatic.com/team-logos/${t.team.id}.svg`, pos: i + 1,
        s: { wins: t.wins, losses: t.losses, winPercent: parseFloat(t.winningPercentage), gamesBehind: gb(t) },
        d: { winPercent: t.winningPercentage, gamesBehind: gb(t) ? String(gb(t)) : '-', streak: (t.streak || {}).streakCode },
      })),
    }));
  }

  // Tabla de la liga de un partido (o de una liga elegida)
  async function tabla(ref) {
    if (ref.ruta === 'mlbapi' || ref.fuente === 'mlbapi') {
      let lid = ref.lid, temp = ref.season;
      if (!lid) {
        const tid = ref.teamId || (/team-logos\/(\d+)/.exec(((ref.logo || {}).h) || '') || [])[1];
        if (!tid) return null;
        const t = (await pedir(`${MLB}/teams/${tid}`)).teams[0];
        lid = t.league.id; temp = t.season;
      }
      return { dep: 'beisbol', grupos: deMlb(await pedir(`${MLB}/standings?leagueId=${lid}&season=${temp || new Date().getFullYear()}&hydrate=team`)) };
    }
    if (!ref.ruta || ref.ruta === 'tsdb') return null;
    const j = await pedir(`${ESPN}/v2/sports/${ref.ruta}/standings`);
    const g = deEspn(j);
    return g.length ? { dep: ref.sport, grupos: g } : null;
  }

  const fmt = (f, c) => {
    const [, k, signo] = c;
    if (k === 'streak') { const v = racha(f.d.streak); return `<span class="${v[0] == 'G' ? 'G' : v[0] == 'P' ? 'P' : ''}">${esc(v)}</span>`; }
    if (k === 'winPercent') return f.s.winPercent != null ? esc(f.d.winPercent || f.s.winPercent.toFixed(3).replace(/^0/, '')) : '-';
    if (k === 'gamesBehind') return f.d.gamesBehind != null ? esc(f.d.gamesBehind) : (f.s.gamesBehind != null ? esc(f.s.gamesBehind) : '-');
    const v = k === 'otLosses' ? (f.s.otLosses ?? f.s.otl) : f.s[k];
    if (v == null) return '-';
    return esc(signo && v > 0 ? '+' + v : Math.round(v * 10) / 10);
  };
  function tablaH(T, resaltar, ctx) {
    const cols = colsDe(T.dep).filter(c => T.grupos.some(g => g.filas.some(f => f.s[c[1]] != null || f.d[c[1]] != null || (c[1] == 'otLosses' && f.s.otl != null))));
    const notas = new Map();
    const html = T.grupos.map(g => {
      const filas = g.filas.map(f => {
        if (f.nota && f.color) notas.set(f.nota, f.color);
        const me = resaltar && resaltar.some(n => n && (n === f.nombre || String(n) === String(f.id)));
        return `<tr class="${me ? 'me' : ''}"><td class="ps" style="${f.color ? 'border-left-color:' + esc(f.color) : ''}">${f.pos}</td><td class="eq"><button data-eq="${esc(f.id)}" data-n="${esc(f.nombre)}" data-l="${esc(f.logo || '')}">${f.logo ? `<img src="${esc(f.logo)}" alt="" loading="lazy">` : ''}<span>${esc(f.nombre)}</span></button></td>${cols.map(c => `<td class="${c[3] || ''}">${fmt(f, c)}</td>`).join('')}</tr>`;
      }).join('');
      return `${T.grupos.length > 1 && g.nombre ? `<div class="tbg">${esc(g.nombre)}</div>` : ''}<div class="tbw"><table class="tb"><thead><tr><th>#</th><th>Equipo</th>${cols.map(c => `<th>${c[0]}</th>`).join('')}</tr></thead><tbody>${filas}</tbody></table></div>`;
    }).join('');
    const ley = { PJ: 'jugados', G: 'ganados', E: 'empatados', P: 'perdidos', GF: 'goles a favor', GC: 'goles en contra', DG: 'diferencia de gol', Pts: 'puntos', PP: 'perdidos en prórroga', '%': 'porcentaje de victorias', JD: 'juegos detrás del líder', Racha: 'racha actual' };
    return html + `<div class="tbn">${[...notas].map(([n, c]) => `<span><i style="background:${esc(c)}"></i>${esc(trad(n))}</span>`).join('')}</div><p class="tbup">${cols.map(c => `${c[0]}: ${ley[c[0]]}`).join(' · ')}. Se actualiza sola.</p>`;
  }
  const trad = n => ({ 'Champions League': 'Champions League', 'Europa League': 'Europa League', 'Relegation': 'Descenso', 'Conference League': 'Conference League', 'Promotion': 'Ascenso', 'Playoffs': 'Playoffs', 'Copa Libertadores': 'Copa Libertadores', 'Copa Sudamericana': 'Copa Sudamericana' }[n] || n);

  // ---------- En el detalle del partido ----------
  async function detalle(g, el) {
    const sec = el.closest('section');
    el.innerHTML = '<p class="muted">Cargando tabla…</p>';
    if (sec) sec.hidden = false;
    try {
      const T = await tabla(g);
      if (!T) { if (sec) sec.hidden = true; return; }
      // solo el grupo donde juegan estos equipos (conferencia / grupo), si se puede
      const mio = T.grupos.filter(gr => gr.filas.some(f => f.nombre === g.home || f.nombre === g.away || String(f.id) === String((g.tid || {}).h) || String(f.id) === String((g.tid || {}).a)));
      const T2 = { dep: T.dep, grupos: mio.length ? mio : T.grupos };
      el.innerHTML = tablaH(T2, [g.home, g.away, (g.tid || {}).h, (g.tid || {}).a], g);
      el.onclick = e => { const b = e.target.closest('[data-eq]'); if (b) equipo({ id: b.dataset.eq, nombre: b.dataset.n, logo: b.dataset.l, ruta: g.ruta, sport: g.sport, league: g.league, fuente: g.fuente }); };
    } catch (e) {
      if (sec) sec.hidden = true;
    }
  }

  // ---------- Pestaña "Tablas" ----------
  let ligaSel = null;
  async function vista(el, D) {
    const ligas = [];
    const vistas = new Set();
    for (const g of D.games) {
      const k = g.ruta === 'mlbapi' ? g.league : g.ruta;
      if (!k || g.ruta === 'tsdb' || vistas.has(k)) continue;
      vistas.add(k); ligas.push(g);
    }
    if (!ligas.length) { el.innerHTML = '<p class="empty">Hoy no hay ligas con tabla disponible.</p>'; return; }
    if (!ligaSel || !ligas.some(l => l.league === ligaSel)) ligaSel = ligas[0].league;
    el.innerHTML = `<div class="tbl">${ligas.map(l => `<button data-lg="${esc(l.league)}" aria-pressed="${l.league === ligaSel}">${esc(l.league)}</button>`).join('')}</div><div class="tbbox"><h2>${esc(ligaSel)}</h2><div id="tbv"><p class="muted">Cargando tabla…</p></div></div>`;
    el.querySelector('.tbl').onclick = e => { const b = e.target.closest('[data-lg]'); if (b) { ligaSel = b.dataset.lg; vista(el, D); } };
    const g = ligas.find(l => l.league === ligaSel);
    const box = el.querySelector('#tbv');
    try {
      const T = await tabla(g);
      if (!el.contains(box)) return;
      box.innerHTML = T ? tablaH(T, [], g) : '<p class="muted">Esta liga no tiene tabla disponible.</p>';
      box.onclick = e => { const b = e.target.closest('[data-eq]'); if (b) equipo({ id: b.dataset.eq, nombre: b.dataset.n, logo: b.dataset.l, ruta: g.ruta, sport: g.sport, league: g.league, fuente: g.fuente }); };
    } catch (e) { box.innerHTML = '<p class="muted">No se pudo cargar la tabla. Intenta de nuevo en un momento.</p>'; }
  }

  // ---------- Ficha del equipo ----------
  const PALABRA = { futbol: 'club de fútbol', basquet: 'baloncesto', beisbol: 'béisbol', americano: 'fútbol americano', hockey: 'hockey' };
  const FICHAJE = /\b(fichaj\w*|ficha por|traspas\w*|mercado de pases|refuerzo\w*|cedid[oa]s?|préstamo|prestamo|firma con|firmó con|firmará|renov\w*|canje\w*|agente libre|transfer\w*|libro de pases|llega al|nuevo jugador)\b/i;
  const ALIAS = { 'Internazionale': 'Inter de Milán', 'AC Milan': 'Associazione Calcio Milan', 'AS Roma': 'Associazione Sportiva Roma', 'Como': 'Calcio Como' };
  const MALW = /^(Temporada|Liga|Serie A|Conferencia|Copa|Playoffs|Campeonato|Estadio|Primera|Premier League|Anexo|Selección|Draft)|\d{4}[–-]\d{2}/i;
  const pal = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter(w => w.length > 3 && !/^\d+$/.test(w));
  let teamEl = null;
  function abrirPanel() {
    if (!teamEl) {
      teamEl = document.createElement('div');
      teamEl.id = 'team'; teamEl.setAttribute('role', 'dialog'); teamEl.setAttribute('aria-modal', 'true');
      document.body.appendChild(teamEl);
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && teamEl.classList.contains('on')) cerrar(); });
    }
    teamEl.classList.add('on'); teamEl.scrollTop = 0;
    return teamEl;
  }
  function cerrar() { if (teamEl) teamEl.classList.remove('on'); }
  const hace = iso => { const m = Math.round((Date.now() - new Date(iso)) / 6e4); return m < 60 ? `hace ${Math.max(m, 1)} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} días`; };

  async function equipo(t) {
    const el = abrirPanel();
    el.innerHTML = `<div class="th"><div class="wrap"><button class="tback">← Volver</button><div class="tid">${t.logo ? `<img src="${esc(t.logo)}" alt="">` : ''}<div><h2>${esc(t.nombre)}</h2><p>${esc(t.league || '')}</p></div></div><div class="chips" id="tch"></div></div></div>
<div class="wrap" style="padding:14px 16px 40px">
<section class="sec rs"><h3>Reseña del equipo</h3><div id="trs"><p class="muted">Cargando…</p></div></section>
<section class="sec" id="tfs" hidden><h3>Fichajes y movimientos</h3><div class="nw" id="tfb"></div></section>
<section class="sec"><h3>Noticias</h3><div class="nw" id="tnw"><p class="muted">Cargando…</p></div></section>
<section class="sec"><h3>Posición en la tabla</h3><div id="ttb"><p class="muted">Cargando…</p></div></section>
</div>`;
    el.querySelector('.tback').onclick = cerrar;
    const $ = id => el.querySelector('#' + id);

    // Tabla y datos de posición
    tabla(t).then(T => {
      if (!T) { $('ttb').innerHTML = '<p class="muted">Sin tabla disponible para esta liga.</p>'; return; }
      let fila = null, grupo = null;
      for (const g of T.grupos) for (const f of g.filas) if (String(f.id) === String(t.id) || f.nombre === t.nombre) { fila = f; grupo = g; }
      if (fila) {
        const s = fila.s, ch = [`<span>Posición <b>${fila.pos}º</b>${grupo.nombre && T.grupos.length > 1 ? ' · ' + esc(grupo.nombre) : ''}</span>`];
        ch.push(`<span>Ganados <b>${s.wins ?? '-'}</b></span>`);
        if (s.ties != null && T.dep === 'futbol') ch.push(`<span>Empatados <b>${s.ties}</b></span>`);
        ch.push(`<span>Perdidos <b>${s.losses ?? '-'}</b></span>`);
        if (s.points != null && (T.dep === 'futbol' || T.dep === 'hockey')) ch.push(`<span>Puntos <b>${s.points}</b></span>`);
        if (fila.d.streak) ch.push(`<span>Racha <b>${esc(racha(fila.d.streak))}</b></span>`);
        if (fila.nota) ch.push(`<span>${esc(trad(fila.nota))}</span>`);
        $('tch').innerHTML = ch.join('');
      }
      $('ttb').innerHTML = tablaH({ dep: T.dep, grupos: grupo ? [grupo] : T.grupos }, [t.nombre, t.id], t);
      $('ttb').onclick = e => { const b = e.target.closest('[data-eq]'); if (b) equipo(Object.assign({}, t, { id: b.dataset.eq, nombre: b.dataset.n, logo: b.dataset.l })); };
    }).catch(() => { $('ttb').innerHTML = '<p class="muted">No se pudo cargar la tabla.</p>'; });

    // Reseña (Wikipedia en español): busca el artículo del club, no el de la liga ni de otro equipo
    (async () => {
      try {
        const nombre = ALIAS[t.nombre] || t.nombre, W = pal(nombre);
        const liga = String(t.league || '').replace(/ (Venezuela|Puerto Rico|República Dominicana|México|Japón)$/, '');
        let tit = null;
        for (const q of [`${nombre} ${PALABRA[t.sport] || ''} ${liga}`, `${nombre} ${PALABRA[t.sport] || ''}`, nombre]) {
          const s = await pedir(`https://es.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q.trim())}&format=json&origin=*&srlimit=6`);
          const ok = ((s.query || {}).search || []).find(x => !MALW.test(x.title) && !(/women|femenin/i.test(x.title) && !/women|femenin/i.test(nombre)) && (W.length ? pal(x.title).some(w => W.includes(w)) : x.title.includes(nombre)));
          if (ok) { tit = ok.title; break; }
        }
        if (!tit) throw 0;
        const w = await pedir(`https://es.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(tit.replace(/ /g, '_'))}`);
        const txt = (w.extract || '').trim();
        if (!txt) throw 0;
        $('trs').innerHTML = `${w.thumbnail ? `<img src="${esc(w.thumbnail.source)}" alt="">` : ''}<p>${esc(txt)}</p><a href="${esc((w.content_urls || {}).desktop ? w.content_urls.desktop.page : 'https://es.wikipedia.org/wiki/' + encodeURIComponent(tit))}" target="_blank" rel="noopener">Leer historia completa en Wikipedia →</a>`;
      } catch (e) { $('trs').innerHTML = '<p class="muted">Todavía no hay reseña disponible para este equipo.</p>'; }
    })();

    // Noticias y fichajes (ESPN Deportes, en español)
    (async () => {
      if (!t.ruta || t.ruta === 'mlbapi' || t.ruta === 'tsdb' || !t.id) { $('tnw').innerHTML = '<p class="muted">Sin noticias disponibles para este equipo por ahora.</p>'; return; }
      try {
        const j = await pedir(`${ESPN}/site/v2/sports/${t.ruta}/news?team=${encodeURIComponent(t.id)}&lang=es&region=us&limit=15`);
        const vistos = new Set();
        const arts = (j.articles || []).filter(a => a.headline && !vistos.has(a.headline) && vistos.add(a.headline));
        if (!arts.length) { $('tnw').innerHTML = '<p class="muted">Sin noticias recientes de este equipo.</p>'; return; }
        const item = a => { const img = ((a.images || [])[0] || {}).url, href = ((a.links || {}).web || {}).href; return `<a href="${esc(href || '#')}" target="_blank" rel="noopener">${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : '<span></span>'}<span><b>${esc(a.headline)}</b><small>${a.published ? hace(a.published) : ''}${a.description ? ' · ' + esc(a.description.slice(0, 110)) : ''}</small></span></a>`; };
        const fich = arts.filter(a => FICHAJE.test(a.headline + ' ' + (a.description || '')));
        if (fich.length) { $('tfs').hidden = false; $('tfb').innerHTML = fich.slice(0, 5).map(item).join(''); }
        $('tnw').innerHTML = arts.slice(0, 10).map(item).join('');
      } catch (e) { $('tnw').innerHTML = '<p class="muted">No se pudieron cargar las noticias.</p>'; }
    })();
  }

  window.SMT = { tabla, detalle, vista, equipo, cerrar };
})();
