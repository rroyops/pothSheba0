export type DatabaseDialect = 'postgres' | 'sqlite';

export interface RunResult {
  changes: number;
}

export interface AppDatabase {
  readonly dialect: DatabaseDialect;
  get<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T | undefined>;
  all<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T[]>;
  run(sql: string, ...params: unknown[]): Promise<RunResult>;
  exec(sql: string): Promise<void>;
  transaction<T>(fn: (tx: AppDatabase) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}
