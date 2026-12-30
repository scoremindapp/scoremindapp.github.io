// Laboratorio privado de cuotas altas: solo aparece en la cuenta de administrador.
// Los datos (lab.json) vienen cifrados; se abren con la clave LAB_KEY que el administrador escribe una vez.
(function () {
  const K = 'sm_lab_clave';
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const css = `
#labBtn{margin-top:8px;background:#acce42;color:#0a1200;border:0;border-radius:10px;padding:9px 12px;font-weight:800;cursor:pointer}
#labOv{position:fixed;inset:0;z-index:9999;background:#050b17;color:#eaf1ff;overflow:auto;font-family:inherit}
#labOv .lw{max-width:760px;margin:0 auto;padding:16px 14px 60px}
#labOv h2{font-size:20px;margin:6px 0 2px}#labOv h3{font-size:16px;margin:22px 0 8px;color:#acce42}
#labOv .mut{color:#9fb2d6;font-size:13px}
#labOv .x{float:right;background:none;border:1px solid #2a3b5e;color:#fff;border-radius:10px;padding:6px 12px;cursor:pointer}
#labOv .kp{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
#labOv .kp div{flex:1 1 140px;background:#0d1b38;border:1px solid #1f3460;border-radius:12px;padding:10px 12px}
#labOv .kp b{display:block;font-size:22px}#labOv .kp span{font-size:12px;color:#9fb2d6}
#labOv .pk{background:#0b1730;border:1px solid #1f3460;border-radius:12px;padding:11px 12px;margin:8px 0}
#labOv .pk .m{font-weight:800;font-size:15px;margin:3px 0}
#labOv .pk .c{display:inline-block;background:#acce42;color:#0a1200;border-radius:8px;padding:2px 8px;font-weight:800;margin-right:6px}
#labOv .ok{color:#2fbf5b;font-weight:800}#labOv .ko{color:#e5484d;font-weight:800}#labOv .nu{color:#9fb2d6;font-weight:800}
#labOv input{width:100%;padding:11px;border-radius:10px;border:1px solid #2a3b5e;background:#0b1730;color:#fff;margin:8px 0}
#labOv button.b{background:#acce42;color:#0a1200;border:0;border-radius:10px;padding:10px 14px;font-weight:800;cursor:pointer}`;

  function b64(s) { const b = atob(s); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u }
  async function abrir(clave) {
    const r = await fetch('lab.json?v=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error('Todavía no hay datos del Laboratorio: aparecen después del análisis de las 6:17.');
    const caja = await r.json();
    const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(clave));
    const k = await crypto.subtle.importKey('raw', h, 'AES-GCM', false, ['decrypt']);
    let t;
    try { t = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(caja.iv) }, k, b64(caja.ct)) }
    catch (e) { throw new Error('La clave no es correcta.') }
    return JSON.parse(new TextDecoder().decode(t));
  }
  const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
  function tarjeta(p, conRes) {
    let r = '';
    if (conRes) r = p.ok === true ? '<span class="ok">✓ Acertada</span>' : p.ok === false ? '<span class="ko">✗ Fallada</span>' : `<span class="nu">Anulada${p.nota ? ' · ' + esc(p.nota) : ''}</span>`;
    const res = conRes && p.final ? ` · Descanso ${esc(p.descanso || '?')} · Final ${esc(p.final)}` : '';
    return `<div class="pk"><div class="mut">${esc(p.fecha)} · ${esc(p.hora || '')} · ${esc(p.liga || '')}</div>
      <div><b>${esc(p.partido)}</b></div><div class="m">${esc(p.mercado)}</div>
      <div><span class="c">${Number(p.cuota).toFixed(2).replace('.', ',')}</span><span class="mut">Modelo ${esc(p.prob)}%${p.prob_ia != null ? ' · IA ' + esc(p.prob_ia) + '%' : ''}</span></div>
      ${p.por ? `<div class="mut" style="margin-top:5px">${esc(p.por)}</div>` : ''}
      ${r ? `<div style="margin-top:6px">${r}${res}</div>` : ''}</div>`;
  }
  function pintarDatos(L, cont) {
    const h = (L.hist || []).filter(p => p.ok === true || p.ok === false);
    const ok = h.filter(p => p.ok).length, ko = h.length - ok;
    const gan = h.reduce((s, p) => s + (p.ok ? p.cuota - 1 : -1), 0);
    const cuo = h.length ? h.reduce((s, p) => s + p.cuota, 0) / h.length : 0;
    const roi = h.length ? 100 * gan / h.length : 0;
    const f = n => (n >= 0 ? '+' : '') + n.toFixed(2).replace('.', ',');
    const pend = (L.pendientes || []).slice().sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
    const hist = (L.hist || []).slice().reverse();
    cont.innerHTML = `
      <div class="kp"><div><b>${ok} / ${ko}</b><span>aciertos / fallos</span></div>
        <div><b>${pct(ok, h.length)}%</b><span>de acierto (${h.length} jugadas)</span></div>
        <div><b style="color:${gan >= 0 ? '#2fbf5b' : '#e5484d'}">${f(gan)} u</b><span>ganancia simulada, 1 unidad por jugada (${f(roi)}%)</span></div>
        <div><b>${cuo ? cuo.toFixed(2).replace('.', ',') : '—'}</b><span>cuota promedio</span></div></div>
      <p class="mut">Con cuotas altas el % de acierto engaña: lo que importa es la ganancia. Para saber si el método sirve hacen falta unas 100 jugadas. Las cuotas son justas del modelo (sin margen de casa).</p>
      <h3>Jugadas por jugar (${pend.length})</h3>${pend.map(p => tarjeta(p, false)).join('') || '<p class="mut">No hay jugadas pendientes. Las de hoy aparecen después del análisis de las 6:17.</p>'}
      <h3>Historial</h3>${hist.map(p => tarjeta(p, true)).join('') || '<p class="mut">Todavía no hay jugadas calificadas.</p>'}
      <p class="mut">Actualizado: ${esc(L.actualizado || '—')}</p>`;
  }
  function pedirClave(cont, msg) {
    cont.innerHTML = `<p>${msg ? `<span class="ko">${esc(msg)}</span><br>` : ''}Escribe la clave del Laboratorio (la misma que guardaste en GitHub como <b>LAB_KEY</b>). Se guarda solo en este teléfono.</p>
      <input id="labK" type="password" autocomplete="off" placeholder="Clave del Laboratorio"><button class="b" id="labG">Abrir</button>`;
    cont.querySelector('#labG').onclick = () => { const v = cont.querySelector('#labK').value.trim(); if (!v) return; try { localStorage.setItem(K, v) } catch (e) { } cargar(cont, v) };
  }
  async function cargar(cont, clave) {
    cont.innerHTML = '<p class="mut">Cargando…</p>';
    try { pintarDatos(await abrir(clave), cont) }
    catch (e) { if (/clave/.test(e.message)) { try { localStorage.removeItem(K) } catch (x) { } pedirClave(cont, e.message) } else cont.innerHTML = `<p class="mut">${esc(e.message)}</p>` }
  }
  function abrirPanel() {
    if (!(window.SMAuth && SMAuth.esAdmin())) return;
    let ov = document.getElementById('labOv');
    if (!ov) { ov = document.createElement('div'); ov.id = 'labOv'; document.body.appendChild(ov) }
    ov.innerHTML = `<div class="lw"><button class="x" id="labX">Cerrar</button><h2>🧪 Laboratorio de cuotas altas</h2>
      <div class="mut">Solo tú lo ves · 1er tiempo, 2do tiempo, medio tiempo/final y marcador al descanso · antes del partido</div><div id="labC"></div></div>`;
    ov.hidden = false; document.body.style.overflow = 'hidden';
    ov.querySelector('#labX').onclick = () => { ov.hidden = true; document.body.style.overflow = '' };
    const c = ov.querySelector('#labC'); let clave = null; try { clave = localStorage.getItem(K) } catch (e) { }
    clave ? cargar(c, clave) : pedirClave(c);
  }
  function pintar() {
    const adm = window.SMAuth && SMAuth.esAdmin();
    let b = document.getElementById('labBtn');
    if (!adm) { if (b) b.remove(); return }
    if (b) return;
    const um = document.getElementById('um'); if (!um) return;
    if (!document.getElementById('labCss')) { const s = document.createElement('style'); s.id = 'labCss'; s.textContent = css; document.head.appendChild(s) }
    b = document.createElement('button'); b.id = 'labBtn'; b.type = 'button'; b.textContent = '🧪 Laboratorio de cuotas altas';
    b.onclick = abrirPanel;
    const salir = document.getElementById('uo'); salir ? um.insertBefore(b, salir) : um.appendChild(b);
  }
  function iniciar() { if (window.SMAuth) { SMAuth.onChange(pintar); pintar() } else setTimeout(iniciar, 400) }
  iniciar(); setInterval(pintar, 3000);
})();
