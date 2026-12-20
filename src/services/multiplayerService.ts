import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { config, configPath } from "./configService.ts";
import { logger } from "../utils/logger.ts";

// runs NRS and IRC beside the server, its output goes to our console instead of a window of its own
export const startMultiplayer = (): void => {
    if (!config.multiplayerExecutable) return;
    const exe = path.resolve(config.multiplayerExecutable);
    if (!fs.existsSync(exe)) {
        logger.warn(`Multiplayer executable not found: ${exe}`);
        return;
    }
    const child = spawn(exe, [configPath], {
        env: { ...process.env, KEYTERNALS_SERVER_PID: String(process.pid) },
        stdio: ["ignore", "pipe", "pipe"],
        windowsHide: true
    });
    child.stdout.pipe(process.stdout);
    child.stderr.pipe(process.stderr);
    child.on("error", e => logger.error(`Failed to start multiplayer: ${e.message}`));
    child.on("exit", code => {
        if (code !== null) logger.warn(`Multiplayer exited with code ${code}`);
    });
};
