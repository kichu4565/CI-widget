import { ISetpointDeterminationStrategy } from './ISetpointDeterminationStrategy';
import { SetpointContext, SetpointResult, OtPanelRecipe } from '../../interface/ComfortIndexTypes';
import { InfluxQueryService } from '../InfluxQueryService';
import { IotInfluxQueryService } from '../IotInfluxQueryService';
import { RecipeApiService } from '../RecipeApiService';
import { RecipeRepository } from '../../repositories/RecipeRepository';
import { DeviceConstants } from '../../constants/DeviceConstants';
import logger from '../../config/Logger';

class JouleThermostatModeSetpointStrategy implements ISetpointDeterminationStrategy {
  async calculate(context: SetpointContext): Promise<SetpointResult> {
    const { siteId, componentId, deviceType, packetData } = context;

    // Check for criticalAhu OT panel logic
    if (deviceType === 'criticalAhu' && packetData.otthmswstatus === 1) {
      const otPanelResult = await this.tryOtPanelRecipe(siteId, componentId);
      if (otPanelResult) return otPanelResult;
    }

    // OT panel not configured: read the latest setpoint from the iot-metrics
    // thermostat measurement for the component's active thermal recipe
    // (same query the Grafana "Thermostat Temperature State" panel uses).
    const thermostatMeasurementResult = await this.tryThermostatMeasurement(siteId, componentId);
    if (thermostatMeasurementResult) return thermostatMeasurementResult;

    // Fallback to thermostat setpoint
    const thermostatSetpoint = await this.fetchThermostatSetpoint(siteId, componentId);

    return {
      value: thermostatSetpoint,
      rule: 'joulethermostat_setpoint',
      description: 'Using thermostat setpoint from InfluxDB'
    };
  }

  private async tryOtPanelRecipe(siteId: string, componentId: string): Promise<SetpointResult | null> {
    try {
      const recipe: OtPanelRecipe = await RecipeApiService.fetchOtPanelRecipe(siteId, componentId);
      if (recipe?.otpnltemp !== undefined) {
        return {
          value: recipe.otpnltemp,
          rule: 'joulethermostat_otpanel_recipe',
          description: 'Using OT panel recipe temperature'
        };
      }
    } catch (error) {
      logger.debug({ error, siteId, componentId }, 'Failed to fetch OT panel recipe');
    }
    return null;
  }

  private async tryThermostatMeasurement(siteId: string, componentId: string): Promise<SetpointResult | null> {
    try {
      const recipe = await RecipeRepository.findActiveThermostatRecipe(siteId, componentId);

      if (!recipe) {
        return null;
      }

      const setpoint = await IotInfluxQueryService.getLatestThermostatSetpoint(siteId, recipe.rid);

      if (setpoint === undefined) {
        return null;
      }

      return {
        value: setpoint,
        rule: 'joulethermostat_thermostat_measurement',
        description: `Using thermostat measurement setpoint for recipe ${recipe.rid}`
      };
    } catch (error) {
      logger.warn({ err: error, siteId, componentId }, 'Failed to fetch setpoint from thermostat measurement');
      return null;
    }
  }

  private async fetchThermostatSetpoint(siteId: string, componentId: string): Promise<number> {
    try {
      const setpoint = await InfluxQueryService.getLatestComponentField(siteId, componentId, 'setpoint', '-5m');

      if (setpoint !== undefined) {
        return setpoint;
      }
    } catch (error) {
      logger.warn({ error, siteId, componentId }, 'Failed to fetch thermostat setpoint from InfluxDB');
    }

    return DeviceConstants.DEFAULT_TEMPERATURE;
  }
}

export { JouleThermostatModeSetpointStrategy };
