import { DeviceConstants } from '../../constants/DeviceConstants';
import logger from '../../config/Logger';
import { HumidityContext, HumiditySetpointResult } from '../../interface/ComfortIndexTypes';
import { RecipeApiService } from '../RecipeApiService';

class RecipeHumiditySetpointStrategy {
  async selectSetpoint(context: HumidityContext): Promise<HumiditySetpointResult> {
    const { siteId, componentId } = context;

    try {
      const recipeData = await RecipeApiService.fetchActiveRecipe(siteId, componentId);

      if (recipeData?.ahum_global !== undefined) {
        return {
          value: recipeData.ahum_global,
          rule: 'ahum_global_recipe',
          description: 'Using ahum_global from recipe',
        };
      }
    } catch (error) {
      logger.debug({ error, siteId, componentId }, 'Failed to fetch ahum_global from recipe');
    }

    return {
      value: DeviceConstants.DEFAULT_HUMIDITY,
      rule: 'ahum_global_default',
      description: 'Using default humidity setpoint (50%)',
    };
  }
}

export { RecipeHumiditySetpointStrategy };
