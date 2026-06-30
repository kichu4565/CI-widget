# Comfort Index Service - Formulas & Decision Tree

> **Purpose**: Calculate how well HVAC equipment maintains desired temperature and humidity conditions.

---

## Quick Summary

The Comfort Index is a **0-100% score** where:
- **100%** = Perfect comfort (exactly at setpoint)
- **0%** = Very poor comfort (far outside acceptable range)
- Higher score = Better comfort performance

---

## Part 1: The Formula

### Inputs Required

| Input | Symbol | Description | Source |
|-------|--------|-------------|--------|
| Temperature Setpoint | `SP_T` | Desired temperature | From recipe/thermostat |
| Actual Temperature | `T_actual` | Measured room temperature | From packet (`atemp`, `atemp1-3`, `ra`) |
| Humidity Setpoint | `SP_RH` | Desired humidity % | From recipe (`ahum_global`) |
| Actual Humidity | `RH_actual` | Measured humidity % | From packet (`ahum`) |
| Device Type | - | `criticalAhu` or standard | From component metadata |

---

### Step 1: Temperature Comfort Score (T_score)

**Formula:**
```
T_deviation = |T_actual - SP_T|           // How far off are we?
T_excess = max(0, T_deviation - τ_T)      // Excess beyond tolerance
T_CI = min(T_excess / T_range, 1)        // Normalize to 0-1
T_score = (1 - T_CI) × 100                // Convert to percentage
```

**Where:**
- `τ_T` (tau_T) = Temperature tolerance threshold
  - **Critical AHU**: ±2°C
  - **Standard AHU**: ±4°C
- `T_range` = Maximum range for scoring
  - **Critical AHU**: 2°C (same as tolerance)
  - **Standard AHU**: 8°C (2 × tolerance)

**Examples:**

| Device Type | Setpoint | Actual | Deviation | T_excess | T_CI | T_score |
|-------------|----------|--------|-----------|----------|------|---------|
| Critical AHU | 24°C | 25°C | 1°C | 0°C | 0 | **100%** |
| Critical AHU | 24°C | 27°C | 3°C | 1°C | 0.5 | **50%** |
| Critical AHU | 24°C | 29°C | 5°C | 3°C | 1.5 → 1 | **0%** |
| Standard AHU | 24°C | 26°C | 2°C | 0°C | 0 | **100%** |
| Standard AHU | 24°C | 29°C | 5°C | 1°C | 0.125 | **87.5%** |

---

### Step 2: Humidity Comfort Score (RH_score)

**Formula:**
```
RH_deviation = |RH_actual - SP_RH|        // How far off are we?
RH_excess = max(0, RH_deviation - 5%)      // 5% tolerance for all
RH_CI = min(RH_excess / RH_range, 1)       // Normalize to 0-1
RH_score = (1 - RH_CI) × 100               // Convert to percentage
```

**Where:**
- `τ_RH` = 5% (same for all device types)
- `RH_range` = 10% for Standard AHU, 5% for Critical AHU

**Examples:**

| Setpoint | Actual | Deviation | RH_excess | RH_CI | RH_score |
|----------|--------|-----------|-----------|-------|----------|
| 50% | 52% | 2% | 0% | 0 | **100%** |
| 50% | 57% | 7% | 2% | 0.2 (Standard) | **80%** |
| 50% | 60% | 10% | 5% | 0.5 (Standard) | **50%** |

---

### Step 3: Final Comfort Index

The final score depends on device type and whether humidity is available:

#### A) Temperature-Only (No RH Sensor)
```
Comfort Index = T_score
```

#### B) Critical AHU (Multiplicative Formula)
```
Comfort Index = (T_score × RH_score) / 100
```
> **Why?** Critical spaces (hospitals, labs) need BOTH temperature AND humidity to be perfect.

#### C) Standard AHU (Weighted Average)
```
Comfort Index = (0.6 × T_score) + (0.4 × RH_score)
```
> **Why?** Temperature matters more (60%) than humidity (40%) for regular comfort.

---

## Part 2: Decision Tree

### Overall Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                      KAFKA PACKET ARRIVES                         │
│                  {siteId, deviceId, data, timestamp}              │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             ▼
        ┌───────────────────────────────────────────┐
        │  Step 1: Fetch Component Metadata         │
        │  - Device type (criticalAhu/ahu/fcu/cas) │
        │  - Control parameters                     │
        └───────────────┬───────────────────────────┘
                        │
                        ▼
        ┌───────────────────────────────────────────┐
        │  VALIDATE: Is device type valid?           │
        │  Must be: criticalAhu, ahu, fcu, or cas   │
        └───────────────┬───────────────────────────┘
               │                    │
         ❌ Invalid               ✅ Valid
               │                    │
               ▼                    ▼
          REJECT        ┌──────────────────────────┐
                        │ Step 2: Find Control Param │
                        │ Priority:                  │
                        │ 1. changesetpoint          │
                        │ 2. thmchangesetpoint       │
                        │ 3. setvalvepos             │
                        └──────────────┬─────────────┘
                                       │
                                       ▼
                        ┌─────────────────────────────────┐
                        │ VALIDATE: Has control parameter? │
                        └──────────────┬──────────────────┘
                               │                │
                         ❌ None            ✅ Found
                               │                │
                               ▼                ▼
                          REJECT    ┌────────────────────────┐
                                     │ Step 3: Determine Mode │
                                     │ - From device_abbr      │
                                     │ - Modes: joulerecipe,   │
                                     │   joulethermostat,      │
                                     │   jouletrack, blocked    │
                                     └────────────┬─────────────┘
                                                   │
                                                   ▼
                                ┌───────────────────────────────────┐
                                │ VALIDATE: Is mode supported?      │
                                │ Must be: joulerecipe,             │
                                │          joulethermostat,         │
                                │          jouletrack                │
                                │ (blocked is rejected)             │
                                └──────────────┬────────────────────┘
                                       │                  │
                                 ❌ Blocked/Other      ✅ Supported
                                       │                  │
                                       ▼                  ▼
                                  REJECT   ┌──────────────────────────┐
                                            │ Step 4: Get Setpoint (SP_T)│
                                            │ By Mode:                   │
                                            │                           │
                                            │ ┌─jouletrack:              │
                                            │ │  thmsetpoint             │
                                            │ │                          │
                                            │ ├─joulerecipe:             │
                                            │ │  if criticalAhu +       │
                                            │ │  otthmswstatus=1:        │
                                            │ │    otpnltemp             │
                                            │ │  else:                   │
                                            │ │    setpoint_global       │
                                            │ │                          │
                                            │ └─joulethermostat:         │
                                            │    if criticalAhu +       │
                                            │    otthmswstatus=1:        │
                                            │      otpnltemp            │
                                            │    else if thermostat     │
                                            │    measurement exists:     │
                                            │      thermostat setpoint   │
                                            │    else:                  │
                                            │      fallback (24°C)       │
                                            └────────────┬───────────────┘
                                                       │
                                                       ▼
                                    ┌──────────────────────────────────┐
                                    │ Step 5: Get Actual Temperature     │
                                    │ Chain of Responsibility:           │
                                    │                                    │
                                    │ 1. atemp (single)                  │
                                    │ 2. atemp1, atemp2, atemp3 (avg)   │
                                    │ 3. ra parameter                    │
                                    │ 4. InfluxDB historical            │
                                    └────────────┬───────────────────────┘
                                               │
                                               ▼
                                    ┌──────────────────────────────────┐
                                    │ Step 6: Get Humidity Values       │
                                    │                                    │
                                    │ Setpoint (SP_RH):                 │
                                    │ - ahum_global from recipe         │
                                    │ - Default: 50%                    │
                                    │                                    │
                                    │ Actual (RH_actual):               │
                                    │ - ahum from packet                │
                                    │ - Default: null (T-only mode)     │
                                    └────────────┬───────────────────────┘
                                               │
                                               ▼
                                    ┌──────────────────────────────────┐
                                    │ Step 7: Calculate Comfort Index  │
                                    │ - Apply formula based on type     │
                                    │ - Generate result description     │
                                    └────────────┬───────────────────────┘
                                               │
                                               ▼
                                    ┌──────────────────────────────────┐
                                    │ Step 8: Write to InfluxDB         │
                                    │ - Store all decision rules        │
                                    │ - Store calculated index          │
                                    └────────────┬───────────────────────┘
                                               │
                                               ▼
                                    ┌──────────────────────────────────┐
                                    │ Step 9: Store Decision Rules     │
                                    │ - Audit trail for debugging      │
                                    └────────────┬───────────────────────┘
                                               │
                                               ▼
                                          ✅ DONE
```

---

## Part 3: Mode-Specific Setpoint Logic

### Jouletrack Mode
**For**: `ahu`, `fcu`, `cas` devices

```
┌─────────────────────────────────┐
│ Try: thmsetpoint from InfluxDB  │
└──────────────┬──────────────────┘
               │
     ┌─────────┴─────────┐
     │                   │
  ✅ Found            ❌ Not found
     │                   │
     │                   ▼
     │          ┌──────────────────┐
     │          │ Use default: 24°C│
     │          └──────────────────┘
     ▼
Use thmsetpoint
```

### JouleRecipe Mode
**For**: All device types including `criticalAhu`

```
┌──────────────────────────────────────────┐
│ Is: criticalAhu AND otthmswstatus = 1?   │
└──────────────┬───────────────────────────┘
               │
     ┌─────────┴─────────┐
     │                   │
   ✅ Yes              ❌ No
     │                   │
     ▼                   ▼
┌─────────────────┐  ┌──────────────────┐
│ Try: otpnltemp  │  │ Try:             │
│ from OT panel   │  │ setpoint_global  │
│     recipe      │  │ from active      │
└────────┬────────┘  │ recipe           │
         │           └─────────┬────────┘
         │                    │
    ┌────┴────┐         ┌─────┴─────┐
    │         │         │           │
  ✅ Found   ❌ Not    ✅ Found    ❌ Not
    │         found     │        found
    │         │         │           │
    │         ▼         │           ▼
    │    ┌──────────┐  │    ┌──────────┐
    │    │ Default: │  │    │ Default: │
    │    │  24°C    │  │    │  24°C    │
    │    └──────────┘  │    └──────────┘
    ▼                  ▼
Use otpnltemp    Use setpoint_global
```

### JouleThermostat Mode
**For**: All device types including `criticalAhu`

```
┌──────────────────────────────────────────┐
│ Is: criticalAhu AND otthmswstatus = 1?   │
└──────────────┬───────────────────────────┘
               │
     ┌─────────┴─────────┐
     │                   │
   ✅ Yes              ❌ No
     │                   │
     ▼                   ▼
┌─────────────────┐  ┌──────────────────────────────┐
│ Try: otpnltemp  │  │ Try: Thermostat measurement   │
│ from OT panel   │  │ setpoint from iot-metrics     │
│     recipe      │  │ (active thermal recipe)       │
└────────┬────────┘  └──────────────┬───────────────┘
         │                          │
    ┌────┴────┐              ┌───────┴───────┐
    │         │              │               │
  ✅ Found   ❌ Not        ✅ Found        ❌ Not
    │      found            │           found
    │         │              │               │
    │         ▼              │               ▼
    │    ┌──────────┐       │        ┌──────────────┐
    │    │ Try:     │       │        │ Try:          │
    │    │ Thermostat│       │        │ Thermostat    │
    │    │ measurement│       │        │ setpoint      │
    │    │ setpoint  │       │        │ from InfluxDB │
    │    └────┬─────┘       │        └───────┬───────┘
    │         │             │                │
    │    ┌────┴────┐        │           ┌────┴────┐
    │    │         │        │           │         │
    │  ✅ Found   ❌ Not    │         ✅ Found   ❌ Not
    │    │      found      │           │      found
    │    │         │       │           │         │
    │    │         ▼       │           │         ▼
    │    │    ┌──────────┐ │           │    ┌──────────┐
    │    │    │ Default: │ │           │    │ Default: │
    │    │    │  24°C    │ │           │    │  24°C    │
    │    │    └──────────┘ │           │    └──────────┘
    ▼         ▼             ▼            ▼         ▼
Use otpnltemp or thermostat setpoint or default
```

---

## Part 4: Temperature Selection Chain

```
┌──────────────────────────────────────────┐
│        Strategy 1: Single Atemp          │
│  Check: packetData.atemp exists?         │
└──────────────┬───────────────────────────┘
               │
         ┌─────┴─────┐
         │           │
       ✅ Yes        ❌ No
         │           │
         ▼           ▼
    Use atemp   ┌────────────────────────────────┐
                │ Strategy 2: Multiple Atemp     │
                │ Check: atemp1, atemp2, atemp3  │
                │ Calculate: Average of available │
                └──────────────┬─────────────────┘
                               │
                         ┌─────┴─────┐
                         │           │
                       ✅ Found     ❌ None
                         │           │
                         ▼           ▼
                 Use average   ┌─────────────────────────┐
                                │ Strategy 3: RA Param   │
                                │ Check: packetData.ra   │
                                └──────────────┬──────────┘
                                               │
                                         ┌─────┴─────┐
                                         │           │
                                       ✅ Found     ❌ None
                                         │           │
                                         ▼           ▼
                                     Use ra    ┌───────────────────────┐
                                                 │ Strategy 4: InfluxDB │
                                                 │ Query historical data │
                                                 │ (last 5 minutes)      │
                                                 └───────────┬───────────┘
                                                             │
                                                      ┌──────┴──────┐
                                                      │             │
                                                    ✅ Found       ❌ None
                                                      │             │
                                                      ▼             ▼
                                                Use value    Throw Error
```

---

## Part 5: Humidity Selection

### Humidity Setpoint (SP_RH)

```
┌──────────────────────────────────────────┐
│ Try: ahum_global from active recipe     │
└──────────────┬───────────────────────────┘
               │
         ┌─────┴─────┐
         │           │
       ✅ Found     ❌ Error
         │           │
         ▼           ▼
   Use value    Use default: 50%
```

### Humidity Actual (RH_actual)

```
┌──────────────────────────────────────────┐
│ Try: ahum from packet                     │
└──────────────┬───────────────────────────┘
               │
         ┌─────┴─────┐
         │           │
       ✅ Found     ❌ Missing
         │           │
         ▼           ▼
   Use value    Return null (T-only mode)
```

---

## Part 6: Rejection Reasons

Packets are rejected (not processed) at these stages:

| Step | Rejection Reason | Metric Label |
|------|------------------|--------------|
| 1 | Component metadata not found | `component_metadata` |
| 2 | Invalid device type (not in valid list) | `device_type` |
| 3 | No valid control parameters configured | `control_parameter` |
| 4 | Mode = `blocked` | `mode_blocked` |
| 4 | Mode not supported | `mode_unsupported` |

---

## Part 7: Constants

| Constant | Value | Description |
|----------|-------|-------------|
| `DEFAULT_TEMPERATURE` | 24°C | Fallback when setpoint unavailable |
| `DEFAULT_HUMIDITY` | 50% | Fallback when humidity setpoint unavailable |
| Critical AHU Temperature Tolerance | ±2°C | Acceptable range for critical spaces |
| Standard AHU Temperature Tolerance | ±4°C | Acceptable range for standard spaces |
| Humidity Tolerance | ±5% | Acceptable range for all types |

---

## Examples

### Example 1: Perfect Critical AHU
```
Inputs:
- Device Type: criticalAhu
- Mode: joulerecipe
- Setpoint (SP_T): 22°C
- Actual Temp: 22°C
- Humidity Setpoint (SP_RH): 50%
- Actual Humidity: 50%

Calculation:
- T_deviation = |22 - 22| = 0°C
- T_excess = max(0, 0 - 2) = 0°C
- T_CI = 0 / 2 = 0
- T_score = (1 - 0) × 100 = 100%

- RH_deviation = |50 - 50| = 0%
- RH_excess = max(0, 0 - 5) = 0%
- RH_CI = 0 / 5 = 0
- RH_score = (1 - 0) × 100 = 100%

Final (Critical AHU multiplicative):
= (100 × 100) / 100 = 100%
```

### Example 2: Standard AHU with Slight Deviation
```
Inputs:
- Device Type: ahu (standard)
- Mode: jouletrack
- Setpoint (SP_T): 24°C
- Actual Temp: 26°C
- Humidity Setpoint (SP_RH): 50%
- Actual Humidity: 55%

Calculation:
- T_deviation = |26 - 24| = 2°C
- T_excess = max(0, 2 - 4) = 0°C (within tolerance)
- T_CI = 0 / 8 = 0
- T_score = (1 - 0) × 100 = 100%

- RH_deviation = |55 - 50| = 5%
- RH_excess = max(0, 5 - 5) = 0% (within tolerance)
- RH_CI = 0 / 10 = 0
- RH_score = (1 - 0) × 100 = 100%

Final (Standard weighted):
= (0.6 × 100) + (0.4 × 100) = 100%
```

### Example 3: Critical AHU with Poor Performance
```
Inputs:
- Device Type: criticalAhu
- Setpoint (SP_T): 22°C
- Actual Temp: 27°C
- Humidity Setpoint (SP_RH): 50%
- Actual Humidity: 60%

Calculation:
- T_deviation = |27 - 22| = 5°C
- T_excess = max(0, 5 - 2) = 3°C (exceeds tolerance)
- T_CI = 3 / 2 = 1.5 → clamped to 1
- T_score = (1 - 1) × 100 = 0%

- RH_deviation = |60 - 50| = 10%
- RH_excess = max(0, 10 - 5) = 5%
- RH_CI = 5 / 5 = 1
- RH_score = (1 - 1) × 100 = 0%

Final (Critical AHU multiplicative):
= (0 × 0) / 100 = 0%
```

### Example 4: Temperature-Only AHU
```
Inputs:
- Device Type: fcu
- Setpoint (SP_T): 24°C
- Actual Temp: 27°C
- Humidity: Not available (no sensor)

Calculation:
- T_deviation = |27 - 24| = 3°C
- T_excess = max(0, 3 - 4) = 0°C (within tolerance)
- T_CI = 0 / 8 = 0
- T_score = (1 - 0) × 100 = 100%

Final (T-only):
= T_score = 100%
```

---

## Code References

| Logic | File | Lines |
|-------|------|-------|
| Main formula | `ComfortIndexCalculator.ts` | 13-64 |
| Processing flow | `ComfortCalculationService.ts` | 20-257 |
| Temperature chain | `TemperatureStrategyChain.ts` | 14-19 |
| Setpoint strategies | `SetpointStrategyFactory.ts` | 7-19 |
| Humidity logic | `HumidityService.ts` | 6-28 |

---

*Last Updated: 2024-06-24*
*Service: comfort-index-service*
*Version: 1.0*
