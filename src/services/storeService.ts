import fs from "node:fs";
import { Types } from "mongoose";
import type { IItemDatabase, INotificationItem, TInventoryDocument } from "../models/inventoryModel.ts";
import { config } from "./configService.ts";

interface ISkuItem {
    resource: string;
    concreteType: string;
}

interface ISku {
    name: string;
    unique: boolean;
    choice: number;
    choices: string[];
    items: ISkuItem[];
    decks: string[];
    packs: string[];
    random: { cards: ISkuItem[]; weights: number[] }[];
    gameCredits: number;
    levelUps: number;
    substitute: string;
}

interface IDeckDefinition {
    name: string;
    deckType: string;
    character: string;
    cards: ISkuItem[];
    locked: boolean;
}

export interface ICatalogueItem {
    resource: string;
    concreteType: string;
    category: string;
    name: string;
}

export interface IPurchasable {
    Name: string;
    TypeId: string;
    ConcreteType: string;
    Resource: string;
    GameCredits: number;
    DiscountGameCredits: number;
}

interface IBoardNode {
    board: number;
    id: number;
    xp: number;
    sku: string;
}

export interface IGrantResult {
    items: IItemDatabase[];
    notifications: number;
}

const readJson = <T>(file: string): T => JSON.parse(fs.readFileSync(file, "utf8")) as T;

export const catalogue = readJson<ICatalogueItem[]>("static/items.json");
export const LEVEL_UP = "/Keystone/Skus/LevelUp";
const LEVEL_UP_PRICE = 100;

export const purchasables: IPurchasable[] = [
    ...readJson<IPurchasable[]>("static/fixed_responses/purchasable.json"),
    {
        Name: "LevelUp",
        TypeId: LEVEL_UP,
        ConcreteType: "/Keystone/Game/KeystoneSku",
        Resource: LEVEL_UP,
        GameCredits: LEVEL_UP_PRICE,
        DiscountGameCredits: LEVEL_UP_PRICE
    }
];

export const displayCredits = (inventory: TInventoryDocument): number =>
    config.infiniteGameCredits ? 999999 : inventory.gameCredits;
const skuData = readJson<{
    skus: Record<string, ISku>;
    decks: Record<string, IDeckDefinition>;
    characterDecks: Record<string, string>;
}>("static/skus.json");
export const skus = skuData.skus;
export const boardNodes = readJson<IBoardNode[]>("static/progression.json");

const ONE_OF_A_KIND = new Set(["/Keystone/Game/KeystoneCharacter", "/Keystone/Game/KeystonePortrait"]);

const rollQuality = (weights: number[]): number => {
    const total = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * total;
    for (let i = 0; i != weights.length; ++i) {
        r -= weights[i];
        if (r < 0) return i;
    }
    return 0;
};

export const toItem = (it: ISkuItem, quality: number): IItemDatabase => ({
    _id: new Types.ObjectId(),
    resource: it.resource,
    quality,
    variant: 0,
    typeId: it.resource,
    concreteType: it.concreteType,
    ProgressionGrantLevel: 0,
    GrantedAssets: []
});

const newResult = (): IGrantResult => ({ items: [], notifications: 0 });

const owns = (inventory: TInventoryDocument, resource: string): boolean =>
    inventory.Items.some(it => it.resource == resource);

export const addItem = (inventory: TInventoryDocument, result: IGrantResult, it: ISkuItem, quality: number): void => {
    if (ONE_OF_A_KIND.has(it.concreteType) && owns(inventory, it.resource)) return;
    const item = toItem(it, quality);
    inventory.Items.push(item);
    result.items.push(item);
    const deck = skuData.characterDecks[it.resource];
    if (deck) addDeck(inventory, result, deck);
};

const addDeck = (inventory: TInventoryDocument, result: IGrantResult, path: string): void => {
    const def = skuData.decks[path];
    if (!def) return;
    if (inventory.Decks.some(d => d.deckName == def.name && d.character == def.character)) return;
    const cards: Types.ObjectId[] = [];
    for (const card of def.cards) {
        const item = toItem(card, 0);
        inventory.Items.push(item);
        result.items.push(item);
        cards.push(item._id);
    }
    const deckId = new Types.ObjectId();
    inventory.Decks.push({
        _id: deckId,
        deckName: def.name,
        deckType: def.deckType,
        character: def.character,
        cards,
        demoCards: [],
        locked: def.locked
    });
    inventory.DeckOrder.push(deckId);
};

export const grantSku = (
    inventory: TInventoryDocument,
    skuPath: string,
    result: IGrantResult = newResult(),
    depth = 0,
    level = -1
): IGrantResult => {
    const sku = skus[skuPath];
    if (!sku) throw new Error(`unknown sku ${skuPath}`);
    if (depth > 8) return result; // Guards against SKUs that grant each other.

    // Choice packs and level-ups are only granted when the player opens them, in consumeNotification.
    if (sku.choice > 0 || sku.levelUps > 0) {
        inventory.Notifications.push({
            _id: new Types.ObjectId(),
            Resource: skuPath,
            GuaranteedItems: sku.choice > 0 ? sku.choices : [],
            GuaranteedItemChoice: sku.choice,
            RandomItems: [],
            Level: level
        });
        result.notifications++;
        return result;
    }

    const grantsOnlyOwned =
        sku.items.length > 0 &&
        !sku.decks.length &&
        sku.items.every(it => ONE_OF_A_KIND.has(it.concreteType) && owns(inventory, it.resource));
    // Champions and portraits can only be owned once, so a SKU that would only grant duplicates gives its substitute instead
    if (grantsOnlyOwned && sku.substitute && sku.substitute != skuPath && skus[sku.substitute]) {
        return grantSku(inventory, sku.substitute, result, depth + 1);
    }

    const before = result.items.length;
    for (const it of sku.items) addItem(inventory, result, it, 0);
    for (const deck of sku.decks) addDeck(inventory, result, deck);
    const guaranteed = result.items.slice(before).map(it => it.resource);
    if (sku.random.length) {
        const rolled: INotificationItem[] = [];
        for (const rule of sku.random) {
            if (!rule.cards.length) continue;
            const pick = rule.cards[Math.floor(Math.random() * rule.cards.length)];
            const quality = rollQuality(rule.weights);
            const item = toItem(pick, quality);
            inventory.Items.push(item);
            result.items.push(item);
            rolled.push({ resource: pick.resource, quality, variant: 0 });
        }
        inventory.Notifications.push({
            _id: new Types.ObjectId(),
            Resource: skuPath,
            GuaranteedItems: guaranteed,
            GuaranteedItemChoice: 0,
            RandomItems: rolled,
            Level: -1
        });
        result.notifications++;
    } // Notification only lets the client show the pack being opened.

    for (const pack of sku.packs) grantSku(inventory, pack, result, depth + 1);
    inventory.gameCredits += sku.gameCredits;
    return result;
};

export const consumeNotification = (inventory: TInventoryDocument, assetId: string, choices: unknown[]): IGrantResult => {
    const result = newResult();
    const notification = inventory.Notifications.find(n => n._id.toString() == assetId);
    if (!notification) return result;
    inventory.Notifications.pull(notification._id);
    const levelUps = skus[notification.Resource]?.levelUps ?? 0;
    if (levelUps > 0) advanceLevels(inventory, levelUps);
    if (notification.GuaranteedItemChoice > 0) {
        const options = notification.GuaranteedItems;
        const picked = choices
            .map(c => (/^\d+$/.test(String(c)) && !options.includes(String(c)) ? options[Number(c)] : String(c)))
            .filter(c => c && options.includes(c));
        if (!picked.length && options.length) picked.push(options[0]);
        const chosen = picked.slice(0, notification.GuaranteedItemChoice);
        const log = inventory.ProgressionLog.find(e => e.level == notification.Level);
        if (log) log.granted = chosen;
        for (const choice of chosen) {
            if (skus[choice]) grantSku(inventory, choice, result);
            else {
                const entry = catalogue.find(c => c.resource == choice);
                if (entry) addItem(inventory, result, entry, 0);
            }
        } // choices arrive either as indices into GuaranteedItems or as resource paths.
    }
    const champion = result.items.find(it => it.concreteType == "/Keystone/Game/KeystoneCharacter");
    if (champion && !inventory.boardPieceSelection?.character) {
        inventory.boardPieceSelection = { character: champion.resource, level: 0 };
    }
    return result;
};

export const advanceProgression = (inventory: TInventoryDocument): number => {
    let granted = 0;
    while (inventory.ProgressionNode < boardNodes.length && boardNodes[inventory.ProgressionNode].xp <= inventory.playerXP) {
        const level = inventory.ProgressionNode;
        const node = boardNodes[level];
        inventory.ProgressionNode++;
        const sku = skus[node.sku];
        inventory.ProgressionLog.push({ level, granted: sku && sku.choice == 0 ? [node.sku] : [], timestamp: new Date() });
        if (sku) {
            grantSku(inventory, node.sku, undefined, 0, level);
            granted++;
        }
    }
    return granted;
};

export const advanceLevels = (inventory: TInventoryDocument, count: number): number => {
    for (let i = 0; i < count; i++) {
        const next = boardNodes[inventory.ProgressionNode];
        if (!next) break;
        inventory.playerXP = Math.max(inventory.playerXP, next.xp);
        advanceProgression(inventory);
    }
    return inventory.ProgressionNode;
};

export const purchaseWithCredits = (inventory: TInventoryDocument, typeId: string): IGrantResult => {
    const entry = purchasables.find(p => p.TypeId == typeId || p.Resource == typeId);
    if (!entry) throw new Error(`${typeId} is not for sale`);
    if (!config.infiniteGameCredits) {
        if (inventory.gameCredits < entry.GameCredits) throw new Error("not enough credits");
        inventory.gameCredits -= entry.GameCredits;
    }
    if (entry.Resource == LEVEL_UP) {
        advanceLevels(inventory, 1);
        return newResult();
    }
    return grantSku(inventory, entry.Resource);
};