import { Kafka, Consumer, Producer, KafkaConfig } from 'kafkajs';
import { v4 as uuidv4 } from 'uuid';
import { AppConfig } from '../appConfig';
import logger from '../Logger';

class KafkaConnection {
  private static instance: KafkaConnection;
  private kafka: Kafka;
  private consumer: Consumer;
  private producer: Producer;

  private constructor() {
    const config = AppConfig.getConfig();

    const kafkaConfig: KafkaConfig = {
      clientId: `${config.kafka.clientId}-${uuidv4()}`,
      brokers: config.kafka.brokers,
      ssl: config.kafka.securityProtocol === 'SASL_SSL',
      connectionTimeout: config.kafka.connectionTimeout,
    };

    if (config.kafka.username && config.kafka.password) {
      kafkaConfig.sasl = config.kafka.securityProtocol === 'SASL_SSL'
        ? {
            mechanism: 'scram-sha-512',
            username: config.kafka.username,
            password: config.kafka.password,
          }
        : {
            mechanism: 'plain',
            username: config.kafka.username,
            password: config.kafka.password,
          };
    }

    this.kafka = new Kafka(kafkaConfig);

    this.consumer = this.kafka.consumer({
      groupId: config.kafka.groupId,
    });

    this.producer = this.kafka.producer();

    this.setupEventListeners();
  }

  private setupEventListeners(): void {
    this.consumer.on('consumer.group_join', (event) => {
      logger.info({ event }, '[Kafka] Consumer joined group');
    });

    this.consumer.on('consumer.fetch', (event) => {
      logger.debug({ event }, '[Kafka] Consumer fetched messages');
    });

    this.producer.on('producer.connect', () => {
      logger.info('[Kafka] Producer connected');
    });
  }

  public static getInstance(): KafkaConnection {
    if (!KafkaConnection.instance) {
      KafkaConnection.instance = new KafkaConnection();
    }
    return KafkaConnection.instance;
  }

  public getConsumer(): Consumer {
    return this.consumer;
  }

  public getProducer(): Producer {
    return this.producer;
  }

  public async connectConsumer(): Promise<void> {
    await this.consumer.connect();
    logger.info('[Kafka] Consumer connected');
  }

  public async connectProducer(): Promise<void> {
    await this.producer.connect();
    logger.info('[Kafka] Producer connected');
  }

  public async disconnectConsumer(): Promise<void> {
    await this.consumer.disconnect();
    logger.info('[Kafka] Consumer disconnected');
  }

  public async disconnectProducer(): Promise<void> {
    await this.producer.disconnect();
    logger.info('[Kafka] Producer disconnected');
  }
}

export default KafkaConnection;
