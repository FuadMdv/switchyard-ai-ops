/** The two things a Postgres client must be able to do. PGlite fits as it is. */
export type Queries = { query<Row>(text: string, values?: unknown[]): Promise<{ rows: Row[] }> };
export type Sql = Queries & { transaction<T>(work: (tx: Queries) => Promise<T>): Promise<T | undefined> };

type Row = Record<string, unknown>;

const toColumn = (field: string) => field.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
const toField = (column: string) => column.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());
const toValue = (value: unknown) => (value !== null && typeof value === "object" ? JSON.stringify(value) : value);

/** Column names come from our own types, never from a request. Values always travel as parameters. */
export function insertStatement(table: string, record: Row) {
  const columns = Object.keys(record).map(toColumn);
  const places = columns.map((_, index) => `$${index + 1}`);
  return {
    text: `insert into ${table} (${columns.map((column) => `"${column}"`).join(", ")}) values (${places.join(", ")})`,
    values: Object.values(record).map(toValue),
  };
}

export const insert = (db: Queries, table: string, record: Row) => {
  const { text, values } = insertStatement(table, record);
  return db.query(text, values);
};

export function fromRow<T>(row: Row): T {
  const fields = Object.entries(row).map(([column, value]) => [toField(column), value instanceof Date ? value.toISOString() : value]);
  return Object.fromEntries(fields) as T;
}
