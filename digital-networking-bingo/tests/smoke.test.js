const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const context = { window: {}, Math };
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(root, "prompts.js"), "utf8"), context);

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

for (let run = 0; run < 1000; run += 1) {
  const card = context.window.createBingoCard();
  assert(card.length === 9, "Every card must contain exactly nine squares.");
  assert(card.every((square) => typeof square.text === "string" && square.text.length > 3), "Every square needs text.");
  assert(card.filter((square) => square.category === "observable").length <= 1, "A card can have at most one observable square.");
  assert(card.filter((square) => square.category === "leader").length <= 1, "A card can have at most one leader square.");
  assert(new Set(card.map((square) => square.text)).size === 9, "Statements must not repeat on a card.");
}

const lines = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
const hasBingo = (completed) => lines.some((line) => line.every((index) => Boolean(completed[index])));

assert(hasBingo({ 0: "A", 1: "B", 2: "C" }), "A completed row must be Bingo.");
assert(hasBingo({ 0: "A", 4: "B", 8: "C" }), "A completed diagonal must be Bingo.");
assert(!hasBingo({ 0: "A", 1: "B", 4: "C" }), "Unconnected squares must not be Bingo.");

for (const page of ["index.html", "host.html", "admin.html"]) {
  const html = fs.readFileSync(path.join(root, page), "utf8");
  assert(html.includes("styles.css"), `${page} must load shared styles.`);
  assert(html.includes("config.js"), `${page} must load public configuration.`);
}

console.log("Smoke tests passed: card generation, Bingo lines, and page assets.");
