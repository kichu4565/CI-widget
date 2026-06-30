import { InfluxDB, WriteApi, QueryApi, WriteOptions } from '@influxdata/influxdb-client';
import { AppConfig } from '../appConfig';
import logger from '../Logger';

class InfluxDBConnection {
  private static instance: InfluxDBConnection;
  private influxDB: InfluxDB;
  private queryApi!: QueryApi;
  // One cached, batching WriteApi per bucket. Reusing instances lets the client
  // buffer points and flush them in batches instead of one request per point.
  private writeApis: Map<string, WriteApi> = new Map();
  private readonly org: string;
  private readonly defaultBucket: string;

  private constructor() {
    const config = AppConfig.getConfig();

    this.influxDB = new InfluxDB({
      url: config.influxdb.url,
      token: config.influxdb.token,
    });

    this.org = config.influxdb.org;
    this.defaultBucket = config.influxdb.bucket;
    this.queryApi = this.influxDB.getQueryApi(config.influxdb.org);
  }

  public static getInstance(): InfluxDBConnection {
    if (!InfluxDBConnection.instance) {
      InfluxDBConnection.instance = new InfluxDBConnection();
    }
    return InfluxDBConnection.instance;
  }

  public getWriteApi(bucket?: string): WriteApi {
    const targetBucket = bucket || this.defaultBucket;

    const existing = this.writeApis.get(targetBucket);
    if (existing) {
      return existing;
    }

    const config = AppConfig.getConfig();
    const writeOptions: Partial<WriteOptions> = {
      // Cap batches at 500 points per flush to keep InfluxDB request load low.
      batchSize: config.influxdb.batchSize,
      // Time-based safety flush so low-traffic buckets still get written promptly.
      flushInterval: config.influxdb.flushIntervalMs,
      maxRetries: config.influxdb.maxRetries,
    };

    // Use 'ms' precision exactly like altlife service
    const writeApi = this.influxDB.getWriteApi(this.org, targetBucket, 'ms', writeOptions);
    this.writeApis.set(targetBucket, writeApi);
    return writeApi;
  }

  public getQueryApi(): QueryApi {
    return this.queryApi;
  }

  public async flush(): Promise<void> {
    await Promise.all(
      Array.from(this.writeApis.values()).map((writeApi) => writeApi.flush())
    );
    logger.debug('[InfluxDB] Flushed write buffers');
  }

  public async close(): Promise<void> {
    // close() flushes any buffered points before releasing the API.
    await Promise.all(
      Array.from(this.writeApis.values()).map((writeApi) => writeApi.close())
    );
    this.writeApis.clear();
    logger.info('[InfluxDB] Connection closed');
  }

  public async healthCheck(): Promise<boolean> {
    try {
      const query = 'buckets() |> limit(1)';
      await this.queryApi.queryRows(query, {
        next: () => {},
        error: (error: Error) => {
          throw error;
        },
        complete: () => {},
      });
      return true;
    } catch (error) {
      logger.error({ error }, '[InfluxDB] Health check failed');
      return false;
    }
  }
}

export default InfluxDBConnection;
