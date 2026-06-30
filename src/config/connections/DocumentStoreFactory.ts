import { IDocumentStore } from './IDocumentStore';
import { DynamoDocumentStore } from './DynamoDocumentStore';
import { MongoDocumentStore } from './MongoDocumentStore';
import { AppConfig } from '../appConfig';
import logger from '../Logger';

class DocumentStoreFactory {
  static create(): IDocumentStore {
    const config = AppConfig.getConfig();

    if (config.deploymentMode === 'edge') {
      logger.info('[DocumentStore] Using MongoDB (edge mode)');
      return new MongoDocumentStore();
    }

    logger.info('[DocumentStore] Using DynamoDB (cloud mode)');
    return new DynamoDocumentStore();
  }
}

export { DocumentStoreFactory };
