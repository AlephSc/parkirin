export type DbRow = Record<string, unknown>;

export type DbQueryResult<T = DbRow> = {
  rows: T[];
  rowCount: number | null;
};

/** Permukaan query minimum yang dipakai service; bisa berasal dari pg, PGlite, atau test. */
export interface DbExecutor {
  query<T = DbRow>(text: string, values?: readonly unknown[]): Promise<DbQueryResult<T>>;
}

export interface Db extends DbExecutor {
  exec(sql: string): Promise<void>;
  transaction<T>(work: (tx: DbExecutor) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}
