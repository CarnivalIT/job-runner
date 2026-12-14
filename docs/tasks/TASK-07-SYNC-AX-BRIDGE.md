---
id: "TASK-07"
title: "Sync AX Bridge (Liquidaciones & Diarios de Cobro)"
type: "task"
status: "active"
schedule: "0 5 * * *" # Every day at 5:00 AM
code_files:
  - "src/tasks/syncAxBridge/index.ts"
  - "src/tasks/syncAxBridge/cli.ts"
  - "src/tasks/syncAxBridge/types.ts"
upstream:
  - "docs/arch/ARCH-01-SCHEDULER.md"
  - "docs/arch/ARCH-02-DATABASE.md"
  - "docs/arch/ARCH-03-LOGGING.md"
downstream:
  - "endpoint:DATA_API_BRIDGE_URL"
---

# TASK-07: Sync AX Bridge (Liquidaciones & Diarios de Cobro)

## 1. Overview & Business Context
Automated daily ETL task running at **5:00 AM** that extracts the complete datasets from two Dynamics AX / Inventario SQL views (`dbo.ccvw_LiquidacionAX` and `dbo.ccvw_DiariosCobro`) located in independent databases on the same dedicated MSSQL server (`AX_BRIDGE_DB_SERVER`), and pushes both payloads in a **single atomic transaction** to the `data-api-bridge` Go service (`POST /api/v1/ingest/ax-sync`).

All connection settings (`AX_BRIDGE_DB_USER`, `AX_BRIDGE_DB_PASSWORD`, `AX_BRIDGE_DB_SERVER`, `AX_BRIDGE_DB_LIQUIDACION`, `AX_BRIDGE_DB_DIARIOS`) are strictly decoupled from other tasks.

---

## 2. Scheduling & Execution
- **Cron Schedule**: `0 5 * * *` (Every day at 5:00 AM)
- **Status**: Active (enabled in `src/scheduler/schedules.ts`)
- **On-Demand CLI**: `npm run task:sync-ax-bridge`
- **Direct Entrypoint**: `tsx src/tasks/syncAxBridge/cli.ts`

---

## 3. Data Pipeline & Sequence Diagram

```mermaid
sequenceDiagram
    autonumber
    participant S as Scheduler / CLI
    participant Task as syncAxBridge (index.ts)
    participant DB as MSSQL (AX_BRIDGE_DB_SERVER)
    participant API as Data API Bridge (/api/v1/ingest/ax-sync)
    participant Log as Logger (syncAxBridge.log)

    S->>Task: runSyncAxBridge()
    Task->>DB: createConnectionPool('AX_BRIDGE')
    Task->>DB: SELECT explicit columns from [${AX_BRIDGE_DB_LIQUIDACION}].dbo.ccvw_LiquidacionAX
    DB-->>Task: liquidaciones recordset
    Task->>DB: SELECT explicit columns from [${AX_BRIDGE_DB_DIARIOS}].dbo.ccvw_DiariosCobro
    DB-->>Task: diariosCobro recordset
    Task->>DB: pool.close()
    Task->>Task: Transform & normalize payloads
    Task->>API: HTTP POST /api/v1/ingest/ax-sync (single atomic transaction)
    API-->>Task: 200 OK (liquidaciones & diariosCobro stats)
    Task->>Log: logToFile('syncAxBridge', report)
```

---

## 4. Extract Contract (Source Database)
- **Target Pool**: `AX_BRIDGE` (`AX_BRIDGE_DB_SERVER`, credentials `AX_BRIDGE_DB_USER` & `AX_BRIDGE_DB_PASSWORD`)
- **Source Views** (database names read from `AX_BRIDGE_DB_LIQUIDACION` and `AX_BRIDGE_DB_DIARIOS` and validated as safe SQL identifiers; `SET DATEFORMAT dmy;` is prepended to ensure compatibility with Spanish-locale date literals inside the SQL Server views such as `'2027-31-12'` in `ccvw_DiariosCobro`):
  1. `[${AX_BRIDGE_DB_LIQUIDACION}].dbo.ccvw_LiquidacionAX`:
     ```sql
     SET DATEFORMAT dmy;
     SELECT
       [Cliente],
       [Nota],
       [MontoNota],
       [NotaUUID],
       [Asiento],
       [Fecha],
       [INVOICE],
       [FacUUID],
       [FacAsiento],
       [Monto]
     FROM [${AX_BRIDGE_DB_LIQUIDACION}].dbo.ccvw_LiquidacionAX
     ```
  2. `[${AX_BRIDGE_DB_DIARIOS}].dbo.ccvw_DiariosCobro`:
     ```sql
     SET DATEFORMAT dmy;
     SELECT
       [Fecha],
       [NLD],
       [Cliente],
       [DCC],
       [Asiento],
       [Factura],
       [FacUUID],
       [Cedito]
     FROM [${AX_BRIDGE_DB_DIARIOS}].dbo.ccvw_DiariosCobro
     ```

---

## 5. Transform Contract (In-Memory Processing)
- Trim all string fields (`Cliente`, `Nota`, `NotaUUID`, `Asiento`, `INVOICE`, `FacUUID`, `FacAsiento`, `NLD`, `DCC`, `Factura`).
- Convert `Fecha` to ISO-8601 string; skip rows missing a valid `Fecha` or required key (`Cliente`, and `Nota` for `ccvw_LiquidacionAX`).
- Coalesce numeric fields (`MontoNota`, `Monto`, `Cedito`) to `0` if `NULL` or non-finite; map `Cedito` to `credito`.

---

## 6. Load Contract (Target API)
- **Method & Endpoint**: `POST ${ENV.API.DATA_API_BRIDGE_URL}/api/v1/ingest/ax-sync`
- **Headers**:
  - `Content-Type: application/json`
  - `x-api-key: ${ENV.API.DATA_API_BRIDGE_SYNC_KEY}`
- **Payload Schema**:
  ```json
  {
    "liquidaciones": [
      {
        "cliente": "C0001",
        "nota": "NC-1001",
        "montoNota": 1250.5,
        "notaUuid": "UUID-NOTA",
        "asiento": "ASI-001",
        "fecha": "2026-03-10T00:00:00.000Z",
        "invoice": "FAC-9001",
        "facUuid": "UUID-FAC",
        "facAsiento": "FASI-001",
        "monto": 1250.5
      }
    ],
    "diariosCobro": [
      {
        "fecha": "2026-03-10T00:00:00.000Z",
        "nld": "NLD-01",
        "cliente": "C0001",
        "dcc": "DCC0011992",
        "asiento": "ASI-002",
        "factura": "FAC-9001",
        "facUuid": "UUID-FAC",
        "credito": 1250.5
      }
    ]
  }
  ```

---

## 7. Invariants & Failure Resilience
- Connection pool **must** always be closed in a `finally` block.
- Both views are pushed together in a single HTTP request so `data-api-bridge` executes one atomic PostgreSQL transaction across both tables (all-or-nothing).
- Database names from env vars are validated against `/^[A-Za-z0-9_]+$/` before query interpolation.
- Any non-200 response or extraction error is logged in `logs/syncAxBridge.log` and re-thrown.
