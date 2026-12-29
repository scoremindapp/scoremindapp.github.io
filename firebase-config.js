// Configuración de Firebase (cuentas de usuario de ScoreMind).
// Mientras esté en null, la app funciona en "modo demostración" (las cuentas solo se guardan en ese teléfono).
// Cuando crees tu proyecto en Firebase, reemplaza null por el objeto que te da Firebase, por ejemplo:
// window.FIREBASE_CONFIG = {
//   apiKey: "AIza...",
//   authDomain: "scoremind-xxxx.firebaseapp.com",
//   projectId: "scoremind-xxxx",
//   appId: "1:123:web:abc"
// };
window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyCegX4-FdLpYO62eQKF3VgbBMvWC8ZFbEU",
  authDomain: "scoremind-e9525.firebaseapp.com",
  projectId: "scoremind-e9525",
  storageBucket: "scoremind-e9525.firebasestorage.app",
  messagingSenderId: "468278126143",
  appId: "1:468278126143:web:11a989f65f3bc08e9d7a8a"
};

// Pagos y VIP. Mientras "servidor" esté en null, la página VIP funciona en modo demostración.
window.SM_PAGOS = {
  servidor: "https://scoremind-pagos.sebastianyustiz9.workers.dev",  // servidor de pagos en Cloudflare
  precios: { semanal: "US$5", mensual: "US$10" },
  moneda: "",
  admin: "asyteocompanyyustiz@gmail.com",                    // tu correo: verás el panel para activar VIP a mano
  paypal: { clientId: null, planSemanal: null, planMensual: null },  // opcional
  usdt: { activo: true, precios: { semanal: "5 USDT", mensual: "10 USDT" } },  // pagos automáticos en USDT (TRC20)
  nowpayments: { activo: false },  // apagado hasta que NOWPayments responda sobre tarjeta (28 dic 2026); poner true para volver a mostrarlo
  telegram: { activo: true },  // pago con tarjeta vía Telegram Stars (bot @ScoreMindVIPbot, conectado el 29 dic 2026); false para ocultar el botón
  binance: { payId: null },       // opcional: tu Binance Pay ID (activación manual)
  contacto: null                  // correo o WhatsApp donde te mandan el comprobante de Binance
};
