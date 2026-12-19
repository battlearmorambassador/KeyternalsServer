import crypto from "node:crypto";
import type { Request } from "express";
import { Account } from "../models/loginModel.ts";
import type { TAccountDocument } from "./loginService.ts";
import { getParams, isObjectId } from "./keystoneService.ts";

export const createWebuiToken = (): string => crypto.randomBytes(24).toString("hex");

export const getWebuiAccount = async (req: Request): Promise<TAccountDocument> => {
    const params = getParams(req);
    const id = String(params.accountId ?? "");
    const token = String(params.token ?? "");
    if (!isObjectId(id) || !token) throw new Error("not logged in");
    const account = await Account.findById(id);
    if (!account || account.WebuiToken != token) throw new Error("session expired, log in again");
    return account;
};
