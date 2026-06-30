import { AppConfig } from '../config/appConfig';
import { DocumentStoreFactory } from '../config/connections/DocumentStoreFactory';
import { IDocumentStore } from '../config/connections/IDocumentStore';
import { Component } from '../interface/ComfortIndexTypes';
import { CacheRepository } from './CacheRepository';
import logger from '../config/Logger';

class ComponentRepository {
  private store: IDocumentStore;
  private static cacheRepository?: CacheRepository;
  private static readonly CACHE_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

  constructor(store: IDocumentStore = DocumentStoreFactory.create()) {
    this.store = store;
  }

  async findBySiteAndDevice(siteId: string, deviceId: string): Promise<Component | null> {
    // Try cache first - like ModeService
    const cacheKey = `component:siteId:${siteId}:deviceId:${deviceId}`;
    const cachedComponent = await ComponentRepository.getCacheRepository().getJson<Component>(cacheKey);

    if (cachedComponent) {
      logger.info({ siteId, deviceId, deviceType: cachedComponent.deviceType }, '[COMPONENT-CACHE-HIT] Component fetched from cache');
      return cachedComponent;
    }

    logger.info({ siteId, deviceId }, '[COMPONENT-CACHE-MISS] Not in cache, fetching from DynamoDB');

    const tableName = AppConfig.getConfig().dynamodb?.devicesTable || 'components';
    const directResult = await this.store.get({ tableName, key: { deviceId, siteId } });

    let component: Component | null = null;

    if (directResult?.siteId === siteId) {
      component = directResult as Component;
      logger.debug({ siteId, deviceId, deviceType: component.deviceType }, '[COMPONENT-REPO] Component found via direct GET');
    } else {
      logger.debug({ siteId, deviceId, usingQuery: true }, '[COMPONENT-REPO] Direct GET failed, using paginated query');
      const queryResults = await this.store.query({ tableName, filter: { siteId, deviceId } });
      component = (queryResults[0] as Component) || null;

      if (component) {
        logger.info({ siteId, deviceId, deviceType: component.deviceType, totalResults: queryResults.length }, '[COMPONENT-REPO] Component found via paginated query');
      } else {
        logger.warn({ siteId, deviceId, totalResults: queryResults.length }, '[COMPONENT-REPO] Component not found after paginated query');
      }
    }

    // Store in cache for 7 days - like ModeService
    if (component) {
      await ComponentRepository.getCacheRepository().setJson(cacheKey, component, ComponentRepository.CACHE_TTL_SECONDS);
      logger.debug({ siteId, deviceId, deviceType: component.deviceType, ttl: ComponentRepository.CACHE_TTL_SECONDS }, 'Component stored in cache');
    }

    return component;
  }

  private static getCacheRepository(): CacheRepository {
    if (!this.cacheRepository) {
      this.cacheRepository = new CacheRepository();
    }
    return this.cacheRepository;
  }
}

export { ComponentRepository };
