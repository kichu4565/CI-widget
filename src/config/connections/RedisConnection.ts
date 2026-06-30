import Redis from 'ioredis';
import os from 'os';
import { AppConfig } from '../appConfig';
import logger from '../Logger';

class RedisConnection {
  private static instance: RedisConnection;
  private client: Redis;
  private hostname = os.hostname();

  private constructor() {
    const config = AppConfig.getConfig();

    this.client = new Redis({
      host: config.redis.host,
      port: config.redis.port,
      tls: config.redis.tls ? {} : undefined,
      retryStrategy: (retries: number) => {
        const delay = 1000 * 30;
        logger.error(`[Redis] Retry #${retries}, waiting ${delay}ms`);
        return delay;
      },
    });

    this.setupEventListeners();
  }

  private setupEventListeners(): void {
    this.client.on('error', (err) => {
      logger.error({ error: err }, '[Redis] Error');
    });

    this.client.on('connect', () => {
      logger.info(`[Redis] Connected as ${this.hostname}`);
    });

    this.client.on('ready', () => {
      logger.info('[Redis] Ready');
    });

    this.client.on('end', () => {
      logger.warn('[Redis] Connection closed');
    });
  }

  public static getInstance(): RedisConnection {
    if (!RedisConnection.instance) {
      RedisConnection.instance = new RedisConnection();
    }
    return RedisConnection.instance;
  }

  private async ensureConnected(): Promise<void> {
    if (this.client.status === 'end') {
      await this.client.connect();
    }
  }

  public async get(key: string): Promise<string | null> {
    await this.ensureConnected();
    return await this.client.get(key);
  }

  public async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    await this.ensureConnected();

    if (ttlSeconds) {
      await this.client.set(key, value, 'EX', ttlSeconds);
    } else {
      await this.client.set(key, value);
    }
  }

  public async del(key: string): Promise<number> {
    await this.ensureConnected();
    return await this.client.del(key);
  }

  public async exists(key: string): Promise<number> {
    await this.ensureConnected();
    return await this.client.exists(key);
  }

  public async quit(): Promise<void> {
    if (this.client.status !== 'end') {
      await this.client.quit();
    }
  }

  public getClient(): Redis {
    return this.client;
  }
}

export default RedisConnection;
