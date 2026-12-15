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
    if (k === 'vip') { if ($('vb')) $('vb').click(); return; }
    cerrarFichas();
    if (k === 'partidos') { pestaña('todos'); marcar(k); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    if (k === 'vivo') {
      if (pestaña('vivo')) { marcar(k); window.scrollTo({ top: 0, behavior: 'smooth' }); }
      else aviso('No hay partidos en vivo en este momento');
    }
    if (k === 'top') {
      pestaña('todos'); marcar(k);
      setTimeout(() => { const t = document.querySelector('#list .top'); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); else aviso('La IA todavía no tiene pronósticos para hoy'); }, 60);
    }
  });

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
    document.querySelectorAll('#list .m[data-id]').forEach(b => { const s = dep[b.dataset.id]; if (s && !b.classList.contains('dep-' + s)) b.classList.add('dep-' + s); });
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
