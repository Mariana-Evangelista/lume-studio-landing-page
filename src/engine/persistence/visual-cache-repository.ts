import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

export class VisualCacheRepository {
  private db: Database.Database;

  constructor(dbPath = "data/visual-cache.db") {
    mkdirSync(dirname(dbPath), { recursive: true });
    this.db = new Database(dbPath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS visual_cache (
        image_hash TEXT PRIMARY KEY,
        visual_tree TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
    `);
  }

  get(hash: string): string | null {
    const row = this.db.prepare("SELECT visual_tree FROM visual_cache WHERE image_hash = ?").get(hash) as
      | { visual_tree: string }
      | undefined;
    return row ? row.visual_tree : null;
  }

  set(hash: string, visualTree: string): void {
    this.db.prepare(
      "INSERT OR REPLACE INTO visual_cache (image_hash, visual_tree, created_at) VALUES (?, ?, ?)"
    ).run(hash, visualTree, new Date().toISOString());
  }

  close(): void {
    this.db.close();
  }
}