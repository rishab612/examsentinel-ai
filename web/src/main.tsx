import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  Mail,
  Menu,
  X,
  LayoutDashboard,
  FileCheck2,
  Users,
  BookOpen,
  ClipboardList,
  Radio,
  ChartColumn,
  Settings,
  LifeBuoy,
  ScrollText,
  Bell,
  UserRound,
  LogOut,
  Building2,
  Plus,
  ChevronRight,
  FileText,
} from "lucide-react";
import {
  AppContext,
  api,
  setCsrf,
  Session,
  Row,
  useRoute,
  Brand,
  Toast,
  Theme,
  Form,
  Field,
  Area,
  Select,
  useApp,
  useData,
  go,
  act,
  notify,
  date,
  Empty,
  Modal,
} from "./core";
import { Companion } from "./companion";
import { Passkeys, PasskeyLogin, Certificate } from "./identity";
import { Header, PublicPage, Footer } from "./public";
import { Questions, Exams } from "./author";
import { Assignments, Attempt } from "./runner";
import { Supervision, Results, Analytics } from "./review";
import "./style.css";
import "./portal.css";

function Auth({ page, token }: { page: string; token: string }) {
  const { set } = useApp();
  const [sent, done] = useState<Row>();
  const register = page === "register",
    login = page === "login",
    forgot = page === "forgot",
    verify = page === "verify";
  const title: Row = {
    login: "Welcome back",
    register: "Create your workspace",
    forgot: "Reset your password",
    invite: "Accept your invitation",
    reset: "Set a new password",
    verify: "Verify your email",
  };
  const cta: Row = {
    login: "Log in",
    register: "Create workspace",
    forgot: "Request reset link",
    invite: "Activate account",
    reset: "Update password",
    verify: "Verify and continue",
  };
  return (
    <main className="auth">
      <div className="line">
        <Brand />
        <Theme />
      </div>
      <div className="panel stack authcard">
        <div className="bigicon">{sent ? <Mail /> : <ShieldCheck />}</div>
        <h1>{sent ? "Check your email" : title[page]}</h1>
        {sent ? (
          <>
            <p>
              {sent.local_link
                ? "Local development delivery. Open this private link to continue."
                : forgot
                  ? "If the account exists, check your email. In local mode check the server’s private .examsentinel/outbox folder."
                  : "Use the verification link sent to your email."}
            </p>
            {sent.local_link && (
              <a className="btn primary" href={sent.local_link}>
                Open verification link <ArrowRight />
              </a>
            )}
            <a href="#/login">Back to login</a>
          </>
        ) : (
          <>
            <Form
              button={
                <>
                  {cta[page]} <ArrowRight />
                </>
              }
              submit={async (d) => {
                const result = await api(
                  "auth/" + (register || login || forgot ? page : "verify"),
                  token ? { token, ...d } : d,
                );
                if (result.user) {
                  set(result);
                  location.replace("#/app");
                } else if (result.login) {
                  go("login");
                  notify("Sign in with your two-factor code");
                } else done(result);
              }}
            >
              {register && (
                <>
                  <p>
                    Register as an organization administrator. Candidates join
                    by invitation.
                  </p>
                  <Field label="Full name" name="name" autoComplete="name" />
                  <Field label="Organization name" name="organization" />
                </>
              )}
              {(register || login || forgot) && (
                <>
                  <Field
                    label="Organization ID"
                    name="slug"
                    pattern="[a-z0-9\-]{3,48}"
                    placeholder="e.g. north-academy"
                    title="Use 3 to 48 lowercase letters, digits or hyphens"
                  />
                  <Field
                    type="email"
                    name="email"
                    label="Email address"
                    autoComplete="email"
                  />
                </>
              )}
              {!forgot && !verify && (
                <Field
                  type="password"
                  name="password"
                  label={login ? "Password" : "Password (12+ characters)"}
                  minLength={login ? 1 : 12}
                  autoComplete={login ? "current-password" : "new-password"}
                />
              )}
              {login && (
                <>
                  <Field
                    label="Two-factor code (if enabled)"
                    required={false}
                    name="otp"
                    inputMode="numeric"
                  />
                  <a href="#/forgot">Forgot password?</a>
                  <PasskeyLogin />
                </>
              )}
              {verify && (
                <p>Confirm this address to activate your workspace.</p>
              )}
            </Form>
            {login ? (
              <p>
                New organization? <a href="#/register">Start free trial</a>
              </p>
            ) : (
              <a href="#/login">Back to login</a>
            )}
          </>
        )}
      </div>
      <a href="#/" className="row">
        <ArrowLeft size={16} /> Home
      </a>
    </main>
  );
}
function People() {
  const { me } = useApp();
  const members = useData("members");
  const [open, show] = useState(false),
    [link, set] = useState(""),
    [search, query] = useState("");
  const list = members.data?.filter((x) =>
    [x.name, x.role, x.email, x.department]
      .join(" ")
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  return (
    <>
      <div className="line">
        <input
          aria-label="Search members"
          placeholder="Search people or departments"
          className="search"
          value={search}
          onChange={(e) => query(e.target.value)}
        />
        <button className="primary" onClick={() => show(true)}>
          <Plus />
          Invite member
        </button>
      </div>
      {members.wait || (
        <div className="panel stack">
          {list?.map((x) => (
            <div key={x.id} className="line detail">
              <div>
                <strong>{x.name}</strong>
                <p>
                  {x.email} · {x.department}
                </p>
              </div>
              <span>
                {x.role} ·{" "}
                {!x.enabled ? "Disabled" : x.verified ? "Active" : "Invited"}
              </span>
              <div className="row">
                {!x.verified && x.enabled && (
                  <button
                    onClick={() =>
                      act(async () => {
                        const { name, email, role, department } = x;
                        set(
                          (
                            await api("invitations", {
                              name,
                              email,
                              role,
                              department,
                            })
                          ).local_link || "sent",
                        );
                      })
                    }
                  >
                    Reissue invitation
                  </button>
                )}
                {x.id !== me!.user.id && (
                  <button
                    onClick={() =>
                      act(async () => {
                        if (
                          confirm(
                            "Change access for " +
                              x.name +
                              "? Existing sessions will close.",
                          )
                        ) {
                          await api("members/" + x.id + "/toggle", {});
                          members.reload();
                        }
                      })
                    }
                  >
                    {x.enabled ? "Disable" : "Enable"}
                  </button>
                )}
              </div>
            </div>
          ))}
          {!list?.length && <Empty>No members found</Empty>}
        </div>
      )}
      {open && (
        <Modal title="Invite member" close={() => show(false)}>
          <Form
            button="Create invitation"
            submit={async (d) => {
              set((await api("invitations", d)).local_link || "sent");
              show(false);
              members.reload();
            }}
          >
            <Field name="name" label="Name" />
            <Field name="email" label="Email" type="email" />
            <Field name="department" label="Department" required={false} />
            <Select
              name="role"
              label="Role"
              options={["candidate", "examiner", "proctor", "auditor", "admin"]}
            />
          </Form>
        </Modal>
      )}
      {link && (
        <Modal title="Invitation created" close={() => set("")}>
          {link === "sent" ? (
            <p>Email queued for delivery.</p>
          ) : (
            <div className="stack">
              <p>
                Local delivery only. Send this private, single-use link to the
                invitee. Open it in a separate browser profile to keep your
                session active.
              </p>
              <Field label="Invitation link" readOnly value={link} />
              <button
                onClick={() =>
                  act(() => navigator.clipboard.writeText(link), "Link copied")
                }
              >
                Copy link
              </button>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}

export function Support() {
  const { me } = useApp();
  const tickets = useData("tickets");
  const [current, set] = useState<Row>();
  return (
    <>
      <div className="line">
        <p>Request an adjustment, appeal a decision or ask for help.</p>
        <button className="primary" onClick={() => set({})}>
          New request
        </button>
      </div>
      {tickets.wait ||
        tickets.data?.map((x) => (
          <div className="panel stack" key={x.id}>
            <div className="line">
              <h3>
                {x.kind} · {x.name}
              </h3>
              <small>{date(x.created)}</small>
            </div>
            <p>{x.message}</p>
            {x.reply ? (
              <strong>{x.reply}</strong>
            ) : me!.user.role === "admin" ? (
              <button onClick={() => set(x)}>Respond</button>
            ) : (
              <span className="tag">Open</span>
            )}
          </div>
        ))}
      {!tickets.data?.length && !tickets.wait && <Empty>No requests yet</Empty>}
      {current && (
        <Modal
          title={current.id ? "Respond" : "New request"}
          close={() => set(undefined)}
        >
          <Form
            button="Send"
            submit={async (d) => {
              await api("tickets" + (current.id ? "/" + current.id : ""), d);
              set(undefined);
              tickets.reload();
            }}
          >
            {!current.id && (
              <Select
                name="kind"
                label="Category"
                options={[
                  "Technical",
                  "Accommodation",
                  "Appeal",
                  "Access",
                  "Correction",
                  "Deletion",
                  "Billing",
                ]}
              />
            )}
            <Area label="Message" name="message" />
          </Form>
        </Modal>
      )}
    </>
  );
}
function Account() {
  const { me, set } = useApp(),
    devices = useData("sessions");
  const [secret, change] = useState("");
  return (
    <div className="grid">
      <div className="panel stack">
        <h3>{me!.user.name}</h3>
        <p>
          {me!.user.email} · {me!.org.slug}
        </p>
        <h3>Two-factor authentication</h3>
        <Form
          key={String(me!.user.mfa)}
          button={
            me!.user.mfa
              ? "Disable two-factor"
              : secret
                ? "Enable two-factor"
                : "Set up authenticator"
          }
          submit={async (b) => {
            const r = await api("auth/factor", { ...b, secret });
            if (r.secret) change(r.secret);
            else {
              set(r);
              change("");
              devices.reload();
              notify("Security settings saved");
            }
          }}
        >
          <Field name="password" label="Current password" type="password" />
          {secret && (
            <>
              <p>Add this time-based key in your authenticator app.</p>
              <code>{secret}</code>
            </>
          )}
          {(secret || me!.user.mfa) && (
            <Field name="code" label="6-digit code" pattern="[0-9]{6}" />
          )}
        </Form>
      </div>
      <div className="panel stack">
        <h3>Active sessions</h3>
        {devices.wait ||
          devices.data?.map((x, i) => (
            <div className="detail" key={i}>
              <strong>{x.current ? "This device" : date(x.created)}</strong>
              <p>{x.device}</p>
            </div>
          ))}
        <button
          onClick={() =>
            act(async () => {
              await api("sessions/revoke", {});
              devices.reload();
            }, "Other sessions ended")
          }
        >
          Sign out other devices
        </button>
      </div>
      <Passkeys />
    </div>
  );
}
function Billing() {
  const x = useData<Row>("billing");
  if (!x.data) return x.wait;
  const { plans, current, subscriptions, history } = x.data;
  return (
    <div className="panel stack">
      <h3>Subscription · {current}</h3>
      {current === "trial" && (
        <p>Trial workspaces include 5 exams and 25 candidates.</p>
      )}
      {current === "trial" &&
        plans.map((p: Row) => (
          <button
            key={p.provider + p.plan}
            onClick={() =>
              act(async () => {
                const result = await api("billing/checkout", p);
                location.assign(result.url);
              })
            }
          >
            {p.plan} · {p.provider} checkout
          </button>
        ))}
      {!plans.length && (
        <a className="btn" href="#/sales">
          Contact sales
        </a>
      )}
      {subscriptions.map((s: Row) => (
        <div key={s.id}>
          {s.plan} · {s.provider} · {s.state}
        </div>
      ))}
      {subscriptions.some((s: Row) =>
        ["active", "past_due"].includes(s.state),
      ) && (
        <button
          onClick={() =>
            act(async () => {
              if (
                confirm("Cancel renewal at the end of this billing period?")
              ) {
                await api("billing/cancel", {});
                x.reload();
              }
            })
          }
        >
          Cancel renewal
        </button>
      )}
      {history.map((r: Row, i: number) => (
        <div className="detail" key={i}>
          {date(r.created)} · {r.event}{" "}
          {r.amount != null && r.currency
            ? new Intl.NumberFormat(undefined, {
                style: "currency",
                currency: r.currency,
              }).format(r.amount / 100)
            : ""}
        </div>
      ))}
    </div>
  );
}
function AdminSettings() {
  const { me, set } = useApp(),
    org = me!.org;
  return (
    <div className="grid">
      <Form
        className="panel"
        button="Save settings"
        submit={async (b) => {
          set(await api("settings", b));
          notify("Settings saved");
        }}
      >
        <h3>Organization</h3>
        <Field label="Display name" name="name" defaultValue={org.name} />
        <Field
          label="Button color"
          name="color"
          type="color"
          defaultValue={org.color}
        />
        <Field
          label="Evidence retention in days"
          type="number"
          name="retention"
          defaultValue={org.retention}
          min="1"
          max="180"
        />
        <small>Changes apply to new attempts.</small>
      </Form>
      <Billing />
    </div>
  );
}
function Log({ audit = false }) {
  const x = useData(audit ? "audit" : "notifications");
  return (
    <div className="panel stack">
      {!audit && (
        <button
          onClick={() =>
            act(async () => {
              await api("notifications/read", {});
              x.reload();
            })
          }
        >
          Mark all as read
        </button>
      )}
      {x.wait ||
        x.data?.map((r, i) => (
          <div className="detail" key={i}>
            <div className="line">
              <strong>{r.action || r.message}</strong>
              <small>{date(r.created)}</small>
            </div>
            <small>
              {audit
                ? "Actor " + r.actor + " · " + r.target
                : r.seen
                  ? "Read"
                  : "Unread"}
            </small>
          </div>
        ))}
      {!x.wait && !x.data?.length && <Empty>No entries yet</Empty>}
    </div>
  );
}
function Platform() {
  const p = useData<Row>("platform");
  return (
    p.wait || (
      <>
        {["organizations", "requests"].map((k) => (
          <div key={k} className="panel stack">
            <h2>{k}</h2>
            {p.data![k].map((x: Row) => (
              <div className="line detail" key={x.id}>
                <div>
                  <b>{x.name}</b>
                  <p>
                    {x.slug || x.email} · {x.purpose || x.plan}
                  </p>
                  {x.message}
                </div>
                <button
                  onClick={() =>
                    act(async () => {
                      if (confirm("Change status for " + x.name + "?")) {
                        await api("platform/" + k + "/" + x.id, {});
                        p.reload();
                      }
                    })
                  }
                >
                  {k === "organizations"
                    ? x.enabled
                      ? "Suspend"
                      : "Enable"
                    : x.closed
                      ? "Reopen"
                      : "Close"}
                </button>
              </div>
            ))}
          </div>
        ))}
      </>
    )
  );
}
const nav = [
  ["overview", "Overview", LayoutDashboard, "admin examiner"],
  ["platform", "Platform", Building2, "platform"],
  ["assigned", "My exams", ClipboardList, "candidate"],
  ["exams", "Exams", FileText, "admin examiner"],
  ["questions", "Question bank", BookOpen, "admin examiner"],
  ["people", "People", Users, "admin"],
  ["supervision", "Supervision", Radio, "admin proctor auditor"],
  ["results", "Results", FileCheck2, "admin examiner auditor candidate"],
  ["analytics", "Analytics", ChartColumn, "admin examiner auditor"],
  ["audit", "Audit log", ScrollText, "admin auditor platform"],
  ["settings", "Settings", Settings, "admin"],
  ["support", "Support", LifeBuoy, "all"],
  ["notifications", "Notifications", Bell, "all"],
  ["account", "Account", UserRound, "all"],
] as const;
function Overview() {
  const { me } = useApp(),
    ex = useData("exams"),
    members = useData("members"),
    res = useData("results"),
    bank = useData("questions");
  const metrics = [
    ["Exams", ex, "exams"],
    ["Questions", bank, "questions"],
    ["Candidates", members, "people"],
    ["Submissions", res, "results"],
  ] as const;
  return (
    <>
      <div className="line">
        <div>
          <h2>Welcome, {me!.user.name.split(" ")[0]}</h2>
          <p>
            {me!.org.name} · {me!.org.slug}
          </p>
        </div>
        <a className="btn primary" href="#/app/exams/new">
          <Plus />
          Create exam
        </a>
      </div>
      <div className="grid four">
        {metrics.map(([k, x, v]) => (
          <a
            className="panel stat"
            key={k}
            href={
              "#/app/" +
              (v === "people" && me!.user.role !== "admin" ? "exams" : v)
            }
          >
            <div className="line">
              {k}
              <ChevronRight size={16} />
            </div>
            {x.wait || (
              <b>
                {
                  x.data?.filter(
                    (r) => v !== "people" || r.role === "candidate",
                  ).length
                }
              </b>
            )}
          </a>
        ))}
      </div>
      <div className="panel stack">
        <div className="line">
          <h3>Recent exams</h3>
          <a href="#/app/exams">View all →</a>
        </div>
        {ex.wait ||
          ex.data?.slice(0, 5).map((x) => (
            <div className="line detail" key={x.id}>
              <b>{x.title}</b>
              <span>
                {x.status} · {x.minutes} min
              </span>
            </div>
          ))}
        {ex.data?.length === 0 && (
          <Empty>
            <h3>Build your first assessment</h3>
            <p>Start with a question, approve it and add it to your exam.</p>
            <a className="btn" href="#/app/questions/new">
              <Plus />
              Add question
            </a>
          </Empty>
        )}
      </div>
    </>
  );
}
function Workspace({ page, id }: { page: string; id: string }) {
  const { me, set } = useApp(),
    user = me!.user,
    org = me!.org;
  const [open, show] = useState(false);
  const allowed = nav.filter(
    (x) => x[3] === "all" || x[3].split(" ").includes(user.role),
  );
  const [tab, title] = allowed.find((x) => x[0] === page) || allowed[0];
  const panels: Row = {
    overview: <Overview />,
    people: <People />,
    settings: <AdminSettings />,
    support: <Support />,
    notifications: <Log />,
    audit: <Log audit />,
    account: <Account />,
    platform: <Platform />,
    questions: <Questions create={id === "new"} />,
    exams: <Exams create={id === "new"} />,
    assigned: <Assignments />,
    supervision: <Supervision />,
    results: <Results />,
    analytics: <Analytics />,
  };
  useEffect(() => show(false), [page]);
  return (
    <div
      className="workspace"
      style={{ "--accent": org.color } as React.CSSProperties}
    >
      <aside className={"side " + (open ? "open" : "")}>
        <div className="line">
          <Brand />
          <button
            className="icon mobile"
            aria-label="Close menu"
            onClick={() => show(false)}
          >
            <X />
          </button>
        </div>
        <div className="org">
          <Building2 size={18} />
          {org.name}
        </div>
        <nav>
          {allowed.map(([k, label, Icon]) => (
            <a
              key={k}
              href={"#/app/" + k}
              className={k === tab ? "active" : ""}
            >
              <Icon />
              {label}
            </a>
          ))}
        </nav>
        <button
          className="navlink"
          onClick={() =>
            act(async () => {
              await api("auth/logout", {});
              set(null);
              go("login");
            })
          }
        >
          <LogOut />
          Sign out
        </button>
      </aside>
      <div className="work">
        <div className="bar line">
          <div className="row">
            <button
              className="icon mobile"
              aria-label="Open menu"
              onClick={() => show(true)}
            >
              <Menu />
            </button>
            <a href="#/app">{org.slug}</a>
            <ChevronRight size={14} />
            {title}
          </div>
          <div className="row">
            <Theme />
            <a href="#/app/notifications" aria-label="Notifications">
              <Bell size={19} />
            </a>
            <a className="avatar" href="#/app/account">
              {user.name[0].toUpperCase()}
            </a>
            <span>{user.role}</span>
          </div>
        </div>
        <main className="content stack" key={tab + id}>
          <h1>{title}</h1>
          {panels[tab]}
        </main>
      </div>
    </div>
  );
}
function App() {
  const [me, state] = useState<Session | null>(null),
    [loading, wait] = useState(true),
    [theme, dark] = useState(localStorage.theme === "dark");
  const [page, id, child] = useRoute();
  const set = (s: Session | null) => {
    setCsrf(s?.csrf || "");
    state(s);
  };
  useEffect(() => {
    api("me")
      .then(set)
      .catch(() => set(null))
      .finally(() => wait(false));
    function expire() {
      set(null);
      notify("Please sign in again", true);
    }
    window.addEventListener("expired", expire);
    return () => window.removeEventListener("expired", expire);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme);
    localStorage.theme = theme ? "dark" : "light";
  }, [theme]);
  const secure = page === "app" || page === "attempt";
  const auth = [
    "login",
    "verify",
    "register",
    "invite",
    "forgot",
    "reset",
  ].includes(page);
  return (
    <AppContext.Provider value={{ me, set, theme, toggle: () => dark(!theme) }}>
      {page === "companion" ? (
        <Companion id={id} token={child} />
      ) : page === "certificate" ? (
        <Certificate code={id} />
      ) : loading && secure ? (
        <div className="skeleton" />
      ) : secure && me ? (
        page === "attempt" ? (
          <Attempt id={id} />
        ) : (
          <Workspace page={id} id={child} />
        )
      ) : secure || auth ? (
        <Auth
          key={page}
          page={secure ? "login" : page}
          token={secure ? "" : id}
        />
      ) : (
        <>
          <Header />
          <main>
            <PublicPage page={page} key={page} />
          </main>
          <Footer />
        </>
      )}
      <Toast />
    </AppContext.Provider>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
