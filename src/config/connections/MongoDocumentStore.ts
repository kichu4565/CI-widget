import { MongoClient, Db, Collection } from 'mongodb';
import { IDocumentStore, GetParams, QueryParams } from './IDocumentStore';
import { AppConfig } from '../appConfig';
import logger from '../Logger';

class MongoDocumentStore implements IDocumentStore {
  private client: MongoClient;
  private db: Db;

  constructor() {
    const config = AppConfig.getConfig();

    this.client = new MongoClient(config.mongodb!.url);
    this.db = this.client.db();
  }

  private async ensureConnected(): Promise<void> {
    if (!this.client) return;
    await this.client.connect();
  }

  public async get(params: GetParams): Promise<any> {
    await this.ensureConnected();

    const { tableName, key } = params;
    const collection: Collection = this.db.collection(tableName);

    try {
      return await collection.findOne(key);
    } catch (error) {
      logger.error({ error, tableName, key }, '[MongoDB] Get item failed');
      throw error;
    }
  }

  public async query(params: QueryParams): Promise<any[]> {
    await this.ensureConnected();

    const { tableName, filter } = params;
    const collection: Collection = this.db.collection(tableName);

    try {
      return await collection.find(filter || {}).toArray();
    } catch (error) {
      logger.error({ error, tableName }, '[MongoDB] Query failed');
      throw error;
    }
  }

  public async close(): Promise<void> {
    await this.client.close();
  }
}

export { MongoDocumentStore };
