import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const defaultSource =
  "/Users/rv/Desktop/team3_project/client/dist/data/1998-2025-aggregate.json";
const metricKey = "fce_total";
const metricLabel = "finished consultant episodes";
const maxItems = 900;

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDir, "..");
const sourcePath = process.argv[2] || defaultSource;
const outputPath = process.argv[3] || path.join(projectRoot, "data", "game-data.js");

const raw = readFileSync(sourcePath, "utf8").replace(/^\uFEFF/, "");
const rows = JSON.parse(raw);
const byCondition = new Map();
let sourceMinYear = Number.POSITIVE_INFINITY;
let sourceMaxYear = Number.NEGATIVE_INFINITY;

for (const row of rows) {
  const description = cleanText(row.description);
  const value = toNumber(row[metricKey]);

  if (!description || value <= 0) {
    continue;
  }

  const code = cleanText(row.subcategory || row.category || row.block);
  const key = `${code || "uncoded"}|${description}`;
  const year = toNumber(row.year);

  if (!byCondition.has(key)) {
    byCondition.set(key, {
      name: description,
      code,
      group: cleanText(row.chapter || row.mortality_list_1 || row.block),
      value: 0,
      minYear: Number.POSITIVE_INFINITY,
      maxYear: Number.NEGATIVE_INFINITY,
      maxAnnual: 0,
      records: 0
    });
  }

  const condition = byCondition.get(key);
  condition.value += value;
  condition.maxAnnual = Math.max(condition.maxAnnual, value);
  condition.records += 1;

  if (Number.isFinite(year) && year > 0) {
    sourceMinYear = Math.min(sourceMinYear, year);
    sourceMaxYear = Math.max(sourceMaxYear, year);
    condition.minYear = Math.min(condition.minYear, year);
    condition.maxYear = Math.max(condition.maxYear, year);
  }
}

const playable = [...byCondition.values()]
  .filter(isPlayable)
  .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));

const selected = selectPlayableItems(playable, maxItems).map((item, index) => ({
  id: `condition-${String(index + 1).padStart(4, "0")}`,
  name: item.name,
  code: item.code,
  group: item.group,
  value: Math.round(item.value),
  maxAnnual: Math.round(item.maxAnnual),
  years: formatYears(item),
  rank: index + 1
}));

const payload = {
  generatedAt: new Date().toISOString(),
  sourceFile: path.basename(sourcePath),
  sourceLabel: "1998-2025 aggregate dataset",
  metricKey,
  metricLabel,
  yearRange: formatSourceYearRange(sourceMinYear, sourceMaxYear),
  itemCount: selected.length,
  items: selected
};

mkdirSync(path.dirname(outputPath), { recursive: true });
writeFileSync(
  outputPath,
  `window.HIGHER_LOWER_DATA = ${JSON.stringify(payload, null, 2)};\n`
);

console.log(
  `Wrote ${selected.length} game items to ${path.relative(projectRoot, outputPath)}`
);

function selectPlayableItems(items, limit) {
  const capsByMagnitude = new Map([
    [10, 80],
    [9, 110],
    [8, 150],
    [7, 190],
    [6, 220],
    [5, 150],
    [4, 80],
    [3, 30]
  ]);
  const selected = [];
  const used = new Set();
  const counts = new Map();

  for (const item of items) {
    const magnitude = Math.floor(Math.log10(item.value));
    const cap = capsByMagnitude.get(magnitude) || 35;
    const count = counts.get(magnitude) || 0;

    if (count >= cap) {
      continue;
    }

    selected.push(item);
    used.add(item);
    counts.set(magnitude, count + 1);

    if (selected.length >= limit) {
      return selected;
    }
  }

  for (const item of items) {
    if (selected.length >= limit) {
      break;
    }

    if (!used.has(item)) {
      selected.push(item);
    }
  }

  return selected.sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
}

function isPlayable(item) {
  const name = item.name.toLowerCase();

  if (item.value < 1000 || item.name.length < 6 || item.name.length > 118) {
    return false;
  }

  return !/^other\b/.test(name) && !/^unspecified\b/.test(name);
}

function formatYears(item) {
  if (!Number.isFinite(item.minYear) || !Number.isFinite(item.maxYear)) {
    return "unknown";
  }

  return item.minYear === item.maxYear
    ? String(item.minYear)
    : `${item.minYear}-${item.maxYear}`;
}

function formatSourceYearRange(minYear, maxYear) {
  if (!Number.isFinite(minYear) || !Number.isFinite(maxYear)) {
    return "1998-2025";
  }

  return minYear === maxYear ? String(minYear) : `${minYear}-${maxYear}`;
}

function cleanText(value) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim();
}

function toNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}
