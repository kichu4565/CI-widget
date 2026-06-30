# Comfort Index Service Architecture

Author: **Atif Khan (itsatif)**

## System Context

Comfort Index Service sits between IoT telemetry ingestion and analytical storage. It consumes Kafka packets from HVAC devices, enriches them with component metadata and current operating mode, computes a comfort index, and stores both the result and the decision trail.

```text
IoT telemetry producers
  -> Kafka
  -> Comfort Index Service
  -> InfluxDB comfort index bucket
  -> InfluxDB decision rules bucket
  -> Prometheus / logs / Sentry
```

## Component View

```text
src/index.ts
  Starts:
  - SentryHandler
  - Express server
  - Kafka consumer

src/handlers/ComfortIndexDataHandler.ts
  Owns:
  - Kafka message parsing
  - packet status guard
  - handoff to ComfortCalculationService

src/services/ComfortCalculationService.ts
  Owns:
  - workflow orchestration
  - component validation
  - control parameter validation
  - mode validation
  - strategy and chain coordination
  - persistence coordination
  - metrics emission

src/repositories/*
  Own:
  - external data access
  - document store access
  - cache access
  - Influx writes
```

## Core Domain Workflow

```mermaid
flowchart TD
  A["Kafka message"] --> B["ComfortIndexDataHandler"]
  B --> C{"status === 1?"}
  C -->|No| R1["Reject: status"]
  C -->|Yes| D["ComfortCalculationService"]
  D --> E["Fetch component metadata"]
  E --> F{"Valid device type?"}
  F -->|No| R2["Reject: device_type"]
  F -->|Yes| G{"Valid control configured?"}
  G -->|No| R3["Reject: control_parameter"]
  G -->|Yes| H["Fetch mode"]
  H --> I{"Mode supported and not jouletrack?"}
  I -->|No| R4["Reject: mode"]
  I -->|Yes| J["Select setpoint"]
  J --> K["Select temperature"]
  K --> L["Select humidity"]
  L --> M["Calculate comfort index"]
  M --> N["Write comfort index"]
  M --> O["Write decision audit"]
  N --> P["Emit metrics and logs"]
  O --> P
```

## Data Access Strategy

The service supports two metadata backends:

| Deployment mode | Backend | Factory path |
|-----------------|---------|--------------|
| `cloud` | DynamoDB | `DocumentStoreFactory -> DynamoDocumentStore` |
| `edge` | MongoDB | `DocumentStoreFactory -> MongoDocumentStore` |

Repositories are responsible for hiding storage details:

- `ComponentRepository` loads component metadata.
- `ModeRepository` loads active mode records.
- `CacheRepository` wraps Redis JSON cache operations.
- `InfluxRepository` writes InfluxDB points and exposes health checks.

## Business Logic Boundaries

### Handler Layer

The handler only parses transport payloads and applies the first packet-level guard. It does not know how comfort index is calculated.

### Service Layer

The service layer is intentionally business-heavy. `ComfortCalculationService` coordinates metadata, mode, setpoint, temperature, humidity, calculation, storage, logging, and metrics.

### Strategy Layer

Mode-specific setpoint decisions are isolated behind `ISetpointDeterminationStrategy`.

### Chain Layer

Temperature selection follows priority order through independent handlers:

```text
AtempTemperatureStrategy
  -> MultiAtempTemperatureStrategy
  -> RaTemperatureStrategy
  -> InfluxTemperatureStrategy
```

### Storage Layer

Calculated values and audit rules are written separately:

- `InfluxWriteService` writes operational comfort index measurements.
- `DecisionRulesStorageService` writes decision/audit measurements.

## Failure Handling

- Invalid packets are rejected early and counted in Prometheus metrics.
- Strategy fallbacks are used where the domain allows fallback behavior.
- Processing failures are logged and counted as failed packets.
- Startup failures are captured by Sentry when configured.
- Health and metrics endpoints remain separate from Kafka processing.

## Operational Endpoints

| Endpoint | Purpose |
|----------|---------|
| `/health` | Liveness check |
| `/metrics` | Prometheus metrics |

## Extension Points

Add a new setpoint mode:

1. Implement `ISetpointDeterminationStrategy`.
2. Register the mode in `SetpointStrategyFactory`.
3. Add the mode to `DeviceConstants.KNOWN_MODES`.
4. Add focused tests for the rule path.

Add a new temperature source:

1. Implement `ITemperatureSelectionStrategy`.
2. Insert it into `TemperatureStrategyChain` at the required priority.
3. Add tests for success and fallback behavior.

Add a new storage backend:

1. Implement `IDocumentStore`.
2. Update `DocumentStoreFactory`.
3. Keep repositories unchanged where possible.
