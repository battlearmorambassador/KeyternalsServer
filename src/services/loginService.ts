import crypto from "node:crypto";
import type { Request } from "express";
import { Account, type IDatabaseAccount } from "../models/loginModel.ts";
import { createInventory } from "./inventoryService.ts";
import type { HydratedDocument } from "mongoose";

export type TAccountDocument = HydratedDocument<IDatabaseAccount>;

export const createNonce = (): string => String(crypto.randomInt(1, 2 ** 48));

const getUsernameFromEmail = async (email: string): Promise<string> => {
    const base = email.includes("@") ? email.substring(0, email.indexOf("@")) : email;
    let name = base || "Eternal";
    for (let suffix = 1; await Account.exists({ DisplayName: name }); ++suffix) {
        name = base + suffix;
    }
    return name;
};

export const createAccount = async (email: string, password: string, lang: string): Promise<TAccountDocument> => {
    const account = await Account.create({
        email,
        password,
        DisplayName: await getUsernameFromEmail(email),
        Language: lang || "en"
    });
    await createInventory(account._id);
    return account;
};

export const getAccountForRequest = async (req: Request): Promise<TAccountDocument> => {
    const id = String(req.query.accountId ?? req.query.accountID ?? "");
    const nonce = String(req.query.nonce ?? "");
    if (!id || !nonce || !/^[0-9a-f]{24}$/i.test(id)) {
        throw new Error("Request is missing accountId or nonce");
    }
    const account = await Account.findById(id);
    if (!account || account.Nonce != nonce) {
        throw new Error("Invalid accountId-nonce pair");
    }
    return account;
};

export const getAccountIdForRequest = async (req: Request): Promise<string> => {
    return (await getAccountForRequest(req))._id.toString();
};
