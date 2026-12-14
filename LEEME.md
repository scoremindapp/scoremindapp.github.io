# ScoreMind: análisis deportivo con IA (gratis)

Todos los días busca en internet los partidos del día, sus lesionados, forma, récord y cuotas, le pide a la IA (Gemini, nivel gratuito) que escriba el análisis y lo publica en tu app.

## Archivos
- `robot.py` → el robot que busca y analiza.
- `.github/workflows/diario.yml` → busca los partidos y hace las predicciones (08:17 y 13:17 de Chile). Las predicciones de un partido no se cambian una vez hechas.
- `.github/workflows/vivo.yml` → cada 15 minutos: marcadores, ✓/✗ de cada predicción y comentario de la IA en vivo.
- `historial.json` → récord de aciertos de la IA día a día.
- `index.html` → la app (estilo 365).
- `data.json` → los partidos del día (el robot lo reescribe cada día).

## Puesta en marcha (una sola vez, ~15 minutos)

1. **Cuenta de GitHub:** créala gratis en github.com.
2. **Repositorio:** botón "New" → nombre `scoremind` → marca **Public** → "Create repository".
3. **Subir archivos:** "uploading an existing file" → arrastra TODO el contenido de esta carpeta (incluida la carpeta `.github`) → "Commit changes".
   - Si la carpeta `.github` no se sube (a veces se oculta): "Add file" → "Create new file" → en el nombre escribe `.github/workflows/diario.yml` → pega el contenido de ese archivo → "Commit".
4. **Clave gratis de la IA:** entra a aistudio.google.com con tu cuenta de Google → "Get API key" → "Create API key" → cópiala.
5. **Guardar la clave en GitHub (secreta):** en tu repositorio → Settings → Secrets and variables → Actions → "New repository secret" → Name: `GEMINI_API_KEY` → pega la clave → "Add secret".
6. **Publicar la app:** Settings → Pages → Source: "Deploy from a branch" → Branch: `main`, carpeta `/ (root)` → Save.
7. **Primera prueba:** pestaña "Actions" → si pide, actívalas → "Analisis diario" → "Run workflow". Tarda unos minutos.
8. **Tu app:** `https://TU-USUARIO.github.io/scoremind/`

## Qué verás en la app
- **En vivo:** la app se actualiza sola cada 45 segundos mientras hay partidos. Pestaña "En vivo" con los partidos en juego.
- **Predicciones en vivo:** dentro de cada partido en juego: quién gana desde el minuto actual, próximo gol, goles al final, proyección de corners y amarillas, y el comentario de la IA.
- **✓ y ✗:** cada predicción de antes del partido se marca apenas se puede confirmar.
- **Récord de la IA:** arriba, el % de aciertos de los últimos 30 días.

## Ajustes
- **Agregar o quitar ligas:** edita las listas `LIGAS` (ESPN), `LIGAS_MLBAPI` (béisbol de invierno, Japón y México, API oficial de MLB) y `LIGAS_TSDB` (EuroLiga, ACB, Argentina) en `robot.py`.
- **Cambiar el modelo de IA** (si Google cambia el gratuito): Settings → Secrets and variables → Actions → pestaña Variables → `GEMINI_MODEL` con el nombre nuevo.
- **Comentarios en vivo por día:** variable `MAX_VIVO` (por defecto 12) para no pasarte de la cuota gratis.
- **Si sale error 429** en Actions: se acabó la cuota gratis del día; el robot igual publica los datos, solo que menos análisis escritos.

Las probabilidades son estimaciones, no certezas.

## Cuentas de usuario (Firebase, gratis)
Mientras `firebase-config.js` tenga `null`, la app funciona en modo demostración (cuentas guardadas solo en ese teléfono).
1. Entra a console.firebase.google.com con tu cuenta de Google → "Crear proyecto" → nombre `scoremind`.
2. Authentication → Comenzar → activa **Correo electrónico/contraseña** y **Google**.
3. Authentication → Configuración → Dominios autorizados → agrega `TU-USUARIO.github.io`.
4. Firestore Database → Crear base de datos → modo producción → en "Reglas" pega (el usuario no puede darse VIP a sí mismo):
```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /usuarios/{uid} {
      allow read: if request.auth != null && request.auth.uid == uid;
      allow create: if request.auth != null && request.auth.uid == uid
        && !request.resource.data.keys().hasAny(['vip_hasta', 'plan', 'ultimo_pago']);
      allow update: if request.auth != null && request.auth.uid == uid
        && !request.resource.data.diff(resource.data).affectedKeys().hasAny(['vip_hasta', 'plan', 'ultimo_pago']);
    }
  }
}
```
5. Configuración del proyecto (engranaje) → "Tus apps" → ícono web `</>` → registra la app → copia el objeto `firebaseConfig` y pégalo en `firebase-config.js` en lugar de `null`.

## VIP y pagos automáticos (como Netflix)
Flujo: el usuario toca "Suscribirme" → paga con tarjeta en Mercado Pago → Mercado Pago avisa al servidor de pagos →
el servidor verifica el pago con Mercado Pago → activa el VIP en Firebase → la app lo desbloquea al instante.
El cobro se repite solo cada semana o mes; si el usuario cancela, el VIP vence al final del período pagado.

1. **Clave del contenido VIP:** en GitHub → Settings → Secrets → Actions → nuevo secreto `VIP_KEY` (te la paso por el chat; nunca la pongas en un archivo del repositorio).
2. **Firebase, cuenta de servicio:** Configuración del proyecto → Cuentas de servicio → "Generar nueva clave privada". Del archivo que baja necesitas `client_email` y `private_key`.
3. **Mercado Pago:** cuenta de vendedor → mercadopago.cl/developers → "Tus integraciones" → crear aplicación → Credenciales de producción → copia el **Access Token**.
4. **Servidor de pagos (Cloudflare, gratis):** dash.cloudflare.com → Workers → Create → "Hello World" → Edit code → borra todo y pega `servidor-pagos/worker.js` → Deploy.
   En Settings → Variables and Secrets agrega: `FIREBASE_PROJECT_ID`, `FB_SA_EMAIL`, `FB_SA_KEY`, `MP_ACCESS_TOKEN`, `VIP_KEY`, `ADMIN_EMAIL`, `APP_URL`, `PRECIO_SEMANAL`, `PRECIO_MENSUAL`, `MONEDA`.
5. **Aviso de pagos:** en Mercado Pago → tu aplicación → Webhooks → URL `https://TU-WORKER.workers.dev/webhook/mp` → marca "Planes y suscripciones" → Guardar.
6. **App:** en `firebase-config.js` pon en `SM_PAGOS.servidor` la dirección del Worker y en `admin` tu correo.
7. **PayPal (opcional):** crea 2 planes de suscripción en PayPal, pon `clientId` y los ids de plan en `SM_PAGOS.paypal`, y en el Worker `PAYPAL_CLIENT_ID`, `PAYPAL_SECRET`; webhook de PayPal → `https://TU-WORKER.workers.dev/webhook/paypal` con los eventos BILLING.SUBSCRIPTION.ACTIVATED y PAYMENT.SALE.COMPLETED.
8. **Binance (opcional, manual):** pon tu Pay ID en `SM_PAGOS.binance.payId`; cuando alguien te pague, actívalo desde el panel de administrador (toca tu inicial arriba a la derecha).

## Pagos en USDT automáticos (sin papeles, sin banco)
El usuario elige un plan → la app le da un monto único (ej. 8,34 USDT) y tu dirección con QR → paga desde Binance o
cualquier billetera → el servidor revisa la blockchain de TRON cada minuto → al ver el pago activa el VIP solo.
1. **Billetera:** instala Trust Wallet (no pide documentos) o usa Binance → copia tu dirección de **USDT en red TRC20 (TRON)** (empieza con T).
2. **Servidor (Cloudflare):** agrega las variables `USDT_TRC20` (tu dirección), `PRECIO_USDT_SEMANAL` (ej 3), `PRECIO_USDT_MENSUAL` (ej 8).
   En Settings → Triggers → Cron Triggers agrega `*/1 * * * *` (revisa pagos cada minuto).
3. **App:** en `firebase-config.js` deja `usdt.activo: true` y ajusta los precios que se muestran.
4. Si alguien paga un monto distinto o después de que venza la orden, actívalo a mano desde el panel de administrador.
