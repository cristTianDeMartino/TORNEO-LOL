# SPEC & ARQUITECTURA: Plataforma de Torneo LoL (Formato Suizo + Playoffs)

## 1. Resumen del Proyecto
Aplicación web privada, alojada en **Vercel**, diseñada para gestionar y visualizar un torneo 5v5 de League of Legends bajo **Formato Suizo (rondas fijas)** con fase final de **Playoffs (Top 8: Cuartos, Semifinales y Final)**.
El acceso público es de **solo lectura mediante enlace** (sin registro ni login). Toda la captura de datos, generación de rondas y gestión de cuentas administrativas es exclusiva del rol **Admin**.

---

## 2. Stack Tecnológico
* **Framework Fullstack:** Next.js (App Router) + TypeScript
* **Estilos & UI:** Tailwind CSS + Lucide Icons
* **Base de Datos:** PostgreSQL (Neon DB o Supabase, integración nativa con Vercel)
* **ORM:** Prisma ORM
* **Autenticación:** JWT en cookies `HttpOnly` + `bcryptjs` (Credentials: `email` + `password`)
* **Despliegue:** Vercel

---

## 3. Requerimientos Funcionales (RF)

### 3.1 Roles y Seguridad
* **RF-01 (Usuario Público):** Accede mediante URL pública para ver tabla de clasificación, rondas suizas, resultados, duración de partidas y llaves de Playoffs. Sin registro y sin permisos de escritura.
* **RF-02 (Administrador):** Inicia sesión en `/admin/login`. Control total sobre creación del torneo, registro de equipos, generación de rondas y captura de resultados.
* **RF-03 (Gestión de Admins):** Un Admin autenticado puede crear nuevas cuentas de Admin (nombre, correo, contraseña) desde `/admin/users`. El primer Admin se genera vía `prisma/seed.ts`.

### 3.2 Gestión del Torneo y Equipos
* **RF-04 (Creación de Torneo):** El Admin crea el torneo definiendo: Nombre, Número de rondas suizas (por defecto `5`), y Formato de Playoffs (`Top 8`: Cuartos, Semis, Final).
* **RF-05 (Registro de Equipos):** El Admin agrega, edita o elimina los nombres de los equipos (y opcionalmente su tag/siglas) antes de iniciar la Ronda 1.

### 3.3 Motor de Sistema Suizo (Backend)
* **RF-06 (Emparejamiento Suizo):**
  * **Ronda 1:** Emparejamiento aleatorio (sorteo).
  * **Rondas 2 a N:** Se ordenan los equipos por tabla de clasificación actual y se emparejan equipos con el mismo récord (si un bloque es impar, el sobrante baja contra el mejor disponible del siguiente bloque).
  * **Restricción estricta:** Dos equipos **nunca** pueden enfrentarse más de una vez en la fase suiza.
* **RF-07 (Manejo automático de BYE):**
  * Si la cantidad de equipos es **impar**, el backend asigna automáticamente un `BYE` en cada ronda.
  * **Ronda 1:** `BYE` asignado al azar.
  * **Rondas 2 a N:** `BYE` asignado al equipo en **último lugar de la tabla** que **no haya recibido un BYE previamente**.
  * Un equipo jamás puede recibir más de un `BYE` en el torneo.
  * El `BYE` otorga **+1 Victoria** automática, pero se **excluye** del cálculo de promedio de minutos por partido.
* **RF-08 (Captura de Resultados):** Para cada partida jugada, el Admin selecciona al ganador e ingresa la **duración del partido en minutos** (ej. `32.5` o `mm:ss` convertido a minutos decimales).

### 3.4 Tabla de Clasificación y Desempates
* **RF-09 (Criterios de Ordenamiento):** La tabla se calcula dinámicamente en el backend con el siguiente orden de prioridad:
  1. **Victorias totales** (descendente).
  2. **Enfrentamiento directo (Head-to-Head):** Si 2 equipos empatan en victorias y jugaron entre sí, queda arriba el ganador de ese duelo.
  3. **Promedio de minutos de todas las partidas jugadas** (ascendente: menor promedio queda arriba; se suman los minutos de **todas** las partidas reales jugadas por el equipo —tanto victorias como derrotas— y se divide entre el total de partidas reales jugadas, **excluyendo rondas de BYE**).

### 3.5 Fase de Playoffs (Llaves)
* **RF-10 (Generación de Cuartos de Final):** Al concluir todas las rondas suizas, el Admin presiona "Generar Playoffs". El sistema toma el **Top 8** de la tabla final y crea las llaves:
  * **Cuartos 1 (Llave A):** Seed #1 vs Seed #8
  * **Cuartos 2 (Llave B):** Seed #4 vs Seed #5
  * **Cuartos 3 (Llave C):** Seed #2 vs Seed #7
  * **Cuartos 4 (Llave D):** Seed #3 vs Seed #6
* **RF-11 (Avance automático):** Al registrar el ganador de cada serie (soporte para Bo1, Bo3 o Bo5 guardando marcador ej. `2-1`), el ganador avanza automáticamente a Semifinales y posteriormente a la Gran Final.

---

## 4. Arquitectura de Datos (Prisma / PostgreSQL)

```prisma
model Admin {
  id           String   @id @default(cuid())
  name         String
  email        String   @unique
  passwordHash String
  createdAt    DateTime @default(now())
}

model Tournament {
  id           String   @id @default(cuid())
  name         String
  slug         String   @unique
  totalRounds  Int      @default(5)
  currentRound Int      @default(0)
  status       String   @default("DRAFT") // DRAFT | SWISS | PLAYOFFS | FINISHED
  teams        Team[]
  matches      Match[]
  createdAt    DateTime @default(now())
}

model Team {
  id           String     @id @default(cuid())
  tournamentId String
  tournament   Tournament @relation(fields: [tournamentId], references: [id], onDelete: Cascade)
  name         String
  tag          String?
  hadBye       Boolean    @default(false)
  matchesAsA   Match[]    @relation("TeamA")
  matchesAsB   Match[]    @relation("TeamB")
  wins         Match[]    @relation("Winner")
}

model Match {
  id              String     @id @default(cuid())
  tournamentId    String
  tournament      Tournament @relation(fields: [tournamentId], references: [id], onDelete: Cascade)
  stage           String     // SWISS | QUARTERFINAL | SEMIFINAL | FINAL
  roundNumber     Int        // 1..5 para Suizo; 1=Cuartos, 2=Semis, 3=Final
  bracketPosition Int?       // 1..4 en Cuartos, 1..2 en Semis, 1 en Final
  teamAId         String?
  teamA           Team?      @relation("TeamA", fields: [teamAId], references: [id])
  teamBId         String?    // Null si es BYE
  teamB           Team?      @relation("TeamB", fields: [teamBId], references: [id])
  isBye           Boolean    @default(false)
  winnerId        String?
  winner          Team?      @relation("Winner", fields: [winnerId], references: [id])
  scoreA          Int?       // Útil para Bo3/Bo5 en Playoffs
  scoreB          Int?
  durationMinutes Float?     // Duración en minutos (null si isBye = true)
  status          String     @default("PENDING") // PENDING | COMPLETED
}