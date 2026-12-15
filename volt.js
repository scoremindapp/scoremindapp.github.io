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
    vip: '<svg viewBox="0 0 24 24"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 10H5z"/></svg>'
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
    if (k !== 'top') cerrarZona();   // si estaba en la Zona VIP o en Top Seguros, los otros botones la cierran y llevan a su parte
    cerrarFichas();
    if (k === 'partidos') { pestaña('todos'); marcar(k); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    if (k === 'vivo') {
      if (pestaña('vivo')) { marcar(k); window.scrollTo({ top: 0, behavior: 'smooth' }); }
      else aviso('No hay partidos en vivo en este momento');
    }
    if (k === 'top') { zonaTop(); return; }
  });


  // ---------- ZONA VIP: una página solo para VIP con todo lo de la IA junto ----------
  const NOMDEP = { futbol: 'Fútbol', basquet: 'Básquet', beisbol: 'Béisbol', hockey: 'Hockey', americano: 'Fútbol americano' };
  function abrirPartido(id) {
    cerrarZona();
    const t = document.querySelector('#tabs button[data-t="todos"]'); if (t) t.click();
    setTimeout(() => { const b = document.querySelector(`#list [data-id="${CSS.escape(id)}"]`); if (b) b.click(); }, 80);
  }
  function cerrarZona() { const z = $('zvip'); if (z) z.hidden = true; document.body.classList.remove('zv-on'); nav.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.b === 'partidos')); }
  const nomPick = (g, k) => k === 'h' ? g.home : k === 'a' ? g.away : 'Empate';
  const txtPick = (g, k) => k === 'd' ? 'Empate' : 'Gana ' + nomPick(g, k);
  function tarjetaPick(g, extra) {
    const ia = g.ia, k = ia.ganador, p = Math.round(ia.prob[k]);
    const mejor = (ia.mercados || []).slice().sort((x, y) => y.prob - x.prob)[0];
    const R = g.res || {}, vivo = R.estado === 'in', fin = R.estado === 'post';
    let estado = '';
    if (vivo || fin) {
      const va = R.h > R.a ? 'h' : R.h < R.a ? 'a' : 'd';
      estado = `<span class="zv-st ${va === k ? 'ok' : 'no'}">${R.h}-${R.a} · ${fin ? (va === k ? 'Acertado' : 'Fallado') : (va === k ? 'Va ganando el pick' : 'Va perdiendo el pick')}</span>`;
    }
    return `<button class="zv-c" data-id="${esc(g.id)}">
      <span class="zv-l">${esc(NOMDEP[g.sport] || '')} · ${esc(g.league || '')} · ${esc(g.time || '')}</span>
      <span class="zv-t">${esc(g.home)} <i>vs</i> ${esc(g.away)}</span>
      <span class="zv-r"><span class="zv-pk">${esc(txtPick(g, k))}</span><b class="zv-p">${p}%</b></span>
      ${mejor ? `<span class="zv-m">Mercado: ${esc(mejor.nombre || mejor.tipo)} <b>${Math.round(mejor.prob)}%</b></span>` : ''}
      ${ia.marcador ? `<span class="zv-m">Marcador probable: <b>${esc(ia.marcador)}</b> · Confianza ${esc(ia.confianza)}</span>` : ''}
      ${extra || ''}${estado}
      ${ia.razon ? `<span class="zv-rz">${esc(ia.razon)}</span>` : ''}</button>`;
  }
  // ---------- TOP SEGUROS: página propia, con los regalos del día para el plan básico ----------
  let zModo = 'vip';
  function pintarTop() {
    const z = $('zvip'), d = datos(); if (!z || !d) return;
    const vip = !!(window.SMAuth && SMAuth.esVip && SMAuth.esVip());
    const conIA = (d.games || []).filter(g => (g.ia && g.ia.prob) || g.tiene_ia);
    const abiertos = conIA.filter(g => g.ia && g.ia.prob && g.ia.ganador);
    const fuerza = g => g.ia ? g.ia.prob[g.ia.ganador] : Math.max(...Object.values(g.pb || g.p || { x: 0 }));
    const regalos = (d.games || []).filter(g => g.regalo && g.ia);
    const ordenados = (vip ? abiertos : conIA).filter(g => !g.res || g.res.estado !== 'post').slice().sort((a, b) => fuerza(b) - fuerza(a)).slice(0, 10);
    let cuerpo = '';
    if (!conIA.length) cuerpo = '<p class="zv-i">Los pronósticos de hoy todavía no salen. La IA analiza los partidos cada mañana a las 8:17 (hora de Chile) y aquí aparecen los más seguros.</p>';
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
    const fuerza = g => g.ia.prob[g.ia.ganador];
    const seguros = pre.slice().sort((a, b) => fuerza(b) - fuerza(a)).slice(0, 10);
    const valor = pre.map(g => ({ g, dif: g.p && g.p[g.ia.ganador] != null ? fuerza(g) - g.p[g.ia.ganador] : null })).filter(x => x.dif != null && x.dif >= 4).sort((a, b) => b.dif - a.dif);
    const merc = con.filter(g => !g.res || g.res.estado !== 'post').flatMap(g => (g.ia.mercados || []).map(m => ({ g, m }))).filter(x => x.m.prob >= 68).sort((a, b) => b.m.prob - a.m.prob).slice(0, 12);
    const comb = seguros.filter(g => fuerza(g) >= 60).slice(0, 3), pc = comb.reduce((s, g) => s * fuerza(g) / 100, 1);
    const hechos = con.filter(g => g.res && g.res.estado === 'post'), ac = hechos.filter(g => { const R = g.res, va = R.h > R.a ? 'h' : R.h < R.a ? 'a' : 'd'; return va === g.ia.ganador; }).length;
    const tabs = [['seguros', 'Más seguros', seguros.length], ['vivo', 'En vivo', vivos.length], ['valor', 'Valor', valor.length], ['mercados', 'Mercados', merc.length], ['combinada', 'Combinada', comb.length ? 1 : 0], ['todos', 'Todos', con.length]];
    let cuerpo = '';
    if (zvTab === 'seguros') cuerpo = seguros.length ? `<p class="zv-i">Los partidos donde la IA tiene más confianza hoy, del más seguro al menos seguro.</p>${seguros.map((g, i) => tarjetaPick(g, `<span class="zv-n">#${i + 1}</span>`)).join('')}` : '<p class="zv-i">Todavía no hay pronósticos para hoy. Se publican cada mañana a las 8:17.</p>';
    if (zvTab === 'vivo') cuerpo = vivos.length ? `<p class="zv-i">Partidos jugándose ahora con el pick de la IA. Tócalo para ver los mercados en vivo y la proyección.</p>${vivos.map(g => tarjetaPick(g)).join('')}` : '<p class="zv-i">No hay partidos con pronóstico jugándose en este momento.</p>';
    if (zvTab === 'valor') cuerpo = valor.length ? `<p class="zv-i">La IA le da a este resultado más chances que las casas de apuestas. Ahí es donde los profesionales buscan "valor".</p>${valor.map(({ g, dif }) => tarjetaPick(g, `<span class="zv-m">Casas: <b>${Math.round(g.p[g.ia.ganador])}%</b> · IA: <b>${Math.round(fuerza(g))}%</b> · <b class="zv-v">+${dif.toFixed(1)} puntos</b></span>`)).join('')}` : '<p class="zv-i">Hoy la IA y las casas están de acuerdo: no hay diferencias grandes.</p>';
    if (zvTab === 'mercados') cuerpo = merc.length ? `<p class="zv-i">Goles, córners, tarjetas, totales y hándicap con más de 68% según la IA.</p>${merc.map(({ g, m }) => `<button class="zv-c" data-id="${esc(g.id)}"><span class="zv-l">${esc(NOMDEP[g.sport] || '')} · ${esc(g.time || '')}</span><span class="zv-t">${esc(g.home)} <i>vs</i> ${esc(g.away)}</span><span class="zv-r"><span class="zv-pk">${esc(m.nombre || m.tipo)}</span><b class="zv-p">${Math.round(m.prob)}%</b></span></button>`).join('')}` : '<p class="zv-i">Todavía no hay mercados con probabilidad alta hoy.</p>';
    if (zvTab === 'combinada') cuerpo = comb.length >= 2 ? `<p class="zv-i">Los ${comb.length} picks más seguros juntos. Para ganar la combinada tienen que salir todos.</p>${comb.map(g => tarjetaPick(g)).join('')}<div class="zv-cb">Probabilidad de que salgan todos: <b>${Math.round(pc * 100)}%</b><small>Cada pick que agregas baja la probabilidad total. Juega con responsabilidad.</small></div>` : '<p class="zv-i">Hoy no hay suficientes picks seguros (60% o más) para armar una combinada.</p>';
    if (zvTab === 'todos') cuerpo = con.length ? `<p class="zv-i">Todos los partidos que analizó la IA hoy.</p>${con.slice().sort((a, b) => fuerza(b) - fuerza(a)).map(g => tarjetaPick(g)).join('')}` : '<p class="zv-i">Todavía no hay pronósticos para hoy.</p>';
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
  setInterval(() => { const z = $('zvip'); if (z && !z.hidden) (zModo === 'top' ? pintarTop() : pintarZona()); }, 30000);

  // ---------- Cartel "IA veredicto de hoy" ----------
  function cartel() {
    const L = $('list'); if (!L || L.querySelector('.vbn')) return;
    const d = datos(); if (!d || !d.games) return;
    const n = d.games.filter(g => g.ia || g.tiene_ia).length;
    const vivos = d.games.filter(g => g.res && g.res.estado === 'in').length;
    if (!n && !vivos) return;
    const b = document.createElement('button');
    b.className = 'vbn';
    b.innerHTML = `<span class="vbi"><svg viewBox="0 0 24 24"><path d="M13 2L4 14h7l-1 8 9-12h-7z"/></svg></span><span><b>IA VEREDICTO DE HOY</b><small>${n} partido${n === 1 ? '' : 's'} analizado${n === 1 ? '' : 's'}${vivos ? ` · <em>● ${vivos} en vivo</em>` : ''}</small></span><i>›</i>`;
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
  if (lista) new MutationObserver(cartel).observe(lista, { childList: true });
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
