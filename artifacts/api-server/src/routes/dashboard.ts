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

// GET /api/dashboard/overview
router.get("/dashboard/overview", (_req, res) => {
  const overview = readResult("overview.json");
  if (!overview) {
    return res.json({
      totalAccounts: 0,
      highRiskCount: 0,
      mediumRiskCount: 0,
      lowRiskCount: 0,
      bestModelF1: 0,
      bestModelPrAuc: 0,
      bestModelName: "Pending",
      classImbalanceRatio: 0,
      totalFeatures: 0,
      selectedFeatures: 0,
      muleAccountsInDataset: 0,
      normalAccountsInDataset: 0,
      modelStatus: "not_started",
    });
  }
  res.json(overview);
});

export default router;
