import type { AutomergeUrl, Doc, DocHandle } from "@automerge/automerge-repo";
import type { Tenfold } from "./index.tsx";
import type { PatchworkViewElement } from "@inkandswitch/patchwork-elements";
import {
  makeDocumentProjection,
  useDocument,
} from "@automerge/automerge-repo-solid-primitives";
import createTenfold, { type CreateTenfoldOptions } from "./tenfold/tenfold.ts";
import { createMutable, createStore, produce } from "solid-js/store";
import {
  createEffect,
  createSignal,
  mapArray,
  on,
  onCleanup,
  onMount,
  Suspense,
} from "solid-js";
import font from "./font.txt?raw";
import { addLoopBudgetInstrumentation } from "./instrumenter.ts";
import type { FolderDoc } from "@inkandswitch/patchwork-filesystem";
import { makePersisted } from "@solid-primitives/storage";
import { TenfoldTextEditor } from "./codemirror/editor.tsx";

function createCode(code: string) {
  const instrumented = addLoopBudgetInstrumentation(code);
  const fn = new Function(
    "ctx",
    "params",
    `with (Math) {with (ctx) {${instrumented}
}}`
  ) as unknown as CreateTenfoldOptions["letters"][number];
  return fn;
}

function makeName(idx: number, suffix = "js") {
  return (idx + "").padStart(2, "0") + "." + suffix;
}

type TextFile = { content: string };

export default function TenfoldExperience(props: {
  handle: DocHandle<Tenfold>;
  element: PatchworkViewElement;
}) {
  const tenfold = makeDocumentProjection(props.handle) as Doc<Tenfold>;

  createEffect(() => {
    if (!tenfold.tenfolder) {
      props.handle.change((doc) => {
        doc.tenfolder =
          "automerge:2c4E6m5u6rPWkeDxA6i1YWrAjTzD" as AutomergeUrl;
      });
    }
  });

  const [tenfolder] = useDocument<FolderDoc>(
    () => tenfold.tenfolder,
    props.element
  );

  const [lettersFolder] = useDocument<FolderDoc>(
    () => tenfolder()?.docs.find((doc) => doc.name == "letters")?.url,
    props.element
  );

  const [patchesFolder] = useDocument<FolderDoc>(
    () => tenfolder()?.docs.find((doc) => doc.name == "patches")?.url,
    props.element
  );

  const patchesFolders = mapArray(
    () =>
      lettersFolder()?.docs.toSorted((a, b) =>
        // compare in canadian
        a.name.localeCompare(b.name, "en-CA")
      ),
    (l) => l.name
  );

  const lettersFolders = mapArray(
    () =>
      lettersFolder()?.docs.toSorted((a, b) =>
        // compare in canadian
        a.name.localeCompare(b.name, "en-CA")
      ),
    (l) => l.name
  );

  const word = mapArray(lettersFolders, (name) => name[1]);

  const letterCounts = createMutable<number[]>([]);
  const letterFolderHandles = createMutable<DocHandle<FolderDoc>[]>([]);
  const letterCodeHandles = createMutable<DocHandle<TextFile>[]>([]);

  const [letterFns, updateLetterFns] = createStore<
    CreateTenfoldOptions["letters"]
  >(Array.from(Array(9)));

  function setLetter(idx: number, code: ReturnType<typeof createCode>) {
    updateLetterFns(produce((letters) => (letters[idx] = code)));
  }

  createEffect(() => {
    for (const [i, folderName] of Object.entries(lettersFolders())) {
      const letterIndex = +i;
      createEffect(() => {
        delete letterCodeHandles[letterIndex];
        const letterUrl = lettersFolder()?.docs.find(
          (doc) => doc.name == folderName
        )?.url;
        const [letterFolder, patchFolderHandle] = useDocument<FolderDoc>(
          letterUrl,
          props.element
        );
        letterCounts[letterIndex] =
          letterFolder()?.docs.filter((doc) => doc.name.endsWith(".js"))
            .length ?? -1;
        letterFolderHandles[letterIndex] = patchFolderHandle()!;
        const codeUrl = () =>
          letterFolder()?.docs.find(
            (doc) => doc.name == makeName(tenfold.states[letterIndex].i)
          )?.url;
        const [codeDoc, codeDocHandle] = useDocument<TextFile>(
          codeUrl,
          props.element
        );
        letterCodeHandles[letterIndex] = codeDocHandle()!;
        createEffect((prev: string | undefined) => {
          const content = codeDoc()?.content;
          if (content == undefined) {
            setLetter(letterIndex, () => {});
            return;
          }

          if (!prev || prev != content) {
            try {
              setLetter(+letterIndex, createCode(content));
            } catch (cause) {
              console.error(
                `error in ${lettersFolders()[+letterIndex].slice(1)?.toUpperCase()}${(tenfold.states[+letterIndex].i + "").padStart(2, "0")}`,
                cause
              );
              updateLetterFns(
                produce(
                  (letters) =>
                    (letters[+letterIndex] = () => {
                      throw new SyntaxError(
                        cause instanceof Error ? cause.message : `${cause}`,
                        { cause }
                      );
                    })
                )
              );
            }
          }
          return content;
        });
      });
    }
  });

  const patchCounts = createMutable<number[]>([]);
  const patchFolderHandles = createMutable<DocHandle<FolderDoc>[]>([]);
  const patchCodeHandles = createMutable<DocHandle<TextFile>[]>([]);
  const patchCodes = createMutable<string[]>([]);

  createEffect(() => {
    for (const [i, folderName] of Object.entries(patchesFolders())) {
      const patchIndex = +i;
      createEffect(() => {
        delete patchCodeHandles[patchIndex];
        const patchUrl = patchesFolder()?.docs.find(
          (doc) => doc.name == folderName
        )?.url;
        const [patchFolder, patchFolderHandle] = useDocument<FolderDoc>(
          patchUrl,
          props.element
        );
        patchCounts[patchIndex] =
          patchFolder()?.docs.filter((doc) => doc.name.endsWith(".as"))
            .length ?? -1;
        patchFolderHandles[patchIndex] = patchFolderHandle()!;
        const codeUrl = () =>
          patchFolder()?.docs.find(
            (doc) => doc.name == makeName(tenfold.states[patchIndex].p, "as")
          )?.url;
        const [codeDoc, codeDocHandle] = useDocument<TextFile>(
          codeUrl,
          props.element
        );
        patchCodeHandles[patchIndex] = codeDocHandle()!;
        patchCodes[patchIndex] = codeDoc()?.content || "";
      });
    }
  });

  const [editing, setEditing] = makePersisted(createSignal<number>(0), {
    name: `${props.handle.url}#editing`,
  });
  const [canvas, setCanvas] = createSignal<HTMLCanvasElement>();

  const tenfoldOptions = {
    letters: letterFns,
    patches: patchCodes,
    get letterCounts() {
      return letterCounts;
    },
    get patchCounts() {
      return patchCounts;
    },
    get currentlyEditingIndex() {
      return editing();
    },
    font,
    get states() {
      return tenfold.states ?? [];
    },
    get container() {
      return canvas()!;
    },
    edit: setEditing,
    set(i, field, value) {
      props.handle.change((doc) => (doc.states[i][field] = value));
    },
    get word() {
      return word().join("").toUpperCase();
    },
  } satisfies CreateTenfoldOptions;

  createEffect(
    on(word, (word) => {
      if (word && word.length) {
        onCleanup(createTenfold(tenfoldOptions));
      }
    })
  );

  onMount(() => {
    canvas()!.addEventListener("tenfold:edit", (event) => {
      setEditing((event as CustomEvent<number>).detail || 0);
    });
  });

  const letterEditingHandle = () => letterCodeHandles[editing()];
  const patchEditingHandle = () => patchCodeHandles[editing()];

  const letterTypescriptPath = () =>
    `/letters/${lettersFolders()[editing()]}/${tenfold.states[editing()].i}.js`;

  async function forkLetter() {
    const idx = editing();
    const hdl = letterFolderHandles[idx];
    const len = letterCounts[idx];
    const name = (len + "").padStart(2, "0") + ".js";

    const newDoc = await props.element.repo.create2({
      "@patchwork": { type: "file" },
      mimeType: "application/javascript",
      extension: "js",
      metadata: { permissions: 420 },
      content: letterCodeHandles[idx].doc().content ?? "",
      name,
    });

    hdl.change((folder) => {
      folder.docs.push({
        type: "file",
        url: newDoc.url,
        name,
      });
    });

    props.handle.change((doc) => (doc.states[idx].i = len));
  }

  async function forkPatch() {
    const idx = editing();
    const hdl = patchFolderHandles[idx];
    const len = patchCounts[idx];
    const name = (len + "").padStart(2, "0") + ".as";

    const newDoc = await props.element.repo.create2({
      "@patchwork": { type: "file" },
      mimeType: "text/plain",
      extension: "as",
      metadata: { permissions: 420 },
      content: patchCodeHandles[idx].doc().content ?? "",
      name,
    });

    hdl.change((folder) => {
      folder.docs.push({
        type: "file",
        url: newDoc.url,
        name,
      });
    });

    props.handle.change((doc) => (doc.states[idx].i = len));
  }

  createEffect(() => {
    if (isNaN(tenfold.states[editing()].i)) {
      props.handle.change((t) => {
        t.states[editing()].i = 0;
      });
    }
  });

  createEffect(
    () =>
      isNaN(tenfold.states[editing()].p) &&
      props.handle.change((t) => (t.states[editing()].p = 0))
  );

  return (
    <Suspense>
      <article class="tenfold" ref={setCanvas}>
        <canvas />
        <aside>
          <div>
            <button onClick={() => forkPatch()}>F</button>
            <TenfoldTextEditor handle={patchEditingHandle()} lang="msynth" />
          </div>
          <div>
            <button onClick={() => forkLetter()}>F</button>
            <TenfoldTextEditor
              handle={letterEditingHandle()}
              typescriptPath={letterTypescriptPath()}
              lang="javascript"
            />
          </div>
        </aside>
      </article>
    </Suspense>
  );
}
