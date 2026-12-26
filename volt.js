// ScoreMind · piezas del diseño "Cyber Stadium Volt": barra de abajo, cartel "IA veredicto de hoy" y círculo de confianza.
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const datos = () => (window.SMD ? SMD().D : null);   // datos de la app principal
  const actual = () => (window.SMD ? SMD().cur : null);

  // ---------- Barra de abajo ----------
  const ico = {
    partidos: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
    vivo: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="2.5"/><path d="M8 8a5.6 5.6 0 0 0 0 8M16 8a5.6 5.6 0 0 1 0 8M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14"/></svg>',
    top: '<svg viewBox="0 0 24 24"><path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/></svg>',
    vip: '<svg viewBox="0 0 24 24"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 10H5z"/></svg>',
    cal: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4M7.5 14.5l2 2 4-4"/></svg>'
  };
  const nav = document.createElement('nav');
  nav.className = 'bnav';
  nav.setAttribute('aria-label', 'Menú principal');
  nav.innerHTML = [['partidos', 'Partidos'], ['vivo', 'En Vivo'], ['top', 'Top Seguros'], ['vip', 'VIP']]
    .map(([k, t]) => `<button data-b="${k}" aria-pressed="${k === 'partidos'}">${ico[k]}<span>${t}</span></button>`).join('');
  document.body.appendChild(nav);
  document.body.classList.add('con-bnav');

  const cerrarFichas = () => {
    if ($('sheet') && $('sheet').classList.contains('on') && $('back')) $('back').click();
    if (window.SMT && SMT.cerrar && $('team') && $('team').classList.contains('on')) SMT.cerrar();
  };
  const pestaña = t => { const b = document.querySelector(`#tabs button[data-t="${t}"]`); if (b) b.click(); return !!b; };
  const marcar = k => nav.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.b === k));
  const aviso = t => { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2600); };

  nav.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const k = b.dataset.b;
    if (k === 'vip') { if (window.SMAuth && SMAuth.esVip && SMAuth.esVip()) zonaVip(); else if ($('vb')) $('vb').click(); return; }
    if (k !== 'top' && k !== 'cal') cerrarZona();   // si estaba en la Zona VIP o en Top Seguros, los otros botones la cierran y llevan a su parte
    cerrarFichas();
    if (k === 'partidos') { pestaña('todos'); marcar(k); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    if ((k === 'vivo' || k === 'partidos') && window.SMHoy && datos() && datos().date !== SMHoy()) irDia(SMHoy());   // En Vivo siempre es de hoy
    if (k === 'vivo') {
      if (pestaña('vivo')) { marcar(k); window.scrollTo({ top: 0, behavior: 'smooth' }); }
      else aviso('No hay partidos en vivo en este momento');
    }
    if (k === 'top') { zonaTop(); return; }
    if (k === 'cal') { zonaCal(); return; }
  });


  // ---------- ZONA VIP: una página solo para VIP con todo lo de la IA junto ----------
  const NOMDEP = { futbol: 'Fútbol', basquet: 'Básquet', beisbol: 'Béisbol', hockey: 'Hockey', americano: 'Fútbol americano' };
  function abrirPartido(id) {
    cerrarZona();
    // los partidos terminados están en la pestaña "Finalizados"; los demás en "Todos"
    const busca = () => document.querySelector(`#list [data-id="${CSS.escape(id)}"]`);
    const ir = t => { const x = document.querySelector(`#tabs button[data-t="${t}"]`); if (x) x.click(); return !!x; };
    const D = window.SMD && window.SMD().D, g = D && (D.games || []).find(x => String(x.id) === String(id));
    const fin = !!(g && g.res && g.res.estado === 'post');
    if (!ir(fin ? 'fin' : 'todos')) ir('todos');
    setTimeout(() => {
      const b = busca(); if (b) return b.click();
      if (ir(fin ? 'todos' : 'fin')) setTimeout(() => { const b2 = busca(); if (b2) b2.click(); }, 80);   // por si acaso, lo busca en la otra
    }, 80);
  }
  function cerrarZona() { const z = $('zvip'); if (z) z.hidden = true; document.body.classList.remove('zv-on'); nav.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.b === 'partidos')); }
  const nomPick = (g, k) => k === 'h' ? g.home : k === 'a' ? g.away : 'Empate';
  const txtPick = (g, k) => k === 'd' ? 'Empate' : 'Gana ' + nomPick(g, k);
  // Pick recomendado: si el favorito es claro (70%+) quién gana; si el partido es parejo, la opción más segura
  // (doble oportunidad o el mercado más probable: más de 1,5 goles, córners, ambos marcan...).
  function pickDe(g) {
    const ia = g.ia; if (!ia || !ia.prob || !ia.ganador) return null;
    if (ia.pick && ia.pick.nombre) return ia.pick;
    const pr = ia.prob, gan = ia.ganador;
    const cand = [{ tipo: 'ganador', lado: gan, prob: pr[gan], nombre: txtPick(g, gan) }];
    if (pr.d != null) { const l = pr.h >= pr.a ? 'h' : 'a'; cand.push({ tipo: 'doble', lado: l, prob: Math.round((pr[l] + pr.d) * 10) / 10, nombre: nomPick(g, l) + ' o empate (doble oportunidad)' }); }
    for (const m of (ia.mercados || []).concat(ia.opciones || [])) cand.push({ tipo: m.tipo, linea: m.linea, equipo: m.equipo, nombre: m.nombre || m.tipo, prob: m.prob });
    if (pr[gan] >= 70) return cand[0];
    const b = cand.filter(c => c.prob <= 92);
    let mejor = b.length ? b.reduce((x, y) => (y.prob > x.prob ? y : x)) : cand[0];
    if (mejor !== cand[0] && cand[0].prob >= mejor.prob - 3) mejor = cand[0];
    return mejor;
  }
  window.SMPick = pickDe;
  function evaluar(pk, R) {   // ¿se cumplió? true / false / null (todavía no se sabe o devuelto). Igual que el robot.
    if (!pk || (R.estado !== 'in' && R.estado !== 'post')) return null;
    const fin = R.estado === 'post', h = R.h, a = R.a, t = pk.tipo || '', l = pk.linea || 0, tot = h + a;
    const [mio, otro] = pk.equipo === 'a' ? [a, h] : [h, a];
    const total = (v, mas) => v == null ? null : mas ? (v > l ? true : fin ? false : null) : (v > l ? false : fin ? true : null);
    if (t === 'goles_mas' || t === 'puntos_mas') return total(tot, true);
    if (t === 'goles_menos' || t === 'puntos_menos') return total(tot, false);
    if (t === 'corners_mas') return total(R.corners, true);
    if (t === 'corners_menos') return total(R.corners, false);
    if (t === 'tarjetas_mas') return total(R.tarjetas, true);
    if (t === 'tarjetas_menos') return total(R.tarjetas, false);
    if (t === 'ambos_marcan_si') return h > 0 && a > 0 ? true : fin ? false : null;
    if (t === 'ambos_marcan_no') return h > 0 && a > 0 ? false : fin ? true : null;
    if (t === 'equipo_mas') return mio > l ? true : fin ? false : null;
    if (!fin) return null;
    if (t === 'ganador') return (h > a ? 'h' : a > h ? 'a' : 'd') === pk.lado;
    if (t === 'doble') return pk.lado === 'h' ? h >= a : a >= h;
    if (t === 'doble_1x') return h >= a;
    if (t === 'doble_x2') return a >= h;
    if (t === 'doble_12') return h !== a;
    if (t === 'dnb') return h === a ? null : mio > otro;
    if (t === 'gana_y_mas') return mio > otro && tot > l;
    if (t === 'handicap') return mio + l === otro ? null : mio + l > otro;
    return null;
  }
  window.SMEvaluar = evaluar;
  function resPick(g, pk) {
    const R = g.res || {};
    if (R.estado === 'post' && g.check && g.check.pick != null) return g.check.pick;
    return evaluar(pk, R);
  }

  function tarjetaPick(g, extra) {
    const ia = g.ia, k = ia.ganador, p = Math.round(ia.prob[k]);
    const pk = pickDe(g) || { tipo: 'ganador', lado: k, prob: ia.prob[k], nombre: txtPick(g, k) };
    const mejor = (ia.mercados || []).filter(m => !(m.tipo === pk.tipo && m.linea === pk.linea)).sort((x, y) => y.prob - x.prob)[0];
    const R = g.res || {}, vivo = R.estado === 'in', fin = R.estado === 'post';
    let estado = '';
    if (vivo || fin) {
      const va = R.h > R.a ? 'h' : R.h < R.a ? 'a' : 'd', rp = resPick(g, pk);
      if (pk.tipo === 'ganador' && vivo) estado = `<span class="zv-st ${va === k ? 'ok' : 'no'}">${R.h}-${R.a} · ${va === k ? 'Va ganando el pick' : 'Va perdiendo el pick'}</span>`;
      else estado = `<span class="zv-st ${rp === true ? 'ok' : rp === false ? 'no' : ''}">${R.h}-${R.a} · ${rp === true ? (fin ? 'Acertado' : '¡Ya se cumplió!') : rp === false ? 'Fallado' : 'En juego'}</span>`;
    }
    return `<button class="zv-c" data-id="${esc(g.id)}">
      <span class="zv-l">${esc(NOMDEP[g.sport] || '')} · ${esc(g.league || '')} · ${esc(g.time || '')}</span>
      <span class="zv-t">${esc(g.home)} <i>vs</i> ${esc(g.away)}</span>
      <span class="zv-r"><span class="zv-pk">🎯 ${esc(pk.nombre)}</span><b class="zv-p">${Math.round(pk.prob)}%</b></span>
      ${pk.tipo !== 'ganador' ? `<span class="zv-m">🏆 Posible ganador: <b>${esc(k === 'd' ? 'Empate' : nomPick(g, k))}</b> ${p}%</span>` : ''}
      ${mejor ? `<span class="zv-m">Mercado: ${esc(mejor.nombre || mejor.tipo)} <b>${Math.round(mejor.prob)}%</b></span>` : ''}
      ${ia.marcador ? `<span class="zv-m">Marcador probable: <b>${esc(ia.marcador)}</b> · Confianza ${esc(ia.confianza)}</span>` : ''}
      ${extra || ''}${estado}
      ${ia.razon ? `<span class="zv-rz">${esc(ia.razon)}</span>` : ''}</button>`;
  }
  // ---------- TOP SEGUROS: página propia, con los regalos del día para el plan básico ----------
  let zModo = 'vip';
  const unico = (g, i, a) => a.findIndex(x => x.home === g.home && x.away === g.away) === i;   // doble cartelera: un solo pick por cruce
  function pintarTop() {
    const z = $('zvip'), d = datos(); if (!z || !d) return;
    const vip = !!(window.SMAuth && SMAuth.esVip && SMAuth.esVip());
    const conIA = (d.games || []).filter(g => (g.ia && g.ia.prob) || g.tiene_ia);
    const abiertos = conIA.filter(g => g.ia && g.ia.prob && g.ia.ganador);
    const fuerza = g => g.ia && g.ia.prob ? (pickDe(g) || {}).prob || g.ia.prob[g.ia.ganador] : Math.max(...Object.values(g.pb || g.p || { x: 0 }));
    const regalos = (d.games || []).filter(g => g.regalo && g.ia);
    const ordenados = (vip ? abiertos : conIA).filter(g => !g.res || g.res.estado !== 'post').slice().sort((a, b) => fuerza(b) - fuerza(a)).filter(unico).slice(0, 10);
    let cuerpo = '';
    if (!conIA.length) cuerpo = '<p class="zv-i">Los pronósticos de hoy todavía no salen. La IA analiza los partidos cada mañana a las 6:17 (hora de Chile) y aquí aparecen los más seguros.</p>';
    else {
      if (!vip && regalos.length) cuerpo += `<h2 class="zv-s">Regalos del día</h2><p class="zv-i">Gratis para todos, todos los días.</p>${regalos.map(g => tarjetaPick(g, `<span class="zv-n zv-g">${g.regalo === 'analisis' ? 'Análisis completo' : 'Quién gana'}</span>`)).join('')}`;
      cuerpo += `<h2 class="zv-s">Los más seguros de hoy</h2><p class="zv-i">Del más seguro al menos seguro según la IA.</p>`;
      cuerpo += ordenados.map((g, i) => g.ia && g.ia.prob ? tarjetaPick(g, `<span class="zv-n">#${i + 1}</span>`)
        : `<button class="zv-c zv-lock" data-vip="1"><span class="zv-n">#${i + 1}</span><span class="zv-l">${esc(NOMDEP[g.sport] || '')} · ${esc(g.league || '')} · ${esc(g.time || '')}</span>
            <span class="zv-t">${esc(g.home)} <i>vs</i> ${esc(g.away)}</span><span class="zv-r"><span class="zv-pk">Pick bloqueado</span><b class="zv-p">VIP</b></span>
            <span class="zv-m">Hazte VIP para ver quién gana, con qué confianza y los mercados.</span></button>`).join('');
      if (!vip) cuerpo += '<button class="zv-cta" data-vip="1">Desbloquear todos los picks · Hazte VIP</button>';
    }
    z.innerHTML = `<div class="zv-h zv-ht"><button class="zv-x" aria-label="Cerrar">‹ Volver</button>
        <h1><svg viewBox="0 0 24 24"><path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/></svg>Top <span>Seguros</span></h1>
        <p>Los pronósticos donde la IA tiene más confianza hoy.</p></div><div class="zv-b">${cuerpo}</div>`;
  }
  function zonaTop() {
    zonaVip(true); zModo = 'top'; pintarTop(); marcar('top');
  }
  let zvTab = 'seguros';
  function pintarZona() {
    const z = $('zvip'), d = datos(); if (!z || !d) return;
    const con = (d.games || []).filter(g => g.ia && g.ia.prob && g.ia.ganador);
    const pre = con.filter(g => !g.res || g.res.estado === 'pre');
    const vivos = con.filter(g => g.res && g.res.estado === 'in');
    const fuerzaG = g => g.ia.prob[g.ia.ganador], fuerza = g => (pickDe(g) || {}).prob || fuerzaG(g);
    const seguros = pre.slice().sort((a, b) => fuerza(b) - fuerza(a)).filter(unico).slice(0, 10);
    const valor = pre.map(g => ({ g, dif: g.p && g.p[g.ia.ganador] != null ? fuerzaG(g) - g.p[g.ia.ganador] : null })).filter(x => x.dif != null && x.dif >= 4).sort((a, b) => b.dif - a.dif);
    const merc = con.filter(g => !g.res || g.res.estado !== 'post').flatMap(g => (g.ia.mercados || []).concat(g.ia.opciones || []).map(m => ({ g, m }))).filter(x => x.m.prob >= 68 && x.m.prob <= 92).sort((a, b) => b.m.prob - a.m.prob).slice(0, 20);
    let comb = seguros.filter(g => fuerza(g) >= 70).slice(0, 4);
    if (comb.length < 2) comb = seguros.slice(0, 3);   // siempre hay combinada: si no hay 2 de 70%+, van los 3 más seguros
    const pc = comb.reduce((s, g) => s * fuerza(g) / 100, 1);
    const hechos = con.filter(g => g.res && g.res.estado === 'post'), ac = hechos.filter(g => resPick(g, pickDe(g)) === true).length;
    const tabs = [['seguros', 'Más seguros', seguros.length], ['vivo', 'En vivo', vivos.length], ['valor', 'Valor', valor.length], ['mercados', 'Mercados', merc.length], ['combinada', 'Combinada', comb.length ? 1 : 0], ['todos', 'Todos', con.length]];
    let cuerpo = '';
    if (zvTab === 'seguros') cuerpo = seguros.length ? `<p class="zv-i">Los partidos donde la IA tiene más confianza hoy, del más seguro al menos seguro.</p>${seguros.map((g, i) => tarjetaPick(g, `<span class="zv-n">#${i + 1}</span>`)).join('')}` : '<p class="zv-i">Todavía no hay pronósticos para hoy. Se publican cada mañana a las 6:17 (hora de Chile).</p>';
    if (zvTab === 'vivo') cuerpo = vivos.length ? `<p class="zv-i">Partidos jugándose ahora con el pick de la IA. Tócalo para ver los mercados en vivo y la proyección.</p>${vivos.map(g => tarjetaPick(g)).join('')}` : '<p class="zv-i">No hay partidos con pronóstico jugándose en este momento.</p>';
    if (zvTab === 'valor') cuerpo = valor.length ? `<p class="zv-i">La IA le da a este resultado más chances que las casas de apuestas. Ahí es donde los profesionales buscan "valor".</p>${valor.map(({ g, dif }) => tarjetaPick(g, `<span class="zv-m">Casas: <b>${Math.round(g.p[g.ia.ganador])}%</b> · IA: <b>${Math.round(fuerzaG(g))}%</b> · <b class="zv-v">+${dif.toFixed(1)} puntos</b></span>`)).join('')}` : '<p class="zv-i">Hoy la IA y las casas están de acuerdo: no hay diferencias grandes.</p>';
    if (zvTab === 'mercados') cuerpo = merc.length ? `<p class="zv-i">Goles, córners, tarjetas, totales y hándicap con más de 68% según la IA.</p>${merc.map(({ g, m }) => `<button class="zv-c" data-id="${esc(g.id)}"><span class="zv-l">${esc(NOMDEP[g.sport] || '')} · ${esc(g.time || '')}</span><span class="zv-t">${esc(g.home)} <i>vs</i> ${esc(g.away)}</span><span class="zv-r"><span class="zv-pk">${esc(m.nombre || m.tipo)}</span><b class="zv-p">${Math.round(m.prob)}%</b></span></button>`).join('')}` : '<p class="zv-i">Todavía no hay mercados con probabilidad alta hoy.</p>';
    if (zvTab === 'combinada') cuerpo = comb.length >= 2 ? `<p class="zv-i">Los ${comb.length} picks más seguros del día juntos. No siempre es quién gana: en los partidos parejos la IA elige lo más seguro (doble oportunidad, goles, córners, ambos marcan). Para ganar la combinada tienen que salir todos.</p>${comb.map(g => tarjetaPick(g)).join('')}<div class="zv-cb">Probabilidad de que salgan todos: <b>${Math.round(pc * 100)}%</b><small>Cada pick que agregas baja la probabilidad total. Juega con responsabilidad.</small></div>` : '<p class="zv-i">Hoy no hay suficientes picks seguros (60% o más) para armar una combinada.</p>';
    if (zvTab === 'todos' && con.length) {   // agrupados por deporte: primero fútbol
      const ORD = ['futbol', 'beisbol', 'basquet', 'americano', 'hockey'], ICO = { futbol: '⚽', beisbol: '⚾', basquet: '🏀', americano: '🏈', hockey: '🏒' };
      const deps = [...new Set(con.map(g => g.sport))].sort((x, y) => (ORD.indexOf(x) + 1 || 99) - (ORD.indexOf(y) + 1 || 99));
      cuerpo = `<p class="zv-i">Todos los partidos que analizó la IA hoy, ordenados por deporte.</p>` + deps.map(d => {
        const gs = con.filter(g => g.sport === d).sort((a, b) => fuerza(b) - fuerza(a));
        return `<h2 class="zv-s">${ICO[d] || '🏅'} ${esc(NOMDEP[d] || d)} · ${gs.length}</h2>${gs.map(g => tarjetaPick(g)).join('')}`;
      }).join('');
    } else if (zvTab === 'todos') cuerpo = con.length ? `<p class="zv-i">Todos los partidos que analizó la IA hoy.</p>${con.slice().sort((a, b) => fuerza(b) - fuerza(a)).map(g => tarjetaPick(g)).join('')}` : '<p class="zv-i">Todavía no hay pronósticos para hoy.</p>';
    z.innerHTML = `<div class="zv-h"><button class="zv-x" aria-label="Cerrar">‹ Volver</button>
        <h1><svg viewBox="0 0 24 24"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 10H5z"/></svg>Zona <span>VIP</span></h1>
        <p>Todo lo que analiza la IA de ScoreMind, en un solo lugar.</p>
        <div class="zv-k"><span><b>${con.length}</b>analizados</span><span><b>${vivos.length}</b>en vivo</span><span><b>${hechos.length ? ac + '/' + hechos.length : '—'}</b>aciertos hoy</span></div></div>
      <div class="zv-tabs">${tabs.map(([k, n, c]) => `<button data-zt="${k}" aria-pressed="${k === zvTab}">${n}${c ? ` <small>${c}</small>` : ''}</button>`).join('')}</div>
      <div class="zv-b">${cuerpo}</div>`;
  }
  function zonaVip(soloAbrir) {
    if (!soloAbrir) zModo = 'vip';
    let z = $('zvip');
    if (!z) {
      z = document.createElement('section'); z.id = 'zvip'; z.className = 'zvip'; document.body.appendChild(z);
      z.addEventListener('click', e => {
        if (e.target.closest('.zv-x')) return cerrarZona();
        if (e.target.closest('[data-vip]')) return cerrarZona();   // la página de compra VIP se abre debajo: hay que cerrar esta
        const t = e.target.closest('[data-zt]'); if (t) { zvTab = t.dataset.zt; pintarZona(); z.scrollTo({ top: 0 }); return; }
        const c = e.target.closest('.zv-c'); if (c && !c.dataset.vip) abrirPartido(c.dataset.id);
      });
    }
    cerrarFichas(); if (!soloAbrir) pintarZona(); z.hidden = false; z.scrollTop = 0; document.body.classList.add('zv-on'); marcar('vip');
  }
  setInterval(() => { const z = $('zvip'); if (z && !z.hidden && zModo !== 'cal') (zModo === 'top' ? pintarTop() : pintarZona()); }, 30000);

  // ---------- CALENDARIO: eliges un día y ves todos los resultados con los aciertos (✓) y fallos (✗) de la IA ----------
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const deIso = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const largo = s => { const d = deIso(s); return `${DIAS[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]}`; };
  const cacheDias = {};
  let calFecha = null;
  async function diaDatos(f) {
    const d = datos();
    if (d && d.date === f) return d;
    if (cacheDias[f]) return cacheDias[f];
    try { const r = await fetch(`dias/${f}.json?v=${Date.now() >> 22}`); if (!r.ok) return null; return (cacheDias[f] = await r.json()); } catch (e) { return null; }
  }
  function veredicto(g) {   // 1 = acertó, 0 = falló, null = sin pick o sin resultado
    const R = g.res || {}, ia = g.ia;
    if (!ia || !ia.ganador || R.estado !== 'post') return null;
    if (g.check && g.check.ganador != null) return g.check.ganador ? 1 : 0;
    const va = R.h > R.a ? 'h' : R.h < R.a ? 'a' : 'd';
    return va === ia.ganador ? 1 : 0;
  }
  async function pintarCal() {
    const z = $('zvip'); if (!z) return;
    const hoy = new Date(), f = calFecha || iso(new Date(hoy.getTime() - 864e5));
    const chips = []; for (let i = 6; i >= -1; i--) { const d = new Date(hoy.getTime() - i * 864e5), s = iso(d); chips.push(`<button data-cf="${s}" aria-pressed="${s === f}"><small>${i === 0 ? 'Hoy' : i === 1 ? 'Ayer' : i === -1 ? 'Mañana' : DIAS[d.getDay()].slice(0, 3)}</small><b>${d.getDate()}</b></button>`); }
    const cab = `<div class="zv-h zv-hc"><button class="zv-x" aria-label="Cerrar">‹ Volver</button>
        <h1><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>Calendario</h1>
        <p>Elige un día y mira los resultados y los aciertos de la IA.</p>
        <div class="zc-d">${chips.join('')}</div>
        <label class="zc-f">Otra fecha: <input type="date" value="${f}" max="${iso(new Date(hoy.getTime() + 864e5))}"></label></div>`;
    z.innerHTML = cab + `<div class="zv-b"><p class="zv-i">Cargando ${esc(largo(f))}…</p></div>`;
    const sel = z.querySelector('.zc-d [aria-pressed=true]'); if (sel) sel.scrollIntoView({ inline: 'center', block: 'nearest' });
    const d = await diaDatos(f);
    if (calFecha !== f && calFecha !== null) return;   // el usuario ya eligió otro día
    let cuerpo;
    if (!d || !(d.games || []).length) cuerpo = `<p class="zv-i">No hay datos guardados del ${esc(largo(f))}. ${deIso(f) > hoy ? 'Los partidos de ese día aparecen la mañana del mismo día.' : 'ScoreMind empezó a guardar los días a mediados de diciembre de 2026.'}</p>`;
    else {
      const gs = d.games.slice().sort((a, b) => (a.inicio || a.time || '').localeCompare(b.inicio || b.time || ''));
      const vs = gs.map(veredicto), ok = vs.filter(x => x === 1).length, mal = vs.filter(x => x === 0).length;
      const pct = ok + mal ? Math.round(100 * ok / (ok + mal)) : null;
      const ligas = {}; gs.forEach(g => (ligas[g.league || 'Otros'] = ligas[g.league || 'Otros'] || []).push(g));
      cuerpo = `<h2 class="zv-s">${esc(largo(f))}</h2>
        <div class="zv-k"><span><b class="zc-ok">${ok} ✓</b>acertadas</span><span><b class="zc-no">${mal} ✗</b>falladas</span><span><b>${pct == null ? '—' : pct + '%'}</b>de acierto</span></div>
        ${Object.entries(ligas).map(([lg, arr]) => `<div class="zc-lg"><h3>${esc(lg)}</h3>${arr.map(g => {
          const R = g.res || {}, v = veredicto(g), ia = g.ia;
          const marcador = R.estado === 'post' || R.estado === 'in' ? `${R.h}-${R.a}` : R.estado === 'susp' ? 'Pospuesto' : esc(g.time || '');
          const pick = ia && ia.ganador ? `${ia.ganador === 'd' ? 'Empate' : 'Gana ' + (ia.ganador === 'h' ? g.home : g.away)} · ${Math.round(ia.prob[ia.ganador])}%` : (g.tiene_ia ? 'Pick VIP' : 'Sin pick');
          return `<div class="zc-p"><span class="zc-v ${v === 1 ? 'ok' : v === 0 ? 'no' : ''}">${v === 1 ? '✓' : v === 0 ? '✗' : '·'}</span>
            <span class="zc-e"><b>${esc(g.home)}</b><b>${esc(g.away)}</b><small>${esc(pick)}</small></span>
            <span class="zc-m">${marcador}${R.estado === 'in' ? '<small>en juego</small>' : R.estado === 'post' ? '<small>final</small>' : ''}</span></div>`; }).join('')}</div>`).join('')}`;
    }
    z.querySelector('.zv-b').innerHTML = cuerpo;
  }
  function zonaCal() {
    zonaVip(true); zModo = 'cal'; marcar('cal'); pintarCal();
    const z = $('zvip');
    if (!z.dataset.cal) {
      z.dataset.cal = '1';
      z.addEventListener('click', e => { const c = e.target.closest('[data-cf]'); if (c && zModo === 'cal') { calFecha = c.dataset.cf; pintarCal(); } });
      z.addEventListener('change', e => { if (e.target.matches('.zc-f input') && e.target.value && zModo === 'cal') { calFecha = e.target.value; pintarCal(); } });
    }
  }

  // ---------- Botón de calendario al lado del buscador: eliges una fecha y toda la app cambia a ese día ----------
  let diaSel = null;
  const calBtn = document.createElement('label'); calBtn.className = 'fcal'; calBtn.setAttribute('aria-label', 'Calendario: ver otro día');
  calBtn.innerHTML = '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg><span>Calendario</span><input type="date">';
  const calIn = calBtn.querySelector('input');
  calBtn.addEventListener('click', e => { if (e.target !== calIn && calIn.showPicker) { e.preventDefault(); try { calIn.showPicker(); } catch (x) { calIn.focus(); } } });
  calIn.addEventListener('change', () => { if (calIn.value) irDia(calIn.value); });
  function ponerCal() {
    const s = document.querySelector('.srch'); if (!s || calBtn.isConnected) return !!calBtn.isConnected;
    s.classList.add('con-cal'); s.appendChild(calBtn); return true;
  }
  const esperarSrch = setInterval(() => { if (ponerCal()) clearInterval(esperarSrch); }, 400);
  function pintarFechas() { if (window.SMHoy && SMHoy()) calIn.value = diaSel || SMHoy(); }
  async function irDia(f) {
    if (!window.SMDia) return;
    diaSel = f; pintarFechas(); cerrarZona();
    const L = $('list'); if (L && f !== SMHoy()) L.innerHTML = '<p class="zv-i" style="padding:20px">Cargando…</p>';
    const j = await SMDia(f);
    if (diaSel !== f) return;
    ponerBanner();
  }
  function ponerBanner() {   // se vuelve a poner cada vez que la lista se redibuja
    const L = $('list'), d = datos(); if (!L || !d || !window.SMHoy) return;
    const hoyS = SMHoy(), f = d.date, j = d;
    const old = L.querySelector('.diaban');
    if (f === hoyS) { if (old) old.remove(); return; }
    const h2 = L.querySelector('.top h2'); if (h2 && /HOY/i.test(h2.textContent)) h2.textContent = h2.textContent.replace(/de hoy/i, 'de ese día');
    if (old) return;
    {
      const gs = (j && j.games) || [], ok = gs.filter(g => veredicto(g) === 1).length, mal = gs.filter(g => veredicto(g) === 0).length;
      const ban = document.createElement('div'); ban.className = 'diaban';
      ban.innerHTML = j && !j.vacio
        ? `<span><b>${esc(largo(f))}</b><small>Resultados de ese día</small></span><button data-dia="${hoyS}">Volver a hoy</button>`
        : `<span><b>${esc(largo(f))}</b><small>${deIso(f) > deIso(hoyS) ? 'Los partidos de este día aparecen esa misma mañana, cuando la IA los analiza.' : 'No hay datos guardados de este día. ScoreMind guarda cada día desde el 14 de diciembre de 2026.'}</small></span><button data-dia="${hoyS}">Volver a hoy</button>`;
      L.prepend(ban);
    }
  }
  document.addEventListener('click', e => { const b = e.target.closest('.diaban [data-dia]'); if (b) irDia(b.dataset.dia); });
  const esperarHoy = setInterval(() => { if (window.SMHoy && SMHoy()) { clearInterval(esperarHoy); pintarFechas(); } }, 300);

  // ---------- Cartel "IA veredicto de hoy" ----------
  function cartel() {
    const L = $('list'); if (!L || L.querySelector('.vbn')) return;
    const d = datos(); if (!d || !d.games) return;
    if (window.SMHoy && d.date !== SMHoy()) return;
    const n = d.games.filter(g => g.ia || g.tiene_ia).length;
    const vivos = d.games.filter(g => g.res && g.res.estado === 'in').length;
    if (!n && !vivos) return;
    const b = document.createElement('button');
    b.className = 'vbn';
    b.innerHTML = `<span class="vbi"><svg viewBox="0 0 24 24"><path d="M13 2L4 14h7l-1 8 9-12h-7z"/></svg></span><span><b>IA VEREDICTO DE HOY</b><small>${n} de ${d.games.length} partidos analizados${vivos ? ` · <em>● ${vivos} en vivo</em>` : ''}</small></span><i>›</i>`;
    b.onclick = () => { const t = L.querySelector('.top'); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    L.prepend(b);
  }
  // Campo de cada deporte de fondo en las tarjetas y en la ficha del partido
  function campos() {
    const d = datos(); if (!d || !d.games) return;
    const dep = {}; for (const g of d.games) dep[g.id] = g.sport;
    const nota = {}; for (const g of d.games) if (g.nota) nota[g.id] = g.nota;
    document.querySelectorAll('#list .m[data-id]').forEach(b => {
      const s = dep[b.dataset.id]; if (s && !b.classList.contains('dep-' + s)) b.classList.add('dep-' + s);
      const gg = d.games.find(x => x.id === b.dataset.id);
      if (gg && gg.regalo && !(window.SMAuth && SMAuth.esVip && SMAuth.esVip()) && !b.querySelector('.regalo')) { const r = document.createElement('span'); r.className = 'regalo'; r.textContent = gg.regalo === 'analisis' ? 'Regalo del día · Análisis completo' : 'Regalo del día · Quién gana'; b.prepend(r); }
      if (nota[b.dataset.id] && !b.querySelector('.nota')) { const n = document.createElement('span'); n.className = 'nota'; n.textContent = nota[b.dataset.id]; b.prepend(n); }   // ej. doble cartelera
    });
  }
  function campoFicha() {
    const g = actual(), sh = document.querySelector('#sheet .sh'); if (!sh) return;
    sh.className = sh.className.replace(/\s*dep-\w+/g, '') + (g && g.sport ? ' dep-' + g.sport : '');
  }
  const lista = $('list');
  if (lista) new MutationObserver(campos).observe(lista, { childList: true });
  campos();
  if ($('x3')) new MutationObserver(campoFicha).observe($('x3'), { childList: true, attributes: true });
  if (lista) new MutationObserver(() => { cartel(); ponerBanner(); }).observe(lista, { childList: true });
  cartel();

  // ---------- Círculo de confianza en la ficha del partido ----------
  function circulo() {
    const g = actual(), x3 = $('x3'); if (!x3) return;
    let el = $('gauge');
    if (!g) { if (el) el.hidden = true; return; }
    let pct = null, etiqueta = 'CONFIANZA IA', veredicto = '';
    const nom = k => k === 'h' ? g.home : k === 'a' ? g.away : 'Empate';
    if (g.ia && g.ia.prob) {
      const k = g.ia.ganador; pct = g.ia.prob[k];
      veredicto = k === 'd' ? 'Empate' : 'Gana ' + nom(k);
    } else if (g.p) {
      const ks = Object.keys(g.p).filter(k => g.p[k] != null).sort((a, b) => g.p[b] - g.p[a]);
      if (ks.length) { pct = g.p[ks[0]]; etiqueta = 'PROBABILIDAD'; veredicto = ks[0] === 'd' ? 'Empate' : 'Favorito: ' + nom(ks[0]); }
    }
    if (pct == null) { if (el) el.hidden = true; return; }
    if (!el) { el = document.createElement('div'); el.id = 'gauge'; x3.parentNode.insertBefore(el, x3); }
    el.hidden = false;
    const v = Math.max(0, Math.min(100, Math.round(pct))), C = 2 * Math.PI * 52;
    el.innerHTML = `<div class="gz"><svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="52" class="g0"/><circle cx="60" cy="60" r="52" class="g1" stroke-dasharray="${(C * v / 100).toFixed(1)} ${C.toFixed(1)}"/>
        <circle cx="60" cy="60" r="44" class="g2"/></svg>
        <div class="gt"><b>${v}%</b><small>${etiqueta}</small></div></div>
      ${veredicto ? `<div class="gv"><small>${g.ia ? 'VEREDICTO IA' : 'SEGÚN LAS PROBABILIDADES'}</small><b>${esc(veredicto)}</b></div>` : ''}`;
  }
  if ($('x3')) new MutationObserver(circulo).observe($('x3'), { childList: true, attributes: true });
})();
