import type { RequestHandler } from "express";
import { Account } from "../../models/loginModel.ts";
import { createAccount, createNonce, getAccountForRequest } from "../../services/loginService.ts";
import { config } from "../../services/configService.ts";
import { logger } from "../../utils/logger.ts";

interface ILoginRequest {
    email: string;
    password: string;
    time: number;
    lang: string;
    kick?: boolean;
    date?: string | number;
    china?: boolean;
}

const BUILD_LABEL = "2017.08.30.12.59";

export const loginController: RequestHandler = async (req, res) => {
    const body = JSON.parse(String(req.body)) as ILoginRequest;
    if (!body.email) {
        res.status(400).json({ error: "incorrect login data" });
        return;
    }

    let account = await Account.findOne({ email: body.email });
    if (!account) {
        if (!config.autoCreateAccount) {
            res.status(400).json({ error: "unknown user" });
            return;
        }
        account = await createAccount(body.email, body.password, body.lang);
        logger.info(`created account ${account.DisplayName} (${account._id.toString()})`);
    } else if (account.password != body.password) {
        res.status(400).json({ error: "incorrect login data" });
        return;
    }

    account.Nonce = createNonce();
    account.Language = body.lang || account.Language;
    account.BuildLabel = BUILD_LABEL;
    account.LastLogin = new Date();
    await account.save();

    res.json({
        id: account._id.toString(),
        Nonce: account.Nonce,
        DisplayName: account.DisplayName,
        BuildLabel: BUILD_LABEL,
        NRS: [`${config.myAddress}:${config.nrsPort}`],
        IRC: [config.myAddress],
        CountryCode: "US",
        IsMinor: false,
        LogMe: false
    });
};

export const logoutController: RequestHandler = async (req, res) => {
    try {
        const account = await getAccountForRequest(req);
        account.Nonce = "";
        await account.save();
    } catch {
        logger.debug("logout without a valid session");
    }
    res.json({ success: true, errors: [] });
};
