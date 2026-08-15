/**
 * Verwijdert testproducten uit de database. Alles wat aan een product hangt
 * (etiket, partijen, mutaties, prijzen) verdwijnt mee via ON DELETE CASCADE.
 *
 * Gebruik: node scripts/clean-testdata.mjs "Naam 1" "Naam 2"
 */
import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";

const names = process.argv.slice(2);
if (names.length === 0) {
  console.log('Geef één of meer productnamen op, bijv: node scripts/clean-testdata.mjs "Testbrood"');
  process.exit(1);
}

const BAKESYS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ROOT = process.env.BAKESYS_ROOT || path.resolve(BAKESYS, "..");
const DB_PATH = process.env.BAKESYS_DB || path.join(ROOT, "data", "bakesys.db");

const db = new Database(DB_PATH);
db.pragma("foreign_keys = ON");

const find = db.prepare("SELECT id, name FROM products WHERE name = ?");
const del = db.prepare("DELETE FROM products WHERE id = ?");

let removed = 0;
db.transaction(() => {
  for (const name of names) {
    for (const row of find.all(name)) {
      del.run(row.id);
      console.log(`verwijderd: ${row.name} (${row.id})`);
      removed++;
    }
  }
})();

console.log(`${removed} product(en) verwijderd.`);
console.log(`Producten over: ${db.prepare("SELECT COUNT(*) AS n FROM products").get().n}`);
db.close();
