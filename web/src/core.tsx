import React, {
  useEffect,
  useState,
  useRef,
  createContext,
  useContext,
} from "react";
import {
  X,
  LoaderCircle,
  Inbox,
  CheckCircle,
  AlertCircle,
  Moon,
  Sun,
} from "lucide-react";
export type Row = Record<string, any>;
export type Session = { user: Row; org: Row; csrf: string };
type Context = {
  me: Session | null;
  set: (v: Session | null) => void;
  theme: boolean;
  toggle: () => void;
};
export const AppContext = createContext<Context>(null!);
export const useApp = () => useContext(AppContext);
export const url = "/api/v1/";
let csrf = "";
export function setCsrf(s: string) {
  csrf = s;
}
export class Failure extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function api<T = any>(path: string, body?: unknown): Promise<T> {
  const media = body instanceof Blob;
  const res = await fetch(
    url + path,
    body === undefined
      ? { cache: "no-store" }
      : {
          method: "POST",
          headers: {
            "Content-Type": media ? "video/webm" : "application/json",
            "X-CSRF": csrf,
          },
          body: media ? body : JSON.stringify(body),
        },
  );
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const d = data?.detail;
    if (res.status === 401 && csrf && path !== "auth/login")
      window.dispatchEvent(new Event("expired"));
    throw new Failure(
      res.status,
      typeof d === "string"
        ? d
        : d?.[0]
          ? d[0].loc.slice(1).join(" ") + " • " + d[0].msg
          : "Request failed. Please retry.",
    );
  }
  return data;
}
export function go(path: string) {
  location.hash = "/" + path;
}
export function useRoute() {
  const [path, set] = useState(location.hash.slice(2));
  useEffect(() => {
    function change() {
      set(location.hash.slice(2));
      window.scrollTo(0, 0);
    }
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  return path.split("/");
}
export const notify = (message: string, bad = false) =>
  window.dispatchEvent(new CustomEvent("toast", { detail: { message, bad } }));
export function Toast() {
  const [data, set] = useState<Row>();
  useEffect(() => {
    let timer: number;
    function listen(e: Event) {
      set((e as CustomEvent).detail);
      clearTimeout(timer);
      timer = window.setTimeout(() => set(undefined), 4400);
    }
    window.addEventListener("toast", listen);
    return () => window.removeEventListener("toast", listen);
  }, []);
  return data ? (
    <div role="alert" className={"toast " + (data.bad ? "error" : "")}>
      {data.bad ? <AlertCircle /> : <CheckCircle />}
      {data.message}
      <button
        className="icon"
        aria-label="Dismiss"
        onClick={() => set(undefined)}
      >
        <X />
      </button>
    </div>
  ) : null;
}
export async function act(callback: () => Promise<any>, message?: string) {
  try {
    await callback();
    if (message) notify(message);
  } catch (e) {
    notify((e as Error).message, true);
  }
}
export function useData<T = Row[]>(path: string, interval = 0) {
  const [data, set] = useState<T>();
  const [error, fail] = useState("");
  const reload = () =>
    api<T>(path)
      .then((x) => {
        set(x);
        fail("");
      })
      .catch((e) => fail(e.message));
  useEffect(() => {
    let live = true;
    set(undefined);
    const fetchData = () =>
      api<T>(path)
        .then((x) => {
          if (live) {
            set(x);
            fail("");
          }
        })
        .catch((e) => {
          if (live) fail(e.message);
        });
    fetchData();
    const handle = interval ? setInterval(fetchData, interval) : undefined;
    return () => {
      live = false;
      clearInterval(handle);
    };
  }, [path, interval]);
  return {
    data,
    reload,
    error,
    wait: error ? (
      <div role="alert" className="empty">
        {error}
        <button onClick={reload}>Retry</button>
      </div>
    ) : data === undefined ? (
      <div className="skeleton" aria-label="Loading" role="status" />
    ) : null,
  };
}
export function Form({
  submit,
  children,
  button = "Save",
  className = "",
  disabled = false,
}: {
  submit: (d: any) => Promise<any>;
  children: React.ReactNode;
  button?: React.ReactNode;
  className?: string;
  disabled?: boolean;
}) {
  const [busy, set] = useState(false),
    [error, fail] = useState("");
  return (
    <form
      className={"stack " + className}
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        set(true);
        fail("");
        try {
          await submit(Object.fromEntries(new FormData(e.currentTarget)));
        } catch (err) {
          fail((err as Error).message);
        } finally {
          set(false);
        }
      }}
    >
      {children}
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      <button disabled={disabled || busy} className="primary" type="submit">
        {busy ? <LoaderCircle className="spin" /> : button}
      </button>
    </form>
  );
}
export function Field({
  label,
  required = true,
  ...props
}: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label>
      {label}
      <input required={required} {...props} />
    </label>
  );
}
export function Select({
  label,
  options,
  ...props
}: {
  label: string;
  options: (string | [string, string])[];
} & React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <label>
      {label}
      <select {...props}>
        {options.map((x) =>
          typeof x === "string" ? (
            <option key={x}>{x}</option>
          ) : (
            <option key={x[0]} value={x[0]}>
              {x[1]}
            </option>
          ),
        )}
      </select>
    </label>
  );
}
export function Area({
  label,
  required = true,
  ...props
}: { label: string } & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <label>
      {label}
      <textarea rows={4} required={required} {...props} />
    </label>
  );
}
export function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
    return () => ref.current?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={wide ? "wide" : ""}
      onCancel={close}
    >
      <div className="line">
        <h2>{title}</h2>
        <button
          type="button"
          className="icon"
          aria-label="Close"
          onClick={close}
        >
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="empty">
      <Inbox size={32} />
      {children}
    </div>
  );
}
export function Brand({ home = "" }: { home?: string }) {
  return (
    <a className="brand" href={"#/" + home}>
      <img src="/mark.svg" alt="" />
      ExamSentinel<span>AI</span>
    </a>
  );
}
export function Theme() {
  const { theme, toggle } = useApp();
  return (
    <button
      className="icon"
      aria-label={theme ? "Light mode" : "Dark mode"}
      onClick={toggle}
    >
      {theme ? <Sun /> : <Moon />}
    </button>
  );
}
export const date = (n: number) =>
  n ? new Date(n * 1000).toLocaleString() : "—";
export const time = (s: number) =>
  [
    Math.floor(Math.max(s, 0) / 3600),
    Math.floor((Math.max(s, 0) % 3600) / 60),
    Math.floor(Math.max(s, 0) % 60),
  ]
    .map((x) => ("0" + x).slice(-2))
    .join(":");
export function download(name: string, text: string, type = "text/csv") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function csv(rows: Row[], keys: string[], name: string) {
  const quote = (v: any) => {
    let s = Array.isArray(v) ? v.join("|") : String(v ?? "");
    return (
      '"' + (/^[\s=+\-@]/.test(s) ? "'" : "") + s.replaceAll('"', '""') + '"'
    );
  };
  download(
    name + ".csv",
    [
      keys.join(","),
      ...rows.map((x) => keys.map((k) => quote(x[k])).join(",")),
    ].join("\r\n"),
  );
}
