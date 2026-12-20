import fs from "node:fs";
import { Types } from "mongoose";
import type { IItemDatabase, INotificationItem, TInventoryDocument } from "../models/inventoryModel.ts";
import { config } from "./configService.ts";
import { flatten } from "./keystoneService.ts";

interface ISkuItem {
    resource: string;
    concreteType: string;
}

interface ISku {
    name: string;
    marketName: string;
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
    lastGameXpMultiple?: number;
    pieceLevel?: { character: string; levels: number; requires: number };
    boost?: { name: string; cardSet: string; matches: number; percent: number; xpPerMatch: number };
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
    rarity?: string;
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
const gameConfig = readJson<{
    scrap: { XP: Record<string, number>; "XP MULTIPLIER": Record<string, number> };
    loginRewards: string[];
}>("static/gameConfig.json");
const FEATURES = "/Keystone/Skus/Features/";
const FEATURE_TYPE = "/Keystone/Game/KeystoneSkuFeature";
const LOGIN_REWARDS_FEATURE = `${FEATURES}LoginRewards`;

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

    if (skuPath.startsWith(FEATURES) && !owns(inventory, skuPath)) addItem(inventory, result, { resource: skuPath, concreteType: FEATURE_TYPE }, 0);
    if (sku.boost) inventory.ActiveBoosts.push({ resource: skuPath, matches: sku.boost.matches });
    if (sku.pieceLevel) raisePieceLevel(inventory, sku.pieceLevel);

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
            if (sku.choice == 0 && sku.levelUps == 0) {
                inventory.Notifications.push({
                    _id: new Types.ObjectId(),
                    Resource: node.sku,
                    GuaranteedItems: [],
                    GuaranteedItemChoice: 0,
                    RandomItems: [],
                    Level: level
                });
            } // client reloads XP only after consuming a notification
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

// unlocked features (deck editor, daily booster); choices taken before features were stored only show in the log
export const features = (inventory: TInventoryDocument): string[] => [
    ...new Set([
        ...inventory.Items.filter(it => it.concreteType == FEATURE_TYPE).map(it => it.resource),
        ...inventory.ProgressionLog.flatMap(e => e.granted).filter(g => g.startsWith(FEATURES))
    ])
];

const CARD_TYPE = "/Keystone/Game/KeystoneCard";
const knownCards = new Set(catalogue.filter(c => c.concreteType == CARD_TYPE).map(c => c.resource));

// cards the catalogue leaves out (no card set) crash the deck screen, so older accounts lose them
export const removeBrokenCards = (inventory: TInventoryDocument): void => {
    const broken = inventory.Items.filter(it => it.concreteType == CARD_TYPE && !knownCards.has(it.resource));
    if (!broken.length) return;
    const ids = new Set(broken.map(it => it._id.toString()));
    inventory.Items = inventory.Items.filter(it => !ids.has(it._id.toString()));
    for (const deck of inventory.Decks) deck.cards = deck.cards.filter(c => !ids.has(c.toString()));
};

// piece upgrades taken from the board before they were tracked
export const restorePieceLevels = (inventory: TInventoryDocument): void => {
    const visit = (path: string, depth: number): void => {
        const sku = skus[path];
        if (!sku || depth > 8) return;
        if (sku.pieceLevel) raisePieceLevel(inventory, sku.pieceLevel);
        for (const pack of sku.packs) visit(pack, depth + 1);
    };
    for (const entry of inventory.ProgressionLog) for (const g of entry.granted) visit(g, 0);
};

export const pieceLevel = (inventory: TInventoryDocument, character: string): number =>
    inventory.BoardPieceLevels.find(p => p.character == character)?.level ?? 0;

const raisePieceLevel = (inventory: TInventoryDocument, award: NonNullable<ISku["pieceLevel"]>): void => {
    const level = award.requires + award.levels;
    const entry = inventory.BoardPieceLevels.find(p => p.character == award.character);
    if (!entry) inventory.BoardPieceLevels.push({ character: award.character, level });
    else entry.level = Math.max(entry.level, level);
};

// highest level each character's board piece can reach
export const maxPieceLevels = new Map<string, number>();
for (const sku of Object.values(skus)) {
    const p = sku.pieceLevel;
    if (p) maxPieceLevels.set(p.character, Math.max(maxPieceLevels.get(p.character) ?? 0, p.requires + p.levels));
}

export const unlockPieces = (inventory: TInventoryDocument, characters: string[]): void => {
    for (const character of characters) {
        const max = maxPieceLevels.get(character);
        if (max) raisePieceLevel(inventory, { character, levels: max, requires: 0 });
    }
};

export const FEATURE_SKUS = [`${FEATURES}DeckEditor`, LOGIN_REWARDS_FEATURE];

export const unlockFeatures = (inventory: TInventoryDocument): number => {
    const missing = FEATURE_SKUS.filter(f => !features(inventory).includes(f));
    for (const f of missing) addItem(inventory, newResult(), { resource: f, concreteType: FEATURE_TYPE }, 0);
    return missing.length;
};

export const purchaseWithCredits = (inventory: TInventoryDocument, typeId: string): IGrantResult => {
    const entry = purchasables.find(p => p.TypeId == typeId || p.Resource == typeId);
    if (!entry) throw new Error(`${typeId} is not for sale`);
    const award = skus[entry.Resource]?.pieceLevel;
    if (award) {
        const current = pieceLevel(inventory, award.character);
        if (current < award.requires) throw new Error("previous board piece upgrade required");
        if (current >= award.requires + award.levels) throw new Error("board piece upgrade already owned");
    }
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
// client localizes each space separated word, so language keys can be mixed with plain text
export const addToast = (inventory: TInventoryDocument, text: string): void => {
    if (inventory.Toasts.includes(text)) return;
    inventory.Toasts.push(text);
    if (inventory.Toasts.length > 10) inventory.Toasts.splice(0, inventory.Toasts.length - 10);
};

// quality 1 foil, 2 gold, 3 foil gold - damn, they're good at upcycling stuff, hello Atagraph Mods!!
const SCRAP_QUALITY = ["", "Foil", "Gold", "FoilGold"];

export const scrapXp = (item: IItemDatabase): number => {
    const rarity = catalogue.find(c => c.resource == item.resource)?.rarity;
    if (!rarity) return 0;
    const base = gameConfig.scrap.XP[rarity] ?? 0;
    const multiplier = gameConfig.scrap["XP MULTIPLIER"][SCRAP_QUALITY[item.quality] ?? ""] ?? 1;
    return Math.floor(base * multiplier);
};

export interface IBoosterBonus {
    resource: string;
    count: number;
}

// applies to completed matches and uses up one match per boost
export const applyBoosts = (inventory: TInventoryDocument, xp: number): IBoosterBonus[] => {
    const bonuses: IBoosterBonus[] = [];
    for (const boost of inventory.ActiveBoosts) {
        const def = skus[boost.resource]?.boost;
        if (def) bonuses.push({ resource: boost.resource, count: Math.floor((xp * def.percent) / 100) + def.xpPerMatch });
        boost.matches--;
    }
    for (const boost of inventory.ActiveBoosts) {
        if (boost.matches <= 0) addToast(inventory, `${skus[boost.resource]?.marketName || "Booster"} used up`);
    }
    inventory.ActiveBoosts = inventory.ActiveBoosts.filter(b => b.matches > 0);
    return bonuses;
};

export const activeBoostsJson = (inventory: TInventoryDocument): Record<string, unknown>[] =>
    inventory.ActiveBoosts.map(b => {
        const def = skus[b.resource]?.boost;
        return flatten("activeBoost", {
            resource: b.resource,
            BoostName: def?.name ?? "",
            BoostCardSet: def?.cardSet ?? "",
            BoostMatchCount: b.matches,
            BoostXPMultiplierPercent: def?.percent ?? 0,
            BoostXPPerMatch: def?.xpPerMatch ?? 0
        });
    });

// one booster per UTC day once the board unlocks the feature, cycling through the config list
export const grantLoginReward = (inventory: TInventoryDocument): string | undefined => {
    const today = new Date().toISOString().slice(0, 10);
    if (inventory.LoginRewardDay == today || !gameConfig.loginRewards.length) return undefined;
    if (!features(inventory).includes(LOGIN_REWARDS_FEATURE)) return undefined;
    const reward = gameConfig.loginRewards[inventory.LoginRewardIndex % gameConfig.loginRewards.length];
    inventory.LoginRewardDay = today;
    inventory.LoginRewardIndex++;
    grantSku(inventory, reward);
    inventory.Notifications.push({
        _id: new Types.ObjectId(),
        Resource: reward,
        GuaranteedItems: [],
        GuaranteedItemChoice: 0,
        RandomItems: [],
        Level: -1
    });
    return reward;
};
