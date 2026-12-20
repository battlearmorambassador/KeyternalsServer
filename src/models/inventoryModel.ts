import { Schema, model, type HydratedDocument, type Types } from "mongoose";

export interface IItemDatabase {
    _id: Types.ObjectId;
    resource: string;
    quality: number;
    variant: number;
    typeId: string;
    concreteType: string;
    ProgressionGrantLevel: number;
    GrantedAssets: string[];
}

export interface IDeckDatabase {
    _id: Types.ObjectId;
    deckName: string;
    deckType: string;
    character: string;
    cards: Types.ObjectId[];
    demoCards: string[];
    locked: boolean;
}

export interface INotificationItem {
    resource: string;
    quality: number;
    variant: number;
}

export interface INotificationDatabase {
    _id: Types.ObjectId;
    Resource: string;
    GuaranteedItems: string[];
    GuaranteedItemChoice: number;
    RandomItems: INotificationItem[];
    Level: number;
}

export interface IProgressionLogEntry {
    level: number;
    granted: string[];
    timestamp: Date;
}

export interface IActiveBoost {
    resource: string;
    matches: number;
}

export interface IBoardPieceSelection {
    character: string;
    level: number;
}

export interface IInventoryDatabase {
    accountOwnerId: Types.ObjectId;
    gameCredits: number;
    playerXP: number;
    skill: number;
    portraitSelection: string;
    boardPieceSelection: IBoardPieceSelection;
    weaponUpgradeSelection: unknown[];
    Items: IItemDatabase[];
    Decks: IDeckDatabase[];
    DeckOrder: Types.ObjectId[];
    Notifications: INotificationDatabase[];
    ProgressionNode: number;
    ProgressionLog: IProgressionLogEntry[];
    ActiveBoosts: IActiveBoost[];
    BoardPieceLevels: IBoardPieceSelection[];
    Toasts: string[];
    LoginRewardDay: string;
    LoginRewardIndex: number;
}

const itemSchema = new Schema<IItemDatabase>({
    resource: { type: String, required: true },
    quality: { type: Number, default: 0 },
    variant: { type: Number, default: 0 },
    typeId: { type: String, default: "" },
    concreteType: { type: String, default: "" },
    ProgressionGrantLevel: { type: Number, default: 0 },
    GrantedAssets: { type: [String], default: [] }
});

const deckSchema = new Schema<IDeckDatabase>({
    deckName: { type: String, default: "" },
    deckType: { type: String, default: "" },
    character: { type: String, default: "" },
    cards: { type: [Schema.Types.ObjectId], default: [] },
    demoCards: { type: [String], default: [] },
    locked: { type: Boolean, default: false }
});

const notificationSchema = new Schema<INotificationDatabase>({
    Resource: { type: String, required: true },
    GuaranteedItems: { type: [String], default: [] },
    GuaranteedItemChoice: { type: Number, default: 0 },
    RandomItems: {
        type: [new Schema<INotificationItem>({ resource: String, quality: Number, variant: Number }, { _id: false })],
        default: []
    },
    Level: { type: Number, default: -1 }
});

const progressionLogSchema = new Schema<IProgressionLogEntry>(
    { level: Number, granted: [String], timestamp: Date },
    { _id: false }
);

const inventorySchema = new Schema<IInventoryDatabase>({
    accountOwnerId: { type: Schema.Types.ObjectId, required: true, unique: true },
    gameCredits: { type: Number, default: 0 },
    playerXP: { type: Number, default: 0 },
    skill: { type: Number, default: 0 },
    portraitSelection: { type: String, default: "" },
    boardPieceSelection: {
        type: new Schema<IBoardPieceSelection>(
            { character: { type: String, default: "" }, level: { type: Number, default: 0 } },
            { _id: false }
        ),
        default: () => ({ character: "", level: 0 })
    },
    weaponUpgradeSelection: { type: [Schema.Types.Mixed], default: [] },
    Items: { type: [itemSchema], default: [] },
    Decks: { type: [deckSchema], default: [] },
    DeckOrder: { type: [Schema.Types.ObjectId], default: [] },
    Notifications: { type: [notificationSchema], default: [] },
    ProgressionNode: { type: Number, default: 0 },
    ProgressionLog: { type: [progressionLogSchema], default: [] },
    ActiveBoosts: {
        type: [new Schema<IActiveBoost>({ resource: String, matches: Number }, { _id: false })],
        default: []
    },
    BoardPieceLevels: {
        type: [new Schema<IBoardPieceSelection>({ character: String, level: Number }, { _id: false })],
        default: []
    },
    Toasts: { type: [String], default: [] }, // sent once with the next notification sync
    LoginRewardDay: { type: String, default: "" }, // UTC date of the last login reward
    LoginRewardIndex: { type: Number, default: 0 }
});

export const Inventory = model<IInventoryDatabase>("Inventory", inventorySchema);

export type TInventoryDocument = HydratedDocument<IInventoryDatabase>;