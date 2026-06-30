import { HumidityContext, HumiditySetpointResult, HumidityValueResult } from '../../interface/ComfortIndexTypes';
import { AhumHumidityValueStrategy } from './AhumHumidityValueStrategy';
import { HumidityFallbackStrategy } from './HumidityFallbackStrategy';
import { RecipeHumiditySetpointStrategy } from './RecipeHumiditySetpointStrategy';

class HumidityService {
  private setpointStrategy: RecipeHumiditySetpointStrategy;
  private valueStrategy: AhumHumidityValueStrategy;
  private fallbackStrategy: HumidityFallbackStrategy;

  constructor() {
    this.setpointStrategy = new RecipeHumiditySetpointStrategy();
    this.valueStrategy = new AhumHumidityValueStrategy();
    this.fallbackStrategy = new HumidityFallbackStrategy();
  }

  async selectSetpoint(context: HumidityContext): Promise<HumiditySetpointResult> {
    return await this.setpointStrategy.selectSetpoint(context);
  }

  selectValue(context: HumidityContext): HumidityValueResult {
    try {
      return this.valueStrategy.selectValue(context);
    } catch {
      return this.fallbackStrategy.selectValue(context);
    }
  }
}

export { HumidityService };
