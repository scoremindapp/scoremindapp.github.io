// ScoreMind · Ficha del partido ordenada en pestañas: Partido · En vivo · Predicción IA · Noticias.
// Solo reordena lo que ya existe (mismos ids), así el resto del código sigue funcionando igual.
(function () {
  const $ = id => document.getElementById(id);

  function armar() {
    const sheet = $('sheet');
    if (!sheet || $('fpt')) return;
    const cont = sheet.querySelector(':scope > .wrap');
    if (!cont || !$('lv') || !$('ver') || !$('alin')) return;

    const secDe = id => { const n = $(id); return n && n.closest('section'); };
    const P = {
      partido: { t: 'Partido', el: document.createElement('div') },
      vivo: { t: 'En vivo', el: document.createElement('div') },
      ia: { t: 'Predicción IA', el: document.createElement('div') },
      noticias: { t: 'Noticias', el: document.createElement('div') },
    };
    const bar = document.createElement('nav');
    bar.className = 'fpt'; bar.id = 'fpt'; bar.setAttribute('role', 'tablist');
    bar.innerHTML = Object.entries(P).map(([k, p]) =>
      `<button role="tab" data-p="${k}" aria-selected="false">${p.t}<i></i></button>`).join('');
    for (const [k, p] of Object.entries(P)) { p.el.className = 'fpp'; p.el.dataset.p = k; p.el.hidden = true; }

    // --- Partido: todo sobre el partido ---
    const info = document.createElement('div'); info.id = 'fpinfo';
    const forma = document.createElement('div'); forma.id = 'fpforma';
    P.partido.el.append(info, $('rel'), secDe('alin'), forma, $('tbs'));

    // --- En vivo: predicciones en vivo, mercados, córners, jugadores ---
    const vacio = document.createElement('section'); vacio.className = 'sec fpv'; vacio.id = 'fpvacio';
    P.vivo.el.append(vacio, $('lv'));            // proyeccion.js agrega #proy justo después de #lv

    // --- Predicción IA: veredicto, análisis y probabilidades del modelo ---
    P.ia.el.append($('ver'), secDe('ai'), $('mk'));

    // --- Noticias: lesionados y novedades ---
    P.noticias.el.append(secDe('inj'));

    cont.prepend(bar, ...Object.values(P).map(p => p.el));

    let actual = 'partido';
    function mostrar(k) {
      actual = k;
      for (const [kk, p] of Object.entries(P)) p.el.hidden = kk !== k;
      for (const b of bar.querySelectorAll('button')) b.setAttribute('aria-selected', b.dataset.p === k);
          }
    bar.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      mostrar(b.dataset.p);
      const top = bar.getBoundingClientRect().top + sheet.scrollTop - sheet.getBoundingClientRect().top - 6;
      if (sheet.scrollTop > top) sheet.scrollTo({ top, behavior: 'smooth' });
    });

    // Mueve "Forma y récord" (que index.html pinta dentro de #mk) a la pestaña Partido.
    function separarForma() {
      const mk = $('mk'); if (!mk) return;
      const sec = [...mk.querySelectorAll(':scope > section')].find(s => /forma/i.test((s.querySelector('h3') || {}).textContent || ''));
      if (sec) { forma.innerHTML = ''; forma.append(sec); }
    }

    // Datos del partido arriba de la pestaña Partido.
    function pintarInfo() {
      const s = window.SMD && SMD(), g = s && s.cur; if (!g) { info.innerHTML = ''; return; }
      const r = g.res || {}, est = r.estado === 'in' ? 'En juego' : r.estado === 'post' ? 'Terminado' : r.estado === 'susp' ? (r.detalle || 'Pospuesto') : 'Por jugar';
      const filas = [
        ['Competición', g.league], ['Hora (Chile)', g.time], ['Estado', est + (r.estado === 'in' && r.detalle ? ' · ' + r.detalle : '')],
        r.estado && r.estado !== 'pre' && r.estado !== 'susp' ? ['Marcador', `${g.home} ${r.h} - ${r.a} ${g.away}`] : null,
        r.corners != null ? ['Córners', r.corners] : null, r.tarjetas != null ? ['Amarillas', r.tarjetas] : null,
        g.venue ? ['Estadio', g.venue] : null, g.nota ? ['Nota', g.nota] : null,
      ].filter(Boolean);
      const e = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
      info.innerHTML = `<section class="sec"><h3>Datos del partido</h3><dl class="fpd">${filas.map(([a, b]) => `<dt>${e(a)}</dt><dd>${e(b)}</dd>`).join('')}</dl></section>`;
    }

    // Pestaña En vivo: punto rojo si se está jugando; mensaje si no.
    function estadoVivo() {
      const s = window.SMD && SMD(), g = s && s.cur, r = (g && g.res) || {};
      const enJuego = r.estado === 'in';
      bar.querySelector('[data-p="vivo"]').classList.toggle('live', enJuego);
      const hay = ($('lv').innerHTML.trim() !== '') || (($('proy') && !$('proy').hidden));
      if (vacio.hidden !== hay) vacio.hidden = hay;
      const html = `<h3>En vivo</h3><p class="muted">${r.estado === 'post' ? 'El partido ya terminó. Mira cómo le fue a la IA en la pestaña "Predicción IA".'
        : `Las predicciones en vivo (quién gana, próximo gol, goles, córners, tarjetas y jugadores) aparecen aquí apenas empiece el partido${g ? ', hoy a las ' + g.time : ''}.`}</p>`;
      if (vacio.dataset.h !== html) { vacio.dataset.h = html; vacio.innerHTML = html; }   // sin cambios no se toca (evita un ciclo)
      return enJuego;
    }

    let ultimoId = null;
    function alAbrir() {
      if (!sheet.classList.contains('on')) { ultimoId = null; return; }
      const s = window.SMD && SMD(), g = s && s.cur;
      separarForma(); pintarInfo();
      const enJuego = estadoVivo();
      if (g && g.id !== ultimoId) { ultimoId = g.id; mostrar(enJuego ? 'vivo' : 'partido'); }
    }
    new MutationObserver(alAbrir).observe(sheet, { attributes: true, attributeFilter: ['class'] });
    new MutationObserver(() => { separarForma(); pintarInfo(); }).observe($('mk'), { childList: true });
    let pend = false;   // agrupa los cambios en un solo repintado por cuadro
    new MutationObserver(() => { if (pend) return; pend = true; requestAnimationFrame(() => { pend = false; estadoVivo(); }); })
      .observe(P.vivo.el, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    mostrar('partido'); alAbrir();
  }

  const css = document.createElement('style');
  css.textContent = `
.fpt{position:sticky;top:0;z-index:5;display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:14px 0;padding:10px 0;
  background:linear-gradient(180deg,rgba(5,11,23,.97),rgba(5,11,23,.9));backdrop-filter:blur(8px)}
.fpt button{position:relative;min-height:46px;padding:8px 4px;border-radius:13px;border:1px solid rgba(120,170,255,.16);
  background:#0b1426;color:#93a4c3;font-family:inherit;font-size:14px;font-weight:700;line-height:1.15;letter-spacing:.1px;cursor:pointer;white-space:normal}
.fpt button[aria-selected=true]{color:var(--volt,#acce42);border-color:var(--volt,#acce42);background:rgba(172,206,66,.10);
  box-shadow:0 0 7px rgba(172,206,66,.17),inset 0 -3px 0 var(--volt,#acce42)}
.fpt button i{display:none}
.fpt button.live i{display:inline-block;width:8px;height:8px;border-radius:50%;background:#ff4d5e;margin-left:7px;vertical-align:middle;
  box-shadow:0 0 8px #ff4d5e;animation:fpl 1.2s infinite}
@keyframes fpl{50%{opacity:.35}}
.fpp>*+*{margin-top:14px}
.fpd{display:grid;grid-template-columns:auto 1fr;gap:8px 16px;margin:6px 0 0}
.fpd dt{color:#93a4c3}.fpd dd{margin:0;font-weight:700;text-align:right}
`;
  document.head.appendChild(css);

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', armar); else armar();
})();
