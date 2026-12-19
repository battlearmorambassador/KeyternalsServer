import type { NextFunction, Request, Response } from "express";
import { logger } from "../utils/logger.ts";
import { config } from "../services/configService.ts";

export const requestLogger = (req: Request, res: Response, next: NextFunction): void => {
    const start = Date.now();
    res.on("finish", () => {
        logger.debug(`${req.method} ${req.originalUrl} -> ${res.statusCode} (${Date.now() - start} ms)`);
    });
    if (config.logRequestBodies && Buffer.isBuffer(req.body) && req.body.length) {
        logger.debug(`body of ${req.path}: ${req.body.toString("utf8").slice(0, 2000)}`);
    }
    next();
};

export const unknownEndpointHandler = (req: Request, res: Response): void => {
    logger.warn(`unknown endpoint ${req.method} ${req.originalUrl}`);
    res.status(404).json({ error: "endpoint was not found" });
};

export const errorHandler = (err: Error, req: Request, res: Response, _next: NextFunction): void => {
    logger.error(`${req.method} ${req.originalUrl}: ${err.stack ?? err.message}`);
    res.status(400).json({ success: false, errors: [err.message], error: err.message });
};
