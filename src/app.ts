import express from "express";
import { errorHandler, requestLogger, unknownEndpointHandler } from "./middleware/middleware.ts";
import { apiRouter } from "./routes/api.ts";
import { customRouter } from "./routes/custom.ts";

const app = express();

// Content-Type headers are unreliable, so every body is read as raw bytes and parsed by getParams.
app.use((req, _res, next) => {
    req.headers["content-type"] = "application/octet-stream";
    next();
});
app.use(express.raw({ limit: "16mb" }));
app.use(requestLogger);

app.use("/custom", customRouter);
app.use("/webui", express.static("static/webui"));
app.use("/videos", express.static("static/videos"));
app.get("/", (_req, res) => {
    res.redirect("/webui/");
});
app.use("/api", apiRouter);
app.use("/stats", apiRouter);
app.use("/", apiRouter);

app.use(unknownEndpointHandler);
app.use(errorHandler);

export { app };
