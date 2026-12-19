import fs from "node:fs";
import path from "node:path";

export const INTRO_VIDEO_ID = "Axc4JSEUSZA";

const VIDEO_DIR = "static/videos";
const TYPES: Record<string, string> = { ".mp4": "video/mp4", ".webm": "video/webm" };

export const findVideo = (videoId: string): { file: string; type: string } | undefined => {
    if (!/^[\w-]{1,64}$/.test(videoId)) return undefined;
    for (const [ext, type] of Object.entries(TYPES)) {
        const file = videoId + ext;
        if (fs.existsSync(path.join(VIDEO_DIR, file))) return { file, type };
    }
    return undefined;
};
