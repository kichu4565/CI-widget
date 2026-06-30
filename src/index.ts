import { EachMessagePayload } from 'kafkajs';
import { AppConfig } from './config/appConfig';
import InfluxDBConnection from './config/connections/InfluxDBConnection';
import KafkaConnection from './config/connections/KafkaConnection';
import logger from './config/Logger';
import { SentryHandler } from './config/sentryHandler';
import { ComfortIndexDataHandler } from './handlers/ComfortIndexDataHandler';
import { startServer } from './server';

async function bootstrap(): Promise<void> {
  SentryHandler.initialize();
  const server = startServer();
  const kafkaConnection = KafkaConnection.getInstance();
  const consumer = kafkaConnection.getConsumer();
  const handler = new ComfortIndexDataHandler();
  const config = AppConfig.getConfig();

  const shutdown = async (signal: string): Promise<void> => {
    logger.info({ signal }, 'Shutting down comfort index service');
    server.close();
    await kafkaConnection.disconnectConsumer();
    // Flush any buffered InfluxDB points before exiting so batched writes are not lost.
    try {
      await InfluxDBConnection.getInstance().close();
    } catch (error) {
      logger.error({ error }, 'Failed to flush InfluxDB on shutdown');
    }
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  await kafkaConnection.connectConsumer();
  for (const topic of config.kafka.topics) {
    await consumer.subscribe({ topic, fromBeginning: true });
  }

  await consumer.run({
    eachMessage: async ({ message }: EachMessagePayload) => {
      await handler.handle(message);
    },
  });

  logger.info({ topics: config.kafka.topics }, 'Comfort index Kafka consumer started');
}

bootstrap().catch((error) => {
  SentryHandler.captureException(error);
  logger.error({ error }, 'Comfort index service failed to start');
  process.exit(1);
});
