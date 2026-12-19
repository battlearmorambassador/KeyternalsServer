import express from "express";
import {
    addItemsController,
    catalogueController,
    getConfigController,
    grantSkuController,
    inventoryController,
    loginController,
    logoutController,
    removeItemsController,
    setConfigController,
    setStatsController
} from "../controllers/custom/webuiController.ts";

export const customRouter = express.Router();

customRouter.get("/catalogue", catalogueController);
customRouter.post("/login", loginController);
customRouter.post("/logout", logoutController);
customRouter.post("/inventory", inventoryController);
customRouter.post("/addItems", addItemsController);
customRouter.post("/removeItems", removeItemsController);
customRouter.post("/grantSku", grantSkuController);
customRouter.post("/setStats", setStatsController);
customRouter.post("/getConfig", getConfigController);
customRouter.post("/setConfig", setConfigController);
