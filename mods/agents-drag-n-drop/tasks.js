// Task lists on the agents list. An agent's steps live in its terminal's labels, where the
// `hc-task` command keeps them: task.1 = "done|Write the migration", task.2 = "doing|Add
// tests". A row whose agent has a list shows its progress ("1/2"), and resting the pointer
// on the row opens the list in a card. A row without one is drawn as before.

import { div } from "gpui-kit";
import { h_flex, v_flex, HoverCard } from "gpui-base";
import { TEXT, Icon } from "./ui.js";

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

/** The card: whose list, how far along, then each step. A hover card draws nothing around
 *  its content, so the card brings its own surface, as the sort menu's does (ui.js Menu). */
function card(list, title, subtitle, agentStatus, t) {
  const done = doneOf(list);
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
      v_flex().gap(5).children(list.map((s) =>
        h_flex()
          .gap(8)
          .items_start()
          .child(div().pt(2).flex_none().child(mark(s.status, agentStatus, t)))
          .child(div().flex_1().min_w(0).text_size(TEXT.small)
            .text_color(s.status === "done" ? t.dim : s.status === "doing" ? t.foreground : t.muted)
            .child(s.text)),
      )),
    );
}

/** A row's name part (its name, progress and task) in a hover card holding its agent's
 *  list; the part itself when there's no list. Only that part opens the card, so the row's
 *  own buttons (place, pin, fold) and its status never do.
 *  A HoverCard takes no size of its own (flex_1 on it does nothing), so in a row it shrinks
 *  to its text and the status no longer reaches the right edge. A column stretches its
 *  children across its width, so the card sits in one that takes the part's place. */
export function withTasks(id, part, list, title, subtitle, agentStatus, t) {
  if (!list.length) return part;
  return v_flex()
    .flex_1()
    .min_w(0)
    .child(
      HoverCard.new(`tasks-${id}`)
        .open_delay(450)
        .close_delay(250)
        .anchor("top_left")
        .trigger(part)
        .content(card(list, title, subtitle, agentStatus, t)),
    );
}
