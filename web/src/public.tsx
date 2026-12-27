import { useState, useEffect } from "react";
import {
  ArrowRight,
  CalendarDays,
  Check,
  GraduationCap,
  BriefcaseBusiness,
  Award,
  Building2,
  ChevronDown,
  ShieldCheck,
  MonitorCheck,
  Mic,
  Video,
  Menu,
  X,
  ScanFace,
  ClipboardList,
  ChartNoAxesCombined,
  Radio,
  Clock3,
  Sparkles,
} from "lucide-react";
import {
  Field,
  Area,
  Form,
  api,
  Brand,
  Theme,
  useApp,
  Row,
  useData,
} from "./core";
const solutions = [
  ["Education", GraduationCap, "education"],
  ["Recruitment", BriefcaseBusiness, "recruitment"],
  ["Certification", Award, "certification"],
  ["Enterprise", Building2, "enterprise"],
] as const;
const menus: Record<string, string[][]> = {
  Product: [
    ["Platform overview", "product"],
    ["AI proctoring", "proctoring"],
    ["Live supervision", "live"],
    ["Security & privacy", "security"],
  ],
  Solutions: solutions.map(([name, _, page]) => [name, page]),
  Resources: [
    ["Documentation", "docs"],
    ["System check", "check"],
    ["Service status", "status"],
    ["Frequently asked questions", "faq"],
    ["Contact sales", "sales"],
  ],
};
export function Header() {
  const [open, set] = useState(""),
    [show, mobile] = useState(false);
  const { me } = useApp();
  useEffect(() => {
    const close = () => {
      set("");
      mobile(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("click", close);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", key);
    };
  }, []);
  const menu = (k: string) => (
    <div className="menubox">
      <button
        className="navlink"
        aria-expanded={open === k}
        onClick={(e) => {
          e.stopPropagation();
          set(open === k ? "" : k);
        }}
      >
        {k}
        <ChevronDown size={15} />
      </button>
      {open === k && (
        <div className="dropdown">
          {menus[k].map(([title, slug]) => (
            <a key={slug} href={"#/" + slug}>
              {title}
            </a>
          ))}
        </div>
      )}
    </div>
  );
  return (
    <header className="publicHeader">
      <div className="wrap top">
        <Brand />
        <nav className={show ? "show" : ""}>
          {menu("Product")}
          {menu("Solutions")}
          <a className="navlink" href="#/pricing">
            Pricing
          </a>
          {menu("Resources")}
          <a className="navlink" href="#/security">
            Security
          </a>
        </nav>
        <div className="row navright">
          <Theme />
          {me ? (
            <a className="btn primary" href="#/app">
              Workspace <ArrowRight />
            </a>
          ) : (
            <>
              <a className="navlink" href="#/login">
                Log in
              </a>
              <a className="primary btn" href="#/register">
                Get started <ArrowRight />
              </a>
            </>
          )}
          <button
            aria-label="Menu"
            className="mobile icon"
            onClick={(e) => {
              e.stopPropagation();
              mobile(!show);
            }}
          >
            {show ? <X /> : <Menu />}
          </button>
        </div>
      </div>
    </header>
  );
}
function Hero() {
  return (
    <section className="sky">
      <div className="wrap hero">
        <div className="pitch">
          <div className="eyebrow">
            <Sparkles size={16} />
            AI-powered examination platform
          </div>
          <h1>
            Online exams.
            <br />
            <span>Trusted results.</span>
          </h1>
          <p>
            Create exams, supervise candidates in real time, and review results
            with AI-assisted proctoring for education and hiring.
          </p>
          <div className="row ctas">
            <a className="btn primary" href="#/register">
              Start free trial <ArrowRight />
            </a>
            <a className="btn" href="#/demo">
              <CalendarDays />
              Book a demo
            </a>
          </div>
          <div className="fine">
            <Check /> No credit card required <i /> <Check /> Set up in minutes
          </div>
        </div>
        <figure
          className="visual"
          aria-label="Illustration of a supervised online exam"
        >
          <div className="dots" />
          <div className="videoBox">
            <div className="photo">
              <img
                src="/candidate.png"
                alt="Candidate working on an exam at her laptop"
              />
              <span className="live">
                <b />
                LIVE
              </span>
              <span className="timer">
                <Clock3 />
                00:42:18
              </span>
              <div className="brackets">
                <i />
                <i />
                <i />
                <i />
              </div>
            </div>
            <div className="videobar">
              <div>
                <span className="greenDot" /> AI monitoring active
              </div>
              <div className="devices">
                <Video />
                <Mic />
                <MonitorCheck />
                <i />
                <div className="wave">
                  {[5, 10, 16, 9, 20, 13, 7, 14, 19, 9, 13, 6].map((h, i) => (
                    <b key={i} style={{ height: h }} />
                  ))}
                </div>
              </div>
            </div>
          </div>
          <div className="floating verify">
            <span>
              <ShieldCheck />
            </span>
            <div>
              <strong>Identity verified</strong>
              <small>Manual check complete</small>
            </div>
          </div>
          <div className="floating face">
            <ScanFace />
            Face detected
          </div>
        </figure>
      </div>
    </section>
  );
}
const features = [
  [
    ClipboardList,
    "Exam builder",
    "Select questions from your bank, set marking rules and schedule a timed assessment.",
    "product",
  ],
  [
    ScanFace,
    "AI proctoring",
    "Flag changes in face presence and selected objects for human review.",
    "proctoring",
  ],
  [
    Radio,
    "Live supervision",
    "View authorized streams, chat privately and respond to interruptions.",
    "live",
  ],
  [
    ChartNoAxesCombined,
    "Results & reports",
    "Grade written work, release results and export candidate performance.",
    "docs",
  ],
] as const;
export function Home() {
  return (
    <>
      <Hero />
      <div className="audiences">
        <div className="wrap">
          <strong>BUILT FOR</strong>
          {solutions.map(([name, Icon, slug]) => (
            <a href={"#/" + slug} key={name}>
              <Icon />
              {name}
            </a>
          ))}
        </div>
      </div>
      <section className="wrap ft" id="features">
        <span className="overline">THE PLATFORM</span>
        <h2>From first question to final result</h2>
        <div className="grid four">
          {features.map(([Icon, title, desc, page]) => (
            <a className="feature panel" href={"#/" + page} key={title}>
              <Icon />
              <h3>{title}</h3>
              <p>{desc}</p>
              <ArrowRight size={18} />
            </a>
          ))}
        </div>
      </section>
      <FAQ />
    </>
  );
}
export function Footer() {
  return (
    <footer>
      <div className="wrap">
        <Brand />
        <div className="row">
          {[
            ["Documentation", "docs"],
            ["System check", "check"],
            ["Service status", "status"],
            ["Sales", "sales"],
            ["Terms", "terms"],
            ["Privacy", "privacy"],
            ["Accessibility", "accessibility"],
          ].map(([k, v]) => (
            <a href={"#/" + v} key={k}>
              {k}
            </a>
          ))}
        </div>
      </div>
    </footer>
  );
}
const copy: Record<string, string[]> = {
  product: [
    "Manage an exam from start to finish",
    "Create a question bank",
    "Add objective and written questions, label topics and approve revisions. Build a draft and publish a snapshot so that later edits leave assigned work intact.",
    "Set the rules",
    "Choose duration, passing marks, attempts and a monitoring level. Assign candidates individually and grant extra minutes where needed.",
    "Evaluate and release",
    "Inspect automatic marks and review written responses. An administrator controls when results become visible.",
  ],
  proctoring: [
    "AI signals with human review",
    "Basic and Standard",
    "Basic logs browser events such as tab changes and fullscreen exits. Standard adds camera, microphone, screen sharing and on-device face detection.",
    "Advanced and Ultra",
    "Advanced adds manual identity checks, selected object signals and encrypted media capture. Ultra adds assigned live supervision and required review before release.",
    "Interpret signals carefully",
    "Poor lighting, movement or an object in frame can produce inaccurate signals. Alerts never change a grade. A website cannot inspect all applications or external displays.",
  ],
  live: [
    "A closer look at live supervision",
    "During an exam",
    "Assigned proctors can request a live connection to consented streams, chat, send warnings and pause a session with a reason. Network conditions may limit live media.",
    "After submission",
    "Review the timeline, examine available recording segments and document findings. A candidate can appeal from Support.",
  ],
  education: [
    "Exams for education",
    "Course assessments",
    "Group questions by topic and difficulty, sample from a pool and set a marking scheme for each exam.",
    "Support different needs",
    "Offer extra time or a separately assigned session with less monitoring. Use human review before acting on signals.",
  ],
  recruitment: [
    "Assess candidates for a role",
    "Use realistic tasks",
    "Combine objective items, written scenarios, code responses and defect reports. Examiners review code as text.",
    "Review consistently",
    "Use a shared rubric and provide individual feedback. Keep integrity reviews separate from scores.",
  ],
  certification: [
    "Certification examinations",
    "Protect the assessment",
    "Publish versioned question sets, choose a retake limit and assign reviewers. Use manual identity checks for higher monitoring levels.",
    "Release reviewed results",
    "Close remaining retakes before publishing answer-level reports. Candidates can print their published report.",
  ],
  enterprise: [
    "Assessments across your organization",
    "Separate workspaces",
    "Each organization has its own members, assessments and review history. Manage branding, recording retention and access from the workspace.",
    "Planning a rollout",
    "Discuss infrastructure, integration, security review and measured capacity requirements before deployment.",
  ],
  security: [
    "Security and privacy",
    "Access controls",
    "Organization membership, role checks and assignment checks protect exam resources. Sessions use HttpOnly cookies. Two-factor authentication is available in Account.",
    "Monitoring by permission",
    "Camera and screen access require a browser permission prompt. Advanced and Ultra evidence is encrypted and expires after the disclosed window.",
    "Deployment readiness",
    "This build is for evaluation. Independent security, privacy and load reviews remain outstanding. Use test information only.",
  ],
  docs: [
    "Documentation",
    "Administrators",
    "Register an organization, complete verification and invite members under People. Share the organization ID for login. Approve questions in Question bank and publish an exam under Exams. Assign a candidate and optionally a proctor.",
    "Examiners",
    "Create and revise draft questions, approve them, then select them in an exam. Open Results to grade written responses. Administrators publish results.",
    "Candidates",
    "Open your invitation, set a password and check My exams. Read the notice, test the required devices and start when ready. Keep the page open until a receipt appears. Request accommodation through Support.",
    "Proctors and auditors",
    "Open Supervision to inspect sessions and timelines. Proctors can act on assigned attempts. Auditors have read-only access. Use Review to document findings.",
  ],
  terms: [
    "Evaluation terms",
    "Authorized use",
    "Use this evaluation installation with permission and test data. Keep credentials private and respect examination rules. Do not upload third-party personal information.",
    "Availability",
    "This installation has no service-level commitment. Arrange an alternative for interruptions. Production use requires a separate agreement and institutional approval.",
  ],
  privacy: [
    "Privacy notice",
    "What is processed",
    "Account details, responses, timestamps and browser events support examination delivery and review. Higher levels may process camera, microphone and screen data. Your exam notice describes the required permissions and evidence period.",
    "Control and access",
    "Authorized staff can review assigned sessions. Signals do not determine grades. Stop sharing through your browser and contact staff if you need a different arrangement.",
    "Retention and requests",
    "Evidence expires under the policy shown before launch. Other records remain until the operator removes them. Use Support for access, correction, deletion or appeal requests.",
  ],
  accessibility: [
    "Accessibility",
    "Taking an exam",
    "Use the keyboard to navigate controls and question numbers. Use browser zoom, light or dark mode and reduced-motion settings. Timers include assigned extra time.",
    "Request an adjustment",
    "Contact your organization before starting. Administrators may grant extra time or arrange an alternative exam. Accessibility conformance has not been independently verified.",
  ],
};
function FAQ() {
  return (
    <section className="narrow faq">
      <h2>Frequently asked questions</h2>
      {[
        [
          "Do candidates need to install software?",
          "Use a current desktop browser. Try the system check before an exam. Screen sharing and recording require compatible browser support.",
        ],
        [
          "Does AI decide if a candidate passes?",
          "No. Academic scores follow the marking scheme. Human reviewers assess integrity signals separately.",
        ],
        [
          "What happens if I lose my connection?",
          "The server timer continues. Keep this tab open. Unsaved changes are buffered in this tab and retried. Only acknowledged answers are guaranteed to count before expiry.",
        ],
        [
          "How do I request an accommodation?",
          "Use Support in your workspace before the exam, or contact the organization that invited you.",
        ],
      ].map(([q, a]) => (
        <details key={q}>
          <summary>{q}</summary>
          <p>{a}</p>
        </details>
      ))}
    </section>
  );
}
function Pricing() {
  return (
    <section className="wrap ft">
      <h1>Plans for every team</h1>
      <p>
        Start with an evaluation workspace. Contact sales for commercial terms
        and availability.
      </p>
      <div className="grid four">
        {[
          [
            "Free trial",
            "5 exams and 25 candidates. Explore all locally available assessment tools.",
          ],
          [
            "Professional",
            "Plan a rollout with AI-assisted monitoring, scoring and exports.",
          ],
          [
            "Business",
            "Discuss live supervision, staff access and organization branding.",
          ],
          [
            "Enterprise",
            "Discuss custom capacity, retention and deployment needs.",
          ],
        ].map(([n, d], i) => (
          <article className="panel stack" key={n}>
            <h2>{n}</h2>
            <p>{d}</p>
            <a className="btn primary" href={i ? "#/sales" : "#/register"}>
              {i ? "Contact sales" : "Start free trial"}
            </a>
          </article>
        ))}
      </div>
    </section>
  );
}
export function Checker() {
  const [result, set] = useState<Row>();
  const [busy, wait] = useState(false);
  async function test() {
    wait(true);
    const times = [];
    try {
      for (let i = 0; i < 3; i++) {
        const start = performance.now();
        await api("health");
        times.push(Math.round(performance.now() - start));
      }
    } catch {
      times.length = 0;
    }
    const m = navigator.mediaDevices;
    const devices = await m?.enumerateDevices().catch(() => []);
    set({
      "Browser and OS": navigator.userAgent,
      Connection: times.length ? times.join(" / ") + " ms" : "Unavailable",
      Webcam: devices?.some((d) => d.kind === "videoinput")
        ? "Detected"
        : "Not detected or hidden",
      Microphone: devices?.some((d) => d.kind === "audioinput")
        ? "Detected"
        : "Not detected or hidden",
      "Screen sharing":
        m?.getDisplayMedia !== undefined ? "Supported" : "Unavailable",
      Fullscreen: document.fullscreenEnabled ? "Supported" : "Unavailable",
      "WebM recording": window.MediaRecorder?.isTypeSupported("video/webm")
        ? "Supported"
        : "Unavailable",
      "Live video": window.RTCPeerConnection ? "Supported" : "Unavailable",
    });
    wait(false);
  }
  return (
    <div className="stack">
      <p>
        This check measures three connections and available browser features. No
        devices will be activated.
      </p>
      <button className="primary" disabled={busy} onClick={test}>
        {busy ? "Checking…" : "Run system check"}
      </button>
      {result &&
        Object.entries(result).map(([key, value]) => (
          <div className="line detail" key={key}>
            <strong>{key}</strong>
            <span>{value}</span>
          </div>
        ))}
    </div>
  );
}
function Status() {
  const x = useData<Row>("health", 30000);
  return (
    <>
      {x.wait || (
        <div className="stack">
          <p>
            API and database reachable. Last checked{" "}
            {new Date(x.data!.server * 1000).toLocaleTimeString()}.
          </p>
          <p>External providers and media paths are not checked here.</p>
          <button onClick={x.reload}>Check again</button>
        </div>
      )}
    </>
  );
}
export function PublicPage({ page }: { page: string }) {
  const [received, set] = useState("");
  if (!page) return <Home />;
  if (page === "pricing") return <Pricing />;
  if (page === "faq") return <FAQ />;
  const entry = copy[page];
  const isDemo = page === "demo";
  return (
    <section className="narrow article">
      <span className="overline">EXAMSENTINEL AI</span>
      <h1>
        {entry?.[0] ||
          (
            {
              status: "Service status",
              check: "System check",
              sales: "Contact sales",
              demo: "Book a demo",
            } as Row
          )[page] ||
          "Page not found"}
      </h1>
      {entry ? (
        entry
          .slice(1)
          .map((x, i) => (i % 2 ? <p key={i}>{x}</p> : <h3 key={i}>{x}</h3>))
      ) : page === "check" ? (
        <Checker />
      ) : page === "status" ? (
        <Status />
      ) : ["sales", "demo"].includes(page) ? (
        received ? (
          <p role="status">
            Request recorded. Your reference is {received}.{" "}
            {isDemo && "A time has not yet been confirmed."}
          </p>
        ) : (
          <Form
            button={isDemo ? "Request a demo" : "Send request"}
            submit={async (b) =>
              set(
                (
                  await api("contact", {
                    ...b,
                    purpose: isDemo ? "Demo" : "Sales",
                  })
                ).reference,
              )
            }
          >
            <Field name="name" label="Full name" />
            <Field name="email" label="Work email" type="email" />
            <Area
              name="message"
              label={
                isDemo
                  ? "Preferred date, time zone and team needs"
                  : "How can we help?"
              }
            />
          </Form>
        )
      ) : (
        <a href="#/">Return home</a>
      )}
      {entry && (
        <div className="row">
          <a className="btn primary" href="#/register">
            Get started <ArrowRight />
          </a>
          <a className="btn" href="#/sales">
            Contact sales
          </a>
        </div>
      )}
    </section>
  );
}
