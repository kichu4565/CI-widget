export interface GetParams {
  tableName: string;
  key: Record<string, any>;
}

export interface QueryParams {
  tableName: string;
  filter?: Record<string, any>;
}

export interface IDocumentStore {
  get(params: GetParams): Promise<any>;
  query(params: QueryParams): Promise<any[]>;
  update?(params: any): Promise<void>;
}
