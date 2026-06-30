import { HumidityContext, HumidityValueResult } from '../../interface/ComfortIndexTypes';

class HumidityFallbackStrategy {
  selectValue(context: HumidityContext): HumidityValueResult {
    const { packetData } = context;

    if (packetData.humidity !== undefined) {
      return {
        value: Number(packetData.humidity),
        rule: 'humidity_parameter_fallback',
        description: 'Using humidity parameter as fallback (ahum not available)',
      };
    }

    return {
      value: 0,
      rule: 'humidity_not_available',
      description: 'No humidity data available',
    };
  }
}

export { HumidityFallbackStrategy };
