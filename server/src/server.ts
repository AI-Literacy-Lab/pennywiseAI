import "dotenv/config";
import express from "express";
import cors from "cors";
import { z } from "zod";
import { db, type ExpenseRow } from "./db.js";

const app = express();
const port = Number(process.env.PORT ?? 3001);
const baseCurrency = process.env.BASE_CURRENCY ?? "USD";
app.use(cors());
app.use(express.json());

const expenseQuery = `
  SELECT e.*, c.name AS category_name, c.color
  FROM expenses e JOIN categories c ON c.id = e.category_id
`;
const expenseSchema = z.object({
  amount: z.coerce.number().positive(),
  currency: z.string().length(3).transform((v) => v.toUpperCase()),
  description: z.string().trim().min(1).max(200),
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  categoryId: z.coerce.number().int().positive()
});

app.get("/api", (_req, res) => res.json({
  name: "Pennywise Expense Tracker API",
  status: "running",
  health: "/api/health",
  expenses: "/api/expenses"
}));
app.get("/api/health", (_req, res) => res.json({ ok: true, ollama: process.env.OLLAMA_MODEL ?? "not configured" }));
app.get("/api/categories", (_req, res) => res.json(db.prepare("SELECT * FROM categories ORDER BY name").all()));

app.get("/api/expenses", (req, res) => {
  const { from, to, categoryId } = req.query;
  const conditions: string[] = [];
  const params: (string | number)[] = [];
  if (typeof from === "string") { conditions.push("e.expense_date >= ?"); params.push(from); }
  if (typeof to === "string") { conditions.push("e.expense_date <= ?"); params.push(to); }
  if (typeof categoryId === "string" && categoryId) { conditions.push("e.category_id = ?"); params.push(Number(categoryId)); }
  const where = conditions.length ? ` WHERE ${conditions.join(" AND ")}` : "";
  const rows = db.prepare(`${expenseQuery}${where} ORDER BY e.expense_date DESC, e.id DESC`).all(...params);
  res.json(rows);
});

app.post("/api/expenses", (req, res) => {
  const parsed = expenseSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid expense" });
  const value = parsed.data;
  const result = db.prepare("INSERT INTO expenses (amount, currency, description, expense_date, category_id) VALUES (?, ?, ?, ?, ?)")
    .run(value.amount, value.currency, value.description, value.expenseDate, value.categoryId);
  res.status(201).json(db.prepare(`${expenseQuery} WHERE e.id = ?`).get(result.lastInsertRowid));
});

app.put("/api/expenses/:id", (req, res) => {
  const parsed = expenseSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid expense" });
  const value = parsed.data;
  const result = db.prepare("UPDATE expenses SET amount=?, currency=?, description=?, expense_date=?, category_id=?, updated_at=CURRENT_TIMESTAMP WHERE id=?")
    .run(value.amount, value.currency, value.description, value.expenseDate, value.categoryId, Number(req.params.id));
  if (!result.changes) return res.status(404).json({ error: "Expense not found" });
  res.json(db.prepare(`${expenseQuery} WHERE e.id = ?`).get(Number(req.params.id)));
});

app.delete("/api/expenses/:id", (req, res) => {
  const result = db.prepare("DELETE FROM expenses WHERE id = ?").run(Number(req.params.id));
  if (!result.changes) return res.status(404).json({ error: "Expense not found" });
  res.status(204).end();
});

app.get("/api/reports/summary", (req, res) => {
  const month = typeof req.query.month === "string" ? req.query.month : new Date().toISOString().slice(0, 7);
  const rows = db.prepare(`${expenseQuery} WHERE substr(e.expense_date, 1, 7) = ?`).all(month) as ExpenseRow[];
  const total = rows.reduce((sum, row) => sum + row.amount, 0);
  const byCategory = Object.values(rows.reduce<Record<string, { name: string; total: number; color: string }>>((acc, row) => {
    acc[row.category_name] ??= { name: row.category_name, total: 0, color: row.color };
    acc[row.category_name].total += row.amount;
    return acc;
  }, {}));
  const byDay = Object.values(rows.reduce<Record<string, { date: string; total: number }>>((acc, row) => {
    acc[row.expense_date] ??= { date: row.expense_date, total: 0 };
    acc[row.expense_date].total += row.amount;
    return acc;
  }, {})).sort((a, b) => a.date.localeCompare(b.date));
  res.json({ month, baseCurrency, total, count: rows.length, average: rows.length ? total / rows.length : 0, byCategory, byDay });
});

app.get("/api/currency/convert", async (req, res) => {
  const parsed = z.object({
    amount: z.coerce.number().positive(),
    from: z.string().length(3).transform((value) => value.toUpperCase()),
    to: z.string().length(3).transform((value) => value.toUpperCase())
  }).safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: "Enter a valid positive amount and 3-letter currencies." });

  const { amount, from, to } = parsed.data;
  if (from === to) return res.json({ amount, currency: to, rate: 1, date: null, base: from, quote: to });

  try {
    const response = await fetch(`https://api.frankfurter.dev/v2/rate/${encodeURIComponent(from)}/${encodeURIComponent(to)}`);
    if (!response.ok) return res.status(response.status === 404 ? 400 : 502).json({ error: "Currency pair is not available." });
    const quote = await response.json() as { date: string; base: string; quote: string; rate: number };
    res.json({ amount: Number((amount * quote.rate).toFixed(2)), currency: quote.quote, rate: quote.rate, date: quote.date, base: quote.base, quote: quote.quote });
  } catch {
    res.status(502).json({ error: "Currency service is unavailable. Try again shortly." });
  }
});

app.get("/api/expenses/export.csv", (req, res) => {
  const { from, to, categoryId } = req.query;
  const conditions: string[] = []; const params: (string | number)[] = [];
  if (typeof from === "string") { conditions.push("e.expense_date >= ?"); params.push(from); }
  if (typeof to === "string") { conditions.push("e.expense_date <= ?"); params.push(to); }
  if (typeof categoryId === "string" && categoryId) { conditions.push("e.category_id = ?"); params.push(Number(categoryId)); }
  const rows = db.prepare(`${expenseQuery}${conditions.length ? ` WHERE ${conditions.join(" AND ")}` : ""} ORDER BY e.expense_date DESC`).all(...params) as ExpenseRow[];
  const escape = (v: unknown) => `"${String(v ?? "").replaceAll('"', '""')}"`;
  const csv = ["Date,Description,Category,Amount,Currency", ...rows.map((r) => [r.expense_date, r.description, r.category_name, r.amount, r.currency].map(escape).join(","))].join("\n");
  res.setHeader("Content-Type", "text/csv");
  res.setHeader("Content-Disposition", "attachment; filename=expenses.csv");
  res.send(csv);
});

app.post("/api/ai/categorize", async (req, res) => {
  const description = z.string().min(1).parse(req.body.description);
  const categories = db.prepare("SELECT id, name FROM categories ORDER BY name").all() as { id: number; name: string }[];
  try {
    const response = await fetch(`${process.env.OLLAMA_BASE_URL ?? "http://localhost:11434"}/api/generate`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: process.env.OLLAMA_MODEL ?? "llama3.2", stream: false, format: "json",
        prompt: `Categorize this expense into exactly one category from [${categories.map((c) => c.name).join(", ")}]. Reply JSON only: {"category":"name","confidence":0.0}. Expense: ${description}` })
    });
    if (!response.ok) throw new Error("Ollama unavailable");
    const result = JSON.parse((await response.json() as { response: string }).response);
    const category = categories.find((c) => c.name.toLowerCase() === String(result.category).toLowerCase());
    res.json({ categoryId: category?.id ?? null, categoryName: category?.name ?? null, confidence: Number(result.confidence) || 0 });
  } catch {
    res.status(503).json({ error: "Ollama is unavailable. Start Ollama and try again." });
  }
});

app.post("/api/ai/assistant", async (req, res) => {
  const parsed = z.object({
    question: z.string().trim().min(1).max(500),
    context: z.object({
      summary: z.unknown().optional(),
      expenses: z.array(z.unknown()).max(40).optional()
    }).optional()
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Ask a question about your expenses." });

  const { question, context } = parsed.data;
  const prompt = `You are Pennywise, a concise and practical personal finance assistant.
Answer the user's question using only the expense data in the context below. Do not invent transactions, balances, or currency conversions.
Use short paragraphs or bullets, mention the relevant numbers, and be encouraging. If the data is insufficient, say so clearly.

Expense context:
${JSON.stringify(context ?? {}, null, 2)}

User question: ${question}`;

  try {
    const response = await fetch(`${process.env.OLLAMA_BASE_URL ?? "http://localhost:11434"}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: process.env.OLLAMA_MODEL ?? "llama3.2", stream: false, prompt })
    });
    if (!response.ok) throw new Error("Ollama unavailable");
    const result = await response.json() as { response?: string };
    const answer = result.response?.trim();
    if (!answer) throw new Error("Empty assistant response");
    res.json({ answer });
  } catch {
    res.status(503).json({ error: "Ollama is unavailable. Start Ollama and try again." });
  }
});

app.listen(port, () => console.log(`API running at http://localhost:${port}`));
