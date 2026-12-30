// Laboratorio privado de cuotas altas: solo existe en la cuenta de administrador (sin clave, pedido de Sebastián).
(function () {
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const css = `
#labBtn{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;margin-top:10px;background:linear-gradient(135deg,#acce42,#d4f06a);color:#0a1200;border:0;border-radius:12px;padding:11px 14px;font:800 14px Inter,system-ui,sans-serif;cursor:pointer;box-shadow:0 6px 20px rgba(172,206,66,.25)}
#labOv{position:fixed;inset:0;z-index:9999;overflow:auto;color:#eaf1ff;font-family:Inter,system-ui,sans-serif;-webkit-font-smoothing:antialiased;
  background:radial-gradient(1000px 520px at 90% -8%,rgba(172,206,66,.17),transparent 60%),radial-gradient(800px 600px at -15% 105%,rgba(56,120,255,.16),transparent 60%),linear-gradient(175deg,#0c1a36,#050b17 55%,#04080f)}
#labOv *{box-sizing:border-box}
#labOv .lb-top{position:sticky;top:0;z-index:3;display:flex;align-items:center;gap:12px;padding:12px 16px;background:rgba(6,12,26,.78);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border-bottom:1px solid rgba(255,255,255,.06)}
#labOv .lb-back{width:38px;height:38px;flex:0 0 38px;border-radius:12px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.04);color:#fff;font-size:18px;cursor:pointer;display:grid;place-items:center}
#labOv .lb-ico{width:40px;height:40px;flex:0 0 40px;border-radius:12px;display:grid;place-items:center;font-size:20px;background:linear-gradient(135deg,#acce42,#6f9a1c);box-shadow:0 6px 18px rgba(172,206,66,.3)}
#labOv .lb-tt{font:italic 800 23px/1 'Barlow Condensed',Inter,sans-serif;letter-spacing:.3px;text-transform:uppercase}
#labOv .lb-tt i{color:#acce42;font-style:inherit}
#labOv .lb-sub{font-size:11px;color:#8ea3c9;margin-top:4px;letter-spacing:.3px}
#labOv .lb-priv{margin-left:auto;font-size:10.5px;font-weight:800;letter-spacing:.4px;color:#acce42;background:rgba(172,206,66,.08);border:1px solid rgba(172,206,66,.35);border-radius:20px;padding:5px 10px;white-space:nowrap}
#labOv .lb-w{max-width:720px;margin:0 auto;padding:16px 14px 80px}
#labOv .lb-hero{position:relative;overflow:hidden;border-radius:22px;padding:18px 18px 12px;background:linear-gradient(150deg,rgba(26,46,88,.95),rgba(10,20,42,.96));border:1px solid rgba(172,206,66,.28);box-shadow:0 18px 40px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.06)}
#labOv .lb-hero:after{content:"";position:absolute;right:-60px;top:-60px;width:200px;height:200px;border-radius:50%;background:radial-gradient(circle,rgba(172,206,66,.22),transparent 70%)}
#labOv .lb-hl{font-size:11px;font-weight:800;letter-spacing:1px;text-transform:uppercase;color:#8ea3c9}
#labOv .lb-big{font:italic 800 46px/1 'Barlow Condensed',Inter,sans-serif;margin:6px 0 2px}
#labOv .lb-roi{font-size:12.5px;color:#a9b9d8}
#labOv .lb-spark{display:block;width:100%;height:70px;margin-top:8px}
#labOv .lb-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:10px}
#labOv .lb-st{background:rgba(12,24,50,.85);border:1px solid rgba(255,255,255,.07);border-radius:16px;padding:12px}
#labOv .lb-st b{display:block;font:italic 800 26px/1 'Barlow Condensed',Inter,sans-serif}
#labOv .lb-st em{display:block;font-style:normal;margin-top:5px;font-size:11px;color:#8ea3c9;line-height:1.3}
#labOv .lb-g{color:#5fdc84}#labOv .lb-r{color:#ff6b70}#labOv .lb-l{color:#acce42}
#labOv .lb-note{display:flex;gap:10px;align-items:flex-start;font-size:12px;color:#a9b9d8;line-height:1.45;margin:12px 0 0;padding:11px 12px;border-radius:14px;background:rgba(172,206,66,.06);border:1px solid rgba(172,206,66,.16)}
#labOv .lb-seg{position:sticky;top:64px;z-index:2;display:flex;gap:4px;margin:18px 0 14px;padding:4px;border-radius:16px;background:rgba(10,20,42,.92);border:1px solid rgba(255,255,255,.07);backdrop-filter:blur(10px)}
#labOv .lb-tab{flex:1;border:0;background:transparent;color:#a9b9d8;border-radius:12px;padding:9px 6px;font:800 12px Inter,sans-serif;letter-spacing:.4px;text-transform:uppercase;cursor:pointer;transition:background .2s,color .2s}
#labOv .lb-tab.on{background:linear-gradient(135deg,#acce42,#d4f06a);color:#0a1200;box-shadow:0 4px 14px rgba(172,206,66,.3)}
#labOv .lb-tab small{display:inline-block;min-width:18px;margin-left:5px;padding:1px 5px;border-radius:10px;background:rgba(0,0,0,.18);font-size:10.5px}
#labOv .lb-day{display:flex;align-items:center;gap:10px;margin:16px 2px 10px;font-size:11.5px;font-weight:800;letter-spacing:1px;text-transform:uppercase;color:#8ea3c9}
#labOv .lb-day:after{content:"";flex:1;height:1px;background:rgba(255,255,255,.08)}
#labOv .lb-card{position:relative;border-radius:20px;padding:14px 14px 13px;margin-bottom:12px;overflow:hidden;background:linear-gradient(160deg,rgba(20,37,74,.96),rgba(9,18,38,.97));border:1px solid rgba(255,255,255,.07);box-shadow:0 10px 26px rgba(0,0,0,.28);animation:lbIn .35s ease both}
@keyframes lbIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
#labOv .lb-card.ok{border-color:rgba(47,191,91,.45)}#labOv .lb-card.ko{border-color:rgba(229,72,77,.4)}#labOv .lb-card.nu{opacity:.75}
#labOv .lb-row{display:flex;align-items:center;justify-content:space-between;gap:8px}
#labOv .lb-type{font-size:10px;font-weight:800;letter-spacing:.5px;text-transform:uppercase;border-radius:8px;padding:4px 8px;white-space:nowrap}
#labOv .t-1T{background:rgba(95,196,255,.14);color:#7fd0ff}#labOv .t-2T{background:rgba(168,130,255,.16);color:#c3a8ff}
#labOv .t-HTFT{background:rgba(172,206,66,.15);color:#c6ec5a}#labOv .t-HT{background:rgba(255,186,73,.15);color:#ffc768}
#labOv .t-AMBOS{background:rgba(255,120,160,.15);color:#ff9cbc}#labOv .t-OTRO{background:rgba(60,220,200,.14);color:#6fe8d6}
#labOv .lb-when{font-size:11.5px;color:#8ea3c9;text-align:right}
#labOv .lb-when b{color:#eaf1ff;font-weight:700}
#labOv .lb-mt{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px;margin:13px 0 12px}
#labOv .lb-tm{display:flex;flex-direction:column;align-items:center;gap:6px;min-width:0;text-align:center;font-weight:700;font-size:13px;line-height:1.2}
#labOv .lb-tm span{max-width:100%;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
#labOv .lb-lg{width:46px;height:46px;border-radius:50%;background:#fff;display:grid;place-items:center;box-shadow:0 0 0 3px rgba(172,206,66,.5),0 6px 16px rgba(0,0,0,.35)}
#labOv .lb-lg img{width:34px;height:34px;object-fit:contain}
#labOv .lb-vs{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;font:italic 800 12px 'Barlow Condensed',sans-serif;color:#acce42;border:1.5px solid rgba(172,206,66,.5);background:rgba(5,11,23,.6)}
#labOv .lb-mk{display:flex;align-items:center;justify-content:space-between;gap:12px;border-radius:16px;padding:12px 12px 12px 14px;background:linear-gradient(135deg,rgba(172,206,66,.10),rgba(172,206,66,.03));border:1px solid rgba(172,206,66,.25)}
#labOv .lb-mk b{font-size:15px;line-height:1.3}
#labOv .lb-q{flex:0 0 auto;min-width:72px;text-align:center;background:linear-gradient(135deg,#acce42,#d4f06a);color:#0a1200;border-radius:14px;padding:7px 10px 6px;font:italic 800 26px/1 'Barlow Condensed',sans-serif;box-shadow:0 6px 16px rgba(172,206,66,.28)}
#labOv .lb-q small{display:block;font:800 8.5px Inter,sans-serif;letter-spacing:.7px;text-transform:uppercase;opacity:.7;margin-top:3px}
#labOv .lb-pr{display:grid;grid-template-columns:44px 1fr 46px;gap:7px 10px;align-items:center;margin-top:12px;font-size:11.5px;color:#a9b9d8}
#labOv .lb-pr b{color:#eaf1ff;text-align:right;font-variant-numeric:tabular-nums}
#labOv .lb-bar{height:8px;border-radius:6px;background:rgba(255,255,255,.07);overflow:hidden}
#labOv .lb-bar i{display:block;height:100%;border-radius:6px;background:linear-gradient(90deg,#7fa324,#c6ec5a)}
#labOv .lb-bar.ia i{background:linear-gradient(90deg,#2f7fd0,#5fc4ff)}
#labOv .lb-why{margin-top:12px;padding:10px 12px;border-radius:12px;background:rgba(255,255,255,.035);border-left:3px solid #acce42;font-size:12.8px;line-height:1.5;color:#d3ddf2}
#labOv .lb-why b{display:block;font-size:10.5px;letter-spacing:.7px;text-transform:uppercase;color:#acce42;margin-bottom:3px}
#labOv .lb-res{display:flex;align-items:center;gap:7px;flex-wrap:wrap;margin-top:11px;font-size:12px;color:#a9b9d8}
#labOv .lb-chip{font-weight:800;border-radius:20px;padding:4px 10px;font-size:11.5px}
#labOv .lb-chip.ok{background:rgba(47,191,91,.16);color:#5fdc84}#labOv .lb-chip.ko{background:rgba(229,72,77,.16);color:#ff6b70}#labOv .lb-chip.nu{background:rgba(140,160,200,.14);color:#a9b9d8}
#labOv .lb-sc{background:rgba(255,255,255,.06);border-radius:8px;padding:4px 8px;font-variant-numeric:tabular-nums}
#labOv .lb-box{background:rgba(10,20,42,.85);border:1px solid rgba(255,255,255,.07);border-radius:18px;padding:6px 12px}
#labOv .lb-tbl{width:100%;border-collapse:collapse;font-size:13px}
#labOv .lb-tbl th{text-align:left;font-size:10.5px;color:#8ea3c9;font-weight:800;text-transform:uppercase;letter-spacing:.6px;padding:10px 4px}
#labOv .lb-tbl td{padding:11px 4px;border-top:1px solid rgba(255,255,255,.06)}
#labOv .lb-tbl .n{text-align:right;font-variant-numeric:tabular-nums}
#labOv .lb-empty{text-align:center;padding:34px 18px;color:#8ea3c9;font-size:13.5px;line-height:1.5;background:rgba(10,20,42,.6);border:1px dashed rgba(172,206,66,.25);border-radius:20px}
#labOv .lb-empty .e{font-size:34px;margin-bottom:6px}
#labOv .lb-empty b{display:block;font:italic 800 21px 'Barlow Condensed',sans-serif;color:#eaf1ff;margin-bottom:4px;text-transform:uppercase}
#labOv .lb-foot{margin-top:22px;font-size:11px;color:#62759c;text-align:center;line-height:1.5}`;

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
  function logo(src) {
    return `<div class="lb-lg">${src ? `<img src="${esc(src)}" alt="" loading="lazy" onerror="this.remove()">` : ''}</div>`;
  }
  function tarjeta(p, conRes, i) {
    const [h, a] = String(p.partido || '').split(' vs ');
    const lg = p.logo || {};
    const t = tipo(p.id);
    const est = !conRes ? '' : p.ok === true ? 'ok' : p.ok === false ? 'ko' : 'nu';
    const chip = !conRes ? '' : p.ok === true ? `<span class="lb-chip ok">✓ Acertada · ${firmado(p.cuota - 1)} u</span>` : p.ok === false ? '<span class="lb-chip ko">✗ Fallada · −1 u</span>' : `<span class="lb-chip nu">Anulada${p.nota ? ' · ' + esc(p.nota) : ''}</span>`;
    const pm = Math.max(2, Math.min(100, +p.prob || 0)), pi = p.prob_ia != null ? Math.max(2, Math.min(100, +p.prob_ia)) : null;
    return `<div class="lb-card ${est}" style="animation-delay:${Math.min(i || 0, 8) * 40}ms">
      <div class="lb-row"><span class="lb-type t-${t}">${TIPOS[t]}</span><span class="lb-when"><b>${esc(p.hora || '')} hrs</b> · ${esc(p.liga || '')}</span></div>
      <div class="lb-mt"><div class="lb-tm">${logo(lg.h)}<span>${esc(h || '')}</span></div><div class="lb-vs">VS</div><div class="lb-tm">${logo(lg.a)}<span>${esc(a || '')}</span></div></div>
      <div class="lb-mk"><b>${esc(p.mercado)}</b><div class="lb-q">${num(p.cuota)}<small>cuota justa</small></div></div>
      <div class="lb-pr"><span>Modelo</span><div class="lb-bar"><i style="width:${pm}%"></i></div><b>${num(p.prob, 1)}%</b>
        ${pi != null ? `<span>IA</span><div class="lb-bar ia"><i style="width:${pi}%"></i></div><b>${num(p.prob_ia, 1)}%</b>` : ''}</div>
      ${p.por ? `<div class="lb-why"><b>Por qué</b>${esc(p.por)}</div>` : ''}
      ${conRes ? `<div class="lb-res">${chip}${p.descanso ? `<span class="lb-sc">Descanso ${esc(p.descanso)}</span>` : ''}${p.final ? `<span class="lb-sc">Final ${esc(p.final)}</span>` : ''}</div>` : ''}
    </div>`;
  }
  function porDia(lista, conRes) {
    const hoy = new Date(); const iso = d => d.toISOString().slice(0, 10);
    const off = new Date(hoy.getTime() - hoy.getTimezoneOffset() * 60000);
    const hs = iso(off), ay = iso(new Date(off.getTime() - 864e5));
    let out = '', ult = null, i = 0;
    for (const p of lista) {
      if (p.fecha !== ult) { ult = p.fecha; out += `<div class="lb-day">${p.fecha === hs ? 'Hoy' : p.fecha === ay ? 'Ayer' : esc(fecha(p.fecha))}</div>` }
      out += tarjeta(p, conRes, i++);
    }
    return out;
  }
  function spark(h) {
    let s = 0; const pts = [0, ...h.map(p => (s += p.ok ? p.cuota - 1 : -1))];
    if (pts.length < 3) return '';
    const W = 600, H = 70, P = 4, mn = Math.min(0, ...pts), mx = Math.max(0, ...pts), rg = (mx - mn) || 1;
    const x = i => P + i * (W - 2 * P) / (pts.length - 1), y = v => H - P - (v - mn) * (H - 2 * P) / rg;
    const d = pts.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
    const col = pts[pts.length - 1] >= 0 ? '#5fdc84' : '#ff6b70';
    return `<svg class="lb-spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><defs><linearGradient id="lbG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".35"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs>
      <line x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}" stroke="rgba(255,255,255,.15)" stroke-dasharray="4 5"/>
      <path d="${d}L${x(pts.length - 1)},${H}L${x(0)},${H}Z" fill="url(#lbG)"/><path d="${d}" fill="none" stroke="${col}" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
  }
  function porTipo(h) {
    const t = {};
    h.forEach(p => { const k = tipo(p.id); const o = t[k] = t[k] || { n: 0, ok: 0, u: 0 }; o.n++; if (p.ok) o.ok++; o.u += p.ok ? p.cuota - 1 : -1 });
    const filas = Object.entries(t).sort((a, b) => b[1].u - a[1].u);
    if (!filas.length) return '<div class="lb-empty"><div class="e">📊</div><b>Sin datos aún</b>Cuando se califiquen las primeras jugadas, aquí verás qué tipo de mercado rinde más.</div>';
    return `<div class="lb-box"><table class="lb-tbl"><tr><th>Mercado</th><th class="n">Jugadas</th><th class="n">Acierto</th><th class="n">Ganancia</th></tr>
      ${filas.map(([k, o]) => `<tr><td><span class="lb-type t-${k}">${TIPOS[k]}</span></td><td class="n">${o.n}</td><td class="n">${Math.round(100 * o.ok / o.n)}%</td><td class="n ${o.u >= 0 ? 'lb-g' : 'lb-r'}"><b>${firmado(o.u)} u</b></td></tr>`).join('')}</table></div>`;
  }
  function pintar(L, cont) {
    const h = (L.hist || []).filter(p => p.ok === true || p.ok === false);
    const ok = h.filter(p => p.ok).length, ko = h.length - ok;
    const gan = h.reduce((s, p) => s + (p.ok ? p.cuota - 1 : -1), 0);
    const cuo = h.length ? h.reduce((s, p) => s + p.cuota, 0) / h.length : 0;
    const roi = h.length ? 100 * gan / h.length : 0;
    const pend = (L.pendientes || []).slice().sort((a, b) => (a.fecha || '').localeCompare(b.fecha || '') || String(a.hora).localeCompare(String(b.hora)));
    const hist = (L.hist || []).slice().sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '') || String(a.hora).localeCompare(String(b.hora)));
    const pan = {
      hoy: pend.length ? porDia(pend, false) : '<div class="lb-empty"><div class="e">⏳</div><b>Sin jugadas por jugar</b>Las jugadas del día aparecen después del análisis de las 6:17.</div>',
      hist: hist.length ? porDia(hist, true) : '<div class="lb-empty"><div class="e">🗂️</div><b>Todavía no hay resultados</b>Cada jugada se califica sola cuando termina su partido.</div>',
      merc: porTipo(h)
    };
    cont.innerHTML = `
      <div class="lb-hero"><div class="lb-hl">Ganancia simulada</div>
        <div class="lb-big ${gan >= 0 ? 'lb-g' : 'lb-r'}">${firmado(gan)} u</div>
        <div class="lb-roi">${h.length ? `${firmado(roi)}% por jugada · apostando 1 unidad a cada una` : 'Se calcula cuando terminen los primeros partidos'}</div>
        ${spark(h)}</div>
      <div class="lb-stats">
        <div class="lb-st"><b>${h.length ? Math.round(100 * ok / h.length) : 0}%</b><em>acierto</em></div>
        <div class="lb-st"><b><span class="lb-g">${ok}</span><span style="opacity:.4"> / </span><span class="lb-r">${ko}</span></b><em>acertadas / falladas</em></div>
        <div class="lb-st"><b class="lb-l">${cuo ? num(cuo) : '—'}</b><em>cuota promedio</em></div>
      </div>
      <div class="lb-note"><span>💡</span><span>Con cuotas altas el % engaña: manda la ganancia. Acertar 30% con cuota 4,00 gana dinero. El método se juzga después de unas 100 jugadas (${h.length}/100).</span></div>
      <div class="lb-seg">
        <button class="lb-tab on" data-t="hoy">Por jugar<small>${pend.length}</small></button>
        <button class="lb-tab" data-t="hist">Historial<small>${hist.length}</small></button>
        <button class="lb-tab" data-t="merc">Mercados</button>
      </div>
      <div id="labP">${pan.hoy}</div>
      <div class="lb-foot">Cuotas justas del modelo, sin margen de casa<br>Actualizado ${esc(L.actualizado || '—')}</div>`;
    cont.querySelectorAll('.lb-tab').forEach(b => b.onclick = () => {
      cont.querySelectorAll('.lb-tab').forEach(x => x.classList.toggle('on', x === b));
      cont.querySelector('#labP').innerHTML = pan[b.dataset.t];
    });
  }
  async function cargar(cont) {
    cont.innerHTML = '<div class="lb-empty"><div class="e">🧪</div><b>Cargando…</b></div>';
    try { pintar(await datos(), cont) }
    catch (e) {
      cont.innerHTML = e.message === 'actualizando'
        ? '<div class="lb-empty"><div class="e">🔄</div><b>Actualizando</b>Vuelve a abrirlo en unos minutos.</div>'
        : '<div class="lb-empty"><div class="e">⏳</div><b>Aún no hay datos</b>Las primeras jugadas aparecen después del análisis de las 6:17.</div>';
    }
  }
  function abrirPanel() {
    if (!(window.SMAuth && SMAuth.esAdmin())) return;
    let ov = document.getElementById('labOv');
    if (!ov) { ov = document.createElement('div'); ov.id = 'labOv'; document.body.appendChild(ov) }
    ov.innerHTML = `<div class="lb-top"><button class="lb-back" id="labX" aria-label="Volver">←</button>
        <div class="lb-ico">🧪</div><div><div class="lb-tt">Labora<i>torio</i></div><div class="lb-sub">Cuotas altas · antes del partido</div></div>
        <span class="lb-priv">🔒 SOLO TÚ</span></div>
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
