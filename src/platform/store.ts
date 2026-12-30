export type Value = string | number | null;

export interface Statement {
  bind(...values: Value[]): Statement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta: { changes: number } }>;
}

export interface Database {
  prepare(sql: string): Statement;
  batch(statements: Statement[]): Promise<unknown>;
}

export class Store {
  constructor(private readonly database: Database) {}

  query(sql: string, ...values: Value[]): Statement {
    return this.database.prepare(sql).bind(...values);
  }

  async all<T>(sql: string, ...values: Value[]): Promise<T[]> {
    return (await this.query(sql, ...values).all<T>()).results;
  }

  first<T>(sql: string, ...values: Value[]): Promise<T | null> {
    return this.query(sql, ...values).first<T>();
  }

  async run(sql: string, ...values: Value[]): Promise<number> {
    return (await this.query(sql, ...values).run()).meta.changes;
  }

  async batch(statements: Statement[]): Promise<void> {
    if (statements.length) await this.database.batch(statements);
  }
}
