// The edition's row at the start of the Experimental section: the own Quick Access tab while this
// copy holds it, whose change asks whether to restart the client, when the tab comes or goes.
import type { Logger } from "@deck-shelves/core";
import type { PlaceRows, Presentation, Reading } from "@deck-shelves/core/presentation";
import { ShToggleRow } from "@shelveslabs/ui";
import { createElement, type ReactNode, useMemo } from "react";
import { guarded, memberOf, methodOf } from "../ports/shape";
import { closerOf, isComponent } from "./modal";
import { useReading } from "./reading";
import type { PlaceTexts } from "./texts";

type Doc = Readonly<Record<string, unknown>>;

/** Asks whether to restart the client once the tab's option changed; `saved` settles with the save.
 *  `confirm` is the screen's own question, where the screen gives one. */
export type AskRestart = (
  on: boolean,
  saved: Promise<unknown>,
  confirm?: PlaceRows["confirm"],
) => void;

export interface ExperimentalProps {
  readonly facade: Presentation;
  readonly rows: PlaceRows;
  readonly texts: PlaceTexts;
  readonly askRestart: AskRestart;
}

const tabHeld = (facade: Presentation): Reading<boolean> => ({
  current: () => facade.copies.holds("ownTab"),
  subscribe: (listener) => facade.copies.subscribe(listener),
});

function OwnTab(p: ExperimentalProps): ReactNode {
  const t = useReading(p.texts);
  const doc: Doc = useReading(p.facade.document) ?? {};
  const held = useReading(useMemo(() => tabHeld(p.facade), [p.facade]));
  if (!held) return null;
  const change = (on: boolean) =>
    p.askRestart(on, p.facade.preferences.set("ownQamTabEnabled", on), p.rows.confirm);
  return p.rows.row(
    "ownQamTabEnabled",
    <ShToggleRow
      label={t("own_qam_tab_enabled")}
      checked={doc.ownQamTabEnabled === true}
      onChange={change}
    />,
  );
}

export function Experimental(p: ExperimentalProps) {
  return <OwnTab {...p} />;
}

const BODY = { fontSize: 13, lineHeight: 1.5 };

// The menu button confirms too, as on every confirmation of the plugin's.
function bodyOf(library: unknown, text: string, confirm: () => void, okText: string) {
  const words = createElement("div", { style: BODY }, text);
  const Focusable = memberOf(library, "Focusable");
  if (!isComponent<Record<string, unknown>>(Focusable)) return words;
  return createElement(Focusable, { onMenuButton: confirm, onMenuActionDescription: okText }, words);
}

export interface PromptReach {
  /** The loader's UI library: its modal helper, its confirmation and its focus target, for a
   *  screen that asks no question of its own. */
  readonly library: unknown;
  /** The client's scripting object, which restarts it. */
  readonly steam: () => unknown;
  readonly texts: PlaceTexts;
  readonly log: Logger;
}

interface Question {
  readonly title: string;
  readonly body: string;
  readonly ok: string;
  readonly later: string;
  readonly restart: () => void;
}

const restartClient = (o: PromptReach) =>
  guarded(o.log, "the client did not restart", () =>
    methodOf(memberOf(o.steam(), "User"), "StartRestart")?.(false),
  );

// The loader's own confirmation; without its modal helper the change is only saved.
function lentPrompt(o: PromptReach, q: Question): void {
  const show = methodOf(o.library, "showModal");
  const Confirm = memberOf(o.library, "ConfirmModal");
  if (!show || !isComponent<Record<string, unknown>>(Confirm)) {
    o.log.warn("no confirmation shows; the option was only saved");
    return;
  }
  const close = () => closerOf(handle)?.();
  const restart = () => {
    close();
    q.restart();
  };
  const props = {
    strTitle: q.title,
    strOKButtonText: q.ok,
    strCancelButtonText: q.later,
    onOK: restart,
    onCancel: close,
  };
  const handle = guarded(o.log, "the restart prompt did not show", () =>
    show(createElement(Confirm, props, bodyOf(o.library, q.body, restart, q.ok))),
  );
}

/** The prompt as the screen asks its own questions, else through the loader's confirmation.
 *  "Restart now" waits for the save, or the restart would drop it. */
export function restartPrompt(o: PromptReach): AskRestart {
  return (on, saved, confirm) => {
    const t = o.texts.current();
    const q: Question = {
      title: t("own_qam_tab_restart_title"),
      body: t(on ? "own_qam_tab_restart_body" : "own_qam_tab_restart_body_off"),
      ok: t("own_qam_tab_restart_now"),
      later: t("own_qam_tab_restart_later"),
      restart: () => void saved.catch(() => undefined).then(() => restartClient(o)),
    };
    if (!confirm) {
      lentPrompt(o, q);
      return;
    }
    confirm({
      title: q.title,
      description: q.body,
      confirmLabel: q.ok,
      cancelLabel: q.later,
      confirmHint: q.ok,
      onConfirm: q.restart,
    });
  };
}
