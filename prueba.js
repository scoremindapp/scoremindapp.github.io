// ScoreMind · SOLO PÁGINA DE PRUEBA (prueba.html). Cambios para revisar antes de pasarlos a la app real.
window.SM_PRUEBA = true;   // activa en volt.js los cambios que están en prueba
(function () {
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nom = (g, k) => k === 'h' ? g.home : k === 'a' ? g.away : 'Empate';

  // 1) Cuadro "Veredicto IA" de arriba: en partidos parejos muestra la jugada segura y debajo el posible ganador.
  function veredicto() {
    const el = $('gauge'); if (!el || el.hidden) return;
    const s = window.SMD && SMD(), g = s && s.cur; if (!g || !g.ia || !g.ia.prob || !window.SMPick) return;
    const pk = SMPick(g); if (!pk || pk.tipo === 'ganador') return;
    const k = g.ia.ganador, firma = g.id + '|' + pk.nombre;
    if (el.dataset.pk === firma && el.querySelector('.gpg')) return;
    el.dataset.pk = firma;
    const v = Math.round(pk.prob), C = 2 * Math.PI * 52;
    const arco = el.querySelector('.g1'); if (arco) arco.setAttribute('stroke-dasharray', `${(C * v / 100).toFixed(1)} ${C.toFixed(1)}`);
    const gt = el.querySelector('.gt'); if (gt) gt.innerHTML = `<b>${v}%</b><small>JUGADA SEGURA</small>`;
    const gv = el.querySelector('.gv');
    if (gv) gv.innerHTML = `<small>VEREDICTO IA</small><b>🎯 ${esc(pk.nombre)}</b><span class="gpg">🏆 Posible ganador: <b>${esc(nom(g, k))}</b> ${Math.round(g.ia.prob[k])}%</span>`;
  }

  // 2) Top Seguros (usuarios básicos): los 2 regalos del día juntos en una combinada gratis de 2 jugadas.
  function comboGratis() {
    const z = $('zvip'); if (!z || z.hidden || !window.SMPick) return;
    const vip = !!(window.SMAuth && SMAuth.esVip && SMAuth.esVip());
    const h = [...z.querySelectorAll('h2.zv-s')].find(x => /Regalos del día/.test(x.textContent));
    if (vip || !h || z.querySelector('.zv-cg')) return;
    const D = window.SMD && SMD().D, regs = ((D && D.games) || []).filter(g => g.regalo && g.ia && g.ia.prob);
    if (regs.length < 2) return;
    const picks = regs.slice(0, 2).map(g => ({ g, pk: SMPick(g) })).filter(x => x.pk);
    if (picks.length < 2) return;
    const tot = picks.reduce((s, x) => s * x.pk.prob / 100, 1);
    const box = document.createElement('div'); box.className = 'zv-cg';
    box.innerHTML = `<h2 class="zv-s">🎁 Combinada gratis del día</h2><p class="zv-i">Las 2 jugadas regaladas de hoy juntas. Para ganarla tienen que salir las dos.</p>
      ${picks.map(({ g, pk }) => `<div class="zv-cgi"><span class="zv-l">${esc(g.league || '')} · ${esc(g.time || '')}</span><b>${esc(g.home)} vs ${esc(g.away)}</b>
        <div><span>🎯 ${esc(pk.nombre)}</span><b>${Math.round(pk.prob)}%</b></div>${pk.tipo !== 'ganador' ? `<small>🏆 Posible ganador: ${esc(nom(g, g.ia.ganador))} ${Math.round(g.ia.prob[g.ia.ganador])}%</small>` : ''}</div>`).join('')}
      <div class="zv-cb">Probabilidad de que salgan las dos: <b>${Math.round(tot * 100)}%</b><small>Juega con responsabilidad.</small></div>
      <button class="zv-cta" data-vip="1">Hazte VIP para la combinada completa del día</button>`;
    h.parentNode.insertBefore(box, h);
  }

  const css = document.createElement('style');
  css.textContent = `#gauge .gv .gpg{display:block;margin-top:6px;font-size:13px;font-weight:500;color:#c3d0ea}#gauge .gv .gpg b{font-size:14px;display:inline;color:#fff}
.zv-cg{margin-bottom:6px}.zv-cgi{border:1px solid rgba(172,206,66,.35);border-radius:14px;padding:11px 13px;margin:8px 0;background:rgba(172,206,66,.06)}
.zv-cgi>b{display:block;font-size:15px;margin:2px 0 6px}.zv-cgi div{display:flex;justify-content:space-between;gap:10px;font-weight:700}.zv-cgi div b{color:#acce42;font-size:18px}
.zv-cgi small{display:block;color:#93a4c3;margin-top:4px;font-size:12.5px}`;
  document.head.appendChild(css);

  let pend = false;
  const tick = () => { if (pend) return; pend = true; requestAnimationFrame(() => { pend = false; veredicto(); comboGratis(); }); };
  const iniciar = () => new MutationObserver(tick).observe(document.body, { childList: true, subtree: true });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();

// ===== Soporte técnico (todos los usuarios) y espacios para anuncios (solo usuarios sin VIP) — EN PRUEBA =====
(function () {
  const $ = id => document.getElementById(id);
  const SOPORTE = 'asyteocompanyyustiz@gmail.com';
  // Cuando tengas el código de Adsterra se pone aquí: { key: 'xxxx', w: 320, h: 50, src: 'https://.../invoke.js' }
  const ADS = window.SM_ADS || { key: '79531f0bdfb4e8350ffe01a9da445ebc', w: 320, h: 50, src: 'https://bauval.org/22/79531f0bdfb4e8350ffe01a9da445ebc' };

  function soporte() {
    const um = $('um'); if (!um || $('smsop')) return;
    const b = document.createElement('a'); b.id = 'smsop'; b.className = 'smsop'; b.textContent = '✉️ Contactar soporte técnico';
    b.addEventListener('click', () => {
      const u = window.SMAuth && SMAuth.st.user, vip = window.SMAuth && SMAuth.esVip && SMAuth.esVip();
      const cuerpo = `Hola, necesito ayuda con ScoreMind.\n\nCuéntanos qué pasó:\n\n\n---\nCuenta: ${u ? u.email : 'sin sesión'}\nPlan: ${vip ? 'VIP' : 'Gratis'}\nTeléfono/navegador: ${navigator.userAgent.slice(0, 120)}`;
      b.href = `mailto:${SOPORTE}?subject=${encodeURIComponent('Soporte ScoreMind')}&body=${encodeURIComponent(cuerpo)}`;
    });
    const uo = $('uo'); if (uo && uo.parentNode === um) um.insertBefore(b, uo.nextSibling); else um.appendChild(b);
  }

  const esVip = () => !!(window.SMAuth && SMAuth.esVip && SMAuth.esVip());
  function slot() {
    const d = document.createElement('div'); d.className = 'adsm';
    if (ADS && ADS.key) {
      const f = document.createElement('iframe');
      f.width = ADS.w; f.height = ADS.h; f.setAttribute('scrolling', 'no'); f.style.border = '0';
      f.srcdoc = `<body style="margin:0"><script>atOptions={'key':'${ADS.key}','format':'iframe','height':${ADS.h},'width':${ADS.w},'params':{}};<\/script><script src="${ADS.src}"><\/script></body>`;
      d.innerHTML = '<small>Publicidad</small>'; d.appendChild(f);
    } else if (window.SM_PRUEBA) {
      d.innerHTML = '<small>Publicidad</small><div class="adph">Aquí va un anuncio · 320 × 50</div>';
    } else return null;
    return d;
  }
  function anuncios() {
    const vip = esVip();
    document.querySelectorAll('.adsm').forEach(a => { if (vip) a.remove(); });
    if (vip) return;
    const list = $('list');
    if (list && !list.querySelector(':scope > .adsm')) {
      const bloques = list.querySelectorAll(':scope > .lgb');
      [1, 4, 8].forEach(i => { const b = bloques[i]; if (b) { const s = slot(); if (s) b.after(s); } });
    }
    const pp = document.querySelector('.fpp[data-p="partido"]');
    if (pp && !pp.hidden && !pp.querySelector('.adsm')) { const s = slot(); if (s) pp.appendChild(s); }
  }

  const css = document.createElement('style');
  css.textContent = `.smsop{display:block;width:100%;margin-top:10px;text-align:center;background:rgba(63,163,185,.12);border:1px solid rgba(63,163,185,.45);color:#7fd3e6;border-radius:10px;padding:9px;font:700 14px Inter,system-ui,sans-serif;cursor:pointer;text-decoration:none}
.adsm{margin:14px auto;text-align:center;max-width:340px}.adsm small{display:block;color:#5d6f91;font-size:10.5px;letter-spacing:.6px;text-transform:uppercase;margin-bottom:4px}
.adsm iframe{display:block;margin:0 auto;max-width:100%}.adph{height:50px;border:1px dashed rgba(147,164,195,.5);border-radius:8px;display:flex;align-items:center;justify-content:center;color:#93a4c3;font-size:13px;background:rgba(255,255,255,.03)}`;
  document.head.appendChild(css);
  let pend = false;
  const tick = () => { if (pend) return; pend = true; setTimeout(() => { pend = false; soporte(); anuncios(); }, 120); };
  const iniciar = () => { new MutationObserver(tick).observe(document.body, { childList: true, subtree: true }); tick(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
