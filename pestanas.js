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
    const trk = document.createElement('div'); trk.id = 'fptrk';
    P.partido.el.append(trk, info, $('rel'), secDe('alin'), forma, $('tbs'));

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
      if (!sheet.classList.contains('on')) { ultimoId = null; Cancha.cerrar(); return; }
      const s = window.SMD && SMD(), g = s && s.cur;
      separarForma(); pintarInfo();
      const enJuego = estadoVivo();
      if (g && g.id !== ultimoId) { ultimoId = g.id; mostrar(enJuego ? 'vivo' : 'partido'); Cancha.abrir(g, trk); }
    }
    new MutationObserver(alAbrir).observe(sheet, { attributes: true, attributeFilter: ['class'] });
    new MutationObserver(() => { separarForma(); pintarInfo(); }).observe($('mk'), { childList: true });
    let pend = false;   // agrupa los cambios en un solo repintado por cuadro
    new MutationObserver(() => { if (pend) return; pend = true; requestAnimationFrame(() => { pend = false; estadoVivo(); }); })
      .observe(P.vivo.el, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    mostrar('partido'); alAbrir();
  }


  // ================= Cancha en vivo (fútbol) =================
  // ESPN entrega cada jugada del relato con su posición en la cancha (tiros, faltas, córners, fueras de juego).
  // Con eso dibujamos dónde está el juego, quién ataca, la presión de los últimos minutos y el mapa de tiros.
  const Cancha = (() => {
    const ESPN = 'https://site.api.espn.com/apis/site/v2/sports';
    const NS = 'http://www.w3.org/2000/svg';
    const C = { h: '#acce42', a: '#3fa3b9' };
    const ES = { 'Foul': 'Falta', 'Corner Awarded': 'Córner', 'Shot Off Target': 'Tiro desviado', 'Shot On Target': 'Tiro al arco',
      'Shot Blocked': 'Tiro bloqueado', 'Offside': 'Fuera de juego', 'Yellow Card': 'Tarjeta amarilla', 'Red Card': 'Tarjeta roja',
      'Substitution': 'Cambio', 'Handball': 'Mano', 'Kickoff': 'Saque inicial', 'Halftime': 'Entretiempo', 'Penalty - Saved': 'Penal atajado',
      'Penalty - Missed': 'Penal errado', 'Penalty - Scored': '¡Gol de penal!', 'Own Goal': 'Autogol', 'Start 2nd Half': 'Comienza el 2º tiempo',
      'End Regular Time': 'Fin del tiempo reglamentario', 'Start Extra Time': 'Comienza el alargue', 'Hit Woodwork': 'Pelota en el palo',
      'Free Kick': 'Tiro libre', 'Penalty Awarded': '¡Penal!', 'VAR': 'Revisión VAR' };
    const nombre = t => /^Goal/.test(t || '') ? '¡GOL!' : (ES[t] || t || 'Jugada');
    let g = null, box = null, ids = new Set(), cola = [], anim = null, timer = null, equipo = {}, equipoId = {}, ultimaPos = null, datos = null;
    const ladoDe = p => { const t = p.team || {}; return t.id && t.id === equipoId.h || t.displayName && t.displayName === equipo.h ? 'h' : t.id && t.id === equipoId.a || t.displayName && t.displayName === equipo.a ? 'a' : null; };

    const min = c => { const m = String(c || '').match(/\d+/g); return m ? m.reduce((a, b) => a + +b, 0) : 0; };
    const el = (t, a) => { const n = document.createElementNS(NS, t); for (const k in a) n.setAttribute(k, a[k]); return n; };
    const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    function cancha() {   // viewBox 105 x 68 (medidas reales en metros)
      const s = el('svg', { viewBox: '0 0 105 68', class: 'ccv' });
      const defs = el('defs', {}); defs.innerHTML = `<linearGradient id="ccz" x1="0" x2="1"><stop offset="0" stop-color="#1f6b3a"/><stop offset="1" stop-color="#185a31"/></linearGradient>`;
      s.append(defs, el('rect', { x: 0, y: 0, width: 105, height: 68, fill: 'url(#ccz)' }));
      for (let i = 0; i < 10; i += 2) s.append(el('rect', { x: i * 10.5, y: 0, width: 10.5, height: 68, fill: 'rgba(255,255,255,.035)' }));
      const L = { fill: 'none', stroke: 'rgba(255,255,255,.75)', 'stroke-width': .35 };
      s.append(el('rect', { x: .5, y: .5, width: 104, height: 67, ...L }), el('line', { x1: 52.5, y1: .5, x2: 52.5, y2: 67.5, ...L }),
        el('circle', { cx: 52.5, cy: 34, r: 9.15, ...L }), el('circle', { cx: 52.5, cy: 34, r: .45, fill: 'rgba(255,255,255,.8)' }));
      for (const lado of [0, 1]) {
        const x = v => lado ? 105 - v : v, w = (a, b) => lado ? { x: 105 - b, width: b - a } : { x: a, width: b - a };
        s.append(el('rect', { ...w(.5, 16.5), y: 13.84, height: 40.32, ...L }), el('rect', { ...w(.5, 5.5), y: 24.84, height: 18.32, ...L }),
          el('circle', { cx: x(11), cy: 34, r: .45, fill: 'rgba(255,255,255,.8)' }),
          el('path', { d: `M${x(16.5)} 26.7 A9.15 9.15 0 0 ${lado ? 0 : 1} ${x(16.5)} 41.3`, ...L }),
          el('rect', { ...w(-1.6, .5), y: 30.34, height: 7.32, fill: 'rgba(255,255,255,.25)', stroke: 'rgba(255,255,255,.8)', 'stroke-width': .3 }));
      }
      const zona = el('rect', { class: 'ccz', x: 0, y: 0, width: 35, height: 68, fill: 'transparent' });
      const tiros = el('g', { class: 'cct' }), rastro = el('path', { class: 'ccr', d: '', fill: 'none' });
      const flecha = el('line', { class: 'ccf', x1: 0, y1: 0, x2: 0, y2: 0 });
      const bola = el('g', { class: 'ccb' }); bola.append(el('circle', { r: 2.6, class: 'cch' }), el('circle', { r: 1.25, fill: '#fff', stroke: '#111', 'stroke-width': .25 }));
      s.append(zona, tiros, rastro, flecha, bola);
      return s;
    }

    // Posición física: el local ataca hacia la derecha; las coordenadas de ESPN vienen desde el equipo que hace la jugada.
    function pos(p, k = '') {
      const x = p['fieldPosition' + k + 'X'], y = p['fieldPosition' + k + 'Y'];
      if (!(x > 0 || y > 0)) return null;
      const loc = ladoDe(p) === 'h';
      return { x: (loc ? x : 100 - x) * 1.05, y: (loc ? y : 100 - y) * .68 };
    }
    // Quién tiene la iniciativa en la jugada (en una falta, ataca el rival del que la comete).
    function ataca(p) {
      const t = (p.type || {}).text || '', lado = ladoDe(p);
      if (!lado) return null;
      return /Foul|Handball|Yellow|Red Card/.test(t) ? (lado === 'h' ? 'a' : 'h') : lado;
    }
    function peso(p) {
      const t = (p.type || {}).text || '';
      if (/^Goal|Penalty - Scored/.test(t)) return 6; if (/On Target|Woodwork|Penalty/.test(t)) return 4;
      if (/Off Target/.test(t)) return 2.5; if (/Blocked/.test(t)) return 2; if (/Corner/.test(t)) return 2;
      if (/Offside/.test(t)) return 1; if (/Foul|Handball/.test(t)) return .6; return 0;
    }

    function pintarBase() {
      box.innerHTML = `<section class="sec ccw"><h3>Cancha en vivo</h3>
        <div class="cce"><span><i style="background:${C.h}"></i>${esc(g.home)}</span><b class="ccm"></b><span>${esc(g.away)}<i style="background:${C.a}"></i></span></div>
        <div class="ccp"></div><div class="ccl"><b></b><small></small></div>
        <div class="ccmo"><div class="ccmt"><small>Presión (últimos 10 min)</small><small class="ccmp"></small></div><div class="ccmb"><span class="ccmh"></span><span class="ccma"></span></div></div>
        <div class="ccpo"></div>
        <p class="muted ccn">Posición de cada jugada según el relato oficial (tiros, faltas, córners y fueras de juego). Se actualiza sola cada 30 segundos.</p></section>`;
      box.querySelector('.ccp').append(cancha());
    }

    function mover(p) {
      const s = box && box.querySelector('.ccv'); if (!s) return;
      const a = pos(p), b = pos(p, '2'), lado = ataca(p), col = lado ? C[lado] : '#fff', t = (p.type || {}).text || '';
      const bola = s.querySelector('.ccb'), zona = s.querySelector('.ccz'), rastro = s.querySelector('.ccr'), fl = s.querySelector('.ccf');
      if (a) {
        if (ultimaPos) rastro.setAttribute('d', `M${ultimaPos.x} ${ultimaPos.y} L${a.x} ${a.y}`); else rastro.setAttribute('d', '');
        rastro.setAttribute('stroke', col);
        bola.style.transform = `translate(${a.x}px,${a.y}px)`;
        s.querySelector('.cch').setAttribute('fill', col);
        const tercio = a.x < 35 ? 0 : a.x < 70 ? 35 : 70;
        zona.setAttribute('x', tercio); zona.setAttribute('fill', col); zona.setAttribute('opacity', a.x < 35 || a.x >= 70 ? .16 : .08);
        ultimaPos = a;
      }
      if (b && /Shot|Goal|Penalty|Woodwork/.test(t) && a) {
        Object.entries({ x1: a.x, y1: a.y, x2: b.x, y2: b.y }).forEach(([k, v]) => fl.setAttribute(k, v));
        fl.setAttribute('stroke', col); fl.classList.remove('on'); void fl.getBBox(); fl.classList.add('on');
      } else fl.classList.remove('on');
      const lb = box.querySelector('.ccl');
      const quien = lado === 'h' ? g.home : lado === 'a' ? g.away : ((p.team || {}).displayName || '');
      lb.querySelector('b').innerHTML = `<span style="color:${col}">${esc(nombre(t))}</span>${quien ? ' · ' + esc(quien) : ''}`;
      const jug = ((p.participants || [])[0] || {}).athlete || {};
      lb.querySelector('small').textContent = [(p.clock || {}).displayValue, jug.displayName].filter(Boolean).join(' · ');
      lb.classList.toggle('gol', /^Goal|Penalty - Scored/.test(t));
    }

    function resumen(plays) {
      const ult = plays.length ? min((plays[plays.length - 1].clock || {}).displayValue) : 0;
      let h = 0, a = 0;
      for (const p of plays) { if (ult - min((p.clock || {}).displayValue) > 10) continue; const l = ataca(p), w = peso(p); if (l === 'h') h += w; else if (l === 'a') a += w; }
      const tot = h + a, ph = tot ? Math.round(h / tot * 100) : 50;
      box.querySelector('.ccmh').style.width = ph + '%'; box.querySelector('.ccma').style.width = (100 - ph) + '%';
      box.querySelector('.ccmp').textContent = tot ? (ph >= 62 ? `domina ${g.home}` : ph <= 38 ? `domina ${g.away}` : 'parejo') : 'sin jugadas';
      // mapa de tiros de todo el partido
      const s = box.querySelector('.ccv'), tg = s.querySelector('.cct'); tg.innerHTML = '';
      for (const p of plays) {
        const t = (p.type || {}).text || ''; if (!/Shot|Goal|Penalty - (Saved|Missed|Scored)|Woodwork/.test(t)) continue;
        const q = pos(p); if (!q) continue; const l = ladoDe(p) || 'h';
        tg.append(el('circle', { cx: q.x, cy: q.y, r: /^Goal|Scored/.test(t) ? 1.6 : 1, fill: /^Goal|Scored/.test(t) ? C[l] : 'none', stroke: C[l], 'stroke-width': .35, opacity: .85 }));
      }
      // posesión y estadísticas del boxscore
      const st = k => (datos && ((datos.boxscore || {}).teams || []).map(t => ({ id: (t.team || {}).id, v: ((t.statistics || []).find(x => x.name === k) || {}).displayValue })));
      const v = (k, l) => { const r = st(k) || []; return (r.find(x => x.id === equipoId[l]) || {}).v; };
      const pos1 = v('possessionPct', 'h'), pos2 = v('possessionPct', 'a');
      box.querySelector('.ccm').innerHTML = pos1 && pos2 ? `<small>Posesión</small><br>${Math.round(pos1)}% - ${Math.round(pos2)}%` : '';
      const filas = [['Tiros', 'totalShots'], ['Al arco', 'shotsOnTarget'], ['Córners', 'wonCorners'], ['Faltas', 'foulsCommitted']]
        .map(([n, k]) => [n, v(k, 'h'), v(k, 'a')]).filter(r => r[1] != null || r[2] != null);
      box.querySelector('.ccpo').innerHTML = filas.map(([n, x, y]) => `<div><b>${esc(x ?? '-')}</b><span>${n}</span><b>${esc(y ?? '-')}</b></div>`).join('');
    }

    function reproducir() {
      if (anim) return;
      const paso = () => { const p = cola.shift(); if (!p || !box) { anim = null; return; } mover(p); anim = setTimeout(paso, cola.length > 3 ? 650 : 1300); };
      paso();
    }

    async function cargar(primera) {
      if (!g || !box) return;
      const yo = g;
      try {
        const j = await (await fetch(`${ESPN}/${g.ruta}/summary?event=${g.eid}`, { cache: 'no-store' })).json();
        if (g !== yo || !box) return;
        datos = j;
        const comp = ((j.header || {}).competitions || [])[0] || {};
        for (const c of comp.competitors || []) { const k = c.homeAway === 'home' ? 'h' : 'a'; equipoId[k] = (c.team || {}).id; equipo[k] = (c.team || {}).displayName; }
        const plays = (j.commentary || []).map(c => c.play).filter(p => p && p.id);
        if (!plays.length) { box.hidden = true; return; }
        box.hidden = false;
        if (!box.querySelector('.ccv')) pintarBase();
        const nuevos = plays.filter(p => !ids.has(p.id));
        nuevos.forEach(p => ids.add(p.id));
        if (primera) cola = nuevos.filter(p => pos(p)).slice(-6); else cola.push(...nuevos.filter(p => pos(p) || /^Goal/.test((p.type || {}).text || '')));
        resumen(plays); reproducir();
      } catch (e) { if (box && !box.querySelector('.ccv')) box.hidden = true; }
    }

    return {
      abrir(juego, cont) {
        this.cerrar();
        if (!juego || juego.sport !== 'futbol' || !juego.ruta || /tsdb|mlbapi/.test(juego.ruta) || !juego.eid) { cont.innerHTML = ''; cont.hidden = true; return; }
        const r = juego.res || {}; if (!r.estado || r.estado === 'pre' || r.estado === 'susp') { cont.innerHTML = ''; cont.hidden = true; return; }
        g = juego; box = cont; box.innerHTML = ''; box.hidden = true;
        cargar(true);
        if (r.estado === 'in') timer = setInterval(() => { if (!document.hidden) cargar(false); }, 30000);
      },
      cerrar() { clearInterval(timer); clearTimeout(anim); timer = anim = null; g = null; ids = new Set(); cola = []; equipo = {}; equipoId = {}; ultimaPos = null; datos = null; if (box) { box.innerHTML = ''; box.hidden = true; } box = null; },
    };
  })();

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
.ccw .cce{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px;font-weight:700;font-size:14px;margin:4px 0 10px}.ccw .cce span:last-child{text-align:right}
.ccw .cce i{display:inline-block;width:10px;height:10px;border-radius:50%;margin:0 6px;vertical-align:middle}
.ccw .ccm{font-size:12px;color:#93a4c3;font-weight:600;text-align:center}
.ccp{border-radius:12px;overflow:hidden;box-shadow:inset 0 0 0 1px rgba(255,255,255,.08)}
.ccv{display:block;width:100%;height:auto}
.ccz{transition:x .6s ease,fill .6s,opacity .6s}
.ccb{transition:transform .9s cubic-bezier(.4,.1,.2,1)}
.cch{opacity:.45;animation:ccpulse 1.4s infinite}
@keyframes ccpulse{50%{opacity:.15}}
.ccr{stroke-width:.4;stroke-dasharray:1.2 1;opacity:.7}
.ccf{stroke-width:.5;opacity:0;stroke-dasharray:60;stroke-dashoffset:60}
.ccf.on{opacity:.95;animation:ccsh .8s forwards}
@keyframes ccsh{to{stroke-dashoffset:0}}
.ccl{margin:10px 0 4px;min-height:42px}.ccl b{display:block;font-size:15px}.ccl small{display:block;color:#93a4c3;font-size:12px;margin-top:3px;line-height:1.3}
.ccl.gol b span{font-size:19px;letter-spacing:.5px}
.ccmo{margin-top:8px}.ccmt{display:flex;justify-content:space-between;color:#93a4c3;font-size:12px;margin-bottom:5px}
.ccmb{display:flex;height:8px;border-radius:4px;overflow:hidden;background:#13213b}
.ccmh{background:#acce42;transition:width .8s}.ccma{background:#3fa3b9;transition:width .8s}
.ccpo{display:grid;gap:6px;margin-top:12px}.ccpo div{display:grid;grid-template-columns:40px 1fr 40px;align-items:center;text-align:center;font-size:13px}
.ccpo span{color:#93a4c3}.ccpo b:first-child{color:#acce42}.ccpo b:last-child{color:#3fa3b9}
.ccn{font-size:11.5px!important;margin-top:10px!important}

.fpp>*+*{margin-top:14px}
.fpd{display:grid;grid-template-columns:auto 1fr;gap:8px 16px;margin:6px 0 0}
.fpd dt{color:#93a4c3}.fpd dd{margin:0;font-weight:700;text-align:right}
`;
  document.head.appendChild(css);

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', armar); else armar();
})();
