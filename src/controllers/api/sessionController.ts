import type { RequestHandler } from "express";
import { Types } from "mongoose";
import { Session, type IDatabaseSession } from "../../models/sessionModel.ts";
import { getAccountForRequest } from "../../services/loginService.ts";
import { getParams, isObjectId, ok } from "../../services/keystoneService.ts";
import { logger } from "../../utils/logger.ts";

const STALE_MS = 5 * 60 * 1000;
const newRewardSeed = (): number => Math.floor(Math.random() * 0x7fffffff);
const sessionFields = (params: Record<string, unknown>): Record<string, unknown> =>
    Object.fromEntries(Object.entries(params).filter(([k]) => /^[A-Za-z0-9_]+$/.test(k) && !["accountId", "nonce", "sessionId", "queryId"].includes(k)));

const sessionIdOf = (req: Parameters<RequestHandler>[0]): Types.ObjectId | undefined => {
    const id = String(req.query.sessionId ?? "");
    return isObjectId(id) ? new Types.ObjectId(id) : undefined;
};

export const hostSessionController: RequestHandler = async (req, res) => {
    const account = await getAccountForRequest(req);
    const fields = sessionFields(getParams(req));
    const rewardSeed = Number(fields.rewardSeed) > 0 ? Number(fields.rewardSeed) : newRewardSeed();
    await Session.deleteMany({ creatorId: account._id });
    const session = await Session.create({ ...fields, creatorId: account._id, rewardSeed, lastUpdate: new Date() });
    logger.debug(`${account.DisplayName} hosted session ${session._id.toString()}`);
    res.json({ sessionId: { $oid: session._id.toString() }, rewardSeed });
};

export const updateSessionController: RequestHandler = async (req, res) => {
    const account = await getAccountForRequest(req);
    const id = sessionIdOf(req);
    const fields = sessionFields(getParams(req));
    delete fields.fullReset;
    if (id) await Session.updateOne({ _id: id, creatorId: account._id }, { $set: { ...fields, lastUpdate: new Date() } });
    ok(res);
};

export const deleteSessionController: RequestHandler = async (req, res) => {
    const account = await getAccountForRequest(req);
    const id = sessionIdOf(req);
    if (id) await Session.deleteOne({ _id: id, creatorId: account._id });
    ok(res);
};

export const findSessionsController: RequestHandler = async (req, res) => {
    const account = await getAccountForRequest(req).catch(() => undefined);
    const p = getParams(req);
    const query: Record<string, unknown> = { lastUpdate: { $gte: new Date(Date.now() - STALE_MS) } };
    if (typeof p.id == "string") {
        if (!isObjectId(p.id)) query._id = null;
        else query._id = new Types.ObjectId(p.id);
    } else if (typeof p.originalSessionId == "string" && p.originalSessionId) {
        query.originalSessionId = p.originalSessionId;
    } else {
        if (account) query.creatorId = { $ne: account._id };
        query.hasStarted = false;
        for (const key of ["buildId", "gameModeId", "regionId"] as const) {
            if (p[key] !== undefined) query[key] = Number(p[key]);
        }
        if (p.freePublic !== undefined) query.freePublic = { $gte: 1 };
    }
    const sessions = await Session.find(query, { creatorId: 1 }).sort({ lastUpdate: -1 }).limit(20);
    // must be exactly these two keys, any other makes the client reject the reply as "Bad data"
    res.json({
        queryId: Number(p.queryId ?? 0),
        Sessions: sessions.map((s: IDatabaseSession) => ({ createdBy: s.creatorId.toString(), id: s._id.toString() }))
    });
};

export const joinSessionController: RequestHandler = async (req, res) => {
    const account = await getAccountForRequest(req);
    const id = sessionIdOf(req);
    const session = id ? await Session.findById(id) : null;
    if (!session) logger.warn(`${account.DisplayName} joined an unknown session, the reward seed will not match`);
    else logger.info(`${account.DisplayName} joined session ${session._id.toString()}`);
    res.json({ sessionId: { $oid: String(req.query.sessionId ?? "") }, rewardSeed: session?.rewardSeed ?? newRewardSeed() });
};

// asked for after a match, before the next session is hosted
export const getNewRewardSeedController: RequestHandler = (_req, res) => {
    res.json({ rewardSeed: newRewardSeed() });
};
