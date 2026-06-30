import RedisConnection from '../config/connections/RedisConnection';

class CacheRepository {
  private redis: RedisConnection;

  constructor(redis: RedisConnection = RedisConnection.getInstance()) {
    this.redis = redis;
  }

  async getJson<T>(key: string): Promise<T | null> {
    const value = await this.redis.get(key);
    return value ? JSON.parse(value) as T : null;
  }

  async setJson<T>(key: string, value: T, ttlSeconds?: number): Promise<void> {
    await this.redis.set(key, JSON.stringify(value), ttlSeconds);
  }

  async delete(key: string): Promise<number> {
    return await this.redis.del(key);
  }

  async healthCheck(): Promise<boolean> {
    try {
      await this.redis.set('comfort-index:health', 'ok', 10);
      return await this.redis.get('comfort-index:health') === 'ok';
    } catch {
      return false;
    }
  }
}

export { CacheRepository };
