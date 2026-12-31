# Ledgerly · AI Business Automation Agent

A local React and Express dashboard for exploring synthetic business transactions. Upload a CSV, compare revenue and expenses, find the largest expense category and download a monthly report. All four tasks work without an API key. Free-form questions use an optional OpenAI integration tested with a mock provider.

[Run locally](#run-locally) · [Try the sample report](#try-the-sample-report) · [Testing and limitations](#testing-and-limitations)

![Ledgerly showing the December 2026 sample](docs/dashboard-desktop.png)

## Run locally

Use Node.js 22 (tested on 22.20.0). From the project root in PowerShell, run these commands. Skip the install if dependencies are already present.

```powershell
cd backend
npm.cmd ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
npm.cmd test
npm.cmd start
```

Use `npm.cmd run dev` for automatic restarts during development. Stop a running server with Ctrl+C before starting another on the same port.

Open [the health endpoint](http://localhost:5000/api/health). The browser sends a GET request. Express matches the mounted path `/api` and route `/health`. The handler sends HTTP 200 with `{"status":"ok"}`. This checks that the API responds. It makes no model calls.

## React dashboard

With the backend running, open a second PowerShell terminal in the project root.

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev
```

Open [Ledgerly](http://localhost:5173). Vite proxies `/api` to port 5000 by default. If 5000 is busy, set `$env:PORT='5002'` before starting Express and `$env:API_PORT='5002'` before starting Vite. Use the same available port in both terminals. Only the backend needs AI configuration.

The dashboard loads [sample.csv](sample.csv) for December 2026 automatically. Upload a synthetic CSV to see all months, then use the calendar to filter. Select **View report** and **Download TXT** to save a report. The quick questions use the current summary. For free-form AI questions, include the month and year or specify all time. Only the sample ID is cached in session storage. Reloading resets custom uploads to the sample view.

From `frontend`, run `npm.cmd test` with Chrome installed, or set `$env:BROWSER_CHANNEL='msedge'` for Edge. The test starts isolated local servers with AI disabled. Run `npm.cmd run build` to produce `frontend/dist`.

[Desktop screenshot](docs/dashboard-desktop.png) · [Mobile screenshot](docs/dashboard-mobile.png)

## Local settings

The server listens on 127.0.0.1. Set `PORT` (default 5000) and `CLIENT_ORIGIN` (default http://localhost:5173) in `backend/.env`. Use [the example](backend/.env.example) as a template. Keep keys only in the ignored local file.

[Express CORS middleware](https://expressjs.com/en/resources/middleware/cors.html) controls which browser origins can read responses. It provides no user authentication. Use synthetic data only.

## Architecture

```text
React UI → Express API → Multer → csv-parse → validated rows in memory
                │                                  │
                ├─ Summary → analyzeData ←─────────┤
                │                └─ generateReport → cards, chart, TXT
                └─ Agent → model requests tool     │
                          → validate name + month  │
                          → JavaScript tool ←──────┘
                          → model explanation + trusted summary → UI
```

CSV means comma-separated values. Each parsed row becomes a JavaScript object in an array. When enabled, a large language model (LLM) interprets questions. A system prompt explains the available tools and their limits. The agent validates the requested function and arguments, then runs the calculation in JavaScript. Only approved model requests may leave the machine.

## API contracts

| Endpoint | Request | Success response |
| --- | --- | --- |
| GET / | None | `{"message":"Business Automation Agent is running"}` |
| GET /api/health | None | `{"status":"ok"}` |
| POST /api/upload | Multipart field `file` containing CSV with date,type,category,amount | HTTP 201 with `{"datasetId":"example","rowCount":4}` |
| POST /api/agent/summary | `{"datasetId":"example","month":"2026-12"}` | HTTP 200 with `{summary, report}` |
| POST /api/agent | `{"datasetId":"example","question":"What was December 2026 profit?"}` | `{answer, tool, summary}` plus `report` for generateReport |

JSON requests use `Content-Type: application/json` with a 100 KiB limit. Errors use `{"error":"message"}`, including 400 for malformed JSON, 404 for unknown routes and 413 for oversized JSON.

## Try the sample report

Run this in PowerShell from the project root while the backend is running. Match the port to your Express process.

```powershell
$api = 'http://localhost:5000/api'
$data = curl.exe -fsS -F "file=@sample.csv" "$api/upload" | ConvertFrom-Json
$body = @{datasetId=$data.datasetId; month='2026-12'} | ConvertTo-Json
$result = Invoke-RestMethod "$api/agent/summary" -Method Post -ContentType 'application/json' -Body $body
$result.report
```

[sample.csv](sample.csv) has four transactions. December revenue is ₹8,50,000, expenses ₹5,20,000 and net profit ₹3,30,000. Maintenance leads expenses at ₹3,20,000.

Use UTF-8 CSV with unique headers. Column order is flexible and extra columns are discarded. Use a real calendar date (`YYYY-MM-DD`), type `revenue` or `expense`, a category of 1–100 printable characters and a nonnegative INR amount such as `19.90` without currency symbols or grouping commas.

[Multer](https://expressjs.com/en/resources/middleware/multer.html) handles one file up to 1 MiB. [csv-parse](https://csv.js.org/parse/api/sync/) reads up to 10,000 transactions plus a header. At most 10 datasets remain in memory for 30 minutes each. Restarting clears them. Anyone with the ID can request that dataset locally. Keep IDs private.

Use `YYYY-MM` to select a month or omit it for `all`. Summary fields include `revenuePaise`, `expensesPaise`, `netProfitPaise`, `transactionCount`, `expensesByCategory` and `highestExpense` (null without expenses). Divide paise by 100 for rupees. The report already formats INR. Missing months and unavailable datasets return 404, unsafe totals 422 and full storage 503.

## Optional AI agent

The backend uses [OpenAI Chat Completions](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create/) with [function calling](https://developers.openai.com/api/docs/guides/function-calling). No provider account or model was available for live verification. Tests use mocked responses. No model is selected by default.

For approved synthetic requests only, set `LLM_MODEL` to an accessible Chat Completions model supporting strict tools and parallel tool control. Set `LLM_API_KEY` privately and `LLM_ENABLED=true` in `backend/.env`. Restart the backend and upload the sample again. Requests may cost money. Leave AI disabled for local calculations.

The first request sends the question, instructions and schemas. The second includes formatted totals, transaction count and up to ten leading expense categories with their labels. Keep questions and category labels synthetic and free of secrets. The server keeps raw rows and dataset IDs local. It requests `store: false`. One tool call is allowed within a 20-second shared timeout.

After uploading with the example above, use the same PowerShell session for an approved live check.

```powershell
$body = @{datasetId=$data.datasetId; question='What was the profit in December 2026?'} | ConvertTo-Json
$result = Invoke-RestMethod "$api/agent" -Method Post -ContentType 'application/json' -Body $body
$result.tool
$result.summary.netProfitPaise
$result.answer
```

Expect `analyzeData` and `33000000` paise. For “Generate a December 2026 report”, expect `generateReport` and a local `report`. Model prose can be wrong. Use `summary` for figures and `report` for downloads.

The API returns 422 for no tool selection, 429 for provider rate limits, 502 for invalid model output or upstream failures, 503 for unavailable configuration or access and 504 for timeout. The local summary endpoint remains independent.

## Testing and limitations

- Run `npm.cmd test` in `backend` for calculation, CSV, HTTP and mocked agent tests. In `frontend`, run `npm.cmd test` for the browser workflow, then `npm.cmd run build`. Both dependency trees must be installed for the browser test.
- The browser test verifies the downloaded report, a mocked provider response through Express, failed uploads, missing months, narrow layouts, expired sample recovery and a simulated backend outage. Live model choice and answer quality remain unverified.
- The dashboard groups categories after the first five into one chart slice. The text report lists all spending categories. Zero-value rows count as transactions and contribute no spending. This demo computes profit as recorded revenue minus recorded expenses.
- This is a single-machine demo. Datasets share a bounded process store. IDs provide access to the corresponding dataset. There are no accounts, ownership checks or durable backups. The dashboard can retain a displayed summary after server expiry until a reload or fresh request.
- Before any shared deployment, add authentication, per-user database isolation, request limits, data retention controls, model cost controls and deployment monitoring. Keep private CSVs, downloaded reports and secrets out of Git.
