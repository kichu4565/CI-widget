import pino from 'pino';
import pinoPretty from 'pino-pretty';

// Check if we're in development or if pretty logging is explicitly enabled
const isDevelopment = process.env.NODE_ENV !== 'production';
const enablePrettyLogging = process.env.ENABLE_PRETTY_LOGGING === 'true' || isDevelopment;

// Create pretty stream if enabled
const prettyStream = enablePrettyLogging
  ? pinoPretty({
      colorize: true,
      translateTime: 'HH:MM:ss.l',
      ignore: 'pid,hostname',
      singleLine: true,
    })
  : undefined;

// Configure logger
const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  formatters: {
    level: (label) => ({ level: label }),
  },
  timestamp: pino.stdTimeFunctions.isoTime,
  serializers: {
    err: pino.stdSerializers.err,
  },
}, prettyStream);

export default logger;
