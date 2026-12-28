// ScoreMind · crecer: invita a un amigo (el amigo gana VIP; quien invita gana VIP una sola vez) y contador de visitas por origen.
// No usa cookies ni guarda datos personales: solo cuenta cuántas visitas llegan desde cada lugar.
(function () {
  const SRV = ((window.SM_PAGOS || {}).servidor || 'https://scoremind-pagos.sebastianyustiz9.workers.dev').replace(/\/$/, '');
  const q = new URLSearchParams(location.search);
  const ls = {
    get: k => { try { return localStorage.getItem(k) } catch (e) { return null } },
    set: (k, v) => { try { localStorage.setItem(k, v) } catch (e) {} },
  };

  // 1) Guarda el código de quien invitó (?ref=...)
  const ref = (q.get('ref') || '').replace(/[^A-Za-z0-9]/g, '');
  if (ref && !ls.get('sm-ref-ok')) ls.set('sm-ref', ref);

  // 2) Cuenta la visita una vez por sesión, según de dónde viene
  function origen() {
    const s = (q.get('src') || '').toLowerCase();
    if (s) return s;
    if (ref) return 'invitacion';
    if (matchMedia('(display-mode: standalone)').matches) return 'app';
    const r = document.referrer ? new URL(document.referrer).hostname : '';
    if (!r || r === location.hostname) return 'directo';
    for (const [k, v] of [['google', 'google'], ['facebook', 'facebook'], ['fb.', 'facebook'], ['instagram', 'instagram'],
      ['t.me', 'telegram'], ['telegram', 'telegram'], ['whatsapp', 'whatsapp'], ['wa.me', 'whatsapp'], ['tiktok', 'tiktok'],
      ['twitter', 'x'], ['x.com', 'x'], ['t.co', 'x'], ['bing', 'bing'], ['youtube', 'youtube']]) if (r.includes(k)) return v;
    return 'otro';
  }
  try {
    if (SRV && !sessionStorage.getItem('sm-v')) {
      sessionStorage.setItem('sm-v', '1');
      fetch(SRV + '/v?s=' + encodeURIComponent(origen()), { keepalive: true }).catch(() => {});
    }
  } catch (e) {}

  if (!document.getElementById('rec')) return; // lo demás es solo para la app principal

  // 3) Aviso corto
  function aviso(t) {
    const d = document.createElement('div');
    d.textContent = t;
    d.style.cssText = 'position:fixed;left:50%;bottom:84px;transform:translateX(-50%);background:#3cc8ff;color:#04102e;font-weight:700;padding:12px 16px;border-radius:12px;z-index:9999;max-width:90vw;text-align:center;box-shadow:0 6px 24px rgba(0,0,0,.35)';
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 6000);
  }

  // 4) Cuando la persona invitada crea su cuenta, se cobra el regalo
  let cobrando = false;
  async function cobrar(intento = 0) {
    const A = window.SMAuth;
    const r = ls.get('sm-ref');
    if (!A || !A.api || !A.st.user || A.st.demo || !r || ls.get('sm-ref-ok') || cobrando) return;
    if (r === A.st.user.uid) { ls.set('sm-ref-ok', '1'); return }
    cobrando = true;
    try {
      const j = await A.api('/referido', 'POST', { ref: r });
      ls.set('sm-ref-ok', '1');
      if (j && j.ok) aviso('🎁 ¡Ganaste ' + j.dias + ' días de VIP gratis por venir invitado!');
    } catch (e) {
      const m = String(e.message || '');
      if (/crea tu cuenta/i.test(m) && intento < 3) { cobrando = false; setTimeout(() => cobrar(intento + 1), 3000); return }
      ls.set('sm-ref-ok', '1');
    }
    cobrando = false;
  }

  // 5) Tarjeta "Invita a un amigo"
  const caja = document.createElement('div');
  caja.className = 'wrap';
  caja.innerHTML = '<div id="smInv" style="margin:10px 0;padding:12px 14px;border-radius:14px;background:linear-gradient(135deg,#0b3f9e,#04102e);color:#fff;display:flex;gap:12px;align-items:center;flex-wrap:wrap">' +
    '<div style="flex:1 1 200px"><b style="font-size:16px">🎁 Invita a un amigo y ganan los dos</b><br><span id="smInvT" style="color:#c9d8f5;font-size:13.5px">Tu amigo gana 3 días de VIP gratis al crear su cuenta con tu link, y tú ganas 3 días con tu primer amigo invitado.</span></div>' +
    '<button id="smInvB" style="background:#3cc8ff;color:#04102e;border:0;border-radius:10px;padding:10px 14px;font-weight:800">Compartir mi link</button></div>';
  const rec = document.getElementById('rec');
  (rec.closest('.wrap') || rec.parentNode).insertAdjacentElement('afterend', caja);

  async function pintar() {
    const A = window.SMAuth, b = document.getElementById('smInvB'), t = document.getElementById('smInvT');
    if (!A || !A.st.user) { b.textContent = 'Crear cuenta e invitar'; return }
    b.textContent = 'Compartir mi link';
    if (A.api && !A.st.demo) try {
      const j = await A.api('/referidos', 'GET');
      if (j.premiado) t.textContent = 'Ya ganaste tus ' + j.dias + ' días por invitar' + (j.referidos ? ' (llevas ' + j.referidos + (j.referidos == 1 ? ' amigo' : ' amigos') + ')' : '') + '. Sigue compartiendo: cada amigo nuevo recibe ' + j.dias + ' días de VIP gratis.';
    } catch (e) {}
  }
  document.getElementById('smInvB').addEventListener('click', async () => {
    const A = window.SMAuth;
    if (!A || !A.st.user) { const a = document.getElementById('auth'); if (a) { document.documentElement.classList.remove('ses'); a.hidden = false; a.style.display = ''; a.scrollIntoView({ behavior: 'smooth' }) } return }
    const link = 'https://scoremindapp.github.io/?ref=' + A.st.user.uid;
    const texto = '⚽🏀 Mira ScoreMind: pronósticos deportivos con IA, con todos sus aciertos y fallos a la vista. Si creas tu cuenta con mi link, te regalan 3 días de VIP gratis:';
    try {
      if (navigator.share) { await navigator.share({ title: 'ScoreMind', text: texto, url: link }); return }
    } catch (e) { if (e && e.name === 'AbortError') return }
    try { await navigator.clipboard.writeText(texto + ' ' + link); aviso('Link copiado. Pégalo en WhatsApp o donde quieras.') }
    catch (e) { prompt('Copia tu link:', link) }
  });

  function alCambiar() { pintar(); cobrar() }
  if (window.SMAuth) { window.SMAuth.onChange(alCambiar); alCambiar() }
  else window.addEventListener('load', () => { if (window.SMAuth) { window.SMAuth.onChange(alCambiar); alCambiar() } });
})();
