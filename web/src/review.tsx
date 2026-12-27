import { useState, useEffect, useRef } from "react";
import { Radio, Download, Printer, Play } from "lucide-react";
import {
  Row,
  useApp,
  useData,
  api,
  act,
  date,
  time,
  url,
  Form,
  Field,
  Area,
  Select,
  Empty,
  Modal,
  csv,
} from "./core";
import { useLive } from "./media";
import { Chat } from "./runner";
import { manual } from "./author";
function LiveFeed({ stream }: { stream: MediaStream }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    ref.current!.srcObject = stream;
  }, [stream]);
  return <video ref={ref} controls autoPlay muted playsInline />;
}
function Playback({ media, at }: { media: Row[]; at: number }) {
  const [rate, speed] = useState("1");
  return (
    <div className="stack">
      <div className="line">
        <h3>Recording · {time(at)}</h3>
        <Select
          label="Playback speed"
          value={rate}
          onChange={(e) => speed(e.target.value)}
          options={["0.5", "1", "1.5", "2"]}
        />
      </div>
      <div className="grid">
        {["camera", "screen"].map((track) => {
          const files = media
            .filter((x) => x.track === track)
            .sort((a, b) => a.offset - b.offset);
          const segment =
            files.filter((x) => x.offset <= at).at(-1) || files[0];
          if (!segment) return <p key={track}>No {track} segment</p>;
          return (
            <div key={track}>
              <small>
                {track} · starts at {time(segment.offset)}
              </small>
              <video
                key={segment.id + rate + at}
                preload="metadata"
                src={url + "media/" + segment.id}
                controls
                onLoadedMetadata={(e) => {
                  const v = e.currentTarget;
                  v.playbackRate = +rate;
                  v.currentTime = Math.max(0, at - segment.offset);
                }}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
const resolutions = [
  "False positive",
  "Technical issue",
  "Permitted activity",
  "Insufficient evidence",
  "Requires further review",
  "Confirmed violation",
];
function Inspect({
  item,
  close,
  refresh,
}: {
  item: Row;
  close: () => void;
  refresh: () => void;
}) {
  const path = "attempts/" + item.id,
    tl = useData<Row>(path + "/timeline", item.ended ? 0 : 3500),
    { me } = useApp();
  const read = me!.user.role === "auditor";
  const [action, set] = useState(""),
    [event, pick] = useState<Row>(),
    [at, seek] = useState(0),
    [stream, watch] = useState(false);
  const mobile = useLive(
    stream && !item.ended && item.level === "Ultra" ? item.id : "",
    undefined,
    true,
    true,
  );
  const live = useLive(stream && !item.ended ? item.id : "", undefined, true);
  const reload = () => {
    tl.reload();
    refresh();
  };
  return (
    <Modal wide title={item.candidate + " · " + item.title} close={close}>
      <div className="stack">
        <p>
          {item.state} · {item.level} · {item.priority} priority ·{" "}
          {item.technical} technical
        </p>
        <small>
          {item.explanation.join(" / ") || "No unresolved integrity signals"}
        </small>
        {!read && (
          <>
            <div className="row">
              {!item.ended && item.level !== "Basic" && (
                <button onClick={() => watch(!stream)}>
                  <Radio />
                  {stream ? "Stop viewing" : "View live streams"}
                </button>
              )}
              {(item.ended
                ? ["sign off"]
                : [
                    "warn",
                    item.paused ? "resume" : "pause",
                    "note",
                    "bookmark",
                    "escalate",
                    "terminate",
                  ]
              ).map((k) => (
                <button
                  key={k}
                  className={k === "terminate" ? "danger" : ""}
                  onClick={() => set(k)}
                >
                  {k}
                </button>
              ))}
            </div>
            {action && (
              <Form
                className="notice"
                button={"Confirm " + action}
                submit={async (b) => {
                  await api(path + "/action", { ...b, action });
                  set("");
                  reload();
                }}
              >
                <Area name="reason" label={"Reason for " + action} />
                <button type="button" onClick={() => set("")}>
                  Cancel
                </button>
              </Form>
            )}
          </>
        )}
        {stream && (
          <>
            <p>Live connection · {live.state}</p>
            {item.level === "Ultra" && <p>Secondary camera · {mobile.state}</p>}
            <div className="grid">
              {[...live.feeds, ...mobile.feeds].map((x) => (
                <LiveFeed stream={x} key={x.id} />
              ))}
            </div>
          </>
        )}
        {tl.wait || (
          <>
            {!read && !item.ended && (
              <Chat path={path} messages={tl.data!.messages} refresh={reload} />
            )}
            {tl.data!.media.length > 0 && (
              <>
                <Playback media={tl.data!.media} at={at} />
                <Select
                  label="Jump to segment"
                  value={String(at)}
                  onChange={(e) => seek(+e.target.value)}
                  options={tl.data!.media.map((m: Row) => [
                    String(m.offset),
                    m.track + " · " + time(m.offset),
                  ])}
                />
              </>
            )}
            <h3>Event timeline</h3>
            {event && (
              <Form
                className="notice"
                button="Save review"
                submit={async (b) => {
                  await api("events/" + event.id + "/review", b);
                  pick(undefined);
                  reload();
                }}
              >
                <strong>{event.kind}</strong>
                <Select
                  name="status"
                  label="Resolution"
                  options={resolutions.filter(
                    (x) =>
                      event.category !== "technical" ||
                      x !== "Confirmed violation",
                  )}
                />
                <Area name="comment" label="Reviewer comment" />
              </Form>
            )}
            <div className="stack timeline">
              {tl.data!.events.map((e: Row) => (
                <div className="detail" key={e.id}>
                  <div className="line">
                    <strong>
                      {e.kind} · {e.category}
                    </strong>
                    <div className="row">
                      {tl.data!.media.length ? (
                        <button onClick={() => seek(e.created - item.created)}>
                          <Play />
                          {time(e.created - item.created)}
                        </button>
                      ) : (
                        <small>{time(e.created - item.created)}</small>
                      )}
                      {!read &&
                        ["context", "review", "technical"].includes(
                          e.category,
                        ) && <button onClick={() => pick(e)}>Review</button>}
                    </div>
                  </div>
                  <p>
                    {e.message} {e.model}{" "}
                    {e.confidence != null
                      ? Math.round(e.confidence * 100) +
                        "% detection confidence"
                      : ""}
                  </p>
                  {e.reviews.map((r: Row, i: number) => (
                    <p key={i}>
                      {r.reviewer} · {r.status} · {r.comment}
                    </p>
                  ))}
                </div>
              ))}
              {!tl.data!.events.length && <p>No events yet</p>}
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
export function Supervision() {
  const { me } = useApp(),
    read = me!.user.role === "auditor";
  const monitor = useData<Row>("monitor", 5000),
    assignments = useData(read ? "audit" : "assignments", 15000);
  const [query, set] = useState(""),
    [rank, filter] = useState(""),
    [id, inspect] = useState(""),
    [verify, manualCheck] = useState<Row>();
  const items = monitor.data?.items as Row[] | undefined;
  const rows = items?.filter(
    (x) =>
      (x.title + " " + x.candidate)
        .toLowerCase()
        .includes(query.toLowerCase()) &&
      (!rank || rank === x.priority),
  );
  const selected = items?.find((x) => x.id === id);
  return (
    <>
      {!read &&
        assignments.data
          ?.filter(
            (x) =>
              ["Advanced", "Ultra"].includes(x.level) &&
              x.identity !== "verified",
          )
          .map((x) => (
            <div className="line panel" key={x.id}>
              <strong>
                {x.candidate} · {x.title}
              </strong>
              <button onClick={() => manualCheck(x)}>
                Manual identity check
              </button>
            </div>
          ))}
      {verify && (
        <Modal
          title="Manual identity check"
          close={() => manualCheck(undefined)}
        >
          <Form
            button="Confirm identity verified"
            submit={async (b) => {
              await api("assignments/" + verify.id + "/verify", b);
              manualCheck(undefined);
              assignments.reload();
            }}
          >
            <p>
              Confirm that you independently verified {verify.candidate} for{" "}
              {verify.title}. Do not enter ID numbers or sensitive details.
            </p>
            <Area label="Verification method" name="reason" />
          </Form>
        </Modal>
      )}
      <div className="row">
        <input
          aria-label="Search"
          className="search"
          placeholder="Search candidate or exam"
          onChange={(e) => set(e.target.value)}
        />
        <select
          aria-label="Review priority"
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">All priorities</option>
          {["None", "Low", "Moderate", "High", "Human review"].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </div>
      {monitor.wait ||
        (!rows?.length ? (
          <Empty>No matching sessions</Empty>
        ) : (
          <div className="grid">
            {rows.map((x) => (
              <article className="panel stack" key={x.id}>
                <div className="line">
                  <h3>{x.candidate}</h3>
                  <span className="tag">{x.state}</span>
                </div>
                <p>
                  {x.title} · {x.version.slice(0, 8)}
                </p>
                <progress
                  value={x.answered}
                  max={x.count}
                  aria-label="Answered"
                />
                <div className="line">
                  <span>
                    {x.answered}/{x.count} answered
                  </span>
                  {!x.ended && (
                    <span>
                      {time(x.deadline - (x.paused || monitor.data!.server))}
                    </span>
                  )}
                </div>
                {!x.ended && (
                  <small>
                    {monitor.data!.server - x.heartbeat > 25
                      ? "Heartbeat missing"
                      : (x.devices.latency || 0) + " ms"}{" "}
                    ·{" "}
                    {x.level === "Basic"
                      ? "Browser only"
                      : Object.keys(x.devices)
                          .filter((k) => k !== "latency")
                          .map((k) => k + (x.devices[k] ? " on" : " off"))
                          .join(" · ")}
                  </small>
                )}
                <p>
                  {x.priority} review priority · {x.technical} technical events
                </p>
                <button onClick={() => inspect(x.id)}>Inspect session</button>
              </article>
            ))}
          </div>
        ))}
      {selected && (
        <Inspect
          item={selected}
          close={() => inspect("")}
          refresh={monitor.reload}
        />
      )}
    </>
  );
}
const keys = [
  "id",
  "candidate",
  "department",
  "title",
  "created",
  "ended",
  "score",
  "total",
  "percent",
  "passed",
  "reason",
  "released",
  "signed_off",
  "feedback",
];
function Result({
  id,
  close,
  reload,
}: {
  id: string;
  close: () => void;
  reload: () => void;
}) {
  const [suggestions, put] = useState<Row>({}),
    running = useData<string[]>("languages");
  const { me } = useApp(),
    data = useData<Row>("results/" + id),
    r = data.data;
  if (!r)
    return (
      <Modal title="Result" close={close}>
        {data.wait}
      </Modal>
    );
  const edit = ["examiner", "admin"].includes(me!.user.role) && !r.released;
  const fields = r.questions.filter((q: Row) => manual.includes(q.kind));
  return (
    <Modal title={r.title} wide close={close}>
      <div className="stack">
        <div className="line">
          <h3>{r.candidate}</h3>
          <button onClick={() => window.print()}>
            <Printer />
            Print / PDF
          </button>
        </div>
        <p>
          {date(r.ended)} · {time(r.ended - r.created)} ·{" "}
          {r.released ? "Released" : "Unpublished"}
        </p>
        <h2>
          {r.score === null
            ? "Grading in progress"
            : r.score +
              " / " +
              r.total +
              " · " +
              r.percent.toFixed(1) +
              "% · " +
              (r.passed ? "Pass" : "Below pass mark")}
        </h2>
        <p>
          Integrity review ·{" "}
          {r.signed_off
            ? "Signed off"
            : r.level === "Ultra"
              ? "Pending"
              : "No sign-off recorded"}
        </p>
        <p>{r.feedback}</p>
        <div className="grid">
          {["section", "topic", "difficulty"].map((dim) => (
            <div className="stack" key={dim}>
              <strong>Marks by {dim}</strong>
              {[...new Set<string>(r.questions.map((q: Row) => q[dim]))].map(
                (label) => {
                  const items: Row[] = r.questions.filter(
                    (q: Row) => q[dim] === label,
                  );
                  return (
                    <div className="line detail" key={label}>
                      <span>{label}</span>
                      {items.some((q) => q.mark === null)
                        ? "Pending"
                        : Number(
                            items.reduce((n, q) => n + q.mark, 0).toFixed(3),
                          )}{" "}
                      / {items.reduce((n, q) => n + q.points, 0)}
                    </div>
                  );
                },
              )}
            </div>
          ))}
        </div>
        {r.released && r.passed && (
          <button
            onClick={() =>
              act(async () => {
                const out = await api("results/" + id + "/certificate");
                location.href = out.link;
              })
            }
          >
            View certificate
          </button>
        )}
        {r.questions.map((q: Row, i: number) => (
          <div className="panel stack" key={q.id}>
            <div className="line">
              <strong>
                {i + 1}. {q.prompt}
              </strong>
              <span className="tag">
                {q.mark ?? "Pending"} / {q.points}
              </span>
            </div>
            <small>
              {q.topic} · {q.section} · {q.difficulty}
            </small>
            <div className="prompt">{q.answer || "Unanswered"}</div>
            {q.correct.length > 0 && <p>Answer key · {q.correct.join(", ")}</p>}
            <p>{q.explanation}</p>
            {edit &&
              q.answer &&
              q.tests?.length > 0 &&
              running.data?.includes(q.language) && (
                <button
                  onClick={() =>
                    act(async () => {
                      const response = await api(
                        "attempts/" + id + "/code/" + q.id,
                        {},
                      );
                      put((v) => ({ ...v, [q.id]: response }));
                    })
                  }
                >
                  Evaluate test cases
                </button>
              )}
            {suggestions[q.id] && (
              <div className="notice">
                Suggested marks · {suggestions[q.id].suggested}
                {suggestions[q.id].tests.map((x: Row, j: number) => (
                  <p key={j}>
                    Test {j + 1} · {x.passed ? "Passed" : "Failed"} · {x.status}{" "}
                    · {x.seconds} s · {x.memory_kb} KB
                  </p>
                ))}
              </div>
            )}
          </div>
        ))}
        {edit && (
          <Form
            button="Save grades & feedback"
            submit={async (b) => {
              const { feedback, ...marks } = b;
              await api("attempts/" + id + "/grade", { marks, feedback });
              await data.reload();
              reload();
            }}
          >
            {fields.map((q: Row) => (
              <Field
                key={q.id}
                name={q.id}
                label={"Points · " + q.prompt}
                type="number"
                min={0}
                max={q.points}
                defaultValue={q.mark ?? ""}
                step="any"
              />
            ))}
            <Area
              name="feedback"
              label="Examiner feedback"
              required={false}
              defaultValue={r.feedback}
            />
          </Form>
        )}
        {me!.user.role === "admin" && !r.released && (
          <button
            disabled={r.score === null}
            onClick={() =>
              act(async () => {
                if (
                  confirm(
                    "Publish these marks and answer keys to the candidate?",
                  )
                ) {
                  await api("attempts/" + id + "/release", {});
                  reload();
                  close();
                }
              })
            }
          >
            Publish result
          </button>
        )}
      </div>
    </Modal>
  );
}
export function Results() {
  const x = useData("results"),
    [id, set] = useState(""),
    [q, search] = useState("");
  const rows = x.data?.filter((r) =>
    (r.candidate + " " + r.title).toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <>
      <div className="line">
        <input
          className="search"
          aria-label="Search results"
          placeholder="Search results"
          onChange={(e) => search(e.target.value)}
        />
        <a className="btn" href={url + "reports/results.xlsx"}>
          All results · Excel
        </a>
        <button onClick={() => csv(rows || [], keys, "results")}>
          <Download />
          Export CSV
        </button>
      </div>
      {x.wait ||
        (!rows?.length ? (
          <Empty>No available results</Empty>
        ) : (
          rows.map((r) => (
            <div className="panel line" key={r.id}>
              <div>
                <h3>{r.title}</h3>
                <p>
                  {r.candidate} · {date(r.ended)}
                </p>
              </div>
              <strong>
                {r.score === null ? "Needs grading" : r.score + " / " + r.total}
              </strong>
              <span className="tag">
                {r.released ? "Published" : "Unpublished"}
              </span>
              <button onClick={() => set(r.id)}>Open report</button>
            </div>
          ))
        ))}
      {id && <Result id={id} close={() => set("")} reload={x.reload} />}
    </>
  );
}
function Metrics({
  from,
  to,
  dept,
}: {
  from: string;
  to: string;
  dept: string;
}) {
  const start = from ? Date.parse(from + "T00:00") / 1000 : 0,
    end = to ? Date.parse(to + "T23:59:59.999") / 1000 : 0;
  const x = useData<Row>(
    "analytics?start=" +
      start +
      "&end=" +
      end +
      "&department=" +
      encodeURIComponent(dept),
  );
  const m = x.data;
  if (!m) return x.wait;
  const pct = (n: number | null) => (n === null ? "—" : n + "%");
  return (
    <>
      <div className="panel stack">
        <h3>Attempt activity</h3>
        <p>
          Based on start date · {m.attempts} started · {m.completed} sealed ·{" "}
          {m.alerts} signals
        </p>
        <div className="grid">
          {[
            ["Completion", m.completion],
            ["Technical interruptions", m.technical],
            ["Confirmed incidents", m.confirmed],
            ["False positives among reviewed signals", m.false_positive],
          ].map(([label, value]) => (
            <div className="line detail" key={label}>
              {label}
              <b>{pct(value)}</b>
            </div>
          ))}
        </div>
        <h3>Proctor assignments</h3>
        {m.workload.map((w: Row, i: number) => (
          <div className="line detail" key={i}>
            {w.proctor}
            <b>{w.sessions}</b>
          </div>
        ))}
        <p>
          Organization totals · {m.published} published of {m.exams} exams ·{" "}
          {m.candidates} candidates · {(m.storage / 1048576).toFixed(2)} MB of
          evidence before encryption
        </p>
      </div>
      {!!m.groups.length && (
        <div className="panel stack">
          <h3>Performance by topic and difficulty</h3>
          {m.groups.map((g: Row) => (
            <div className="line detail" key={g.group + g.title}>
              {g.title} · {g.group}
              <b>{pct(g.mean)}</b>
            </div>
          ))}
        </div>
      )}
      {!!m.questions.length && (
        <div className="panel stack">
          <div className="line">
            <h3>Question performance</h3>
            <button
              onClick={() =>
                csv(
                  m.questions,
                  ["id", "title", "count", "mean", "discrimination"],
                  "items",
                )
              }
            >
              Export items
            </button>
          </div>
          <p>
            Discrimination compares item credit with the remaining marks. It
            requires five graded responses and variation in both measures.
          </p>
          {m.questions.map((q: Row) => (
            <div className="line detail" key={q.id}>
              {q.title}
              <b>
                {q.count} graded · {pct(q.mean)} mean ·{" "}
                {q.discrimination ?? "—"} correlation
              </b>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
export function Analytics() {
  const x = useData("results"),
    [from, start] = useState(""),
    [to, end] = useState(""),
    [dept, change] = useState("");
  const rows =
    x.data?.filter(
      (r) =>
        (!from || r.ended >= Date.parse(from + "T00:00") / 1000) &&
        (!to || r.ended <= Date.parse(to + "T23:59:59.999") / 1000) &&
        (!dept || r.department === dept),
    ) || [];
  const graded = rows.filter((r) => r.percent != null);
  const mean = (a: Row[], fn: (r: Row) => number) =>
    a.length ? a.reduce((n, r) => n + fn(r), 0) / a.length : 0;
  return (
    <>
      <div className="line">
        <div className="row">
          <Field
            label="From"
            type="date"
            onChange={(e) => start(e.target.value)}
          />
          <Field label="To" type="date" onChange={(e) => end(e.target.value)} />
          <Select
            label="Department"
            onChange={(e) => change(e.target.value)}
            options={[
              ["", "All"],
              ...new Set(x.data?.map((r) => r.department).filter(Boolean)),
            ]}
          />
        </div>
        <button onClick={() => csv(rows, keys, "performance")}>
          Download CSV
        </button>
      </div>
      {x.wait || (
        <>
          <div className="grid four">
            {[
              ["Submissions", rows.length],
              [
                "Pass rate",
                graded.length
                  ? Math.round(mean(graded, (r) => Number(r.passed)) * 100) +
                    "%"
                  : "—",
              ],
              [
                "Mean score",
                graded.length
                  ? mean(graded, (r) => r.percent).toFixed(1) + "%"
                  : "—",
              ],
              [
                "Mean duration",
                rows.length
                  ? time(mean(rows, (r) => r.ended - r.created))
                  : "—",
              ],
            ].map(([k, v]) => (
              <div key={k} className="stat panel">
                {k}
                <b>{v}</b>
              </div>
            ))}
          </div>
          <div className="panel stack">
            <h3>Mean score by exam</h3>
            {Array.from(new Set(graded.map((r) => r.title))).map((t) => {
              const value = mean(
                graded.filter((r) => r.title === t),
                (r) => r.percent,
              );
              return (
                <label key={t}>
                  {t} · {value.toFixed(1)}%<progress max="100" value={value} />
                </label>
              );
            })}
            {!graded.length && (
              <Empty>No graded attempts for this period</Empty>
            )}
          </div>
          <Metrics from={from} to={to} dept={dept} />
        </>
      )}
    </>
  );
}
