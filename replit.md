# MuleGuard — Mule Account Classification System

AI-powered system that classifies financial mule accounts from a BOI dataset using ensemble ML models, serving risk scores and explainability through a real-time dashboard.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `python3 scripts/src/ml_pipeline.py` — re-run the ML training pipeline (writes to `scripts/ml_results/`)
- Required env: `SESSION_SECRET`

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM (optional, not required for ML features)
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)
- ML: scikit-learn, XGBoost, SHAP, imbalanced-learn, pandas, numpy
- Frontend: React + Vite, Recharts, shadcn/ui, Wouter, TanStack Query

## Where things live

- `scripts/src/ml_pipeline.py` — full ML training pipeline (source of truth)
- `scripts/ml_results/` — JSON output files consumed by the API
- `lib/api-spec/openapi.yaml` — OpenAPI contract (source of truth for API)
- `lib/api-client-react/src/generated/` — generated hooks + Zod schemas (do not edit)
- `artifacts/api-server/src/routes/` — Express route handlers (ml.ts, dashboard.ts)
- `artifacts/mule-dashboard/src/pages/` — 5 React dashboard pages

## Architecture decisions

- **Contract-first API**: OpenAPI spec → Orval codegen → typed hooks + Zod validation end-to-end.
- **File-based ML results**: pipeline writes JSON to `scripts/ml_results/`; API reads these files at request time. No DB needed for ML serving.
- **LightGBM replaced by HistGradientBoostingClassifier**: LightGBM requires `libgomp.so.1` (OpenMP) which is unavailable in the Nix sandbox. sklearn's HistGradientBoosting is equally capable and dependency-free.
- **XGBoost uses `tree_method='hist'` + `device='cpu'`**: avoids GPU/OpenMP issues in the Nix environment.
- **SMOTE for class imbalance**: dataset has 111:1 imbalance (9001 normal vs 81 mule). SMOTE oversamples mules in training set.

## Product

- **Overview Dashboard**: KPI cards (total accounts, high/medium/low risk), risk distribution histogram, active model status.
- **Model Metrics**: comparison table (LR vs Gradient Boosting vs XGBoost), Precision-Recall curves, Calibration curve, Confusion Matrix.
- **Explainability**: SHAP summary bar chart (positive/negative feature impact), feature importance ranking table.
- **Risk Intelligence**: risk bucket breakdown with true positive rates, histogram, top high-risk accounts table.
- **Predictions**: paginated test-set predictions table (filterable by risk level), manual prediction form with live risk scoring.

## ML Results (latest run)

- Best model: **XGBoost** — F1: 0.8387, PR-AUC: 0.886, ROC-AUC: 0.996
- Training set: 7,265 samples (after SMOTE: 14,400 balanced), Test: 1,817
- Features selected: 150 / 3,923 (via VarianceThreshold + SelectKBest ANOVA F-test)
- Risk distribution: 14 High / 4 Medium / 1,799 Low (in test set)

## User preferences

- Dark ops-center theme ("Bloomberg terminal meets threat intelligence")
- Dense, info-rich UI with recharts charts and shadcn/ui components

## Gotchas

- **Never import LightGBM** — it requires `libgomp.so.1` which is missing from the Nix sandbox.
- **XGBoost must use `n_jobs=1`** to avoid threading issues.
- After changing the OpenAPI spec, always run `pnpm --filter @workspace/api-spec run codegen`.
- API path for dashboard overview is `/api/dashboard/overview` (not `/api/ml/overview`).

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
