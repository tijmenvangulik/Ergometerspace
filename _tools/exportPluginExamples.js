/**
 * Writes the code of the example plugins as plain text, so people and AI chats can read it directly:
 * data/plugins/TijmenVanGulik/Examples/code/<name>.txt
 *
 * The plugin json files keep the code in escaped strings, which is hard to read. The text files use the same
 * one-block format as the answers of the AI ("//=== TYPESCRIPT ===", "//=== HTML ===", "//=== CSS ===").
 * Run it again after an example plugin changes:  node _tools/exportPluginExamples.js
 */
const fs = require("fs");
const path = require("path");

const SITE = "https://tijmenvangulik.github.io/Ergometerspace/";
const root = path.join(__dirname, "..");
const examplesDir = "data/plugins/TijmenVanGulik/Examples/";
const outDir = path.join(root, examplesDir, "code");

const list = JSON.parse(fs.readFileSync(path.join(root, "data/plugins/list.json"), "utf8"));
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir);

let count = 0;
for (const item of list) {
  const relative = item.url.split("/Ergometerspace/")[1];
  //only the examples of the list
  if (!relative || !relative.startsWith(examplesDir)) continue;
  const plugin = JSON.parse(fs.readFileSync(path.join(root, relative), "utf8"));
  const base = path.basename(relative).replace(/\.json$/i, "");
  const clean = (text) => (text || "").replace(/\r\n/g, "\n").trim();
  const text =
    `// Ergometer Space example plugin: ${item.name}\n` +
    (plugin.description ? `// ${plugin.description}\n` : "") +
    `// Version ${plugin.version}. Install it in the app from: ${SITE}${relative}\n` +
    `//=== TYPESCRIPT ===\n${clean(plugin.typeScript)}\n` +
    `//=== HTML ===\n${clean(plugin.html)}\n` +
    `//=== CSS ===\n${clean(plugin.styles)}\n`;
  fs.writeFileSync(path.join(outDir, base + ".txt"), text);
  console.log("written", path.join(examplesDir, "code", base + ".txt"));
  count++;
}
console.log(count + " examples");
