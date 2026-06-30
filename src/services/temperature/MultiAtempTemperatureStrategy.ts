import { ITemperatureSelectionStrategy } from './ITemperatureSelectionStrategy';
import { TemperatureContext, TemperatureResult } from '../../interface/ComfortIndexTypes';

class MultiAtempTemperatureStrategy implements ITemperatureSelectionStrategy {
  async select(context: TemperatureContext): Promise<TemperatureResult> {
    const { packetData } = context;

    const atempValues = this.extractAtempValues(packetData);
    if (atempValues.length === 0) {
      throw new Error('No multiple atemp values found');
    }

    const averageAtemp = atempValues.reduce((sum, val) => sum + val, 0) / atempValues.length;

    return {
      value: averageAtemp,
      rule: 'atemp_multiple_average',
      description: `Average of ${atempValues.length} atemp values: ${atempValues.join(', ')}`
    };
  }

  private extractAtempValues(data: Record<string, any>): number[] {
    const atempValues: number[] = [];
    let index = 1;

    while (data[`atemp${index}`] !== undefined) {
      const value = Number(data[`atemp${index}`]);
      if (!isNaN(value)) {
        atempValues.push(value);
      }
      index++;
    }

    return atempValues;
  }
}

export { MultiAtempTemperatureStrategy };
