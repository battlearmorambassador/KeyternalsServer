import type { Request, Response } from "express";
import type { IDeckDatabase, IItemDatabase, TInventoryDocument } from "../models/inventoryModel.ts";
import type { TAccountDocument } from "./loginService.ts";
import { INTRO_VIDEO_ID, findVideo } from "./videoService.ts";
import { displayCredits, features } from "./storeService.ts";

export const flatten = (prefix: string, obj: Record<string, unknown>): Record<string, unknown> => {
    const out: Record<string, unknown> = { ...obj, [prefix]: obj };
    for (const [k, v] of Object.entries(obj)) out[`${prefix}.${k}`] = v;
    return out;
}; // clients JSON reader strips most keys after last "." (e.g. "item.assetId" is read as "assetId"), but some lookups use the full name, so sending both covers both

export const ok = (res: Response, payload: object = {}): void => {
    res.json({ success: true, errors: [], ...payload });
};

export const fail = (res: Response, error: string): void => {
    res.json({ success: false, errors: [error] });
};

export const toItemJson = (it: IItemDatabase): Record<string, unknown> => ({
    ...flatten("item", {
        assetId: it._id.toString(),
        resource: it.resource,
        quality: it.quality,
        variant: it.variant,
        typeId: it.typeId,
        concreteType: it.concreteType
    }),
    ProgressionGrantLevel: it.ProgressionGrantLevel,
    GrantedAssets: it.GrantedAssets
});

export const toDeckJson = (d: IDeckDatabase): Record<string, unknown> =>
    flatten("deck", {
        deckId: d._id.toString(),
        deckName: d.deckName,
        deckType: d.deckType,
        character: d.character,
        cards: d.cards.map(c => c.toString()),
        demoCards: d.demoCards,
        locked: d.locked
    });

const CHARACTER_TYPE = "/Keystone/Game/KeystoneCharacter";
const DEFAULT_BOARD_PIECE = "/Keystone/CardSet/Winter/Character/WinterHealthSerum";

const boardPieceCharacter = (inventory: TInventoryDocument): string =>
    inventory.boardPieceSelection?.character ||
    inventory.Items.find(it => it.concreteType == CHARACTER_TYPE)?.resource ||
    (findVideo(INTRO_VIDEO_ID) ? "" : DEFAULT_BOARD_PIECE);

export const toProfileJson = (account: TAccountDocument, inventory: TInventoryDocument): Record<string, unknown> => ({
    accountId: account._id.toString(),
    displayName: account.DisplayName,
    playerXP: inventory.playerXP,
    skill: inventory.skill,
    gameCredits: displayCredits(inventory),
    portraitSelection: inventory.portraitSelection,
    boardPieceSelection: {
        character: boardPieceCharacter(inventory),
        level: inventory.boardPieceSelection?.level ?? 0
    },
    weaponUpgradeSelection: (inventory.weaponUpgradeSelection ?? []).filter(x => x !== null && typeof x == "object"),
    features: features(inventory),
    boardPieceLevels: inventory.BoardPieceLevels.map(p => ({ character: p.character, level: p.level }))
});

// client sends parameters in the query string, a JSON body or a form body, depending on the request
export const getParams = (req: Request): Record<string, unknown> => {
    const params: Record<string, unknown> = { ...(req.query as Record<string, unknown>) };
    if (Buffer.isBuffer(req.body) && req.body.length) {
        const text = req.body.toString("utf8");
        try {
            Object.assign(params, JSON.parse(text) as object);
        } catch {
            for (const [k, v] of new URLSearchParams(text)) params[k] = v;
        }
    }
    return params;
};

export const asList = (v: unknown): string[] => {
    if (Array.isArray(v)) return v.map(String);
    if (typeof v == "string" && v) return v.split(",");
    return [];
};

export const isObjectId = (v: string): boolean => /^[0-9a-f]{24}$/i.test(v);
