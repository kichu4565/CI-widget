import { ComfortIndexResult } from '../../interface/ComfortIndexTypes';
import { DeviceType } from '../../interface/ComfortIndexTypes';

export interface ComfortIndexInput {
  setpoint: number;
  temperature: number;
  humiditySetpoint: number;
  humidity: number;
  deviceType?: DeviceType;
}

class ComfortIndexCalculator {
  calculate(input: ComfortIndexInput): ComfortIndexResult {
    const { setpoint, temperature, humiditySetpoint, humidity, deviceType } = input;

    // Determine AHU type and thresholds
    const isCriticalAhu = deviceType === 'criticalAhu';
    const hasHumidity = humidity !== null && humidity !== undefined;

    // Set thresholds based on AHU type
    const tempTolerance = isCriticalAhu ? 2 : 4; // τ_T: ±2°C for critical, ±4°C for standard
    const humidityTolerance = 5; // τ_RH: ±5% for both types

    // Calculate Temperature Comfort Index (TCI_n)
    const tempDeviation = Math.abs(temperature - setpoint);
    const tempExcess = Math.max(0, tempDeviation - tempTolerance);
    const tempToleranceRange = isCriticalAhu ? tempTolerance : (2 * tempTolerance);
    const tciN = Math.min(tempExcess / tempToleranceRange, 1); // Clamp between 0 and 1
    const tScore = (1 - tciN) * 100;

    let comfortIndex: number;
    let formula: string;

    if (!hasHumidity) {
      // T-Only AHU (no RH sensor)
      comfortIndex = tScore;
      formula = `T_score = (1 - clamp(|${temperature} - ${setpoint}| - ${tempTolerance}°C| / ${tempToleranceRange}°C, 0, 1)) × 100`;
    } else if (isCriticalAhu) {
      // Critical AHU: Multiplicative formula
      const humidityDeviation = Math.abs(humidity - humiditySetpoint);
      const humidityExcess = Math.max(0, humidityDeviation - humidityTolerance);
      const hciN = Math.min(humidityExcess / humidityTolerance, 1); // Clamp between 0 and 1
      const rhScore = (1 - hciN) * 100;

      comfortIndex = (tScore * rhScore) / 100;
      formula = `Critical: T_score(${tScore.toFixed(1)}) × RH_score(${rhScore.toFixed(1)}) / 100`;
    } else {
      // Standard AHU: Weighted blend (60% temperature, 40% humidity)
      const humidityDeviation = Math.abs(humidity - humiditySetpoint);
      const humidityExcess = Math.max(0, humidityDeviation - humidityTolerance);
      const humidityToleranceRange = 2 * humidityTolerance;
      const hciN = Math.min(humidityExcess / humidityToleranceRange, 1); // Clamp between 0 and 1
      const rhScore = (1 - hciN) * 100;

      comfortIndex = (0.6 * tScore) + (0.4 * rhScore);
      formula = `Standard: 0.6 × T_score(${tScore.toFixed(1)}) + 0.4 × RH_score(${rhScore.toFixed(1)})`;
    }

    return {
      value: Number(comfortIndex.toFixed(2)),
      formula: formula,
      description: `${isCriticalAhu ? 'Critical' : 'Standard'} AHU Comfort Index: ${comfortIndex.toFixed(1)}% (T: ${temperature}°C vs ${setpoint}°C, RH: ${humidity}% vs ${humiditySetpoint}%)`,
    };
  }
}

export { ComfortIndexCalculator };
