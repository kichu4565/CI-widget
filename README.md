# Comfort Index Calculation Service

Enterprise TypeScript microservice for calculating HVAC comfort index values from IoT Kafka packets. The service applies deterministic guard decisions, mode-aware setpoint selection, temperature and humidity source selection, comfort index calculation, time-series storage, and decision-rule audit storage.

Author: **Atif Khan (itsatif)**

## Overview

Comfort Index Service consumes sensor packets from Kafka and produces comfort index measurements for HVAC assets such as AHUs, FCUs, CAS units, and critical AHUs. It is designed for JouleTRACK-style deployments where component metadata, operating mode, recipes, live packet values, and time-series fallbacks all contribute to the final decision.

Core goals:

- Calculate comfort index consistently from temperature, setpoint, humidity, and humidity setpoint.
- Keep every business decision auditable through stored decision rules.
- Support cloud and edge deployment modes.
- Keep business logic isolated in services and strategies.
- Expose health and Prometheus metrics for operations.

## Architecture

```text
Kafka topic
  |
  v
ComfortIndexDataHandler
  |-- Guard 1: packet status
  v
ComfortCalculationService
  |-- DeviceMetadataService -> ComponentRepository -> DynamoDB or MongoDB
  |-- Guard 2: supported device type
  |-- Guard 3: configured control parameter
  |-- ModeService -> ModeRepository -> DynamoDB or MongoDB
  |-- Guard 4: supported non-jouletrack mode
  |
  |-- SetpointStrategyFactory
  |     |-- JouleRecipeModeSetpointStrategy
  |     |-- JouleThermostatModeSetpointStrategy
  |
  |-- TemperatureStrategyChain
  |     |-- atemp
  |     |-- atemp1..n average
  |     |-- ra
  |     |-- InfluxDB fallback
  |
  |-- HumidityService
  |     |-- ahum_global recipe setpoint
  |     |-- ahum packet value
  |     |-- humidity packet fallback
  |
  |-- ComfortIndexCalculator
  |
  |-- InfluxWriteService -> InfluxDB comfort_index bucket
  |-- DecisionRulesStorageService -> InfluxDB decision_rules bucket
  |
  v
MetricsService + structured logs
```

### Design Patterns

- **Strategy Pattern:** Setpoint selection varies by mode while sharing one interface.
- **Chain of Responsibility:** Temperature selection attempts sources in priority order.
- **Repository Pattern:** Component, mode, cache, and Influx access are isolated from business logic.
- **Service Layer:** `ComfortCalculationService` orchestrates the business workflow and guard decisions.
- **Factory Pattern:** `DocumentStoreFactory` selects DynamoDB for cloud mode and MongoDB for edge mode.

## Runtime Flow

1. Kafka consumer receives a packet from `KAFKA_TOPIC`.
2. `ComfortIndexDataHandler` parses the message and rejects inactive packets.
3. `ComfortCalculationService` loads component metadata.
4. The service validates device type and configured control parameters.
5. `ModeService` loads the configured operating mode.
6. Jouletrack and unsupported modes are rejected.
7. A setpoint strategy determines the active temperature setpoint.
8. The temperature chain selects the best available actual temperature.
9. Humidity service selects humidity setpoint and actual humidity.
10. Calculator computes the comfort index.
11. Results are written to InfluxDB.
12. Decision rules are written to the audit bucket.
13. Logs and Prometheus metrics are emitted.

## Business Rules

### Guard Decisions

| Guard | Rule | Result when invalid |
|------|------|---------------------|
| Status | `status === 1` | Packet is skipped |
| Device type | `criticalAhu`, `ahu`, `fcu`, `cas` | Packet is skipped |
| Control parameter | `changesetpoint` or `setvalvepos` with feedback expression and device id | Packet is skipped |
| Mode | Must not be `jouletrack`; must be supported for calculation | Packet is skipped |

### Setpoint Selection

| Mode | Device type | Condition | Source |
|------|-------------|-----------|--------|
| `joulerecipe` | `criticalAhu` | `otthmswstatus === 1` | OT panel recipe `otpnltemp` |
| `joulerecipe` | Any supported | Fallback | Active recipe `setpoint_global` |
| `joulethermostat` | `criticalAhu` | `otthmswstatus === 1` | OT panel recipe `otpnltemp` |
| `joulethermostat` | Any supported | Fallback | InfluxDB thermostat setpoint |
| `jouletrack` | Any | Always | Rejected by guard decision |

### Temperature Selection Priority

1. `atemp` from packet.
2. Average of `atemp1`, `atemp2`, `atemp3`, and similar numbered area temperature fields.
3. `ra` from packet.
4. Latest temperature from InfluxDB.

### Humidity Selection

| Value | Priority | Source |
|-------|----------|--------|
| Humidity setpoint | 1 | Active recipe `ahum_global` |
| Humidity setpoint | 2 | Default `50` |
| Actual humidity | 1 | Packet `ahum` |
| Actual humidity | 2 | Packet `humidity` |
| Actual humidity | 3 | `0` with `humidity_not_available` rule |

### Comfort Index Formula

```text
temperatureDeviation = abs(temperature - setpoint)
humidityDeviation = abs(humidity - humiditySetpoint)
humidityFactor = humidity / 100

comfortIndex = temperatureDeviation * (1 + humidityFactor) + humidityDeviation * 0.5
```

The value is rounded to two decimal places.

## Project Structure

```text
src/
  config/                 Configuration, logging, Sentry, connections
  constants/              Shared constants
  handlers/               Kafka packet parsing and first guard decision
  interface/              TypeScript domain interfaces
  repositories/           Data access layer
  services/               Business services and orchestration
    calculation/          Comfort index calculation
    humidity/             Humidity setpoint and value selection
    setpoint/             Mode-specific setpoint strategies
    storage/              Decision-rule audit storage
    temperature/          Temperature selection chain
  index.ts                Main Kafka consumer bootstrap
  server.ts               Express health and metrics server
tests/                    Focused unit tests
```

## Configuration

Copy `.env.example` to `.env` and set environment-specific values.

| Variable | Purpose | Default |
|----------|---------|---------|
| `PORT` | Health and metrics server port | `7000` |
| `DEPLOYMENT_MODE` | `cloud` for DynamoDB, `edge` for MongoDB | `cloud` |
| `KAFKA_BROKERS` | Comma-separated Kafka brokers | `localhost:9092` |
| `KAFKA_TOPIC` | Input Kafka topic | `comfort-index-input` |
| `KAFKA_SECURITY_PROTOCOL` | `PLAINTEXT` or `SASL_SSL` | `PLAINTEXT` |
| `INFLUXDB_URL` | InfluxDB URL | `http://localhost:8086` |
| `INFLUXDB_BUCKET` | Main measurement bucket | `comfort_index` |
| `INFLUXDB_DECISION_RULES_BUCKET` | Audit bucket | `decision_rules` |
| `REDIS_HOST` | Redis host | `localhost` |
| `JT_API_V2_URL` | Recipe API base URL | `http://localhost:1337` |
| `SENTRY_DSN` | Optional Sentry DSN | unset |

## Development

```bash
npm install
npm run dev
```

Run checks:

```bash
npm run build
npm test
npm run lint
```

Run with the local ignored `.env` file:

```bash
npm run build
npm run start:env
```

## Docker

Build the image:

```bash
docker build -t comfort-index-service .
```

Run the service:

```bash
docker run --rm -p 7000:7000 --env-file .env comfort-index-service
```

The Docker image uses a multi-stage build:

- `dependencies`: installs dependencies with `npm ci`.
- `build`: compiles TypeScript and prunes dev dependencies.
- `runtime`: runs `node dist/index.js` on Node 22 Alpine.

## Observability

### Health

```http
GET /health
```

Returns service liveness, uptime, and timestamp.

### Metrics

```http
GET /metrics
```

Prometheus metrics include:

- `comfort_index_packets_processed_total`
- `comfort_index_packets_rejected_total`
- `comfort_index_processing_duration_ms`
- `comfort_index_latest_value`
- Node.js default runtime metrics

### Logs

The service uses Pino JSON logs. Set `LOG_LEVEL` to control verbosity.

## Persistence

Main comfort index results are written to the configured InfluxDB bucket using measurement `comfort_index`.

Decision-rule audit records are written to the configured decision rules bucket using measurement `comfort_index_decision_rules`. These records capture selected rules, descriptions, actual values, formula, mode, device type, and timestamp.

## Deployment Modes

### Cloud

Set:

```bash
DEPLOYMENT_MODE=cloud
```

Component metadata and mode data are read from DynamoDB.

### Edge

Set:

```bash
DEPLOYMENT_MODE=edge
```

Component metadata and mode data are read from MongoDB.

## Testing Status

Current focused tests cover:

- Comfort index formula.
- Humidity source selection and fallback behavior.
- Kafka status guard and active packet routing.
- Cache repository JSON serialization.

## Author

**Atif Khan (itsatif)**

## License

Private/internal service unless a license is added.
