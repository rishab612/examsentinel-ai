import { useEffect, useState } from "react";
import { api, act, Row, Brand, Modal } from "./core";
import { Devices, Feed, useLive, stop } from "./media";

export function Pair({ id, close }: { id: string; close: () => void }) {
  const [result, set] = useState<Row>(),
    [busy, work] = useState(false);
  return (
    <Modal title="Pair a secondary camera" close={close}>
      <div className="stack">
        <p>
          Use only if arranged with your proctor. The second camera is shared
          live with an authorized supervisor. It is not recorded. Request an
          alternative through Help at any time.
        </p>
        <p>
          Position the phone as agreed with your proctor. Keep its screen awake
          and leave private content outside the frame.
        </p>
        {result && (
          <>
            <img
              style={{ width: "min(100%,300px)", margin: "auto" }}
              src={result.qr}
              alt="Single-use camera pairing code"
            />
            <p>
              Scan within two minutes. Keep this link private. A second device
              needs an HTTPS deployment reachable from the phone.
            </p>
            <button
              onClick={() =>
                act(
                  () => navigator.clipboard.writeText(result.link),
                  "Pairing link copied",
                )
              }
            >
              Copy pairing link
            </button>
          </>
        )}
        <button
          className="primary"
          disabled={busy}
          onClick={() =>
            act(async () => {
              work(true);
              try {
                set(await api("attempts/" + id + "/pair", {}));
              } finally {
                work(false);
              }
            })
          }
        >
          {result
            ? "Replace code and disconnect previous camera"
            : "Generate private QR code"}
        </button>
      </div>
    </Modal>
  );
}

export function Companion({ id, token }: { id: string; token: string }) {
  const [device, set] = useState<Devices>(),
    [title, name] = useState(""),
    [ready, consent] = useState(false),
    [busy, work] = useState(false);
  const live = useLive(device ? id : "", device, false, true);
  useEffect(
    () => () => {
      if (device) stop(device);
    },
    [device],
  );
  return (
    <main className="narrow stack">
      <Brand />
      <h1>Secondary camera</h1>
      {device ? (
        <>
          <h2>{title}</h2>
          <Feed stream={device.camera!} />
          <p role="status">{live.state}</p>
          <button onClick={() => set(undefined)}>Stop camera</button>
        </>
      ) : (
        <>
          <p>
            Only your camera will be shared live for the linked Ultra exam. Keep
            the phone positioned as agreed. Audio and recording are off on this
            device. You can stop at any time. Ask the exam team for an
            alternative if needed.
          </p>
          <label>
            <input
              type="checkbox"
              checked={ready}
              onChange={(e) => consent(e.target.checked)}
            />
            I agree to share this camera live with the assigned supervisor.
          </label>
          <button
            className="primary"
            disabled={!ready || busy}
            onClick={() =>
              act(async () => {
                work(true);
                try {
                  if (!title) {
                    const result = await api("companion/" + id, {
                      token,
                      consent: ready,
                    });
                    name(result.title);
                    history.replaceState(null, "", "#/companion/" + id);
                  }
                  const camera = await navigator.mediaDevices.getUserMedia({
                    video: { facingMode: { ideal: "environment" } },
                    audio: false,
                  });
                  camera.getVideoTracks()[0].onended = () => set(undefined);
                  set({ camera });
                } finally {
                  work(false);
                }
              })
            }
          >
            {title ? "Reconnect camera" : "Connect camera"}
          </button>
        </>
      )}
    </main>
  );
}
