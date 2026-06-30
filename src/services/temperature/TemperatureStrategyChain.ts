import { ITemperatureSelectionStrategy } from './ITemperatureSelectionStrategy';
import { TemperatureContext, TemperatureResult } from '../../interface/ComfortIndexTypes';
import { AtempTemperatureStrategy } from './AtempTemperatureStrategy';
import { MultiAtempTemperatureStrategy } from './MultiAtempTemperatureStrategy';
import { RaTemperatureStrategy } from './RaTemperatureStrategy';
import { InfluxTemperatureStrategy } from './InfluxTemperatureStrategy';
import logger from '../../config/Logger';

class TemperatureStrategyChain implements ITemperatureSelectionStrategy {
  private strategies: ITemperatureSelectionStrategy[];

  constructor() {
    // Priority order
    this.strategies = [
      new AtempTemperatureStrategy(),
      new MultiAtempTemperatureStrategy(),
      new RaTemperatureStrategy(),
      new InfluxTemperatureStrategy()
    ];
  }

  async select(context: TemperatureContext): Promise<TemperatureResult> {
    const errors: Error[] = [];

    for (const strategy of this.strategies) {
      try {
        return await strategy.select(context);
      } catch (error) {
        errors.push(error as Error);
        logger.debug({ error: error as Error, strategy: strategy.constructor.name }, 'Temperature strategy failed, trying next');
        continue;
      }
    }

    throw new Error(`All temperature strategies failed: ${errors.map(e => e.message).join(', ')}`);
  }
}

export { TemperatureStrategyChain };
