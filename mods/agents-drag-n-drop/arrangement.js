// Where a tab's panes are, for the drop map. panes() has no geometry, but herdr-core
// keeps the app's layout document, each tab's splits and their weights included, in
// docs.json in its state folder. That file isn't an API: reading it is best effort,
// and a tree is used only when it names exactly the tab's panes. Otherwise the map
// falls back to a grid of them.
//
// A tree node: { type: "row" (side by side) | "column" (stacked) | "block" (a pane,
// `id`), children, size: { weight } }.
import { readTextFile, home, window } from "herdr";

// docs.json of the default core session, where it lives on each platform.
function docsFiles() {
  const h = home().replace(/\\/g, "/").replace(/\/+$/, "");
  const platform = window()?.platform;
  const dirs =
    platform === "windows"
      ? [`${h}/AppData/Local/herdr-core`]
      : platform === "macos"
        ? [`${h}/Library/Application Support/herdr-core`, `${h}/.local/state/herdr-core`]
        : [`${h}/.local/state/herdr-core`];
  return dirs.map((dir) => `${dir}/default/docs.json`);
}

function leaves(node, out = []) {
  if (node?.type === "block") out.push(node.id);
  else if (Array.isArray(node?.children)) node.children.forEach((child) => leaves(child, out));
  else out.push(null);
  return out;
}

// The tab's split tree as the core's document has it, or null.
export async function tabTree(tab) {
  for (const file of docsFiles()) {
    const text = await readTextFile(file).catch(() => null);
    if (!text) continue;
    try {
      const spaces = JSON.parse(text)?.["herdr-app"]?.value?.spaces ?? [];
      const root = spaces.flatMap((s) => s.tabs ?? []).find((t) => t.id === tab)?.root;
      if (root) return root;
    } catch {
      // Not the document this expects: the grid will do.
    }
  }
  return null;
}

// The tree names exactly `list`'s panes: a split made a moment ago may not be written yet.
export function fits(tree, list) {
  const ids = leaves(tree);
  const want = new Set(list.map((p) => p.pane));
  return ids.length === want.size && ids.every((id) => want.has(id));
}

// The fallback: the panes in a grid of ⌈√n⌉ columns, as rows in a column.
export function gridTree(list) {
  const cols = Math.max(1, Math.ceil(Math.sqrt(list.length)));
  const rows = [];
  for (let i = 0; i < list.length; i += cols) rows.push(list.slice(i, i + cols));
  return {
    type: "column",
    children: rows.map((row) => ({ type: "row", children: row.map((p) => ({ type: "block", id: p.pane })) })),
  };
}

// How `room` px is shared by `kids`: by weight; a child without one gets the average.
export function shares(kids, room) {
  const given = kids.map((k) => k.size?.weight).filter((w) => w > 0);
  const usual = given.length ? given.reduce((a, b) => a + b, 0) / given.length : 1;
  const weights = kids.map((k) => (k.size?.weight > 0 ? k.size.weight : usual));
  const sum = weights.reduce((a, b) => a + b, 0);
  return weights.map((w) => (room * w) / sum);
}
