import { ISetpointDeterminationStrategy } from './ISetpointDeterminationStrategy';
import { SetpointContext, SetpointResult, OtPanelRecipe } from '../../interface/ComfortIndexTypes';
import { RecipeApiService } from '../RecipeApiService';
import { DeviceConstants } from '../../constants/DeviceConstants';
import logger from '../../config/Logger';

class JouleRecipeModeSetpointStrategy implements ISetpointDeterminationStrategy {
  async calculate(context: SetpointContext): Promise<SetpointResult> {
    const { siteId, componentId, deviceType, packetData } = context;

    // Check for criticalAhu OT panel logic
    if (deviceType === 'criticalAhu' && packetData.otthmswstatus === 1) {
      const otPanelResult = await this.tryOtPanelRecipe(siteId, componentId);
      if (otPanelResult) return otPanelResult;
    }

    // Fallback to setpoint_global
    const setpointGlobal = await this.fetchSetpointGlobal(siteId, componentId);

    return {
      value: setpointGlobal,
      rule: 'joulerecipe_setpoint_global',
      description: 'Using setpoint_global from recipe'
    };
  }

  private async tryOtPanelRecipe(siteId: string, componentId: string): Promise<SetpointResult | null> {
    try {
      const recipe: OtPanelRecipe = await RecipeApiService.fetchOtPanelRecipe(siteId, componentId);
      if (recipe?.otpnltemp !== undefined) {
        return {
          value: recipe.otpnltemp,
          rule: 'joulerecipe_otpanel_recipe',
          description: 'Using OT panel recipe temperature'
        };
      }
    } catch (error) {
      logger.debug({ error, siteId, componentId }, 'Failed to fetch OT panel recipe');
    }
    return null;
  }

  private async fetchSetpointGlobal(siteId: string, componentId: string): Promise<number> {
    try {
      const recipeData = await RecipeApiService.fetchActiveRecipe(siteId, componentId);
      if (recipeData?.setpoint_global !== undefined) {
        return recipeData.setpoint_global;
      }
    } catch (error) {
      logger.debug({ error, siteId, componentId }, 'Failed to fetch active recipe');
    }

    return DeviceConstants.DEFAULT_TEMPERATURE;
  }
}

export { JouleRecipeModeSetpointStrategy };
