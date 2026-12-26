// ScoreMind · Ficha del partido ordenada en pestañas: Partido · En vivo · Predicción IA · Noticias.
// Solo reordena lo que ya existe (mismos ids), así el resto del código sigue funcionando igual.
(function () {
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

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
      chat: { t: 'Chat', el: document.createElement('div') },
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
    const pkBox = document.createElement('div'); pkBox.id = 'fppick';
    P.ia.el.append(pkBox, $('ver'), secDe('ai'), $('mk'));

    // --- Noticias: noticias del partido y de los dos equipos, videos, lesionados ---
    const newsBox = document.createElement('section'); newsBox.className = 'sec fpn';
    newsBox.innerHTML = '<h3>Noticias del partido</h3><div class="nw" id="fpnw"></div>';
    P.noticias.el.append(newsBox, secDe('inj'));
    const chatBox = document.createElement('section'); chatBox.className = 'sec chw'; P.chat.el.append(chatBox);

    cont.prepend(bar, ...Object.values(P).map(p => p.el));

    let actual = 'partido';
    function mostrar(k) {
      actual = k; if (k === 'noticias') cargarNoticias(window.SMD && SMD().cur);
      if (k === 'chat') Chat.abrir(window.SMD && SMD().cur, chatBox); else Chat.pausar();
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
    function otras(g, pk) {   // otras formas de jugar el partido, calculadas con el modelo matemático
      const ops = ((g.ia && g.ia.opciones) || []).filter(o => o.nombre !== pk.nombre && o.prob <= 92).slice(0, 6);
      if (!ops.length) return '';
      const R = g.res || {}, ev = o => window.SMEvaluar ? SMEvaluar(o, R) : null;
      return `<h4 class="fpot">Otras formas de jugarlo</h4>${ops.map(o => { const v = ev(o); return `<div class="fpop"><span>${v === true ? '✅ ' : v === false ? '❌ ' : ''}${esc(o.nombre)}</span><b>${Math.round(o.prob)}%</b></div>`; }).join('')}`;
    }
    function pintarPick() {
      const s = window.SMD && SMD(), g = s && s.cur, pk = g && g.ia && window.SMPick ? SMPick(g) : null;
      const k = pk && g.ia.ganador, html = pk ? `<section class="sec fppk"><small>🎯 Pick recomendado por la IA</small><div><b>${esc(pk.nombre)}</b><span>${Math.round(pk.prob)}%</span></div>${pk.tipo !== 'ganador' ? `<div class="fpgan"><small>🏆 Posible ganador</small><b>${esc(k === 'd' ? 'Empate' : k === 'h' ? g.home : g.away)}</b><span>${Math.round(g.ia.prob[k])}%</span></div><p>Partido parejo: el ganador no es seguro, por eso la jugada recomendada es la de más probabilidad de acierto.</p>` : '<p>Favorito claro: la IA va directo a quién gana.</p>'}${otras(g, pk)}</section>` : '';
      if (pkBox.dataset.h !== html) { pkBox.dataset.h = html; pkBox.innerHTML = html; }
    }
    function pintarInfo() {
      pintarPick();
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
      if (!sheet.classList.contains('on')) { ultimoId = null; Cancha.cerrar(); Chat.cerrar(); return; }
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


  // ================= Noticias del partido (ESPN en español) =================
  // Junta: la nota del partido, las noticias de cada equipo y los videos. Si la liga no está en ESPN, ofrece Google Noticias.
  const nwCache = {};
  const nnorm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const hace = iso => { const m = Math.max(1, Math.round((Date.now() - new Date(iso)) / 60000)); return m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} d`; };
  async function nwJson(u) { try { const r = await fetch(u); return r.ok ? await r.json() : null; } catch (e) { return null; } }
  async function cargarNoticias(g) {
    const box = $('fpnw'); if (!box || !g) return;
    if (box.dataset.id === String(g.id)) return;
    box.dataset.id = String(g.id);
    const google = `https://news.google.com/search?q=${encodeURIComponent(g.home + ' ' + g.away)}&hl=es-419&gl=US&ceid=US:es-419`;
    const mas = `<a class="fpn-mas" href="${esc(google)}" target="_blank" rel="noopener">Ver más noticias de este partido en Google Noticias →</a>`;
    if (!g.ruta || g.ruta === 'mlbapi' || g.ruta === 'tsdb' || !g.eid) {
      box.innerHTML = '<p class="muted">Para esta liga todavía no hay noticias automáticas.</p>' + mas; return;
    }
    if (nwCache[g.id]) { box.innerHTML = nwCache[g.id]; return; }
    box.innerHTML = '<p class="muted">Cargando noticias…</p>';
    const E = 'https://site.api.espn.com/apis/site/v2/sports', tid = g.tid || {};
    const [s, nh, na] = await Promise.all([
      nwJson(`${E}/${g.ruta}/summary?event=${g.eid}&lang=es&region=us`),
      tid.h ? nwJson(`${E}/${g.ruta}/news?team=${tid.h}&lang=es&region=us&limit=10`) : null,
      tid.a ? nwJson(`${E}/${g.ruta}/news?team=${tid.a}&lang=es&region=us&limit=10`) : null]);
    if (box.dataset.id !== String(g.id)) return;   // el usuario ya cambió de partido
    const palabras = n => nnorm(n).split(/\s+/).filter(w => w.length > 3);
    const kh = palabras(g.home), ka = palabras(g.away);
    const habla = (a, k) => { const x = nnorm(a.headline + ' ' + (a.description || '')); return k.some(w => x.includes(w)); };
    const vistos = new Set(), lista = [];
    const add = (a, tag) => { if (!a || !a.headline || vistos.has(a.headline)) return; vistos.add(a.headline); lista.push({ a, tag }); };
    const liga = ((s && s.news && s.news.articles) || []);
    if (s && s.article) add(s.article, 'Del partido');
    liga.filter(a => habla(a, kh) && habla(a, ka)).forEach(a => add(a, 'Del partido'));
    const eq = [];
    for (const a of (nh && nh.articles) || []) eq.push({ a, tag: g.home });
    for (const a of (na && na.articles) || []) eq.push({ a, tag: g.away });
    eq.sort((x, y) => new Date(y.a.published || 0) - new Date(x.a.published || 0)).forEach(x => add(x.a, x.tag));
    liga.forEach(a => add(a, 'Liga'));
    const vids = ((s && s.videos) || []).filter(v => v.headline && v.links && v.links.web && v.links.web.href).slice(0, 4);
    const item = ({ a, tag }) => {
      const img = ((a.images || [])[0] || {}).url, href = ((a.links || {}).web || {}).href;
      return `<a href="${esc(href || google)}" target="_blank" rel="noopener">${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : '<span></span>'}<span><em class="fpn-t">${esc(tag)}</em><b>${esc(a.headline)}</b><small>${a.published ? hace(a.published) : ''}${a.description ? ' · ' + esc(a.description.slice(0, 120)) : ''}</small></span></a>`;
    };
    const vid = v => `<a href="${esc(v.links.web.href)}" target="_blank" rel="noopener">${v.thumbnail ? `<img src="${esc(v.thumbnail)}" alt="" loading="lazy">` : '<span></span>'}<span><em class="fpn-t fpn-v">▶ Video</em><b>${esc(v.headline)}</b></span></a>`;
    const html = (lista.length || vids.length)
      ? lista.slice(0, 12).map(item).join('') + (vids.length ? `<h4 class="fpot">Videos</h4>${vids.map(vid).join('')}` : '') + mas
      : '<p class="muted">Todavía no hay noticias de este partido.</p>' + mas;
    nwCache[g.id] = html; box.innerHTML = html;
  }
  const nwCss = document.createElement('style');
  nwCss.textContent = `.fpn-t{display:inline-block;font-style:normal;font-size:10.5px;font-weight:700;letter-spacing:.4px;text-transform:uppercase;color:#b5e035;background:rgba(181,224,53,.12);border-radius:6px;padding:1px 6px;margin-bottom:3px}
.fpn-v{color:#7fd3e6;background:rgba(63,163,185,.14)}.fpn-mas{display:block;margin-top:6px;text-align:center;color:#7fd3e6;font-weight:700;font-size:14px;text-decoration:none;padding:9px;border:1px solid rgba(63,163,185,.45);border-radius:10px}`;
  document.head.appendChild(nwCss);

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
      'Free Kick': 'Tiro libre', 'Penalty Awarded': '¡Penal!', 'VAR': 'Revisión VAR',
      'Pass': 'Pase', 'Cross': 'Centro', 'Clear': 'Despeje', 'Clearance': 'Despeje', 'Out': 'Sale del campo', 'Throw In': 'Saque de banda',
      'Tackle': 'Entrada', 'Interception': 'Intercepción', 'Ball Recovery': 'Recupera la pelota', 'Save': 'Atajada', 'Goal Kick': 'Saque de arco',
      'Dribble': 'Regate', 'Take On': 'Regate', 'Aerial': 'Duelo aéreo', 'Keeper Pickup': 'El arquero la toma', 'Claim': 'El arquero atrapa',
      'Dispossessed': 'Pierde la pelota', 'Blocked Pass': 'Pase bloqueado', 'Ball Touch': 'Control', 'Punch': 'El arquero despeja con los puños',
      'Challenge': 'Disputa', 'Error': 'Error', 'Shield Ball Opp': 'Protege la pelota', 'Corner Taken': 'Saque de córner' };
    const nombre = t => /^Goal/.test(t || '') ? '¡GOL!' : (ES[t] || t || 'Jugada');
    let g = null, box = null, ids = new Set(), cola = [], anim = null, timer = null, equipo = {}, equipoId = {}, ultimaPos = null, datos = null;
    let coreTimer = null, corePag = 0, coreIds = new Set(), coreOk = false;   // pelota en vivo: cada pase con su posición (ESPN core)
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
      const jug = el('g', { class: 'ccjs' });
      for (const l of ['h', 'a']) FORM.forEach((f, i) => { const d = el('g', { class: 'ccj ' + l + (i ? '' : ' gk') }); d.append(el('circle', { r: 1.35 })); jug.append(d); });
      const tag = el('g', { class: 'cctag' }); tag.append(el('rect', { x: 0, y: -4.6, rx: 1, height: 3.4, width: 10 }), el('text', { x: 1, y: -2.1 }));
      s.append(zona, tiros, rastro, flecha, jug, bola, tag);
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
        <p class="muted ccn">Pelota en vivo: cada pase, centro, despeje y tiro en su lugar real de la cancha, al ritmo real del partido, con 1 a 2 minutos de atraso (ESPN publica las jugadas en tandas). Los jugadores son ilustrativos.</p></section>`;
      box.querySelector('.ccp').append(cancha());
    }

    // Jugadores ilustrativos: cada equipo en 4-4-2 que se corre hacia donde está la pelota; el que tiene la jugada va a la pelota.
    const FORM = [[5, 34], [22, 10], [20, 25], [20, 43], [22, 58], [40, 12], [38, 27], [38, 41], [40, 56], [56, 26], [56, 42]];
    function jugadores(a, lado, quien) {
      const s = box && box.querySelector('.ccv'); if (!s || !a) return;
      const dx = (a.x - 52.5) * .42, dy = (a.y - 34) * .22, nodos = [...s.querySelectorAll('.ccj')], pos2 = { h: [], a: [] };
      nodos.forEach((n, k) => {
        const l = k < 11 ? 'h' : 'a', i = k % 11, [fx, fy] = FORM[i];
        let x = l === 'h' ? fx : 105 - fx, y = l === 'h' ? fy : 68 - fy;
        if (i) { x = Math.min(101, Math.max(4, x + dx)); y = Math.min(65, Math.max(3, y + dy)); }
        pos2[l].push([n, x, y]);
      });
      const cerca = l => pos2[l].slice(1).reduce((m, q) => (Math.hypot(q[1] - a.x, q[2] - a.y) < Math.hypot(m[1] - a.x, m[2] - a.y) ? q : m));
      if (lado) { const c = cerca(lado); c[1] = a.x - (lado === 'h' ? 1.6 : -1.6); c[2] = a.y; const o = cerca(lado === 'h' ? 'a' : 'h'); o[1] = a.x + (lado === 'h' ? 3 : -3); o[2] = a.y + 2; }
      for (const l of ['h', 'a']) for (const [n, x, y] of pos2[l]) n.style.transform = `translate(${x}px,${y}px)`;
      const tag = s.querySelector('.cctag'), tx = tag.querySelector('text');
      if (quien) {
        tx.textContent = quien; const w = Math.min(40, quien.length * 1.45 + 2);
        tag.querySelector('rect').setAttribute('width', w); tag.querySelector('rect').setAttribute('fill', lado ? C[lado] : '#fff');
        const tx0 = Math.min(105 - w - 1, Math.max(1, a.x - w / 2)), ty0 = a.y < 8 ? a.y + 8 : a.y;
        tag.style.transform = `translate(${tx0}px,${ty0}px)`; tag.style.opacity = 1;
      } else tag.style.opacity = 0;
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
        const jg = ((p.participants || [])[0] || {}).athlete || {};
        jugadores(a, lado, jg.displayName || '');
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
      const paso = () => { const p = cola.shift(); if (!p || !box) { anim = null; return; } mover(p);
        let espera = cola.length > 3 ? 650 : 1300;
        if (coreOk) {   // al ritmo real del partido (hora de cada jugada), un poco más rápido para no quedar atrás
          const q = cola[0], dt = q && p.wall && q.wall ? (Date.parse(q.wall) - Date.parse(p.wall)) : 1500;
          const apuro = cola.length > 60 ? .4 : cola.length > 30 ? .65 : .9;
          espera = Math.max(250, Math.min(4000, (dt > 0 ? dt : 800) * apuro));
        }
        anim = setTimeout(paso, espera); };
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
        if (!plays.length) { if (!coreOk) box.hidden = true; return; }
        box.hidden = false;
        if (!box.querySelector('.ccv')) pintarBase();
        const nuevos = plays.filter(p => !ids.has(p.id));
        nuevos.forEach(p => ids.add(p.id));
        if (!coreOk) { if (primera) cola = nuevos.filter(p => pos(p)).slice(-6); else cola.push(...nuevos.filter(p => pos(p) || /^Goal/.test((p.type || {}).text || ''))); }
        resumen(plays); reproducir();
      } catch (e) { if (box && !box.querySelector('.ccv')) box.hidden = true; }
    }

    // Pelota en vivo: ESPN registra cada pase, centro, despeje y tiro con su lugar en la cancha (≈1 min de atraso).
    function plano(it) {
      const m = ((it.team || {}).$ref || '').match(/teams\/(\d+)/), jug = String(it.text || '').split(' (')[0];
      return { id: 'c' + it.id, type: { text: (it.type || {}).text || '' }, team: { id: m ? m[1] : null }, clock: it.clock, wall: it.wallclock,
        fieldPositionX: it.fieldPositionX, fieldPositionY: it.fieldPositionY, fieldPosition2X: it.fieldPosition2X, fieldPosition2Y: it.fieldPosition2Y,
        participants: jug && jug !== it.text ? [{ athlete: { displayName: jug } }] : [] };
    }
    async function seguir() {
      if (!g || !box || document.hidden) return;
      const yo = g, liga = String(g.ruta).split('/')[1];
      const url = pg => `https://sports.core.api.espn.com/v2/sports/soccer/leagues/${liga}/events/${g.eid}/competitions/${g.eid}/plays?limit=50&page=${pg}`;
      try {
        if (!corePag) {   // primera vez: solo la última página (dónde está la pelota ahora)
          const c = await (await fetch(url(1), { cache: 'no-store' })).json(); if (g !== yo) return;
          corePag = Math.max(1, c.pageCount || 1);
        }
        for (let vuelta = 0; vuelta < 3; vuelta++) {
          const j = await (await fetch(url(corePag), { cache: 'no-store' })).json(); if (g !== yo || !box) return;
          const items = (j.items || []).filter(it => !coreIds.has(it.id));
          const primera = !coreIds.size;
          items.forEach(it => coreIds.add(it.id));
          const nuevos = items.map(plano).filter(p => pos(p));
          if (nuevos.length) {
            if (!box.querySelector('.ccv')) { box.hidden = false; pintarBase(); }
            coreOk = true;
            if (primera) { cola = nuevos.slice(-5); } else { cola.push(...nuevos); if (cola.length > 150) cola = cola.slice(-150); }
            reproducir();
          }
          if ((j.pageCount || 1) > corePag) corePag++; else break;
        }
      } catch (e) { /* sin datos de pases: queda la cancha con tiros y faltas */ }
    }

    return {
      abrir(juego, cont) {
        this.cerrar();
        if (juego && juego.sport !== 'futbol' && Otros.sirve(juego)) { const r0 = juego.res || {}; if (!r0.estado || r0.estado === 'pre' || r0.estado === 'susp') { cont.innerHTML = ''; cont.hidden = true; return; } Otros.abrir(juego, cont); return; }
        if (!juego || juego.sport !== 'futbol' || !juego.ruta || /tsdb|mlbapi/.test(juego.ruta) || !juego.eid) { cont.innerHTML = ''; cont.hidden = true; return; }
        const r = juego.res || {}; if (!r.estado || r.estado === 'pre' || r.estado === 'susp') { cont.innerHTML = ''; cont.hidden = true; return; }
        g = juego; box = cont; box.innerHTML = ''; box.hidden = true;
        equipoId = { h: (juego.tid || {}).h, a: (juego.tid || {}).a };
        cargar(true);
        if (r.estado === 'in') {
          timer = setInterval(() => { if (!document.hidden) cargar(false); }, 30000);
          seguir(); coreTimer = setInterval(seguir, 3000);
        }
      },
      cerrar() { Otros.cerrar(); clearInterval(timer); clearInterval(coreTimer); clearTimeout(anim); timer = anim = coreTimer = null; corePag = 0; coreIds = new Set(); coreOk = false; g = null; ids = new Set(); cola = []; equipo = {}; equipoId = {}; ultimaPos = null; datos = null; if (box) { box.innerHTML = ''; box.hidden = true; } box = null; },
    };
  })();

  // ================= Canchas en vivo de otros deportes: béisbol, americano, básquet y hockey =================
  const Otros = (() => {
    const ESPN = 'https://site.api.espn.com/apis/site/v2/sports';
    const NS = 'http://www.w3.org/2000/svg';
    const C = { h: '#acce42', a: '#3fa3b9' };
    const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const el = (t, a) => { const n = document.createElementNS(NS, t); for (const k in a) n.setAttribute(k, a[k]); return n; };
    const ape = n => { const p = String(n || '').trim().split(/\s+/); return p.length > 1 ? p[0][0] + '. ' + p.slice(1).join(' ') : (p[0] || ''); };
    const ult = n => { const p = String(n || '').trim().split(/\s+/); return p[p.length - 1] || ''; };
    let g = null, box = null, timer = null, tipo = null, firma = '', anim = null;

    function base(titulo, nota) {
      box.innerHTML = `<section class="sec ccw ocw"><h3>${titulo}</h3>
        <div class="cce"><span><i style="background:${C.h}"></i>${esc(g.home)}</span><b class="ccm"></b><span>${esc(g.away)}<i style="background:${C.a}"></i></span></div>
        <div class="ccp ocp"><div class="ocban"></div></div><div class="ocx"></div><div class="ccl"><b></b><small></small></div><div class="ocs"></div>
        <p class="muted ccn">${nota}</p></section>`;
      box.hidden = false;
    }
    function banner(txt, col) {
      const b = box && box.querySelector('.ocban'); if (!b || !txt) return;
      b.textContent = txt; b.style.color = col || '#fff'; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on');
    }
    const fijar = (sel, html) => { const n = box && box.querySelector(sel); if (n && n.innerHTML !== html) n.innerHTML = html; };
    const linea = (t, s) => { fijar('.ccl b', esc(t)); fijar('.ccl small', esc(s || '')); };
    function tag(svg, x, y, txt, col, w) {   // cartelito con nombre sobre un punto
      const gtag = el('g', { class: 'octag', transform: `translate(${x},${y})` });
      const ancho = Math.max(10, txt.length * (w || 1.15) + 3);
      gtag.append(el('rect', { x: -ancho / 2, y: -(w ? w * 4.6 : 5.6), width: ancho, height: w ? w * 3.4 : 4, rx: 1, fill: col }));
      const t = el('text', { x: 0, y: -(w ? w * 2.2 : 2.6), 'text-anchor': 'middle' }); t.textContent = txt; t.style.fontSize = (w ? w * 2 : 2.4) + 'px';
      gtag.append(t); svg.append(gtag); return gtag;
    }

    // ---------------- BÉISBOL (MLB / ligas de invierno, statsapi) ----------------
    const EVB = { 'Single': ['¡HIT! Sencillo', 1], 'Double': ['¡DOBLE!', 1], 'Triple': ['¡TRIPLE!', 1], 'Home Run': ['¡JONRÓN!', 1],
      'Strikeout': ['PONCHE', 0], 'Strikeout Double Play': ['PONCHE + DOBLE PLAY', 0], 'Walk': ['BASE POR BOLAS', 1], 'Intent Walk': ['BASE INTENCIONAL', 1],
      'Hit By Pitch': ['GOLPEADO POR LANZAMIENTO', 1], 'Groundout': ['OUT · rodado', 0], 'Flyout': ['OUT · elevado', 0], 'Lineout': ['OUT · línea', 0],
      'Pop Out': ['OUT · globito', 0], 'Forceout': ['OUT FORZADO', 0], 'Grounded Into DP': ['¡DOBLE PLAY!', 0], 'Double Play': ['¡DOBLE PLAY!', 0],
      'Triple Play': ['¡TRIPLE PLAY!', 0], 'Sac Fly': ['ELEVADO DE SACRIFICIO', 0], 'Sac Bunt': ['TOQUE DE SACRIFICIO', 0], 'Field Error': ['ERROR DE LA DEFENSA', 1],
      'Fielders Choice': ['BOLA OCUPADA', 0], 'Fielders Choice Out': ['BOLA OCUPADA · out', 0], 'Bunt Groundout': ['OUT · toque', 0], 'Bunt Pop Out': ['OUT · toque elevado', 0],
      'Stolen Base 2B': ['¡BASE ROBADA!', 1], 'Stolen Base 3B': ['¡BASE ROBADA!', 1], 'Caught Stealing 2B': ['ATRAPADO ROBANDO', 0], 'Caught Stealing 3B': ['ATRAPADO ROBANDO', 0],
      'Wild Pitch': ['WILD PITCH', 1], 'Passed Ball': ['PASSED BALL', 1], 'Balk': ['BALK', 1], 'Pickoff 1B': ['PICKOFF', 0], 'Catcher Interference': ['INTERFERENCIA', 1] };
    const PIT = { 'Ball': 'Bola', 'Called Strike': 'Strike cantado', 'Swinging Strike': 'Strike tirándole', 'Foul': 'Foul', 'In play, out(s)': 'En juego · out',
      'In play, no out': 'En juego · se embasa', 'In play, run(s)': 'En juego · ¡carrera!', 'Ball In Dirt': 'Bola (en el suelo)', 'Foul Tip': 'Foul tip', 'Hit By Pitch': 'Golpeado',
      'Swinging Strike (Blocked)': 'Strike tirándole', 'Automatic Ball': 'Bola automática', 'Automatic Strike': 'Strike automático', 'Intent Ball': 'Bola intencional', 'Foul Bunt': 'Toque de foul' };
    const POSB = { pitcher: [50, 66], catcher: [50, 95], first: [77, 59], second: [61, 48], shortstop: [39, 48], third: [23, 59], left: [20, 30], center: [50, 17], right: [80, 30] };
    const NPOS = { pitcher: 'P', catcher: 'C', first: '1B', second: '2B', shortstop: 'SS', third: '3B', left: 'LF', center: 'CF', right: 'RF' };
    function campoBeisbol() {
      const s = el('svg', { viewBox: '0 0 100 100', class: 'ccv' });
      s.append(el('rect', { x: 0, y: 0, width: 100, height: 100, fill: '#1b5e33' }));
      s.append(el('path', { d: 'M50 90 L8 48 Q50 -6 92 48 Z', fill: '#227040' }));
      s.append(el('path', { d: 'M50 92 L26 68 Q50 38 74 68 Z', fill: '#a8774a', opacity: .9 }));
      s.append(el('path', { d: 'M50 88 L70 68 L50 48 L30 68 Z', fill: '#2a7a46' }));
      s.append(el('path', { d: 'M50 90 L4 44 M50 90 L96 44', stroke: 'rgba(255,255,255,.7)', 'stroke-width': .4, fill: 'none' }));
      s.append(el('circle', { cx: 50, cy: 67, r: 2.6, fill: '#a8774a' }));
      const bases = el('g', { class: 'obases' });
      for (const [k, x, y] of [['first', 70, 68], ['second', 50, 48], ['third', 30, 68]]) bases.append(el('rect', { x: x - 1.7, y: y - 1.7, width: 3.4, height: 3.4, transform: `rotate(45 ${x} ${y})`, fill: '#fff', class: 'ob ob-' + k }));
      bases.append(el('path', { d: 'M48.3 88 h3.4 v1.4 l-1.7 1.6 l-1.7 -1.6 z', fill: '#fff' }));
      s.append(bases, el('g', { class: 'ofield' }), el('g', { class: 'ohit' }), el('g', { class: 'orun' }));
      return s;
    }
    async function beisbol(primera) {
      const pk = String(g.eid).replace(/^mlb-/, '');
      const f = await (await fetch(`https://statsapi.mlb.com/api/v1.1/game/${pk}/feed/live`)).json();
      const ld = f.liveData || {}, ls = ld.linescore || {}, gd = f.gameData || {}, tm = gd.teams || {};
      const lado = id => id === (tm.home || {}).id ? 'h' : 'a';
      if (primera || !box.querySelector('.ccv')) { base('Diamante en vivo', 'Datos oficiales jugada a jugada (MLB). Se actualiza sola cada 5 segundos.'); box.querySelector('.ocp').prepend(campoBeisbol()); }
      const svg = box.querySelector('.ccv'), def = ls.defense || {}, of = ls.offense || {};
      const colD = C[lado((def.team || {}).id)] || '#fff', colO = C[lado((of.team || {}).id)] || '#fff';
      const fin = (gd.status || {}).abstractGameState === 'Final';
      fijar('.ccm', fin ? 'Final' : `${ls.inningHalf === 'Top' ? 'Alta' : ls.inningHalf === 'Bottom' ? 'Baja' : ''} ${ls.currentInningOrdinal || ''}`.replace(/(\d+)(st|nd|rd|th)/, '$1ª'));
      // Defensa: los 9 en su posición con su nombre
      const fld = svg.querySelector('.ofield'); fld.innerHTML = '';
      if (!fin) for (const k of Object.keys(POSB)) {
        const p = def[k]; if (!p) continue; const [x, y] = POSB[k];
        fld.append(el('circle', { cx: x, cy: y, r: 1.9, fill: colD, stroke: 'rgba(0,0,0,.6)', 'stroke-width': .35 }));
        const t = el('text', { x, y: y + 4.6, 'text-anchor': 'middle', class: 'onm' }); t.textContent = NPOS[k] + ' ' + ult(p.fullName); fld.append(t);
      }
      // Corredores en base y bateador
      const run = svg.querySelector('.orun'); run.innerHTML = '';
      for (const [k, x, y] of [['first', 70, 68], ['second', 50, 48], ['third', 30, 68]]) {
        const b = svg.querySelector('.ob-' + k), r = !fin && of[k];
        b.setAttribute('fill', r ? '#ffd23f' : '#fff'); b.classList.toggle('on', !!r);
        if (r) tag(run, x, y - 1.5, ult(r.fullName), '#ffd23f', .8);
      }
      if (!fin && of.batter) { run.append(el('circle', { cx: 46, cy: 89, r: 1.9, fill: colO, stroke: '#000', 'stroke-width': .35 })); tag(run, 46, 87.5, '🏏 ' + ult(of.batter.fullName), colO, .8); }
      // Conteo
      const pts = (n, max, c) => Array.from({ length: max }, (_, i) => `<i style="background:${i < n ? c : 'transparent'}"></i>`).join('');
      fijar('.ocx', fin ? '' : `<div class="obso"><span>B ${pts(ls.balls || 0, 4, '#4cd964')}</span><span>S ${pts(ls.strikes || 0, 3, '#ffcc00')}</span><span>O ${pts(ls.outs || 0, 3, '#ff5a4f')}</span></div>
        <div class="omu"><span><small>Lanza</small><b style="color:${colD}">${esc((def.pitcher || {}).fullName || '—')}</b></span><span><small>Batea</small><b style="color:${colO}">${esc((of.batter || {}).fullName || '—')}</b></span></div>`);
      // Última jugada terminada + último lanzamiento
      const all = (ld.plays || {}).allPlays || [], cur = (ld.plays || {}).currentPlay;
      const hecho = [...all].reverse().find(p => p.about && p.about.isComplete && p.result && p.result.event);
      const pitch = cur && (cur.playEvents || []).filter(e => e.isPitch).slice(-1)[0];
      const id = hecho ? hecho.atBatIndex + '|' + (hecho.playEvents || []).length : '';
      if (hecho) {
        const [txt, bueno] = EVB[hecho.result.event] || [hecho.result.event, 0];
        const col = C[lado(hecho.about.isTopInning ? (tm.away || {}).id : (tm.home || {}).id)];
        const carreras = (hecho.runners || []).filter(r => r.movement && r.movement.end === 'score').map(r => ult(r.details && r.details.runner && r.details.runner.fullName));
        linea(`${hecho.matchup.batter.fullName}: ${txt}`, (carreras.length ? `Anota${carreras.length > 1 ? 'n' : ''}: ${carreras.join(', ')}. ` : '') + (pitch && !fin ? `Último lanzamiento: ${PIT[(pitch.details || {}).description] || (pitch.details || {}).description || ''}${pitch.pitchData && pitch.pitchData.startSpeed ? ' · ' + Math.round(pitch.pitchData.startSpeed * 1.609) + ' km/h' : ''}` : ''));
        if (id !== firma) {
          firma = id; banner(txt, bueno ? '#ffd23f' : '#fff');
          const hd = (hecho.playEvents || []).filter(e => e.hitData && e.hitData.coordinates && e.hitData.coordinates.coordX).slice(-1)[0];
          const hg = svg.querySelector('.ohit'); hg.innerHTML = '';
          if (hd) {
            const c = hd.hitData.coordinates, k = .62, x = Math.max(2, Math.min(98, 50 + (c.coordX - 125.42) * k)), y = Math.max(2, Math.min(98, 90 - (198.27 - c.coordY) * k));
            const elev = /fly|popup|line/.test(hd.hitData.trajectory || '');
            const ruta = el('path', { d: `M50 89 Q${(50 + x) / 2} ${elev ? Math.min(y, 89) - 18 : (89 + y) / 2} ${x} ${y}`, class: 'otray', stroke: col });
            const bola = el('circle', { r: 1.3, fill: '#fff', class: 'obola' }); bola.style.offsetPath = `path('M50 89 Q${(50 + x) / 2} ${elev ? Math.min(y, 89) - 18 : (89 + y) / 2} ${x} ${y}')`;
            hg.append(ruta, bola);
          }
        }
      }
      const tot = t => (ls.teams || {})[t] || {};
      fijar('.ocs', `<div class="ccpo"><div><b>${tot('home').hits ?? '-'}</b><span>Hits</span><b>${tot('away').hits ?? '-'}</b></div><div><b>${tot('home').errors ?? '-'}</b><span>Errores</span><b>${tot('away').errors ?? '-'}</b></div><div><b>${tot('home').leftOnBase ?? '-'}</b><span>Dejados en base</span><b>${tot('away').leftOnBase ?? '-'}</b></div></div>`);
      return !fin;
    }

    // ---------------- FÚTBOL AMERICANO (NFL / universitario, ESPN) ----------------
    const EVF = { 'Rush': 'Carrera', 'Pass Reception': 'Pase completo', 'Pass Incompletion': 'Pase incompleto', 'Sack': '¡CAPTURA! (sack)', 'Rushing Touchdown': '¡TOUCHDOWN!',
      'Passing Touchdown': '¡TOUCHDOWN!', 'Field Goal Good': '¡GOL DE CAMPO!', 'Field Goal Missed': 'Gol de campo fallado', 'Blocked Field Goal': 'Gol de campo bloqueado', 'Punt': 'Despeje (punt)',
      'Kickoff': 'Patada de salida', 'Pass Interception Return': '¡INTERCEPCIÓN!', 'Interception Return Touchdown': '¡PICK SIX! Touchdown de intercepción', 'Fumble Recovery (Opponent)': '¡BALÓN SUELTO! Lo recupera la defensa',
      'Fumble Recovery (Own)': 'Balón suelto, lo recupera el ataque', 'Penalty': 'Castigo', 'Timeout': 'Tiempo fuera', 'Extra Point Good': 'Punto extra bueno', 'Extra Point Missed': 'Punto extra fallado',
      'Two-point Conversion': 'Conversión de 2', 'Safety': '¡SAFETY!', 'End Period': 'Fin del cuarto', 'End of Half': 'Fin del medio tiempo', 'Kickoff Return (Offense)': 'Devolución de patada',
      'Punt Return Touchdown': '¡TOUCHDOWN de devolución!', 'Kickoff Return Touchdown': '¡TOUCHDOWN de devolución!', 'Fumble Return Touchdown': '¡TOUCHDOWN de balón suelto!', 'Blocked Punt': 'Despeje bloqueado' };
    const ord = n => ({ 1: '1º', 2: '2º', 3: '3º', 4: '4º' })[n] || '';
    function campoAmericano() {   // 120 x 53.3 yardas (con las zonas de anotación)
      const s = el('svg', { viewBox: '0 0 120 53.3', class: 'ccv' });
      s.append(el('rect', { x: 0, y: 0, width: 120, height: 53.3, fill: '#1f6b3a' }));
      s.append(el('rect', { x: 0, y: 0, width: 10, height: 53.3, class: 'oez1' }), el('rect', { x: 110, y: 0, width: 10, height: 53.3, class: 'oez2' }));
      for (let i = 10; i <= 110; i += 5) s.append(el('line', { x1: i, x2: i, y1: 0, y2: 53.3, stroke: 'rgba(255,255,255,' + (i % 10 ? .25 : .6) + ')', 'stroke-width': i === 60 ? .6 : .3 }));
      for (let i = 20; i <= 100; i += 10) { const t = el('text', { x: i, y: 9, 'text-anchor': 'middle', class: 'oyd' }); t.textContent = 60 - Math.abs(60 - i) - 10; s.append(t); }
      const z1 = el('text', { x: 5, y: 27, class: 'oezt', transform: 'rotate(-90 5 27)', 'text-anchor': 'middle' }), z2 = el('text', { x: 115, y: 27, class: 'oezt', transform: 'rotate(90 115 27)', 'text-anchor': 'middle' });
      z1.classList.add('oz1'); z2.classList.add('oz2'); s.append(z1, z2);
      s.append(el('rect', { class: 'odrv', x: 10, y: 20, width: 0, height: 13.3, rx: 1 }));
      s.append(el('line', { class: 'olos', x1: 0, x2: 0, y1: 0, y2: 53.3 }), el('line', { class: 'o1st', x1: 0, x2: 0, y1: 0, y2: 53.3 }));
      s.append(el('g', { class: 'oplay' }));
      return s;
    }
    async function americano(primera) {
      const d = await (await fetch(`${ESPN}/${g.ruta}/summary?event=${g.eid}`)).json();
      const comp = ((d.header || {}).competitions || [])[0] || {}, cs = comp.competitors || [];
      const ladoT = id => { const c = cs.find(x => x.id === String(id)); return c ? (c.homeAway === 'home' ? 'h' : 'a') : null; };
      const abbr = id => { const c = cs.find(x => x.id === String(id)); return c ? (c.team || {}).abbreviation || '' : ''; };
      if (primera || !box.querySelector('.ccv')) { base('Campo en vivo', 'Posición del balón, línea de golpeo y primer down según el relato oficial de ESPN. Se actualiza sola cada 5 segundos.'); box.querySelector('.ocp').prepend(campoAmericano()); }
      const svg = box.querySelector('.ccv'), st = (comp.status || {}), fin = (st.type || {}).completed;
      fijar('.ccm', fin ? 'Final' : `${(st.period ? st.period + 'º C' : '')} ${st.displayClock || ''}`);
      const dr = d.drives || {}, drive = dr.current || (dr.previous || []).slice(-1)[0];
      const plays = (drive && drive.plays) || [], p = plays[plays.length - 1];
      if (!drive || !p) { linea('Esperando la primera jugada…', ''); return !fin; }
      const of = (p.end && p.end.team && p.end.team.id) || (p.start && p.start.team && p.start.team.id) || (drive.team || {}).id;
      const lado = ladoT(of) || 'h', col = C[lado], rival = cs.find(x => x.id !== String(of));
      const yx = s => s ? (s.yardsToEndzone != null ? 110 - s.yardsToEndzone : 10 + (s.yardLine || 0)) : null;
      const x0 = yx(p.start), x1 = yx(p.end) ?? x0, dstart = yx(drive.start || (plays[0] || {}).start);
      svg.querySelector('.oez1').setAttribute('fill', col); svg.querySelector('.oez1').setAttribute('opacity', .55);
      svg.querySelector('.oez2').setAttribute('fill', rival ? C[rival.homeAway === 'home' ? 'h' : 'a'] : '#555'); svg.querySelector('.oez2').setAttribute('opacity', .55);
      svg.querySelector('.oz1').textContent = abbr(of); svg.querySelector('.oz2').textContent = rival ? (rival.team || {}).abbreviation || '' : '';
      const drv = svg.querySelector('.odrv'); if (dstart != null && x1 != null) { drv.setAttribute('x', Math.min(dstart, x1)); drv.setAttribute('width', Math.abs(x1 - dstart)); drv.setAttribute('fill', col); }
      const en = p.end || {}, los = x1, primero = en.distance && en.yardsToEndzone > en.distance ? los + en.distance : null;
      const L = svg.querySelector('.olos'), F = svg.querySelector('.o1st');
      L.setAttribute('x1', los); L.setAttribute('x2', los); F.style.display = primero ? '' : 'none'; if (primero) { F.setAttribute('x1', primero); F.setAttribute('x2', primero); }
      const tipoJ = (p.type || {}).text || '', txt = EVF[tipoJ] || tipoJ || 'Jugada';
      const yd = p.statYardage, nombres = [...String(p.text || '').matchAll(/#\d+\s+([A-Z][\w.'-]*(?:\s(?:[A-Z][\w.'-]*|II|III|Jr\.))?)/g)].map(m => m[1]);
      const dd = en.down >= 1 && en.down <= 4 && en.possessionText ? `${ord(en.down)} y ${en.yardsToEndzone <= en.distance ? 'gol' : en.distance} en ${en.possessionText || ''}` : '';
      linea(`${abbr(of)}: ${txt}${yd && !/TOUCHDOWN|GOL DE CAMPO|Tiempo/.test(txt) ? ` (${yd > 0 ? '+' : ''}${yd} yardas)` : ''}`, [nombres.slice(0, 2).join(' → '), dd ? 'Ahora: ' + dd : ''].filter(Boolean).join(' · '));
      fijar('.ocx', `<div class="omu"><span><small>Ataca</small><b style="color:${col}">${esc(abbr(of))}</b></span><span><small>Down y distancia</small><b>${esc(dd || '—')}</b></span><span><small>Serie</small><b>${esc(drive.description || '')}</b></span></div>`);
      const id = p.id || (p.text || '').slice(0, 40);
      if (id !== firma) {
        firma = id; const bueno = /TOUCH|GOL DE|INTERCEP|CAPTURA|SUELTO|SAFETY|PICK/.test(txt);
        banner(bueno ? txt : (yd >= 15 ? `¡+${yd} YARDAS!` : ''), '#ffd23f');
        const pg = svg.querySelector('.oplay'); pg.innerHTML = '';
        if (x0 != null && x1 != null) {
          const ruta = `M${x0} 26.6 Q${(x0 + x1) / 2} ${/Pass|Punt|Kick|Field/.test(tipoJ) ? 12 : 24} ${x1} 26.6`;
          pg.append(el('path', { d: ruta, class: 'otray', stroke: col }));
          if (/Rush|Reception|Sack|Return|Fumble/.test(tipoJ)) { const ch = el('g', { class: 'ochoque', transform: `translate(${x1},26.6)` }); ch.innerHTML = '<circle r="3.5"/><path d="M-4 0h8M0-4v8M-2.8-2.8l5.6 5.6M2.8-2.8l-5.6 5.6"/>'; pg.append(ch); }
          const bal = el('ellipse', { rx: 1.5, ry: .9, fill: '#8b4a1f', stroke: '#fff', 'stroke-width': .25, class: 'obola' }); bal.style.offsetPath = `path('${ruta}')`; pg.append(bal);
          if (nombres[nombres.length - 1]) tag(pg, x1, 22, nombres[nombres.length - 1], col, 1.4);
        }
      }
      const est = k => { const r = {}; for (const t of ((d.boxscore || {}).teams || [])) { const s = (t.statistics || []).find(x => x.name === k); r[t.homeAway === 'home' ? 'h' : 'a'] = s ? s.displayValue : '-'; } return r; };
      const fila = (k, n) => { const r = est(k); return `<div><b>${esc(r.h ?? '-')}</b><span>${n}</span><b>${esc(r.a ?? '-')}</b></div>`; };
      fijar('.ocs', `<div class="ccpo">${fila('totalYards', 'Yardas totales')}${fila('netPassingYards', 'Yardas por pase')}${fila('rushingYards', 'Yardas por tierra')}${fila('turnovers', 'Pérdidas de balón')}</div>`);
      return !fin;
    }

    // ---------------- BÁSQUET (NBA, G League, universitario, ESPN) ----------------
    function canchaBasquet() {   // media cancha 50 x 47 pies; el aro abajo
      const s = el('svg', { viewBox: '0 0 50 47', class: 'ccv' });
      const L = { fill: 'none', stroke: 'rgba(255,255,255,.75)', 'stroke-width': .3 };
      s.append(el('rect', { x: 0, y: 0, width: 50, height: 47, fill: '#b9814a' }));
      s.append(el('rect', { x: 17, y: 28, width: 16, height: 19, fill: 'rgba(30,60,140,.55)', ...L }), el('circle', { cx: 25, cy: 28, r: 6, ...L }));
      s.append(el('path', { d: 'M3 47 V33 A23.75 23.75 0 0 1 47 33 V47', ...L }), el('path', { d: 'M19 0 A6 6 0 0 0 31 0', ...L }));
      s.append(el('line', { x1: 22, x2: 28, y1: 43, y2: 43, stroke: '#fff', 'stroke-width': .4 }), el('circle', { cx: 25, cy: 41.75, r: .9, fill: 'none', stroke: '#ff6a2b', 'stroke-width': .35 }));
      s.append(el('g', { class: 'otiros' }), el('g', { class: 'oplay' }));
      return s;
    }
    const nomMap = d => { const m = {}; for (const t of ((d.boxscore || {}).players || [])) for (const st of t.statistics || []) for (const a of st.athletes || []) if (a.athlete) m[a.athlete.id] = a.athlete.displayName || a.athlete.shortName; return m; };
    async function basquet(primera) {
      const d = await (await fetch(`${ESPN}/${g.ruta}/summary?event=${g.eid}`)).json();
      const comp = ((d.header || {}).competitions || [])[0] || {}, cs = comp.competitors || [];
      const ladoT = id => { const c = cs.find(x => x.id === String(id)); return c ? (c.homeAway === 'home' ? 'h' : 'a') : 'h'; };
      if (primera || !box.querySelector('.ccv')) { base('Cancha en vivo', 'Lugar exacto de cada tiro (los dos equipos atacando el mismo aro). ● acertado · ✕ fallado. Se actualiza sola cada 5 segundos.'); box.querySelector('.ocp').prepend(canchaBasquet()); }
      const svg = box.querySelector('.ccv'), st = comp.status || {}, fin = (st.type || {}).completed, nm = nomMap(d);
      fijar('.ccm', fin ? 'Final' : `${st.period ? st.period + 'º C' : ''} ${st.displayClock || ''}`);
      const plays = d.plays || [], ok = c => c && c.x >= 0 && c.x <= 50 && c.y >= 0 && c.y <= 47;
      const tiros = plays.filter(p => p.shootingPlay && ok(p.coordinate)).slice(-30);
      const tg = svg.querySelector('.otiros'); tg.innerHTML = '';
      for (const p of tiros) {
        const x = p.coordinate.x, col = C[ladoT((p.team || {}).id)];
        const Y = Math.max(.8, Math.min(46.2, 47 - p.coordinate.y));
        if (p.scoringPlay) tg.append(el('circle', { cx: x, cy: Y, r: .9, fill: col, stroke: 'rgba(0,0,0,.5)', 'stroke-width': .2 }));
        else tg.append(el('path', { d: `M${x - .7} ${Y - .7}l1.4 1.4M${x + .7} ${Y - .7}l-1.4 1.4`, stroke: col, 'stroke-width': .35 }));
      }
      const p = [...plays].reverse().find(x => x.shootingPlay) || plays[plays.length - 1];
      if (p) {
        const col = C[ladoT((p.team || {}).id)], quien = nm[((p.participants || [])[0] || {}).athlete && p.participants[0].athlete.id] || '';
        const ft = /free throw/i.test(p.text || ''), tres = /three point/i.test(p.text || ''), dunk = /dunk/i.test(p.text || ''), pies = (String(p.text || '').match(/(\d+)-foot/) || [])[1];
        const hizo = p.scoringPlay, txt = ft ? (hizo ? 'Tiro libre anotado' : 'Tiro libre fallado') : hizo ? (tres ? '¡TRIPLE!' : dunk ? '¡VOLCADA!' : '¡CANASTA!') : (tres ? 'Falla el triple' : 'Falla el tiro');
        const asist = /assists\)/.test(p.text || '') && p.participants && p.participants[1] ? nm[p.participants[1].athlete.id] : '';
        linea(`${quien || 'Jugada'}: ${txt}`, [pies ? `Tiro de ${Math.round(pies * .3048 * 10) / 10} m` : '', asist ? 'Asistencia de ' + asist : '', `Marcador ${comp.competitors ? cs.map(c => c.score).join(' - ') : ''}`].filter(Boolean).join(' · '));
        if ((p.id || '') !== firma) {
          firma = p.id || ''; banner(hizo && !ft ? txt : '', col);
          const pg = svg.querySelector('.oplay'); pg.innerHTML = '';
          const x = ok(p.coordinate) ? p.coordinate.x : 25, y = ok(p.coordinate) ? Math.max(.8, 47 - p.coordinate.y) : 28;
          const ruta = `M${x} ${y} Q${(x + 25) / 2} ${Math.min(y, 41.75) - 8} 25 41.75`;
          pg.append(el('path', { d: ruta, class: 'otray', stroke: col }));
          const bal = el('circle', { r: .85, fill: '#ff7a1a', stroke: '#000', 'stroke-width': .15, class: 'obola' }); bal.style.offsetPath = `path('${ruta}')`; pg.append(bal);
          if (quien) tag(pg, x, y - .5, ape(quien), col, .75);
        }
      }
      const ult8 = plays.filter(x => x.scoringPlay).slice(-8), racha = { h: 0, a: 0 };
      for (const x of ult8) racha[ladoT((x.team || {}).id)] += x.scoreValue || 0;
      const ef = l => { const t = tiros.filter(x => ladoT((x.team || {}).id) === l); return t.length ? Math.round(t.filter(x => x.scoringPlay).length * 100 / t.length) + '%' : '-'; };
      fijar('.ocx', `<div class="ccmo"><div class="ccmt"><small>Racha (últimas 8 anotaciones)</small><small>${racha.h} - ${racha.a}</small></div><div class="ccmb"><span class="ccmh" style="width:${racha.h + racha.a ? racha.h * 100 / (racha.h + racha.a) : 50}%"></span><span class="ccma" style="width:${racha.h + racha.a ? racha.a * 100 / (racha.h + racha.a) : 50}%"></span></div></div>`);
      const est = k => { const r = {}; for (const t of ((d.boxscore || {}).teams || [])) { const s = (t.statistics || []).find(x => x.name === k); r[t.homeAway === 'home' ? 'h' : 'a'] = s ? s.displayValue : '-'; } return r; };
      const fila = (k, n) => { const r = est(k); return `<div><b>${esc(r.h)}</b><span>${n}</span><b>${esc(r.a)}</b></div>`; };
      fijar('.ocs', `<div class="ccpo"><div><b>${ef('h')}</b><span>Acierto (últimos tiros)</span><b>${ef('a')}</b></div>${fila('fieldGoalPct', '% de campo')}${fila('threePointFieldGoalPct', '% de triples')}${fila('totalRebounds', 'Rebotes')}${fila('turnovers', 'Pérdidas')}</div>`);
      return !fin;
    }

    // ---------------- HOCKEY (NHL, ESPN) ----------------
    const EVH = { 'Goal': '¡GOL!', 'Shot': 'Tiro al arco', 'Missed': 'Tiro desviado', 'Blocked': 'Tiro bloqueado', 'Hit': 'Choque', 'Faceoff': 'Saque neutral',
      'Giveaway': 'Pérdida de disco', 'Takeaway': 'Robo de disco', 'Penalty': 'Penalidad', 'Stoppage': 'Juego detenido', 'Period Start': 'Comienza el período', 'Period End': 'Fin del período' };
    function pistaHockey() {   // 200 x 85 pies
      const s = el('svg', { viewBox: '0 0 200 85', class: 'ccv' });
      s.append(el('rect', { x: 0, y: 0, width: 200, height: 85, rx: 28, fill: '#e9f2f8' }));
      const R = (x, c, w) => el('line', { x1: x, x2: x, y1: 0, y2: 85, stroke: c, 'stroke-width': w });
      s.append(R(100, '#d33', 1), R(75, '#2a5bd7', 1.2), R(125, '#2a5bd7', 1.2), R(11, '#d33', .5), R(189, '#d33', .5));
      for (const [x, y] of [[31, 20.5], [31, 64.5], [169, 20.5], [169, 64.5], [100, 42.5]]) s.append(el('circle', { cx: x, cy: y, r: 15, fill: 'none', stroke: x === 100 ? '#2a5bd7' : '#d33', 'stroke-width': .5 }));
      s.append(el('path', { d: 'M11 38.5 a4 4 0 0 1 0 8', fill: 'rgba(80,150,255,.35)', stroke: '#d33', 'stroke-width': .4, transform: 'translate(0 0) scale(1 1)' }));
      s.append(el('path', { d: 'M189 38.5 a4 4 0 0 0 0 8', fill: 'rgba(80,150,255,.35)', stroke: '#d33', 'stroke-width': .4 }));
      s.append(el('rect', { x: 0, y: 0, width: 200, height: 85, rx: 28, fill: 'none', stroke: '#24324d', 'stroke-width': 1.2 }));
      s.append(el('g', { class: 'otiros' }), el('g', { class: 'oplay' }));
      return s;
    }
    async function hockey(primera) {
      const d = await (await fetch(`${ESPN}/${g.ruta}/summary?event=${g.eid}`)).json();
      const comp = ((d.header || {}).competitions || [])[0] || {}, cs = comp.competitors || [];
      const ladoT = id => { const c = cs.find(x => x.id === String(id)); return c ? (c.homeAway === 'home' ? 'h' : 'a') : 'h'; };
      if (primera || !box.querySelector('.ccv')) { base('Pista en vivo', 'Lugar de cada tiro, choque y gol según el relato oficial de ESPN. ★ gol · ● tiro al arco · ○ desviado. Se actualiza sola cada 5 segundos.'); box.querySelector('.ocp').prepend(pistaHockey()); }
      const svg = box.querySelector('.ccv'), st = comp.status || {}, fin = (st.type || {}).completed, nm = nomMap(d);
      fijar('.ccm', fin ? 'Final' : `${st.period ? st.period + 'º P' : ''} ${st.displayClock || ''}`);
      const plays = d.plays || [], X = c => 100 + c.x, Y = c => 42.5 - c.y;
      const per = (plays[plays.length - 1] || {}).period ? plays[plays.length - 1].period.number : 0;
      const tiros = plays.filter(p => p.coordinate && /Goal|Shot|Missed/.test((p.type || {}).text || '') && (!per || (p.period || {}).number >= per - 1)).slice(-40);
      const tg = svg.querySelector('.otiros'); tg.innerHTML = '';
      for (const p of tiros) {
        const col = C[ladoT((p.team || {}).id)], x = X(p.coordinate), y = Y(p.coordinate), t = p.type.text, viejo = (p.period || {}).number !== per;
        const gq = el('g', { opacity: viejo ? .3 : 1 }); tg.append(gq);
        if (t === 'Goal') { const s = el('text', { x, y: y + 1.8, 'text-anchor': 'middle', class: 'ogol' }); s.textContent = '★'; s.setAttribute('fill', col); gq.append(s); }
        else gq.append(el('circle', { cx: x, cy: y, r: 1.6, fill: t === 'Shot' ? col : 'none', stroke: col, 'stroke-width': .6 }));
      }
      const p = [...plays].reverse().find(x => x.coordinate && !/Period|Stoppage/.test((x.type || {}).text || ''));
      const conC = plays.filter(x => x.coordinate && !/Period|Stoppage/.test((x.type || {}).text || ''));
      const ixF = conC.findIndex(x => (x.id || '') === firma), nuevosH = ixF >= 0 ? conC.slice(ixF + 1) : (p ? [p] : []);
      if (p) {
        const t = (p.type || {}).text || '', col = C[ladoT((p.team || {}).id)], quien = nm[((p.participants || [])[0] || {}).athlete && p.participants[0].athlete.id] || '';
        const txt = EVH[t] || t;
        linea(`${quien ? quien + ': ' : ''}${txt}`, `Período ${per} · los equipos cambian de lado cada período (el anterior se ve más claro)`);
        if ((p.id || '') !== firma) {
          firma = p.id || ''; banner(t === 'Goal' ? '¡GOL!' : t === 'Penalty' ? 'PENALIDAD' : t === 'Hit' ? '¡CHOQUE!' : '', t === 'Goal' ? col : '#fff');
          const pg = svg.querySelector('.oplay'); pg.innerHTML = '';
          const x = X(p.coordinate), y = Y(p.coordinate);
          let dsk = svg.querySelector('.odisco');   // el disco se queda y viaja jugada por jugada (choques, pérdidas, robos, tiros)
          if (!dsk) { dsk = el('circle', { cx: 0, cy: 0, r: 1.5, fill: '#111', class: 'odisco' }); svg.append(dsk); }
          const prev = nuevosH.slice(Math.max(0, nuevosH.length - 9), -1), paso = Math.min(900, 4000 / (prev.length + 1));
          prev.forEach((q, i) => setTimeout(() => { if (dsk.isConnected) dsk.style.transform = `translate(${X(q.coordinate)}px,${Y(q.coordinate)}px)`; }, i * paso));
          setTimeout(() => { if (dsk.isConnected) dsk.style.transform = `translate(${x}px,${y}px)`; }, prev.length * paso);
          if (/Goal|Shot|Missed/.test(t)) { const arco = x > 100 ? 189 : 11; pg.append(el('line', { x1: x, y1: y, x2: arco, y2: 42.5, class: 'otray', stroke: col })); }
          if (t === 'Hit') { const ch = el('g', { class: 'ochoque', transform: `translate(${x},${y})` }); ch.innerHTML = '<circle r="5"/><path d="M-6 0h12M0-6v12M-4-4l8 8M4-4l-8 8"/>'; pg.append(ch); }
          if (quien) tag(pg, x, y - 1.5, ape(quien), col, 2.2);
        }
      }
      const cnt = (l, re) => plays.filter(x => re.test((x.type || {}).text || '') && ladoT((x.team || {}).id) === l).length;
      const sog = l => cnt(l, /^(Shot|Goal)$/);
      fijar('.ocx', `<div class="ccmo"><div class="ccmt"><small>Tiros al arco</small><small>${sog('h')} - ${sog('a')}</small></div><div class="ccmb"><span class="ccmh" style="width:${sog('h') + sog('a') ? sog('h') * 100 / (sog('h') + sog('a')) : 50}%"></span><span class="ccma" style="width:${sog('h') + sog('a') ? sog('a') * 100 / (sog('h') + sog('a')) : 50}%"></span></div></div>`);
      fijar('.ocs', `<div class="ccpo"><div><b>${cnt('h', /^Hit$/)}</b><span>Choques</span><b>${cnt('a', /^Hit$/)}</b></div><div><b>${cnt('h', /^Blocked$/)}</b><span>Tiros bloqueados</span><b>${cnt('a', /^Blocked$/)}</b></div><div><b>${cnt('h', /^Takeaway$/)}</b><span>Robos de disco</span><b>${cnt('a', /^Takeaway$/)}</b></div><div><b>${cnt('h', /^Penalty$/)}</b><span>Penalidades</span><b>${cnt('a', /^Penalty$/)}</b></div></div>`);
      return !fin;
    }

    const F = { beisbol, americano, basquet, hockey };
    async function cargar(primera) {
      const j = g; if (!j || !F[tipo]) return;
      try { const vivo = await F[tipo](primera); if (j !== g) return; if (!vivo) { clearInterval(timer); timer = null; } }
      catch (e) { if (primera && box) { box.innerHTML = ''; box.hidden = true; } }
    }
    return {
      sirve(j) {
        if (!j || !j.eid) return false;
        if (j.sport === 'beisbol') return /^mlb-/.test(j.eid);
        if (/tsdb/.test(j.ruta || '') || /^tsdb/.test(j.eid)) return false;
        return ['americano', 'basquet', 'hockey'].includes(j.sport) && !!j.ruta;
      },
      abrir(j, cont) {
        this.cerrar(); g = j; box = cont; tipo = j.sport; firma = '';
        cont.innerHTML = ''; cont.hidden = true; cargar(true);
        if ((j.res || {}).estado === 'in') timer = setInterval(() => { if (!document.hidden) cargar(false); }, 5000);
      },
      cerrar() { clearInterval(timer); timer = null; g = null; tipo = null; firma = ''; },
    };
  })();

  // ================= Chat en vivo por partido (Firestore) =================
  // Las groserías se muestran con asteriscos (se tapan al enviar y también al mostrar).
  const Chat = (() => {
    const MALAS = [/^put[aoi](s|ta|to|tas|tos|ica|ico)?$/, /^(hijo?e?puta|hijueputa|jueputa|putamadre|laputamadre|hdp|hp|ptm|ctm|csm|conchetumadre|conchetumare|conchasumadre|chucha|mierda|mierdas|mrd)$/,
      /^conyo$/, /^verga(s)?$/, /^vrg$/, /^mama(g|h|w)uevo(s)?$/, /^maric(o|on|ones|a|as)$/, /^pendej[oa]s?$/, /^cabron(a|es|as)?$/, /^culo(s)?$/, /^culia(o|do|da|os)$/,
      /^(hue|gue|we|wue)(v)?on(a|es|as)?$/, /^pinga(s)?$/, /^gonorrea(s)?$/, /^malparid[oa]s?$/, /^zorra(s)?$/, /^perra(s)?$/, /^imbecil(es)?$/, /^idiota(s)?$/,
      /^estupid[oa]s?$/, /^gilipolla(s)?$/, /^polla(s)?$/, /^jode(r)?$/, /^jodid[oa]s?$/, /^carajo$/, /^cojud[oa]s?$/, /^mamon(a|es)?$/, /^coger$/, /^follar$/,
      /^veneco(s)?$/, /^veneca(s)?$/, /^sudaca(s)?$/, /^fuck(ing)?$/, /^shit$/, /^bitch(es)?$/, /^nigga|^nigger/];
    const normal = w => w.toLowerCase().replace(/ñ/g, 'ny').normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/4|@/g, 'a').replace(/5|\$/g, 's').replace(/7/g, 't').replace(/(.)\1+/g, '$1');
    const censurar = t => String(t || '').replace(/[\p{L}\p{N}@$]+/gu, w => MALAS.some(r => r.test(normal(w))) ? w[0] + '*'.repeat(Math.max(2, w.length - 1)) : w);
    const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    let box = null, gid = null, unsub = null, ultimo = 0;
    const db = () => window.firebase && firebase.apps && firebase.apps.length && firebase.firestore();
    const hora = t => t && t.toDate ? t.toDate().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' }) : '';

    function pintar(docs) {
      const yo = window.SMAuth && SMAuth.st.user && SMAuth.st.user.uid, l = box.querySelector('.chl');
      const abajo = l.scrollHeight - l.scrollTop - l.clientHeight < 60;
      l.innerHTML = docs.length ? docs.map(d => `<div class="chm${d.uid === yo ? ' yo' : ''}"><b>${esc(censurar(d.nombre || 'Hincha'))}</b><small>${hora(d.t)}</small><p>${esc(censurar(d.texto))}</p></div>`).join('')
        : '<p class="chv">Todavía no hay mensajes. ¡Escribe el primero!</p>';
      if (abajo) l.scrollTop = l.scrollHeight;
    }
    function base(g) {
      const u = window.SMAuth && SMAuth.st.user;
      box.innerHTML = `<h3>Chat del partido</h3><p class="chv">${esc(g.home)} vs ${esc(g.away)} · Sé respetuoso: las groserías se tapan solas.</p><div class="chl"><p class="chv">Cargando…</p></div>` +
        (u ? `<form><input maxlength="200" placeholder="Escribe un mensaje…" autocomplete="off"><button>Enviar</button></form><p class="chv chx"></p>`
          : `<p class="chv">Inicia sesión para escribir en el chat.</p>`);
      const f = box.querySelector('form'); if (!f) return;
      f.addEventListener('submit', async e => {
        e.preventDefault(); const i = f.querySelector('input'), x = box.querySelector('.chx'), t = i.value.trim();
        if (!t) return; if (Date.now() - ultimo < 5000) { x.textContent = 'Espera unos segundos antes de enviar otro mensaje.'; return; }
        const d = db(); if (!d) { x.textContent = 'El chat no está disponible en este momento.'; return; }
        ultimo = Date.now(); i.value = ''; x.textContent = '';
        try {
          await d.collection('chats').doc(String(gid)).collection('msgs').add({ uid: u.uid, nombre: (u.nombre || 'Hincha').slice(0, 40), texto: censurar(t).slice(0, 200), t: firebase.firestore.FieldValue.serverTimestamp() });
        } catch (er) { x.textContent = 'No se pudo enviar el mensaje. Intenta de nuevo.'; i.value = t; }
      });
    }
    return {
      censurar,
      abrir(g, cont) {
        if (!g) return; const id = g.id || g.eid;
        if (unsub && gid === id) return;
        this.pausar(); box = cont; gid = id; base(g);
        const d = db(); if (!d) { box.querySelector('.chl').innerHTML = '<p class="chv">El chat no está disponible en este momento.</p>'; return; }
        unsub = d.collection('chats').doc(String(id)).collection('msgs').orderBy('t', 'desc').limit(60)
          .onSnapshot(s => pintar(s.docs.map(x => x.data()).reverse()), () => { box.querySelector('.chl').innerHTML = '<p class="chv">El chat no está disponible en este momento.</p>'; });
      },
      pausar() { if (unsub) unsub(); unsub = null; },
      cerrar() { this.pausar(); gid = null; if (box) box.innerHTML = ''; },
    };
  })();

  const css = document.createElement('style');
  css.textContent = `
.fpt{position:sticky;top:0;z-index:5;display:grid;grid-template-columns:repeat(5,1fr);gap:5px;margin:14px 0;padding:10px 0;
  background:linear-gradient(180deg,rgba(5,11,23,.97),rgba(5,11,23,.9));backdrop-filter:blur(8px)}
.fpt button{position:relative;min-height:46px;padding:8px 4px;border-radius:13px;border:1px solid rgba(120,170,255,.16);
  background:#0b1426;color:#93a4c3;font-family:inherit;font-size:12.5px;font-weight:700;line-height:1.15;letter-spacing:.1px;cursor:pointer;white-space:normal}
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
.ccj{transition:transform 1.1s cubic-bezier(.4,.1,.2,1)}.ccj circle{stroke:rgba(0,0,0,.55);stroke-width:.3}
.ccj.h circle{fill:#acce42}.ccj.a circle{fill:#3fa3b9}.ccj.gk circle{stroke:#fff;stroke-width:.4}
.cctag{transition:transform .9s cubic-bezier(.4,.1,.2,1),opacity .4s;opacity:0}.cctag text{font:700 2.3px Inter,system-ui,sans-serif;fill:#06101f}
.chw .chl{display:flex;flex-direction:column;gap:8px;max-height:52vh;overflow-y:auto;padding:4px 2px 8px}
.chw .chm{background:#0f1c33;border:1px solid rgba(120,170,255,.12);border-radius:12px;padding:8px 10px}
.chw .chm.yo{background:rgba(172,206,66,.10);border-color:rgba(172,206,66,.35)}
.chw .chm b{font-size:12.5px;color:#acce42}.chw .chm small{color:#93a4c3;font-size:11px;margin-left:6px}.chw .chm p{margin:3px 0 0;font-size:14.5px;line-height:1.35;word-wrap:break-word}
.chw form{display:flex;gap:8px;margin-top:10px}.chw input{flex:1;min-width:0;background:#0b1426;border:1px solid rgba(120,170,255,.2);border-radius:12px;color:#eef4ff;padding:11px 12px;font:inherit;font-size:15px}
.chw button{background:var(--volt,#acce42);color:#06101f;border:0;border-radius:12px;padding:0 16px;font-weight:800;font-family:inherit;cursor:pointer}
.chw .chv{color:#93a4c3;font-size:13px;margin:6px 0 0}

.ocp{position:relative}.ocban{position:absolute;left:0;right:0;top:38%;text-align:center;font:900 26px 'Barlow Condensed',Inter,sans-serif;letter-spacing:1px;text-shadow:0 2px 10px rgba(0,0,0,.85),0 0 2px #000;opacity:0;pointer-events:none;z-index:2}
.ocban.on{animation:ocb 2.6s ease forwards}@keyframes ocb{0%{opacity:0;transform:scale(.6)}12%{opacity:1;transform:scale(1.12)}22%{transform:scale(1)}80%{opacity:1}100%{opacity:0}}
.otray{fill:none;stroke-width:.5;stroke-dasharray:1.4 1;opacity:.9}
.obola{offset-distance:100%;animation:obv 1.3s cubic-bezier(.3,.1,.3,1) both}@keyframes obv{from{offset-distance:0%}to{offset-distance:100%}}
.octag rect{opacity:.95}.octag text{font-weight:800;fill:#06101f;font-family:Inter,system-ui,sans-serif}
.onm{font:700 2.5px Inter,system-ui,sans-serif;fill:#fff;paint-order:stroke;stroke:rgba(0,0,0,.6);stroke-width:.5px}
.ob.on{filter:drop-shadow(0 0 1.5px #ffd23f)}
.ochoque circle{fill:rgba(255,210,63,.25);stroke:#ffd23f;stroke-width:.3}.ochoque path{stroke:#ffd23f;stroke-width:.35}.ochoque{animation:och 1s ease-out 1.1s both}@keyframes och{0%{opacity:0;transform-box:fill-box}30%{opacity:1}100%{opacity:.35}}
.oyd{font:700 3px Inter,sans-serif;fill:rgba(255,255,255,.55)}.oezt{font:900 4px Inter,sans-serif;fill:#fff;letter-spacing:.5px}
.olos{stroke:#2f7bff;stroke-width:.7}.o1st{stroke:#ffd23f;stroke-width:.7}.odrv{opacity:.25;transition:x .8s,width .8s}
.ogol{font-size:5px;paint-order:stroke;stroke:#000;stroke-width:.4px}.odisco{transition:transform .7s cubic-bezier(.4,.1,.2,1)}
.obso{display:flex;justify-content:center;gap:18px;margin:10px 0 4px;font:800 14px Inter,sans-serif}.obso span{display:flex;align-items:center;gap:4px}
.obso i{display:inline-block;width:11px;height:11px;border-radius:50%;border:1.5px solid #5d6f91}
.omu{display:flex;gap:8px;margin:8px 0 2px}.omu span{flex:1;background:#0f1c33;border:1px solid rgba(120,170,255,.12);border-radius:10px;padding:7px 9px;min-width:0}
.omu small{display:block;color:#93a4c3;font-size:11px}.omu b{display:block;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fppk{border:1px solid rgba(172,206,66,.45)!important;background:linear-gradient(135deg,rgba(172,206,66,.10),rgba(63,163,185,.06))!important}
.fppk small{display:block;color:#acce42;font-weight:700;font-size:12px;letter-spacing:.3px;text-transform:uppercase}
.fppk div{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:6px 0 4px}.fppk b{font-size:18px}.fppk span{font:800 26px 'Barlow Condensed',Inter,sans-serif;color:#acce42}
.fppk p{margin:0;color:#93a4c3;font-size:13px;line-height:1.4}
.fppk .fpgan{border-top:1px solid rgba(120,170,255,.12);padding-top:8px}.fppk .fpgan small{text-transform:none;color:#93a4c3;letter-spacing:0}.fppk .fpgan b{font-size:16px}.fppk .fpgan span{font-size:20px;color:#eef4ff}
.fppk .fpot{margin:12px 0 4px;font-size:12px;color:#93a4c3;text-transform:uppercase;letter-spacing:.4px}
.fppk .fpop{display:flex;justify-content:space-between;gap:10px;padding:7px 0;border-top:1px solid rgba(120,170,255,.10);font-size:14px;margin:0}
.fppk .fpop b{font:700 15px Inter,sans-serif;color:#eef4ff}
.fppk .fpop span{font:500 14px Inter,sans-serif;color:#eef4ff}
.fpp>*+*{margin-top:14px}
.fpd{display:grid;grid-template-columns:auto 1fr;gap:8px 16px;margin:6px 0 0}
.fpd dt{color:#93a4c3}.fpd dd{margin:0;font-weight:700;text-align:right}
`;
  document.head.appendChild(css);

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', armar); else armar();
})();

// ===== Sesión recordada: si ya entraste antes, no se muestra la pantalla de "Iniciar sesión" al volver =====
(function () {
  const html = document.documentElement;
  const enlazar = () => {
    if (!window.SMAuth) return setTimeout(enlazar, 50);
    SMAuth.onChange(() => {
      const u = SMAuth.st.user;
      if (!SMAuth.st.demo) { try { u ? localStorage.setItem('sm-ses', '1') : localStorage.removeItem('sm-ses') } catch (e) {} }
      if (!u) html.classList.remove('ses');
    });
  };
  enlazar();
})();

// ===== Botón atrás: retrocede paso a paso (cierra lo último que abriste) en vez de salir de la app =====
(function () {
  const $ = id => document.getElementById(id);
  const vis = el => el && !el.hidden && getComputedStyle(el).display !== 'none';
  // Capas de abajo hacia arriba. Cada una: ¿está abierta? y cómo cerrarla.
  const CAPAS = [
    { abierta: () => !!(window.SMHoy && window.SMD && SMD().D && SMD().D.date && SMD().D.date !== SMHoy()), cerrar: () => window.SMDia && SMDia(SMHoy()) },
    { abierta: () => { const b = document.querySelector('#tabs button[aria-pressed="true"],#tabs button.on,#tabs button[aria-selected="true"]'); return !!(b && b.dataset.t && b.dataset.t !== 'todos'); },
      cerrar: () => { const b = document.querySelector('#tabs button[data-t="todos"]'); if (b) b.click(); } },
    { abierta: () => vis($('zvip')), cerrar: () => { const b = document.querySelector('.bnav button[data-b="partidos"]'); if (b) b.click(); else $('zvip').hidden = true; } },
    { abierta: () => vis($('vipP')), cerrar: () => { const b = $('vipx'); if (b) b.click(); else $('vipP').hidden = true; } },
    { abierta: () => !!($('sheet') && $('sheet').classList.contains('on')), cerrar: () => { const b = $('back'); if (b) b.click(); } },
    { abierta: () => !!($('team') && $('team').classList.contains('on')), cerrar: () => { if (window.SMT && SMT.cerrar) SMT.cerrar(); } },
    { abierta: () => vis($('smac')), cerrar: () => { $('smac').hidden = true; } },
    { abierta: () => vis($('um')), cerrar: () => { $('um').hidden = true; } }
  ];
  const nivel = () => CAPAS.filter(c => { try { return c.abierta(); } catch (e) { return false; } }).length;
  let dentro = 0, ignorar = 0, pend = false;
  function revisar() {
    pend = false;
    if (ignorar) return;
    const n = nivel();
    if (n > dentro) { for (let i = dentro; i < n; i++) history.pushState({ sm: i + 1 }, ''); dentro = n; }
    else if (n < dentro) { ignorar = 1; const k = dentro - n; dentro = n; history.go(-k); }
  }
  const pedir = () => { if (!pend) { pend = true; requestAnimationFrame(revisar); } };
  addEventListener('popstate', () => {
    if (ignorar) { ignorar = 0; setTimeout(pedir, 30); return; }
    if (dentro > 0) dentro--;
    const abiertas = CAPAS.filter(c => { try { return c.abierta(); } catch (e) { return false; } });
    const top = abiertas[abiertas.length - 1];
    if (top) { try { top.cerrar(); } catch (e) {} }
    setTimeout(pedir, 60);
  });
  const iniciar = () => {
    new MutationObserver(pedir).observe(document.body, { attributes: true, attributeFilter: ['class', 'hidden', 'aria-pressed', 'aria-selected'], subtree: true, childList: true });
    document.addEventListener('click', () => setTimeout(pedir, 120), true);
    pedir();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();

// ===== Registro de aciertos de la IA (solo visible para tu cuenta) =====
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MIOS = ['sebastianyustiz9@gmail.com'];
  const puedeVer = () => { const a = window.SMAuth; if (!a || !a.st.user) return false; const e = (a.st.user.email || '').toLowerCase(); return !!(a.esAdmin && a.esAdmin()); };
  const NOMT = { goles: 'Goles (Más/Menos)', puntos: 'Puntos (Más/Menos)', corners: 'Córners', tarjetas: 'Tarjetas', ambos: 'Ambos marcan', handicap: 'Hándicap' };
  const tipoDe = t => { t = String(t || ''); for (const k of Object.keys(NOMT)) if (t.startsWith(k)) return k; return 'otro'; };
  const fecha = d => d.toLocaleDateString('en-CA', { timeZone: 'America/Santiago' });
  let dias = null, cargando = false;

  async function cargar(n) {
    const hoy = new Date(), fs = [];
    for (let i = 1; i <= n; i++) fs.push(fecha(new Date(hoy - i * 864e5)));
    const r = await Promise.all(fs.map(f => fetch('dias/' + f + '.json', { cache: 'no-cache' }).then(x => x.ok ? x.json() : null).catch(() => null)));
    const out = r.filter(Boolean);
    const s = window.SMD && SMD(), D = s && s.D;
    if (D && D.games && (!window.SMHoy || D.date === SMHoy())) out.unshift(D);
    return out;
  }
  function sumar(c, ok) { if (ok === true) c.b++; if (ok === true || ok === false) c.t++; }
  const pct = c => c.t ? Math.round(c.b * 100 / c.t) + '%' : '—';
  const fila = (nom, c) => `<div class="acf"><span>${esc(nom)}</span><b class="${c.t && c.b / c.t >= .55 ? 'bien' : c.t ? 'mal' : ''}">${pct(c)}</b><small>${c.b}/${c.t}</small></div>`;

  function pintar() {
    const box = $('smacb'); if (!box) return;
    if (!dias) { box.innerHTML = '<p class="acv">Cargando historial…</p>'; return; }
    const PK = { t: 0, b: 0 }, G = { t: 0, b: 0 }, M = { t: 0, b: 0 }, alta = { t: 0, b: 0 }, media = { t: 0, b: 0 }, porT = {}, porL = {}, porD = [], ult = [];
    for (const d of dias) {
      const dd = { t: 0, b: 0 };
      for (const g of d.games || []) {
        const c = g.check, ia = g.ia; if (!c || !ia) continue;
        sumar(G, c.ganador); sumar(dd, c.ganador); sumar(PK, c.pick);
        sumar(ia.confianza === 'alta' ? alta : media, c.ganador);
        const L = porL[g.league] || (porL[g.league] = { t: 0, b: 0 }); sumar(L, c.ganador);
        (ia.mercados || []).forEach((m, i) => { const v = (c.mercados || [])[i]; sumar(M, v); const k = tipoDe(m.tipo); sumar(porT[k] || (porT[k] = { t: 0, b: 0 }), v); });
        if (c.ganador === true || c.ganador === false) ult.push({ d: d.date, g, ok: c.ganador });
      }
      if (dd.t) porD.push([d.label || d.date, dd]);
    }
    const ligas = Object.entries(porL).filter(([, c]) => c.t >= 2).sort((a, b) => b[1].t - a[1].t).slice(0, 15);
    box.innerHTML = `
      <div class="acg"><div><small>Ganador acertado</small><b>${pct(G)}</b><span>${G.b} de ${G.t}</span></div><div><small>Mercados acertados</small><b>${pct(M)}</b><span>${M.b} de ${M.t}</span></div></div>
      ${PK.t ? '<h4>Pick recomendado (el de la Zona VIP)</h4>' + fila('Pick recomendado', PK) : ''}
      <h4>Por confianza</h4>${fila('Confianza alta', alta)}${fila('Confianza media/baja', media)}
      <h4>Por mercado</h4>${Object.entries(porT).map(([k, c]) => fila(NOMT[k] || 'Otros', c)).join('') || '<p class="acv">Aún no hay mercados calificados.</p>'}
      <h4>Por día</h4>${porD.map(([n, c]) => fila(n, c)).join('') || '<p class="acv">Aún no hay días cerrados.</p>'}
      <h4>Por liga (mín. 2 partidos)</h4>${ligas.map(([n, c]) => fila(n, c)).join('') || '<p class="acv">Faltan partidos.</p>'}
      <h4>Últimos resultados</h4>${ult.slice(0, 30).map(x => `<div class="acu"><i>${x.ok ? '✓' : '✗'}</i><span>${esc(x.g.home)} ${x.g.res ? x.g.res.h + '-' + x.g.res.a : ''} ${esc(x.g.away)}<small>Pick: ${esc(x.g.ia.ganador === 'h' ? x.g.home : x.g.ia.ganador === 'a' ? x.g.away : 'Empate')} · ${Math.round(x.g.ia.prob[x.g.ia.ganador])}%</small></span></div>`).join('')}
      <p class="acv">Se cuentan solo partidos terminados. Con pocos partidos el porcentaje cambia mucho; mira la tendencia después de 100 o más.</p>`;
  }
  async function abrir() {
    let p = $('smac');
    if (!p) {
      p = document.createElement('section'); p.id = 'smac'; p.className = 'smac'; p.hidden = true;
      p.innerHTML = '<div class="ach"><button id="smacx">← Volver</button><b>Aciertos de la IA</b><span>Solo tú lo ves</span></div><div id="smacb"></div>';
      document.body.appendChild(p);
      $('smacx').addEventListener('click', () => { p.hidden = true; });
    }
    p.hidden = false; p.scrollTop = 0; if ($('um')) $('um').hidden = true;
    pintar();
    if (!dias && !cargando) { cargando = true; try { dias = await cargar(30); } catch (e) { dias = []; } cargando = false; pintar(); }
  }
  function boton() {
    const um = $('um'); if (!um) return;
    let b = $('smacbtn');
    if (!b) { b = document.createElement('button'); b.id = 'smacbtn'; b.type = 'button'; b.className = 'acbtn'; b.textContent = '📊 Aciertos de la IA'; b.addEventListener('click', e => { e.stopPropagation(); abrir(); }); um.appendChild(b); }
    b.hidden = !puedeVer();
  }
  const css = document.createElement('style');
  css.textContent = `
.acbtn[hidden]{display:none!important}
.acbtn{display:block;width:100%;margin-top:10px;background:rgba(172,206,66,.12);border:1px solid rgba(172,206,66,.4);color:#acce42;border-radius:10px;padding:9px;font:700 14px Inter,system-ui,sans-serif;cursor:pointer}
.smac{position:fixed;inset:0;z-index:40;overflow-y:auto;background:#06101f;color:#eef4ff;padding:0 16px calc(40px + env(safe-area-inset-bottom));font-family:Inter,system-ui,sans-serif}
.smac[hidden]{display:none}
.smac .ach{position:sticky;top:0;background:#06101f;display:flex;align-items:center;gap:12px;padding:14px 0;border-bottom:1px solid rgba(120,170,255,.15);margin-bottom:12px}
.smac .ach button{background:none;border:0;color:#acce42;font:700 15px inherit;cursor:pointer;padding:0}.smac .ach b{font-size:17px}.smac .ach span{margin-left:auto;color:#93a4c3;font-size:12px}
.smac h4{margin:18px 0 6px;font-size:14px;color:#93a4c3;text-transform:uppercase;letter-spacing:.5px}
.acg{display:grid;grid-template-columns:1fr 1fr;gap:10px}.acg div{background:#0f1c33;border:1px solid rgba(120,170,255,.15);border-radius:14px;padding:12px}
.acg small{display:block;color:#93a4c3;font-size:12px}.acg b{display:block;font-size:30px;color:#acce42;margin:4px 0 2px}.acg span{color:#93a4c3;font-size:12px}
.acf{display:grid;grid-template-columns:1fr auto 54px;gap:10px;align-items:center;padding:8px 2px;border-bottom:1px solid rgba(120,170,255,.08);font-size:14px}
.acf b.bien{color:#acce42}.acf b.mal{color:#ff8a7a}.acf small{color:#93a4c3;text-align:right}
.acu{display:flex;gap:10px;padding:8px 2px;border-bottom:1px solid rgba(120,170,255,.08);font-size:14px}.acu i{font-style:normal;font-weight:800;width:16px}
.acu small{display:block;color:#93a4c3;font-size:12px;margin-top:2px}.acv{color:#93a4c3;font-size:13px;line-height:1.4}`;
  document.head.appendChild(css);
  const iniciar = () => { const e = () => { if (window.SMAuth) { SMAuth.onChange(boton); boton(); } else setTimeout(e, 60); }; e(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
