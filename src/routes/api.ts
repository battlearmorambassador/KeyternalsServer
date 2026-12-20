import express from "express";
import { loginController, logoutController } from "../controllers/api/loginController.ts";
import {
    getItemsController,
    getProgressionInfoController,
    gameCreditsPurchaseController,
    getPurchasableController,
    loginRewardsController,
    scrapCardsController
} from "../controllers/api/inventoryController.ts";
import {
    getDecksController,
    removeDeckController,
    updateDeckController,
    updateDeckOrderingController
} from "../controllers/api/deckController.ts";
import {
    consumeNotificationController,
    getGameHistoryController,
    getNewsController,
    getNotificationsController,
    getProfileInfoController,
    resetAccountController,
    updateProfileController
} from "../controllers/api/profileController.ts";
import { hostSessionController } from "../controllers/api/sessionController.ts";
import { createGameController, notifyResultController, updateGameLogController } from "../controllers/api/gameController.ts";
import {
    acceptController,
    aggregateSessionsController,
    findSessionsController,
    reportPlayerController,
    uploadController,
    getAccountIdController,
    getFriendsController,
    getVideoStreamController
} from "../controllers/api/miscController.ts";

const apiRouter = express.Router();

const route = (name: string, handler: express.RequestHandler): void => {
    apiRouter.all(`/${name}.php`, handler);
};

route("login", loginController);
route("logout", logoutController);

route("keystoneGetItems", getItemsController);
route("keystoneScrapCards", scrapCardsController);
route("keystoneGetPurchasable", getPurchasableController);
route("keystoneGameCreditsPurchase", gameCreditsPurchaseController);
route("keystoneLoginRewards", loginRewardsController);
route("keystoneGetProgressionInfo", getProgressionInfoController);

route("keystoneGetDecks", getDecksController);
route("keystoneUpdateDeck", updateDeckController);
route("keystoneRemoveDeck", removeDeckController);
route("keystoneUpdateDeckOrdering", updateDeckOrderingController);

route("keystoneGetProfileInfo", getProfileInfoController);
route("keystoneUpdateProfile", updateProfileController);
route("keystoneResetAccount", resetAccountController);
route("keystoneGetGameHistory", getGameHistoryController);
route("keystoneGetNotifications", getNotificationsController);
route("keystoneConsumeNotification", consumeNotificationController);
route("keystoneGetNews", getNewsController);

route("keystoneCreateGame", createGameController);
route("keystoneUpdateGameLog", updateGameLogController);
route("keystoneNotifyResult", notifyResultController);

route("getFriends", getFriendsController);
route("getVideoStream", getVideoStreamController);
route("getAccountId", getAccountIdController);
route("findSessions", findSessionsController);
route("keystoneFindSessions", findSessionsController);
route("aggregateSessions", aggregateSessionsController);
route("hostSession", hostSessionController);
route("upload", uploadController);
route("keystoneReportPlayer", reportPlayerController);

for (const name of [
    "addFriend",
    "addFriends",
    "addPendingFriend",
    "removeFriend",
    "keystoneUpdateAssetInfo", // developer tool that uploads package metadata
    "heartbeat",
    "joinSession",
    "leaveSession",
    "updateSession",
    "deleteSession",
    "verifyForceJoinSession"
]) {
    route(name, acceptController);
}

export { apiRouter };
