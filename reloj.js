// ScoreMind · reloj fluido: el cronómetro de los partidos en vivo avanza segundo a segundo
// entre una actualización de ESPN y la siguiente (antes se quedaba pegado 5-15 segundos).
// Nunca retrocede: si el reloj real está detenido (tiempo muerto, falta), espera a que el real lo alcance.
(function () {
  const est = {};
  const MAX_ADELANTO = 15;   // segundos máximos que el reloj avanza sin un dato nuevo de ESPN

  // Básquet, hockey y fútbol americano: cuenta regresiva "7:39" o "49.4"
  function regresivo(t) {
    let m = t.match(/(\d{1,2}):(\d{2})(?!\d)/);
    if (m) return { s: +m[1] * 60 + +m[2], raw: m[0], dec: false };
    m = t.match(/(?:^|\s)(\d{1,2}\.\d)(?=$|\s)/);
    if (m) return { s: +m[1], raw: m[1], dec: true };
    return null;
  }
  // Fútbol: minuto "67'" que sube (no en el descuento "45'+2'")
  function minutoFutbol(t) {
    if (/\+/.test(t)) return null;
    const m = t.match(/(\d{1,3})'/);
    return m ? { s: +m[1] * 60, raw: m[0] } : null;
  }
  const dos = n => String(Math.floor(n)).padStart(2, '0');
  function formato(s, e) {
    if (e.futbol) return `${Math.floor(s / 60)}:${dos(s % 60)}`;
    s = Math.max(0, s);
    if (s < 60 && (e.dec || e.sport === 'basquet')) return s.toFixed(1);
    return `${Math.floor(s / 60)}:${dos(s % 60)}`;
  }

  function objetivos() {
    const S = window.SMD && window.SMD(), D = S && S.D, porId = {}, out = [];
    ((D && D.games) || []).forEach(g => { porId[String(g.id || g.eid)] = g; });
    document.querySelectorAll('.m[data-id] .mi').forEach(el => {
      const id = el.closest('.m[data-id]').dataset.id;
      out.push({ el, key: 'l' + id, g: porId[id] });
    });
    const cur = S && S.cur;
    if (cur) for (const sel of ['#scl', '#fptrk .ccm', '.lvs p.muted']) {
      const el = document.querySelector(sel);
      if (el) out.push({ el, key: sel + '|' + cur.id, g: cur });
    }
    return out;
  }

  function paso() {
    const ahora = performance.now();
    for (const { el, key, g } of objetivos()) {
      const vivo = !!(g && g.res && g.res.estado === 'in');
      if (el.id === 'scl' || el.classList.contains('ccm')) el.classList.toggle('rj', vivo);   // reloj en rojo
      if (!vivo || el.children.length) continue;
      const txt = el.textContent;
      let e = est[key];
      if (!e || txt !== e.escrito) {   // la app puso un texto nuevo: es el dato real
        const futbol = g.sport === 'futbol';
        const p = futbol ? minutoFutbol(txt) : regresivo(txt);
        if (!p) { est[key] = { escrito: txt }; continue; }
        const resto = txt.replace(p.raw, '#');
        if (e && e.srv != null && e.resto === resto) {
          if (p.s !== e.srv) { e.srv = p.s; e.t0 = ahora; }
        } else {
          e = est[key] = { srv: p.s, t0: ahora, resto, futbol, sport: g.sport, mostrado: null };
        }
        e.raw = p.raw; e.plantilla = txt; e.dec = p.dec;
      }
      if (e.srv == null) continue;
      const corrido = Math.min((ahora - e.t0) / 1000, futbol(e) ? 75 : MAX_ADELANTO);
      let v;
      if (e.futbol) {
        v = e.srv + corrido;
        if (e.mostrado != null && v < e.mostrado && e.mostrado - v < 90) v = e.mostrado;   // nunca retrocede
      } else {
        // último minuto: el reloj se detiene a cada rato (faltas, tiempos muertos), así que se muestra el real
        v = e.srv <= 60 ? e.srv : Math.max(60, e.srv - corrido);
        if (e.mostrado != null && v > e.mostrado && v - e.mostrado < 30) v = e.mostrado;   // nunca retrocede
      }
      e.mostrado = v;
      const nuevo = e.plantilla.replace(e.raw, formato(v, e));
      if (nuevo !== txt) el.textContent = nuevo;
      e.escrito = el.textContent;
    }
  }
  const futbol = e => e.futbol;
  const css = document.createElement('style');
  css.textContent = '.rj{color:var(--live,#ff3d5a)!important;font-weight:800!important;font-size:14px!important}';
  document.head.appendChild(css);
  setInterval(() => { if (!document.hidden) paso(); }, 250);
})();
