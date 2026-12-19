import fs from "node:fs";
import util from "node:util";

type TLogLevel = "error" | "warn" | "info" | "http" | "debug" | "trace";

const COLORS: Record<TLogLevel, number> = {
    error: 31,
    warn: 33,
    info: 32,
    http: 32,
    debug: 35,
    trace: 36
};

fs.mkdirSync("logs", { recursive: true });
const fileName = `logs/${new Date().toISOString().slice(0, 10)}.log`;
const file = fs.createWriteStream(fileName, { flags: "a" });

const pad = (n: number): string => String(n).padStart(2, "0");

const localTime = (d: Date): string => `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

const write = (level: TLogLevel, message: string, meta?: unknown): void => {
    const now = new Date();
    const extra = (colors: boolean): string =>
        meta === undefined ? "" : " " + util.inspect(meta, { depth: Infinity, colors });
    console.log(`\x1b[90m${localTime(now)}\x1b[39m [\x1b[${COLORS[level]}m${level}\x1b[39m] ${message}${extra(true)}`);
    file.write(`${now.toISOString()} [${level}] ${util.stripVTControlCharacters(message)}${extra(false)}\n`);
};

export const logger = {
    error: (message: string, meta?: unknown): void => write("error", message, meta),
    warn: (message: string, meta?: unknown): void => write("warn", message, meta),
    info: (message: string, meta?: unknown): void => write("info", message, meta),
    http: (message: string, meta?: unknown): void => write("http", message, meta),
    debug: (message: string, meta?: unknown): void => write("debug", message, meta),
    trace: (message: string, meta?: unknown): void => write("trace", message, meta)
};