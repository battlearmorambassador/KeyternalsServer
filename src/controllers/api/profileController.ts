import fs from "node:fs";
import type { RequestHandler } from "express";
import { Account } from "../../models/loginModel.ts";
import { getAccountForRequest } from "../../services/loginService.ts";
import { getInventory, resetInventory } from "../../services/inventoryService.ts";
import { asList, flatten, getParams, isObjectId, ok, toProfileJson } from "../../services/keystoneService.ts";
import { activeBoostsJson, advanceProgression, consumeNotification, pieceLevel } from "../../services/storeService.ts";
import { Game } from "../../models/gameModel.ts";
import { toHistoryJson } from "./gameController.ts";
import { logger } from "../../utils/logger.ts";

interface INewsItem {
    title: string;
    content: string;
    image: string;
    video: string;
}

const news = JSON.parse(fs.readFileSync("static/fixed_responses/news.json", "utf8")) as INewsItem[];

export const getProfileInfoController: RequestHandler = async (req, res) => {
    const p = getParams(req);
    const ids = asList(p.accountIds).filter(isObjectId);
    const accounts = ids.length ? await Account.find({ _id: { $in: ids } }) : [];
    const output = await Promise.all(
        accounts.map(async account => toProfileJson(account, await getInventory(account._id.toString())))
    );
    ok(res, { queryId: Number(p.queryId ?? 0), output });
};

export const updateProfileController: RequestHandler = async (req, res) => {
    const account = await getAccountForRequest(req);
    const inventory = await getInventory(account._id.toString());
    const p = getParams(req);
    if (p.portraitSelection !== undefined) inventory.portraitSelection = String(p.portraitSelection);
    if (p.boardPieceSelectionCharacter !== undefined || p.boardPieceSelectionLevel !== undefined) {
        const character = String(p.boardPieceSelectionCharacter ?? inventory.boardPieceSelection.character);
        const level = Math.floor(Number(p.boardPieceSelectionLevel ?? inventory.boardPieceSelection.level)) || 0;
        inventory.boardPieceSelection = { character, level: Math.max(0, Math.min(level, pieceLevel(inventory, character))) }; // only owned levels
    }
    if (Array.isArray(p.weaponUpgradeSelections)) inventory.weaponUpgradeSelection = p.weaponUpgradeSelections;
    await inventory.save();
    ok(res, { output: [toProfileJson(account, inventory)] });
};

export const resetAccountController: RequestHandler = async (req, res) => {
    const account = await getAccountForRequest(req);
    await resetInventory(await getInventory(account._id.toString()));
    ok(res);
};

export const getGameHistoryController: RequestHandler = async (req, res) => {
    const account = await getAccountForRequest(req);
    const gameId = String(req.query.gameId ?? "");
    const limit = Math.min(1000, Math.max(1, Math.floor(Number(req.query.limit ?? 1000)) || 1000));
    const filter = isObjectId(gameId)
        ? { accountId: account._id, _id: gameId }
        : { accountId: account._id, finished: { $exists: true } };
    const games = await Game.find(filter).sort({ finished: -1 }).limit(limit);
    ok(res, { gameHistory: games.map(g => toHistoryJson(g, account._id.toString())) });
};

export const getNotificationsController: RequestHandler = async (req, res) => {
    const account = await getAccountForRequest(req);
    const inventory = await getInventory(account._id.toString());
    const reached = advanceProgression(inventory); // applies board spaces earned since last check
    const toasts = [...inventory.Toasts];
    inventory.Toasts = [];
    if (reached || toasts.length) await inventory.save();
    if (reached) logger.info(`${account.DisplayName} reached ${reached} board space(s)`);
    ok(res, {
        output: inventory.Notifications.map(n => ({
            Resource: n.Resource,
            AssetId: n._id.toString(),
            GuaranteedItems: n.GuaranteedItems,
            GuaranteedItemChoice: n.GuaranteedItemChoice,
            RandomItems: n.RandomItems.map(it => ({ resource: it.resource, quality: it.quality, variant: it.variant })) // drops the _id mongoose adds to subdocuments
        })),
        toasts,
        MinimumBuildId: 0,
        activeBoosts: activeBoostsJson(inventory)
    });
};

export const consumeNotificationController: RequestHandler = async (req, res) => {
    const account = await getAccountForRequest(req);
    const inventory = await getInventory(account._id.toString());
    const params = getParams(req);
    const result = consumeNotification(inventory, String(params.assetId ?? ""), asList(params.choices));
    await inventory.save();
    logger.info(`${account.DisplayName} consumed ${String(params.assetId)}: ${result.items.length} item(s)`);
    ok(res);
};

export const getNewsController: RequestHandler = async (req, res) => {
    const time = new Date().toISOString();
    const name = await getAccountForRequest(req).then(
        a => a.DisplayName,
        () => "player"
    );
    const fill = (text: string): string => text.replaceAll("{username}", name);
    ok(res, {
        output: news.map(item => flatten("newsItem", { ...item, title: fill(item.title), content: fill(item.content), time }))
    });
};
