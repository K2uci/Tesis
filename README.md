# La Markesina — Portal de gestión de pedidos y ventas

Aplicación web para la gestión de pedidos, inventario, facturación y cobros de **La Markesina**, una MIPYME mayorista de La Habana (Cuba). Es la implementación de la tesis *«Sistema de gestión de ventas para la MIPYME La Markesina»* e incluye un portal para que los clientes consulten el catálogo y hagan sus pedidos.

## Qué incluye

- **Personal de la empresa:** panel de resumen, clientes, catálogo (categorías y productos con precio en CUP y USD), proveedores, almacenes e inventario (existencias, entradas, salidas, ajustes, lotes y vencimientos, alertas de bajo inventario), recepción de mercancías, cotizaciones, pedidos, preparación/despacho/entrega, facturas en PDF, pagos y cuentas por cobrar, reportes exportables a PDF y Excel, y auditoría de operaciones.
- **Portal de clientes:** catálogo con precios, creación y seguimiento de pedidos, cancelación de pedidos pendientes y descarga de facturas.
- **Usuarios y permisos:** cuatro roles base (Administrador, Gestor de ventas, Almacén, Cliente) con permisos editables.
- **Reglas de negocio:** reserva de mercancía al confirmar un pedido, descuento de inventario al despachar, facturación en CUP o USD con tipo de cambio, pagos parciales y en cualquier moneda, motivo obligatorio al cancelar o anular.

## Tecnologías

Next.js 16 · React 19 · JavaScript (Node.js 22) · PostgreSQL 16 · Prisma 6 · Docker / Docker Compose · Apache 2.4 (opcional, como proxy inverso).

## Inicio rápido con Docker

Requisitos: [Docker](https://www.docker.com/) con Docker Compose.

```bash
git clone https://github.com/K2uci/Tesis.git
cd Tesis
cp .env.example .env          # en Windows: copy .env.example .env
```

Edite `.env` y cambie como mínimo `POSTGRES_PASSWORD` y `SESSION_SECRET`. Para el primer acceso elija una de estas opciones:

- Defina `ADMIN_CLAVE` (mínimo 8 caracteres): se creará el administrador `ADMIN_USUARIO` si la base está vacía.
- O ponga `SEED_DATOS_EJEMPLO=true` para cargar datos de demostración (ver más abajo).

Luego:

```bash
docker compose up -d --build
```

La aplicación queda en **http://localhost:3000**. Al arrancar, el contenedor espera a la base de datos, sincroniza el esquema, crea los roles base (y el administrador, si corresponde) y levanta el servidor.

### Servicios

| Servicio | Descripción | Puerto (host) |
|---|---|---|
| `db` | PostgreSQL 16 con volumen persistente `markesina_datos` | `127.0.0.1:5433` (solo local) |
| `app` | Aplicación Next.js | `3000` |
| `apache` | Apache 2.4 como proxy inverso (perfil opcional) | `8080` |

Con Apache delante de la aplicación:

```bash
docker compose --profile apache up -d --build     # http://localhost:8080
```

Comandos útiles:

```bash
docker compose logs -f app        # ver registros
docker compose down               # detener (los datos se conservan)
docker compose down -v            # detener y BORRAR la base de datos
```

### Variables de entorno (`.env`)

| Variable | Descripción | Por defecto |
|---|---|---|
| `POSTGRES_USER`, `POSTGRES_DB` | Usuario y nombre de la base de datos | `markesina` |
| `POSTGRES_PASSWORD` | Contraseña de la base de datos (**obligatoria**) | — |
| `DB_PUERTO` | Puerto local de PostgreSQL | `5433` |
| `APP_PUERTO` | Puerto de la aplicación | `3000` |
| `SESSION_SECRET` | Secreto para firmar sesiones, mínimo 32 caracteres (**obligatorio**) | — |
| `SESSION_HORAS` | Duración de la sesión | `8` |
| `COOKIE_SECURE` | `true` si el sitio se sirve solo por HTTPS | `false` |
| `ADMIN_USUARIO`, `ADMIN_CLAVE` | Administrador inicial si no hay usuarios | `admin` / vacío |
| `SEED_DATOS_EJEMPLO` | Carga datos de demostración al arrancar | `false` |

### Datos de demostración

Con `SEED_DATOS_EJEMPLO=true` se cargan productos, clientes, proveedores, almacenes y estos usuarios:

| Usuario | Contraseña | Rol |
|---|---|---|
| `admin` | `Admin2026*` | Administrador |
| `gestor` | `Gestor2026*` | Gestor de ventas |
| `almacen` | `Almacen2026*` | Almacén |
| `cliente` | `Cliente2026*` | Cliente (portal en `/portal`) |

Son credenciales públicas de prueba: **no las use en un entorno real**. Si ya existe un administrador (por ejemplo, creado con `ADMIN_CLAVE`), la carga de demostración no sobrescribe su contraseña.

## Puesta en producción

- Use contraseñas y un `SESSION_SECRET` propios y aleatorios; no active `SEED_DATOS_EJEMPLO`.
- Sirva el sitio por **HTTPS** (por ejemplo, terminando TLS en Apache con `mod_ssl` u otro proxy) y ponga `COOKIE_SECURE=true`.
- No exponga el puerto de PostgreSQL fuera del servidor.
- Respaldo de la base de datos:

  ```bash
  docker compose exec -T db pg_dump -U markesina -d markesina > respaldo.sql
  ```

- Al actualizar el código: `docker compose up -d --build`. El esquema se sincroniza en cada arranque con `prisma db push`, que se niega a aplicar cambios que puedan destruir datos.

## Desarrollo sin contenedor para la aplicación

Requiere Node.js 20 o superior.

```bash
cp .env.example .env              # ajuste DATABASE_URL (misma contraseña que POSTGRES_PASSWORD)
docker compose up -d db           # solo la base de datos
npm install
npx prisma db push                # crea las tablas
npm run db:seed                   # opcional: datos de demostración
npm run dev                       # http://localhost:3000
```

## Pruebas

```bash
npm test                          # pruebas unitarias de las reglas de negocio (13)
```

La prueba de flujo completo recorre el sistema real con los cuatro roles (pedido, reserva, despacho, factura, pagos, portal, reportes y permisos). Necesita la aplicación en marcha con los datos de demostración y **modifica datos**, así que no debe ejecutarse sobre datos reales:

```bash
node tests/flujo.mjs http://localhost:3000
```

Sobre una instalación nueva con Docker (con y sin Apache delante) obtuvo 62 comprobaciones correctas de 62.

## Estructura del proyecto

```
Dockerfile, docker-compose.yml, docker/    Contenedores, arranque y proxy Apache
prisma/                                    Esquema de datos, inicialización y datos de demostración
src/app/                                   Páginas (personal y portal) y punto de entrada de la API
src/componentes/                           Componentes React
src/controladores/                         Rutas de la API y sus permisos
src/servicios/                             Reglas de negocio por módulo
src/lib/                                   Sesión, enrutador, cálculos, permisos
src/estilos/                               Estilos CSS (nomenclatura BEM)
tests/                                     Pruebas unitarias y de flujo completo
```

La arquitectura es cliente-servidor en tres capas: la interfaz React llama a la API; los controladores verifican sesión y permisos y delegan en los servicios; los servicios aplican las reglas de negocio dentro de transacciones y acceden a PostgreSQL mediante Prisma.

## Seguridad

Contraseñas con bcrypt; sesión firmada (JWT) en cookie `httpOnly` y `SameSite=Lax`; comprobación de `Origin` en operaciones de escritura; permisos verificados en el servidor en cada ruta; validación de entradas con Zod; consultas parametrizadas; bloqueo temporal tras 5 intentos de acceso fallidos; cabeceras de seguridad (CSP, `X-Frame-Options`, `nosniff`); registro de auditoría de todas las operaciones de escritura. El contenedor de la aplicación se ejecuta con un usuario sin privilegios.

## Limitaciones conocidas

- Las imágenes de producto se registran como enlaces (no hay subida de archivos).
- No hay notificaciones por correo ni recuperación de contraseña por correo: un administrador restablece contraseñas.
- Los pagos se registran a mano; no hay integración con pasarelas de pago.
- El bloqueo por intentos fallidos se guarda en memoria, por lo que con varias instancias de la aplicación no se comparte.
