import { SetpointContext, SetpointResult } from '../../interface/ComfortIndexTypes';

export interface ISetpointDeterminationStrategy {
  calculate(context: SetpointContext): Promise<SetpointResult>;
}
