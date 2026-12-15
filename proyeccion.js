// ScoreMind · Proyección en vivo: mientras el partido se juega, calcula a qué ritmo va cada equipo y cada jugador
// y proyecta cómo terminará (puntos de cada jugador, córners, tiros, tarjetas, ponches…). Se actualiza cada 45 segundos.
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const actual = () => (window.SMD ? SMD().cur : null);
  const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isNaN(n) ? 0 : n; };
  const hechos = v => num(String(v ?? '').split('-')[0]);           // "3-7" → 3 (triples metidos)
  const r1 = v => Math.round(v * 10) / 10;
  const DUR = { basquet: [4, 12], americano: [4, 15], hockey: [3, 20] };   // períodos y minutos de cada uno
  let ultimo = 0, ultimoId = null, ocupado = false;

  // ---------- cuánto del partido se ha jugado (0 a 1) ----------
  function avance(g, comp) {
    const st = comp.status || {}, p = st.period || 1, reloj = String(st.displayClock || '0:00');
    if (g.sport === 'futbol') {
      const m = parseInt(reloj, 10) || (/HT|Half|Entretiempo/i.test(((st.type || {}).shortDetail) || '') ? 45 : 1);
      return { frac: Math.min(1, m / 90), min: m, mitad: p <= 1 && m <= 45 ? m / 45 : null };
    }
    let [np, lp] = DUR[g.sport] || [4, 12];
    if (/college|ncaa/i.test(g.ruta || '')) { np = 2; lp = 20; }
    const pz = reloj.split(':'), mm = pz.length > 1 ? parseFloat(pz[0]) || 0 : 0, ss = parseFloat(pz[pz.length - 1]) || 0;   // "4:32" o "12.5" (último minuto)
    const jugado = Math.min(np, p - 1) * lp + (p <= np ? lp - (mm + ss / 60) : 0);
    return { frac: Math.max(0.01, Math.min(1, jugado / (np * lp))), min: jugado };
  }

  // ---------- proyección: lo que lleva + lo que falta al mismo ritmo (moderado al principio) ----------
  // Con "previo" (lo normal en un partido completo) mezcla el ritmo de hoy con lo habitual, como hacen los modelos en vivo:
  // al principio pesa más lo habitual y, a medida que avanza el partido, pesa más lo que está pasando.
  const proy = (v, frac, previo) => {
    if (frac >= 1) return v;
    const ritmo = v / Math.max(frac, 0.08);
    if (previo == null) return ritmo;
    const w = Math.min(1, frac * 1.2);
    return v + (w * ritmo + (1 - w) * previo) * (1 - frac);
  };
  const PREVIO = { // por equipo, partido completo (promedios de las grandes ligas)
    futbol: { wonCorners: 5, totalShots: 12.5, shotsOnTarget: 4.3, yellowCards: 2, foulsCommitted: 11, offsides: 2 },
    hockey: { goles: 3, shotsTotal: 30, blockedShots: 14, hits: 22, penaltyMinutes: 8 }
  };

  // ---------- leer las estadísticas de ESPN ----------
  function equiposEspn(s) {
    const out = {};
    ((s.boxscore || {}).teams || []).forEach((t, i) => {
      const lado = t.homeAway || (i === 0 ? 'away' : 'home');   // ESPN pone primero al visitante
      const m = {};
      for (const x of t.statistics || []) m[x.name] = x.displayValue ?? x.value;
      out[lado === 'home' ? 'h' : 'a'] = m;
    });
    return out;
  }
  function jugadoresEspn(s, comp) {
    const ladoDe = {};
    for (const c of comp.competitors || []) ladoDe[c.id || (c.team || {}).id] = c.homeAway === 'home' ? 'h' : 'a';
    const lista = [];
    for (const t of (s.boxscore || {}).players || []) {
      const lado = ladoDe[(t.team || {}).id] || 'h';
      for (const grp of t.statistics || []) {
        const lab = (grp.labels || grp.names || []).map(x => String(x).toUpperCase());
        for (const a of grp.athletes || []) {
          if (a.didNotPlay || !a.stats || !a.stats.length) continue;
          const v = {};
          lab.forEach((k, i) => { v[k] = a.stats[i]; });
          const nombre = (a.athlete || {}).shortName || (a.athlete || {}).displayName || '?';
          if (lista.some(x => x.nombre === nombre && x.lado === lado)) continue;   // el hockey repite jugadores en "skaters"
          lista.push({ lado, grupo: (grp.name || grp.type || '').toLowerCase(), nombre, v });
        }
      }
    }
    return lista;
  }

  // ---------- armar lo que se muestra ----------
  function filaEq(nombre, h, a, frac, mitad, previo) {
    const [vh, va] = previo || [null, null];
    const ph = proy(h, frac, vh), pa = proy(a, frac, va);
    const m = mitad != null ? ` <small>1er tiempo: ~${Math.round(proy(h + a, mitad, previo ? (vh + va) / 2 : null))}</small>` : '';
    const f = Math.max(ph, pa) < 4 ? r1 : Math.round;   // números chicos (goles) con un decimal
    return `<tr><td>${esc(nombre)}${m}</td><td>${r1(h)} <i>→ ${f(ph)}</i></td><td>${r1(a)} <i>→ ${f(pa)}</i></td><td><b>~${f(ph + pa)}</b></td></tr>`;
  }
  function tablaEq(g, filas) {
    return `<table class="pyt"><thead><tr><th></th><th>${esc(g.home)}</th><th>${esc(g.away)}</th><th>Total</th></tr></thead><tbody>${filas.join('')}</tbody></table>`;
  }
  function jugadores(lista, cols, frac, g, max = 8) {
    // cols: [[clave, etiqueta, esHechos]]; ordena por la proyección de la primera columna
    const filas = lista.map(j => {
      const vals = cols.map(([k, , h]) => (h ? hechos : num)(j.v[k]));
      return { j, vals, orden: proy(vals[0], frac, cols[0][3]) };
    }).filter(x => x.vals.some(v => v > 0)).sort((a, b) => b.orden - a.orden).slice(0, max);
    if (!filas.length) return '';
    return `<div class="pyj">${filas.map(({ j, vals }) => `<div><span class="pyn"><em class="${j.lado}"></em>${esc(j.nombre)}<small>${esc(j.lado === 'h' ? g.home : g.away)}</small></span>
      <span class="pyv">${cols.map(([, et, , pv], i) => { const p = proy(vals[i], frac, pv); return `<b>${r1(vals[i])}<i>→ ${p < 3 && pv != null ? r1(p) : Math.round(p)}</i><small>${et}</small></b>`; }).join('')}</span></div>`).join('')}</div>`;
  }

  async function espn(g) {
    const s = await (await fetch(`https://site.api.espn.com/apis/site/v2/sports/${g.ruta}/summary?event=${encodeURIComponent(g.eid)}`)).json();
    const comp = ((s.header || {}).competitions || [{}])[0];
    if ((((comp.status || {}).type) || {}).state !== 'in') return null;
    const av = avance(g, comp), eq = equiposEspn(s), jug = jugadoresEspn(s, comp), H = eq.h || {}, A = eq.a || {};
    const sc = {}; for (const c of comp.competitors || []) sc[c.homeAway === 'home' ? 'h' : 'a'] = num(c.score);
    let html = '';
    if (g.sport === 'futbol') {
      const st = [['wonCorners', 'Córners'], ['totalShots', 'Tiros'], ['shotsOnTarget', 'Tiros al arco'], ['yellowCards', 'Amarillas'], ['foulsCommitted', 'Faltas'], ['offsides', 'Fueras de juego']]
        .filter(([k]) => H[k] != null || A[k] != null);
      const esp = (g.modelo || {}).esperado || {};
      html += tablaEq(g, [filaEq('Goles', sc.h || 0, sc.a || 0, av.frac, av.mitad, [esp.h || 1.4, esp.a || 1.15]),
        ...st.map(([k, n]) => filaEq(n, num(H[k]), num(A[k]), av.frac, av.mitad, [PREVIO.futbol[k], PREVIO.futbol[k]]))]);
      if (H.possessionPct != null) html += `<p class="pyp">Posesión: <b>${esc(H.possessionPct)}%</b> ${esc(g.home)} · <b>${esc(A.possessionPct)}%</b> ${esc(g.away)}</p>`;
      const tir = (s.rosters || []).flatMap(r => (r.roster || []).map(p => {
        const v = {}; for (const x of p.stats || []) v[x.name] = x.value ?? x.displayValue;
        return { lado: r.homeAway === 'home' ? 'h' : 'a', nombre: (p.athlete || {}).shortName || (p.athlete || {}).displayName || '?', v: { S: v.totalShots, SA: v.shotsOnTarget, G: v.totalGoals } };
      }));
      const jj = jugadores(tir, [['S', 'tiros', 0, 2.5], ['SA', 'al arco', 0, 1], ['G', 'goles', 0, 0.35]], av.frac, g, 5);
      if (jj) html += `<h4>Jugadores más peligrosos</h4>${jj}`;
    } else if (g.sport === 'basquet') {
      html += tablaEq(g, [filaEq('Puntos', sc.h || 0, sc.a || 0, av.frac),
        ...[['fieldGoalsMade-fieldGoalsAttempted', 'Tiros de campo', 1], ['threePointFieldGoalsMade-threePointFieldGoalsAttempted', 'Triples', 1], ['totalRebounds', 'Rebotes'], ['assists', 'Asistencias'], ['turnovers', 'Pérdidas']]
          .filter(([k]) => H[k] != null).map(([k, n, h]) => filaEq(n, (h ? hechos : num)(H[k]), (h ? hechos : num)(A[k]), av.frac))]);
      const jj = jugadores(jug, [['PTS', 'pts'], ['REB', 'reb'], ['AST', 'ast'], ['3PT', 'triples', 1]], av.frac, g);
      if (jj) html += `<h4>Jugadores: lo que llevan → lo que van a hacer</h4>${jj}`;
    } else if (g.sport === 'hockey') {
      html += tablaEq(g, [filaEq('Goles', sc.h || 0, sc.a || 0, av.frac, null, [3, 3]),
        ...[['shotsTotal', 'Tiros'], ['blockedShots', 'Bloqueos'], ['hits', 'Golpes'], ['penaltyMinutes', 'Min. castigo']].filter(([k]) => H[k] != null).map(([k, n]) => filaEq(n, num(H[k]), num(A[k]), av.frac, null, [PREVIO.hockey[k], PREVIO.hockey[k]]))]);
      const jj = jugadores(jug.filter(j => !/goalie/.test(j.grupo)), [['SOG', 'tiros'], ['G', 'goles'], ['A', 'asist.']], av.frac, g, 6);
      if (jj) html += `<h4>Jugadores</h4>${jj}`;
    } else if (g.sport === 'americano') {
      html += tablaEq(g, [filaEq('Puntos', sc.h || 0, sc.a || 0, av.frac),
        ...[['totalYards', 'Yardas'], ['netPassingYards', 'Yardas por pase'], ['rushingYards', 'Yardas por tierra'], ['firstDowns', 'Primeros intentos']].filter(([k]) => H[k] != null).map(([k, n]) => filaEq(n, num(H[k]), num(A[k]), av.frac))]);
      const pas = jugadores(jug.filter(j => /pass/.test(j.grupo)), [['YDS', 'yd pase'], ['TD', 'TD']], av.frac, g, 2);
      const car = jugadores(jug.filter(j => /rush|receiv/.test(j.grupo)), [['YDS', 'yardas'], ['TD', 'TD']], av.frac, g, 5);
      if (pas) html += `<h4>Mariscales</h4>${pas}`;
      if (car) html += `<h4>Corredores y receptores</h4>${car}`;
    }
    const pct = Math.round(av.frac * 100);
    return { html, pct, texto: g.sport === 'futbol' ? `Minuto ${av.min}` : `${pct}% del partido jugado` };
  }

  async function mlb(g) {
    const pk = encodeURIComponent(String(g.eid).replace(/^\D+/, ''));
    const [ls, bx] = await Promise.all([
      fetch(`https://statsapi.mlb.com/api/v1/game/${pk}/linescore`).then(r => r.json()),
      fetch(`https://statsapi.mlb.com/api/v1/game/${pk}/boxscore`).then(r => r.json())]);
    if (!ls.currentInning) return null;
    const inn = ls.currentInning, abajo = /bottom|end/i.test(ls.inningState || ls.inningHalf || '');
    const frac = Math.max(0.05, Math.min(1, ((inn - 1) + (abajo ? 0.5 : 0) + (ls.outs || 0) / 6) / 9));
    const T = ls.teams || {}, th = bx.teams || {};
    const tb = k => [(th.home || {}).teamStats, (th.away || {}).teamStats].map(t => num(((t || {}).batting || {})[k]));
    const [hh, ha] = tb('hits'), [kh, ka] = tb('strikeOuts'), [bh, ba] = tb('baseOnBalls');
    let html = tablaEq(g, [filaEq('Carreras', num((T.home || {}).runs), num((T.away || {}).runs), frac), filaEq('Hits', hh, ha, frac),
      filaEq('Ponches recibidos', kh, ka, frac), filaEq('Bases por bolas', bh, ba, frac)]);
    // Lanzadores en juego: ponches que llevan y cuántos haría si llega a 6 entradas
    const lanz = [];
    for (const [lado, t] of [['h', th.home || {}], ['a', th.away || {}]]) {
      const id = (t.pitchers || [])[ (t.pitchers || []).length - 1 ];
      const p = (t.players || {})['ID' + id]; if (!p) continue;
      const s = (p.stats || {}).pitching || {}, ip = num(String(s.inningsPitched || '0').replace(/\.(\d)/, (m, d) => '.' + Math.round(d / 3 * 10)));
      // abridor: hasta ~6 entradas; relevista: 1 o 2 entradas. Nunca más de lo que le queda al juego.
      const k = num(s.strikeOuts), abridor = (t.pitchers || [])[0] === id, queda = 9 * (1 - frac);
      const extra = Math.min(queda, Math.max(0, (abridor ? 6 : 1.5) - ip));
      lanz.push({ lado, nombre: (p.person || {}).fullName || '?', v: { K: k, P: num(s.numberOfPitches || s.pitchesThrown), IP: ip }, proyK: ip > 0 ? k + k / ip * extra : k });
    }
    if (lanz.length) html += `<h4>Lanzadores en el montículo</h4><div class="pyj">${lanz.map(l => `<div><span class="pyn"><em class="${l.lado}"></em>${esc(l.nombre)}<small>${esc(l.lado === 'h' ? g.home : g.away)}</small></span>
      <span class="pyv"><b>${l.v.K}<i>→ ${Math.round(l.proyK)}</i><small>ponches</small></b><b>${r1(l.v.IP)}<small>entradas</small></b><b>${l.v.P}<small>lanzamientos</small></b></span></div>`).join('')}</div>`;
    const bat = [];
    for (const [lado, t] of [['h', th.home || {}], ['a', th.away || {}]])
      for (const id of t.batters || []) { const p = (t.players || {})['ID' + id]; const s = ((p || {}).stats || {}).batting || {};
        if (s.atBats != null) bat.push({ lado, nombre: (p.person || {}).fullName || '?', v: { H: s.hits, HR: s.homeRuns, RBI: s.rbi } }); }
    const jj = jugadores(bat, [['H', 'hits'], ['HR', 'jonrones'], ['RBI', 'impulsadas']], frac, g, 6);
    if (jj) html += `<h4>Bateadores más calientes</h4>${jj}`;
    return { html, pct: Math.round(frac * 100), texto: `${abajo ? 'Baja' : 'Alta'} del ${inn}º` };
  }

  // ---------- pintar en la ficha del partido ----------
  async function actualizar(forzar) {
    const g = actual(), sheet = $('sheet'), lv = $('lv');
    let el = $('proy');
    if (!g || !sheet || !sheet.classList.contains('on') || !lv || !(g.res && g.res.estado === 'in')) { if (el) el.hidden = true; return; }
    if (!forzar && g.id === ultimoId && Date.now() - ultimo < 45000) return;
    if (ocupado) return; ocupado = true;
    try {
      const r = g.ruta === 'mlbapi' ? await mlb(g) : g.ruta && g.ruta !== 'tsdb' ? await espn(g) : null;
      if (actual() !== g) return;
      if (!el) { el = document.createElement('section'); el.className = 'sec'; el.id = 'proy'; lv.after(el); }
      if (!r || !r.html) { el.hidden = true; return; }
      el.hidden = false;
      if (r.pct < 12) { el.innerHTML = `<h3>Proyección en vivo</h3><div class="pyb"><span style="width:${r.pct}%"></span></div><p class="pyp">${esc(r.texto)} · Todavía es muy temprano para proyectar: en unos minutos aparecen los números de cada equipo y jugador.</p>`; ultimo = Date.now(); ultimoId = g.id; return; }
      el.innerHTML = `<h3>Proyección en vivo</h3>
        <div class="pyb"><span style="width:${r.pct}%"></span></div><p class="pyp">${esc(r.texto)} · <i>lo que llevan → cómo terminarían a este ritmo</i></p>
        ${r.html}<p class="pyf">Se actualiza solo cada 45 segundos. Es una proyección matemática del ritmo actual, no una garantía.</p>`;
      ultimo = Date.now(); ultimoId = g.id;
    } catch (e) { /* sin conexión: se intenta de nuevo en el próximo ciclo */ } finally { ocupado = false; }
  }
  setInterval(() => actualizar(false), 3000);
  document.addEventListener('click', () => setTimeout(() => { const g = actual(); if (g && g.id !== ultimoId) actualizar(true); }, 300));

  const css = document.createElement('style');
  css.textContent = `
#proy[hidden]{display:none}
.pyb{height:6px;border-radius:3px;background:rgba(120,170,255,.14);overflow:hidden}.pyb span{display:block;height:100%;background:var(--volt,#9db35a)}
.pyp{margin:6px 0 10px;font-size:13px;color:var(--mut)}.pyp i{font-style:normal;opacity:.85}
.pyt{width:100%;border-collapse:collapse;font-size:14px;font-variant-numeric:tabular-nums}
.pyt th{font:700 12px Inter;color:var(--mut);text-align:end;padding:4px 6px;white-space:nowrap;max-width:90px;overflow:hidden;text-overflow:ellipsis}
.pyt td{padding:7px 6px;border-top:1px solid var(--line);text-align:end;white-space:nowrap}
.pyt td:first-child,.pyt th:first-child{text-align:start;font-weight:600}
.pyt td small{display:block;font-weight:600;color:var(--mut);font-size:11px}
.pyt td i{font-style:normal;color:var(--volt,#9db35a);font-weight:700}
.pyt td b{color:#fff}
#proy h4{margin:14px 0 8px;font:800 italic 16px "Barlow Condensed",Inter;text-transform:uppercase;letter-spacing:.6px;color:#cfdaf0}
.pyj{display:grid;gap:6px}
.pyj>div{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:12px;background:rgba(120,170,255,.05);border:1px solid var(--line)}
.pyn{flex:1;min-width:0;font-weight:700;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pyn small{display:block;font-weight:500;color:var(--mut);font-size:11px;overflow:hidden;text-overflow:ellipsis}
.pyn em{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;background:var(--volt,#9db35a)}.pyn em.a{background:var(--cyan,#4f93a3)}
.pyv{display:flex;gap:10px;flex:none}
.pyv b{display:grid;justify-items:center;font:800 16px "Barlow Condensed",Inter;line-height:1.1;min-width:38px}
.pyv b i{font-style:normal;font-size:13px;color:var(--volt,#9db35a)}
.pyv b small{font:600 10px Inter;color:var(--mut)}
.pyf{margin:10px 0 0;font-size:12px;color:var(--mut)}
@media (max-width:420px){.pyv{gap:6px}.pyv b{min-width:32px}}`;
  document.head.appendChild(css);
})();
