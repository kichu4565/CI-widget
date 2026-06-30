import { ITemperatureSelectionStrategy } from './ITemperatureSelectionStrategy';
import { TemperatureContext, TemperatureResult } from '../../interface/ComfortIndexTypes';

class AtempTemperatureStrategy implements ITemperatureSelectionStrategy {
  async select(context: TemperatureContext): Promise<TemperatureResult> {
    const { packetData } = context;

    if (packetData.atemp !== undefined) {
      return {
        value: packetData.atemp,
        rule: 'atemp_single',
        description: 'Using single atemp value from packet'
      };
    }

    throw new Error('No atemp value found in packet');
  }
}

export { AtempTemperatureStrategy };
