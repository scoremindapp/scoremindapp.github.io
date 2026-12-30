// Laboratorio privado de cuotas altas: solo existe en la cuenta de administrador (sin clave, pedido de Sebastián).
(function () {
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const css = `
#labBtn{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;margin-top:10px;background:linear-gradient(135deg,#acce42,#d4f06a);color:#0a1200;border:0;border-radius:12px;padding:11px 14px;font:800 14px Inter,system-ui,sans-serif;cursor:pointer;box-shadow:0 6px 20px rgba(172,206,66,.25)}
#labOv{position:fixed;inset:0;z-index:9999;overflow:auto;color:#eaf1ff;font-family:Inter,system-ui,sans-serif;
  background:radial-gradient(900px 500px at 85% -10%,rgba(172,206,66,.16),transparent 60%),radial-gradient(700px 600px at -10% 110%,rgba(60,120,255,.14),transparent 60%),linear-gradient(170deg,#0b1730,#050b17 60%)}
#labOv *{box-sizing:border-box}
#labOv .lb-top{position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:12px;padding:14px 16px;background:rgba(5,11,23,.82);backdrop-filter:blur(10px);border-bottom:1px solid rgba(172,206,66,.18)}
#labOv .lb-back{width:38px;height:38px;border-radius:12px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.04);color:#fff;font-size:18px;cursor:pointer;display:grid;place-items:center}
#labOv .lb-tt{font:italic 800 24px/1 'Barlow Condensed',Inter,sans-serif;letter-spacing:.2px;text-transform:uppercase}
#labOv .lb-tt i{color:#acce42;font-style:inherit}
#labOv .lb-sub{font-size:11.5px;color:#8ea3c9;margin-top:3px;letter-spacing:.3px}
#labOv .lb-priv{margin-left:auto;font-size:11px;font-weight:700;color:#acce42;border:1px solid rgba(172,206,66,.45);border-radius:20px;padding:4px 10px;white-space:nowrap}
#labOv .lb-w{max-width:760px;margin:0 auto;padding:16px 14px 70px}
#labOv .lb-kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}
@media (max-width:560px){#labOv .lb-kpis{grid-template-columns:repeat(2,1fr)}}
#labOv .lb-k{background:linear-gradient(160deg,rgba(18,34,68,.92),rgba(9,19,40,.92));border:1px solid rgba(120,150,210,.18);border-radius:16px;padding:13px 14px}
#labOv .lb-k b{display:block;font:italic 800 30px/1 'Barlow Condensed',Inter,sans-serif}
#labOv .lb-k .lb-kl{display:block;margin-top:6px;font-size:11.5px;color:#8ea3c9;line-height:1.3;font-style:normal}
#labOv .lb-k.lb-hi{border-color:rgba(172,206,66,.5);box-shadow:inset 0 0 30px rgba(172,206,66,.08)}
#labOv .lb-g{color:#5fdc84}#labOv .lb-r{color:#ff6b70}#labOv .lb-l{color:#acce42}
#labOv .lb-chart{margin-top:12px;background:rgba(9,19,40,.75);border:1px solid rgba(120,150,210,.15);border-radius:16px;padding:12px 14px}
#labOv .lb-chart h4{margin:0 0 6px;font-size:12px;color:#8ea3c9;font-weight:600}
#labOv .lb-note{font-size:12px;color:#8ea3c9;line-height:1.45;margin:12px 2px 0}
#labOv .lb-tabs{display:flex;gap:8px;margin:20px 0 12px;overflow:auto}
#labOv .lb-tab{flex:0 0 auto;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.03);color:#c9d6ef;border-radius:22px;padding:8px 14px;font:800 12.5px Inter,sans-serif;letter-spacing:.4px;text-transform:uppercase;cursor:pointer}
#labOv .lb-tab.on{background:#acce42;color:#0a1200;border-color:#acce42}
#labOv .lb-tab small{opacity:.7;margin-left:4px}
#labOv .lb-card{position:relative;background:linear-gradient(160deg,rgba(18,34,68,.95),rgba(8,17,36,.95));border:1px solid rgba(120,150,210,.18);border-radius:18px;padding:14px;margin-bottom:12px;overflow:hidden}
#labOv .lb-card:before{content:"";position:absolute;left:0;top:0;bottom:0;width:4px;background:#acce42;opacity:.85}
#labOv .lb-card.ok:before{background:#2fbf5b}#labOv .lb-card.ko:before{background:#e5484d}#labOv .lb-card.nu:before{background:#5b6b8c}
#labOv .lb-meta{display:flex;justify-content:space-between;gap:8px;font-size:11.5px;color:#8ea3c9;letter-spacing:.2px}
#labOv .lb-teams{display:flex;align-items:center;gap:10px;margin:10px 0 8px}
#labOv .lb-tm{display:flex;align-items:center;gap:8px;flex:1;min-width:0;font-weight:700;font-size:14px}
#labOv .lb-tm:last-child{justify-content:flex-end;text-align:right}
#labOv .lb-tm span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#labOv .lb-lg{width:30px;height:30px;flex:0 0 30px;border-radius:50%;background:#fff;display:grid;place-items:center;box-shadow:0 0 0 2px rgba(172,206,66,.55)}
#labOv .lb-lg img{width:22px;height:22px;object-fit:contain}
#labOv .lb-vs{font:italic 800 13px 'Barlow Condensed',sans-serif;color:#8ea3c9}
#labOv .lb-mk{display:flex;align-items:center;justify-content:space-between;gap:12px;background:rgba(172,206,66,.07);border:1px solid rgba(172,206,66,.28);border-radius:14px;padding:11px 12px}
#labOv .lb-mk b{font-size:15.5px;line-height:1.25}
#labOv .lb-q{flex:0 0 auto;text-align:center;background:linear-gradient(135deg,#acce42,#d4f06a);color:#0a1200;border-radius:12px;padding:6px 11px;font:italic 800 24px/1 'Barlow Condensed',sans-serif}
#labOv .lb-q small{display:block;font:700 9px Inter,sans-serif;letter-spacing:.6px;text-transform:uppercase;opacity:.75;margin-top:2px}
#labOv .lb-bars{display:grid;grid-template-columns:auto 1fr auto;gap:6px 10px;align-items:center;margin-top:11px;font-size:11.5px;color:#a9b9d8}
#labOv .lb-bar{height:7px;border-radius:5px;background:rgba(255,255,255,.08);overflow:hidden}
#labOv .lb-bar i{display:block;height:100%;border-radius:5px;background:linear-gradient(90deg,#7fa324,#c6ec5a)}
#labOv .lb-bar.ia i{background:linear-gradient(90deg,#2f7fd0,#5fc4ff)}
#labOv .lb-why{margin-top:10px;font-size:13px;line-height:1.45;color:#d3ddf2}
#labOv .lb-why:before{content:"Por qué  ";font-weight:800;color:#acce42}
#labOv .lb-res{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:10px;font-size:12px;color:#a9b9d8}
#labOv .lb-chip{font-weight:800;border-radius:20px;padding:3px 10px;font-size:11.5px}
#labOv .lb-chip.ok{background:rgba(47,191,91,.16);color:#5fdc84}#labOv .lb-chip.ko{background:rgba(229,72,77,.16);color:#ff6b70}#labOv .lb-chip.nu{background:rgba(140,160,200,.14);color:#a9b9d8}
#labOv .lb-sc{background:rgba(255,255,255,.06);border-radius:8px;padding:3px 8px}
#labOv .lb-tbl{width:100%;border-collapse:collapse;font-size:13px}
#labOv .lb-tbl th{text-align:left;font-size:11px;color:#8ea3c9;font-weight:700;text-transform:uppercase;letter-spacing:.4px;padding:8px 6px;border-bottom:1px solid rgba(255,255,255,.08)}
#labOv .lb-tbl td{padding:10px 6px;border-bottom:1px solid rgba(255,255,255,.05)}
#labOv .lb-tbl td.n{text-align:right;font-variant-numeric:tabular-nums}
#labOv .lb-empty{text-align:center;padding:28px 16px;color:#8ea3c9;font-size:13.5px;background:rgba(9,19,40,.6);border:1px dashed rgba(120,150,210,.25);border-radius:16px}
#labOv .lb-empty b{display:block;font:italic 800 20px 'Barlow Condensed',sans-serif;color:#eaf1ff;margin-bottom:4px;text-transform:uppercase}
#labOv .lb-foot{margin-top:18px;font-size:11px;color:#62759c;text-align:center}`;

  const num = (n, d = 2) => Number(n).toFixed(d).replace('.', ',');
  const firmado = n => (n >= 0 ? '+' : '') + num(n);
  const TIPOS = { '1T': '1er tiempo', '2T': '2do tiempo', HTFT: 'Medio tiempo / final', HT: 'Marcador al descanso', AMBOS: 'Gana los dos tiempos', OTRO: 'Goles en el 1er tiempo' };
  const tipo = id => { const t = String(id).split('_')[0]; return (id === '1T_MAS15' || id === '1T_AMBOS') ? 'OTRO' : (TIPOS[t] ? t : 'OTRO') };
  const fecha = f => { if (!f) return ''; const [y, m, d] = f.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('es-CL', { weekday: 'short', day: 'numeric', month: 'short' }) };

  async function datos() {
    const r = await fetch('lab.json?v=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error('vacio');
    const L = await r.json();
    if (L.ct) throw new Error('actualizando');
    return L;
  }
  function logo(src, nombre) {
    return `<div class="lb-lg">${src ? `<img src="${esc(src)}" alt="" loading="lazy" onerror="this.remove()">` : ''}</div>`;
  }
  function tarjeta(p, conRes) {
    const [h, a] = String(p.partido || '').split(' vs ');
    const lg = p.logo || {};
    const est = !conRes ? '' : p.ok === true ? 'ok' : p.ok === false ? 'ko' : 'nu';
    const chip = !conRes ? '' : p.ok === true ? `<span class="lb-chip ok">✓ Acertada · ${firmado(p.cuota - 1)} u</span>` : p.ok === false ? '<span class="lb-chip ko">✗ Fallada · −1 u</span>' : `<span class="lb-chip nu">Anulada${p.nota ? ' · ' + esc(p.nota) : ''}</span>`;
    const pm = Math.max(2, Math.min(100, +p.prob || 0)), pi = p.prob_ia != null ? Math.max(2, Math.min(100, +p.prob_ia)) : null;
    return `<div class="lb-card ${est}">
      <div class="lb-meta"><span>${esc(fecha(p.fecha))} · ${esc(p.hora || '')} hrs</span><span>${esc(p.liga || '')}</span></div>
      <div class="lb-teams"><div class="lb-tm">${logo(lg.h)}<span>${esc(h || '')}</span></div><div class="lb-vs">VS</div><div class="lb-tm"><span>${esc(a || '')}</span>${logo(lg.a)}</div></div>
      <div class="lb-mk"><b>${esc(p.mercado)}</b><div class="lb-q">${num(p.cuota)}<small>cuota justa</small></div></div>
      <div class="lb-bars"><span>Modelo</span><div class="lb-bar"><i style="width:${pm}%"></i></div><b>${num(p.prob, 1)}%</b>
        ${pi != null ? `<span>IA</span><div class="lb-bar ia"><i style="width:${pi}%"></i></div><b>${num(p.prob_ia, 1)}%</b>` : ''}</div>
      ${p.por ? `<div class="lb-why">${esc(p.por)}</div>` : ''}
      ${conRes ? `<div class="lb-res">${chip}${p.descanso ? `<span class="lb-sc">Descanso ${esc(p.descanso)}</span>` : ''}${p.final ? `<span class="lb-sc">Final ${esc(p.final)}</span>` : ''}</div>` : ''}
    </div>`;
  }
  function grafico(h) {
    if (h.length < 2) return '';
    let s = 0; const pts = [0, ...h.map(p => (s += p.ok ? p.cuota - 1 : -1))];
    const W = 700, H = 120, P = 8, mn = Math.min(0, ...pts), mx = Math.max(0, ...pts), rg = (mx - mn) || 1;
    const x = i => P + i * (W - 2 * P) / (pts.length - 1), y = v => H - P - (v - mn) * (H - 2 * P) / rg;
    const d = pts.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
    const fin = pts[pts.length - 1], col = fin >= 0 ? '#5fdc84' : '#ff6b70';
    return `<div class="lb-chart"><h4>Ganancia acumulada (unidades) · ${h.length} jugadas</h4>
      <svg viewBox="0 0 ${W} ${H}" width="100%" height="120" preserveAspectRatio="none">
        <line x1="${P}" x2="${W - P}" y1="${y(0)}" y2="${y(0)}" stroke="rgba(255,255,255,.18)" stroke-dasharray="4 4"/>
        <path d="${d}L${x(pts.length - 1)},${y(0)}L${x(0)},${y(0)}Z" fill="${col}" opacity=".12"/>
        <path d="${d}" fill="none" stroke="${col}" stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg></div>`;
  }
  function porTipo(h) {
    const t = {};
    h.forEach(p => { const k = tipo(p.id); const o = t[k] = t[k] || { n: 0, ok: 0, u: 0 }; o.n++; if (p.ok) o.ok++; o.u += p.ok ? p.cuota - 1 : -1 });
    const filas = Object.entries(t).sort((a, b) => b[1].u - a[1].u);
    if (!filas.length) return '<div class="lb-empty"><b>Sin datos aún</b>Cuando se califiquen las primeras jugadas, aquí verás qué tipo de mercado rinde más.</div>';
    return `<div class="lb-chart"><table class="lb-tbl"><tr><th>Mercado</th><th style="text-align:right">Jugadas</th><th style="text-align:right">Acierto</th><th style="text-align:right">Ganancia</th></tr>
      ${filas.map(([k, o]) => `<tr><td>${TIPOS[k]}</td><td class="n">${o.n}</td><td class="n">${Math.round(100 * o.ok / o.n)}%</td><td class="n ${o.u >= 0 ? 'lb-g' : 'lb-r'}"><b>${firmado(o.u)} u</b></td></tr>`).join('')}</table></div>`;
  }
  function pintar(L, cont) {
    const h = (L.hist || []).filter(p => p.ok === true || p.ok === false);
    const ok = h.filter(p => p.ok).length, ko = h.length - ok;
    const gan = h.reduce((s, p) => s + (p.ok ? p.cuota - 1 : -1), 0);
    const cuo = h.length ? h.reduce((s, p) => s + p.cuota, 0) / h.length : 0;
    const roi = h.length ? 100 * gan / h.length : 0;
    const pend = (L.pendientes || []).slice().sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '') || String(a.hora).localeCompare(String(b.hora)));
    const hist = (L.hist || []).slice().reverse();
    const pan = {
      hoy: pend.length ? pend.map(p => tarjeta(p, false)).join('') : '<div class="lb-empty"><b>Sin jugadas por jugar</b>Las jugadas del día aparecen después del análisis de las 6:17.</div>',
      hist: hist.length ? hist.map(p => tarjeta(p, true)).join('') : '<div class="lb-empty"><b>Todavía no hay resultados</b>Cada jugada se califica sola cuando termina su partido.</div>',
      merc: porTipo(h)
    };
    cont.innerHTML = `
      <div class="lb-kpis">
        <div class="lb-k lb-hi"><b class="${gan >= 0 ? 'lb-g' : 'lb-r'}">${firmado(gan)} u</b><em class="lb-kl">Ganancia simulada<br>(${firmado(roi)}% por jugada)</em></div>
        <div class="lb-k"><b>${h.length ? Math.round(100 * ok / h.length) : 0}%</b><em class="lb-kl">Acierto<br>${h.length} jugadas</em></div>
        <div class="lb-k"><b><span class="lb-g">${ok}</span> / <span class="lb-r">${ko}</span></b><em class="lb-kl">Acertadas /<br>falladas</em></div>
        <div class="lb-k"><b class="lb-l">${cuo ? num(cuo) : '—'}</b><em class="lb-kl">Cuota<br>promedio</em></div>
      </div>
      ${grafico(h)}
      <p class="lb-note">Con cuotas altas el % de acierto engaña: lo que manda es la ganancia. Acertar 30% con cuota 4,00 gana dinero. Para juzgar el método hacen falta unas 100 jugadas.</p>
      <div class="lb-tabs">
        <button class="lb-tab on" data-t="hoy">Por jugar<small>${pend.length}</small></button>
        <button class="lb-tab" data-t="hist">Historial<small>${hist.length}</small></button>
        <button class="lb-tab" data-t="merc">Por mercado</button>
      </div>
      <div id="labP">${pan.hoy}</div>
      <div class="lb-foot">Cuotas justas del modelo (sin margen de casa) · Actualizado ${esc(L.actualizado || '—')}</div>`;
    cont.querySelectorAll('.lb-tab').forEach(b => b.onclick = () => {
      cont.querySelectorAll('.lb-tab').forEach(x => x.classList.toggle('on', x === b));
      cont.querySelector('#labP').innerHTML = pan[b.dataset.t];
    });
  }
  async function cargar(cont) {
    cont.innerHTML = '<div class="lb-empty"><b>Cargando…</b></div>';
    try { pintar(await datos(), cont) }
    catch (e) {
      cont.innerHTML = e.message === 'actualizando'
        ? '<div class="lb-empty"><b>Actualizando</b>Vuelve a abrirlo en unos minutos.</div>'
        : '<div class="lb-empty"><b>Aún no hay datos</b>Las primeras jugadas aparecen después del análisis de las 6:17.</div>';
    }
  }
  function abrirPanel() {
    if (!(window.SMAuth && SMAuth.esAdmin())) return;
    let ov = document.getElementById('labOv');
    if (!ov) { ov = document.createElement('div'); ov.id = 'labOv'; document.body.appendChild(ov) }
    ov.innerHTML = `<div class="lb-top"><button class="lb-back" id="labX" aria-label="Volver">←</button>
        <div><div class="lb-tt">Laboratorio <i>cuotas altas</i></div><div class="lb-sub">1er tiempo · 2do tiempo · medio tiempo/final · descanso</div></div>
        <span class="lb-priv">🔒 Solo tú</span></div>
      <div class="lb-w" id="labC"></div>`;
    ov.hidden = false; document.body.style.overflow = 'hidden';
    ov.querySelector('#labX').onclick = () => { ov.hidden = true; document.body.style.overflow = '' };
    cargar(ov.querySelector('#labC'));
  }
  function boton() {
    const adm = window.SMAuth && SMAuth.esAdmin();
    let b = document.getElementById('labBtn');
    if (!adm) { if (b) b.remove(); return }
    if (!document.getElementById('labCss')) { const s = document.createElement('style'); s.id = 'labCss'; s.textContent = css; document.head.appendChild(s) }
    if (b) return;
    const um = document.getElementById('um'); if (!um) return;
    b = document.createElement('button'); b.id = 'labBtn'; b.type = 'button'; b.innerHTML = '🧪 Laboratorio de cuotas altas';
    b.onclick = abrirPanel;
    const salir = document.getElementById('uo'); salir ? um.insertBefore(b, salir) : um.appendChild(b);
  }
  function iniciar() { if (window.SMAuth) { SMAuth.onChange(boton); boton() } else setTimeout(iniciar, 400) }
  iniciar(); setInterval(boton, 3000);
})();
