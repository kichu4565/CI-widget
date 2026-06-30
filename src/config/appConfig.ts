import { ComfortIndexConfig } from '../interface/ComfortIndexTypes';

export class AppConfig {
  static getConfig(): ComfortIndexConfig {
    const topicList = (
      process.env.KAFKA_TOPICS ||
      process.env.KAFKA_TOPIC ||
      process.env.TOPIC ||
      'comfort-index-input'
    )
      .split(',')
      .map(topic => topic.trim())
      .filter(Boolean);
    const kafkaSecurityProtocol = process.env.KAFKA_SECURITY_PROTOCOL;
    const isSasl = kafkaSecurityProtocol === 'SASL_SSL' || kafkaSecurityProtocol === 'SASL';

    return {
      kafka: {
        brokers: process.env.KAFKA_BROKERS?.split(',') || ['localhost:9092'],
        clientId: process.env.KAFKA_CLIENT_ID || process.env.KAFKA_CONSUMER_CLIENT_ID || 'comfort-index-service',
        groupId: process.env.KAFKA_GROUP_ID || process.env.KAFKA_CONSUMER_GROUP_ID || 'comfort-index-consumer-group',
        username: process.env.KAFKA_USERNAME,
        password: process.env.KAFKA_PASSWORD,
        connectionTimeout: parseInt(process.env.KAFKA_CONNECTION_TIMEOUT || '30000'),
        securityProtocol: isSasl ? 'SASL_SSL' : 'PLAINTEXT',
        topic: topicList[0],
        topics: topicList,
      },
      influxdb: {
        url: process.env.INFLUXDB_URL || process.env.INFLUX_URL || 'http://localhost:8086',
        token: process.env.INFLUXDB_TOKEN || process.env.INFLUX_TOKEN || '',
        org: process.env.INFLUXDB_ORG || process.env.INFLUX_ORG || 'smartjoules',
        bucket: process.env.INFLUXDB_BUCKET || process.env.INFLUX_DATABASE || 'comfort_index',
        decisionRulesBucket: process.env.INFLUXDB_DECISION_RULES_BUCKET || process.env.INFLUX_DECISION_RULES_BUCKET || 'comfort_index_decision_rules',
        sourceBucket: process.env.INFLUXDB_SOURCE_BUCKET || process.env.DEVICE_COMPONENT_BUCKET || 'device_component',
        sourceMeasurement: process.env.INFLUXDB_SOURCE_MEASUREMENT || process.env.INFLUX_TABLE || 'components',
        // Batch writes to reduce InfluxDB request load. Cap at 500 points per flush.
        batchSize: Math.min(parseInt(process.env.INFLUXDB_BATCH_SIZE || '500'), 500),
        flushIntervalMs: parseInt(process.env.INFLUXDB_FLUSH_INTERVAL_MS || '5000'),
        maxRetries: parseInt(process.env.INFLUXDB_MAX_RETRIES || '3'),
      },
      redis: {
        host: process.env.REDIS_HOST || 'localhost',
        port: parseInt(process.env.REDIS_PORT || '6379'),
        tls: process.env.REDIS_TLS === '1',
      },
      deploymentMode: process.env.DEPLOYMENT_MODE === 'edge' ? 'edge' : 'cloud',
      dynamodb: process.env.DEPLOYMENT_MODE !== 'edge' ? {
        region: process.env.AWS_REGION || 'ap-south-1',
        devicesTable: process.env.DYNAMODB_DEVICES_TABLE || 'components',
        modeTable: process.env.DYNAMODB_MODE_TABLE || 'modes',
      } : undefined,
      mongodb: process.env.DEPLOYMENT_MODE === 'edge' ? {
        url: process.env.MONGODB_URL || 'mongodb://localhost:27017/dejoule',
      } : undefined,
      jtApiV2: {
        url: process.env.JT_API_V2_URL || 'http://localhost:1337',
        timeout: parseInt(process.env.JT_API_V2_TIMEOUT || '5000'),
      },
      iotInflux: {
        url: process.env.IOT_INFLUX_URL || process.env.INFLUX_OSS_IOT_METRICS_URL || 'https://iot-influxdb.smartjoules.org',
        token: process.env.IOT_INFLUX_TOKEN || process.env.INFLUX_OSS_IOT_METRICS_TOKEN || '',
        database: process.env.IOT_INFLUX_DATABASE || process.env.INFLUX_OSS_IOT_METRICS_DB || 'iot-metrics',
        timeout: parseInt(process.env.IOT_INFLUX_TIMEOUT || '10000'),
        // How far back to look for the latest thermostat setpoint point
        setpointLookback: process.env.THERMOSTAT_SETPOINT_LOOKBACK || '24h',
      },
      server: {
        port: parseInt(process.env.PORT || '7000'),
      },
      sentry: process.env.SENTRY_DSN ? {
        dsn: process.env.SENTRY_DSN,
        traceSampleRate: parseFloat(process.env.SENTRY_TRACE_SAMPLE_RATE || '1.0'),
      } : undefined,
    };
  }
}
