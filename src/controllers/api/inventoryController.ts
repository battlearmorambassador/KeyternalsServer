import type { RequestHandler } from "express";
import { getAccountForRequest, getAccountIdForRequest } from "../../services/loginService.ts";
import { getInventory } from "../../services/inventoryService.ts";
import { asList, fail, getParams, ok, toItemJson } from "../../services/keystoneService.ts";
import {
    advanceProgression,
    displayCredits,
    grantLoginReward,
    purchasables,
    purchaseWithCredits,
    scrapXp,
    skus
} from "../../services/storeService.ts";
import { Game } from "../../models/gameModel.ts";
import { logger } from "../../utils/logger.ts";

export const getItemsController: RequestHandler = async (req, res) => {
    const inventory = await getInventory(await getAccountIdForRequest(req));
    if (req.query.NoAssets) {
        ok(res, { gameCredits: displayCredits(inventory) });
        return;
    }
    ok(res, { gameCredits: displayCredits(inventory), items: inventory.Items.map(toItemJson) });
};

export const scrapCardsController: RequestHandler = async (req, res) => {
    const account = await getAccountForRequest(req);
    const inventory = await getInventory(account._id.toString());
    const p = getParams(req);
    const ids = new Set(asList(p.assetIds ?? p.cardIds ?? p.assetId));
    const scrapped = inventory.Items.filter(it => ids.has(it._id.toString()));
    const xp = scrapped.reduce((sum, it) => sum + scrapXp(it), 0);
    inventory.Items = inventory.Items.filter(it => !ids.has(it._id.toString()));
    for (const deck of inventory.Decks) {
        deck.cards = deck.cards.filter(c => !ids.has(c.toString()));
    }
    inventory.playerXP += xp;
    const reached = advanceProgression(inventory);
    await inventory.save();
    logger.info(
        `${account.DisplayName} scrapped ${scrapped.length} card(s): +${xp} XP, now ${inventory.playerXP} XP${reached ? `, reached ${reached} board space(s)` : ""}`
    );
    ok(res);
};

export const getPurchasableController: RequestHandler = (_req, res) => {
    ok(res, { output: purchasables });
};

// match XP without booster bonuses
const baseXp = (game: { xp: number; boosterBonuses: string }): number => {
    const bonuses = JSON.parse(game.boosterBonuses || "[]") as { count: number }[];
    return Math.max(0, game.xp - bonuses.reduce((sum, b) => sum + (Number(b.count) || 0), 0));
};

export const gameCreditsPurchaseController: RequestHandler = async (req, res) => {
    const account = await getAccountForRequest(req);
    const inventory = await getInventory(account._id.toString());
    const typeId = String(getParams(req).typeId ?? "");
    try {
        const multiple = skus[typeId]?.lastGameXpMultiple;
        const lastGame = multiple
            ? await Game.findOne({ accountId: account._id, finished: { $exists: true } }).sort({ finished: -1 })
            : null;
        if (multiple && (!lastGame || lastGame.doubled)) throw new Error("no match XP to double");
        const granted = purchaseWithCredits(inventory, typeId);
        if (multiple && lastGame) {
            const xp = baseXp(lastGame) * multiple;
            lastGame.doubled = true;
            await lastGame.save();
            inventory.playerXP += xp;
            advanceProgression(inventory);
            logger.info(`${account.DisplayName} doubled game ${lastGame._id.toString()}: +${xp} XP`);
        }
        await inventory.save();
        logger.info(`purchased ${typeId}: ${granted.items.length} item(s), ${granted.notifications} pack(s) to open`);
        ok(res, { gameCredits: displayCredits(inventory), items: granted.items.map(toItemJson) });
    } catch (e) {
        fail(res, (e as Error).message);
    }
};

// reward arrives as a notification
export const loginRewardsController: RequestHandler = async (req, res) => {
    const account = await getAccountForRequest(req);
    const inventory = await getInventory(account._id.toString());
    const reward = grantLoginReward(inventory);
    if (reward) {
        await inventory.save();
        logger.info(`${account.DisplayName} got login reward ${reward.split("/").pop()}`);
    }
    ok(res, { output: [] });
};

export const getProgressionInfoController: RequestHandler = async (req, res) => {
    const inventory = await getInventory(await getAccountIdForRequest(req));
    const start = Math.max(0, Math.floor(Number(req.query.start ?? 0)) || 0);
    const requestedEnd = Math.floor(Number(req.query.end ?? start)) || start;
    const end = Math.min(requestedEnd, inventory.ProgressionNode - 1);
    const now = Date.now();
    const nodes = [];
    for (let level = start; level <= end; level++) {
        const entry = inventory.ProgressionLog.find(e => e.level == level);
        nodes.push({
            data: entry?.granted ?? [],
            timestamp: { $date: { $numberLong: String(entry?.timestamp?.getTime() ?? now) } }
        });
    }
    ok(res, { output: { start, end: Math.max(end, start - 1), nodes } });
};
