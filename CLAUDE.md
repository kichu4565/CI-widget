# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this service does

TypeScript microservice that consumes HVAC telemetry from Kafka, applies guard decisions, selects setpoints and sensor values, calculates a comfort index, and writes both the result and an audit trail of which rules fired to InfluxDB.

Entry point: `src/index.ts` boots the Express health/metrics server (`src/server.ts`) and the Kafka consumer that dispatches each message to `ComfortIndexDataHandler`.

Author: Atif Khan (itsatif).

## Commands

```bash
npm install
npm run dev              # ts-node-dev with respawn
npm run build            # tsc -> dist/
npm test                 # vitest run
npm run test:watch       # vitest watch
npm run test:coverage    # vitest + v8 coverage
npm run lint             # eslint src --ext .ts
npm run lint:fix
npm start                # node dist/index.js (run build first)
```

Single test: `npx vitest run tests/services/ComfortIndexCalculator.test.ts`
Single test by name: `npx vitest run -t "comfort index formula"`

Before handing off changes: `npm run build && npm test && npm run lint`.

Node `>=22` is required (see `package.json` engines).

## Architecture

The pipeline is orchestrated by `ComfortCalculationService.process()` (`src/services/ComfortCalculationService.ts`). It is implemented as ordered steps with named guards; each step emits structured logs and, for traced device IDs (see `src/config/DebugTrace.ts`), explicit `[TRACE] Step N` lines that mirror the steps below — keep that numbering intact when editing.

1. `ComfortIndexDataHandler` parses the Kafka payload and drops packets where `status !== 1`.
2. `DeviceMetadataService` (backed by `ComponentRepository`) loads the component. Missing metadata is a soft skip, not an error.
3. Device type must be one of `criticalAhu | ahu | fcu | cas` (`DeviceConstants.VALID_DEVICE_TYPES`).
4. The component must expose a usable control: `changesetpoint`/`thmchangesetpoint`, or `setvalvepos` as fallback, each requiring `expression`, `deviceId`, and `device_abbr`.
5. `ModeService` resolves the active mode for the configured control device.
6. `SetpointStrategyFactory` picks a strategy per mode (`joulerecipe`, `joulethermostat`, `jouletrack`).
7. `TemperatureStrategyChain` runs `atemp` → multi-atemp average → `ra` → InfluxDB fallback.
8. `HumidityService` composes recipe-based setpoint + packet-based actual humidity strategies.
9. `ComfortIndexCalculator` computes the index (formula in `COMFORT_INDEX_FORMULA.md`).
10. `InfluxWriteService` writes the result; `DecisionRulesStorageService` writes the audit record naming every rule that fired.

### Important nuances (not obvious from older docs)

- **Mode guard:** Only `mode === 'blocked'` is rejected. `jouletrack` is now processed as a valid mode alongside `joulerecipe` and `joulethermostat`. The README and AGENTS.md still describe `jouletrack` as a guard rejection — the code in `ComfortCalculationService.ts:90-106` is the source of truth.
- **Cloud vs edge selection:** `DocumentStoreFactory` (`src/config/connections/`) returns DynamoDB when `DEPLOYMENT_MODE=cloud` and MongoDB when `DEPLOYMENT_MODE=edge`. Repositories depend on `IDocumentStore`, not on a specific driver — keep new repositories on that abstraction.
- **InfluxDB flush on shutdown:** `src/index.ts` calls `InfluxDBConnection.close()` on SIGINT/SIGTERM to flush the write buffer; don't add fire-and-forget writes that bypass that buffer.
- **Sentry + Pino:** errors caught at the bootstrap level are sent to `SentryHandler.captureException`; inside the pipeline, errors are logged via Pino and reported through `MetricsService` counters rather than thrown.

### Layering rules

- **Handlers** parse transport and apply packet-level guards only.
- **Services** own orchestration and business rules.
- **Repositories** own data access (Dynamo/Mongo/Influx/Redis). No business rules here.
- **Strategies** implement mode-specific setpoint selection and humidity selection.
- **Chain of Responsibility** is used for ordered fallbacks (temperature).
- **Factory** picks runtime implementations (document store, setpoint strategy).

When extending: add new modes via a new `ISetpointDeterminationStrategy` + factory entry; add new temperature sources by appending to `TemperatureStrategyChain`.

## Reference docs in this repo

- `README.md` — full user-facing setup, env vars, business rules table, deployment.
- `docs/ARCHITECTURE.md` — deeper architectural narrative and extension points.
- `COMFORT_INDEX_FORMULA.md` — formula + decision tree.
- `AGENTS.md` / `CODEX.md` — sibling guidance files for other agents; keep in sync when business rules change.
- `HANDOFF.md` — original task breakdown / historical context.
