import Database from "better-sqlite3";
import path from "node:path";
import fs from "node:fs";

const dataDir = path.resolve(process.cwd(), "data");
fs.mkdirSync(dataDir, { recursive: true });

export const db = new Database(path.join(dataDir, "expenses.sqlite"));
db.pragma("foreign_keys = ON");
db.exec(`
  CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    color TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS expenses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    amount REAL NOT NULL CHECK(amount > 0),
    currency TEXT NOT NULL DEFAULT 'USD',
    description TEXT NOT NULL,
    expense_date TEXT NOT NULL,
    category_id INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(category_id) REFERENCES categories(id)
  );
`);

const categories = [
  ["Food", "#f97316"], ["Transport", "#0ea5e9"], ["Housing", "#8b5cf6"],
  ["Entertainment", "#ec4899"], ["Health", "#10b981"], ["Shopping", "#eab308"],
  ["Bills", "#64748b"], ["Other", "#94a3b8"]
];
const insertCategory = db.prepare("INSERT OR IGNORE INTO categories (name, color) VALUES (?, ?)");
for (const category of categories) insertCategory.run(...category);

export type ExpenseRow = {
  id: number; amount: number; currency: string; description: string;
  expense_date: string; category_id: number; category_name: string; color: string;
};
