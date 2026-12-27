import { KeyRound, Award, Printer } from "lucide-react";
import {
  api,
  useData,
  Row,
  act,
  Form,
  Field,
  notify,
  go,
  date,
  useApp,
} from "./core";
const keys = "auth/passkeys";
const supports = () =>
  !/^([0-9.]+|\[.*\])$/.test(location.hostname) &&
  !!window.PublicKeyCredential &&
  "parseRequestOptionsFromJSON" in PublicKeyCredential;
export function PasskeyLogin() {
  const { set } = useApp();
  return supports() ? (
    <button
      type="button"
      onClick={(e) => {
        const form = e.currentTarget.form!;
        const slug = form.elements.namedItem("slug") as HTMLInputElement;
        const email = form.elements.namedItem("email") as HTMLInputElement;
        if (!slug.reportValidity() || !email.reportValidity()) return;
        act(async () => {
          const opts = await api(keys + "/options", {
            slug: slug.value,
            email: email.value,
          });
          const credential = await navigator.credentials.get({
            publicKey: (PublicKeyCredential as any).parseRequestOptionsFromJSON(
              opts,
            ),
          });
          if (!credential) throw Error("Passkey sign-in cancelled");
          set(
            await api(keys + "/login", {
              credential,
              challenge: opts.challenge,
            }),
          );
          go("app");
        });
      }}
    >
      <KeyRound />
      Sign in with a passkey
    </button>
  ) : null;
}
export function Passkeys() {
  const entries = useData(keys);
  if (!supports()) return <p>Passkeys are unavailable in this browser.</p>;
  return (
    <div className="panel stack">
      <h3>Passkeys</h3>
      <p>
        Use device verification in place of a password and authenticator code.
      </p>
      {entries.wait ||
        entries.data?.map((k) => (
          <small key={k.id}>Registered {date(k.created)}</small>
        ))}
      <Form
        button="Register passkey"
        submit={async (b) => {
          const opts = await api(keys + "/enroll", b);
          const credential = await navigator.credentials.create({
            publicKey: (
              PublicKeyCredential as any
            ).parseCreationOptionsFromJSON(opts),
          });
          if (!credential) throw Error("Registration cancelled");
          await api(keys + "/register", {
            challenge: opts.challenge,
            credential,
          });
          entries.reload();
          notify("Passkey registered");
        }}
      >
        <Field
          label="Confirm password"
          type="password"
          name="password"
          autoComplete="current-password"
        />
      </Form>
      {!!entries.data?.length && (
        <Form
          button="Remove all passkeys"
          submit={async (b) => {
            if (confirm("Revoke all registered passkeys?")) {
              await api(keys + "/remove", b);
              entries.reload();
            }
          }}
        >
          <Field
            type="password"
            name="password"
            label="Confirm password for removal"
          />
        </Form>
      )}
    </div>
  );
}
export function Certificate({ code }: { code: string }) {
  const x = useData<Row>("certificates/" + code);
  return (
    <main className="narrow">
      {x.wait || (
        <div className="panel stack certificate">
          <Award size={60} />
          <span className="overline">VERIFIED CERTIFICATE</span>
          <h1>{x.data!.organization}</h1>
          <p>This certifies that</p>
          <h2>{x.data!.candidate}</h2>
          <p>passed the examination</p>
          <h2>{x.data!.exam}</h2>
          <hr />
          <p>Completed {date(x.data!.issued)}</p>
          <small>Reference {x.data!.reference}</small>
          <button onClick={() => window.print()}>
            <Printer />
            Print certificate
          </button>
        </div>
      )}
    </main>
  );
}
