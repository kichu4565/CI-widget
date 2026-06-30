import { ISetpointDeterminationStrategy } from './ISetpointDeterminationStrategy';
import { JouletrackModeSetpointStrategy } from './JouletrackModeSetpointStrategy';
import { JouleRecipeModeSetpointStrategy } from './JouleRecipeModeSetpointStrategy';
import { JouleThermostatModeSetpointStrategy } from './JouleThermostatModeSetpointStrategy';

class SetpointStrategyFactory {
  static getStrategy(mode: string): ISetpointDeterminationStrategy {
    switch (mode) {
      case 'jouletrack':
        return new JouletrackModeSetpointStrategy();
      case 'joulerecipe':
        return new JouleRecipeModeSetpointStrategy();
      case 'joulethermostat':
        return new JouleThermostatModeSetpointStrategy();
      default:
        throw new Error(`Unsupported mode: ${mode}`);
    }
  }
}

export { SetpointStrategyFactory };
