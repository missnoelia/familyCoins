# Arquitectura

Descripción de cómo está organizado FamilyCoins.

## Visión general

FamilyCoins es una aplicación web con tres partes:

1. **Frontend:** la interfaz que ve el usuario en el navegador.
2. **Backend:** la API que contiene la lógica y accede a los datos.
3. **Base de datos:** MySQL/MariaDB, donde se guarda toda la información.

```
Navegador (Frontend)  →  API REST (Backend)  →  MySQL/MariaDB
```

El frontend nunca habla directamente con la base de datos: siempre pasa por el
backend. La API es la **única fuente de verdad** de las reglas de negocio: el
frontend no replica cálculos de saldo, rachas, plantas, inventario ni logros y
solo conserva en memoria el estado que recibe del servidor. La sesión se mantiene
con la cookie `HttpOnly` que emite el backend.

## Tecnologías

| Parte | Tecnología |
|---|---|
| Frontend | HTML, CSS y JavaScript |
| Backend | PHP 8.2 (sin frameworks), PDO y sesiones |
| Base de datos | MySQL/MariaDB con `utf8mb4` |
| Control de versiones | Git y GitHub |

## Estructura de carpetas

```
familyCoins/
├── admin/            # Panel de administración
├── api/              # Endpoints JSON de la API
├── config/           # Arranque común y conexión a la base de datos
├── controllers/      # Lógica de las pantallas
├── css/              # Estilos
├── db/               # Esquema SQL y migraciones (db/schema.sql, db/migrations/)
├── js/               # JavaScript del frontend
├── models/           # Acceso a datos y reglas de negocio
├── tests/            # Pruebas de modelos y HTTP
├── app.php           # Aplicación principal
├── index.php         # Entrada del frontend
├── README.md
├── INSTALL.md
├── API.md
├── ARCHITECTURE.md
└── DB_DESIGN.md
```

## Backend

- **api/:** un archivo por endpoint. Valida la entrada y el acceso, llama al
  modelo correspondiente y devuelve JSON con `api_responder()` o `api_error()`.
  Los endpoints no contienen reglas de negocio duplicadas.
- **config/bootstrap.php:** arranque común. Configura la sesión, las cabeceras
  JSON, las validaciones compartidas, las respuestas de error, la zona horaria y
  los helpers de fechas.
- **config/database.php:** clase `Database`. Crea la conexión PDO con MySQL/MariaDB
  y ofrece el helper `esConflictoUnico()` para detectar duplicados.
- **models/:** consultas SQL y reglas de negocio. Cada modelo recibe la conexión
  PDO y encapsula sus tablas y transacciones.
- **controllers/:** lógica de las pantallas de la demo actual. El frontend nuevo
  no debe reutilizar estas reglas: debe consumir la API.
- **tests/:** `models_test.php` (pruebas de modelos y transacciones) y
  `security_smoke.php` (pruebas HTTP contra un servidor local).

Los modelos principales son:

| Modelo | Responsabilidad |
|---|---|
| `User` | Usuarios, registro, login y administración |
| `Couple` | Parejas, aniversario y título de la fecha especial |
| `Predefined` | Eventos predefinidos |
| `Event` | Eventos e impacto en el saldo; orígenes `manual`, `tienda`, `tarea`, `bono`, `planta` y `jardin` |
| `Recharge` | Recargas de coins |
| `Balance` | Saldos individuales y conjunto |
| `Stats` | Estadísticas por periodo |
| `Streak` | Racha compartida, rachas individuales y check-in por persona |
| `Plant` | Dos plantas por pareja (una por miembro), catálogo, crecimiento individual y degradación según el último cuidado de su dueño |
| `Garden` | Catálogo del jardín, inventario compartido y compras que solo paga quien compra |
| `Shop` | Tienda de pareja y tareas confirmadas |
| `Bonus` | Bonos de cumpleaños y aniversario |
| `Memory` | Recuerdos compartidos de la pareja |
| `Achievement` | Logros calculados al vuelo con datos reales |

## Frontend

- **index.php, login.php, registro.php, vincular.php:** pantallas de la demo
  actual.
- **admin/:** panel de administración de la demo.
- **js/:** llamadas a la API y comportamiento de la interfaz.
- **css/:** estilos.

El frontend nuevo puede sustituir estas pantallas sin tocar el backend. Debe
limitarse a llamar a los endpoints documentados en [API.md](API.md), mantener la
cookie de sesión y pintar la respuesta. En particular:

- No calcula saldos, rachas, etapas de plantas, precios ni logros.
- No guarda datos de negocio en `localStorage`; la API es la fuente de verdad.
- Llama a `POST /api/streak_checkin.php` cuando la persona cuida su planta. El
  login y `check_login.php` no registran el cuidado automáticamente.
- Usa `dashboard.php` para la carga inicial del panel y los endpoints concretos
  para las acciones.

## Autenticación y roles

- El usuario inicia sesión con email y contraseña.
- Las contraseñas se guardan cifradas (`password_hash`), nunca en texto plano.
- Cada usuario tiene un `rol`, que determina qué acciones puede hacer.
- Los endpoints de administración exigen el rol `superadmin`.
- La sesión se guarda en una cookie `HttpOnly` y `SameSite=Lax`, y el ID se
  regenera al iniciar sesión y al cambiar la contraseña.

## Flujo de datos de ejemplo

Registrar un evento:

1. El usuario rellena el formulario en el frontend.
2. El frontend envía la petición a la API.
3. El backend comprueba que el usuario está autenticado.
4. El backend valida el saldo y guarda el evento en la tabla `eventos`.
5. El backend responde y el frontend actualiza la pantalla.

Comprar en el jardín o cuidar una planta:

1. El frontend llama a `POST /api/streak_checkin.php` o a
   `POST /api/jardin_comprar.php`.
2. El modelo correspondiente abre una transacción, bloquea la pareja y aplica
   las reglas.
3. Un check-in crea la entrada individual y actualiza la planta de esa persona;
   si también ha cuidado la pareja, actualiza la racha compartida.
4. Una compra descuenta el saldo del comprador, crea un evento `resta` con origen
   `jardin` y añade el artículo al inventario de la pareja.
5. El backend devuelve el estado actualizado; el frontend no recalcula nada.

## Base de datos

El diseño completo de tablas y relaciones está en [DB_DESIGN.md](DB_DESIGN.md) y
el script canónico en [db/schema.sql](db/schema.sql). Las bases de datos ya
creadas se actualizan con las migraciones de `db/migrations/`; la migración del
jardín es idempotente y compatible con MariaDB 10.4.

## Organización del trabajo en Git

| Rama | Uso |
|---|---|
| main | Versión estable y final |
| develop | Integración del trabajo de todo el equipo |
| feature/backend | Desarrollo del backend |
| feature/frontend | Desarrollo del frontend |

El trabajo se hace en las ramas `feature/*` y se une a `develop` mediante Pull
Requests.
