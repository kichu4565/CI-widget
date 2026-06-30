import { Point } from '@influxdata/influxdb-client';
import InfluxDBConnection from '../config/connections/InfluxDBConnection';
import { AppConfig } from '../config/appConfig';
import logger from '../config/Logger';

class InfluxRepository {
  async writePoint(point: Point, bucket?: string): Promise<void> {
    const connection = InfluxDBConnection.getInstance();
    const writeApi = connection.getWriteApi(bucket);

    try {
      // Buffer the point; the cached WriteApi flushes in batches (size/interval).
      // Avoid flushing per point, which would create one HTTP request per write.
      writeApi.writePoint(point);
    } catch (error) {
      logger.error({ error, bucket }, '[InfluxDB] Failed to write point');
      throw error;
    }
  }

  async healthCheck(): Promise<boolean> {
    return await InfluxDBConnection.getInstance().healthCheck();
  }

  getDecisionRulesBucket(): string {
    return AppConfig.getConfig().influxdb.decisionRulesBucket;
  }
}

export { InfluxRepository };
