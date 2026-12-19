import type { RequestHandler } from "express";
import { Types } from "mongoose";
import { getAccountIdForRequest } from "../../services/loginService.ts";
import { getInventory } from "../../services/inventoryService.ts";
import { asList, fail, getParams, isObjectId, ok, toDeckJson } from "../../services/keystoneService.ts";

export const getDecksController: RequestHandler = async (req, res) => {
    const inventory = await getInventory(await getAccountIdForRequest(req));
    const order = inventory.DeckOrder.map(id => id.toString());
    const rank = (id: string): number => {
        const i = order.indexOf(id);
        return i < 0 ? Infinity : i;
    };
    const decks = [...inventory.Decks].sort((a, b) => rank(a._id.toString()) - rank(b._id.toString()));
    ok(res, { decks: decks.map(toDeckJson) });
};

export const updateDeckController: RequestHandler = async (req, res) => {
    const inventory = await getInventory(await getAccountIdForRequest(req));
    const p = getParams(req);
    const deckId = String(p.deckId ?? "");
    let deck = inventory.Decks.find(d => d._id.toString() == deckId);
    if (!deck) {
        inventory.Decks.push({ _id: new Types.ObjectId() } as never);
        deck = inventory.Decks[inventory.Decks.length - 1];
    }
    if (p.deckName !== undefined) deck.deckName = String(p.deckName);
    if (p.deckType !== undefined) deck.deckType = String(p.deckType);
    if (p.character !== undefined) deck.character = String(p.character);
    if (p.locked !== undefined) deck.locked = p.locked === true || p.locked === "true" || p.locked === "1";
    if (p.cardIds !== undefined) {
        deck.cards = asList(p.cardIds)
            .filter(isObjectId)
            .map(id => new Types.ObjectId(id));
    }
    await inventory.save();
    const json = toDeckJson(deck);
    ok(res, { deck: json, ...json });
};

export const removeDeckController: RequestHandler = async (req, res) => {
    const inventory = await getInventory(await getAccountIdForRequest(req));
    const deckId = String(getParams(req).deckId ?? "");
    if (!inventory.Decks.some(d => d._id.toString() == deckId)) {
        fail(res, "deck not found");
        return;
    }
    inventory.Decks = inventory.Decks.filter(d => d._id.toString() != deckId);
    inventory.DeckOrder = inventory.DeckOrder.filter(id => id.toString() != deckId);
    await inventory.save();
    ok(res);
};

export const updateDeckOrderingController: RequestHandler = async (req, res) => {
    const inventory = await getInventory(await getAccountIdForRequest(req));
    inventory.DeckOrder = asList(getParams(req).deckIds)
        .filter(isObjectId)
        .map(id => new Types.ObjectId(id));
    await inventory.save();
    ok(res);
};
