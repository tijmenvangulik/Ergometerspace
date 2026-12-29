---
layout: pageContent
title: Team rowing
nav-menu: false
show_tile: false
---
# 3D rowing game Stillwater

Plugin for Ergometer Space that shows the open source game
[Stillwater](https://github.com/traverseda/rowing) and lets the ergometer move the boat.
It uses the "External control API" of the game, see the README of the game.

- `Rowing3dGame.ts`, `Rowing3dGame.css`: the source
- `plugin.json`: name, description, version and address of the plugin
- `Rowing3dGame.json`: the file that Ergometer Space installs. Made by the build, do not edit it.

## Build

Raise `version` in `plugin.json` after a change, then run in the root of this repository:

    node _tools/buildPlugin.mjs

It uses TypeScript and the type definitions of the web app, in `../WebErgometer/WebApp`
(or the environment variable `WEBAPP`).

To test with another web site of the game, make a separate file and install it with
Plugins, Add from file:

    node _tools/buildPlugin.mjs --game http://localhost:8090/ --out /tmp/Rowing3dGame.json

## Use the original web site of the game

The plugin uses `https://tijmenvangulik.github.io/rowing3d/`, because the original web site
does not have the API yet. When it has:

1. Change `GAME_URL` in `Rowing3dGame.ts` to `https://traverseda.github.io/rowing/`
   and `SOURCE_URL` to `https://github.com/traverseda/rowing`.
2. Raise `version` in `plugin.json`, build and push.
3. Run the workflow "Deploy Stillwater" of the `rowing3d` repository once more. It copies the
   plugin to its old address, for people who installed it from there.
