// Cuentas de usuario de ScoreMind: entrar, crear cuenta, Google, recuperar contraseña y equipos favoritos.
(function () {
  const $ = id => document.getElementById(id);
  const cfg = window.FIREBASE_CONFIG;
  const st = { user: null, favs: new Set(), demo: !cfg };
  const cbs = [];
  let modo = 'in', auth = null, db = null, fb = null;
  const PAG = window.SM_PAGOS || {};
  st.vipHasta = null;
  let desuscribir = null;
  const esVip = () => !!(st.vipHasta && st.vipHasta > new Date());
  window.SMAuth = { st, onChange: f => cbs.push(f), toggleFav, logout, esVip, suscribir, clave, adminActivar, vipDemo, criptoOrden, criptoEstado, criptoConfirmar, npOrden, api: (r, m, c) => llamar(r, m, c),
    esAdmin: () => !!(st.user && PAG.admin && st.user.email && st.user.email.toLowerCase() == String(PAG.admin).toLowerCase()) };
  async function idToken() { return auth && auth.currentUser ? auth.currentUser.getIdToken() : null }
  async function llamar(ruta, metodo, cuerpo) {
    if (!PAG.servidor) throw new Error('Los pagos se activan cuando conectes el servidor de pagos.');
    const r = await fetch(PAG.servidor.replace(/\/$/, '') + ruta, { method: metodo, headers: { Authorization: 'Bearer ' + await idToken(), 'Content-Type': 'application/json' }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Algo falló, intenta de nuevo.');
    return j;
  }
  async function suscribir(plan) { const j = await llamar('/suscribir', 'POST', { plan }); location.href = j.url }
  async function clave() { try { if (!esVip() || st.demo) return null; return (await llamar('/clave', 'GET')).clave } catch (e) { return null } }
  async function adminActivar(email, plan) { return llamar('/admin/activar', 'POST', { email, plan }) }
  async function criptoOrden(plan) {
    if (st.demo && !PAG.servidor) return { orden: 'demo', monto: plan == 'semanal' ? 3.27 : 8.41, direccion: 'TU-DIRECCION-USDT-TRC20 (demostración)', red: 'TRC20 (TRON)', expira: Date.now() + 3600e3, demo: true };
    return llamar('/cripto/orden', 'POST', { plan });
  }
  async function npOrden(plan) { return llamar('/np/orden', 'POST', { plan }) }
  async function criptoEstado(id) { return llamar('/cripto/estado?orden=' + encodeURIComponent(id), 'GET') }
  async function criptoConfirmar(orden, txid) { return llamar('/cripto/confirmar', 'POST', { orden, txid }) }
  function vipDemo(dias) { if (!st.demo || !st.user) return; st.vipHasta = dias ? new Date(Date.now() + dias * 864e5) : null;
    try { const us = D.users(); if (us[st.user.email]) { us[st.user.email].vip = st.vipHasta ? st.vipHasta.toISOString() : null; D.save(us) } } catch (e) {} emit() }
  const emit = () => cbs.forEach(f => { try { f() } catch (e) {} });
  const msg = (t, ok) => { const m = $('am'); m.textContent = t || ''; m.className = 'am' + (ok ? ' ok' : '') };

  const ERR = {
    'auth/invalid-email': 'El correo no es válido.',
    'auth/missing-password': 'Escribe tu contraseña.',
    'auth/weak-password': 'La contraseña debe tener al menos 6 caracteres.',
    'auth/email-already-in-use': 'Ya existe una cuenta con ese correo. Toca "Entrar".',
    'auth/invalid-credential': 'Correo o contraseña incorrectos.',
    'auth/wrong-password': 'Correo o contraseña incorrectos.',
    'auth/user-not-found': 'No hay una cuenta con ese correo. Toca "Crear cuenta".',
    'auth/too-many-requests': 'Demasiados intentos. Espera un momento.',
    'auth/network-request-failed': 'Sin conexión a internet.',
    'auth/popup-closed-by-user': 'Cerraste la ventana de Google antes de terminar.',
    'auth/unauthorized-domain': 'Falta autorizar este sitio en Firebase (Authentication → Configuración → Dominios autorizados).'
  };
  const err = e => msg(ERR[e && e.code] || (e && e.message) || 'Algo falló, intenta de nuevo.');

  function pintar() {
    const u = st.user;
    $('auth').hidden = !!u;
    document.body.classList.toggle('bloq', !u);
    $('uc').hidden = !u;
    if (u) {
      $('uc').textContent = (u.nombre || u.email || '?').trim()[0].toUpperCase();
      $('umn').textContent = u.nombre || '';
      $('ume').textContent = u.email || '';
    } else { $('um').hidden = true }
    $('ademo').hidden = !st.demo;
    emit();
  }

  function setModo(m) {
    modo = m;
    for (const b of document.querySelectorAll('#seg button')) b.setAttribute('aria-pressed', b.dataset.m == m);
    $('fn').hidden = m != 'up';
    $('as').textContent = m == 'up' ? 'Crear cuenta' : 'Entrar';
    $('ap').autocomplete = m == 'up' ? 'new-password' : 'current-password';
    msg('');
  }

  // ---------- Modo demostración (sin Firebase): cuentas guardadas solo en este teléfono ----------
  const D = {
    users() { try { return JSON.parse(localStorage.getItem('sm-demo-users')) || {} } catch (e) { return {} } },
    save(u) { try { localStorage.setItem('sm-demo-users', JSON.stringify(u)) } catch (e) {} },
    sesion(e) { try { e ? localStorage.setItem('sm-demo-sesion', e) : localStorage.removeItem('sm-demo-sesion') } catch (x) {} },
    actual() { try { return localStorage.getItem('sm-demo-sesion') } catch (e) { return null } },
    entrar(email) { const u = D.users()[email]; st.user = { uid: email, nombre: u.nombre, email }; st.favs = new Set(u.favs || []); st.vipHasta = u.vip ? new Date(u.vip) : null; D.sesion(email); pintar() }
  };

  async function enviar(e) {
    e.preventDefault();
    const email = $('ae').value.trim().toLowerCase(), pass = $('ap').value, nombre = $('an').value.trim();
    if (modo == 'up' && !nombre) return msg('Escribe tu nombre.');
    if (pass.length < 6) return msg('La contraseña debe tener al menos 6 caracteres.');
    $('as').disabled = true;
    try {
      if (st.demo) {
        const us = D.users();
        if (modo == 'up') { if (us[email]) return msg('Ya existe una cuenta con ese correo. Toca "Entrar".'); us[email] = { nombre, pass, favs: [] }; D.save(us) }
        else if (!us[email] || us[email].pass !== pass) return msg('Correo o contraseña incorrectos.');
        D.entrar(email);
      } else if (modo == 'up') {
        const c = await auth.createUserWithEmailAndPassword(email, pass);
        await c.user.updateProfile({ displayName: nombre });
        await db.collection('usuarios').doc(c.user.uid).set({ nombre, email, creado: fb.firestore.FieldValue.serverTimestamp(), favoritos: [] }, { merge: true });
        st.user = { uid: c.user.uid, nombre, email }; pintar();
      } else {
        await auth.signInWithEmailAndPassword(email, pass);
      }
    } catch (x) { err(x) } finally { $('as').disabled = false }
  }

  async function google() {
    if (st.demo) return msg('El botón de Google funciona cuando conectes Firebase. Por ahora usa correo y contraseña.');
    const p = new fb.auth.GoogleAuthProvider();
    try { await auth.signInWithPopup(p) }
    catch (x) { if (x && (x.code == 'auth/popup-blocked' || x.code == 'auth/operation-not-supported-in-this-environment')) auth.signInWithRedirect(p); else err(x) }
  }

  async function recuperar() {
    const email = $('ae').value.trim();
    if (!email) return msg('Escribe tu correo arriba y vuelve a tocar "¿Olvidaste tu contraseña?".');
    if (st.demo) return msg('En modo demostración no se envían correos.');
    try { await auth.sendPasswordResetEmail(email); msg('Te enviamos un correo para crear una contraseña nueva.', true) } catch (x) { err(x) }
  }

  async function toggleFav(eq) {
    if (!st.user || !eq) return;
    const tiene = st.favs.has(eq);
    tiene ? st.favs.delete(eq) : st.favs.add(eq);
    emit();
    try {
      if (st.demo) { const us = D.users(); if (us[st.user.email]) { us[st.user.email].favs = [...st.favs]; D.save(us) } }
      else await db.collection('usuarios').doc(st.user.uid).set({ favoritos: tiene ? fb.firestore.FieldValue.arrayRemove(eq) : fb.firestore.FieldValue.arrayUnion(eq) }, { merge: true });
    } catch (x) { tiene ? st.favs.add(eq) : st.favs.delete(eq); emit() }
  }

  async function logout() {
    $('um').hidden = true;
    if (st.demo) { D.sesion(null); st.user = null; st.favs = new Set(); st.vipHasta = null; pintar() }
    else await auth.signOut();
  }

  function cargar(src) { return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s) }) }

  async function iniciar() {
    $('seg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setModo(b.dataset.m) });
    $('af').addEventListener('submit', enviar);
    $('ag').addEventListener('click', google);
    $('ar').addEventListener('click', recuperar);
    $('uc').addEventListener('click', () => { $('um').hidden = !$('um').hidden });
    $('uo').addEventListener('click', logout);
    document.addEventListener('click', e => { if (!e.target.closest('#um,#uc')) $('um').hidden = true });
    setModo('in');
    if (st.demo) { const e = D.actual(); if (e && D.users()[e]) D.entrar(e); else pintar(); return }
    try {
      const V = 'https://www.gstatic.com/firebasejs/10.12.2/';
      await cargar(V + 'firebase-app-compat.js');
      await Promise.all([cargar(V + 'firebase-auth-compat.js'), cargar(V + 'firebase-firestore-compat.js')]);
      fb = window.firebase; fb.initializeApp(cfg); auth = fb.auth(); db = fb.firestore();
      auth.onAuthStateChanged(async u => {
        if (u) {
          st.user = { uid: u.uid, nombre: u.displayName || (u.email || '').split('@')[0], email: u.email };
          try {
            const d = await db.collection('usuarios').doc(u.uid).get();
            st.favs = new Set((d.exists && d.data().favoritos) || []);
            if (!d.exists) await db.collection('usuarios').doc(u.uid).set({ nombre: st.user.nombre, email: u.email, creado: fb.firestore.FieldValue.serverTimestamp(), favoritos: [] });
          } catch (x) { st.favs = new Set() }
          if (desuscribir) desuscribir();
          desuscribir = db.collection('usuarios').doc(u.uid).onSnapshot(d => {
            const v = d.exists && d.data().vip_hasta; const antes = esVip();
            st.vipHasta = v && v.toDate ? v.toDate() : null;
            if (antes != esVip()) emit();
          }, () => {});
        } else { st.user = null; st.favs = new Set(); st.vipHasta = null; if (desuscribir) { desuscribir(); desuscribir = null } }
        pintar();
      });
    } catch (x) {
      st.demo = true; msg('No se pudo conectar con el sistema de cuentas. Funcionando en modo demostración.');
      pintar();
    }
  }
  document.readyState == 'loading' ? document.addEventListener('DOMContentLoaded', iniciar) : iniciar();
})();
