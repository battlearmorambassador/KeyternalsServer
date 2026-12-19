import fs from "node:fs";
import type { Request, RequestHandler } from "express";
import { Game } from "../../models/gameModel.ts";
import { getAccountForRequest } from "../../services/loginService.ts";
import { getInventory } from "../../services/inventoryService.ts";
import { isObjectId, ok } from "../../services/keystoneService.ts";
import { advanceProgression } from "../../services/storeService.ts";
import { logger } from "../../utils/logger.ts";

interface IGameEvent {
    tag: string;
    xp: number;
}

interface IMedal {
    resource: string;
    count: number;
}

const gameEvents = JSON.parse(fs.readFileSync("static/gameEvents.json", "utf8")) as Record<string, IGameEvent>;
// used only when no medals are found in the report.
const ROUND_COMPLETE = "/Keystone/GameEvents/RoundComplete";
const WON_ROUND = "/Keystone/GameEvents/WonRound";
const MAX_LOG_ENTRIES = 5000;
const readBody = (req: Request): unknown => {
    if (!Buffer.isBuffer(req.body) || !req.body.length) return undefined;
    try {
        return JSON.parse(req.body.toString("utf8")) as unknown;
    } catch {
        return undefined;
    }
};
const field = (obj: unknown, name: string): unknown => {
    if (!obj || typeof obj != "object" || Array.isArray(obj)) return undefined;
    const lower = name.toLowerCase();
    for (const [k, v] of Object.entries(obj)) if (k.toLowerCase() == lower) return v;
    return undefined;
};
const collectMedals = (node: unknown, out: IMedal[]): void => {
    if (Array.isArray(node)) {
        for (const n of node) collectMedals(n, out);
        return;
    }
    if (!node || typeof node != "object") return;
    for (const v of Object.values(node)) {
        if (typeof v == "string" && gameEvents[v]) {
            out.push({ resource: v, count: Math.max(1, Number(field(node, "count")) || 1) });
            return;
        }
    }
    for (const v of Object.values(node)) collectMedals(v, out);
}; // Medals are { resource, count } entries whose resource is a /Keystone/GameEvents path. Their exact place in the report is not yet confirmed, so the player's entry is searched for them. XP is XPReward*count, as on the end-of-match screen.
const playerStats = (stats: unknown, accountId: string): unknown => {
    const entries = Array.isArray(stats) ? stats : stats ? [stats] : [];
    return entries.find(e => JSON.stringify(e).includes(accountId)) ?? (entries.length == 1 ? entries[0] : undefined);
};

const computeXp = (body: unknown, accountId: string, gameResult: number): { xp: number; medals: IMedal[] } => {
    const medals: IMedal[] = [];
    collectMedals(playerStats(field(body, "keystoneStats"), accountId), medals);
    if (medals.length) {
        return { xp: medals.reduce((sum, m) => sum + gameEvents[m.resource].xp * m.count, 0), medals };
    }
    const fallback = [{ resource: ROUND_COMPLETE, count: 1 }];
    // Assumes 1 means a win; not yet confirmed.
    if (gameResult == 1) fallback.push({ resource: WON_ROUND, count: 1 });
    return { xp: fallback.reduce((sum, m) => sum + (gameEvents[m.resource]?.xp ?? 0), 0), medals: fallback };
};

const findGame = async (gameId: string, accountId: string) =>
    isObjectId(gameId) ? Game.findOne({ _id: gameId, accountId }) : null;

export const createGameController: RequestHandler = async (req, res) => {
    const account = await getAccountForRequest(req);
    const game = await Game.create({ accountId: account._id });
    logger.info(`${account.DisplayName} started game ${game._id.toString()}`);
    ok(res, { gameId: game._id.toString() });
}; // client stores this gameId and sends keystoneNotifyResult at the end of the match only if it is not empty.

export const updateGameLogController: RequestHandler = async (req, res) => {
    const account = await getAccountForRequest(req);
    const game = await findGame(String(req.query.gameId ?? ""), account._id.toString());
    const body = readBody(req);
    const entries = field(body, "GameLog") ?? body;
    if (game && Array.isArray(entries) && game.log.length < MAX_LOG_ENTRIES) {
        game.log.push(...entries.slice(0, MAX_LOG_ENTRIES - game.log.length).map(e => JSON.stringify(e)));
        await game.save();
    }
    ok(res);
};

export const notifyResultController: RequestHandler = async (req, res) => {
    const account = await getAccountForRequest(req);
    const accountId = account._id.toString();
    const gameId = String(req.query.gameId ?? "");
    const gameResult = Number(req.query.gameResult ?? 0);
    const matchDuration = Number(req.query.matchDuration ?? 0);
    const body = readBody(req);
    const game = await findGame(gameId, accountId);
    if (!game) {
        logger.warn(`${account.DisplayName} reported a result for unknown game ${gameId}`);
        ok(res);
        return;
    }
    if (game.finished) {
        ok(res);
        return;
    } // Prevents XP from being added twice for the same match.
    const gameLog = field(body, "GameLog");
    logger.debug("match report:", Array.isArray(gameLog) ? { ...(body as object), GameLog: `${gameLog.length} entries` } : body);
    const { xp, medals } = computeXp(body, accountId, gameResult);
    game.finished = new Date();
    game.gameResult = gameResult;
    game.matchDuration = matchDuration;
    game.map = String(field(body, "map") ?? "");
    game.gameMode = String(field(body, "gameMode") ?? "");
    game.xp = xp;
    game.stats = body === undefined ? "" : JSON.stringify(body);
    await game.save();

    const inventory = await getInventory(accountId);
    inventory.playerXP += xp;
    const reached = advanceProgression(inventory);
    await inventory.save();
    logger.info(
        `${account.DisplayName} finished game ${gameId} (result ${gameResult}, ${matchDuration}s, ${game.map}): +${xp} XP from ${medals.map(m => `${m.resource.split("/").pop()}x${m.count}`).join(", ")}, now ${inventory.playerXP} XP${reached ? `, reached ${reached} board space(s)` : ""}`
    );
    ok(res);
};