import { useState } from "react";
import {
  Plus,
  Copy,
  Archive,
  Download,
  Upload,
  Eye,
  Users,
} from "lucide-react";
import Papa from "papaparse";
import {
  Row,
  api,
  go,
  useData,
  act,
  notify,
  date,
  Field,
  Area,
  Select,
  Empty,
  Modal,
  Form,
  csv,
} from "./core";
export const kinds = [
  "Single choice",
  "Multiple choice",
  "True / false",
  "Numeric",
  "Fill blank",
  "Short answer",
  "Essay",
  "Code",
  "SQL",
  "Defect report",
  "Test case",
  "Case study",
  "Scenario",
];
export const manual = kinds.slice(5);
const difficulties = ["Easy", "Medium", "Hard"];
const keys = [
  "kind",
  "prompt",
  "options",
  "correct",
  "points",
  "tolerance",
  "difficulty",
  "topic",
  "section",
  "explanation",
];
const lines = (s: string) =>
  s
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);
function Query({ set }: { set: (x: string) => void }) {
  return (
    <input
      className="search"
      placeholder="Search"
      aria-label="Search"
      onChange={(e) => set(e.target.value.toLowerCase())}
    />
  );
}
function QuestionForm({ q, done }: { q: Row; done: () => void }) {
  const [kind, set] = useState(q.kind || kinds[0]);
  const multi = kind === kinds[1],
    choice = kind === kinds[0] || multi,
    tf = kind === kinds[2];
  return (
    <Form
      button="Save question"
      submit={async (b) => {
        const options = choice ? lines(b.options) : tf ? ["True", "False"] : [];
        const correct = manual.includes(kind)
          ? []
          : multi
            ? lines(b.correct)
            : [b.correct];
        if (kind === "SQL" || kind === "Code") {
          b.language = kind === "SQL" ? "SQL" : b.language;
          try {
            b.tests = JSON.parse(b.tests || "[]");
          } catch {
            throw Error("Provide test cases as a JSON array.");
          }
        }
        await api(q.id ? "questions/" + q.id + "/revise" : "questions", {
          ...b,
          options,
          correct,
        });
        done();
      }}
    >
      <div className="grid">
        <Select
          name="kind"
          label="Question type"
          options={kinds}
          value={kind}
          onChange={(e) => set(e.target.value)}
        />
        <Field
          label="Points"
          type="number"
          step="any"
          min=".01"
          name="points"
          defaultValue={q.points || 1}
        />
      </div>
      <Area label="Question" name="prompt" defaultValue={q.prompt} />
      <div className="grid" key={kind}>
        {choice && (
          <Area
            name="options"
            label="Options, one per line"
            defaultValue={q.options?.join("\n")}
          />
        )}
        {tf ? (
          <Select
            name="correct"
            label="Correct answer"
            options={["True", "False"]}
            defaultValue={q.correct?.[0]}
          />
        ) : multi ? (
          <Area
            name="correct"
            label="Correct options, one per line"
            defaultValue={q.correct?.join("\n")}
          />
        ) : (
          !manual.includes(kind) && (
            <Field
              label="Correct answer"
              name="correct"
              defaultValue={q.correct?.[0]}
            />
          )
        )}
        {kind === "Numeric" && (
          <Field
            type="number"
            min="0"
            step="any"
            label="Tolerance"
            name="tolerance"
            defaultValue={q.tolerance || 0}
          />
        )}
      </div>
      <div className="grid">
        <Field label="Topic" name="topic" defaultValue={q.topic || "General"} />
        <Field
          label="Section"
          name="section"
          defaultValue={q.section || "General"}
        />
      </div>
      <Select
        name="difficulty"
        label="Difficulty"
        options={difficulties}
        defaultValue={q.difficulty}
      />
      {kind === "Code" && (
        <Select
          label="Allowed language"
          name="language"
          defaultValue={q.language}
          options={[
            "Python",
            "Java",
            "JavaScript",
            "TypeScript",
            "C",
            "C++",
            "C#",
            "Go",
            "Rust",
          ]}
        />
      )}
      {["Code", "SQL"].includes(kind) && (
        <Area
          name="tests"
          label="Hidden tests (up to 8). Automated suggestions require an isolated runner."
          required={false}
          defaultValue={q.tests?.length ? JSON.stringify(q.tests) : ""}
          placeholder='[{"input":"1","expected":"2"}]'
        />
      )}
      <Area
        name="explanation"
        required={false}
        label={manual.includes(kind) ? "Grading rubric" : "Answer explanation"}
        defaultValue={q.explanation}
      />
    </Form>
  );
}
export function Questions({ create }: { create: boolean }) {
  const bank = useData("questions"),
    [filter, search] = useState(""),
    [q, edit] = useState<Row | undefined>(create ? {} : undefined),
    [diff, set] = useState(""),
    [history, show] = useState(false);
  const rows = bank.data?.filter(
    (x, i, a) =>
      (history || !a.slice(0, i).some((r) => r.family === x.family)) &&
      (!diff || diff === x.difficulty) &&
      [x.prompt, x.kind, x.topic, x.section]
        .join(" ")
        .toLowerCase()
        .includes(filter),
  );
  const close = () => {
    edit(undefined);
    if (create) go("app/questions");
  };
  return (
    <>
      <div className="line">
        <div className="row">
          <Query set={search} />
          <select aria-label="Difficulty" onChange={(e) => set(e.target.value)}>
            <option value="">All difficulties</option>
            {difficulties.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
          <label>
            <input type="checkbox" onChange={(e) => show(e.target.checked)} />
            All versions
          </label>
        </div>
        <div className="row">
          <button onClick={() => edit({ import: true })}>
            <Upload />
            Import
          </button>
          <a className="btn" href="/api/v1/reports/questions.xlsx">
            Excel
          </a>
          <button onClick={() => csv(rows || [], keys, "questions")}>
            <Download />
            CSV
          </button>
          <button className="primary" onClick={() => edit({})}>
            <Plus />
            Add question
          </button>
        </div>
      </div>
      {bank.wait ||
        (!rows?.length ? (
          <Empty>
            No matching questions. Create a question or import a CSV.
          </Empty>
        ) : (
          rows.map((r) => (
            <div className="panel stack" key={r.id}>
              <div className="line">
                <span className="tag">
                  {r.kind} · v{r.version}
                </span>
                <small>
                  {r.approved ? "Approved" : "Draft"} · Used in {r.uses}{" "}
                  versions
                </small>
              </div>
              <h3>{r.prompt}</h3>
              <div className="line">
                <p>
                  {r.topic} · {r.difficulty} · {r.points} pts
                </p>
                <div className="row">
                  <button onClick={() => edit(r)}>Review & revise</button>
                  {!r.approved && (
                    <button
                      className="primary"
                      onClick={() =>
                        act(async () => {
                          if (
                            confirm("Approve this version for use in exams?")
                          ) {
                            await api("questions/" + r.id + "/approve", {});
                            bank.reload();
                          }
                        })
                      }
                    >
                      Approve
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))
        ))}
      {q && (
        <Modal
          title={
            q.import
              ? "Import CSV or Excel"
              : q.id
                ? "Review question · save as new revision"
                : "Add question"
          }
          close={close}
          wide
        >
          {q.import ? (
            <div className="stack">
              <p>
                Use these column headers. Separate options and correct
                selections with a vertical bar. Imports create unapproved
                drafts.
              </p>
              <code>{keys.join(",")}</code>
              <button onClick={() => csv([], keys, "template")}>
                Download CSV template
              </button>
              <input
                aria-label="Choose CSV"
                type="file"
                accept=".csv,.xlsx"
                onChange={(e) =>
                  act(async () => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    if (file.size > 1000000) throw Error("Maximum 1 MB");
                    if (file.name.toLowerCase().endsWith(".xlsx")) {
                      const reader = new FileReader();
                      const data = await new Promise<string>(
                        (resolve, reject) => {
                          reader.onload = () =>
                            resolve(String(reader.result).split(",")[1]);
                          reader.onerror = reject;
                          reader.readAsDataURL(file);
                        },
                      );
                      await api("questions/xlsx", { content: data });
                      close();
                      bank.reload();
                      return;
                    }
                    const r = Papa.parse<Row>(await file.text(), {
                      header: true,
                      skipEmptyLines: true,
                    });
                    if (r.errors.length) throw Error(r.errors[0].message);
                    await api(
                      "questions/import",
                      r.data.map((x) => ({
                        ...Object.fromEntries(
                          Object.entries(x).filter(([k, v]) => v !== ""),
                        ),
                        options: x.options ? x.options.split("|") : [],
                        correct: x.correct ? x.correct.split("|") : [],
                      })),
                    );
                    close();
                    bank.reload();
                  }, "Questions imported")
                }
              />
            </div>
          ) : (
            <QuestionForm
              q={q}
              done={() => {
                bank.reload();
                close();
                notify("Draft saved");
              }}
            />
          )}
        </Modal>
      )}
    </>
  );
}
function local(ts: number) {
  if (!ts) return "";
  const d = new Date(ts * 1000);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
function Builder({ item, done }: { item: Row; done: () => void }) {
  const bank = useData("questions");
  const [ids, set] = useState<string[]>(item.questions || []),
    [filter, search] = useState(""),
    [level, mode] = useState(item.level || "Basic"),
    [objects, restrict] = useState<string[]>(item.objects || []);
  const flags = {
    shuffle: "Shuffle questions",
    shuffle_options: "Shuffle options",
    partial: "Partial credit for multiple choice",
  };
  return (
    <Form
      button="Save draft"
      submit={async (d) => {
        await api(item.id ? "exams/" + item.id + "/edit" : "exams", {
          ...d,
          ...Object.fromEntries(Object.keys(flags).map((k) => [k, !!d[k]])),
          start: d.start ? new Date(d.start).getTime() / 1000 : 0,
          end: d.end ? new Date(d.end).getTime() / 1000 : 0,
          questions: ids,
          objects,
        });
        done();
      }}
    >
      <Field label="Exam title" name="title" defaultValue={item.title} />
      <Field
        label="Description"
        name="description"
        required={false}
        defaultValue={item.description}
      />
      <Area
        name="instructions"
        label="Instructions"
        required={false}
        defaultValue={item.instructions}
      />
      <div className="grid">
        {[
          ["minutes", "Duration (minutes)", 45, 1, 1440],
          ["passing", "Pass percentage", 60, 0, 100],
          ["penalty", "Penalty per wrong answer (points)", 0, 0, 1000],
          ["attempts", "Attempts allowed", 1, 1, 10],
          ["pool", "Sample size (0 for all questions)", 0, 0, 200],
          ["cooldown", "Signal cooldown (seconds)", 15, 5, 300],
          ["threshold", "Detection threshold", 0.65, 0.4, 0.99],
        ].map(([k, title, value, min, max]) => (
          <Field
            type="number"
            label={String(title)}
            key={k}
            min={min}
            max={max}
            step={
              ["threshold", "penalty", "passing"].includes(String(k))
                ? "any"
                : "1"
            }
            name={String(k)}
            defaultValue={item[k] ?? value}
          />
        ))}
        <Select
          name="level"
          label="Monitoring"
          value={level}
          onChange={(e) => mode(e.target.value)}
          options={["Basic", "Standard", "Advanced", "Ultra"]}
        />
        <Field
          type="datetime-local"
          label="Opens (local time)"
          name="start"
          defaultValue={local(item.start)}
          required={false}
        />
        <Field
          type="datetime-local"
          name="end"
          label="Hard close (local time)"
          required={false}
          defaultValue={local(item.end)}
        />
      </div>
      <Field
        label="Allowed resources"
        name="resources"
        required={false}
        defaultValue={item.resources}
      />
      <div className="row">
        {Object.entries(flags).map(([k, title]) => (
          <label key={k}>
            <input
              type="checkbox"
              name={k}
              defaultChecked={item[k] ?? k === "shuffle"}
            />
            {title}
          </label>
        ))}
      </div>
      {["Advanced", "Ultra"].includes(level) && (
        <div className="row">
          Object alerts{" "}
          {["cell phone", "book", "laptop"].map((x) => (
            <label key={x}>
              <input
                type="checkbox"
                checked={objects.includes(x)}
                onChange={(e) =>
                  restrict(
                    e.target.checked
                      ? [...objects, x]
                      : objects.filter((o) => o !== x),
                  )
                }
              />
              {x}
            </label>
          ))}
        </div>
      )}
      <div className="line">
        <strong>Approved questions · {ids.length} selected</strong>
        <Query set={search} />
      </div>
      <div className="stack picklist">
        {bank.wait ||
          bank.data
            ?.filter(
              (q) =>
                q.approved &&
                [q.prompt, q.topic].join(" ").toLowerCase().includes(filter),
            )
            .map((q) => (
              <label key={q.id}>
                <input
                  type="checkbox"
                  checked={ids.includes(q.id)}
                  onChange={(e) =>
                    set(
                      e.target.checked
                        ? [...ids, q.id]
                        : ids.filter((k) => k !== q.id),
                    )
                  }
                />
                {q.prompt} · {q.points} pts · v{q.version}
              </label>
            ))}
        {!bank.data?.some((q) => q.approved) && (
          <p>
            Approve questions in the bank to select them here. You can save an
            empty draft.
          </p>
        )}
      </div>
    </Form>
  );
}
function Assign({ exam, done }: { exam: Row; done: () => void }) {
  const members = useData("members");
  const options = (role: string): [string, string][] =>
    members.data
      ?.filter((x) => x.enabled && x.role === role)
      .map((x) => [x.id, x.name + " · " + x.email]) || [];
  return (
    members.wait || (
      <Form
        button="Assign exam"
        submit={async (b) => {
          await api("exams/" + exam.id + "/assign", {
            ...b,
            proctor: b.proctor || null,
          });
          done();
        }}
      >
        <p>
          {exam.title} · v{exam.number}
        </p>
        {!options("candidate").length && (
          <p>An administrator must invite candidates under People first.</p>
        )}
        <Select
          required
          name="candidate"
          label="Candidate"
          options={options("candidate")}
        />
        <Select
          name="proctor"
          required={exam.level === "Ultra"}
          label="Live proctor"
          options={[
            ["", exam.level === "Ultra" ? "Select a proctor" : "Unassigned"],
            ...options("proctor"),
          ]}
        />
        <Field
          type="number"
          min="0"
          max="600"
          label="Extra minutes"
          defaultValue={0}
          name="extra"
        />
      </Form>
    )
  );
}
function Preview({ exam }: { exam: Row }) {
  const bank = useData("questions"),
    versions = useData("exams/" + exam.id + "/versions");
  const [i, set] = useState(-1);
  const data =
    i === -1
      ? {
          ...exam,
          questions: exam.questions
            .map((k: string) => bank.data?.find((x) => x.id === k))
            .filter(Boolean),
        }
      : versions.data![i].data;
  return (
    <div className="stack">
      {versions.wait || (
        <Select
          label="Version history"
          value={String(i)}
          onChange={(e) => set(+e.target.value)}
          options={[
            ["-1", "Current"],
            ...versions.data!.map((x, j): [string, string] => [
              String(j),
              "Version " + x.number + " · " + date(x.created),
            ]),
          ]}
        />
      )}
      <h2>{data.title}</h2>
      <p>
        {data.minutes} min · {data.passing}% to pass · {data.level}
      </p>
      <p>{data.instructions}</p>
      {bank.wait ||
        data.questions.map((q: Row, i: number) => (
          <div className="panel stack" key={q.id}>
            <strong>
              {i + 1}. {q.prompt}
            </strong>
            {q.options.map((o: string) => (
              <span key={o}>{o}</span>
            ))}
          </div>
        ))}
    </div>
  );
}
export function Exams({ create }: { create: boolean }) {
  const exams = useData("exams"),
    [filter, search] = useState(""),
    [modal, set] = useState<Row | undefined>(
      create ? { kind: "Create exam", item: {} } : undefined,
    );
  const close = () => {
    set(undefined);
    if (create) go("app/exams");
  };
  const done = () => {
    close();
    exams.reload();
    notify("Changes saved");
  };
  const rows = exams.data?.filter((e) =>
    e.title.toLowerCase().includes(filter),
  );
  return (
    <>
      <div className="line">
        <Query set={search} />
        <button
          className="primary"
          onClick={() => set({ kind: "Create exam", item: {} })}
        >
          <Plus />
          Create exam
        </button>
      </div>
      {exams.wait ||
        (!rows?.length ? (
          <Empty>
            No matching exams. Build an exam from the question bank.
          </Empty>
        ) : (
          rows.map((e) => {
            const op = (name: string) =>
              act(async () => {
                if (
                  name === "duplicate" ||
                  confirm(
                    (name === "publish"
                      ? "Publish an immutable version of "
                      : "Stop new starts for ") +
                      e.title +
                      "?",
                  )
                ) {
                  await api("exams/" + e.id + "/" + name, {});
                  exams.reload();
                  notify("Exam updated");
                }
              });
            return (
              <article className="panel stack" key={e.id}>
                <div className="line">
                  <h2>{e.title}</h2>
                  <span className="tag">
                    {e.status} · v{e.number}
                  </span>
                </div>
                <p>
                  {e.level} · {e.minutes} min · {e.questions.length} questions ·{" "}
                  {e.attempts} attempt(s)
                </p>
                <div className="row">
                  <button onClick={() => set({ kind: "Preview", item: e })}>
                    <Eye />
                    Preview
                  </button>
                  <button onClick={() => set({ kind: "Edit draft", item: e })}>
                    {e.status === "draft" ? "Edit" : "New revision"}
                  </button>
                  <button onClick={() => op("duplicate")}>
                    <Copy />
                    Duplicate
                  </button>
                  {e.status !== "archived" && (
                    <button onClick={() => op("archive")}>
                      <Archive />
                      Archive
                    </button>
                  )}
                  {e.status === "draft" && (
                    <button className="primary" onClick={() => op("publish")}>
                      Publish
                    </button>
                  )}
                  {e.status === "published" && (
                    <button
                      className="primary"
                      onClick={() => set({ kind: "Assign exam", item: e })}
                    >
                      <Users />
                      Assign
                    </button>
                  )}
                </div>
              </article>
            );
          })
        ))}
      {modal && (
        <Modal
          title={modal.kind}
          close={close}
          wide={modal.kind !== "Assign exam"}
        >
          {modal.kind === "Assign exam" ? (
            <Assign exam={modal.item} done={done} />
          ) : modal.kind === "Preview" ? (
            <Preview exam={modal.item} />
          ) : (
            <Builder item={modal.item} done={done} />
          )}
        </Modal>
      )}
    </>
  );
}
