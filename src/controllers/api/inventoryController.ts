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
    scrapXp
} from "../../services/storeService.ts";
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

export const gameCreditsPurchaseController: RequestHandler = async (req, res) => {
    const inventory = await getInventory(await getAccountIdForRequest(req));
    const typeId = String(getParams(req).typeId ?? "");
    try {
        const granted = purchaseWithCredits(inventory, typeId);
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
