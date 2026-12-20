import fs from "node:fs";
import path from "node:path";

export interface IConfig {
    database: string | { engine: "MongoDB 7.0" | "MongoDB 8.0"; dbPath: string };
    bindAddress: string;
    httpPort: number;
    myAddress: string;
    nrsPort: number; // the game binds 4950 itself
    multiplayerExecutable: string;
    autoCreateAccount: boolean;
    logRequestBodies: boolean;
    startingGameCredits: number;
    infiniteGameCredits: boolean;
}

export const configPath = path.resolve(process.argv[2] ?? "config.json");

export const config: IConfig = {
    database: { engine: "MongoDB 7.0", dbPath: "./database" },
    bindAddress: "0.0.0.0",
    httpPort: 8780,
    myAddress: "127.0.0.1",
    nrsPort: 4970,
    multiplayerExecutable: "static/keyternals-multiplayer.exe",
    autoCreateAccount: true,
    logRequestBodies: false,
    startingGameCredits: 0,
    infiniteGameCredits: false
};

export const loadConfig = (): void => {
    if (!fs.existsSync(configPath)) {
        fs.copyFileSync(path.resolve("config-vanilla.json"), configPath);
    }
    Object.assign(config, JSON.parse(fs.readFileSync(configPath, "utf8")) as Partial<IConfig>);
};

export const saveConfig = (changes: Partial<IConfig>): void => {
    const onDisk = JSON.parse(fs.readFileSync(configPath, "utf8")) as Partial<IConfig>;
    Object.assign(onDisk, changes);
    Object.assign(config, changes);
    fs.writeFileSync(configPath, JSON.stringify(onDisk, null, 2) + "\n");
};
