const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");

const root = path.resolve(__dirname, "..");
const sourceFiles = [
  "manifest.json",
  "src/shared.js",
  "src/content.js",
  "src/popup.html",
  "src/popup.js",
  "src/popup.css"
];

const forbidden = [
  { name: "eval", pattern: /\beval\s*\(/ },
  { name: "new Function", pattern: /\bnew\s+Function\s*\(/ },
  { name: "remote script injection", pattern: /<script[^>]+https?:\/\//i },
  { name: "importScripts", pattern: /\bimportScripts\s*\(/ },
  { name: "chrome.cookies", pattern: /\bchrome\.cookies\b/ },
  { name: "chrome.storage", pattern: /\bchrome\.storage\b/ },
  { name: "localStorage", pattern: /\blocalStorage\b/ },
  { name: "sessionStorage", pattern: /\bsessionStorage\b/ },
  { name: "indexedDB", pattern: /\bindexedDB\b/ },
  { name: "sendBeacon", pattern: /\bsendBeacon\s*\(/ },
  { name: "WebSocket", pattern: /\bWebSocket\s*\(/ },
  { name: "EventSource", pattern: /\bEventSource\s*\(/ },
  { name: "XHR monkey patching", pattern: /XMLHttpRequest\.prototype/ },
  { name: "dynamic innerHTML", pattern: /\.innerHTML\s*=/ }
];

function read(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), "utf8");
}

function scanForbiddenPatterns() {
  const failures = [];

  for (const file of sourceFiles) {
    const content = read(file);
    for (const rule of forbidden) {
      if (rule.pattern.test(content)) {
        failures.push(`${file}: ${rule.name}`);
      }
    }
  }

  assert.deepEqual(failures, [], "Forbidden security patterns were found.");
}

function scanUrlLiterals() {
  const failures = [];
  const urlPattern = /https?:\/\/[^"'\s)]+/g;

  for (const file of sourceFiles) {
    const content = read(file);
    const matches = content.match(urlPattern) || [];
    for (const url of matches) {
      const allowed = [
        "https://x.com",
        "https://x.com/*",
        "https://twitter.com",
        "https://twitter.com/*"
      ];
      if (!allowed.includes(url)) {
        failures.push(`${file}: ${url}`);
      }
    }
  }

  assert.deepEqual(failures, [], "Unexpected external URLs were found.");
}

function checkManifest() {
  const manifest = JSON.parse(read("manifest.json"));
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions, ["activeTab"]);
  assert.equal(manifest.host_permissions, undefined);
  assert.equal(manifest.oauth2, undefined);
  assert.equal(manifest.update_url, undefined);
  assert.equal(manifest.externally_connectable, undefined);
  assert.equal(manifest.web_accessible_resources, undefined);

  assert.equal(manifest.content_scripts.length, 1);
  assert.deepEqual(manifest.content_scripts[0].matches, [
    "https://x.com/*",
    "https://twitter.com/*"
  ]);
  assert.deepEqual(manifest.content_scripts[0].js, [
    "src/shared.js",
    "src/content.js"
  ]);
}

function checkFetchSurface() {
  const filesWithFetch = sourceFiles.filter((file) => /\bfetch\s*\(/.test(read(file)));
  assert.deepEqual(filesWithFetch, ["src/content.js"]);
  assert.match(read("src/content.js"), /fetch\(request\.url, request\.options\)/);
}

scanForbiddenPatterns();
scanUrlLiterals();
checkManifest();
checkFetchSurface();

console.log("Security check passed.");
