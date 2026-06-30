import axios, { AxiosInstance } from 'axios';
import { AppConfig } from '../config/appConfig';
import logger from '../config/Logger';

/**
 * Queries the IoT metrics InfluxDB via its 1.x-compatible InfluxQL endpoint.
 * Same transport jt-api-v2 uses (influx2x.queryUsingInfluxQl with the
 * iot_influxdb config): GET /query with `Authorization: Token <token>`.
 */
class IotInfluxQueryService {
  private static axiosInstance?: AxiosInstance;

  /**
   * Latest thermostat setpoint for an active recipe. Replicates the Grafana
   * "Thermostat Temperature State" panel query used for joulethermostat mode:
   *   SELECT setpoint FROM "autogen"."thermostat" WHERE siteid=... AND recipeid=...
   */
  static async getLatestThermostatSetpoint(siteId: string, recipeId: string): Promise<number | undefined> {
    const config = AppConfig.getConfig().iotInflux;

    if (!config.token) {
      logger.warn({ siteId, recipeId }, '[IOT-INFLUX] No token configured (INFLUX_OSS_IOT_METRICS_TOKEN), skipping thermostat setpoint query');
      return undefined;
    }

    const query = `SELECT last("setpoint") FROM "autogen"."thermostat" WHERE "siteid" = '${this.escape(siteId)}' AND "recipeid" = '${this.escape(recipeId)}' AND time > now() - ${config.setpointLookback}`;

    try {
      const response = await this.getInstance().get('/query', {
        params: { db: config.database, q: query },
      });

      const series = response.data?.results?.[0]?.series?.[0];
      const value = series?.values?.[0]?.[1];

      if (value === undefined || value === null) {
        logger.debug({ siteId, recipeId, lookback: config.setpointLookback }, '[IOT-INFLUX] No thermostat setpoint point found');
        return undefined;
      }

      const numericValue = Number(value);
      return Number.isFinite(numericValue) ? numericValue : undefined;
    } catch (error) {
      logger.error({ err: error, siteId, recipeId }, '[IOT-INFLUX] Thermostat setpoint query failed');
      return undefined;
    }
  }

  private static getInstance(): AxiosInstance {
    if (!this.axiosInstance) {
      const config = AppConfig.getConfig().iotInflux;

      this.axiosInstance = axios.create({
        baseURL: config.url.replace(/\/$/, ''),
        timeout: config.timeout,
        headers: { Authorization: `Token ${config.token}` },
      });
    }

    return this.axiosInstance;
  }

  private static escape(value: string): string {
    return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  }
}

export { IotInfluxQueryService };
