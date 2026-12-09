// Task lists on the agents list. An agent's steps live in its terminal's labels, where the
// `hc-task` command keeps them: task.1 = "done|Write the migration", task.2 = "doing|Add
// tests". A row whose agent has a list shows its progress ("1/2"), and resting the pointer
// on the row opens the list in a card. A row without one is drawn as before.

import { div } from "gpui-kit";
import { h_flex, v_flex, Popup } from "gpui-base";
import { TEXT, Icon } from "./ui.js";
import { visibleSteps, GAP } from "./task-fit.js";

const STATUSES = ["todo", "doing", "done"];

/** A terminal's steps from its labels, in order: [{ n, status, text }], or []. */
export function tasksOf(labels) {
  const out = [];
  for (const [key, value] of Object.entries(labels ?? {})) {
    const m = /^task\.(\d+)$/.exec(key);
    if (!m) continue;
    const v = String(value);
    const bar = v.indexOf("|");
    const status = bar > 0 ? v.slice(0, bar) : "todo";
    out.push({ n: Number(m[1]), status: STATUSES.includes(status) ? status : "todo", text: bar > 0 ? v.slice(bar + 1) : v });
  }
  return out.sort((a, b) => a.n - b.n);
}

const doneOf = (list) => list.filter((s) => s.status === "done").length;

/** "1/2", quietly; in the done color once every step is done. */
export function progressBadge(list, t) {
  const done = doneOf(list);
  return div()
    .flex_none()
    .text_size(TEXT.caption)
    .text_color(done === list.length ? t.done : t.dim)
    .child(`${done}/${list.length}`);
}

// A step's mark. The step being worked on spins only while its agent is working: a step
// left "doing" while the agent waits (for a review, a CI run, its owner) is still current,
// but nothing is turning, so it gets a still ring with a dot, in `blocked` if the agent
// needs you.
function mark(status, agentStatus, t) {
  if (status === "done") return Icon("check", 12).text_color(t.done);
  if (status === "doing") {
    if (agentStatus === "working") return Icon("spinner", 12).text_color(t.working).spin(900);
    const color = agentStatus === "blocked" ? t.blocked : t.working;
    return div().size(10).m(1).flex_none().rounded_full().border(1.5).border_color(color)
      .flex().items_center().justify_center()
      .child(div().size(4).rounded_full().bg(color));
  }
  return div().size(9).m(1.5).flex_none().rounded_full().border(1.2).border_color(t.dim);
}

// The window's height, read while the card is drawn (the only time it may be); a guess
// without one.
function windowHeight() {
  try {
    return globalThis.window?.viewport_size?.()?.height ?? 900;
  } catch {
    return 900;
  }
}

/** A step: its mark, then its text; a done one on a single line. */
function stepRow(s, agentStatus, t) {
  return h_flex()
    .gap(8)
    .items_start()
    .child(div().pt(2).flex_none().child(mark(s.status, agentStatus, t)))
    .child(div().flex_1().min_w(0).text_size(TEXT.small)
      .text_color(s.status === "done" ? t.dim : s.status === "doing" ? t.foreground : t.muted)
      .when(s.status === "done", (el) => el.truncate())
      .child(s.text));
}

/** The line that stands for steps the card folds away (task-fit.js). */
function foldedRow(markEl, text, t) {
  return h_flex()
    .gap(8)
    .items_center()
    .child(div().flex_none().child(markEl))
    .child(div().flex_1().min_w(0).text_size(TEXT.small).text_color(t.dim).child(text));
}

/** "13 more steps done", "1 more step not started". */
const moreSteps = (n, what) => `${n} more ${n === 1 ? "step" : "steps"} ${what}`;

/** The card: whose list, how far along, then its steps, as many as fit (task-fit.js). A hover
 *  card draws nothing around its content, so the card brings its own surface, as the sort
 *  menu's does (ui.js Menu). */
function card(list, title, subtitle, agentStatus, t) {
  const done = doneOf(list);
  const shown = visibleSteps(list, windowHeight());
  return v_flex()
    .w(320)
    .p(12)
    .gap(8)
    .rounded(10)
    .border_1()
    .border_color(t.border)
    .bg(t.popover)
    .shadow_lg()
    .text_color(t.foreground)
    .child(
      h_flex()
        .gap(8)
        .items_center()
        .child(v_flex().flex_1().min_w(0)
          .child(div().truncate().text_size(TEXT.small).text_color(t.foreground).child(title))
          .when(Boolean(subtitle), (el) => el.child(div().truncate().text_size(TEXT.caption).text_color(t.dim).child(subtitle))))
        .child(div().flex_none().text_size(TEXT.caption).text_color(t.muted).child(`${done} of ${list.length} done`)),
    )
    .child(
      div().h(3).w_full().rounded_full().bg(t.border)
        .child(div().h_full().rounded_full().bg(done === list.length ? t.done : t.working).w(Math.round((296 * done) / Math.max(1, list.length)))),
    )
    .child(
      v_flex()
        .gap(GAP)
        .when(shown.earlierDone > 0, (el) =>
          el.child(foldedRow(Icon("check", 12).text_color(t.done), moreSteps(shown.earlierDone, "done"), t)))
        .children(shown.steps.map((s) => stepRow(s, agentStatus, t)))
        .when(shown.moreTodo > 0, (el) =>
          el.child(foldedRow(mark("todo", agentStatus, t), moreSteps(shown.moreTodo, "not started"), t))),
    );
}

// The card opens beside the sidebar, never over the list: a card over the rows below kept
// itself open while the pointer crossed it (a hover card stays open on its own card) and
// took the clicks meant for those rows. It is held here rather than by a HoverCard, so it
// closes as soon as the pointer leaves the name it belongs to.
const OPEN_DELAY = 450;
// From a row's right edge to a little past the sidebar's.
const BESIDE = 22;

/** The open card, for the whole list: which row's, and the one about to open. */
export class TaskCards {
  constructor() {
    this.open = null;
    this.pending = null;
  }

  // Entering one name may be reported before leaving the last, so leaving a name only
  // cancels that name's own pending card.
  hover(id, over, cx) {
    if (over) {
      if (this.open === id || this.pending?.id === id) return;
      this.pending?.task.cancel();
      const task = cx.timer.after(OPEN_DELAY, (cx) => {
        if (this.pending?.id !== id) return;
        this.pending = null;
        this.open = id;
        cx.notify();
      });
      this.pending = { id, task };
      return;
    }
    if (this.pending?.id === id) {
      this.pending.task.cancel();
      this.pending = null;
    }
    if (this.open === id) {
      this.open = null;
      cx.notify();
    }
  }

  // A press on the name takes the person somewhere else: a click peeks at the agent or
  // goes to its pane, and a drag opens the drop map. The peek and the map open over the
  // window, and the pointer then rests on them instead of the name, but the name never
  // hears that it left. The card stayed open over the peek, with nothing to close it.
  // So a press closes the card and drops one about to open.
  dismiss(cx) {
    this.pending?.task.cancel();
    this.pending = null;
    if (this.open !== null) {
      this.open = null;
      cx.notify();
    }
  }

  /** A row's name part (its name, progress and task), which opens the card when its agent
   *  has a list. Only that part does, so the row's own buttons (place, pin, fold) and its
   *  status never open it. */
  trigger(id, part, list) {
    if (!list.length) return part;
    return part
      .id(`tasks-name-${id}`)
      .on_hover((over, cx) => this.hover(id, over, cx))
      .on_mouse_down("left", (_e, cx) => this.dismiss(cx));
  }

  /** The card's anchor: a point just past the sidebar's edge, level with the row, which
   *  must be relative. Nothing on screen until the card opens. */
  card(id, list, title, subtitle, agentStatus, t) {
    return Popup.new(`tasks-${id}`, div().size_full())
      .absolute()
      .top(-4)
      .right(-BESIDE)
      .size(0)
      .anchor("top_left")
      .when(this.open === id, (el) => el.content(card(list, title, subtitle, agentStatus, t)));
  }
}
