// What a task card shows of a long list. A long-running agent's list outgrows the window,
// and the card can't scroll: it closes as soon as the pointer leaves the row's name. So the
// card shows every step not done yet, but of the done ones only the last few, each on one
// line, and folds the earlier ones into a line at the top. If it still wouldn't fit, the last
// steps not started fold into a line at the bottom. The list itself keeps every step and its
// number (hc-task still shows them all), and the card's header still counts them all.
// No imports, so it can be tried outside Herdr: node -e "import('./task-fit.js')..."

/** Done steps the card still shows, the most recent (highest numbered) ones. */
export const KEEP_DONE = 5;

// Rough sizes, in the card's pixels: a line of step text (TEXT.small), how many characters a
// line holds at the card's width (fewer than fit, so a guess never runs over), the gap
// between steps, and the card's padding, header and bar with some room around the card.
export const LINE = 18;
const CHARS = 40;
export const GAP = 5;
const CHROME = 110;

const linesOf = (s) => (s.status === "done" ? 1 : Math.max(1, Math.ceil(s.text.length / CHARS)));
const heightOf = (s) => linesOf(s) * LINE + GAP;

/** The steps the card shows, in order, and how many it folds away: the older done ones
 *  (`earlierDone`) and the last not started ones (`moreTodo`). `height` is the window's. */
export function visibleSteps(list, height) {
  const done = list.filter((s) => s.status === "done");
  const kept = new Set(done.slice(-KEEP_DONE).map((s) => s.n));
  const steps = list.filter((s) => s.status !== "done" || kept.has(s.n));
  const earlierDone = done.length - kept.size;
  const budget = height - CHROME - (earlierDone ? LINE + GAP : 0);
  let used = steps.reduce((sum, s) => sum + heightOf(s), 0);
  let moreTodo = 0;
  // Over the window: the last step not started goes first, and the line saying so
  // takes a row. The step being worked on and the done ones always stay.
  while (used + (moreTodo ? LINE + GAP : 0) > budget) {
    let i = steps.length - 1;
    while (i >= 0 && steps[i].status !== "todo") i--;
    if (i < 0) break;
    used -= heightOf(steps[i]);
    steps.splice(i, 1);
    moreTodo++;
  }
  return { steps, earlierDone, moreTodo };
}
