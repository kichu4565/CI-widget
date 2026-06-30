import { describe, expect, it, vi } from 'vitest';
import { CacheRepository } from '../../src/repositories/CacheRepository';

describe('CacheRepository', () => {
  it('serializes and deserializes JSON values', async () => {
    const redis = {
      get: vi.fn().mockResolvedValue('{"value":42}'),
      set: vi.fn().mockResolvedValue(undefined),
      del: vi.fn().mockResolvedValue(1),
    };
    const repository = new CacheRepository(redis as any);

    await repository.setJson('key', { value: 42 }, 60);
    const value = await repository.getJson<{ value: number }>('key');

    expect(redis.set).toHaveBeenCalledWith('key', '{"value":42}', 60);
    expect(value).toEqual({ value: 42 });
  });
});
