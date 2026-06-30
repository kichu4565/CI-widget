import { describe, expect, it } from 'vitest';
import { HumidityService } from '../../src/services/humidity/HumidityService';

describe('HumidityService', () => {
  it('selects ahum as the preferred humidity value', () => {
    const service = new HumidityService();

    const result = service.selectValue({
      siteId: 'site-1',
      componentId: 'ahu-1',
      packetData: { ahum: 55, humidity: 45 },
    });

    expect(result).toMatchObject({
      value: 55,
      rule: 'ahum_parameter',
    });
  });

  it('falls back to humidity when ahum is not available', () => {
    const service = new HumidityService();

    const result = service.selectValue({
      siteId: 'site-1',
      componentId: 'ahu-1',
      packetData: { humidity: 45 },
    });

    expect(result).toMatchObject({
      value: 45,
      rule: 'humidity_parameter_fallback',
    });
  });

  it('returns a not-available decision when no humidity values exist', () => {
    const service = new HumidityService();

    const result = service.selectValue({
      siteId: 'site-1',
      componentId: 'ahu-1',
      packetData: {},
    });

    expect(result).toMatchObject({
      value: 0,
      rule: 'humidity_not_available',
    });
  });
});
