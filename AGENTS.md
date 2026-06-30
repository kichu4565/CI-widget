# AGENTS.md

Guidance for Codex when working in this repository.

Author: **Atif Khan (itsatif)**

## Project Overview

Comfort Index Service is a TypeScript microservice for calculating HVAC comfort index values from IoT Kafka packets. It consumes telemetry, applies guard decisions, selects setpoints and sensor values through OOP patterns, stores calculated values in InfluxDB, and stores decision-rule audit records separately.

## Commands

```bash
# Install dependencies
npm install

# Development server
npm run dev

# Compile TypeScript
npm run build

# Run tests
npm test

# Run lint
npm run lint

# Production start after build
npm start
```

Before handing off code changes, run:

```bash
npm run build
npm test
npm run lint
```

`npm run lint` currently exits successfully but may report existing `no-explicit-any` warnings in infrastructure interfaces and connection wrappers.

## Architecture

Main flow:

```text
Kafka -> ComfortIndexDataHandler -> ComfortCalculationService
  -> metadata/mode repositories
  -> setpoint strategies
  -> temperature chain
  -> humidity service
  -> comfort calculator
  -> InfluxDB result storage
  -> InfluxDB decision-rule audit storage
```

Reference docs:

- `README.md` for user-facing setup and operations.
- `docs/ARCHITECTURE.md` for detailed architecture and extension points.
- `HANDOFF.md` for the original task breakdown.

## Coding Patterns

Use the existing OOP boundaries:

- **Handlers** parse transport payloads and apply packet-level guard decisions.
- **Services** own business logic and orchestration.
- **Repositories** own data access.
- **Strategies** handle mode-specific setpoint rules.
- **Chains** handle ordered fallback logic, especially temperature selection.
- **Factories** choose runtime implementations such as cloud DynamoDB vs edge MongoDB.

Avoid putting business rules directly in repositories or connection classes.

## Important Files

```text
src/index.ts                                      Main bootstrap
src/server.ts                                     Health and metrics server
src/handlers/ComfortIndexDataHandler.ts           Kafka message handler
src/services/ComfortCalculationService.ts         Main orchestrator
src/services/setpoint/                            Setpoint strategies
src/services/temperature/                         Temperature chain
src/services/humidity/                            Humidity service and strategies
src/services/calculation/ComfortIndexCalculator.ts
src/services/storage/DecisionRulesStorageService.ts
src/repositories/                                 Data access layer
src/config/connections/                           External service connections
```

## Business Rules

Guard decisions:

1. Packet `status` must be `1`.
2. Component `deviceType` must be one of `criticalAhu`, `ahu`, `fcu`, `cas`.
3. Component must have `changesetpoint` or `setvalvepos` configured with a feedback expression and device id.
4. Mode must be supported for comfort calculation and must not be `jouletrack`.

Comfort index formula:

```text
temperatureDeviation = abs(temperature - setpoint)
humidityDeviation = abs(humidity - humiditySetpoint)
humidityFactor = humidity / 100
comfortIndex = temperatureDeviation * (1 + humidityFactor) + humidityDeviation * 0.5
```

## Deployment

Docker image:

```bash
docker build -t comfort-index-service .
docker run --rm -p 7000:7000 --env-file .env comfort-index-service
```

Runtime modes:

- `DEPLOYMENT_MODE=cloud`: metadata and mode data come from DynamoDB.
- `DEPLOYMENT_MODE=edge`: metadata and mode data come from MongoDB.

## Git Hygiene

- Do not commit `node_modules/`, `dist/`, `.env`, coverage output, or `.gstack/`.
- Leave the nested untracked `comfort-index-service/` directory alone unless the user explicitly asks to remove or inspect it.
- Keep commits focused and include tests/docs when behavior changes.
