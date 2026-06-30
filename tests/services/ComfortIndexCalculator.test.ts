import { describe, expect, it } from 'vitest';
import { ComfortIndexCalculator } from '../../src/services/calculation/ComfortIndexCalculator';

describe('ComfortIndexCalculator', () => {
  it('calculates comfort index with temperature and humidity deviations for standard AHU', () => {
    const calculator = new ComfortIndexCalculator();

    const result = calculator.calculate({
      setpoint: 24,
      temperature: 26,
      humiditySetpoint: 50,
      humidity: 60,
      deviceType: 'ahu', // Standard AHU
    });

    // Standard AHU: 0.6 × T_score + 0.4 × RH_score
    // T_excess = max(0, |26-24| - 4) = 0, T_score = 100
    // RH_excess = max(0, |60-50| - 5) = 5, RH_score = 50
    // Comfort = 0.6 × 100 + 0.4 × 50 = 80
    expect(result.value).toBe(80);
    expect(result.formula).toContain('Standard');
    expect(result.formula).toContain('T_score(100.0)');
    expect(result.formula).toContain('RH_score(50.0)');
  });

  it('calculates comfort index for critical AHU with multiplicative formula', () => {
    const calculator = new ComfortIndexCalculator();

    const result = calculator.calculate({
      setpoint: 24,
      temperature: 27, // Creates excess: |27-24| - 2 = 1
      humiditySetpoint: 50,
      humidity: 55, // Creates excess: |55-50| - 5 = 0 (no excess)
      deviceType: 'criticalAhu', // Critical AHU
    });

    // Critical AHU: T_score × RH_score / 100
    // T_excess = max(0, |27-24| - 2) = 1, TCI = 1/2 = 0.5, T_score = 50
    // RH_excess = max(0, |55-50| - 5) = 0, HCI = 0/5 = 0, RH_score = 100
    // Comfort = 50 × 100 / 100 = 50
    expect(result.value).toBe(50);
    expect(result.formula).toContain('Critical');
    expect(result.formula).toContain('T_score(50.0)');
    expect(result.formula).toContain('RH_score(100.0)');
  });

  it('calculates comfort index for T-only AHU (no humidity)', () => {
    const calculator = new ComfortIndexCalculator();

    const result = calculator.calculate({
      setpoint: 24,
      temperature: 27,
      humiditySetpoint: 50,
      humidity: null, // No humidity sensor
      deviceType: 'ahu',
    });

    // T-only AHU: T_score only
    // T_excess = max(0, |27-24| - 4) = 0, T_score = 100
    expect(result.value).toBe(100);
    expect(result.formula).toContain('T_score');
  });
});
