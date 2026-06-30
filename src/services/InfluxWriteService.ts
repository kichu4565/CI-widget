import { Point } from '@influxdata/influxdb-client';
import logger from '../config/Logger';
import { isTracedDevice } from '../config/DebugTrace';
import { DeviceType } from '../interface/ComfortIndexTypes';
import { InfluxRepository } from '../repositories/InfluxRepository';

export interface ComfortIndexWriteData {
  siteId: string;
  componentId: string;
  deviceType: DeviceType;
  mode: string;
  setpoint: number;
  temperature: number;
  humiditySetpoint: number;
  humidity: number;
  comfortIndex: number;
  timestamp: number;
}

class InfluxWriteService {
  private static repository = new InfluxRepository();

  static async writeComfortIndex(data: ComfortIndexWriteData): Promise<void> {
    const traced = isTracedDevice(data.componentId);

    // Validate timestamp exactly like altlife - simple number check
    const timestamp = Number(data.timestamp);

    if (typeof data.timestamp !== 'number' || isNaN(timestamp) || timestamp <= 0) {
      if (traced) {
        logger.info({ siteId: data.siteId, componentId: data.componentId, timestamp: data.timestamp }, '[TRACE] InfluxDB write skipped: invalid timestamp');
      }
      logger.warn({
        timestamp: data.timestamp,
        siteId: data.siteId,
        componentId: data.componentId
      }, 'Invalid timestamp, skipping InfluxDB write');
      return;
    }

    // Calculate individual comfort indices for temperature and humidity components
    const tempTolerance = data.deviceType === 'criticalAhu' ? 2 : 4;
    const humidityTolerance = 5;

    // Temperature comfort index
    const tempDeviation = Math.abs(data.temperature - data.setpoint);
    const tempExcess = Math.max(0, tempDeviation - tempTolerance);
    const tempToleranceRange = data.deviceType === 'criticalAhu' ? tempTolerance : (2 * tempTolerance);
    const tciN = Math.min(tempExcess / tempToleranceRange, 1);
    const ciTemp = Math.round((1 - tciN) * 100);

    // Humidity comfort index
    const humidityDeviation = Math.abs(data.humidity - data.humiditySetpoint);
    const humidityExcess = Math.max(0, humidityDeviation - humidityTolerance);
    const humidityToleranceRange = 2 * humidityTolerance;
    const hciN = Math.min(humidityExcess / humidityToleranceRange, 1);
    const ciHum = Math.round((1 - hciN) * 100);

    // Final comfort index (combined)
    const ciFinal = data.comfortIndex;

    // Write to single comfort_index bucket with all field names.
    // The WriteApi is configured with 'ms' precision, so pass epoch milliseconds.
    const point = new Point('comfort_index')
      .tag('siteId', data.siteId)
      .tag('componentId', data.componentId)
      .tag('deviceType', data.deviceType)
      .tag('mode', data.mode)
      .floatField('asp', data.setpoint)         // actual_setpoint
      .floatField('atmp', data.temperature)     // actual_temperature
      .floatField('actualhum', data.humidity)   // actual_humidity
      .floatField('ci_t', ciTemp)             // comfort_index_temperature_component
      .floatField('ci_hum', ciHum)            // comfort_index_humidity_component
      .floatField('ci', ciFinal)               // comfort_index_final
      .timestamp(timestamp);

    if (traced) {
      logger.info({
        siteId: data.siteId,
        componentId: data.componentId,
        deviceType: data.deviceType,
        mode: data.mode,
        fields: {
          asp: data.setpoint,
          atmp: data.temperature,
          actualhum: data.humidity,
          ci_t: ciTemp,
          ci_hum: ciHum,
          ci: ciFinal,
        },
        tempTolerance,
        humidityTolerance,
        timestamp,
      }, '[TRACE] Writing comfort_index point to InfluxDB');
    }

    try {
      await this.repository.writePoint(point);
      logger.info({
        siteId: data.siteId,
        componentId: data.componentId,
        mode: data.mode,
        ci: ciFinal,
        ciTemp,
        ciHum,
        timestamp: data.timestamp
      }, 'Successfully wrote comfort index to InfluxDB');
    } catch (error) {
      logger.error({
        error,
        siteId: data.siteId,
        componentId: data.componentId,
        timestamp: data.timestamp
      }, 'Failed to write comfort index to InfluxDB');
      throw error;
    }
  }
}

export { InfluxWriteService };
