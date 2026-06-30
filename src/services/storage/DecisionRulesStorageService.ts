import { Point } from '@influxdata/influxdb-client';
import logger from '../../config/Logger';
import { DecisionRulesData } from '../../interface/ComfortIndexTypes';
import { InfluxRepository } from '../../repositories/InfluxRepository';

class DecisionRulesStorageService {
  private static repository = new InfluxRepository();

  static async store(data: DecisionRulesData): Promise<void> {
    // Validate timestamp type and value before processing
    const timestamp = Number(data.timestamp);

    if (typeof data.timestamp !== 'number' || isNaN(timestamp) || timestamp <= 0) {
      logger.warn({
        timestamp: data.timestamp,
        timestampType: typeof data.timestamp,
        siteId: data.siteId,
        componentId: data.componentId
      }, 'Invalid timestamp, skipping decision rules storage');
      return;
    }

    if (!Number.isFinite(timestamp)) {
      logger.warn({
        timestamp: data.timestamp,
        siteId: data.siteId,
        componentId: data.componentId
      }, 'Invalid timestamp, skipping decision rules storage');
      return;
    }

    const point = new Point('comfort_index_decision_rules')
      .tag('siteId', data.siteId)
      .tag('componentId', data.componentId)
      .tag('mode', data.mode)
      .tag('deviceType', data.deviceType)
      .stringField('spr', data.setpointRule)              // setpoint_rule
      .stringField('spd', data.setpointDescription)       // setpoint_description
      .floatField('asp', data.actualSetpoint)             // actual_setpoint
      .stringField('tr', data.temperatureRule)            // temperature_rule
      .stringField('td', data.temperatureDescription)     // temperature_description
      .floatField('atmp', data.actualTemperature)         // actual_temperature
      .stringField('hspr', data.humiditySetpointRule)     // humidity_setpoint_rule
      .stringField('hvr', data.humidityValueRule)         // humidity_value_rule
      .floatField('hsp', data.humiditySetpoint)           // humidity_setpoint
      .floatField('actualhum', data.actualHumidity)       // actual_humidity
      .floatField('ci', data.comfortIndex)                // comfort_index
      .stringField('cf', data.calculationFormula)         // calculation_formula
      .timestamp(timestamp);

    await this.repository.writePoint(point, this.repository.getDecisionRulesBucket());
  }
}

export { DecisionRulesStorageService };
