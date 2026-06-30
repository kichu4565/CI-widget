// Kafka Packet Interface
export interface ComfortIndexPacket {
  siteId: string;
  deviceId: string;
  data: SensorData;
  timestamp: number;
  timestampWithTimezone?: string;
  status: number;
}

export interface SensorData {
  temperature?: number;
  humidity?: number;
  atemp?: number;
  atemp1?: number;
  atemp2?: number;
  atemp3?: number;
  ra?: number;
  ahum?: number;
  otthmswstatus?: number;
  [key: string]: number | string | undefined;
}

// Component Metadata Interfaces
export interface Component {
  siteId: string;
  deviceId: string;
  deviceType: DeviceType;
  controls?: ControlParameter[] | string | Record<string, ControlParameter>;
  data?: DataParameter[];
}

export type DeviceType = 'criticalAhu' | 'ahu' | 'fcu' | 'cas';

export interface ControlParameter {
  key: string;
  deviceId: string;
  device_abbr: string;
  feedbackExpression?: string;
  expression?: string;
  displayName?: string;
  timeout?: string;
}

export interface DataParameter {
  key: string;
  deviceId: string;
  device_abbr: string;
  expression: string;
  displayName: string;
}

// Mode Interface
export interface ModeData {
  deviceId: string;
  allModes: Record<string, string>;
}

// Strategy Result Interfaces
export interface SetpointResult {
  value: number;
  rule: string;
  description: string;
}

export interface TemperatureResult {
  value: number;
  rule: string;
  description: string;
}

export interface HumiditySetpointResult {
  value: number;
  rule: string;
  description: string;
}

export interface HumidityValueResult {
  value: number;
  rule: string;
  description: string;
}

export interface ComfortIndexResult {
  value: number;
  formula: string;
  description: string;
}

// Strategy Context Interfaces
export interface SetpointContext {
  siteId: string;
  componentId: string;
  deviceType: DeviceType;
  mode: string;
  packetData: Record<string, any>;
}

export interface TemperatureContext {
  siteId: string;
  componentId: string;
  packetData: Record<string, any>;
}

export interface HumidityContext {
  siteId: string;
  componentId: string;
  packetData: Record<string, any>;
}

// Configuration Interface
export interface ComfortIndexConfig {
  kafka: {
    brokers: string[];
    clientId: string;
    groupId: string;
    username?: string;
    password?: string;
    connectionTimeout: number;
    securityProtocol: 'SASL_SSL' | 'PLAINTEXT';
    topic: string;
    topics: string[];
  };
  influxdb: {
    url: string;
    token: string;
    org: string;
    bucket: string;
    decisionRulesBucket: string;
    sourceBucket: string;
    sourceMeasurement: string;
    batchSize: number;
    flushIntervalMs: number;
    maxRetries: number;
  };
  redis: {
    host: string;
    port: number;
    tls: boolean;
  };
  deploymentMode: 'cloud' | 'edge';
  dynamodb?: {
    region: string;
    devicesTable: string;
    modeTable: string;
  };
  mongodb?: {
    url: string;
  };
  jtApiV2: {
    url: string;
    timeout: number;
  };
  // IoT metrics InfluxDB (1.x-compatible InfluxQL endpoint) holding the thermostat measurement.
  // Same connection jt-api-v2 uses via INFLUX_OSS_IOT_METRICS_* envs.
  iotInflux: {
    url: string;
    token: string;
    database: string;
    timeout: number;
    setpointLookback: string;
  };
  server: {
    port: number;
  };
  sentry?: {
    dsn: string;
    traceSampleRate: number;
  };
}

// Recipe Interfaces
export interface OtPanelRecipe {
  otpnltemp: number;
  recipeUniqId: string;
  [key: string]: any;
}

export interface RecipeData {
  setpoint_global: number;
  ahum_global?: number;
  recipeUniqId: string;
  mode: string;
  [key: string]: any;
}

// Decision Rules Storage Interface
export interface DecisionRulesData {
  siteId: string;
  componentId: string;
  mode: string;
  deviceType: DeviceType;
  setpointRule: string;
  setpointDescription: string;
  actualSetpoint: number;
  temperatureRule: string;
  temperatureDescription: string;
  actualTemperature: number;
  humiditySetpointRule: string;
  humidityValueRule: string;
  humiditySetpoint: number;
  actualHumidity: number;
  comfortIndex: number;
  calculationFormula: string;
  timestamp: number;
}
