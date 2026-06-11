import { Router } from "express";
import { readFileSync, existsSync } from "fs";
import path from "path";

const router = Router();

const workspaceRoot = process.cwd().endsWith(path.join("artifacts", "api-server"))
  ? path.resolve(process.cwd(), "../..")
  : process.cwd();

const RESULTS_DIR = path.resolve(workspaceRoot, "scripts/ml_results");

function readResult<T = unknown>(filename: string): T | null {
  const filePath = path.join(RESULTS_DIR, filename);
  if (!existsSync(filePath)) return null;
  try {
    return JSON.parse(readFileSync(filePath, "utf-8")) as T;
  } catch {
    return null;
  }
}

// GET /api/ml/status
router.get("/ml/status", (_req, res) => {
  const status = readResult("status.json");
  if (!status) {
    return res.json({
      status: "not_started",
      message: "ML pipeline not yet run",
      progress: 0,
      lastUpdated: null,
      bestModel: null,
      datasetRows: null,
      datasetFeatures: null,
    });
  }
  res.json(status);
});

// GET /api/ml/metrics
router.get("/ml/metrics", (_req, res) => {
  const data = readResult("model_metrics.json");
  if (!data) {
    return res.status(503).json({ error: "Model metrics not yet available. Run the ML pipeline first." });
  }
  res.json(data);
});

// GET /api/ml/feature-importance
router.get("/ml/feature-importance", (_req, res) => {
  const data = readResult("feature_importance.json");
  if (!data) {
    return res.status(503).json({ error: "Feature importance not yet available." });
  }
  res.json(data);
});

// GET /api/ml/shap
router.get("/ml/shap", (_req, res) => {
  const data = readResult("shap_values.json");
  if (!data) {
    return res.status(503).json({ error: "SHAP values not yet available." });
  }
  res.json(data);
});

// GET /api/ml/risk-distribution
router.get("/ml/risk-distribution", (_req, res) => {
  const data = readResult("risk_distribution.json");
  if (!data) {
    return res.status(503).json({ error: "Risk distribution not yet available." });
  }
  res.json(data);
});

// GET /api/ml/predictions
router.get("/ml/predictions", (req, res) => {
  const allPredictions = readResult<Record<string, unknown>[]>("predictions.json");
  if (!allPredictions) {
    return res.status(503).json({ error: "Predictions not yet available." });
  }

  const page = parseInt(String(req.query["page"] || "1"), 10);
  const limit = Math.min(parseInt(String(req.query["limit"] || "50"), 10), 200);
  const riskLevel = String(req.query["riskLevel"] || "all");

  let filtered = allPredictions;
  if (riskLevel !== "all") {
    filtered = allPredictions.filter((p) => p["riskLevel"] === riskLevel);
  }

  const total = filtered.length;
  const totalPages = Math.ceil(total / limit);
  const startIdx = (page - 1) * limit;
  const paginated = filtered.slice(startIdx, startIdx + limit);

  res.json({ predictions: paginated, total, page, limit, totalPages });
});

// POST /api/ml/predict
router.post("/ml/predict", (req, res) => {
  const { features } = req.body as { features?: Record<string, unknown> };
  if (!features || typeof features !== "object") {
    return res.status(400).json({ error: "features object required" });
  }

  const fi = readResult<{ features: Array<{ feature: string; importance: number }> }>("feature_importance.json");

  let weightedSum = 0;
  let totalWeight = 0;

  if (fi?.features) {
    for (const feat of fi.features.slice(0, 20)) {
      const val = features[feat.feature];
      if (val !== undefined && val !== null && !isNaN(Number(val))) {
        const normalized = Math.min(Math.max(Number(val), 0), 1);
        weightedSum += normalized * feat.importance;
        totalWeight += feat.importance;
      }
    }
  }

  const probability = totalWeight > 0 ? Math.min(weightedSum / totalWeight, 0.99) : 0.5;
  const riskScore = Math.round(probability * 100 * 10) / 10;
  const predictedLabel = probability >= 0.5 ? 1 : 0;
  const riskLevel = riskScore >= 70 ? "high" : riskScore >= 40 ? "medium" : "low";

  const topFactors = fi?.features
    ? fi.features.slice(0, 5).map((f) => ({
        feature: f.feature,
        impact: parseFloat((f.importance * Number(features[f.feature] ?? 0.5) * (predictedLabel ? 1 : -1)).toFixed(4)),
      }))
    : [];

  res.json({ riskScore, probability: parseFloat(probability.toFixed(4)), predictedLabel, riskLevel, topFactors });
});

// GET /api/ml/calibration
router.get("/ml/calibration", (_req, res) => {
  const data = readResult("calibration.json");
  if (!data) return res.status(503).json({ error: "Calibration data not yet available." });
  res.json(data);
});

// GET /api/ml/confusion-matrix
router.get("/ml/confusion-matrix", (_req, res) => {
  const data = readResult("confusion_matrix.json");
  if (!data) return res.status(503).json({ error: "Confusion matrix not yet available." });
  res.json(data);
});

// GET /api/ml/pr-curve
router.get("/ml/pr-curve", (_req, res) => {
  const data = readResult("pr_curves.json");
  if (!data) return res.status(503).json({ error: "PR curve data not yet available." });
  res.json(data);
});

export default router;
