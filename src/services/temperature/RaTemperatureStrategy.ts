import { ITemperatureSelectionStrategy } from './ITemperatureSelectionStrategy';
import { TemperatureContext, TemperatureResult } from '../../interface/ComfortIndexTypes';

class RaTemperatureStrategy implements ITemperatureSelectionStrategy {
  async select(context: TemperatureContext): Promise<TemperatureResult> {
    const { packetData } = context;

    if (packetData.ra !== undefined) {
      return {
        value: packetData.ra,
        rule: 'ra_parameter',
        description: 'Using ra parameter as temperature (atemp not available)'
      };
    }

    throw new Error('No ra value found in packet');
  }
}

export { RaTemperatureStrategy };
