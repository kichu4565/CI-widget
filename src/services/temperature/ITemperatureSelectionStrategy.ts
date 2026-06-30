import { TemperatureContext, TemperatureResult } from '../../interface/ComfortIndexTypes';

export interface ITemperatureSelectionStrategy {
  select(context: TemperatureContext): Promise<TemperatureResult>;
}
