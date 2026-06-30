# Comfort Index Service - Implementation Handoff

**Status:** First 50% Complete (Tasks 1-10)  
**Your Tasks:** Remaining 50% (Tasks 11-20)  
**Date:** 2026-05-20

---

## ✅ Completed (Tasks 1-10)

### Phase 1: Project Setup ✅
- ✅ TypeScript project with Vitest, ESLint
- ✅ Complete interface definitions (`ComfortIndexTypes.ts`)
- ✅ Constants (DeviceConstants, CacheConstants)
- ✅ Configuration (AppConfig, Logger)

### Phase 2: Connection Layer ✅
- ✅ KafkaConnection (SASL/Plain support)
- ✅ InfluxDBConnection (time-series storage)
- ✅ RedisConnection (caching layer)
- ✅ DocumentStoreFactory (DynamoDB/MongoDB abstraction)

### Phase 3: Core Logic (Part 1) ✅
- ✅ Setpoint strategies (Jouletrack, JouleRecipe, JouleThermostat)
- ✅ Temperature selection chain (Atemp → MultiAtemp → Ra → InfluxDB)

---

## 🎯 Your Tasks (Tasks 11-20)

### Task 11: Humidity Selection Service

**Files to create:**
- `src/services/humidity/RecipeHumiditySetpointStrategy.ts`
- `src/services/humidity/AhumHumidityValueStrategy.ts`
- `src/services/humidity/HumidityFallbackStrategy.ts`
- `src/services/humidity/HumidityService.ts`

**Implementation:**

```typescript
// src/services/humidity/RecipeHumiditySetpointStrategy.ts
import { HumidityContext, HumiditySetpointResult } from '../../interface/ComfortIndexTypes';
import { RecipeApiService } from '../RecipeApiService';
import { DeviceConstants } from '../../constants/DeviceConstants';
import logger from '../../config/Logger';

class RecipeHumiditySetpointStrategy {
  async selectSetpoint(context: HumidityContext): Promise<HumiditySetpointResult> {
    const { siteId, componentId } = context;
    
    try {
      const recipeData = await RecipeApiService.fetchActiveRecipe(siteId, componentId);
      if (recipeData?.ahum_global !== undefined) {
        return {
          value: recipeData.ahum_global,
          rule: 'ahum_global_recipe',
          description: 'Using ahum_global from recipe'
        };
      }
    } catch (error) {
      logger.debug('Failed to fetch ahum_global from recipe');
    }
    
    return {
      value: DeviceConstants.DEFAULT_HUMIDITY,
      rule: 'ahum_global_default',
      description: 'Using default humidity setpoint (50%)'
    };
  }
}

export { RecipeHumiditySetpointStrategy };
```

```typescript
// src/services/humidity/AhumHumidityValueStrategy.ts
import { HumidityContext, HumidityValueResult } from '../../interface/ComfortIndexTypes';

class AhumHumidityValueStrategy {
  selectValue(context: HumidityContext): HumidityValueResult {
    const { packetData, siteId, componentId } = context;
    
    if (packetData.ahum !== undefined) {
      return {
        value: packetData.ahum,
        rule: 'ahum_parameter',
        description: 'Using ahum parameter value from packet'
      };
    }
    
    throw new Error('No ahum value found in packet');
  }
}

export { AhumHumidityValueStrategy };
```

```typescript
// src/services/humidity/HumidityFallbackStrategy.ts
import { HumidityContext, HumidityValueResult } from '../../interface/ComfortIndexTypes';

class HumidityFallbackStrategy {
  selectValue(context: HumidityContext): HumidityValueResult {
    const { packetData } = context;
    
    if (packetData.humidity !== undefined) {
      return {
        value: packetData.humidity,
        rule: 'humidity_parameter_fallback',
        description: 'Using humidity parameter as fallback (ahum not available)'
      };
    }
    
    return {
      value: 0,
      rule: 'humidity_not_available',
      description: 'No humidity data available'
    };
  }
}

export { HumidityFallbackStrategy };
```

```typescript
// src/services/humidity/HumidityService.ts
import { RecipeHumiditySetpointStrategy } from './RecipeHumiditySetpointStrategy';
import { AhumHumidityValueStrategy } from './AhumHumidityValueStrategy';
import { HumidityFallbackStrategy } from './HumidityFallbackStrategy';
import { HumidityContext, HumiditySetpointResult, HumidityValueResult } from '../../interface/ComfortIndexTypes';

class HumidityService {
  private setpointStrategy: RecipeHumiditySetpointStrategy;
  private valueStrategy: AhumHumidityValueStrategy;
  private fallbackStrategy: HumidityFallbackStrategy;
  
  constructor() {
    this.setpointStrategy = new RecipeHumiditySetpointStrategy();
    this.valueStrategy = new AhumHumidityValueStrategy();
    this.fallbackStrategy = new HumidityFallbackStrategy();
  }
  
  async selectSetpoint(context: HumidityContext): Promise<HumiditySetpointResult> {
    return await this.setpointStrategy.selectSetpoint(context);
  }
  
  selectValue(context: HumidityContext): HumidityValueResult {
    try {
      return this.valueStrategy.selectValue(context);
    } catch (error) {
      return this.fallbackStrategy.selectValue(context);
    }
  }
}

export { HumidityService };
```

### Task 12: Comfort Index Calculator

**File to create:**
- `src/services/calculation/ComfortIndexCalculator.ts`

**Implementation:**

```typescript
// src/services/calculation/ComfortIndexCalculator.ts
import { ComfortIndexResult } from '../../interface/ComfortIndexTypes';

interface ComfortIndexInput {
  setpoint: number;
  temperature: number;
  humiditySetpoint: number;
  humidity: number;
}

class ComfortIndexCalculator {
  calculate(input: ComfortIndexInput): ComfortIndexResult {
    const { setpoint, temperature, humiditySetpoint, humidity } = input;
    
    // Custom comfort index formula
    const temperatureDeviation = Math.abs(temperature - setpoint);
    const humidityDeviation = Math.abs(humidity - humiditySetpoint);
    const humidityFactor = humidity / 100;
    
    const comfortIndex = (temperatureDeviation * (1 + humidityFactor)) + 
                        (humidityDeviation * 0.5);
    
    return {
      value: Number(comfortIndex.toFixed(2)),
      formula: 'temperatureDeviation * (1 + humidityFactor) + humidityDeviation * 0.5',
      description: `Comfort index based on ${temperature}°C vs ${setpoint}°C setpoint and ${humidity}% vs ${humiditySetpoint}% humidity`
    };
  }
}

export { ComfortIndexCalculator };
```

### Task 13: Kafka Handler with Guard Decisions

**File to create:**
- `src/handlers/ComfortIndexDataHandler.ts`

**Implementation:**

```typescript
// src/handlers/ComfortIndexDataHandler.ts
import { KafkaMessage } from 'kafkajs';
import { ComfortIndexPacket } from '../interface/ComfortIndexTypes';
import { ComfortCalculationService } from '../services/ComfortCalculationService';
import { DeviceConstants } from '../constants/DeviceConstants';
import logger from '../config/Logger';

class ComfortIndexDataHandler {
  async handle(message: KafkaMessage): Promise<void> {
    try {
      // Parse packet
      const packet = this.parsePacket(message);
      
      // Guard decision #1: Status check
      if (!this.isValidStatus(packet)) {
        logger.warn({ packetId: `${packet.siteId}:${packet.deviceId}`, status: packet.status }, 
          'Packet rejected: status !== 1');
        return;
      }
      
      // Route to service
      await ComfortCalculationService.process(packet);
      
    } catch (error) {
      logger.error({ error, message: message.topic }, 'Failed to handle Kafka message');
    }
  }
  
  private parsePacket(message: KafkaMessage): ComfortIndexPacket {
    const value = message.value.toString();
    const parsed = JSON.parse(value);
    
    return {
      siteId: parsed.siteId,
      deviceId: parsed.deviceId,
      data: parsed.data || {},
      timestamp: parsed.timestamp || Date.now(),
      timestampWithTimezone: parsed.timestampWithTimezone,
      status: parsed.status || 0
    };
  }
  
  private isValidStatus(packet: ComfortIndexPacket): boolean {
    return packet.status === DeviceConstants.ACTIVE_STATUS;
  }
}

export { ComfortIndexDataHandler };
```

### Task 14: Main Orchestrator Service

**File to create:**
- `src/services/ComfortCalculationService.ts`

**Implementation:** (This is the main service that orchestrates everything)

```typescript
// src/services/ComfortCalculationService.ts
import { ComfortIndexPacket, Component, ControlParameter, SetpointResult, TemperatureResult } from '../interface/ComfortIndexTypes';
import { SetpointStrategyFactory } from './setpoint/SetpointStrategyFactory';
import { TemperatureStrategyChain } from './temperature/TemperatureStrategyChain';
import { HumidityService } from './humidity/HumidityService';
import { ComfortIndexCalculator } from './calculation/ComfortIndexCalculator';
import { DeviceMetadataService } from './DeviceMetadataService';
import { ModeService } from './ModeService';
import { InfluxWriteService } from './InfluxWriteService';
import { DecisionRulesStorageService } from './storage/DecisionRulesStorageService';
import { DeviceConstants } from '../constants/DeviceConstants';
import logger from '../config/Logger';

class ComfortCalculationService {
  private static setpointFactory = SetpointStrategyFactory;
  private static temperatureChain = new TemperatureStrategyChain();
  private static humidityService = new HumidityService();
  private static calculator = new ComfortIndexCalculator();
  
  static async process(packet: ComfortIndexPacket): Promise<void> {
    const startTime = Date.now();
    
    try {
      // Fetch component configuration
      const component = await DeviceMetadataService.fetchComponent(packet.siteId, packet.deviceId);
      
      // Get configured control
      const configuredControl = this.getConfiguredControl(component);
      if (!configuredControl) {
        logger.debug({ siteId: packet.siteId, deviceId: packet.deviceId }, 
          'No valid control parameters configured');
        return;
      }
      
      // Fetch mode
      const mode = await ModeService.fetchMode(configuredControl.deviceId, configuredControl.device_abbr);
      
      // Guard decision: Mode check
      if (mode === DeviceConstants.REJECTED_MODE) {
        logger.warn({ siteId: packet.siteId, deviceId: packet.deviceId, mode }, 
          'Packet rejected: mode=jouletrack');
        return;
      }
      
      // 1. Setpoint determination
      const setpointStrategy = this.setpointFactory.getStrategy(mode);
      const setpointResult = await setpointStrategy.calculate({
        siteId: packet.siteId,
        componentId: packet.deviceId,
        deviceType: component.deviceType,
        mode,
        packetData: packet.data
      });
      
      // 2. Temperature selection
      const temperatureResult = await this.temperatureChain.select({
        siteId: packet.siteId,
        componentId: packet.deviceId,
        packetData: packet.data
      });
      
      // 3. Humidity selection
      const humidityContext = {
        siteId: packet.siteId,
        componentId: packet.deviceId,
        packetData: packet.data
      };
      const humiditySetpointResult = await this.humidityService.selectSetpoint(humidityContext);
      const humidityValueResult = this.humidityService.selectValue(humidityContext);
      
      // 4. Comfort index calculation
      const calculationResult = this.calculator.calculate({
        setpoint: setpointResult.value,
        temperature: temperatureResult.value,
        humiditySetpoint: humiditySetpointResult.value,
        humidity: humidityValueResult.value
      });
      
      // 5. Store results
      await InfluxWriteService.writeComfortIndex({
        siteId: packet.siteId,
        componentId: packet.deviceId,
        deviceType: component.deviceType,
        mode,
        setpoint: setpointResult.value,
        temperature: temperatureResult.value,
        humidity: humidityValueResult.value,
        comfortIndex: calculationResult.value,
        timestamp: packet.timestamp
      });
      
      // 6. Store decision rules
      await DecisionRulesStorageService.store({
        siteId: packet.siteId,
        componentId: packet.deviceId,
        mode,
        deviceType: component.deviceType,
        setpointRule: setpointResult.rule,
        setpointDescription: setpointResult.description,
        actualSetpoint: setpointResult.value,
        temperatureRule: temperatureResult.rule,
        temperatureDescription: temperatureResult.description,
        actualTemperature: temperatureResult.value,
        humiditySetpointRule: humiditySetpointResult.rule,
        humidityValueRule: humidityValueResult.rule,
        humiditySetpoint: humiditySetpointResult.value,
        actualHumidity: humidityValueResult.value,
        comfortIndex: calculationResult.value,
        calculationFormula: calculationResult.formula,
        timestamp: packet.timestamp
      });
      
      logger.info({ 
        siteId: packet.siteId, 
        componentId: packet.deviceId,
        comfortIndex: calculationResult.value,
        processingTime: Date.now() - startTime 
      }, 'Comfort index calculated successfully');
      
    } catch (error) {
      logger.error({ error, siteId: packet.siteId, deviceId: packet.deviceId }, 
        'Comfort index calculation failed');
    }
  }
  
  private static getConfiguredControl(component: Component): ControlParameter | null {
    const controls = component.controls || [];
    
    // Check for changesetpoint
    const changeSetpoint = controls.find(c => c.key === 'changesetpoint');
    if (changeSetpoint?.feedbackExpression && changeSetpoint?.deviceId) {
      return changeSetpoint;
    }
    
    // Check for setvalvepos
    const setValvePos = controls.find(c => c.key === 'setvalvepos');
    if (setValvePos?.feedbackExpression && setValvePos?.deviceId) {
      return setValvePos;
    }
    
    return null;
  }
}

export { ComfortCalculationService };
```

### Task 15: Storage Services

**Files to create:**
- `src/services/InfluxWriteService.ts`
- `src/services/storage/DecisionRulesStorageService.ts`
- `src/repositories/InfluxRepository.ts`
- `src/repositories/ComponentRepository.ts`
- `src/repositories/ModeRepository.ts`
- `src/repositories/CacheRepository.ts`

**Implement these following the repository pattern from the design spec.**

### Task 16: Metrics & Health Check

**Files to create:**
- `src/services/MetricsService.ts` (Prometheus metrics)
- `src/server.ts` (Express health check server)

### Task 17: Entry Points

**Files to create:**
- `src/index.ts` (Main entry point with Kafka consumer bootstrap)
- `src/config/sentryHandler.ts` (Sentry integration)

### Task 18-20: Testing, Docker & Deployment

**Files to create:**
- Tests for all services and repositories
- `Dockerfile`
- `README.md`
- `CLAUDE.md`

---

## 📚 Key References

- **Design Spec:** `docs/superpowers/specs/2026-05-20-comfort-index-service-design.md`
- **Implementation Plan:** `docs/superpowers/plans/2026-05-20-comfort-index-service-implementation.md`
- **Interface Definitions:** `src/interface/ComfortIndexTypes.ts` (already created)

## 🎯 Success Criteria for Your Part

- ✅ All humidity selection strategies working
- ✅ Comfort index calculator implementing the formula
- ✅ Kafka handler with all 4 guard decisions
- ✅ Main orchestrator coordinating all services
- ✅ InfluxDB write service storing results
- ✅ Decision rules storage service for auditability
- ✅ Health check server responding on /health
- ✅ Kafka consumer bootstrap in index.ts
- ✅ Basic tests for critical services
- ✅ Docker build working

## 🚀 Quick Start for Codex

Use these commands in your Codex prompts:

```
"Implement Task 11: Humidity Selection Service following the handoff document"

"Implement Task 12: Comfort Index Calculator using the formula from the design spec"

"Implement Task 13: Kafka Handler with guard decisions"
```

You can reference the already-created files as patterns!

---

**Good luck with the remaining 50%! The foundation is solid and ready for you to complete.** 🎉
