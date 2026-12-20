import { Schema, model, type Types } from "mongoose";

export interface IDatabaseSession {
    _id: Types.ObjectId;
    creatorId: Types.ObjectId;
    buildId: number;
    gameModeId: number;
    regionId: number;
    eloRating: number;
    maxPlayers: number;
    freePublic: number;
    freePrivate: number;
    hasStarted: boolean;
    matchType: string;
    originalSessionId: string;
    customSettings: string;
    rewardSeed: number;
    lastUpdate: Date;
}

// strict off: the game sends more fields than matchmaking reads, they are kept as is
const sessionSchema = new Schema<IDatabaseSession>(
    {
        creatorId: { type: Schema.Types.ObjectId, required: true, index: true },
        buildId: Number,
        gameModeId: Number,
        regionId: Number,
        eloRating: Number,
        maxPlayers: Number,
        freePublic: Number,
        freePrivate: Number,
        hasStarted: { type: Boolean, default: false },
        matchType: String,
        originalSessionId: String,
        customSettings: String,
        rewardSeed: Number,
        lastUpdate: { type: Date, default: Date.now }
    },
    { strict: false }
);

export const Session = model<IDatabaseSession>("Session", sessionSchema);
