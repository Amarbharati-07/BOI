---
name: ML results file pattern
description: How ML outputs flow from the Python pipeline to the Express API to the React frontend.
---

## Rule
The ML pipeline writes JSON to `scripts/ml_results/`; the Express API reads those files at request time; the React frontend consumes typed hooks generated from OpenAPI.

**Why:** The dataset is too large to keep a model in memory on a free-tier server. File-based results are persistent across restarts and trivial to regenerate by re-running the pipeline.

**How to apply:**
- Pipeline output files: `status.json`, `overview.json`, `model_metrics.json`, `feature_importance.json`, `shap_values.json`, `risk_distribution.json`, `predictions.json`, `calibration.json`, `confusion_matrix.json`, `pr_curves.json`.
- API path resolution: `process.cwd()` in the workflow is the artifact dir, so compute workspace root as: `process.cwd().endsWith(path.join("artifacts", "api-server")) ? path.resolve(process.cwd(), "../..") : process.cwd()`.
- Dashboard overview is at `/api/dashboard/overview` (dashboard router), NOT `/api/ml/overview`.
- After changing OpenAPI spec always run: `pnpm --filter @workspace/api-spec run codegen`.
