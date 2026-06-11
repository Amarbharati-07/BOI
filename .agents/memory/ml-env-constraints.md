---
name: ML environment constraints
description: Which ML libraries work and which fail in the Replit Nix sandbox for this project.
---

## Rule
Never import LightGBM. Use HistGradientBoostingClassifier (sklearn) or XGBoost instead.

**Why:** LightGBM requires `libgomp.so.1` (OpenMP shared library) which is not present in the Nix sandbox. The package installs but crashes at import with `OSError: libgomp.so.1: cannot open shared object file`. `nix-env -iA nixpkgs.libgomp` also fails (attribute not found).

**How to apply:**
- Replace any `import lightgbm as lgb` with `from sklearn.ensemble import HistGradientBoostingClassifier`.
- XGBoost works but requires `tree_method='hist'`, `device='cpu'`, `n_jobs=1` to avoid threading/GPU issues.
- SHAP works for XGBoost via `shap.TreeExplainer`. For HistGBM use `shap.Explainer` with a small background sample.
- `CalibratedClassifierCV(cv='prefit')` is not valid in this sklearn version — use integer cv or omit cv entirely.
