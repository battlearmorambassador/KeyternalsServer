import { Schema, model, type Types } from "mongoose";

export interface IDatabaseAccount {
    _id: Types.ObjectId;
    email: string;
    password: string;
    DisplayName: string;
    Nonce: string;
    WebuiToken: string;
    BuildLabel: string;
    Language: string;
    LastLogin: Date;
}

const accountSchema = new Schema<IDatabaseAccount>(
    {
        email: { type: String, required: true, unique: true },
        password: { type: String, default: "" },
        DisplayName: { type: String, required: true, unique: true },
        Nonce: { type: String, default: "" },
        WebuiToken: { type: String, default: "" },
        BuildLabel: { type: String, default: "" },
        Language: { type: String, default: "en" },
        LastLogin: { type: Date, default: Date.now }
    },
    { timestamps: false }
);

export const Account = model<IDatabaseAccount>("Account", accountSchema);
