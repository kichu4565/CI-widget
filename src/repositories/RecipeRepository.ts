import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, ScanCommand } from '@aws-sdk/lib-dynamodb';
import { AppConfig } from '../config/appConfig';
import logger from '../config/Logger';
import { CacheRepository } from './CacheRepository';

export interface ThermostatRecipe {
  rid: string;
  siteId: string;
  componentId?: string;
  label?: string;
  appType?: string;
  isStage?: string;
  switchOff?: string;
  type?: string;
  isOTPanelControllingSetpoint?: string;
  [key: string]: unknown;
}

/**
 * Finds the active thermostat (thermal setpoint) recipe for a component.
 * Mirrors jt-api-v2 ThermostatRecipe.fetchActiveActuatorRecipes:
 *   Recipes.find({ siteId, componentId, appType: 'thermal', isStage: '0', switchOff: '0', type: 'setpoint' })
 * The recipes table has no siteId GSI, so this is a filtered scan — results are
 * cached in Redis to keep the scan off the hot path.
 */
class RecipeRepository {
  private static docClient?: DynamoDBDocumentClient;
  private static cacheRepository?: CacheRepository;
  private static readonly CACHE_TTL_SECONDS = 60 * 60; // recipes change rarely
  private static readonly NOT_FOUND_MARKER = 'NONE';

  static async findActiveThermostatRecipe(siteId: string, componentId: string): Promise<ThermostatRecipe | null> {
    const cacheKey = `comfort-index:thermostat-recipe:${siteId}:${componentId}`;
    const cached = await this.getCacheRepository().getJson<ThermostatRecipe | string>(cacheKey);

    if (cached === this.NOT_FOUND_MARKER) {
      return null;
    }

    if (cached && typeof cached === 'object' && typeof cached.rid === 'string') {
      logger.debug({ siteId, componentId, rid: cached.rid }, '[RECIPE-CACHE-HIT] Thermostat recipe fetched from cache');
      return cached;
    }

    const recipe = await this.scanForRecipe(siteId, componentId);
    await this.getCacheRepository().setJson(cacheKey, recipe ?? this.NOT_FOUND_MARKER, this.CACHE_TTL_SECONDS);

    return recipe;
  }

  private static async scanForRecipe(siteId: string, componentId: string): Promise<ThermostatRecipe | null> {
    const tableName = process.env.DYNAMODB_RECIPES_TABLE || 'recipes';
    const matches: ThermostatRecipe[] = [];
    let lastEvaluatedKey: Record<string, unknown> | undefined;

    try {
      do {
        const result = await this.getDocClient().send(new ScanCommand({
          TableName: tableName,
          FilterExpression: 'siteId = :siteId AND componentId = :componentId AND appType = :appType AND isStage = :isStage AND switchOff = :switchOff AND #type = :type',
          ExpressionAttributeNames: { '#type': 'type' },
          ExpressionAttributeValues: {
            ':siteId': siteId,
            ':componentId': componentId,
            ':appType': 'thermal',
            ':isStage': '0',
            ':switchOff': '0',
            ':type': 'setpoint',
          },
          ExclusiveStartKey: lastEvaluatedKey,
        }));

        matches.push(...((result.Items || []) as ThermostatRecipe[]));
        lastEvaluatedKey = result.LastEvaluatedKey as Record<string, unknown> | undefined;
      } while (lastEvaluatedKey);
    } catch (error) {
      logger.error({ err: error, siteId, componentId, tableName }, '[RECIPE-REPO] Thermostat recipe scan failed');
      return null;
    }

    if (matches.length === 0) {
      logger.debug({ siteId, componentId }, '[RECIPE-REPO] No active thermostat recipe found');
      return null;
    }

    if (matches.length > 1) {
      logger.warn({ siteId, componentId, rids: matches.map((m) => m.rid) }, '[RECIPE-REPO] Multiple active thermostat recipes found, using first');
    }

    logger.info({ siteId, componentId, rid: matches[0].rid, label: matches[0].label }, '[RECIPE-REPO] Active thermostat recipe found');
    return matches[0];
  }

  private static getDocClient(): DynamoDBDocumentClient {
    if (!this.docClient) {
      const config = AppConfig.getConfig();
      this.docClient = DynamoDBDocumentClient.from(new DynamoDBClient({
        region: config.dynamodb?.region || process.env.AWS_REGION || 'us-west-2',
      }));
    }

    return this.docClient;
  }

  private static getCacheRepository(): CacheRepository {
    if (!this.cacheRepository) {
      this.cacheRepository = new CacheRepository();
    }

    return this.cacheRepository;
  }
}

export { RecipeRepository };
