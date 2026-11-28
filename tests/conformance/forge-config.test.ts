/**
 * The Linux package makers find the app by its binary name. They default to the npm package name,
 * so after the product became Genex (`executableName: "genex"`) the rpm maker looked for
 * `ai-game-studio` and failed in CI. Each Linux maker must name the packaged executable.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";

const require = createRequire(import.meta.url);

test("the Windows internal target excludes upstream Linux repository installers", () => {
  const config = require("../../forge.config.cjs");
  const linuxMakers = config.makers.filter((maker: { name: string }) =>
    ["@electron-forge/maker-deb", "@electron-forge/maker-rpm"].includes(maker.name),
  );
  assert.equal(linuxMakers.length, 0);
});

test("Windows uses NewGames installer and executable metadata", () => {
  const config = require("../../forge.config.cjs");
  const squirrel = config.makers.find((maker: { name: string }) => maker.name === "@electron-forge/maker-squirrel");
  assert.ok(squirrel, "a Squirrel maker is configured");
  assert.deepEqual(squirrel.platforms, ["win32"]);
  assert.equal(squirrel.config.setupExe, "Mixel-Studio-Setup.exe");
  assert.equal(squirrel.config.description, "Mixel Studio");
  assert.equal(squirrel.config.name, config.packagerConfig.executableName, "the install folder and nupkg id");
  assert.match(squirrel.config.setupIcon, /icon\.ico$/);
  assert.equal(squirrel.config.noMsi, true);
  const { CompanyName, ProductName } = config.packagerConfig.win32metadata;
  assert.deepEqual([CompanyName, ProductName], ["Mixel Studio", "Mixel Studio"]);
});

test("the Windows executable and Setup use the same multi-resolution Mixel icon", () => {
  const config = require("../../forge.config.cjs");
  const squirrel = config.makers.find((maker: { name: string }) => maker.name === "@electron-forge/maker-squirrel");
  const icon = squirrel.config.setupIcon;
  assert.equal(icon, config.packagerConfig.icon);
  assert.equal(path.basename(path.dirname(icon)), "newgames-windows");
  const bytes = readFileSync(icon);
  assert.equal(bytes.readUInt32LE(0), 0x00010000);
  const sizes = Array.from({ length: bytes.readUInt16LE(4) }, (_, i) => {
    const entry = 6 + 16 * i;
    const size = bytes[entry] || 256;
    assert.equal(bytes[entry + 1] || 256, size);
    assert.equal(bytes.readUInt16LE(entry + 6), 32);
    const offset = bytes.readUInt32LE(entry + 12);
    assert.ok(offset + bytes.readUInt32LE(entry + 8) <= bytes.length);
    return size;
  });
  assert.deepEqual(sizes, [16, 20, 24, 32, 40, 48, 64, 128, 256]);
});

test("Squirrel loads the branded looping artwork at installer window size", () => {
  const config = require("../../forge.config.cjs");
  const squirrel = config.makers.find((maker: { name: string }) => maker.name === "@electron-forge/maker-squirrel");
  assert.equal(path.basename(path.dirname(squirrel.config.loadingGif)), "newgames-windows");
  const gif = readFileSync(squirrel.config.loadingGif);
  assert.equal(gif.subarray(0, 6).toString("latin1"), "GIF89a");
  assert.deepEqual([gif.readUInt16LE(6), gif.readUInt16LE(8)], [400, 260], "the size of Squirrel's install window");
  assert.ok(gif.includes(Buffer.from("NETSCAPE2.0", "latin1")), "the animation loops");
});

test("the internal package claims no protocol before NewGames deep links are implemented", () => {
  const config = require("../../forge.config.cjs");
  assert.deepEqual(config.packagerConfig.protocols, []);
});

test("the Windows NuGet manifest omits the remote icon and keeps the locked install payload", () => {
  const config = require("../../forge.config.cjs");
  const squirrel = config.makers.find((maker: { name: string }) => maker.name === "@electron-forge/maker-squirrel");
  const reference = readFileSync(require.resolve("electron-winstaller/template.nuspectemplate"), "utf8");
  const local = readFileSync(squirrel.config.nuspecTemplate, "utf8").replaceAll("\r\n", "\n");
  assert.doesNotMatch(local, /<iconUrl>/i);
  assert.equal(
    local,
    reference
      .replaceAll("\r\n", "\n")
      .replace(/^.*<iconUrl>.*\n/m, "")
      .replace('<file src="LICENSE" target="lib\\net45\\LICENSE" />', '<file src="LICENSE*" target="lib\\net45" />'),
  );
});

test("the development build fingerprints every Windows artwork and template input", async () => {
  const { maintained } = await import("../../scripts/studio-dev/files.mjs");
  const inputs = maintained(path.resolve(import.meta.dirname, "../.."));
  for (const file of ["icon.ico", "installing.gif", "package.nuspectemplate"]) {
    assert.ok(inputs.includes(`build/newgames-windows/${file}`), file);
  }
});

test("the internal target excludes RPM, and the optional upstream template keeps shipped Windows libraries intact", () => {
  const config = require("../../forge.config.cjs");
  const rpm = config.makers.find((maker: { name: string }) => maker.name === "@electron-forge/maker-rpm");
  assert.equal(rpm, undefined);
  const { rpmSpecTemplate } = require("../../scripts/package-rpm-spec.cjs");
  // The rpm installer is not installed on Windows, where no rpm is built.
  if (process.platform === "win32") return;
  const template = rpmSpecTemplate();
  assert.ok(template, "the upstream rpm template is available");
  const spec = readFileSync(template, "utf8");
  const upstream = readFileSync(
    path.join(path.dirname(require.resolve("electron-installer-redhat")), "..", "resources", "spec.ejs"),
    "utf8",
  );
  // rpmbuild's strip step stops on an archive it cannot read (a Windows import library): no strip.
  assert.match(spec, /^%global __strip \/bin\/true$/m);
  assert.ok(spec.endsWith(upstream), "the rest is the installer's own template, unchanged");
});
