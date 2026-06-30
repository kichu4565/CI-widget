import { ITemperatureSelectionStrategy } from './ITemperatureSelectionStrategy';
import { TemperatureContext, TemperatureResult } from '../../interface/ComfortIndexTypes';
import { InfluxQueryService } from '../InfluxQueryService';
import logger from '../../config/Logger';

class InfluxTemperatureStrategy implements ITemperatureSelectionStrategy {
  async select(context: TemperatureContext): Promise<TemperatureResult> {
    const { siteId, componentId } = context;

    try {
      const temperature = await InfluxQueryService.getLatestComponentField(siteId, componentId, 'temperature');

      if (temperature !== undefined) {
        return {
          value: temperature,
          rule: 'influxdb_temperature',
          description: 'Fetched from InfluxDB (no temperature in packet)'
        };
      }
    } catch (error) {
      logger.error({ error, siteId, componentId }, 'Failed to fetch temperature from InfluxDB');
    }

    throw new Error('No temperature data found in InfluxDB');
  }
}

export { InfluxTemperatureStrategy };
