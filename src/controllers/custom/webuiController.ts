import type { RequestHandler } from "express";
import { Account } from "../../models/loginModel.ts";
import { config, saveConfig, type IConfig } from "../../services/configService.ts";
import { getInventory } from "../../services/inventoryService.ts";
import { getParams, isObjectId } from "../../services/keystoneService.ts";
import {
    addItem,
    addToast,
    advanceProgression,
    catalogue,
    consumeNotification,
    grantSku,
    maxPieceLevels,
    purchasables,
    skus,
    toItem,
    unlockFeatures,
    unlockPieces
} from "../../services/storeService.ts";
import { createWebuiToken, getWebuiAccount } from "../../services/webuiService.ts";
import { logger } from "../../utils/logger.ts";

const byResource = new Map(catalogue.map(it => [it.resource, it]));

const cardSetOf = (resource: string): string => /^\/Keystone\/CardSet\/([^/]+)\//.exec(resource)?.[1] ?? "";
const cardSets = [...new Set(catalogue.map(it => cardSetOf(it.resource)).filter(Boolean))].sort();

const EDITABLE_CONFIG = ["autoCreateAccount", "startingGameCredits", "infiniteGameCredits"] as const;

export const loginController: RequestHandler = async (req, res) => {
    const params = getParams(req);
    const account = await Account.findOne({ email: String(params.email ?? "") });
    if (!account || account.password != String(params.password ?? "")) {
        res.status(401).json({ error: "wrong email or password" });
        return;
    }
    account.WebuiToken = createWebuiToken();
    await account.save();
    res.json({ accountId: account._id.toString(), token: account.WebuiToken, DisplayName: account.DisplayName });
};

export const logoutController: RequestHandler = async (req, res) => {
    const account = await getWebuiAccount(req);
    account.WebuiToken = "";
    await account.save();
    res.json({});
};

export const catalogueController: RequestHandler = (_req, res) => {
    const names = new Map(purchasables.map(p => [p.Resource, p.Name]));
    const packs = Object.entries(skus)
        .filter(([, s]) => s.items.length || s.decks.length || s.packs.length || s.random.length || s.choice || s.gameCredits)
        .map(([resource]) => ({ resource, name: names.get(resource) ?? resource.split("/").pop() }))
        .sort((a, b) => (a.name! < b.name! ? -1 : 1));
    res.json({ items: catalogue.map(it => ({ ...it, cardSet: cardSetOf(it.resource) })), skus: packs, cardSets });
};

export const inventoryController: RequestHandler = async (req, res) => {
    const account = await getWebuiAccount(req);
    const inventory = await getInventory(account._id.toString());
    res.json({
        DisplayName: account.DisplayName,
        email: account.email,
        gameCredits: inventory.gameCredits,
        playerXP: inventory.playerXP,
        pending: inventory.Notifications.length,
        pieces: [...maxPieceLevels].map(([character, max]) => ({
            character,
            max,
            level: inventory.BoardPieceLevels.find(p => p.character == character)?.level ?? 0
        })),
        items: inventory.Items.map(it => ({
            id: it._id.toString(),
            resource: it.resource,
            concreteType: it.concreteType,
            quality: it.quality
        }))
    });
};

export const addItemsController: RequestHandler = async (req, res) => {
    const account = await getWebuiAccount(req);
    const inventory = await getInventory(account._id.toString());
    const wanted = (getParams(req).items ?? []) as { resource: string; quality?: number }[];
    const owned = new Set(inventory.Items.map(it => it.resource));
    let added = 0;
    let lastName = "";
    for (const w of wanted) {
        const entry = byResource.get(w.resource);
        if (!entry) continue;
        if (entry.category != "Cards" && owned.has(entry.resource)) continue;
        if (entry.concreteType == "/Keystone/Game/KeystoneCharacter") addItem(inventory, { items: [], notifications: 0 }, entry, 0);
        else inventory.Items.push(toItem(entry, Math.max(0, Math.min(3, Number(w.quality ?? 0)))));
        owned.add(entry.resource);
        lastName = entry.name;
        ++added;
    }
    if (added) addToast(inventory, added == 1 ? `Added ${lastName}` : `Added ${added} items`);
    await inventory.save();
    logger.info(`webui: added ${added} items to ${account.DisplayName}`);
    res.json({ added });
};

export const removeItemsController: RequestHandler = async (req, res) => {
    const account = await getWebuiAccount(req);
    const inventory = await getInventory(account._id.toString());
    const ids = new Set(((getParams(req).ids ?? []) as string[]).filter(isObjectId));
    inventory.Items.pull(...[...ids]);
    for (const deck of inventory.Decks) deck.cards = deck.cards.filter(c => !ids.has(c.toString()));
    await inventory.save();
    res.json({ removed: ids.size });
};

export const grantSkuController: RequestHandler = async (req, res) => {
    const account = await getWebuiAccount(req);
    const inventory = await getInventory(account._id.toString());
    const path = String(getParams(req).sku ?? "");
    const granted = grantSku(inventory, path);
    const name = skus[path]?.marketName || (path.split("/").pop() ?? "").replace(/([a-z])([A-Z])/g, "$1 $2");
    addToast(inventory, `${name} Granted`);
    await inventory.save();
    res.json({ added: granted.items.length, notifications: granted.notifications });
};

export const openPacksController: RequestHandler = async (req, res) => {
    const account = await getWebuiAccount(req);
    const inventory = await getInventory(account._id.toString());
    const opened = inventory.Notifications.length;
    let added = 0;
    // whatever opening adds
    for (let i = 0; inventory.Notifications.length && i < 500; i++) {
        const n = inventory.Notifications[0];
        added += consumeNotification(inventory, n._id.toString(), n.GuaranteedItems.map((_, k) => k)).items.length;
    }
    if (opened) {
        // one toast until the game picks it up
        const pending = inventory.Toasts.find(t => / Packs? Opened$/.test(t));
        const total = opened + (pending ? parseInt(pending) || 0 : 0);
        inventory.Toasts = inventory.Toasts.filter(t => t != pending);
        addToast(inventory, `${total} ${total == 1 ? "Pack" : "Packs"} Opened`);
    }
    await inventory.save();
    logger.info(`webui: opened ${opened} packs for ${account.DisplayName}, ${added} new items`);
    res.json({ opened, added });
};

export const setStatsController: RequestHandler = async (req, res) => {
    const account = await getWebuiAccount(req);
    const inventory = await getInventory(account._id.toString());
    const params = getParams(req);
    if (params.gameCredits !== undefined) inventory.gameCredits = Math.max(0, Math.floor(Number(params.gameCredits)) || 0);
    if (params.playerXP !== undefined) {
        inventory.playerXP = Math.max(0, Math.floor(Number(params.playerXP)) || 0);
        advanceProgression(inventory);
    }
    addToast(inventory, "Account updated from the WebUI");
    await inventory.save();
    res.json({});
};

export const renameController: RequestHandler = async (req, res) => {
    const account = await getWebuiAccount(req);
    const name = String(getParams(req).DisplayName ?? "").trim();
    if (!name) throw new Error("name is empty");
    if (name.length > 24) throw new Error("name is longer than 24 characters");
    if (name != account.DisplayName) {
        if (await Account.exists({ DisplayName: name, _id: { $ne: account._id } })) throw new Error("that name is taken");
        logger.info(`webui: ${account.DisplayName} renamed to ${name}`);
        account.DisplayName = name;
        await account.save();
    }
    res.json({ DisplayName: name });
};

const unlockLabel = (kind: string, set: string): string => {
    if (kind == "everything") return set ? `all ${set} items` : "everything";
    if (kind == "features") return "deck builder and daily rewards";
    const what = kind == "pieces" ? "board piece colors" : kind.toLowerCase();
    return `${set ? set : "all"} ${what}`;
};

export const unlockController: RequestHandler = async (req, res) => {
    const account = await getWebuiAccount(req);
    const inventory = await getInventory(account._id.toString());
    const params = getParams(req);
    const kind = String(params.kind ?? "");
    const set = String(params.cardSet ?? "");
    const quality = Math.max(0, Math.min(3, Number(params.quality ?? 0) || 0));
    const inSet = (resource: string): boolean => !set || cardSetOf(resource) == set;
    const all = kind == "everything";
    const pieces = all || kind == "pieces";

    const owned = new Set(inventory.Items.map(it => it.resource));
    let added = 0;
    for (const entry of catalogue) {
        if (owned.has(entry.resource) || !inSet(entry.resource)) continue;
        if (!all && entry.category != kind && !(pieces && maxPieceLevels.has(entry.resource))) continue;
        addItem(inventory, { items: [], notifications: 0 }, entry, entry.category == "Cards" ? quality : 0);
        owned.add(entry.resource);
        ++added;
    }
    if (pieces) unlockPieces(inventory, [...maxPieceLevels.keys()].filter(inSet));
    if ((all && !set) || kind == "features") added += unlockFeatures(inventory);

    addToast(inventory, `Unlocked ${unlockLabel(kind, set)}`);
    await inventory.save();
    logger.info(`webui: unlocked ${kind}${set ? " (" + set + ")" : ""} for ${account.DisplayName}, ${added} new items`);
    res.json({ added });
};

export const getConfigController: RequestHandler = async (req, res) => {
    await getWebuiAccount(req);
    res.json(Object.fromEntries(EDITABLE_CONFIG.map(k => [k, config[k]])));
};

export const setConfigController: RequestHandler = async (req, res) => {
    await getWebuiAccount(req);
    const params = getParams(req);
    const changes: Partial<IConfig> = {};
    if (typeof params.autoCreateAccount == "boolean") changes.autoCreateAccount = params.autoCreateAccount;
    if (typeof params.infiniteGameCredits == "boolean") changes.infiniteGameCredits = params.infiniteGameCredits;
    if (params.startingGameCredits !== undefined) changes.startingGameCredits = Math.max(0, Math.floor(Number(params.startingGameCredits)) || 0);
    saveConfig(changes);
    res.json({});
};
