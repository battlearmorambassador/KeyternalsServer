import type { NextFunction, Request, Response } from "express";
import { logger } from "../utils/logger.ts";
import { config } from "../services/configService.ts";

const statusColor = (status: number): number => (status >= 500 ? 31 : status >= 400 ? 33 : status >= 300 ? 36 : 32);
const shortUrl = (req: Request): string => {
    const [path, search = ""] = req.originalUrl.split("?");
    const query = new URLSearchParams(search);
    query.delete("accountId");
    query.delete("nonce");
    const rest = query.toString();
    return path + (rest ? `?${rest}` : "");
}; // accountId and nonce are on nearly every request, so they are left out of the log line.

export const requestLogger = (req: Request, res: Response, next: NextFunction): void => {
    const start = process.hrtime.bigint();
    res.on("finish", () => {
        const ms = Math.round(Number(process.hrtime.bigint() - start) / 1e6);
        const status = `\x1b[${statusColor(res.statusCode)}m${res.statusCode}\x1b[39m`;
        logger.http(`${req.method} ${shortUrl(req)} ${status} ${ms} ms`);
    });
    const isSnapshot = req.path.endsWith("/upload.php");
    if (config.logRequestBodies && !isSnapshot && Buffer.isBuffer(req.body) && req.body.length) {
        const text = req.body.toString("utf8");
        try {
            logger.debug(`body of ${req.path}:`, JSON.parse(text));
        } catch {
            logger.debug(`body of ${req.path}: ${text.slice(0, 2000)}`);
        }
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