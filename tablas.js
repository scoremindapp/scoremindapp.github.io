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
.renov[hidden]{display:none!important}
/* ---- Estética ---- */
body{background:radial-gradient(900px 500px at -10% -5%,light-dark(rgba(60,200,255,.10),rgba(60,200,255,.10)),transparent 60%),radial-gradient(800px 600px at 110% 5%,light-dark(rgba(29,109,255,.10),rgba(29,109,255,.16)),transparent 60%),var(--bg);background-attachment:fixed}
header{border-radius:0 0 26px 26px;box-shadow:0 14px 40px rgba(4,16,46,.45);position:relative;z-index:6}
.nav{border-bottom:0}
.tabs button{transition:transform .15s,background .2s;border-color:light-dark(#d5e0f0,rgba(60,200,255,.14))}
.tabs button:active{transform:scale(.96)}
.tabs button[aria-pressed=true]{background:linear-gradient(135deg,#3cc8ff,#1d6dff);color:#fff;border-color:transparent;box-shadow:0 6px 18px rgba(29,109,255,.35)}
.tabs button.lvb[aria-pressed=true]{background:linear-gradient(135deg,#ff5c7a,#ff3b5c)}
.lgb{border-radius:20px;border:1px solid light-dark(#dfe7f4,rgba(60,200,255,.12));background:light-dark(#fff,linear-gradient(180deg,#0c1938,#081430));box-shadow:light-dark(0 6px 18px rgba(10,40,90,.08),0 10px 30px rgba(0,0,0,.30))}
.lgb .lg{background:light-dark(linear-gradient(90deg,#f3f8ff,#fff),linear-gradient(90deg,rgba(60,200,255,.10),transparent));letter-spacing:.2px}
.lgb .lg i{width:10px;height:10px;box-shadow:0 0 10px var(--acc)}
.m{transition:background .2s}
.m:hover{background:light-dark(#f5f9ff,rgba(60,200,255,.05))}
.m:last-child{border-bottom:0}
.fx .ce b{background:light-dark(#eef3fb,rgba(255,255,255,.06));border-radius:10px;padding:0 10px}
.fx .ce .hr{background:light-dark(#eef3fb,rgba(60,200,255,.08));border-radius:10px;padding:2px 10px;color:light-dark(#0b5fd1,#9fe3ff)}
.lgo{box-shadow:0 0 0 2px light-dark(#fff,rgba(255,255,255,.08))}
.od span{background:light-dark(linear-gradient(180deg,#f4f8ff,#e9f0fb),linear-gradient(180deg,#0d1d40,#071230));border:1px solid light-dark(#e0e8f5,rgba(60,200,255,.10))}
.od span.ia{box-shadow:0 0 0 2px #ffd23f,0 0 16px rgba(255,210,63,.25)}
.tp{box-shadow:0 10px 26px rgba(29,109,255,.25);border:1px solid rgba(60,200,255,.18)}
.sec{border-radius:20px;border-color:light-dark(#dfe7f4,rgba(60,200,255,.12));background:light-dark(#fff,linear-gradient(180deg,#0c1938,#091530))}
.sec h3{font-size:22px;display:flex;align-items:center;gap:8px}
.sec h3::before{content:"";width:4px;height:20px;border-radius:2px;background:linear-gradient(180deg,#3cc8ff,#1d6dff)}
.sh{border-radius:0 0 26px 26px;box-shadow:0 14px 40px rgba(4,16,46,.45)}
/* ---- Buscador ---- */
.srch{position:relative;margin-top:14px}
.srch input{width:100%;box-sizing:border-box;min-height:48px;border-radius:16px;border:1px solid rgba(255,255,255,.20);background:rgba(255,255,255,.10);color:#fff;font:500 16px Inter;padding:0 14px 0 44px;outline:none;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}
.srch input::placeholder{color:rgba(230,240,255,.7)}
.srch input:focus{border-color:#3cc8ff;box-shadow:0 0 0 3px rgba(60,200,255,.25)}
.srch svg{position:absolute;left:14px;top:14px;width:20px;height:20px;opacity:.85;pointer-events:none;z-index:1}
.srch .qr{position:absolute;left:0;right:0;top:54px;z-index:40;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:16px;box-shadow:0 18px 40px rgba(0,0,0,.4);overflow:hidden;max-height:60vh;overflow-y:auto}
.srch .qr[hidden]{display:none}
.srch .qr button{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;gap:12px;width:100%;padding:11px 14px;border-bottom:1px solid var(--line)}
.srch .qr button:hover,.srch .qr button:focus{background:light-dark(#f2f7ff,rgba(60,200,255,.08))}
.srch .qr img{width:30px;height:30px;object-fit:contain;flex:none}
.srch .qr b{display:block;font-size:15px}.srch .qr small{color:var(--mut);font-size:12px}
.srch .qr p{margin:0;padding:14px;color:var(--mut);font-size:14px}
/* ---- Posiciones compactas en el partido ---- */
.pz{display:grid;gap:8px}
.pz button{all:unset;cursor:pointer;display:grid;grid-template-columns:44px 28px minmax(0,1fr) auto;gap:10px;align-items:center;padding:10px 12px;border-radius:14px;background:light-dark(#f3f7fd,rgba(60,200,255,.06));border:1px solid light-dark(#e0e8f5,rgba(60,200,255,.12))}
.pz .n{font:800 22px "Barlow Condensed";text-align:center;color:light-dark(#0b5fd1,#3cc8ff)}
.pz img{width:28px;height:28px;object-fit:contain}
.pz b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pz small{color:var(--mut);font-size:12px}
.pz .r{font-weight:800;font-size:14px;text-align:end;white-space:nowrap}
.vtc{all:unset;cursor:pointer;margin-top:10px;font-weight:700;color:var(--bar);font-size:14px;min-height:36px;display:inline-flex;align-items:center}
/* ---- Tabla: que entre en el teléfono ---- */
.tb .cn{display:none}
@media (max-width:560px){.tb .ln{display:none}.tb .cn{display:inline}.tb .hx{display:none}.tb td,.tb th{padding:7px 3px}.tb td.eq{max-width:120px}.tb{font-size:13px}}
.tbw{touch-action:pan-x pan-y}
/* ---- Partidos del equipo ---- */
.pt2{display:grid;gap:8px}
.pt2 div{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:10px;align-items:center;padding:9px 12px;border-radius:12px;background:light-dark(#f3f7fd,rgba(60,200,255,.05))}
.pt2 .fe{font-size:12px;color:var(--mut);line-height:1.25;min-width:72px}
.pt2 .fe b{display:block;color:var(--ink);font-size:13px}
.pt2 .vs2{display:flex;align-items:center;gap:8px;min-width:0}
.pt2 .vs2 img{width:22px;height:22px;object-fit:contain;flex:none}
.pt2 .vs2 span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:600}
.pt2 .rs2{font:800 16px "Barlow Condensed";white-space:nowrap}
.bd{display:inline-grid;place-items:center;width:22px;height:22px;border-radius:6px;font:800 12px Inter;color:#fff;margin-left:6px}
.bd.G{background:#1fbf72}.bd.P{background:#ff3b5c}.bd.E{background:#8a9bb8}
#team .th{border-radius:0 0 26px 26px;box-shadow:0 14px 40px rgba(4,16,46,.45)}
`;
  (document.body || document.head).appendChild(css); // al final, para que gane sobre los estilos de la página
  const tema = document.createElement('link'); tema.rel = 'stylesheet'; tema.href = 'tema.css?v=8';
  (document.body || document.head).appendChild(tema); // tema Cyber Stadium Volt: siempre lo último
  const volt = document.createElement('script'); volt.src = 'volt.js?v=7'; volt.defer = true;
  (document.body || document.head).appendChild(volt);
  const proyv = document.createElement('script'); proyv.src = 'proyeccion.js?v=3'; proyv.defer = true;
  (document.body || document.head).appendChild(proyv);

  // ---------- Columnas por deporte ----------
  const COLS = {
    futbol: [['PJ', 'gamesPlayed'], ['G', 'wins'], ['E', 'ties'], ['P', 'losses'], ['GF', 'pointsFor', 0, 'hx'], ['GC', 'pointsAgainst', 0, 'hx'], ['DG', 'pointDifferential', 1], ['Pts', 'points', 0, 'pt']],
    hockey: [['PJ', 'gamesPlayed', 0, 'hx'], ['G', 'wins'], ['P', 'losses'], ['PP', 'otLosses'], ['Pts', 'points', 0, 'pt'], ['Racha', 'streak']],
    otros: [['G', 'wins'], ['P', 'losses'], ['E', 'ties'], ['%', 'winPercent', 0, 'hx'], ['JD', 'gamesBehind'], ['Racha', 'streak']],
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
        const tid = ref.teamId || (/team-logos\/(\d+)/.exec(((ref.logo || {}).h) || (typeof ref.logo === 'string' ? ref.logo : '')) || [])[1];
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
        return `<tr class="${me ? 'me' : ''}"><td class="ps" style="${f.color ? 'border-left-color:' + esc(f.color) : ''}">${f.pos}</td><td class="eq"><button data-eq="${esc(f.id)}" data-n="${esc(f.nombre)}" data-l="${esc(f.logo || '')}">${f.logo ? `<img src="${esc(f.logo)}" alt="" loading="lazy">` : ''}<span class="ln">${esc(f.nombre)}</span><span class="cn">${esc(f.corto || f.nombre)}</span></button></td>${cols.map(c => `<td class="${c[3] || ''}">${fmt(f, c)}</td>`).join('')}</tr>`;
      }).join('');
      return `${T.grupos.length > 1 && g.nombre ? `<div class="tbg">${esc(g.nombre)}</div>` : ''}<div class="tbw"><table class="tb"><thead><tr><th>#</th><th>Equipo</th>${cols.map(c => `<th class="${c[3] == 'hx' ? 'hx' : ''}">${c[0]}</th>`).join('')}</tr></thead><tbody>${filas}</tbody></table></div>`;
    }).join('');
    const ley = { PJ: 'jugados', G: 'ganados', E: 'empatados', P: 'perdidos', GF: 'goles a favor', GC: 'goles en contra', DG: 'diferencia de gol', Pts: 'puntos', PP: 'perdidos en prórroga', '%': 'porcentaje de victorias', JD: 'juegos detrás del líder', Racha: 'racha actual' };
    return html + `<div class="tbn">${[...notas].map(([n, c]) => `<span><i style="background:${esc(c)}"></i>${esc(trad(n))}</span>`).join('')}</div><p class="tbup">${cols.map(c => `${c[0]}: ${ley[c[0]]}`).join(' · ')}. Se actualiza sola.</p>`;
  }
  const trad = n => ({ 'Champions League': 'Champions League', 'Europa League': 'Europa League', 'Relegation': 'Descenso', 'Conference League': 'Conference League', 'Promotion': 'Ascenso', 'Playoffs': 'Playoffs', 'Copa Libertadores': 'Copa Libertadores', 'Copa Sudamericana': 'Copa Sudamericana' }[n] || n);

  // ---------- En el detalle del partido: posición de cada equipo ----------
  async function detalle(g, el) {
    const sec = el.closest('section');
    el.innerHTML = '<p class="muted">Cargando posiciones…</p>';
    if (sec) sec.hidden = false;
    try {
      const T = await tabla(g);
      if (!T) { if (sec) sec.hidden = true; return; }
      const ids = [(g.tid || {}).h, (g.tid || {}).a], nombres = [g.home, g.away];
      const busca = k => { for (const gr of T.grupos) for (const f of gr.filas) if (f.nombre === nombres[k] || (ids[k] && String(f.id) === String(ids[k]))) return { f, gr }; return null; };
      const P = [busca(0), busca(1)];
      if (!P[0] && !P[1]) { if (sec) sec.hidden = true; return; }
      const res = f => { const s = f.s; if (T.dep === 'futbol') return `${s.points ?? '-'} pts`; if (T.dep === 'hockey') return `${s.points ?? '-'} pts`; return `${s.wins ?? 0}-${s.losses ?? 0}`; };
      const sub = (f, gr) => { const s = f.s; const r = T.dep === 'futbol' ? `${s.wins ?? 0}G ${s.ties ?? 0}E ${s.losses ?? 0}P · ${s.gamesPlayed ?? '-'} PJ` : `${f.d.streak ? 'Racha ' + racha(f.d.streak) : ''}${f.s.gamesBehind ? ' · a ' + f.d.gamesBehind + ' del líder' : ''}`; return [T.grupos.length > 1 ? gr.nombre : '', r, f.nota ? trad(f.nota) : ''].filter(Boolean).join(' · '); };
      const grupos = [...new Set(P.filter(Boolean).map(p => p.gr))];
      el.innerHTML = `<div class="pz">${P.map((p, k) => p ? `<button data-eq="${esc(p.f.id)}" data-n="${esc(p.f.nombre)}" data-l="${esc(p.f.logo || '')}"><span class="n">${p.f.pos}º</span>${p.f.logo ? `<img src="${esc(p.f.logo)}" alt="">` : '<span></span>'}<span><b>${esc(p.f.nombre)}</b><small>${esc(sub(p.f, p.gr))}</small></span><span class="r">${esc(res(p.f))}</span></button>` : '').join('')}</div><button class="vtc" data-vt="1">Ver tabla completa ▾</button><div class="vtt" hidden></div>`;
      el.onclick = e => {
        if (e.target.closest('[data-vt]')) { const v = el.querySelector('.vtt'), b = el.querySelector('[data-vt]'); v.hidden = !v.hidden; b.textContent = v.hidden ? 'Ver tabla completa ▾' : 'Ocultar tabla ▴'; if (!v.hidden && !v.innerHTML) v.innerHTML = tablaH({ dep: T.dep, grupos }, [g.home, g.away, ids[0], ids[1]], g); return; }
        const b = e.target.closest('[data-eq]'); if (b) equipo({ id: b.dataset.eq, nombre: b.dataset.n, logo: b.dataset.l, ruta: g.ruta, sport: g.sport, league: g.league, fuente: g.fuente });
      };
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
    if (t.ruta === 'mlbapi' && !t.id) t.id = (/team-logos\/(\d+)/.exec(t.logo || '') || [])[1];
    const el = abrirPanel();
    el.innerHTML = `<div class="th"><div class="wrap"><button class="tback">← Volver</button><div class="tid">${t.logo ? `<img src="${esc(t.logo)}" alt="">` : ''}<div><h2>${esc(t.nombre)}</h2><p>${esc(t.league || '')}</p></div></div><div class="chips" id="tch"></div></div></div>
<div class="wrap" style="padding:14px 16px 40px">
<section class="sec"><h3>Próximos partidos</h3><div class="pt2" id="tpx"><p class="muted">Cargando…</p></div></section>
<section class="sec"><h3>Últimos resultados</h3><div class="pt2" id="tre"><p class="muted">Cargando…</p></div></section>
<section class="sec"><h3>Posición en la tabla</h3><div id="ttb"><p class="muted">Cargando…</p></div></section>
<section class="sec rs"><h3>Reseña del equipo</h3><div id="trs"><p class="muted">Cargando…</p></div></section>
<section class="sec" id="tfs" hidden><h3>Fichajes y movimientos</h3><div class="nw" id="tfb"></div></section>
<section class="sec"><h3>Noticias</h3><div class="nw" id="tnw"><p class="muted">Cargando…</p></div></section>
</div>`;
    el.querySelector('.tback').onclick = cerrar;
    const $ = id => el.querySelector('#' + id);

    // Calendario: próximos partidos y últimos resultados
    partidos(t).then(({ prox, res }) => {
      const fila = (p, fin) => `<div><span class="fe"><b>${esc(fecha(p.fecha, fin))}</b>${p.local ? 'Local' : 'Visita'}</span><span class="vs2">${p.rlogo ? `<img src="${esc(p.rlogo)}" alt="" loading="lazy">` : ''}<span>${p.local ? 'vs' : 'en'} ${esc(p.rival)}</span></span><span class="rs2">${fin ? `${esc(p.marcador)}${p.r ? `<span class="bd ${p.r}">${p.r}</span>` : ''}` : esc(hora(p.fecha))}</span></div>`;
      $('tpx').innerHTML = prox.length ? prox.slice(0, 6).map(p => fila(p, false)).join('') : '<p class="muted">No hay partidos programados por ahora.</p>';
      $('tre').innerHTML = res.length ? res.slice(0, 6).map(p => fila(p, true)).join('') : '<p class="muted">Sin resultados recientes.</p>';
    }).catch(() => { $('tpx').innerHTML = $('tre').innerHTML = '<p class="muted">No se pudo cargar el calendario.</p>'; });

    // Tabla y datos de posición
    tabla(Object.assign({}, t, { teamId: t.ruta === 'mlbapi' ? t.id : undefined })).then(T => {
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

  // ---------- Calendario del equipo ----------
  const TZ = undefined; // la hora del teléfono de cada usuario (su país)
  const fecha = (iso, fin) => new Date(iso).toLocaleDateString('es-CL', { weekday: 'short', day: 'numeric', month: 'short', timeZone: TZ }).replace('.', '');
  const hora = iso => new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
  const num = v => v == null ? null : typeof v === 'object' ? (v.displayValue ?? v.value) : v;
  async function partidos(t) {
    const ahora = Date.now(), lista = [];
    if (t.ruta === 'mlbapi') {
      const tm = (await pedir(`${MLB}/teams/${t.id}`)).teams[0];
      const d = n => new Date(ahora + n * 864e5).toISOString().slice(0, 10);
      const j = await pedir(`${MLB}/schedule?teamId=${t.id}&sportId=${tm.sport.id}&startDate=${d(-40)}&endDate=${d(40)}`);
      for (const dd of j.dates || []) for (const gm of dd.games || []) {
        const loc = String(gm.teams.home.team.id) === String(t.id), yo = loc ? gm.teams.home : gm.teams.away, el = loc ? gm.teams.away : gm.teams.home;
        const fin = (gm.status || {}).abstractGameState === 'Final';
        lista.push({ fecha: gm.gameDate, local: loc, rival: el.team.name, rlogo: `https://www.mlbstatic.com/team-logos/${el.team.id}.svg`, fin, marcador: fin ? `${yo.score ?? '-'}-${el.score ?? '-'}` : '', r: fin ? (yo.isWinner ? 'G' : 'P') : '' });
      }
    } else if (t.ruta && t.id && t.ruta !== 'tsdb') {
      const urls = [`${ESPN}/site/v2/sports/${t.ruta}/teams/${t.id}/schedule`];
      if (t.sport === 'futbol') urls.push(urls[0] + '?fixture=true');
      const vistos = new Set();
      for (const u of urls) {
        let j; try { j = await pedir(u); } catch (e) { continue; }
        for (const ev of j.events || []) {
          if (vistos.has(ev.id)) continue; vistos.add(ev.id);
          const c = (ev.competitions || [])[0] || {}, cs = c.competitors || [];
          const yo = cs.find(x => String((x.team || {}).id) === String(t.id)) || cs[0], el = cs.find(x => x !== yo);
          if (!yo || !el) continue;
          const st = ((c.status || ev.status || {}).type) || {}, fin = !!st.completed;
          const a = num(yo.score), b = num(el.score);
          let r = '';
          if (fin) r = yo.winner ? 'G' : el.winner ? 'P' : (a != null && a == b ? 'E' : (+a > +b ? 'G' : 'P'));
          lista.push({ fecha: ev.date, local: yo.homeAway === 'home', rival: (el.team || {}).displayName || (el.team || {}).name, rlogo: (((el.team || {}).logos || [])[0] || {}).href || (el.team || {}).logo, fin, marcador: fin ? `${a ?? '-'}-${b ?? '-'}` : '', r });
        }
      }
    }
    const prox = lista.filter(p => !p.fin && new Date(p.fecha) > ahora - 3 * 36e5).sort((x, y) => new Date(x.fecha) - new Date(y.fecha));
    const res = lista.filter(p => p.fin).sort((x, y) => new Date(y.fecha) - new Date(x.fecha));
    return { prox, res };
  }

  // ---------- Buscador de equipos ----------
  const DEP = { soccer: 'futbol', basketball: 'basquet', baseball: 'beisbol', football: 'americano', hockey: 'hockey' };
  const LIGANOM = { 'eng.1': 'Premier League', 'esp.1': 'La Liga', 'ita.1': 'Serie A', 'ger.1': 'Bundesliga', 'fra.1': 'Ligue 1', 'por.1': 'Liga de Portugal', 'ned.1': 'Eredivisie', 'mex.1': 'Liga MX', 'arg.1': 'Liga Argentina', 'bra.1': 'Brasileirão', 'chi.1': 'Primera División de Chile', 'usa.1': 'MLS', 'eng.w.1': 'Superliga Femenina', 'usa.nwsl': 'NWSL', 'col.1': 'Liga BetPlay', 'per.1': 'Liga 1 Perú', 'uru.1': 'Liga Uruguaya', 'ecu.1': 'LigaPro Ecuador', 'ven.1': 'Liga FUTVE', 'par.1': 'Primera de Paraguay', 'bol.1': 'Liga de Bolivia', 'eng.2': 'Championship', 'esp.2': 'LaLiga 2', 'ita.2': 'Serie B', 'ger.2': '2. Bundesliga', 'fra.2': 'Ligue 2', 'sco.1': 'Liga de Escocia', 'tur.1': 'Liga de Turquía', 'bel.1': 'Liga de Bélgica', 'ksa.1': 'Liga de Arabia Saudita', nba: 'NBA', wnba: 'WNBA', 'nba-development': 'NBA G League', nfl: 'NFL', 'college-football': 'NCAA Football', nhl: 'NHL', mlb: 'MLB', 'mens-college-basketball': 'NCAA Básquet' };
  const ligaMlb = n => { const t = String(n || '').toLowerCase(); for (const [k, v] of [['venez', 'LVBP Venezuela'], ['domin', 'LIDOM República Dominicana'], ['pac', 'Liga Mexicana del Pacífico'], ['clemente', 'LBPRC Puerto Rico'], ['puerto', 'LBPRC Puerto Rico'], ['carib', 'Serie del Caribe'], ['central league', 'NPB Japón'], ['pacific league', 'NPB Japón'], ['nippon', 'NPB Japón'], ['mexic', 'LMB México']]) if (t.includes(k)) return v; return n || 'Béisbol'; };
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  let mlbEquipos = null;
  async function equiposMlb() {
    if (mlbEquipos) return mlbEquipos;
    const out = [];
    for (const sid of [17, 31]) { try { const j = await pedir(`${MLB}/teams?sportId=${sid}`); for (const t of j.teams || []) out.push({ id: t.id, nombre: t.name, logo: `https://www.mlbstatic.com/team-logos/${t.id}.svg`, sport: 'beisbol', ruta: 'mlbapi', league: ligaMlb((t.league || {}).name) }); } catch (e) { } }
    return mlbEquipos = out;
  }
  async function buscar(q) {
    const nq = norm(q);
    const [esp, mlb] = await Promise.all([
      pedir(`https://site.web.api.espn.com/apis/common/v3/search?query=${encodeURIComponent(q)}&limit=12&type=team`).then(j => (j.items || []).filter(i => DEP[i.sport]).map(i => { const slug = i.defaultLeagueSlug || i.league; return { id: i.id, nombre: i.displayName, logo: ((i.logos || [])[0] || {}).href, sport: DEP[i.sport], ruta: `${i.sport}/${slug}`, league: LIGANOM[slug] || slug.toUpperCase() }; })).catch(() => []),
      equiposMlb().then(l => l.filter(t => norm(t.nombre).includes(nq))).catch(() => []),
    ]);
    const vistos = new Set();
    return [...mlb, ...esp].filter(t => { const k = t.nombre + '|' + t.league; if (vistos.has(k)) return false; vistos.add(k); return true; }).slice(0, 12);
  }
  function montarBuscador() {
    const w = document.querySelector('header .wrap');
    if (!w || document.getElementById('q')) return;
    const box = document.createElement('div');
    box.className = 'srch';
    box.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg><input id="q" type="search" placeholder="Busca tu equipo…" autocomplete="off" aria-label="Buscar equipo"><div class="qr" id="qr" hidden></div>';
    w.appendChild(box);
    const inp = box.querySelector('input'), qr = box.querySelector('#qr');
    let tm = null, ult = [], n = 0;
    inp.addEventListener('input', () => {
      clearTimeout(tm);
      const q = inp.value.trim();
      if (q.length < 2) { qr.hidden = true; return; }
      tm = setTimeout(async () => {
        const id = ++n;
        qr.hidden = false; qr.innerHTML = '<p>Buscando…</p>';
        const r = await buscar(q);
        if (id !== n) return;
        ult = r;
        qr.innerHTML = r.length ? r.map((t, i) => `<button data-i="${i}">${t.logo ? `<img src="${esc(t.logo)}" alt="" loading="lazy">` : '<span style="width:30px"></span>'}<span><b>${esc(t.nombre)}</b><small>${esc(t.league)}</small></span></button>`).join('') : '<p>No encontré ese equipo. Prueba con otro nombre.</p>';
      }, 300);
    });
    qr.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b) return; const t = ult[+b.dataset.i]; qr.hidden = true; inp.value = ''; inp.blur(); equipo(t); });
    document.addEventListener('click', e => { if (!box.contains(e.target)) qr.hidden = true; });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montarBuscador); else montarBuscador();

  window.SMT = { tabla, detalle, vista, equipo, cerrar, buscar };
})();
