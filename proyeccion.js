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
  const proy = (v, frac, previo, peso = 1.2) => {   // peso bajo = se confía más en lo habitual (goles: son pocos y engañan)
    if (frac >= 1) return v;
    const ritmo = v / Math.max(frac, 0.08);
    if (previo == null) return ritmo;
    const w = Math.min(1, frac * peso);
    return v + (w * ritmo + (1 - w) * previo) * (1 - frac);
  };
  const PREVIO = { // por equipo, partido completo (promedios de las grandes ligas)
    futbol: { wonCorners: 5, totalShots: 12.5, shotsOnTarget: 4.3, yellowCards: 2, foulsCommitted: 11, offsides: 2 },
    hockey: { goles: 3, shotsTotal: 30, blockedShots: 14, hits: 22, penaltyMinutes: 8 }
  };


  // ---------- probabilidades de los mercados que más se apuestan en vivo ----------
  const fact = n => { let f = 1; for (let i = 2; i <= n; i++) f *= i; return f; };
  const pois = (k, l) => Math.exp(-l) * Math.pow(l, k) / fact(k);
  const ncdf = x => 0.5 * (1 + Math.tanh(0.7978845608 * (x + 0.044715 * x * x * x)));   // aproximación normal
  const masDe = (linea, actual, lam) => { const falta = Math.floor(linea - actual) + 1; if (falta <= 0) return 1; let p = 0; for (let k = 0; k < falta; k++) p += pois(k, lam); return Math.max(0, 1 - p); };
  const pc = p => Math.round(Math.max(0, Math.min(1, p)) * 100);
  function resultado(gh, ga, lh, la, empateLocal) { // gana local / empate / visita con lo que falta (Poisson)
    let h = 0, d = 0, a = 0;
    for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) { const p = pois(i, lh) * pois(j, la); const x = gh + i, y = ga + j; if (x > y) h += p; else if (x < y) a += p; else d += p; }
    if (empateLocal != null) { h += d * empateLocal; a += d * (1 - empateLocal); d = 0; }
    return { h, d, a };
  }
  function tarjeta(titulo, opciones, nota) {
    const mx = Math.max(...opciones.map(o => o[1]));
    return `<div class="mk"><b class="mkt">${esc(titulo)}</b>${opciones.map(([n, p]) => `<div class="mko${p === mx ? ' top' : ''}"><span>${esc(n)}</span><i style="width:${pc(p)}%"></i><em>${pc(p)}%</em></div>`).join('')}${nota ? `<small>${esc(nota)}</small>` : ''}</div>`;
  }
  const lineas = (proyTotal, actual) => { const base = Math.max(actual + 0.5, Math.round(proyTotal) - 0.5); return [base, base + 2]; };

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
    let html = '', mk = '';
    if (g.sport === 'futbol') {
      const st = [['wonCorners', 'Córners'], ['totalShots', 'Tiros'], ['shotsOnTarget', 'Tiros al arco'], ['yellowCards', 'Amarillas'], ['foulsCommitted', 'Faltas'], ['offsides', 'Fueras de juego']]
        .filter(([k]) => H[k] != null || A[k] != null);
      const esp = (g.modelo || {}).esperado || {};
      html += tablaEq(g, [filaEq('Goles', sc.h || 0, sc.a || 0, av.frac, av.mitad, [esp.h || 1.4, esp.a || 1.15]),
        ...st.map(([k, n]) => filaEq(n, num(H[k]), num(A[k]), av.frac, av.mitad, [PREVIO.futbol[k], PREVIO.futbol[k]]))]);
      { // mercados
        const restH = Math.max(0, proy(sc.h || 0, av.frac, esp.h || 1.4, 0.5) - (sc.h || 0)), restA = Math.max(0, proy(sc.a || 0, av.frac, esp.a || 1.15, 0.5) - (sc.a || 0));
        const R = resultado(sc.h || 0, sc.a || 0, restH, restA), nadie = Math.exp(-(restH + restA)), tot = (sc.h || 0) + (sc.a || 0);
        mk += tarjeta('Ganador del partido', [[g.home, R.h], ['Empate', R.d], [g.away, R.a]]);
        mk += tarjeta('Próximo gol', [[g.home, restH / (restH + restA || 1) * (1 - nadie)], ['Ninguno', nadie], [g.away, restA / (restH + restA || 1) * (1 - nadie)]]);
        const lg = [tot + 0.5, Math.max(tot + 1.5, 2.5)];
        mk += tarjeta('Total de goles', lg.map(L => [`Más de ${L}`, masDe(L, tot, restH + restA)]));
        const ambos = (sc.h > 0 ? 1 : 1 - Math.exp(-restH)) * (sc.a > 0 ? 1 : 1 - Math.exp(-restA));
        mk += tarjeta('Ambos marcan', [['Sí', ambos], ['No', 1 - ambos]]);
        const ch = num(H.wonCorners), ca = num(A.wonCorners);
        if (H.wonCorners != null) {
          const pch = proy(ch, av.frac, 5), pca = proy(ca, av.frac, 5), lc = lineas(pch + pca, ch + ca), lam = pch + pca - ch - ca;
          mk += tarjeta('Córners del partido', lc.map(L => [`Más de ${L}`, masDe(L, ch + ca, lam)]), `Van ${ch + ca} · se esperan ~${Math.round(pch + pca)}`);
          if (av.mitad != null) { const p1 = proy(ch + ca, av.mitad, 5), l1 = Math.max(ch + ca + 0.5, Math.round(p1) - 0.5); mk += tarjeta('Córners 1er tiempo', [[`Más de ${l1}`, masDe(l1, ch + ca, p1 - ch - ca)]], `Van ${ch + ca} · se esperan ~${Math.round(p1)} al descanso`); }
          const rc = resultado(ch, ca, pch - ch, pca - ca);
          mk += tarjeta('Quién saca más córners', [[g.home, rc.h], ['Iguales', rc.d], [g.away, rc.a]]);
        }
        if (H.yellowCards != null) {
          const yh = num(H.yellowCards), ya = num(A.yellowCards), py = proy(yh, av.frac, 2) + proy(ya, av.frac, 2), ly = lineas(py, yh + ya);
          mk += tarjeta('Tarjetas amarillas', ly.map(L => [`Más de ${L}`, masDe(L, yh + ya, py - yh - ya)]), `Van ${yh + ya} · se esperan ~${Math.round(py)}`);
        }
      }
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
      { // mercados
        const falta = 1 - av.frac, ph = proy(sc.h || 0, av.frac), pa = proy(sc.a || 0, av.frac), T = ph + pa;
        const margen = (sc.h || 0) - (sc.a || 0) + ((g.modelo || {}).margen_local || 0) * falta, sdM = 12 * Math.sqrt(falta) + 0.5;
        const wp = g.res && g.res.wp != null ? g.res.wp : ncdf(margen / sdM);
        mk += tarjeta('Ganador del partido', [[g.home, wp], [g.away, 1 - wp]]);
        const sdT = 15 * Math.sqrt(falta) + 0.5, lt = Math.round(T) - 0.5;
        mk += tarjeta('Total de puntos', [lt - 6, lt, lt + 6].filter(L => L > (sc.h || 0) + (sc.a || 0)).map(L => [`Más de ${L}`, 1 - ncdf((L - T) / sdT)]), `Se proyectan ~${Math.round(T)} puntos`);
        const fav = margen >= 0 ? 'h' : 'a', hcp = Math.max(1.5, Math.round(Math.abs(margen)) - 0.5);
        mk += tarjeta(`Hándicap: ${fav === 'h' ? g.home : g.away} -${hcp}`, [['Cubre', 1 - ncdf((hcp - Math.abs(margen)) / sdM)], ['No cubre', ncdf((hcp - Math.abs(margen)) / sdM)]], `Diferencia esperada: ${Math.abs(margen).toFixed(1)} pts`);
        const props = jug.map(j => ({ j, v: num(j.v.PTS), p: proy(num(j.v.PTS), av.frac) })).filter(x => x.v > 0).sort((x, y) => y.p - x.p).slice(0, 5);
        if (props.length) mk += `<div class="mk mkw"><b class="mkt">Puntos por jugador</b>${props.map(({ j, v, p }) => {
          const L = Math.max(v + 0.5, Math.floor(p) - 0.5), sd = Math.sqrt(Math.max(1, p - v)) * 1.7 + 0.5, pr = 1 - ncdf((L - p) / sd);
          return `<div class="mko${pr >= 0.5 ? ' top' : ''}"><span>${esc(j.nombre)} más de ${L}</span><i style="width:${pc(pr)}%"></i><em>${pc(pr)}%</em></div>`; }).join('')}<small>Lleva → proyección: ${props.map(x => `${esc(x.j.nombre.split(' ').pop())} ${x.v}→${Math.round(x.p)}`).join(' · ')}</small></div>`;
      }
      const jj = jugadores(jug, [['PTS', 'pts'], ['REB', 'reb'], ['AST', 'ast'], ['3PT', 'triples', 1]], av.frac, g);
      if (jj) html += `<h4>Jugadores: lo que llevan → lo que van a hacer</h4>${jj}`;
    } else if (g.sport === 'hockey') {
      html += tablaEq(g, [filaEq('Goles', sc.h || 0, sc.a || 0, av.frac, null, [3, 3]),
        ...[['shotsTotal', 'Tiros'], ['blockedShots', 'Bloqueos'], ['hits', 'Golpes'], ['penaltyMinutes', 'Min. castigo']].filter(([k]) => H[k] != null).map(([k, n]) => filaEq(n, num(H[k]), num(A[k]), av.frac, null, [PREVIO.hockey[k], PREVIO.hockey[k]]))]);
      { // mercados
        const rh = Math.max(0, proy(sc.h || 0, av.frac, 3, 0.6) - (sc.h || 0)), ra = Math.max(0, proy(sc.a || 0, av.frac, 3, 0.6) - (sc.a || 0)), R = resultado(sc.h || 0, sc.a || 0, rh, ra, 0.52), nadie = Math.exp(-(rh + ra)), tot = (sc.h || 0) + (sc.a || 0);
        mk += tarjeta('Ganador (incluye prórroga)', [[g.home, R.h], [g.away, R.a]]);
        mk += tarjeta('Próximo gol', [[g.home, rh / (rh + ra || 1) * (1 - nadie)], ['Ninguno', nadie], [g.away, ra / (rh + ra || 1) * (1 - nadie)]]);
        mk += tarjeta('Total de goles', [Math.max(tot + 0.5, 5.5), Math.max(tot + 1.5, 6.5)].map(L => [`Más de ${L}`, masDe(L, tot, rh + ra)]));
      }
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
    return { html: (mk ? `<div class="mks">${mk}</div><h4>Estadísticas y ritmo</h4>` : '') + html, pct, texto: g.sport === 'futbol' ? `Minuto ${av.min}` : `${pct}% del partido jugado` };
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
    let mk = '';
    { // mercados
      const rH = num((T.home || {}).runs), rA = num((T.away || {}).runs), lh = Math.max(0, proy(rH, frac, 4.5, 0.8) - rH), la = Math.max(0, proy(rA, frac, 4.5, 0.8) - rA);
      const R = resultado(rH, rA, lh, la, 0.53);
      mk += tarjeta('Ganador (incluye extra innings)', [[g.home, R.h], [g.away, R.a]]);
      const tot = rH + rA, lt = Math.max(tot + 0.5, Math.round(tot + lh + la) - 0.5);
      mk += tarjeta('Total de carreras', [lt, lt + 2].map(L => [`Más de ${L}`, masDe(L, tot, lh + la)]), `Se esperan ~${Math.round(tot + lh + la)} carreras`);
      const dif = rH - rA;
      mk += tarjeta(`Run line: ${dif >= 0 ? g.home : g.away} -1.5`, [['Cubre', (() => { let p = 0; for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) { const x = (rH + i) - (rA + j); if ((dif >= 0 ? x : -x) >= 2) p += pois(i, lh) * pois(j, la); } return p; })()], ['No cubre', 0]].map((o, k, arr) => k ? [o[0], 1 - arr[0][1]] : o));
    }
    html = `<div class="mks">${mk}</div><h4>Estadísticas y ritmo</h4>` + html;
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
    for (const l of lanz) if (l.v.IP > 0) { const L = Math.max(l.v.K + 0.5, Math.round(l.proyK) - 0.5); html = html.replace('<h4>Estadísticas y ritmo</h4>', tarjeta(`Ponches de ${l.nombre}`, [[`Más de ${L}`, masDe(L, l.v.K, Math.max(0, l.proyK - l.v.K))]], `Lleva ${l.v.K} · se esperan ~${Math.round(l.proyK)}`).replace('class="mk"', 'class="mk mkw"') + '<h4>Estadísticas y ritmo</h4>'); }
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
    if (!(window.SMAuth && SMAuth.esVip && SMAuth.esVip())) {   // el análisis en vivo es solo para VIP
      if (!el) { el = document.createElement('section'); el.className = 'sec'; el.id = 'proy'; lv.after(el); }
      el.hidden = false; ultimoId = null;
      if (!el.querySelector('.pylock')) el.innerHTML = `<div class="pylock"><h3>En vivo: mercados y proyección</h3>
        <p>Mientras se juega el partido, la IA calcula en tiempo real:</p>
        <ul><li>Quién gana y el próximo gol</li><li>Total de goles, puntos o carreras</li><li>Córners, tarjetas y hándicap</li><li>Lo que va a hacer cada jugador</li></ul>
        <button class="gold" data-vip="1">Hazte VIP para verlo</button></div>`;
      return;
    }
    if (el && el.querySelector('.pylock')) el.innerHTML = '';
    if (!forzar && g.id === ultimoId && Date.now() - ultimo < 45000) return;
    if (ocupado) return; ocupado = true;
    try {
      const r = g.ruta === 'mlbapi' ? await mlb(g) : g.ruta && g.ruta !== 'tsdb' ? await espn(g) : null;
      if (actual() !== g) return;
      if (!el) { el = document.createElement('section'); el.className = 'sec'; el.id = 'proy'; lv.after(el); }
      if (!r || !r.html) { el.hidden = true; return; }
      el.hidden = false;
      if (r.pct < 12) { el.innerHTML = `<h3>En vivo: mercados y proyección</h3><div class="pyb"><span style="width:${r.pct}%"></span></div><p class="pyp">${esc(r.texto)} · Todavía es muy temprano para proyectar: en unos minutos aparecen los números de cada equipo y jugador.</p>`; ultimo = Date.now(); ultimoId = g.id; return; }
      el.innerHTML = `<h3>En vivo: mercados y proyección</h3>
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
.pyb{height:6px;border-radius:3px;background:rgba(120,170,255,.14);overflow:hidden}.pyb span{display:block;height:100%;background:var(--volt,#acce42)}
.pyp{margin:6px 0 10px;font-size:13px;color:var(--mut)}.pyp i{font-style:normal;opacity:.85}
.pyt{width:100%;border-collapse:collapse;font-size:14px;font-variant-numeric:tabular-nums}
.pyt th{font:700 12px Inter;color:var(--mut);text-align:end;padding:4px 6px;white-space:nowrap;max-width:90px;overflow:hidden;text-overflow:ellipsis}
.pyt td{padding:7px 6px;border-top:1px solid var(--line);text-align:end;white-space:nowrap}
.pyt td:first-child,.pyt th:first-child{text-align:start;font-weight:600}
.pyt td small{display:block;font-weight:600;color:var(--mut);font-size:11px}
.pyt td i{font-style:normal;color:var(--volt,#acce42);font-weight:700}
.pyt td b{color:#fff}
#proy h4{margin:14px 0 8px;font:800 italic 16px "Barlow Condensed",Inter;text-transform:uppercase;letter-spacing:.6px;color:#cfdaf0}
.pyj{display:grid;gap:6px}
.pyj>div{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:12px;background:rgba(120,170,255,.05);border:1px solid var(--line)}
.pyn{flex:1;min-width:0;font-weight:700;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pyn small{display:block;font-weight:500;color:var(--mut);font-size:11px;overflow:hidden;text-overflow:ellipsis}
.pyn em{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;background:var(--volt,#acce42)}.pyn em.a{background:var(--cyan,#3fa3b9)}
.pyv{display:flex;gap:10px;flex:none}
.pyv b{display:grid;justify-items:center;font:800 16px "Barlow Condensed",Inter;line-height:1.1;min-width:38px}
.pyv b i{font-style:normal;font-size:13px;color:var(--volt,#acce42)}
.pyv b small{font:600 10px Inter;color:var(--mut)}
.pyf{margin:10px 0 0;font-size:12px;color:var(--mut)}
@media (max-width:420px){.pyv{gap:6px}.pyv b{min-width:32px}}
.mks{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:10px;margin:4px 0 6px}
.mk{background:rgba(8,17,34,.8);border:1px solid var(--line);border-radius:14px;padding:10px 12px;display:grid;gap:6px}
.mkw{grid-column:1/-1}
.mkt{font:800 italic 15px "Barlow Condensed",Inter;text-transform:uppercase;letter-spacing:.6px;color:#cfdaf0}
.mko{position:relative;display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:34px;padding:0 10px;border-radius:9px;background:rgba(120,170,255,.07);overflow:hidden;font-size:14px;font-weight:600}
.mko span{position:relative;z-index:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mko i{position:absolute;left:0;top:0;bottom:0;background:rgba(120,170,255,.10)}
.mko em{position:relative;z-index:1;font:800 17px "Barlow Condensed",Inter;font-style:normal}
.mko.top{border:1px solid var(--volt,#acce42)}.mko.top i{background:rgba(172,206,66,.22)}.mko.top em{color:var(--volt,#acce42)}
.mk small{font-size:12px;color:var(--mut)}
.pylock{display:grid;gap:8px;padding:4px 2px}.pylock p{margin:0;color:var(--mut)}.pylock ul{margin:0;padding-left:20px;color:#cfdaf0;line-height:1.6}
#proy:has(.pylock){border:2px solid #d9b84a!important;background:linear-gradient(160deg,rgba(217,184,74,.10),rgba(8,17,34,.9))!important}`;
  document.head.appendChild(css);
})();
