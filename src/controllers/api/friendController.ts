import type { RequestHandler } from "express";
import { Types } from "mongoose";
import { Account } from "../../models/loginModel.ts";
import { Friendship } from "../../models/friendModel.ts";
import { Inventory } from "../../models/inventoryModel.ts";
import { getAccountForRequest } from "../../services/loginService.ts";
import { getParams, isObjectId } from "../../services/keystoneService.ts";
import { notifyNrs } from "../../services/nrsService.ts";
import { logger } from "../../utils/logger.ts";

const FRIEND = 0;
const INCOMING = 1;
const OUTGOING = 2;

const findByName = (name: string) =>
    Account.findOne({ DisplayName: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") });

const toFriendJson = async (ids: Types.ObjectId[], status: number): Promise<Record<string, unknown>[]> => {
    const accounts = await Account.find({ _id: { $in: ids } }, { DisplayName: 1, LastLogin: 1 });
    const inventories = await Inventory.find({ accountOwnerId: { $in: ids } }, { accountOwnerId: 1, playerXP: 1 });
    const xp = new Map(inventories.map(i => [i.accountOwnerId.toString(), i.playerXP]));
    return accounts.map(a => ({
        _id: { $oid: a._id.toString() },
        DisplayName: a.DisplayName,
        Status: status,
        ActiveAvatarImageType: "",
        LastLogin: { $date: { $numberLong: String(a.LastLogin?.getTime() ?? 0) } },
        playerXP: xp.get(a._id.toString()) ?? 0
    }));
};

export const getFriendsController: RequestHandler = async (req, res) => {
    const account = await getAccountForRequest(req);
    const outgoing = (await Friendship.find({ owner: account._id })).map(f => f.friend);
    const incoming = (await Friendship.find({ friend: account._id })).map(f => f.owner);
    const isOut = new Set(outgoing.map(String));
    const isIn = new Set(incoming.map(String));
    res.json({
        ActiveAvatarImageType: "",
        Current: await toFriendJson(outgoing.filter(id => isIn.has(String(id))), FRIEND),
        IncomingFriendRequests: await toFriendJson(incoming.filter(id => !isOut.has(String(id))), INCOMING),
        OutgoingFriendRequests: await toFriendJson(outgoing.filter(id => !isIn.has(String(id))), OUTGOING)
    });
};

export const addPendingFriendController: RequestHandler = async (req, res) => {
    const account = await getAccountForRequest(req);
    const name = String(getParams(req).friend ?? "").trim();
    const target = name ? await findByName(name) : null;
    if (!target) {
        // an empty error is shown as "user does not exist"
        res.status(400).send("");
        return;
    }
    if (target._id.equals(account._id)) {
        res.status(400).send("/Keystone/Language/Menus/SocialOverlay_FriendAddSelfError");
        return;
    }
    if (await Friendship.exists({ owner: account._id, friend: target._id })) {
        res.status(400).send("/Keystone/Language/Menus/SocialOverlay_AlreadyFriendError");
        return;
    }
    await Friendship.create({ owner: account._id, friend: target._id });
    notifyNrs("addPendingFriend", account._id.toString(), target._id.toString());
    logger.info(`${account.DisplayName} sent a friend request to ${target.DisplayName}`);
    res.send(target._id.toString());
};

export const addFriendController: RequestHandler = async (req, res) => {
    const account = await getAccountForRequest(req);
    const which = String(getParams(req).friend ?? "");
    const filter: Record<string, unknown> = { friend: account._id };
    if (which != "all") {
        if (!isObjectId(which)) {
            res.status(400).send("");
            return;
        }
        filter.owner = new Types.ObjectId(which);
    }
    const accepted: string[] = [];
    for (const f of await Friendship.find(filter)) {
        await Friendship.updateOne({ owner: account._id, friend: f.owner }, { $setOnInsert: { owner: account._id, friend: f.owner } }, { upsert: true });
        accepted.push(f.owner.toString());
        notifyNrs("addFriend", account._id.toString(), f.owner.toString());
    }
    if (accepted.length) logger.info(`${account.DisplayName} accepted ${accepted.length} friend request(s)`);
    res.send(accepted.join(","));
};

export const removeFriendController: RequestHandler = async (req, res) => {
    const account = await getAccountForRequest(req);
    const id = String(getParams(req).friendId ?? "");
    if (!isObjectId(id)) {
        res.status(400).send("");
        return;
    }
    const other = new Types.ObjectId(id);
    await Friendship.deleteMany({ $or: [{ owner: account._id, friend: other }, { owner: other, friend: account._id }] });
    notifyNrs("removeFriend", account._id.toString(), id);
    logger.info(`${account.DisplayName} removed friend ${id}`);
    res.send(id);
};

export const getAccountIdController: RequestHandler = async (req, res) => {
    await getAccountForRequest(req);
    const target = await findByName(String(getParams(req).targetName ?? "").trim());
    if (!target) {
        res.status(400).send("");
        return;
    }
    res.send(`${target._id.toString()},0`);
};
