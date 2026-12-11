---
id: "TASK-06"
title: "Sync Manufacturing Breakdown"
type: "task"
status: "active"
schedule: "59 23 * * *" # Every day at 11:59 PM
code_files:
  - "src/tasks/syncManufacturingBreakdown/index.ts"
  - "src/tasks/syncManufacturingBreakdown/cli.ts"
  - "src/tasks/syncManufacturingBreakdown/types.ts"
upstream:
  - "docs/arch/ARCH-01-SCHEDULER.md"
  - "docs/arch/ARCH-02-DATABASE.md"
  - "docs/arch/ARCH-03-LOGGING.md"
downstream:
  - "endpoint:MANUFACTURING_BREAKDOWN_API_URL"
---

# TASK-06: Sync Manufacturing Breakdown

## 1. Overview & Business Context
Automated daily ETL task that extracts new/modified manufacturing cost breakdowns (`Clasificacion`, `Materiales`, `Corte`, `Manufactura`, `Minutos`, `CostoMinuto`, `GastosOpe`) from `Estilos.dbo.CostoTotales` for the current day and appends/backfills historical snapshots to the Rentabilidad `MANUFACTURING_COST_BREAKDOWN` table via REST API, preserving each source row's `FechaMod` timestamp as `registeredAt`. Supports an optional `--all` CLI mode for full historical backfill.

---

## 2. Scheduling & Execution
- **Cron Schedule**: `59 23 * * *` (Every day at 11:59 PM)
- **Status**: Active (enabled in `src/scheduler/schedules.ts`)
- **On-Demand CLI (Daily)**: `npm run task:sync-manufacturing-breakdown`
- **On-Demand CLI (Full Backfill)**: `npm run task:sync-manufacturing-breakdown -- --all`
- **Direct Entrypoint**: `tsx src/tasks/syncManufacturingBreakdown/cli.ts [--all]`

---

## 3. Data Pipeline & Sequence Diagram

```mermaid
sequenceDiagram
    autonumber
    participant S as Scheduler / CLI
    participant Task as syncManufacturingBreakdown (index.ts)
    participant DB as MSSQL (ESTILOS / DB_SERVER_SQL)
    participant API as Rentabilidad API (/api/next-year-simulator/manufacturing-breakdown)
    participant Log as Logger (syncManufacturingBreakdown.log)

    S->>Task: runSyncManufacturingBreakdown()
    Task->>DB: createConnectionPool('ESTILOS')
    Task->>DB: SELECT daily rows from dbo.CostoTotales
    DB-->>Task: recordset
    Task->>Task: Transform & preserve FechaMod as ISO registeredAt
    Task->>API: HTTP POST (batched 500) with x-api-key
    API-->>Task: 200 OK (insertedCount, updatedCount, skippedDuplicates)
    Task->>DB: pool.close()
    Task->>Log: logToFile('syncManufacturingBreakdown', report)
```

---

## 4. Extract Contract (Source Database)
- **Target Database**: `ESTILOS` (`DB_SERVER_SQL` / `Estilos`, credentials `DB_USER` & `DB_PASSWORD`)
- **Source Table**: `dbo.CostoTotales`
- **SQL Query**:
  ```sql
  SELECT
    [Id],
    [Clasificacion],
    [Estilo],
    [Materiales],
    [Corte],
    [Manufactura],
    [Minutos],
    [CostoMinuto],
    [GastosOpe],
    [FechaMod]
  FROM dbo.CostoTotales
  -- Omitted when --all (fullSync: true) is passed:
  WHERE [FechaMod] >= CAST(GETDATE() AS DATE)
    AND [FechaMod] < DATEADD(DAY, 1, CAST(GETDATE() AS DATE))
  ORDER BY [FechaMod] ASC, [Id] ASC
  ```

---

## 5. Transform Contract (In-Memory Processing)
- Trim `Estilo` and skip rows missing `Estilo` or a valid `FechaMod`.
- Trim `Clasificacion` and convert empty/blank values to `null`.
- Coalesce `Materiales`, `Corte`, `Manufactura` to `0`.
- Preserve nullable numeric columns (`Minutos`, `CostoMinuto`, `GastosOpe`) as `number | null` (returning `null` when null or non-finite).
- Convert `FechaMod` directly to an ISO-8601 string (`registeredAt`) so the destination database stores the source modification timestamp rather than the API ingestion timestamp.
- Chunk payloads into batches of up to 500 records per HTTP request.

---

## 6. Load Contract (Target API)
- **Method & Endpoint**: `POST ${ENV.API.MANUFACTURING_BREAKDOWN_URL}`
- **Headers**:
  - `Content-Type: application/json`
  - `x-api-key: ${ENV.API.MANUFACTURING_BREAKDOWN_SYNC_KEY}`
- **Payload Schema**:
  ```json
  {
    "records": [
      {
        "classification": "BRASIER",
        "style": "22740",
        "materialsCost": 19.43,
        "cuttingCost": 1.51,
        "manufacturingCost": 9.49,
        "minutes": 12.5,
        "costPerMinute": 0.76,
        "operatingExpenses": 9.0,
        "registeredAt": "2023-02-16T08:59:00.000Z"
      }
    ]
  }
  ```

---

## 7. Invariants & Failure Resilience
- Connection pool **must** always be closed in a `finally` block.
- If zero records match the current day, the task exits cleanly and logs the no-op execution.
- Non-200 responses must be logged in `logs/syncManufacturingBreakdown.log`.
- Any unexpected error must re-throw to alert the scheduler.
