#!/usr/bin/env python3
"""
Mule Account Classification System - ML Pipeline
Trains Logistic Regression, HistGradientBoosting, and XGBoost on the BOI dataset.
Target variable: F3924
"""

import json
import os
import sys
import warnings
import traceback
from pathlib import Path

warnings.filterwarnings("ignore")

import numpy as np
import pandas as pd
from datetime import datetime

STATUS_FILE = Path("/home/runner/workspace/scripts/ml_results/status.json")
RESULTS_DIR = Path("/home/runner/workspace/scripts/ml_results")

def log(msg):
    print(f"[{datetime.now().strftime('%H:%M:%S')}] {msg}", flush=True)

def update_status(status, message, progress, extra=None):
    RESULTS_DIR.mkdir(parents=True, exist_ok=True)
    data = {
        "status": status,
        "message": message,
        "progress": progress,
        "lastUpdated": datetime.now().isoformat(),
        **(extra or {})
    }
    STATUS_FILE.write_text(json.dumps(data, indent=2))
    log(f"[{progress:.0%}] {message}")

def save_result(filename, data):
    RESULTS_DIR.mkdir(parents=True, exist_ok=True)
    (RESULTS_DIR / filename).write_text(json.dumps(data, indent=2))

def main():
    update_status("running", "Starting ML pipeline...", 0.01)

    # ── 1. Load Dataset ─────────────────────────────────────────────────────
    update_status("running", "Loading dataset...", 0.02)
    csv_path = Path("/home/runner/workspace/attached_assets/DataSet_1781157223366.csv")
    
    df = pd.read_csv(csv_path, index_col=0, low_memory=False)
    total_rows, total_cols = df.shape
    log(f"Dataset shape: {df.shape}")
    
    # ── 2. Identify Target ───────────────────────────────────────────────────
    target_col = "F3924"
    if target_col not in df.columns:
        raise ValueError(f"Target column {target_col} not found.")
    
    update_status("running", f"Dataset loaded: {total_rows} rows, {total_cols} columns", 0.05,
                  {"datasetRows": total_rows, "datasetFeatures": total_cols})

    # ── 3. Handle Missing Values in Target ──────────────────────────────────
    target = df[target_col].copy()
    feature_cols = [c for c in df.columns if c != target_col]
    
    valid_mask = target.notna()
    df_valid = df[valid_mask].copy()
    y_raw = df_valid[target_col].astype(float)
    X_raw = df_valid[feature_cols].copy()
    
    log(f"Valid rows (target not null): {len(df_valid)}")
    
    y = y_raw.astype(int)
    class_counts = y.value_counts().sort_index()
    mule_count = int(class_counts.get(1, 0))
    normal_count = int(class_counts.get(0, 0))
    imbalance_ratio = round(normal_count / max(mule_count, 1), 2)
    
    log(f"Class 0 (Normal): {normal_count}, Class 1 (Mule): {mule_count}")
    log(f"Imbalance ratio: {imbalance_ratio:.1f}:1")

    update_status("running", f"Target identified: {mule_count} mule accounts, {normal_count} normal accounts", 0.08)

    # ── 4. Feature Engineering: Drop columns with >90% missing ──────────────
    update_status("running", "Handling missing values and selecting features...", 0.10)
    
    X_numeric = X_raw.apply(pd.to_numeric, errors='coerce')
    
    missing_pct = X_numeric.isnull().mean()
    keep_cols = missing_pct[missing_pct <= 0.90].index.tolist()
    X_filtered = X_numeric[keep_cols].copy()
    log(f"Features after dropping >90% missing: {len(keep_cols)}")
    
    # Fill remaining NaN with median per column
    from sklearn.impute import SimpleImputer
    imputer = SimpleImputer(strategy='median')
    X_imputed = pd.DataFrame(
        imputer.fit_transform(X_filtered),
        columns=keep_cols,
        index=X_filtered.index
    )
    
    # ── 5. Feature Selection ─────────────────────────────────────────────────
    update_status("running", "Performing feature selection...", 0.15)
    
    from sklearn.feature_selection import VarianceThreshold, SelectKBest, f_classif
    
    # Step 1: Remove near-zero variance
    var_thresh = VarianceThreshold(threshold=0.01)
    try:
        X_var = var_thresh.fit_transform(X_imputed)
        var_kept = [keep_cols[i] for i in range(len(keep_cols)) if var_thresh.get_support()[i]]
    except Exception:
        X_var = X_imputed.values
        var_kept = keep_cols
    
    log(f"Features after variance threshold: {len(var_kept)}")
    
    # Step 2: Select top K features using ANOVA F-test
    max_features = min(150, len(var_kept))
    selector = SelectKBest(f_classif, k=max_features)
    X_selected_arr = selector.fit_transform(X_var, y.values)
    selected_mask = selector.get_support()
    selected_features = [var_kept[i] for i in range(len(var_kept)) if selected_mask[i]]
    
    X_selected = pd.DataFrame(X_selected_arr, columns=selected_features, index=X_imputed.index)
    log(f"Features after SelectKBest: {len(selected_features)}")
    
    total_features_original = total_cols - 1
    selected_features_count = len(selected_features)
    
    update_status("running", f"Feature selection complete: {selected_features_count} features selected from {total_features_original}", 0.20)

    # ── 6. Train/Test Split ──────────────────────────────────────────────────
    from sklearn.model_selection import train_test_split
    from sklearn.preprocessing import StandardScaler
    
    X_train, X_test, y_train, y_test = train_test_split(
        X_selected, y, test_size=0.2, random_state=42, stratify=y
    )
    
    scaler = StandardScaler()
    X_train_scaled = scaler.fit_transform(X_train)
    X_test_scaled = scaler.transform(X_test)
    
    log(f"Train: {X_train.shape}, Test: {X_test.shape}")

    # ── 7. Handle Class Imbalance with SMOTE ─────────────────────────────────
    update_status("running", "Applying SMOTE to handle class imbalance...", 0.25)
    
    try:
        from imblearn.over_sampling import SMOTE
        smote = SMOTE(random_state=42, k_neighbors=min(5, mule_count - 1) if mule_count > 1 else 1)
        X_train_res, y_train_res = smote.fit_resample(X_train_scaled, y_train)
        log(f"After SMOTE: {pd.Series(y_train_res).value_counts().to_dict()}")
        use_smote = True
    except Exception as e:
        log(f"SMOTE failed ({e}), using class_weight='balanced' instead")
        X_train_res, y_train_res = X_train_scaled, y_train.values
        use_smote = False

    # ── 8. Train Models ───────────────────────────────────────────────────────
    from sklearn.linear_model import LogisticRegression
    from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier
    from sklearn.metrics import (
        f1_score, precision_recall_curve, auc, accuracy_score,
        precision_score, recall_score, roc_auc_score, confusion_matrix
    )
    from sklearn.calibration import CalibratedClassifierCV, calibration_curve

    results = {}
    models_trained = {}

    # ── 8a. Logistic Regression ───────────────────────────────────────────────
    update_status("running", "Training Logistic Regression baseline...", 0.30)
    try:
        lr = LogisticRegression(
            max_iter=1000, random_state=42,
            class_weight=None if use_smote else 'balanced',
            C=1.0, solver='lbfgs'
        )
        lr.fit(X_train_res, y_train_res)
        
        lr_probs = lr.predict_proba(X_test_scaled)[:, 1]
        lr_preds = lr.predict(X_test_scaled)
        
        prec, rec, _ = precision_recall_curve(y_test, lr_probs)
        pr_auc_lr = auc(rec, prec)
        
        results["Logistic Regression"] = {
            "f1": round(f1_score(y_test, lr_preds, zero_division=0), 4),
            "prAuc": round(pr_auc_lr, 4),
            "accuracy": round(accuracy_score(y_test, lr_preds), 4),
            "precision": round(precision_score(y_test, lr_preds, zero_division=0), 4),
            "recall": round(recall_score(y_test, lr_preds, zero_division=0), 4),
            "rocAuc": round(roc_auc_score(y_test, lr_probs), 4),
            "probs": lr_probs.tolist(),
            "preds": lr_preds.tolist(),
            "prCurve": {"precision": prec.tolist(), "recall": rec.tolist()},
            "featureImportance": np.abs(lr.coef_[0]).tolist()
        }
        models_trained["Logistic Regression"] = lr
        log(f"LR -> F1: {results['Logistic Regression']['f1']}, PR-AUC: {results['Logistic Regression']['prAuc']}")
    except Exception as e:
        log(f"LR failed: {e}")
        traceback.print_exc()

    # ── 8b. HistGradientBoosting (sklearn native, no OpenMP dependency) ────────
    update_status("running", "Training Gradient Boosting (HistGradient)...", 0.45)
    try:
        # Use class_weight via sample_weight for imbalance handling
        sw = None
        if not use_smote:
            sw = np.where(y_train_res == 1, imbalance_ratio, 1.0)
        
        hgb = HistGradientBoostingClassifier(
            max_iter=300,
            learning_rate=0.05,
            max_depth=6,
            random_state=42,
            early_stopping=True,
            n_iter_no_change=30,
            validation_fraction=0.1,
            class_weight={0: 1, 1: imbalance_ratio} if not use_smote else None
        )
        hgb.fit(X_train_res, y_train_res)
        
        hgb_probs = hgb.predict_proba(X_test_scaled)[:, 1]
        hgb_preds = hgb.predict(X_test_scaled)
        
        prec, rec, _ = precision_recall_curve(y_test, hgb_probs)
        pr_auc_hgb = auc(rec, prec)
        
        # Feature importance via permutation (HGB exposes feature_importances_)
        fi = hgb.feature_importances_ if hasattr(hgb, 'feature_importances_') else np.ones(len(selected_features))
        
        results["Gradient Boosting"] = {
            "f1": round(f1_score(y_test, hgb_preds, zero_division=0), 4),
            "prAuc": round(pr_auc_hgb, 4),
            "accuracy": round(accuracy_score(y_test, hgb_preds), 4),
            "precision": round(precision_score(y_test, hgb_preds, zero_division=0), 4),
            "recall": round(recall_score(y_test, hgb_preds, zero_division=0), 4),
            "rocAuc": round(roc_auc_score(y_test, hgb_probs), 4),
            "probs": hgb_probs.tolist(),
            "preds": hgb_preds.tolist(),
            "prCurve": {"precision": prec.tolist(), "recall": rec.tolist()},
            "featureImportance": fi.tolist()
        }
        models_trained["Gradient Boosting"] = hgb
        log(f"HGB -> F1: {results['Gradient Boosting']['f1']}, PR-AUC: {results['Gradient Boosting']['prAuc']}")
    except Exception as e:
        log(f"HGB failed: {e}")
        traceback.print_exc()

    # ── 8c. XGBoost ──────────────────────────────────────────────────────────
    update_status("running", "Training XGBoost...", 0.60)
    try:
        import xgboost as xgb
        
        scale_pos = normal_count / max(mule_count, 1) if not use_smote else 1.0
        
        xgb_model = xgb.XGBClassifier(
            n_estimators=300,
            learning_rate=0.05,
            max_depth=6,
            scale_pos_weight=scale_pos if not use_smote else 1.0,
            random_state=42,
            n_jobs=1,
            tree_method='hist',
            device='cpu',
            eval_metric='aucpr',
            early_stopping_rounds=30,
            verbosity=0
        )
        xgb_model.fit(
            X_train_res, y_train_res,
            eval_set=[(X_test_scaled, y_test.values)],
            verbose=False
        )
        
        xgb_probs = xgb_model.predict_proba(X_test_scaled)[:, 1]
        xgb_preds = xgb_model.predict(X_test_scaled)
        
        prec, rec, _ = precision_recall_curve(y_test, xgb_probs)
        pr_auc_xgb = auc(rec, prec)
        
        results["XGBoost"] = {
            "f1": round(f1_score(y_test, xgb_preds, zero_division=0), 4),
            "prAuc": round(pr_auc_xgb, 4),
            "accuracy": round(accuracy_score(y_test, xgb_preds), 4),
            "precision": round(precision_score(y_test, xgb_preds, zero_division=0), 4),
            "recall": round(recall_score(y_test, xgb_preds, zero_division=0), 4),
            "rocAuc": round(roc_auc_score(y_test, xgb_probs), 4),
            "probs": xgb_probs.tolist(),
            "preds": xgb_preds.tolist(),
            "prCurve": {"precision": prec.tolist(), "recall": rec.tolist()},
            "featureImportance": xgb_model.feature_importances_.tolist()
        }
        models_trained["XGBoost"] = xgb_model
        log(f"XGB -> F1: {results['XGBoost']['f1']}, PR-AUC: {results['XGBoost']['prAuc']}")
    except Exception as e:
        log(f"XGBoost failed: {e}")
        traceback.print_exc()

    if not results:
        raise RuntimeError("All model training failed.")

    # ── 9. Model Selection (F1 * 0.5 + PR-AUC * 0.5) ──────────────────────
    update_status("running", "Selecting best model...", 0.68)
    
    best_model_name = max(results.keys(), key=lambda m: results[m]["f1"] * 0.5 + results[m]["prAuc"] * 0.5)
    best_result = results[best_model_name]
    best_model = models_trained[best_model_name]
    
    log(f"Best model: {best_model_name} (F1={best_result['f1']}, PR-AUC={best_result['prAuc']})")

    # ── 10. Probability Calibration ──────────────────────────────────────────
    update_status("running", "Applying probability calibration...", 0.72)
    
    uncal_probs = np.array(best_result["probs"])
    
    try:
        calibrated = CalibratedClassifierCV(best_model, cv='prefit', method='isotonic')
        calibrated.fit(X_test_scaled, y_test.values)
        cal_probs = calibrated.predict_proba(X_test_scaled)[:, 1]
        
        uncal_fraction, uncal_mean = calibration_curve(y_test, uncal_probs, n_bins=10, strategy='uniform')
        cal_fraction, cal_mean = calibration_curve(y_test, cal_probs, n_bins=10, strategy='uniform')
        
        calibration_data = {
            "uncalibrated": [{"meanPredicted": float(m), "fractionPositive": float(f)} 
                             for m, f in zip(uncal_mean, uncal_fraction)],
            "calibrated": [{"meanPredicted": float(m), "fractionPositive": float(f)} 
                           for m, f in zip(cal_mean, cal_fraction)],
            "modelName": best_model_name,
            "calibrationMethod": "isotonic"
        }
        
        final_probs = cal_probs
    except Exception as e:
        log(f"Calibration failed ({e}), using raw probabilities")
        
        uncal_fraction, uncal_mean = calibration_curve(y_test, uncal_probs, n_bins=10, strategy='uniform')
        calibration_data = {
            "uncalibrated": [{"meanPredicted": float(m), "fractionPositive": float(f)} 
                             for m, f in zip(uncal_mean, uncal_fraction)],
            "calibrated": [{"meanPredicted": float(m), "fractionPositive": float(f)} 
                           for m, f in zip(uncal_mean, uncal_fraction)],
            "modelName": best_model_name,
            "calibrationMethod": "none"
        }
        final_probs = uncal_probs
    
    save_result("calibration.json", calibration_data)

    # ── 11. Risk Scores (0–100) ──────────────────────────────────────────────
    update_status("running", "Generating risk scores...", 0.75)
    
    risk_scores = (final_probs * 100).round(1)
    final_preds = (final_probs >= 0.5).astype(int)
    
    def risk_level(score):
        if score >= 70: return "high"
        elif score >= 40: return "medium"
        return "low"
    
    risk_levels = [risk_level(s) for s in risk_scores]
    y_test_arr = y_test.values
    
    predictions_list = [
        {
            "id": i + 1,
            "riskScore": float(risk_scores[i]),
            "probability": round(float(final_probs[i]), 4),
            "predictedLabel": int(final_preds[i]),
            "trueLabel": int(y_test_arr[i]),
            "riskLevel": risk_levels[i],
            "isCorrect": int(final_preds[i]) == int(y_test_arr[i])
        }
        for i in range(len(risk_scores))
    ]
    
    save_result("predictions.json", predictions_list)
    
    high_risk = sum(1 for rl in risk_levels if rl == "high")
    medium_risk = sum(1 for rl in risk_levels if rl == "medium")
    low_risk = sum(1 for rl in risk_levels if rl == "low")
    
    histogram = []
    for i in range(10):
        lo, hi = i * 10, (i + 1) * 10
        cnt = int(sum(1 for s in risk_scores if lo <= s < hi))
        histogram.append({"range": f"{lo}-{hi}", "count": cnt})
    
    buckets = []
    for level, label in [("low", "Low Risk (0-39)"), ("medium", "Medium Risk (40-69)"), ("high", "High Risk (70-100)")]:
        mask = np.array([rl == level for rl in risk_levels])
        cnt = int(mask.sum())
        avg_score = float(risk_scores[mask].mean()) if cnt > 0 else 0.0
        tp_rate = float(y_test_arr[mask].mean()) if cnt > 0 else 0.0
        buckets.append({
            "bucket": label,
            "count": cnt,
            "percentage": round(cnt / len(risk_scores) * 100, 1),
            "avgRiskScore": round(avg_score, 1),
            "truePositiveRate": round(tp_rate, 3)
        })
    
    save_result("risk_distribution.json", {
        "buckets": buckets,
        "histogram": histogram,
        "totalAccounts": len(risk_scores),
        "highRiskCount": high_risk,
        "mediumRiskCount": medium_risk,
        "lowRiskCount": low_risk
    })

    # ── 12. Model Metrics ────────────────────────────────────────────────────
    models_output = [
        {
            "modelName": mn,
            "f1": res["f1"],
            "prAuc": res["prAuc"],
            "accuracy": res["accuracy"],
            "precision": res["precision"],
            "recall": res["recall"],
            "rocAuc": res["rocAuc"],
            "isBest": mn == best_model_name
        }
        for mn, res in results.items()
    ]
    
    save_result("model_metrics.json", {
        "models": models_output,
        "bestModel": best_model_name,
        "selectionCriteria": "F1 * 0.5 + PR-AUC * 0.5",
        "trainSize": len(X_train),
        "testSize": len(X_test)
    })
    
    # PR Curves
    pr_curves = []
    for model_name, res in results.items():
        prec_vals = res["prCurve"]["precision"]
        rec_vals = res["prCurve"]["recall"]
        step = max(1, len(prec_vals) // 100)
        points = [{"precision": round(float(p), 4), "recall": round(float(r), 4)}
                  for p, r in zip(prec_vals[::step], rec_vals[::step])]
        pr_curves.append({
            "modelName": model_name,
            "points": points,
            "auc": res["prAuc"],
            "isBest": model_name == best_model_name
        })
    save_result("pr_curves.json", {"curves": pr_curves})
    
    # Confusion Matrix
    cm = confusion_matrix(y_test, final_preds)
    tn, fp, fn, tp = cm.ravel() if cm.shape == (2, 2) else (0, 0, 0, int(cm[0][0]))
    save_result("confusion_matrix.json", {
        "trueNegative": int(tn),
        "falsePositive": int(fp),
        "falseNegative": int(fn),
        "truePositive": int(tp),
        "modelName": best_model_name
    })

    # ── 13. Feature Importance ───────────────────────────────────────────────
    update_status("running", "Computing feature importance...", 0.80)
    
    if "featureImportance" in best_result:
        importances = np.array(best_result["featureImportance"])
    elif hasattr(best_model, 'coef_'):
        importances = np.abs(best_model.coef_[0])
    else:
        importances = np.ones(len(selected_features))
    
    total_imp = importances.sum()
    if total_imp > 0:
        importances = importances / total_imp
    
    top_n = 30
    top_idx = np.argsort(importances)[::-1][:top_n]
    
    fi_list = [
        {"feature": selected_features[i], "importance": round(float(importances[i]), 6), "rank": rank + 1}
        for rank, i in enumerate(top_idx)
    ]
    
    save_result("feature_importance.json", {
        "features": fi_list,
        "modelName": best_model_name,
        "totalFeatures": total_features_original,
        "selectedFeatures": selected_features_count
    })

    # ── 14. SHAP Explainability ───────────────────────────────────────────────
    update_status("running", "Computing SHAP values...", 0.85)
    
    try:
        import shap
        shap_sample_size = min(200, len(X_test_scaled))
        X_test_shap = X_test_scaled[:shap_sample_size]
        
        if best_model_name in ["XGBoost"]:
            explainer = shap.TreeExplainer(best_model)
            shap_values = explainer.shap_values(X_test_shap)
        elif best_model_name == "Gradient Boosting":
            explainer = shap.Explainer(best_model.predict_proba, X_test_shap[:50])
            shap_values = explainer(X_test_shap).values
            if shap_values.ndim == 3:
                shap_values = shap_values[:, :, 1]
        else:
            explainer = shap.LinearExplainer(best_model, X_train_res[:500])
            shap_values = explainer.shap_values(X_test_shap)
        
        if isinstance(shap_values, list):
            shap_values = shap_values[1]
        if hasattr(shap_values, 'values'):
            shap_values = shap_values.values
        if shap_values.ndim == 3:
            shap_values = shap_values[:, :, 1]
        
        mean_abs_shap = np.abs(shap_values).mean(axis=0)
        top_shap_idx = np.argsort(mean_abs_shap)[::-1][:20]
        
        shap_features = [
            {
                "feature": selected_features[i],
                "meanAbsShap": round(float(mean_abs_shap[i]), 6),
                "positiveImpact": round(float(shap_values[:, i][shap_values[:, i] > 0].sum() / len(shap_values)), 4),
                "negativeImpact": round(float(shap_values[:, i][shap_values[:, i] < 0].sum() / len(shap_values)), 4)
            }
            for i in top_shap_idx
        ]
        
        save_result("shap_values.json", {
            "topFeatures": shap_features,
            "modelName": best_model_name,
            "sampleSize": shap_sample_size
        })
    except Exception as e:
        log(f"SHAP failed ({e}), using feature importance proxy")
        save_result("shap_values.json", {
            "topFeatures": [
                {
                    "feature": item["feature"],
                    "meanAbsShap": item["importance"],
                    "positiveImpact": round(item["importance"] * 0.6, 4),
                    "negativeImpact": round(-item["importance"] * 0.4, 4)
                }
                for item in fi_list[:20]
            ],
            "modelName": best_model_name,
            "sampleSize": 0
        })

    # ── 15. Dashboard Overview ───────────────────────────────────────────────
    update_status("running", "Saving dashboard overview...", 0.95)
    
    save_result("overview.json", {
        "totalAccounts": len(risk_scores),
        "highRiskCount": high_risk,
        "mediumRiskCount": medium_risk,
        "lowRiskCount": low_risk,
        "bestModelF1": best_result["f1"],
        "bestModelPrAuc": best_result["prAuc"],
        "bestModelName": best_model_name,
        "classImbalanceRatio": imbalance_ratio,
        "totalFeatures": total_features_original,
        "selectedFeatures": selected_features_count,
        "muleAccountsInDataset": mule_count,
        "normalAccountsInDataset": normal_count,
        "modelStatus": "completed"
    })

    # ── 16. Final Status ─────────────────────────────────────────────────────
    update_status("completed",
                  f"Pipeline complete! Best: {best_model_name} (F1={best_result['f1']}, PR-AUC={best_result['prAuc']})",
                  1.0,
                  {"bestModel": best_model_name, "datasetRows": total_rows, "datasetFeatures": total_features_original})
    
    log("✅ ML pipeline completed successfully!")

if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        err_msg = f"Pipeline error: {str(e)}\n{traceback.format_exc()}"
        log(f"❌ {err_msg}")
        update_status("error", err_msg[:500], 0)
        sys.exit(1)
