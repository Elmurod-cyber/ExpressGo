import { createHash, randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export const PB_TABLE = "pb_records";

export function pbSelectSql() {
  return `select id, body from ${PB_TABLE} where collection = $1`;
}

type Row = { id: string; body: Record<string, unknown> };

const buckets = new Map<string, Map<string, Row>>();
let memoryOnly = false;
let pool: { query: (text: string, values?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> } | null = null;
const FILE = join(process.cwd(), "data", "pb.json");

function bucket(collection: string) {
  const name = collection.trim();
  if (!name || name.includes("/") || name.includes("\\")) throw new Error("Noto‘g‘ri pb to‘plami.");
  let found = buckets.get(name);
  if (!found) {
    found = new Map();
    buckets.set(name, found);
  }
  return found;
}

export function usePbMemoryOnly() {
  memoryOnly = true;
  pool = null;
  buckets.clear();
}

function rememberFile() {
  if (memoryOnly || pool) return;
  mkdirSync(dirname(FILE), { recursive: true });
  const dump: Record<string, Row[]> = {};
  for (const [name, rows] of buckets) dump[name] = [...rows.values()];
  writeFileSync(FILE, JSON.stringify(dump));
}

function loadFile() {
  if (memoryOnly || !existsSync(FILE)) return;
  try {
    const dump = JSON.parse(readFileSync(FILE, "utf8")) as Record<string, Row[]>;
    for (const [name, rows] of Object.entries(dump)) {
      const map = bucket(name);
      for (const row of rows) map.set(row.id, row);
    }
  } catch {
    console.warn("pb.json o‘qilmadi.");
  }
}

export async function connectPbDatabase() {
  if (memoryOnly) return;
  loadFile();
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return;
  const { Pool } = await import("pg");
  const needsSsl = /supabase\.(co|com)/i.test(url) || /sslmode=require/i.test(url);
  const next = new Pool(needsSsl ? { connectionString: url, ssl: { rejectUnauthorized: false } } : { connectionString: url });
  await next.query(
    `create table if not exists ${PB_TABLE} (
      collection text not null,
      id text not null,
      body jsonb not null,
      primary key (collection, id)
    )`,
  );
  pool = next;
  const loaded = await next.query(`select collection, id, body from ${PB_TABLE}`);
  for (const row of loaded.rows) {
    const collection = String(row.collection);
    bucket(collection).set(String(row.id), { id: String(row.id), body: (row.body ?? {}) as Record<string, unknown> });
  }
}

export async function pbList(collection: string): Promise<Row[]> {
  if (pool) {
    const result = await pool.query(pbSelectSql(), [collection]);
    return result.rows.map((row) => ({ id: String(row.id), body: (row.body ?? {}) as Record<string, unknown> }));
  }
  return [...bucket(collection).values()];
}

export async function pbPut(collection: string, id: string, body: Record<string, unknown>) {
  const row = { id, body };
  bucket(collection).set(id, row);
  if (pool) {
    await pool.query(
      `insert into ${PB_TABLE} (collection, id, body) values ($1, $2, $3::jsonb)
       on conflict (collection, id) do update set body = excluded.body`,
      [collection, id, JSON.stringify(body)],
    );
  } else rememberFile();
}

export async function pbDelete(collection: string, id: string) {
  bucket(collection).delete(id);
  if (pool) await pool.query(`delete from ${PB_TABLE} where collection = $1 and id = $2`, [collection, id]);
  else rememberFile();
}

export function pbToken() {
  return randomBytes(32).toString("hex");
}

export function pbHash(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export function pbId() {
  return randomUUID();
}
