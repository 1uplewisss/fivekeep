# FIVEKEEP. — v0.3 Cloud Edition

Evolución de FIVEKEEP v0.2. Conserva la interfaz, temas, navegación móvil, reportes privados, círculo de cinco contactos, registro/login y panel del equipo. La aplicación web y su API se alojan en Cloudflare Workers; los datos se guardan en Cloudflare D1. Las contraseñas se delegan a Supabase Auth para no disminuir la seguridad del hash por los límites de CPU del alojamiento gratuito. El usuario sigue usando su teléfono y contraseña.

## ¿Qué cuesta?
Para pruebas, GitHub, Cloudflare Workers/D1 y Supabase tienen planes gratuitos sujetos a cuotas y disponibilidad. El subdominio workers.dev no requiere comprar un dominio. Twilio real **no es gratis** fuera de su prueba limitada. Por defecto se deshabilita cualquier envío y código OTP. No introduzcas tarjeta ni contrates un plan para seguir estas instrucciones.
- https://developers.cloudflare.com/workers/platform/limits/
- https://developers.cloudflare.com/d1/platform/pricing/
- https://supabase.com/pricing
- https://www.twilio.com/en-us/pricing/messaging

## Publicar sin ejecutar nada en tu PC
No uses GitHub Pages para este paquete: GitHub aloja el código, Cloudflare sirve la web y ejecuta el backend. El navegador se comunica con la API del mismo dominio.

### 1. Crea los servicios en sus planes gratuitos
- GitHub: https://github.com/
- Cloudflare: https://dash.cloudflare.com/
- Supabase: https://supabase.com/dashboard

### 2. Crea la base de datos D1
En Cloudflare abre **Storage & databases > D1** (la ubicación puede cambiar), crea una base llamada `fivekeep`, y copia su Database ID (UUID). Edita `wrangler.jsonc` y reemplaza `00000000-0000-4000-8000-000000000000` por ese UUID. El ID identifica la base, no es una contraseña. Deja el binding como DB. El archivo de migración define las tablas e índices y el límite de cinco contactos.

### 3. Prepara Supabase Auth
Crea un proyecto gratuito. En Authentication > Sign In / Providers, habilita Phone y los registros para una **beta solo de prueba con números de prueba que tengas derecho a usar**. Dependiendo de la configuración, el proveedor puede requerir una compañía de SMS para confirmar el teléfono. Para una prueba gratuita sin SMS, desactiva la confirmación telefónica solo si la interfaz de Supabase lo permite. Si no, no se podrá abrir el registro hasta configurar el proveedor; no simules la confirmación. La confirmación desactivada permite reservar números que no pertenecen al usuario: no es apropiada para lanzamiento público con datos personales reales. Todos los perfiles de FIVEKEEP quedan sin verificar independientemente de esa configuración.
En Connect/API settings, copia el Project URL real (https://….supabase.co) y la **publishable key** o la clave anon legacy. NO copies service_role, secret key ni contraseña de la base.

### 4. Sube el proyecto a GitHub
Crea un repositorio, preferiblemente privado durante las pruebas. Sube todo el contenido de esta carpeta (public/, src/, migrations/, package.json, wrangler.jsonc, etc.) a su raíz. No subas secretos, .env, .dev.vars, bases de datos ni datos personales. Si subes el directorio completo dentro de otra carpeta, define esa ruta como Root directory en Cloudflare.

### 5. Conecta el repositorio a Cloudflare
Abre Workers & Pages > Create application > GitHub. Autoriza el acceso solo al repositorio FIVEKEEP y selecciónalo.
- Nombre de Worker: `fivekeep` (debe coincidir con el name de wrangler.jsonc; si cambias el nombre, cambia ambos).
- Branch: main.
- Build command: vacío (no hay compilación de un framework).
- Deploy command: `npx wrangler d1 migrations apply DB --remote && npx wrangler deploy`
- Root directory: raíz del repo si subiste directamente los archivos.
Cloudflare ejecuta Wrangler en su infraestructura, no en tu computadora. Si el token de compilación no tiene permiso D1 para aplicar migraciones, inicializa D1 desde su consola con el archivo migrations/0001_initial.sql o autoriza un token de compilación de alcance limitado apropiado, y luego usa `npx wrangler deploy`. No actives planes de pago para resolver un permiso.

### 6. Configura variables del Worker
Después de crear el Worker, ve a Settings > Variables and Secrets (**runtime**, no Build variables).
- SUPABASE_URL = la URL del proyecto.
- SUPABASE_PUBLIC_KEY = la publishable key o anon key.
- ENABLE_LIVE_MESSAGING = false (ya es falso en wrangler.jsonc).
Guarda y despliega la versión si el panel lo requiere. Sin las dos primeras variables, registro/login informan que la autenticación está sin configurar en lugar de aceptar cuentas falsas. La app recibe las solicitudes en /api y nunca expone las credenciales del proveedor en el frontend.

### 7. Prueba el enlace
Abre el enlace workers.dev generado por Cloudflare. Ese será el enlace público de la app, no github.io. Prueba con cuentas de test. En teléfonos, Chrome/Safari podrán ofrecer añadir a pantalla de inicio según sus capacidades. Si deseas probar en público, no recolectes información real mientras no haya verificación de propiedad del teléfono y controles completos de seguridad. La PWA requiere conexión para login y SOS; no almacena respuestas privadas en el caché.

## Panel del equipo
El registro normal siempre crea rol user. Una vez que tú hayas creado una cuenta y confirmado en el panel de Supabase cuál es su UUID, abre la consola de D1 y localiza la fila correspondiente:
```sql
SELECT id, name, role FROM users WHERE id = 'UUID_DE_TU_CUENTA_AUTENTICADA';
```
Solo si verificaste que ese UUID es tu propia cuenta, cambia el rol:
```sql
UPDATE users SET role = 'admin' WHERE id = 'UUID_DE_TU_CUENTA_AUTENTICADA';
```
Para un miembro comprobado del equipo usa staff. Nunca concedas roles basándote únicamente en un teléfono aún no verificado. Cambia el rol a user para retirar permisos. El panel se muestra únicamente con esos roles; el backend lo comprueba en cada solicitud. No existe contraseña administrativa incorporada. Supabase gestiona hashes de contraseña y D1 solo la identidad y los datos de aplicación. Antes de operar con datos reales, activa MFA y revisa el modelo de sesión/revocación de acceso con el proveedor.

## SOS y mensajes
En modo beta no se envía absolutamente ningún mensaje ni OTP a Twilio. Se registran solicitudes locales de prueba en D1 y el resultado muestra “No enviado · canal sin configurar”. Cuando hagamos la integración real:
- Asegura que el uso auxiliar de notificaciones personales está permitido, habilita remitentes autorizados por el proveedor y aprueba plantillas de WhatsApp. No es un servicio de despacho de emergencias.
- Configura los secretos TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_VERIFY_SERVICE_SID, TWILIO_SMS_SERVICE_SID, TWILIO_WHATSAPP_SERVICE_SID, TWILIO_WHATSAPP_CONTENT_SID exclusivamente en Variables and Secrets de Cloudflare. La plantilla debe tener variables {{1}} nombre y {{2}} teléfono de devolución de llamada. No actives cargos todavía.
- Verifica números del remitente y los destinatarios en FIVEKEEP y registra consentimiento por canal. Cada contacto puede revocar su permiso en Perfil.
- Solo tras autorización explícita del responsable, pruebas controladas y evaluación de seguridad/cobertura, configura ENABLE_LIVE_MESSAGING=true. Deberás actualizar el valor en wrangler.jsonc para futuras versiones. SMS y WhatsApp pueden generar costos incluso si no son entregados.
- Aceptado/encolado no significa entregado. Esta versión no incluye webhooks de seguimiento. No incluye ubicación exacta en mensajes. Los límites de uso (una alerta cada 30 s y 12 al día) son antispam preliminares y deben revisarse. Siempre existe el enlace para llamar al 911.
- No se debe confiar en un alojamiento gratuito, con cuotas y posible indisponibilidad, para una emergencia real.

## Pruebas
`node --test tests.mjs` usa una simulación local de D1 y Supabase, teléfonos de prueba y ningún proveedor real. Comprueba permisos, registro/login, sesión, contactos, reportes y modo prueba SOS. No valida el runtime desplegado de Cloudflare ni las integraciones externas: debes realizar pruebas tras configurar los servicios.
La base local del demo v0.2 no se importa automáticamente. El mapa sigue siendo un esquema sin cartografía vial real; los casos son ficticios o privados de tu cuenta, no una red pública moderada.

## Referencias oficiales
- GitHub Pages: https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site
- Cloudflare Git deployments: https://developers.cloudflare.com/workers/ci-cd/builds/
- D1 migrations: https://developers.cloudflare.com/d1/reference/migrations/
- Supabase Auth teléfono/contraseña: https://supabase.com/docs/guides/auth/passwords
- Twilio SOS auxiliar y sus limitaciones: https://help.twilio.com/articles/223134327-Can-I-use-Twilio-SMS-messaging-for-emergency-purposes
