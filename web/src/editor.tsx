import { useEffect, useRef, useState } from "react";
import { Row, act, api, useData, useApp, Area } from "./core";
import * as monaco from "monaco-editor/editor/editor.api";
import "monaco-editor/languages/definitions/cpp/register.js";
import "monaco-editor/languages/definitions/csharp/register.js";
import "monaco-editor/languages/definitions/go/register.js";
import "monaco-editor/languages/definitions/java/register.js";
import "monaco-editor/languages/definitions/javascript/register.js";
import "monaco-editor/languages/definitions/python/register.js";
import "monaco-editor/languages/definitions/rust/register.js";
import "monaco-editor/languages/definitions/sql/register.js";
import "monaco-editor/languages/definitions/typescript/register.js";
const languageIds: Record<string, string> = {
  "C++": "cpp",
  "C#": "csharp",
  C: "c",
};
export default function Editor({
  q,
  value,
  change,
  path,
}: {
  q: Row;
  value: string;
  change: (v: string) => void;
  path: string;
}) {
  const container = useRef<HTMLDivElement>(null),
    ref = useRef<monaco.editor.IStandaloneCodeEditor>(null);
  const languages = useData<string[]>("languages");
  const callback = useRef(change);
  callback.current = change;
  const [input, set] = useState(""),
    [out, show] = useState<Row>(),
    [busy, work] = useState(false);
  const { theme } = useApp();
  useEffect(() => {
    const editor = (ref.current = monaco.editor.create(container.current!, {
      value,
      automaticLayout: true,
      language: languageIds[q.language] || q.language.toLowerCase(),
      theme: theme ? "vs-dark" : "vs",
      minimap: { enabled: false },
      tabSize: 4,
      ariaLabel: "Source code",
      fontSize: 15,
      scrollBeyondLastLine: false,
    }));
    const sub = editor.onDidChangeModelContent(() => {
      const text = editor.getValue();
      if (text.length > 30000) {
        editor.setValue(text.slice(0, 30000));
        return;
      }
      callback.current(text);
    });
    return () => {
      sub.dispose();
      editor.getModel()?.dispose();
      editor.dispose();
      ref.current = null;
    };
  }, [theme]);
  useEffect(() => {
    if (ref.current && ref.current.getValue() !== value)
      ref.current.setValue(value);
  }, [value]);
  return (
    <div className="stack">
      <strong>
        {q.language} ·{" "}
        {languages.data?.includes(q.language)
          ? "Isolated runner"
          : "Examiner review"}
      </strong>
      <div className="editor" ref={container} />
      {languages.data?.includes(q.language) && (
        <>
          <Area
            label="Custom input"
            required={false}
            maxLength={4000}
            value={input}
            onChange={(e) => set(e.target.value)}
          />
          <button
            disabled={busy || !value.trim()}
            onClick={() =>
              act(async () => {
                work(true);
                try {
                  show(
                    await api(path + "/code/" + q.id, {
                      source: value,
                      stdin: input,
                    }),
                  );
                } finally {
                  work(false);
                }
              })
            }
          >
            {busy ? "Running…" : "Run code"}
          </button>
          {out && (
            <div className="notice">
              <p>
                {out.status} · {out.seconds} s · {out.memory_kb} KB
              </p>
              <code>
                {out.output}
                {out.errors}
              </code>
            </div>
          )}
        </>
      )}
    </div>
  );
}
