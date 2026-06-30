import { HumidityContext, HumidityValueResult } from '../../interface/ComfortIndexTypes';

class AhumHumidityValueStrategy {
  selectValue(context: HumidityContext): HumidityValueResult {
    const { packetData } = context;

    if (packetData.ahum !== undefined) {
      return {
        value: Number(packetData.ahum),
        rule: 'ahum_parameter',
        description: 'Using ahum parameter value from packet',
      };
    }

    throw new Error('No ahum value found in packet');
  }
}

export { AhumHumidityValueStrategy };
