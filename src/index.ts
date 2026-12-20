import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import { config, configPath, loadConfig } from "./services/configService.ts";

loadConfig();

const { logger } = await import("./utils/logger.ts");
const { app } = await import("./app.ts");
const { startMultiplayer } = await import("./services/multiplayerService.ts");

let mongodUri = config.database;
if (typeof mongodUri != "string") {
    const dataDir = path.resolve(mongodUri.dbPath);
    fs.mkdirSync(dataDir, { recursive: true });
    const mongod = await MongoMemoryServer.create({
        binary: {
            version: mongodUri.engine == "MongoDB 8.0" ? undefined : "7.0.34",
            downloadDir: "node_modules/.cache"
        },
        instance: {
            dbPath: dataDir,
            port: 27118, // One above SpaceNinjaServer's 27117, so both can run side by side - definitely not needed for regular use but
            portGeneration: true
        }
    });
    mongodUri = mongod.getUri() + "keyternals";
    logger.info(`MongoDB server running at ${mongod.getUri()}`);
}

try {
    await mongoose.connect(mongodUri);
    const { version } = await mongoose.connection.db!.admin().serverInfo();
    logger.info(`Connected to MongoDB v${String(version)}`);
} catch (e) {
    logger.error(`Failed to connect to MongoDB: ${(e as Error).message}`);
    process.exit(1);
}

http.createServer(app).listen(config.httpPort, config.bindAddress, () => {
    logger.info(`Server started on ${config.bindAddress}:${config.httpPort}`);
    logger.info(`Access the WebUI in your browser at http://localhost${config.httpPort == 80 ? "" : `:${config.httpPort}`}`);
    logger.info(`Using config: ${configPath}`);
    startMultiplayer();
});