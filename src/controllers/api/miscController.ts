import type { RequestHandler } from "express";
import { getAccountForRequest } from "../../services/loginService.ts";
import { getParams, ok } from "../../services/keystoneService.ts";
import { logger } from "../../utils/logger.ts";
import { findVideo } from "../../services/videoService.ts";

export const acceptController: RequestHandler = (req, res) => {
    logger.debug(`accepted ${req.path} without handling it`);
    ok(res);
};

export const reportPlayerController: RequestHandler = async (req, res) => {
    const account = await getAccountForRequest(req);
    const p = getParams(req);
    logger.warn(`${account.DisplayName} reported ${String(p.offenderId)} in game ${String(p.gameId)}: ${String(p.reason)}`);
    ok(res);
};

export const uploadController: RequestHandler = (_req, res) => {
    ok(res);
};

export const getVideoStreamController: RequestHandler = (req, res) => {
    const videoId = String(req.query.videoid ?? "");
    const video = findVideo(videoId);
    if (!video) {
        logger.info(`no local copy of video ${videoId}, put it in static/videos/${videoId}.mp4 to play it`);
        res.json({ error: 1, downloads: [] });
        return;
    }
    res.json({
        error: 0,
        downloads: [
            {
                quality: "medium",
                type: video.type,
                itag: 18,
                expire: 0,
                url: `http://${req.headers.host}/videos/${video.file}`
            }
        ]
    });
};

// Response format not yet checked against the client.
export const aggregateSessionsController: RequestHandler = (_req, res) => {
    res.json({ Results: [] });
};