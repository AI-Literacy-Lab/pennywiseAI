# Pennywise — Smart Expense Tracker

## Run locally

```bash
npm install
npm install --prefix client
npm install --prefix server
npm run dev
```

The frontend runs at `http://localhost:5173` and the API at `http://localhost:3001`.

## Local Ollama

Install Ollama, then pull a model:

```bash
ollama pull llama3.2
```

Copy `server/.env.example` to `server/.env` to customize `OLLAMA_MODEL` or `OLLAMA_BASE_URL`. Ollama is optional: expense CRUD and reporting work without it, while the category suggestion button displays an offline message.

## Included

- Expense create, edit, delete, filtering, and categorization
- Monthly totals and responsive charts
- CSV export using active filters
- Local Ollama category suggestions
- Local AI assistant for spending questions and saving ideas
- SQLite persistence in `server/data/expenses.sqlite`

## OpenCode currency MCP

This project includes a project-local OpenCode MCP configuration for
Frankfurter:

```text
https://mcp.frankfurter.dev/
```

OpenCode will discover the server from `opencode.json`. It provides:

- `convert` — convert an amount between currencies or supported assets
- `get_rates` — look up current or historical reference rates
- `list_currencies` — search supported currencies and assets
- `list_providers` — inspect available rate providers

Check the connection with:

```bash
opencode mcp list
```

The server is configured without OAuth because Frankfurter requires no API key
or registration. In OpenCode, MCP tools are available through the
`frankfurter` server after the connection reports `connected`.
