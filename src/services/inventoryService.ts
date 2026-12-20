import fs from "node:fs";
import { Types } from "mongoose";
import { Inventory, type IItemDatabase, type TInventoryDocument } from "../models/inventoryModel.ts";
import { config } from "./configService.ts";
import { removeBrokenCards, restorePieceLevels } from "./storeService.ts";

interface IStarterItem {
    resource: string;
    quality?: number;
    variant?: number;
    typeId?: string;
    concreteType?: string;
}

const starterItems = JSON.parse(fs.readFileSync("static/fixed_responses/starterItems.json", "utf8")) as IStarterItem[];

export const createInventory = async (accountOwnerId: Types.ObjectId): Promise<void> => {
    await Inventory.create({
        accountOwnerId,
        gameCredits: config.startingGameCredits,
        Items: starterItems.map(it => ({ _id: new Types.ObjectId(), ...it }) as IItemDatabase)
    });
};

export const getInventory = async (accountOwnerId: string): Promise<TInventoryDocument> => {
    let inventory = await Inventory.findOne({ accountOwnerId });
    if (!inventory) {
        await createInventory(new Types.ObjectId(accountOwnerId));
        inventory = (await Inventory.findOne({ accountOwnerId }))!;
    }
    restorePieceLevels(inventory);
    removeBrokenCards(inventory);
    return inventory;
};

export const resetInventory = async (inventory: TInventoryDocument): Promise<void> => {
    inventory.set({
        gameCredits: config.startingGameCredits,
        playerXP: 0,
        skill: 0,
        Items: starterItems.map(it => ({ _id: new Types.ObjectId(), ...it })),
        Decks: [],
        DeckOrder: [],
        Notifications: [],
        ProgressionNode: 0,
        ProgressionLog: [],
        ActiveBoosts: [],
        BoardPieceLevels: [],
        Toasts: [],
        LoginRewardDay: "",
        LoginRewardIndex: 0
    });
    await inventory.save();
};
