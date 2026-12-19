import type { RequestHandler } from "express";
import { Types } from "mongoose";
import { logger } from "../../utils/logger.ts";

export const hostSessionController: RequestHandler = (req, res) => {
    const sessionId = new Types.ObjectId().toString();
    logger.debug(`hosted session ${sessionId} for ${String(req.query.accountId)}`);
    res.json({ sessionId: { $oid: sessionId }, rewardSeed: Math.floor(Math.random() * 0x7fffffff) });
};
