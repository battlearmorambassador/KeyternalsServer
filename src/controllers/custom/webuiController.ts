import type { RequestHandler } from "express";
import { Account } from "../../models/loginModel.ts";
import { config, saveConfig, type IConfig } from "../../services/configService.ts";
import { getInventory } from "../../services/inventoryService.ts";
import { getParams, isObjectId } from "../../services/keystoneService.ts";
import { addItem, addToast, advanceProgression, catalogue, grantSku, purchasables, skus, toItem } from "../../services/storeService.ts";
import { createWebuiToken, getWebuiAccount } from "../../services/webuiService.ts";
import { logger } from "../../utils/logger.ts";

const byResource = new Map(catalogue.map(it => [it.resource, it]));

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
    res.json({ items: catalogue, skus: packs });
};

export const inventoryController: RequestHandler = async (req, res) => {
    const account = await getWebuiAccount(req);
    const inventory = await getInventory(account._id.toString());
    res.json({
        DisplayName: account.DisplayName,
        email: account.email,
        gameCredits: inventory.gameCredits,
        playerXP: inventory.playerXP,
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
    for (const w of wanted) {
        const entry = byResource.get(w.resource);
        if (!entry) continue;
        if (entry.category != "Cards" && owned.has(entry.resource)) continue;
        if (entry.concreteType == "/Keystone/Game/KeystoneCharacter") addItem(inventory, { items: [], notifications: 0 }, entry, 0);
        else inventory.Items.push(toItem(entry, Math.max(0, Math.min(3, Number(w.quality ?? 0)))));
        owned.add(entry.resource);
        ++added;
    }
    if (added) addToast(inventory, "Items added from the WebUI");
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
    const granted = grantSku(inventory, String(getParams(req).sku ?? ""));
    addToast(inventory, "Reward granted from the WebUI");
    await inventory.save();
    res.json({ added: granted.items.length, notifications: granted.notifications });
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
    const name = String(params.DisplayName ?? "").trim();
    if (name && name != account.DisplayName) {
        if (await Account.exists({ DisplayName: name })) throw new Error("that name is taken");
        account.DisplayName = name;
        await account.save();
    }
    addToast(inventory, "Account updated from the WebUI");
    await inventory.save();
    res.json({});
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
