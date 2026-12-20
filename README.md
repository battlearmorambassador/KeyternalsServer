# KeyternalsServer

A private server for The Amazing Eternals.
[keyternals-dll](https://github.com/battlearmorambassador/keyternals-dll) is required to be present next to the game's exe.

Comes with NRS and IRC bundled in `static/keyternals-multiplayer.exe`. You can check its source [here](https://github.com/battlearmorambassador/keyternals-multiplayer) and build it yourself if you do not trust it.

Requires [Node.js](https://nodejs.org/) 22.6 or newer.

## Start

Windows: run `UPDATE AND START SERVER.bat`.

Other systems:
```
npm install --omit=optional
npm start
```

Open http://127.0.0.1:8780/ for the WebUI. Log in with the email and password you use in game.

## Config

On first start `config-vanilla.json` is copied to `config.json`. The server listens on port 8780. Player data is stored in `database/` and logs in `logs/`.

- `database`: a `mongodb://` string to use your own MongoDB instead of the built-in one.
- `bindAddress`: `127.0.0.1` to keep the server local.
- `httpPort`: must match `Port` in the DLL's ini.
- `myAddress` and `nrsPort`: multiplayer server addresses.
- `multiplayerExecutable`: empty to run the multiplayer server yourself.
- `autoCreateAccount`: create an account on first login.
- `logRequestBodies`: log request bodies, login details included.
- `startingGameCredits`: base credits for new accounts.
- `infiniteGameCredits`: purchases are free.

## Intro video

The game plays an intro video on first login. Put your own copy at `static/videos/Axc4JSEUSZA.mp4`. If it is missing, the video is skipped. If you end up on a white screen, press Esc, it should skip this intro.

## Credits

The project layout, config format and web page login are based on [SpaceNinjaServer](https://onlyg.it/OpenWF/SpaceNinjaServer). `static/webui/whirlpool-js.min.js` is taken from it unchanged.

## License

GNU AGPL v3 with the Commons Clause, the same as SpaceNinjaServer. See [LICENSE](LICENSE). You may not sell this software or a service whose value comes from it.