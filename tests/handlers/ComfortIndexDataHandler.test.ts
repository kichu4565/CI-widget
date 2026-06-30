import { KafkaMessage } from 'kafkajs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ComfortIndexDataHandler } from '../../src/handlers/ComfortIndexDataHandler';
import { ComfortCalculationService } from '../../src/services/ComfortCalculationService';

describe('ComfortIndexDataHandler', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects packets with inactive status before orchestration', async () => {
    const processSpy = vi.spyOn(ComfortCalculationService, 'process').mockResolvedValue();
    const handler = new ComfortIndexDataHandler();
    const message = {
      value: Buffer.from(JSON.stringify({
        siteId: 'site-1',
        deviceId: 'ahu-1',
        data: { atemp: 24 },
        status: 0,
      })),
    } as KafkaMessage;

    await handler.handle(message);

    expect(processSpy).not.toHaveBeenCalled();
  });

  it('routes active packets to the calculation service', async () => {
    const processSpy = vi.spyOn(ComfortCalculationService, 'process').mockResolvedValue();
    const handler = new ComfortIndexDataHandler();
    const message = {
      value: Buffer.from(JSON.stringify({
        siteId: 'site-1',
        deviceId: 'ahu-1',
        data: { atemp: 24 },
        timestamp: 1710000000000,
        status: 1,
      })),
    } as KafkaMessage;

    await handler.handle(message);

    expect(processSpy).toHaveBeenCalledWith(expect.objectContaining({
      siteId: 'site-1',
      deviceId: 'ahu-1',
      status: 1,
    }));
  });
});
