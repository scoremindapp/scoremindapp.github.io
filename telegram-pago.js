// ScoreMind · Pago con tarjeta a través de Telegram (Telegram Stars).
// Agrega el botón "Pagar con tarjeta (Telegram)" debajo de cada plan VIP. Al tocarlo, el servidor de pagos
// entrega un link al bot de ScoreMind unido a la cuenta; la persona paga con Stars (tarjeta, Google Pay o Apple Pay)
// y el servidor activa el VIP solo. Se enciende con SM_PAGOS.telegram.activo = true en firebase-config.js.
(() => {
  const $ = id => document.getElementById(id);
  const cfg = () => ((window.SM_PAGOS || {}).telegram || {});

  function boton(plan) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'tgp'; b.dataset.tgplan = plan;
    b.innerHTML = '💳 Pagar con tarjeta <small>vía Telegram · se activa solo</small>';
    b.addEventListener('click', () => abrir(b));
    return b;
  }

  async function abrir(b) {
    const m = $('vipm');
    const msg = (t, ok) => { if (m) { m.className = 'am' + (ok ? ' ok' : ''); m.textContent = t; } };
    if (!window.SMAuth || !SMAuth.st || !SMAuth.st.user) return msg('Primero entra a tu cuenta para pagar.');
    const t = b.innerHTML; b.disabled = true; b.textContent = 'Abriendo Telegram…';
    try {
      const r = await SMAuth.api('/tg/link', 'POST');
      msg('Se abrió Telegram: elige tu plan y paga. Cuando termines, vuelve aquí: tu VIP se activa solo.', true);
      location.href = r.url;
    } catch (x) { msg(x.message || 'No se pudo abrir Telegram. Intenta de nuevo.'); }
    finally { setTimeout(() => { b.disabled = false; b.innerHTML = t; }, 1500); }
  }

  function pintar() {
    if (!cfg().activo) { document.querySelectorAll('.tgp,.tgn').forEach(e => e.remove()); return; }
    for (const [id, plan] of [['pps', 'semanal'], ['ppm', 'mensual']]) {
      const pp = $(id); if (!pp || pp.querySelector('.tgp')) continue;
      pp.appendChild(boton(plan));
    }
    const pl = document.querySelector('#vipP .planes');
    if (pl && !document.querySelector('.tgn')) {
      const n = document.createElement('p'); n.className = 'tgn';
      n.textContent = 'Con tarjeta pagas en Telegram con Stars (tarjeta, Google Pay o Apple Pay). Mensual: se renueva solo y lo cancelas cuando quieras. Semanal: pago único de 7 días.';
      pl.after(n);
    }
  }

  const css = document.createElement('style');
  css.textContent = `.tgp{display:block;width:100%;margin-top:8px;padding:10px 12px;border-radius:12px;border:1px solid rgba(63,163,185,.55);background:rgba(42,171,238,.14);color:#e9f6ff;font:700 14px Inter,system-ui,sans-serif;cursor:pointer;line-height:1.25}
.tgp small{display:block;font-weight:500;font-size:11.5px;color:#9fd3ef;margin-top:2px}.tgp:disabled{opacity:.6}
.tgn{margin:8px 0 0;font-size:12.5px;color:var(--mut,#93a4c3);text-align:center}`;
  document.head.appendChild(css);

  let t = null;
  const tick = () => { clearTimeout(t); t = setTimeout(pintar, 150); };
  const ini = () => { new MutationObserver(tick).observe(document.body, { childList: true, subtree: true }); tick(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ini); else ini();
})();
