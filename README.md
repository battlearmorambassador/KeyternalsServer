# KeyternalsServer

A private server for The Amazing Eternals. Use it with [keyternals-dll](https://github.com/battlearmorambassador/keyternals-dll).

Online multiplayer is not supported yet.

## Requirements

- [Node.js](https://nodejs.org/) 22.6 or newer
- An internet connection on first start, to download MongoDB (about 100 MB, cached in `node_modules/.cache`)

## Start

Windows: run `UPDATE AND START SERVER.bat`.

Other systems:

```
npm install --omit=optional
npm start
```

On first start `config-vanilla.json` is copied to `config.json`. The server listens on port 8780. Player data is stored in `database/` and logs in `logs/`.

Open http://127.0.0.1:8780/ for the web page. Log in with the email and password you use in the game.

## Configuration

`config.json`:

| Key | Default | Meaning |
| --- | --- | --- |
| database | `{ "engine": "MongoDB 7.0", "dbPath": "./database" }` | Built-in MongoDB, or a `mongodb://` connection string to use your own |
| bindAddress | 0.0.0.0 | Address to listen on |
| httpPort | 8780 | HTTP port, must match `Port` in the DLL's ini |
| myAddress | 127.0.0.1 | Address given to the game for other services |
| autoCreateAccount | true | Create an account on first login |
| logRequestBodies | false | Log request bodies (includes login details) |
| startingGameCredits | 0 | Game credits for new accounts |
| infiniteGameCredits | false | Purchases cost nothing |

With the default `bindAddress`, other machines on your network can reach the server and create accounts. Set it to `127.0.0.1` to keep it local.

## Intro video

The game plays an intro video on first login. Put your own copy at `static/videos/Axc4JSEUSZA.mp4`. If it is missing, the video is skipped. If you end up on a white screen, press Esc, it should skip this intro.

## Credits

The project layout, config format and web page login are based on [SpaceNinjaServer](https://onlyg.it/OpenWF/SpaceNinjaServer). `static/webui/whirlpool-js.min.js` is taken from it unchanged.

## License

GNU AGPL v3 with the Commons Clause, the same as SpaceNinjaServer. See [LICENSE](LICENSE). You may not sell this software or a service whose value comes from it.