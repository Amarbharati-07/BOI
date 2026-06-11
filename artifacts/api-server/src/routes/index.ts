import { Router, type IRouter } from "express";
import healthRouter from "./health";
import mlRouter from "./ml";
import dashboardRouter from "./dashboard";

const router: IRouter = Router();

router.use(healthRouter);
router.use(mlRouter);
router.use(dashboardRouter);

export default router;
