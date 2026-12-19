import fs from "node:fs";

fs.mkdirSync("logs", { recursive: true });
const file = fs.createWriteStream(`logs/${new Date().toISOString().slice(0, 10)}.log`, { flags: "a" });

const write = (level: string, color: string, msg: string): void => {
    const line = `${new Date().toISOString()} [${level}] ${msg}`;
    console.log(`\x1b[${color}m${line}\x1b[0m`);
    file.write(line + "\n");
};

export const logger = {
    debug: (msg: string): void => write("debug", "90", msg),
    info: (msg: string): void => write("info", "32", msg),
    warn: (msg: string): void => write("warn", "33", msg),
    error: (msg: string): void => write("error", "31", msg)
};
