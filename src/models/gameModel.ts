import { Schema, model, type Types } from "mongoose";

export interface IDatabaseGame {
    _id: Types.ObjectId;
    accountId: Types.ObjectId;
    created: Date;
    finished?: Date;
    gameResult: number;
    matchDuration: number;
    map: string;
    gameMode: string;
    xp: number;
    doubled: boolean;
    medals: string;
    boosterBonuses: string;
    log: string[];
    stats: string;
}

const gameSchema = new Schema<IDatabaseGame>(
    {
        accountId: { type: Schema.Types.ObjectId, required: true, index: true },
        created: { type: Date, default: Date.now },
        finished: { type: Date },
        gameResult: { type: Number, default: 0 },
        matchDuration: { type: Number, default: 0 },
        map: { type: String, default: "" },
        gameMode: { type: String, default: "" },
        xp: { type: Number, default: 0 },
        doubled: { type: Boolean, default: false },
        medals: { type: String, default: "[]" },
        boosterBonuses: { type: String, default: "[]" },
        log: { type: [String], default: [] },
        stats: { type: String, default: "" }
    },
    { timestamps: false }
);

export const Game = model<IDatabaseGame>("Game", gameSchema);