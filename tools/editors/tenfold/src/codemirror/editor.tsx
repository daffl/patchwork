import type { DocHandle } from "@automerge/automerge-repo";
import { CodeMirror } from "@grjte/codemirror-base/component";
import { createEffect, createSignal, on, Show, Suspense } from "solid-js";
import { javascript } from "@codemirror/lang-javascript";
import { noirTheme } from "./theme.ts";
import {
  defaultKeymap,
  indentWithTab,
  history,
  historyKeymap,
} from "@codemirror/commands";
import { drawSelection, EditorView, keymap } from "@codemirror/view";
import { type WorkerShape } from "@valtown/codemirror-ts/worker";
import * as Comlink from "comlink";
import {
  tsFacet,
  tsAutocomplete,
  tsGoto,
  tsHover,
  tsLinterWorker,
  tsSync,
  tsTwoslash,
} from "@valtown/codemirror-ts";
import {
  autocompletion,
  completionKeymap,
  completionStatus,
} from "@codemirror/autocomplete";
import { vim } from "@replit/codemirror-vim";
import { bracketMatching, indentOnInput } from "@codemirror/language";
import { Compartment, EditorState } from "@codemirror/state";
import { search, searchKeymap } from "@codemirror/search";

const innerWorker = new Worker(
  new URL("./codemirror/worker.ts", import.meta.url),
  { type: "module" }
);
const worker = Comlink.wrap<WorkerShape>(innerWorker);
await worker.initialize();

export type TextFile = { content: string };

export function TenfoldTextEditor(props: {
  handle: DocHandle<TextFile> | undefined;
  typescriptPath?: string;
  lang: "javascript" | "msynth";
}) {
  const tsFacetCompartment = new Compartment();

  createEffect(() => {
    tsFacetCompartment.reconfigure(
      tsFacet.of({
        worker,
        path: props.typescriptPath!,
      })
    );
  });

  const historyCompartment = new Compartment();
  const [withVim, setWithVim] = createSignal(false);

  return (
    <Suspense>
      <Show when={props.handle}>
        <CodeMirror
          handle={props.handle}
          path={["content"]}
          withView={(view: EditorView) => {
            createEffect(
              on(
                () => props.handle,
                () => {
                  view.dispatch({
                    effects: historyCompartment.reconfigure([]),
                  });
                  setTimeout(() => {
                    view.dispatch({
                      effects: historyCompartment.reconfigure(history()),
                    });
                  }, 1000);
                }
              )
            );
          }}
          extensions={[
            drawSelection(),
            withVim() ? vim({ status: true }) : [],
            EditorState.allowMultipleSelections.of(true),
            EditorView.clickAddsSelectionRange.of((event) => event.altKey),
            keymap.of([
              indentWithTab,
              {
                preventDefault: true,
                mac: "m-s",
                key: "c-s",
                run() {
                  return true;
                },
              },
              {
                preventDefault: true,
                key: "m-c-v",
                run() {
                  setWithVim((prev) => !prev);
                  return true;
                },
              },
              ...defaultKeymap,
              ...historyKeymap,
              ...completionKeymap,
              ...searchKeymap,
            ]),
            bracketMatching({}),
            historyCompartment.of([history()]),
            indentOnInput(),
            search({ caseSensitive: false, regexp: true }),
            EditorView.lineWrapping,
            EditorState.transactionFilter.of((tr) => {
              const start = completionStatus(tr.startState);
              const after = completionStatus(tr.state);

              if (
                !tr.reconfigured &&
                tr.changes.empty &&
                !tr.effects.length &&
                start == "active" &&
                !after &&
                !tr.scrollIntoView &&
                tr.startState.selection == tr.newSelection &&
                tr.selection == tr.startState.selection
              ) {
                return [];
              }

              return tr;
            }),
            noirTheme,
            props.lang == "javascript"
              ? [
                  javascript(),
                  tsFacetCompartment.of(
                    tsFacet.of({ worker, path: props.typescriptPath })
                  ),
                  autocompletion({
                    override: [tsAutocomplete()],
                    closeOnBlur: false,
                  }),
                  tsSync(),
                  tsGoto(),
                  tsHover(),
                  tsTwoslash(),
                  tsLinterWorker(),
                ]
              : [],
          ]}
        />
      </Show>
    </Suspense>
  );
}
