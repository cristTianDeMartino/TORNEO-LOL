5. Rutas y Endpoints
Vistas Públicas (Solo Lectura)
/ — Redirección o listado de torneos activos.

/t/[slug] — Dashboard público con pestañas: Tabla de Clasificación, Rondas Suizas y Llaves (Playoffs).

Vistas Privadas (Protegidas por Middleware)
/admin/login — Inicio de sesión.

/admin — Panel de gestión (crear torneo, equipos, generar rondas, capturar resultados/minutos, generar playoffs).

/admin/users — Alta de nuevas cuentas de Admin.

API Routes
POST /api/auth/login & POST /api/auth/logout

POST /api/admin/users

POST /api/tournaments & POST /api/tournaments/[id]/teams

POST /api/tournaments/[id]/rounds/generate

PATCH /api/matches/[id]

POST /api/tournaments/[id]/playoffs/generate

GET /api/tournaments/[slug]/standings


---

### 2. `TASKS.md`

```markdown
# PLAN DE EJECUCIÓN Y TASKS (Orquestación Multi-Agente)

## Configuración de Agentes
* **Orquestador Principal:** `NEON` (`effort: high`)
* **Sub-Agentes Ejecutores:** `Hydrogen` (`effort: high`)

---

## Fase 0: Bootstrap & Contratos (Ejecuta: `NEON` | `effort: high`)
- [ ] Inicializar proyecto Next.js (App Router, TypeScript, Tailwind CSS, ESLint).
- [ ] Instalar dependencias base: `prisma`, `@prisma/client`, `bcryptjs`, `@types/bcryptjs`, `jose`, `lucide-react`, `vitest`.
- [ ] Crear `.env.example` con `DATABASE_URL`, `JWT_SECRET`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`.
- [ ] Definir contratos compartidos en `src/types/tournament.ts` (interfaces para `StandingRow`, `SwissPairing`, `PlayoffMatch`, payloads de API).
- [ ] Invocar a los sub-agentes `Hydrogen` (`effort: high`) para las Tasks 1 a 4.

---

## Task 1: Base de Datos, Seed y Autenticación
* **Asignado a:** Sub-agente `Hydrogen` (`effort: high`)
* **Dependencias:** Fase 0 completada.
* **Checklist:**
  - [ ] Configurar `prisma/schema.prisma` según `SPEC_TORNEO_LOL.md` y crear cliente singleton en `src/lib/prisma.ts`.
  - [ ] Crear `prisma/seed.ts` para insertar el primer Admin usando variables de entorno.
  - [ ] Implementar utilidades de sesión en `src/lib/auth.ts` (hash con `bcryptjs`, firma/verificación JWT con `jose`, cookie `HttpOnly` segura).
  - [ ] Implementar `src/middleware.ts` protegiendo `/admin/*` (excepto `/admin/login`) y mutaciones en `/api/*` (excepto `/api/auth/login`).
  - [ ] Crear endpoints `POST /api/auth/login`, `POST /api/auth/logout` y `POST /api/admin/users`.
  - [ ] Crear vistas `/admin/login` y `/admin/users`.

---

## Task 2: Motor Suizo, BYE, Desempates y Playoffs (Core Backend)
* **Asignado a:** Sub-agente `Hydrogen` (`effort: high`)
* **Dependencias:** Fase 0 completada (puede ejecutarse en paralelo con Task 1).
* **Checklist:**
  - [ ] Implementar `src/lib/standings.ts`:
    - Calcula `wins`, `losses`, `playedMatches` (excluyendo BYEs), `avgMinutes` (suma de `durationMinutes` de **todas las partidas jugadas** / `playedMatches`), y flag `hadBye`.
    - Ordena por: `1) Victorias DESC` → `2) Head-to-Head` (cuando empatan 2 equipos) → `3) avgMinutes ASC` (equipos sin partidas jugadas al final).
  - [ ] Implementar `src/lib/swissEngine.ts`:
    - Ronda 1: sorteo aleatorio + BYE aleatorio si es impar.
    - Rondas 2..N: asigna BYE al último lugar de la tabla con `hadBye === false` si es impar.
    - Empareja por bloques de récord sin repetir enfrentamientos previos (incluir backtracking simple para evitar bloqueos).
  - [ ] Implementar `src/lib/playoffsEngine.ts`:
    - Toma Top 8 de `standings` y genera Cuartos (`1v8`, `4v5`, `2v7`, `3v6`).
    - Función para propagar automáticamente el ganador de Cuartos → Semifinales → Final.
  - [ ] Crear suite de pruebas en `src/lib/__tests__/swissEngine.test.ts` simulando 5 rondas completas con **10 equipos** y **11 equipos**, verificando: cero rematches, máximo 1 BYE por equipo, cálculo exacto de `avgMinutes` sobre todas las partidas jugadas y generación correcta del Top 8.

---

## Task 3: API Routes y Panel de Administración
* **Asignado a:** Sub-agente `Hydrogen` (`effort: high`)
* **Dependencias:** Task 1 y Task 2.
* **Checklist:**
  - [ ] Implementar endpoints:
    - `POST /api/tournaments` y `GET /api/tournaments`
    - `POST /api/tournaments/[id]/teams`, `PATCH` y `DELETE` (solo en estado `DRAFT`)
    - `POST /api/tournaments/[id]/rounds/generate` (valida que la ronda anterior esté `COMPLETED`)
    - `PATCH /api/matches/[id]` (actualiza ganador, `durationMinutes`, `scoreA`/`scoreB` y dispara avance si es Playoff)
    - `POST /api/tournaments/[id]/playoffs/generate`
    - `GET /api/tournaments/[slug]/standings`
  - [ ] Construir `/admin`:
    - Creación y selección de torneo.
    - Alta/edición/eliminación de equipos.
    - Botón "Generar Siguiente Ronda" y "Generar Playoffs".
    - Lista de partidas de la ronda actual con captura rápida de ganador y minutos jugados.

---

## Task 4: Interfaz Pública (Tabla, Rondas y Bracket Visual)
* **Asignado a:** Sub-agente `Hydrogen` (`effort: high`)
* **Dependencias:** Task 3.
* **Checklist:**
  - [ ] Construir `/` (redirección al torneo más reciente o lista de torneos públicos).
  - [ ] Construir `/t/[slug]` con tema oscuro estilo esports, 100% responsive y sin requerir login.
  - [ ] Componente `StandingsTable`: muestra `#`, `Equipo`, `V-D`, `Prom. Minutos (Todas las partidas)`, badge `BYE` y línea divisoria visual del **Top 8**.
  - [ ] Componente `SwissRoundsView`: tabs por ronda (1 a N) mostrando enfrentamientos, ganador resaltado, duración en minutos y tarjeta de `BYE`.
  - [ ] Componente `PlayoffsBracket`: árbol visual limpio (Cuartos → Semifinales → Gran Final) con marcadores y ganador resaltado.

---

## Fase Final: Integración y Verificación (Ejecuta: `NEON` | `effort: high`)
- [ ] Revisar integración de tipos y rutas entre todas las tasks.
- [ ] Ejecutar `npm test` (Vitest) y confirmar que todos los tests del motor Suizo pasen en verde.
- [ ] Ejecutar `npm run build` para garantizar compatibilidad total con despliegue en **Vercel** sin errores de TypeScript ni ESLint.