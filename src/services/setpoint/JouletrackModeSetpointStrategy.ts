import { ISetpointDeterminationStrategy } from './ISetpointDeterminationStrategy';
import { SetpointContext, SetpointResult } from '../../interface/ComfortIndexTypes';
import { InfluxQueryService } from '../InfluxQueryService';
import { DeviceConstants } from '../../constants/DeviceConstants';
import logger from '../../config/Logger';

class JouletrackModeSetpointStrategy implements ISetpointDeterminationStrategy {
  async calculate(context: SetpointContext): Promise<SetpointResult> {
    const { siteId, componentId, deviceType } = context;

    if (!['ahu', 'cas', 'fcu'].includes(deviceType)) {
      throw new Error('Invalid device type for Jouletrack mode');
    }

    const thmSetpoint = await this.fetchThmSetpoint(siteId, componentId);

    return {
      value: thmSetpoint,
      rule: 'jouletrack_mode_thmsetpoint',
      description: `Using thmsetpoint for ${deviceType} in jouletrack mode`
    };
  }

  private async fetchThmSetpoint(siteId: string, componentId: string): Promise<number> {
    try {
      const thmSetpoint = await InfluxQueryService.getLatestComponentField(siteId, componentId, 'thmsetpoint');

      if (thmSetpoint !== undefined) {
        return thmSetpoint;
      }
    } catch (error) {
      logger.warn({ error, siteId, componentId }, 'Failed to fetch thmsetpoint from InfluxDB');
    }

    return DeviceConstants.DEFAULT_TEMPERATURE;
  }
}

export { JouletrackModeSetpointStrategy };
