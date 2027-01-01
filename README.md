# Ledgerly · AI Business Automation Agent

A React and Express dashboard for exploring synthetic business transactions. Upload a CSV, compare revenue and expenses, find the largest expense category and download a monthly report. All four tasks work without an API key. For free-form questions, choose [Gemini 3.5 Flash-Lite](#gemini-free-tier-setup) or [local Qwen3](#local-ai-setup).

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

## Gemini free-tier setup

Ledgerly supports [Gemini 3.5 Flash-Lite](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite) through [Google's Chat Completions endpoint](https://ai.google.dev/gemini-api/docs/openai). Choose a **Free tier** project with billing disabled in [Google AI Studio](https://aistudio.google.com/api-keys). The app cannot verify your billing tier. Google limits free usage and may use free-tier content to improve products. Review [pricing and data use](https://ai.google.dev/gemini-api/docs/pricing). Use only synthetic questions, category labels and data.

In the ignored `backend/.env`, set `LLM_PROVIDER=gemini`, `LLM_ENABLED=true` and enter the key in `GEMINI_API_KEY`. Leave `LLM_MODEL` unchanged for switching back to Qwen. Keep secrets out of the frontend and the example file. Restart Express after changing settings.

Run `npm.cmd run ai:check` in backend to check configuration offline. After verifying the project is on the free tier, `npm.cmd run ai:check -- --live` sends two synthetic questions with up to four Google API requests. The app sends the question, instructions, schemas and calculated totals with up to ten category labels. When quota runs out, the app reports the error without retries or provider switching. The local summary and report still work. Switch back manually with `LLM_PROVIDER=local` and the setup below.

## Local AI setup

The default provider runs [Qwen3 1.7B](https://huggingface.co/Qwen/Qwen3-1.7B-GGUF) locally with [llama.cpp](https://github.com/ggml-org/llama.cpp/releases/tag/b13870). No API key, credits or hosted inference service is required. The one-time Windows x64 download is approximately 1.87 GB plus space to unpack the runtime. The setup script checks both SHA-256 hashes. Downloads stay in the ignored `.local-ai` folder.

Use the settings from [backend/.env.example](backend/.env.example) in `backend/.env`. For an existing setup, set `LLM_PROVIDER=local`, `LLM_MODEL=qwen3-1.7b` and `LLM_ENABLED=true`, then restart Express. Leave the key blank.

In a separate PowerShell terminal from the project root, run the following commands. Skip setup on subsequent starts.

```powershell
cd backend
npm.cmd run ai:setup
npm.cmd run ai:start
```

Leave that terminal open for chat. The launcher uses NVIDIA Vulkan when detected. To force CPU execution, set `$env:LLM_DEVICE='none'` before starting. The model listens on 127.0.0.1:18080 in offline mode. It does not fall back to an external provider. If the model is stopped, quick questions and TXT reports still work.

From another backend terminal, run `npm.cmd run ai:check` to inspect configuration. With local settings, `npm.cmd run ai:check -- --live` asks the running local model two questions and checks tool selection, period, profit and report contents. Review both explanations for accuracy.

The model sees the question, instructions and tool schemas, then computed figures and up to ten leading expense categories. Use synthetic data. The backend keeps raw transactions and IDs out of model requests. One tool call is allowed per question within a shared 20-second timeout.

**Optional paid provider.** Only an explicit `LLM_PROVIDER=openai` selects OpenAI. This requires a compatible OpenAI model and a private key. Both dashboard chat and live checks can incur charges in that mode. Keep the local provider selected for offline use.

After uploading with the example above, run this in the same PowerShell session.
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
- The browser test verifies the downloaded report, a mocked provider response through Express, failed uploads, missing months, narrow layouts, expired sample recovery and a simulated backend outage.
- Separate live checks ran against Gemini 3.5 Flash-Lite through the backend and Qwen3 1.7B through Chrome. Both selected `analyzeData` for the December profit question and `generateReport` for the report request. Both returned the expected ₹3,30,000 profit. Other prompts and datasets can produce different results.
- The dashboard groups categories after the first five into one chart slice. The text report lists all spending categories. Zero-value rows count as transactions and contribute no spending. This demo computes profit as recorded revenue minus recorded expenses.
- This is a single-machine demo. Datasets share a bounded process store. IDs provide access to the corresponding dataset. There are no accounts, ownership checks or durable backups. The dashboard can retain a displayed summary after server expiry until a reload or fresh request.
- Before any shared deployment, add authentication, per-user database isolation, request limits, data retention controls, model cost controls and deployment monitoring. Keep private CSVs, downloaded reports and secrets out of Git.
