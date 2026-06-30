import { DynamoDBClient, GetItemCommand, QueryCommand } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, QueryCommand as DocQueryCommand } from '@aws-sdk/lib-dynamodb';
import { marshall, unmarshall } from '@aws-sdk/util-dynamodb';
import { IDocumentStore, GetParams, QueryParams } from './IDocumentStore';
import { AppConfig } from '../appConfig';
import logger from '../Logger';

class DynamoDocumentStore implements IDocumentStore {
  private client: DynamoDBClient;
  private docClient: DynamoDBDocumentClient;

  constructor() {
    const config = AppConfig.getConfig();

    this.client = new DynamoDBClient({
      region: config.dynamodb!.region,
    });
    this.docClient = DynamoDBDocumentClient.from(this.client);
  }

  public async get(params: GetParams): Promise<any> {
    const { tableName, key } = params;

    const command = new GetItemCommand({
      TableName: tableName,
      Key: marshall(key),
    });

    try {
      const result = await this.client.send(command);
      return result.Item ? unmarshall(result.Item) : null;
    } catch (error) {
      logger.error({ error, tableName, key }, '[DynamoDB] Get item failed');
      throw error;
    }
  }

  public async query(params: QueryParams): Promise<any[]> {
    const { tableName, filter } = params;

    // For modes table, use Query by partition key (did) instead of Scan
    // modes table has: HASH key = did, RANGE key = timestamp
    if (filter && filter.did) {
      const command = new DocQueryCommand({
        TableName: tableName,
        KeyConditionExpression: '#did = :did',
        ExpressionAttributeNames: {
          '#did': 'did'
        },
        ExpressionAttributeValues: {
          ':did': filter.did
        },
        ScanIndexForward: false // Sort descending by timestamp (RANGE key)
      });

      try {
        const result = await this.docClient.send(command);
        return result.Items || [];
      } catch (error) {
        logger.error({ error, tableName, filter }, '[DynamoDB] Query by partition key failed');
        throw error;
      }
    }

    // Fallback to scan for other queries WITH PAGINATION
    let allItems: any[] = [];
    let ExclusiveStartKey: any = undefined;

    do {
      const command = new DocQueryCommand({
        TableName: tableName,
        ...(filter && {
          FilterExpression: this.buildFilterExpression(filter),
          ExpressionAttributeNames: this.buildExpressionAttributeNames(filter),
          ExpressionAttributeValues: this.buildExpressionAttributeValues(filter),
        }),
        ...(ExclusiveStartKey && { ExclusiveStartKey }),
        Limit: 100 // Process in batches of 100
      });

      try {
        const result = await this.docClient.send(command);
        allItems = [...allItems, ...(result.Items || [])];
        ExclusiveStartKey = result.LastEvaluatedKey;

        logger.debug({
          tableName,
          itemCount: result.Items?.length || 0,
          totalFetched: allItems.length,
          hasMore: !!result.LastEvaluatedKey
        }, '[DynamoDB] Paginated query batch');

      } catch (error) {
        logger.error({ error, tableName, filter }, '[DynamoDB] Paginated query batch failed');
        throw error;
      }
    } while (ExclusiveStartKey);

    logger.info({ tableName, totalItems: allItems.length }, '[DynamoDB] Paginated query complete');
    return allItems;
  }

  private buildFilterExpression(filter: Record<string, any>): string {
    const keys = Object.keys(filter);
    return keys.map(key => `#${key} = :${key}`).join(' AND ');
  }

  private buildExpressionAttributeNames(filter: Record<string, any>): Record<string, string> {
    return Object.keys(filter).reduce<Record<string, string>>((acc, key) => {
      acc[`#${key}`] = key;
      return acc;
    }, {});
  }

  private buildExpressionAttributeValues(filter: Record<string, any>): Record<string, any> {
    return Object.keys(filter).reduce<Record<string, any>>((acc, key) => {
      // Don't marshall here - DynamoDBDocumentClient handles it automatically
      acc[`:${key}`] = filter[key];
      return acc;
    }, {});
  }
}

export { DynamoDocumentStore };
