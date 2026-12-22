import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const version = JSON.parse(read("package.json")).version;
const tauri = JSON.parse(read("src-tauri/tauri.conf.json")).version;
const cargo = read("src-tauri/Cargo.toml").match(/^\[package\]\s*([\s\S]*?)(?=^\[|(?![\s\S]))/m)?.[1];
const cargoVersion = cargo?.match(/^version\s*=\s*"([^"]+)"/m)?.[1];
const expected = process.argv[2] ?? version;
if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(expected) ||
    [version, tauri, cargoVersion].some((value) => value !== expected) ||
    (process.env.GITHUB_REF_TYPE === "tag" && process.env.GITHUB_REF_NAME !== "v" + expected)) {
  throw new Error("Niezgodne wersje wydania: " + JSON.stringify({ expected, version, tauri, cargoVersion }));
}
console.log("Wersje wydania zgodne: " + expected);
