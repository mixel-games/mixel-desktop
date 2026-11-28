import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { APP_USER_MODEL_ID } from "../../src/main/windows-install.ts";
import { AUTO_UPDATE_ENABLED, autoUpdateDecision } from "../../src/main/auto-update.ts";

const require = createRequire(import.meta.url);
const pkg = require("../../package.json");
const forge = require("../../forge.config.cjs");
const signing = require("../../scripts/package-signing.cjs");

test("Mixel has the new display name and keeps the existing executable and Windows identity", () => {
  assert.equal(pkg.productName, "Mixel Studio");
  assert.equal(forge.packagerConfig.name, pkg.productName);
  assert.equal(forge.packagerConfig.executableName, "newgames-studio");
  assert.equal(APP_USER_MODEL_ID, "club.newgames.studio");
  assert.equal(signing.APP_BUNDLE_ID, APP_USER_MODEL_ID);
  const maker = forge.makers.find((entry: { name: string }) => entry.name === "@electron-forge/maker-squirrel");
  assert.equal(maker.config.name, "newgames-studio");
  assert.equal(maker.config.setupExe, "Mixel-Studio-Setup.exe");
});

test("the internal fork registers no upstream protocol, feed, publisher or Linux repository maker", () => {
  assert.deepEqual(forge.packagerConfig.protocols, []);
  assert.deepEqual(forge.publishers, []);
  assert.deepEqual(
    forge.makers.map((entry: { name: string }) => entry.name),
    ["@electron-forge/maker-squirrel"],
  );
  assert.equal(AUTO_UPDATE_ENABLED, false);
  assert.equal(
    autoUpdateDecision({
      enabled: AUTO_UPDATE_ENABLED,
      packaged: true,
      installer: true,
      platform: "win32",
      developerLaunch: false,
      testLaunch: false,
      productName: pkg.productName,
      systemPackages: false,
    }).start,
    false,
  );
});

test("unfinished branding cannot accidentally produce an installable package", () => {
  assert.throws(() => forge.hooks.prePackage(), /NewGames internal package is not ready/);
});
