import InfluxDBConnection from '../config/connections/InfluxDBConnection';
import { AppConfig } from '../config/appConfig';

class InfluxQueryService {
  static async execute(query: string): Promise<any[]> {
    const influx = InfluxDBConnection.getInstance();
    const queryApi = influx.getQueryApi();

    const results: any[] = [];

    await new Promise<void>((resolve, reject) => {
      queryApi.queryRows(query, {
        next: (row: string[], tableMeta: { toObject: (row: string[]) => any }) => {
          const obj = tableMeta.toObject(row);
          results.push(obj);
        },
        error: reject,
        complete: resolve,
      });
    });

    return results;
  }

  static async getLatestComponentField(
    siteId: string,
    componentId: string,
    field: string,
    timeRange = '-1h'
  ): Promise<number | undefined> {
    const config = AppConfig.getConfig();
    const query = `
from(bucket: "${this.escapeFluxString(config.influxdb.sourceBucket)}")
  |> range(start: ${timeRange})
  |> filter(fn: (r) => r._measurement == "${this.escapeFluxString(config.influxdb.sourceMeasurement)}")
  |> filter(fn: (r) => r.siteId == "${this.escapeFluxString(siteId)}")
  |> filter(fn: (r) => r.componentId == "${this.escapeFluxString(componentId)}")
  |> filter(fn: (r) => r._field == "${this.escapeFluxString(field)}")
  |> last()
`;

    const result = await this.execute(query);
    const value = result[0]?._value;

    if (value === undefined || value === null) {
      return undefined;
    }

    const numericValue = Number(value);
    return Number.isFinite(numericValue) ? numericValue : undefined;
  }

  private static escapeFluxString(value: string): string {
    return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  }
}

export { InfluxQueryService };
