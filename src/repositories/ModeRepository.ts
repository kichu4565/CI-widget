import { AppConfig } from '../config/appConfig';
import { DocumentStoreFactory } from '../config/connections/DocumentStoreFactory';
import { IDocumentStore } from '../config/connections/IDocumentStore';
export interface ModeRecord {
  did?: string;
  deviceId?: string;
  allModes?: Record<string, string> | string;
  currMode?: string;
  changedMode?: string;
  timestamp?: string | number;
}

class ModeRepository {
  private store: IDocumentStore;

  constructor(store: IDocumentStore = DocumentStoreFactory.create()) {
    this.store = store;
  }

  async findLatestByDeviceAndCommand(deviceId: string, commandAbbr: string): Promise<ModeRecord | null> {
    const tableName = AppConfig.getConfig().dynamodb?.modeTable || 'modes';
    const did = `${deviceId}.${commandAbbr}`;
    console.log('[ModeRepo Query]', { tableName, did, deviceId, commandAbbr });

    const results = await this.store.query({ tableName, filter: { did } }) as ModeRecord[];
    console.log('[ModeRepo Results]', { count: results.length, results: results.slice(0, 2) });

    const sorted = results.sort((left, right) => Number(right.timestamp || 0) - Number(left.timestamp || 0));
    console.log('[ModeRepo Sorted]', {
      count: sorted.length,
      firstResult: sorted[0]
    });

    return sorted[0] || null;
  }
}

export { ModeRepository };
