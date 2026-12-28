import React, { useState, useEffect, useRef } from "react";
import {
  ArrowRight,
  Clock3,
  Flag,
  ShieldCheck,
  Send,
  Wifi,
  WifiOff,
  HelpCircle,
} from "lucide-react";
import {
  Row,
  api,
  useData,
  act,
  notify,
  Failure,
  go,
  useApp,
  Field,
  Form,
  Area,
  Modal,
  Empty,
  date,
  time,
  Theme,
} from "./core";
import { Pair } from "./companion";
import { Checker } from "./public";
import {
  Devices,
  Feed,
  analyze,
  camera,
  screen,
  calibrate,
  status,
  stop,
  useLive,
  record,
} from "./media";

let transferred: Devices = {};
const DESKTOP_DOWNLOADS =
  "https://github.com/rishab612/examsentinel-ai/releases/latest";
function Setup({
  p,
  close,
  resume,
  existing,
}: {
  p: Row;
  close: () => void;
  resume?: (d: Devices) => void;
  existing?: Devices;
}) {
  const { me } = useApp();
  const devices = useRef<Devices>({}),
    active = useRef(true);
  const [agree, consent] = useState(false),
    [checked, check] = useState(false),
    [quality, result] = useState<Row>(),
    [shared, share] = useState(
      () => !!existing?.screen && status({ screen: existing.screen }).screen,
    ),
    [busy, work] = useState(false);
  const media = p.level !== "Basic",
    advanced = ["Advanced", "Ultra"].includes(p.level);
  const retention = me!.org.retention;
  const desktopRequired = !!me!.org.desktop_required;
  const desktopReady =
    !desktopRequired ||
    !!(window as any).examSentinelDesktop?.isDesktopClient;
  const cleanup = () => {
    if (
      devices.current.camera && devices.current.camera !== existing?.camera
    )
      stop({ camera: devices.current.camera });
    if (devices.current.screen && devices.current.screen !== existing?.screen)
      stop({ screen: devices.current.screen });
    devices.current = {};
  };
  useEffect(
    () => () => {
      active.current = false;
      cleanup();
    },
    [],
  );
  const allowed =
    checked &&
    agree &&
    desktopReady &&
    (!media || (quality?.ok && shared));
  async function test() {
    work(true);
    try {
      result(undefined);
      const old = existing?.camera;
      const oldStatus = old ? status({ camera: old }) : undefined;
      const stream =
        old && oldStatus?.camera && oldStatus.microphone
          ? old
          : await (async () => {
              if (old) stop({ camera: old });
              stop({ camera: devices.current.camera });
              return camera();
            })();
      if (!active.current) {
        stop({ camera: stream });
        return;
      }
      devices.current.camera = stream;
      result({ ok: false, detail: "Checking image and audio…" });
      result(await calibrate(stream, p.threshold));
    } finally {
      work(false);
    }
  }
  async function start() {
    const d = devices.current;
    if (media && !Object.values(status(d)).every(Boolean))
      throw Error("Reconnect your devices first.");
    const connection = await api("health");
    if (!connection.server) throw Error("Check your connection.");
    if (resume) {
      devices.current = {};
      resume(d);
      return;
    }
    const t = await api("assignments/" + p.id + "/start", {
      ready: true,
      consent: agree,
      retention,
      level: p.level,
      desktop: !!(window as any).examSentinelDesktop?.isDesktopClient,
      ...status(d),
    });
    if (!active.current) {
      stop(d);
      return;
    }
    transferred = d;
    devices.current = {};
    go("attempt/" + t.id);
  }
  return (
    <Modal
      title={resume ? "Restore monitoring" : "Before you start"}
      close={close}
      wide
    >
      <div className="stack">
        <h3>{p.title}</h3>
        <p>
          {p.instructions ||
            "Complete your answers independently. Do not switch tabs or copy exam content."}
        </p>
        <p>Allowed resources · {p.resources || "None specified"}</p>
        <div className="notice">
          <strong>{p.level} monitoring</strong>
          <p>
            We log browser focus, visibility, fullscreen changes, clipboard
            actions without their contents, and connection interruptions for
            exam review.{" "}
            {media &&
              "This exam also requires webcam, microphone and entire-screen sharing. Authorized supervisors may watch live. Close private content before sharing. Face presence, head position and noise checks run locally. "}
            {advanced &&
              "Camera, audio and screen recordings are retained for " +
                (p.retention || retention) +
                " days. Object checks cover " +
                (p.objects.join(", ") || "no selected objects") +
                ". "}
            {p.level === "Ultra" && "A human review is required. "}Signals never
              decide your grade. {me!.org.practice ? "This practice copy does not use the webcam, microphone or screen sharing." : "Contact support for alternatives."}
          </p>
        </div>
        {desktopRequired && !desktopReady && (
          <div role="alert" className="notice">
            This exam must be opened in the ExamSentinel desktop app. Download
            the Windows or macOS installer, install and launch it, then open
            the exam there. <a href={DESKTOP_DOWNLOADS} target="_blank" rel="noreferrer">Download the desktop app</a>
          </div>
        )}
        <label>
          <input
            type="checkbox"
            checked={agree}
            onChange={(e) => {
              consent(e.target.checked);
              if (!e.target.checked) {
                cleanup();
                result(undefined);
                share(false);
              }
            }}
          />
          I consent to this monitoring for exam review.
        </label>
        <details>
          <summary>System compatibility</summary>
          <Checker />
        </details>
        {media && agree && (
          <>
            <div className="row">
              <button disabled={busy} onClick={() => act(test)}>
                Check camera & microphone
              </button>
              <button
                onClick={() =>
                  act(async () => {
                    stop({
                      screen: devices.current.screen || existing?.screen,
                    });
                    const s = await screen();
                    if (!active.current) {
                      stop({ screen: s });
                      return;
                    }
                    devices.current.screen = s;
                    s.getVideoTracks()[0].onended = () => share(false);
                    share(true);
                  })
                }
              >
                {shared ? "Screen connected" : "Share entire screen"}
              </button>
            </div>
            <p>
              Center your face in even lighting. Speak briefly while checking.
            </p>
            {quality && (
              <div className="grid">
                <Feed stream={devices.current.camera!} />
                <p>{quality.detail}</p>
              </div>
            )}
          </>
        )}
        <label>
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => check(e.target.checked)}
          />
          I have read the rules, checked my system and am ready.
        </label>
        <div className="line">
          <button
            onClick={() => {
              close();
              if (!me!.org.practice) go("app/support");
            }}
          >
            {me!.org.practice ? "Back" : "Support & accommodations"}
          </button>
          <button
            className="primary"
            disabled={!allowed || busy}
            onClick={() =>
              act(async () => {
                work(true);
                try {
                  await start();
                } finally {
                  work(false);
                }
              })
            }
          >
            {resume ? "Resume monitoring" : "Start examination"} <ArrowRight />
          </button>
        </div>
      </div>
    </Modal>
  );
}
export function Assignments() {
  const { me } = useApp();
  const list = useData("assignments", 20000),
    [p, set] = useState<Row>();
  return (
    <>
      {list.wait ||
        (!list.data?.length ? (
          <Empty>No exams assigned yet</Empty>
        ) : (
          list.data.map((x) => {
            const active = x.history.find((t: Row) => !t.ended);
            const manual =
              ["Advanced", "Ultra"].includes(x.level) &&
              x.identity !== "verified";
            return (
              <article className="panel stack" key={x.id}>
                <div className="line">
                  <h2>{x.title}</h2>
                  <span className="tag">
                    {x.level} · v{x.number}
                  </span>
                </div>
                <p>{x.description}</p>
                <strong>
                  {x.count} questions · {x.minutes + x.extra} minutes ·{" "}
                  {x.passing}% {me!.org.practice ? "practice target" : "to pass"}
                </strong>
                <p>
                  {x.start ? "Opens " + date(x.start) : "Open start"} ·{" "}
                  {x.end ? "Closes " + date(x.end) : me!.org.practice ? "Temporary session" : "No closing date"} ·{" "}
                  {x.history.length} of {x.attempts} attempts used
                </p>
                {active ? (
                  <a className="btn primary" href={"#/attempt/" + active.id}>
                    Resume exam
                  </a>
                ) : manual ? (
                  <p>
                    Awaiting manual identity verification. Contact your proctor
                    or administrator.
                  </p>
                ) : (
                  !x.archived &&
                  x.history.length < x.attempts && (
                    <button className="primary" onClick={() => set(x)}>
                      Review instructions
                    </button>
                  )
                )}
                {x.history
                  .filter((t: Row) => t.ended)
                  .map((t: Row) => (
                    <div className="line detail" key={t.id}>
                      <small>
                        Receipt {t.id} · {date(t.ended)}
                      </small>
                      {me!.org.practice ? (
                        <a href={"#/practice-review/"+t.id}>Review your answers</a>
                      ) : t.released ? (
                        <a href="#/app/results">View results</a>
                      ) : (
                        "Awaiting release"
                      )}
                    </div>
                  ))}
              </article>
            );
          })
        ))}
      {p && <Setup p={p} close={() => set(undefined)} />}
    </>
  );
}
export function Chat({
  path,
  messages,
  refresh,
}: {
  path: string;
  messages: Row[];
  refresh: (m: Row[]) => void;
}) {
  const { me } = useApp(),
    [text, set] = useState("");
  return (
    <div className="stack">
      <h3>Private chat</h3>
      <div className="chat">
        {messages.slice(-12).map((x) => (
          <div key={x.id}>
            <small>
              {x.author === me!.user.id
                ? "You"
                : x.kind === "message"
                  ? "Session"
                  : x.kind}{" "}
              · {new Date(x.created * 1000).toLocaleTimeString()}
            </small>
            <p>{x.message}</p>
          </div>
        ))}
      </div>
      <form
        className="chatbar"
        onSubmit={(e) => {
          e.preventDefault();
          act(async () => {
            refresh(await api(path + "/messages", { message: text }));
            set("");
          });
        }}
      >
        <input
          required
          value={text}
          placeholder="Message"
          aria-label="Message"
          onChange={(e) => set(e.target.value)}
        />
        <button aria-label="Send message">
          <Send />
        </button>
      </form>
    </div>
  );
}
const Editor = React.lazy(() => import("./editor"));
function Answer({
  q,
  value,
  change,
  path,
}: {
  q: Row;
  value: string;
  change: (x: string) => void;
  path: string;
}) {
  const [plain, set] = useState(false);
  if (["Code", "SQL"].includes(q.kind) && !plain)
    return (
      <>
        <button onClick={() => set(true)}>Use plain text editor</button>
        <React.Suspense fallback={<p>Loading editor…</p>}>
          <Editor q={q} value={value} change={change} path={path} />
        </React.Suspense>
      </>
    );
  if (q.options.length) {
    const multiple = q.kind === "Multiple choice";
    const checked: string[] = multiple ? JSON.parse(value || "[]") : [value];
    return (
      <div className="stack">
        {q.options.map((o: string) => (
          <label
            className={"answer " + (checked.includes(o) ? "chosen" : "")}
            key={o}
          >
            <input
              type={multiple ? "checkbox" : "radio"}
              name="response"
              checked={checked.includes(o)}
              onChange={(e) => {
                const next = e.target.checked
                  ? [...checked, o]
                  : checked.filter((x) => o !== x);
                change(
                  multiple ? (next.length ? JSON.stringify(next) : "") : o,
                );
              }}
            />
            {o}
          </label>
        ))}
      </div>
    );
  }
  if (["Defect report", "Test case"].includes(q.kind)) {
    const parts = JSON.parse(value || "{}"),
      fields =
        q.kind === "Defect report"
          ? [
              "Defect title",
              "Description",
              "Preconditions",
              "Steps to reproduce",
              "Expected result",
              "Actual result",
              "Severity",
              "Priority",
              "Environment",
              "Evidence",
            ]
          : ["Scenario", "Preconditions", "Steps", "Expected result"];
    return (
      <div className="grid">
        {fields.map((k) => (
          <Area
            key={k}
            label={k}
            required={false}
            value={parts[k] || ""}
            maxLength={2000}
            onChange={(e) => {
              const data = { ...parts, [k]: e.target.value };
              change(
                Object.values(data).some(Boolean) ? JSON.stringify(data) : "",
              );
            }}
          />
        ))}
      </div>
    );
  }
  return ["Numeric", "Fill blank"].includes(q.kind) ? (
    <Field
      value={value}
      label="Your answer"
      inputMode={q.kind === "Numeric" ? "decimal" : "text"}
      onChange={(e) => change(e.target.value)}
      maxLength={120}
    />
  ) : (
    <Area
      label={
        ["Code", "SQL"].includes(q.kind)
          ? "Source code · examiner review only"
          : "Your response"
      }
      value={value}
      rows={12}
      spellCheck={!["Code", "SQL"].includes(q.kind)}
      className={["Code", "SQL"].includes(q.kind) ? "code" : ""}
      maxLength={30000}
      onChange={(e) => change(e.target.value)}
    />
  );
}
type Pending = {
  q: string;
  value: string;
  flagged: boolean;
  version: number;
  request_id: string;
};
function loadDraft(key: string, t: Row) {
  const answers: Row = { ...t.answers };
  const pending: Record<string, Pending> = JSON.parse(
    sessionStorage.getItem(key) || "{}",
  );
  for (const [k, v] of Object.entries(pending)) {
    if (
      answers[k]?.version > v.version &&
      answers[k]?.value === v.value &&
      answers[k]?.flagged === v.flagged
    )
      delete pending[k];
    else answers[k] = v;
  }
  return { answers, pending };
}
export function Attempt({ id }: { id: string }) {
  const q = useData<Row>("attempts/" + id);
  return q.wait || <Run key={id} t={q.data!} />;
}
function Run({ t }: { t: Row }) {
  const { me } = useApp();
  const key = "draft/" + me!.user.id + "/" + t.id,
    path = "attempts/" + t.id,
    p = t.exam;
  const [init] = useState(() => loadDraft(key, t)),
    pending = useRef(init.pending),
    answers = useRef(init.answers);
  const [devices, attach] = useState<Devices>(() => {
    const d = transferred;
    transferred = {};
    return d;
  });
  const [clock, sync] = useState<Row>(t),
    [, tick] = useState(0),
    [i, jump] = useState(0),
    [online, connect] = useState(true),
    [saving, saved] = useState("Saved"),
    [modal, show] = useState(""),
    [messages, update] = useState<Row[]>([]),
    [seen, visit] = useState([0]),
    [conflict, problem] = useState(""),
    [candidateWarning, setCandidateWarning] = useState(""),
    [busy, work] = useState(false),
    [, redraw] = useState(0);
  const offset = useRef(t.server * 1000 - Date.now()),
    latency = useRef(0),
    queue = useRef<Promise<void> | null>(null),
    ended = !!clock.ended;
  const remaining = Math.max(
    0,
    Math.ceil(
      clock.deadline - (clock.paused || (Date.now() + offset.current) / 1000),
    ),
  );
  const media = p.level !== "Basic",
    ok = status(devices),
    lost = media && !Object.values(ok).every(Boolean);
  const live = useLive(!ended && media ? t.id : "", devices);
  function store() {
    try {
      sessionStorage.setItem(key, JSON.stringify(pending.current));
    } catch {
      notify("Tab storage unavailable. Keep this window open.", true);
    }
  }
  const warningTimer = useRef<number>(0);
  const warningText: Record<string, string> = {
    "tab hidden": "Warning: switching tabs is recorded. Return to the exam tab.",
    "focus lost": "Warning: keep the exam window active during the examination.",
    "fullscreen exit": "Warning: fullscreen was exited. Return to fullscreen.",
    "face absent": "Warning: your face is not visible. Center your face in the camera.",
    "prolonged absence": "Warning: you have been away from the camera for too long.",
    "multiple faces": "Warning: more than one face was detected in the camera view.",
    "orientation away": "Warning: keep your face directed toward the exam screen.",
    "cell phone": "Warning: a phone-like object was detected in the camera view.",
    book: "Warning: a book-like object was detected in the camera view.",
    laptop: "Warning: another laptop-like object was detected in the camera view.",
    "audio noise": "Warning: voice or unusual audio was detected. Keep the room quiet.",
    "voice activity": "Warning: voice activity was detected. Keep the room quiet.",
    "share stopped": "Warning: screen sharing stopped. Restore monitoring to continue.",
  };
  function report(kind: string, confidence?: number, duration?: number) {
    const warning = warningText[kind];
    if (warning) {
      setCandidateWarning(warning);
      clearTimeout(warningTimer.current);
      warningTimer.current = window.setTimeout(
        () => setCandidateWarning(""),
        8000,
      );
    }
    if (!navigator.onLine) {
      sessionStorage.setItem(key + "/disconnected", "1");
      return;
    }
    api(path + "/events", { kind, confidence, duration }).catch(() => {});
  }
  function flush() {
    if (queue.current) return queue.current;
    async function drain() {
      while (Object.keys(pending.current).length) {
        const b = Object.values(pending.current)[0];
        try {
          const result = await api(path + "/answers", b);
          const latest = pending.current[b.q];
          if (latest.request_id === b.request_id) {
            delete pending.current[b.q];
            answers.current[b.q] = { ...b, version: result.version };
          } else {
            pending.current[b.q] = { ...latest, version: result.version };
            answers.current[b.q] = pending.current[b.q];
          }
          store();
        } catch (e) {
          if (e instanceof Failure && e.status === 409) {
            problem(b.q);
            saved("Review unsaved draft");
          } else saved("Buffered in this tab");
          throw e;
        }
      }
      saved("Saved");
    }
    queue.current = drain().finally(() => (queue.current = null));
    return queue.current;
  }
  const timer = useRef<number>(0);
  function change(value: string, flagged: boolean) {
    const q = t.questions[i].id;
    const b = {
      q,
      value,
      flagged,
      request_id: crypto.randomUUID?.() ?? Array.from(
        crypto.getRandomValues(new Uint8Array(16)),
        (n) => n.toString(16).padStart(2, "0")
      ).join(""),
      version: answers.current[q]?.version || 0,
    };
    answers.current[q] = pending.current[q] = b;
    store();
    saved("Saving…");
    redraw((v) => v + 1);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => flush().catch(() => {}), 400);
  }
  function goto(n: number) {
    flush().catch(() => {});
    jump(n);
    visit((a) => [...new Set([...a, n])]);
  }
  async function heartbeat() {
    const start = performance.now();
    try {
      const data = await api(path + "/heartbeat", {
        ...status(devices),
        latency: latency.current,
      });
      latency.current = Math.min(360000, Math.round(performance.now() - start));
      offset.current = data.server * 1000 - Date.now();
      if (sessionStorage.getItem(key + "/disconnected")) {
        report("offline");
        report("online");
        sessionStorage.removeItem(key + "/disconnected");
      }
      if (latency.current > 1500) report("latency");
      sync(data);
      connect(true);
      update(data.messages);
      if (
        !data.ended &&
        data.state === "running" &&
        !conflict &&
        Object.keys(pending.current).length
      )
        flush().catch(() => {});
    } catch {
      connect(false);
      sessionStorage.setItem(key + "/disconnected", "1");
    }
  }
  useEffect(() => {
    if (ended) {
      if (!Object.keys(pending.current).length) sessionStorage.removeItem(key);
      stop(devices);
      if (document.fullscreenElement) document.exitFullscreen();
      return;
    }
    heartbeat();
    const h = setInterval(heartbeat, 4000),
      tickId = setInterval(() => tick((s) => s + 1), 1000);
    return () => {
      clearInterval(h);
      clearInterval(tickId);
    };
  }, [devices, ended, conflict]);
  useEffect(() => {
    if (ended) return;
    const handlers: Record<string, (e: any) => void> = {
      offline: () => {
        connect(false);
        report("offline");
      },
      online: heartbeat,
      blur: () => report("focus lost"),
      visibilitychange: () => {
        if (document.hidden) report("tab hidden");
      },
      fullscreenchange: () => {
        if (!document.fullscreenElement) report("fullscreen exit");
      },
      copy: () => report("clipboard"),
      cut: () => report("clipboard"),
      paste: () => report("clipboard"),
      keydown: (e) => {
        if ((e.ctrlKey || e.metaKey) && ["p", "s"].includes(e.key))
          report("shortcut");
      },
      beforeunload: (e) => {
        report("navigation");
        if (Object.keys(pending.current).length) {
          e.preventDefault();
          e.returnValue = "";
        }
      },
    };
    if (
      (
        performance.getEntriesByType(
          "navigation",
        )[0] as PerformanceNavigationTiming
      )?.type === "reload"
    )
      report("refresh");
    for (const [k, h] of Object.entries(handlers))
      window.addEventListener(k, h, true);
    return () => {
      for (const [k, h] of Object.entries(handlers))
        window.removeEventListener(k, h, true);
    };
  }, [ended]);
  useEffect(() => {
    if (ended || !devices.camera) return;
    const cleanup = analyze(devices, p, report);
    const finish =
      p.level !== "Standard"
        ? record(
            t.id,
            devices,
            () => Date.now() / 1000 + offset.current / 1000 - t.created,
            report,
          )
        : undefined;
    for (const [track, name] of [
      [devices.camera.getVideoTracks()[0], "camera stopped"],
      [devices.camera.getAudioTracks()[0], "microphone stopped"],
      [devices.screen?.getVideoTracks()[0], "share stopped"],
    ] as const)
      if (track) track.onended = () => report(name);
    return () => {
      cleanup();
      finish?.();
      stop(devices);
    };
  }, [devices, ended]);
  async function submit() {
    work(true);
    try {
      await flush();
      if (Object.keys(pending.current).length)
        throw Error("Wait for your answers to finish saving.");
      sync(await api(path + "/submit", {}));
      show("");
    } finally {
      work(false);
    }
  }
  if (ended)
    return (
      <main className="narrow stack">
        <ShieldCheck size={42} />
        <h1>Submission receipt</h1>
        <h2>{p.title}</h2>
        <p>
          {clock.reason} · {date(clock.ended)}
        </p>
        <code>{t.id}</code>
        {!!Object.keys(pending.current).length && (
          <div className="error">
            Some drafts were not acknowledged before closure. This tab retains
            the unsent copy. Contact support with this receipt.
          </div>
        )}
        {me!.org.practice && <a className="btn primary" href={"#/practice-review/"+t.id}>Review your answers</a>}
        <a className="btn primary" href="#/app/assigned">
          Back to my exams
        </a>
      </main>
    );
  const q = t.questions[i],
    a = answers.current[q.id] || { value: "", flagged: false };
  const count = Object.values(answers.current).filter((x) => x.value).length,
    flags = Object.values(answers.current).filter((x) => x.flagged).length;
  const questionIndex = (id: string) =>
    t.questions.findIndex((q: Row) => q.id === id);
  return (
    <main className="examPage">
      <div className="bar line">
        <div>
          <strong>
            {me!.org.name} / {p.title}
          </strong>
          <p>
            {me!.user.name} · {me!.user.id.slice(0, 8)}
          </p>
        </div>
        <div className="row">
          <span className="row">
            {online ? <Wifi /> : <WifiOff />}
            {online ? saving : "Offline · drafts buffered"}
          </span>
          <span className="tag">
            <Clock3 size={18} /> {time(remaining)}
          </span>
          <button onClick={() => show("help")}>
            <HelpCircle />
            Help
          </button>
          <Theme />
        </div>
      </div>
      <div className="examLayout">
        <div className="stack">
          {messages.some((m) => m.kind === "warn") && (
            <div role="alert" className="notice">
              Proctor warning ·{" "}
              {messages.filter((m) => m.kind === "warn").at(-1)!.message}
            </div>
          )}
          {candidateWarning && (
            <div role="alert" className="notice">
              {candidateWarning}
            </div>
          )}
          {conflict && clock.state === "running" && remaining > 0 && (
            <div className="notice stack">
              Conflicting draft on question {questionIndex(conflict) + 1}. Keep
              this tab’s response or load the saved response.
              <div className="row">
                {["Use this draft", "Load saved answer"].map((s, i) => (
                  <button
                    key={s}
                    onClick={() =>
                      act(async () => {
                        const remote = (await api(path)).answers[conflict];
                        if (i) {
                          delete pending.current[conflict];
                          answers.current[conflict] = remote || {
                            value: "",
                            flagged: false,
                          };
                        } else if (pending.current[conflict])
                          pending.current[conflict].version =
                            remote?.version || 0;
                        store();
                        problem("");
                        await flush();
                      })
                    }
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}
          {clock.state === "paused" || !remaining ? (
            <div className="panel stack">
              <h2>{remaining ? "Session paused by proctor" : "Time is up"}</h2>
              <p>
                {remaining
                  ? "Your timer is paused. Keep this tab open."
                  : "Waiting for a server receipt. Reconnect if necessary."}
              </p>
            </div>
          ) : (
            <section className="panel stack">
              <div className="line">
                <span className="tag">
                  {q.section} · Question {i + 1} of {t.questions.length}
                </span>
                <small>{q.points} pts</small>
              </div>
              <h2 className="prompt">{q.prompt}</h2>
              <Answer
                path={path}
                key={q.id}
                q={q}
                value={a.value}
                change={(value) => change(value, a.flagged)}
              />
              <div className="row">
                <button onClick={() => change("", a.flagged)}>
                  Clear response
                </button>
                <button
                  aria-pressed={a.flagged}
                  onClick={() => change(a.value, !a.flagged)}
                >
                  <Flag />
                  {a.flagged ? "Remove mark" : "Mark for review"}
                </button>
              </div>
              <hr />
              <div className="line">
                <button disabled={!i} onClick={() => goto(i - 1)}>
                  Previous
                </button>
                {i < t.questions.length - 1 ? (
                  <button className="primary" onClick={() => goto(i + 1)}>
                    Save & next <ArrowRight />
                  </button>
                ) : (
                  <button className="primary" onClick={() => show("submit")}>
                    Review submission
                  </button>
                )}
              </div>
            </section>
          )}
          <section className="panel stack">
            <h3>Questions</h3>
            <div className="row">
              {t.questions.map((x: Row, j: number) => (
                <button
                  className={
                    "palette " +
                    (answers.current[x.id]?.value
                      ? "answered"
                      : seen.includes(j)
                        ? "visited"
                        : "") +
                    (answers.current[x.id]?.flagged ? " flagged" : "")
                  }
                  aria-current={j === i}
                  key={x.id}
                  onClick={() => goto(j)}
                >
                  {j + 1}
                  {answers.current[x.id]?.flagged && <Flag size={12} />}
                </button>
              ))}
            </div>
            <small>
              White · not visited / Gray · unanswered / Green · answered / Flag
              · review
            </small>
            <button onClick={() => show("submit")}>Submit examination</button>
          </section>
        </div>
        <aside className="stack">
          <div className="panel stack">
            <div className="row">
              <ShieldCheck />
              {p.level} monitoring
            </div>
            {devices.camera && <Feed stream={devices.camera} />}
            {media && (
              <>
                <div className="row">
                  {Object.entries(ok).map(([k, v]) => (
                    <small key={k}>
                      {k} {v ? "✓" : "off"}
                    </small>
                  ))}
                </div>
                <small>Live link · {live.state}</small>
                {lost ? (
                  <button onClick={() => show("restore")}>
                    Restore monitoring
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      stop(devices);
                      attach({});
                      report("share stopped");
                    }}
                  >
                    Stop sharing
                  </button>
                )}
              </>
            )}
            {p.level === "Ultra" && (
              <button onClick={() => show("pair")}>Secondary camera</button>
            )}
            {document.fullscreenEnabled && (
              <button
                onClick={() =>
                  act(() =>
                    document.fullscreenElement
                      ? document.exitFullscreen()
                      : document.documentElement.requestFullscreen(),
                  )
                }
              >
                Toggle fullscreen
              </button>
            )}
          </div>
          {!me!.org.practice && <div className="panel">
            <Chat path={path} messages={messages} refresh={update} />
          </div>}
        </aside>
      </div>
      {modal === "pair" && <Pair id={t.id} close={() => show("")} />}
      {modal === "restore" && (
        <Setup
          p={{ ...p, retention: t.consent.retention }}
          existing={devices}
          resume={(d) => {
            attach(d);
            show("");
            report("media restored");
          }}
          close={() => show("")}
        />
      )}
      {modal === "submit" && (
        <Modal title="Submit examination?" close={() => show("")}>
          <div className="stack">
            <p>
              {count} answered · {t.questions.length - count} unanswered ·{" "}
              {flags} marked for review
            </p>
            <p>
              This seals your answers. You cannot edit this attempt afterwards.
            </p>
            <button
              disabled={
                busy || !!conflict || !online || clock.state !== "running"
              }
              className="primary"
              onClick={() => act(submit)}
            >
              Confirm submission
            </button>
          </div>
        </Modal>
      )}
      {modal === "help" && (
        <Modal title="Exam help" close={() => show("")}>
          <p>{p.instructions}</p>
          <p>
            Keep this tab open if you disconnect. The server timer continues.
            Monitoring issues are reviewed separately.
          </p>
          {me!.org.practice ? <p>This practice session runs on your computer. Reconnect to the same Wi-Fi and reopen this page in the same browser if needed.</p> : <Form
            button="Send support request"
            submit={async (b) => {
              await api("tickets", {
                kind: "Technical",
                message: t.id + " · " + b.message,
              });
              notify("Request sent");
              show("");
            }}
          >
            <Area label="Describe your issue" name="message" />
          </Form>}
        </Modal>
      )}
    </main>
  );
}
