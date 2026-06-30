import logger from '../config/Logger';
import { DeviceConstants } from '../constants/DeviceConstants';
import { CacheRepository } from '../repositories/CacheRepository';
import { ModeRepository } from '../repositories/ModeRepository';

interface CachedModeEntry {
  commandAbbr?: string;
  deviceId?: string;
  mode?: string;
  timestamp?: number | string;
}

class ModeService {
  private static repository?: ModeRepository;
  private static cacheRepository?: CacheRepository;
  // Aligned with jt-api-v2 mode.service.js (15 min); iot-feedback-handler uses 1 hour on mode change.
  private static readonly CACHE_TTL_SECONDS = 15 * 60;
  private static readonly DEFAULT_MODE = 'jouletrack';
  // Legacy mode names still present in the modes table (see jt-api-v2 mode-change.util.js)
  private static readonly MODE_ALIASES: Record<string, string> = {
    thermostat: 'joulethermostat',
    recipe: 'joulerecipe',
    track: 'jouletrack',
  };

  static async fetchMode(deviceId: string, deviceAbbr: string, control: any): Promise<string> {
    // Shared cache key with jt-api-v2 and iot-feedback-handler
    const cacheKey = `mode:deviceId:${deviceId}:commandAbbr:${deviceAbbr}`;
    const cachedMode = this.extractCachedMode(await this.getCacheRepository().getJson<string | CachedModeEntry>(cacheKey));

    if (cachedMode) {
      logger.info({ deviceId, deviceAbbr, mode: cachedMode }, '[MODE-CACHE-HIT] Mode fetched from cache');
      return cachedMode;
    }

    logger.info({ deviceId, deviceAbbr }, '[MODE-CACHE-MISS] Not in cache, fetching from DynamoDB');
    // Cache miss - fetch from DynamoDB
    const modeData = await this.getRepository().findLatestByDeviceAndCommand(deviceId, deviceAbbr);
    logger.info({ modeData, deviceId, deviceAbbr }, '[MODE-DATA] Raw mode data from DynamoDB');
    const extracted = modeData?.currMode || modeData?.changedMode || this.getModeFromAllModes(modeData?.allModes, deviceAbbr, deviceId);

    logger.info({ mode: extracted, deviceId, deviceAbbr }, '[MODE-EXTRACTED] Extracted mode');

    let mode = extracted ? (this.MODE_ALIASES[extracted] || extracted) : extracted;

    if (mode && mode !== extracted) {
      logger.info({ deviceId, deviceAbbr, extracted, mode }, '[MODE-ALIAS] Mapped legacy mode name to canonical mode');
    }

    if (!mode) {
      // Default mode when no mode data exists, same as jt-api-v2 DEFAULT_MODE
      logger.info({ deviceId, deviceAbbr }, '[MODE-FALLBACK] Using default mode=jouletrack');
      mode = this.DEFAULT_MODE;
    } else if (!DeviceConstants.KNOWN_MODES.includes(mode as typeof DeviceConstants.KNOWN_MODES[number])) {
      // jt-api-v2 treats unknown modes as the default jouletrack, not blocked
      logger.warn({ deviceId, deviceAbbr, mode }, '[MODE-UNKNOWN] Unknown mode, falling back to jouletrack');
      mode = this.DEFAULT_MODE;
    }

    // Cache in the shared object shape written by jt-api-v2 and iot-feedback-handler
    await this.getCacheRepository().setJson<CachedModeEntry>(cacheKey, {
      commandAbbr: deviceAbbr,
      deviceId,
      mode,
      timestamp: Date.now(),
    }, this.CACHE_TTL_SECONDS);
    logger.debug({ deviceId, deviceAbbr, mode, ttl: this.CACHE_TTL_SECONDS }, 'Mode stored in cache');

    return mode;
  }

  private static extractCachedMode(cached: string | CachedModeEntry | null): string | undefined {
    if (!cached) {
      return undefined;
    }

    // Legacy comfort-index entries were cached as a bare string
    if (typeof cached === 'string') {
      return cached;
    }

    // jt-api-v2 / iot-feedback-handler cache shape: { commandAbbr, deviceId, mode, timestamp }
    if (typeof cached.mode === 'string' && cached.mode.length > 0) {
      return cached.mode;
    }

    return undefined;
  }

  private static getModeFromAllModes(allModes: unknown, deviceAbbr: string, deviceId: string): string | undefined {
    if (!allModes) {
      return undefined;
    }

    const parsed = typeof allModes === 'string' ? this.parseAllModes(allModes) : allModes;

    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const modeMap = parsed as Record<string, string>;
      return modeMap[deviceAbbr] || modeMap[deviceId];
    }

    return undefined;
  }

  private static parseAllModes(allModes: string): unknown {
    try {
      return JSON.parse(allModes);
    } catch {
      return undefined;
    }
  }

  private static getRepository(): ModeRepository {
    if (!this.repository) {
      this.repository = new ModeRepository();
    }

    return this.repository;
  }

  private static getCacheRepository(): CacheRepository {
    if (!this.cacheRepository) {
      this.cacheRepository = new CacheRepository();
    }

    return this.cacheRepository;
  }
}

export { ModeService };
