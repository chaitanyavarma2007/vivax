# Benchmark Methodology & Results

## 1. Load Test Methodology (`load-tests/vivax-load-test.js`)
The reproducible k6 load script (`load-tests/vivax-load-test.js`) models realistic viva examination traffic across three stages:
1. **Ramp-up**: 15s to 10 virtual users (VUs)
2. **Steady load**: 30s at 25 VUs
3. **Ramp-down**: 15s to 0 VUs

### Operations Benchmarked
- `POST /api/v1/auth/login` (bcrypt verification + JWT/refresh issuance)
- `GET /api/v1/questions?page=1&limit=20` (filtered/paginated question bank query)
- `GET /api/v1/exams?page=1&limit=10` (student eligible exam lookup)
- `POST /api/v1/exams/:id/start` (randomized question selection + transactional session creation)
- `PUT /api/v1/sessions/:id/answers/:questionId` (concurrent answer persistence)
- `GET /api/v1/sessions/history` (student history retrieval)

### Threshold Targets
- `http_req_failed`: `< 5%`
- `http_req_duration`: `p(95) < 500ms`

## 2. Running the Benchmark
Start the full stack (`docker compose up --build` or local backend + PostgreSQL + seed), then run:
```bash
k6 run -e BASE_URL=http://localhost:4000/api/v1 load-tests/vivax-load-test.js
```

## 3. Execution Status
- `k6` CLI is not installed in the verification environment (`k6` command unavailable), so live k6 load-test latency/throughput measurements were **not executed** here and are intentionally not fabricated.
- Run the command above in an environment with `k6` installed against a running VivaX stack to capture actual `p50`/`p95` latency and error rates.
