import { useEffect, useState, useRef } from "react";
import { api, Row, url, notify } from "./core";
export type Devices = { camera?: MediaStream; screen?: MediaStream };
export function stop(d: Devices) {
  [d.camera, d.screen].forEach((s) => s?.getTracks().forEach((t) => t.stop()));
}
export function status(d: Devices) {
  const live = (t?: MediaStreamTrack) =>
    t?.readyState === "live" && !t.muted && t.enabled;
  return {
    camera: live(d.camera?.getVideoTracks()[0]),
    microphone: live(d.camera?.getAudioTracks()[0]),
    screen: live(d.screen?.getVideoTracks()[0]),
  };
}
export function Feed({ stream }: { stream: MediaStream }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    ref.current!.srcObject = stream;
  }, [stream]);
  return <video ref={ref} autoPlay muted playsInline />;
}
export async function camera() {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia)
    throw Error(
      "Camera and microphone access requires HTTPS in a supported desktop browser.",
    );
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: {
        width: { ideal: 640 },
        height: { ideal: 480 },
        frameRate: { ideal: 15 },
      },
    });
  } catch (e) {
    const name = (e as DOMException)?.name;
    if (name === "NotAllowedError" || name === "SecurityError")
      throw Error(
        "Camera or microphone permission is blocked. Allow both for this site and retry.",
      );
    if (name === "NotReadableError" || name === "AbortError")
      throw Error(
        "Could not start the camera. Close Zoom, Teams, another browser tab, or any camera app, then retry.",
      );
    throw Error("Could not start the camera and microphone. Check your device and retry.");
  }
}
export async function screen() {
  if (!window.isSecureContext || !navigator.mediaDevices?.getDisplayMedia)
    throw Error(
      "Screen sharing is unavailable on this device. Use desktop Chrome or Edge for this exam.",
    );
  const s = await navigator.mediaDevices.getDisplayMedia({
    video: { frameRate: { ideal: 5 } },
    audio: false,
  });
  const source = s.getVideoTracks()[0].getSettings().displaySurface;
  if (source && source !== "monitor") {
    stop({ screen: s });
    throw Error("Select your entire screen.");
  }
  return s;
}
export async function vision(advanced: boolean, threshold: number) {
  const { FilesetResolver, FaceDetector, ObjectDetector } =
    await import("@mediapipe/tasks-vision");
  const loader = await FilesetResolver.forVisionTasks("/wasm");
  const face = await FaceDetector.createFromOptions(loader, {
    baseOptions: { modelAssetPath: "/face.tflite" },
    minDetectionConfidence: threshold,
  });
  const object = advanced
    ? await ObjectDetector.createFromOptions(loader, {
        baseOptions: { modelAssetPath: "/objects.tflite" },
        scoreThreshold: threshold,
      })
    : null;
  return {
    face,
    object,
    close() {
      face.close();
      object?.close();
    },
  };
}
function brightness(video: HTMLVideoElement) {
  const c = document.createElement("canvas");
  c.width = 32;
  c.height = 24;
  const ctx = c.getContext("2d")!;
  ctx.drawImage(video, 0, 0, 32, 24);
  const data = ctx.getImageData(0, 0, 32, 24).data;
  let sum = 0;
  for (let i = 1; i < data.length; i += 4) sum += data[i];
  return Math.round(sum / 768);
}
export async function calibrate(s: MediaStream, threshold: number) {
  const v = document.createElement("video");
  v.muted = true;
  v.srcObject = s;
  const audio = new AudioContext(),
    a = audio.createAnalyser();
  audio.createMediaStreamSource(s).connect(a);
  let model;
  try {
    await v.play();
    model = await vision(false, threshold);
    const frames = new Uint8Array(a.fftSize);
    let peak = 0;
    for (let i = 0; i < 10; i++) {
      await new Promise((r) => setTimeout(r, 100));
      a.getByteTimeDomainData(frames);
      for (const x of frames) peak = Math.max(peak, Math.abs(x - 128));
    }
    const light = brightness(v),
      count = model.face.detect(v).detections.length;
    return {
      ok: count === 1 && light > 30 && peak > 0,
      detail:
        v.videoWidth +
        " × " +
        v.videoHeight +
        " · " +
        count +
        " face(s) · " +
        (light > 30 ? "Lighting OK" : "Add more light") +
        " · " +
        (peak === 0
          ? "No microphone input. Speak and retry."
          : peak > 110
            ? "Loud input"
            : "Audio detected"),
    };
  } finally {
    v.srcObject = null;
    model?.close();
    audio.close();
  }
}
type Report = (kind: string, confidence?: number, duration?: number) => void;
export function analyze(d: Devices, p: Row, report: Report) {
  const v = document.createElement("video");
  v.srcObject = d.camera!;
  v.muted = true;
  const ctx = new AudioContext(),
    a = ctx.createAnalyser(),
    samples = new Uint8Array(1024);
  ctx.createMediaStreamSource(d.camera!).connect(a);
  let model: Awaited<ReturnType<typeof vision>> | undefined,
    absent = 0,
    away = 0,
    last = -1,
    noise = 0,
    disposed = false;
  v.play()
    .then(() =>
      vision(p.level !== "Standard" && p.objects.length > 0, p.threshold),
    )
    .then((m) => {
      if (disposed) m.close();
      else model = m;
    })
    .catch(() => report("model unavailable"));
  const loop = setInterval(() => {
    if (!model || v.readyState < 2) return;
    try {
      if (v.currentTime === last) report("camera frozen");
      last = v.currentTime;
      if (brightness(v) < 30) report("camera dark");
      const faces = model.face.detect(v).detections;
      absent = faces.length ? 0 : absent + 2;
      if (absent >= 6)
        report(
          absent >= 30 ? "prolonged absence" : "face absent",
          undefined,
          absent,
        );
      if (faces.length > 1)
        report("multiple faces", faces[1].categories[0].score);
      const pts = faces[0]?.keypoints;
      if (pts?.length >= 3) {
        const [l, r, n] = pts;
        const offset =
          (n.x - (l.x + r.x) / 2) / Math.max(0.03, Math.abs(l.x - r.x));
        away = Math.abs(offset) > 0.32 ? away + 2 : 0;
        if (away >= 6) report("orientation away", undefined, away);
      }
      model.object?.detect(v).detections.forEach((o) => {
        const { categoryName, score } = o.categories[0];
        if (p.objects.includes(categoryName)) report(categoryName, score);
      });
      a.getByteTimeDomainData(samples);
      noise = samples.some((x) => Math.abs(x - 128) > 85) ? noise + 2 : 0;
      if (noise >= 6) report("audio noise", undefined, noise);
    } catch {
      report("model unavailable");
    }
  }, 2000);
  return () => {
    disposed = true;
    clearInterval(loop);
    model?.close();
    v.srcObject = null;
    ctx.close();
  };
}
export function record(
  id: string,
  d: Devices,
  elapsed: () => number,
  report: Report,
) {
  let ended = false;
  const active: MediaRecorder[] = [];
  function start(s: MediaStream, kind: string) {
    if (ended || !s.active) return;
    const offset = Math.max(0, elapsed());
    try {
      const rec = new MediaRecorder(s, {
        mimeType: "video/webm",
        videoBitsPerSecond: kind === "screen" ? 650000 : 400000,
        audioBitsPerSecond: 48000,
      });
      active.push(rec);
      rec.ondataavailable = async ({ data }) => {
        if (data.size < 100) return;
        for (let i = 0; i < 5; i++) {
          try {
            await api(
              "attempts/" + id + "/media/" + kind + "?offset=" + offset,
              data,
            );
            if (i) report("recording restored");
            return;
          } catch {
            if (!i) report("recording failed");
            await new Promise((r) => setTimeout(r, 1000 * 2 ** i));
          }
        }
        notify(
          "Recording upload failed. Your answers are saved separately.",
          true,
        );
      };
      rec.onstop = () => {
        active.splice(active.indexOf(rec), 1);
        start(s, kind);
      };
      rec.start();
      setTimeout(() => {
        if (rec.state === "recording") rec.stop();
      }, 12000);
    } catch {
      report("recording failed");
    }
  }
  start(d.camera!, "camera");
  start(d.screen!, "screen");
  return () => {
    ended = true;
    active.forEach((r) => {
      if (r.state === "recording") r.stop();
    });
  };
}
export function useLive(
  id: string,
  devices?: Devices,
  staff = false,
  secondary = false,
) {
  const [feeds, set] = useState<MediaStream[]>([]),
    [state, change] = useState("Waiting for connection");
  useEffect(() => {
    if (!id || (!staff && !devices?.camera)) return;
    let peer: RTCPeerConnection | undefined,
      socket: WebSocket,
      timer: number,
      closed = false;
    let iceServers: RTCIceServer[] = [];
    const open = () => {
      if (closed) return;
      socket = new WebSocket(
        (location.protocol === "https:" ? "wss://" : "ws://") +
          location.host +
          url +
          "live/" +
          id +
          (secondary ? "?secondary=1" : ""),
      );
      const send = (msg: Row) => {
        if (socket.readyState === 1) socket.send(JSON.stringify(msg));
      };
      const connect = () => {
        peer?.close();
        const pc = (peer = new RTCPeerConnection({ iceServers }));
        pc.onicecandidate = (e) => {
          if (e.candidate) send({ type: "ice", candidate: e.candidate });
        };
        pc.ontrack = (e) => {
          if (e.streams[0])
            set((prev) => [
              ...prev.filter((x) => x.id !== e.streams[0].id),
              e.streams[0],
            ]);
        };
        pc.onconnectionstatechange = () => {
          if (pc === peer) change(pc.connectionState);
        };
        return pc;
      };
      socket.onmessage = async (e) => {
        const msg = JSON.parse(e.data);
        try {
          if (msg.type === "config") {
            iceServers = msg.ice;
            change("Waiting for peer");
            return;
          }
          if (msg.type === "ready" && staff) {
            set([]);
            const pc = connect();
            pc.addTransceiver("audio", { direction: "recvonly" });
            pc.addTransceiver("video", { direction: "recvonly" });
            pc.addTransceiver("video", { direction: "recvonly" });
            await pc.setLocalDescription(await pc.createOffer());
            send(pc.localDescription!);
          } else if (msg.type === "offer" && !staff) {
            const pc = connect();
            await pc.setRemoteDescription(msg);
            for (const stream of [devices?.camera, devices?.screen])
              stream
                ?.getTracks()
                .forEach((track) => pc.addTrack(track, stream));
            await pc.setLocalDescription(await pc.createAnswer());
            send(pc.localDescription!);
          } else if (msg.type === "answer")
            await peer?.setRemoteDescription(msg);
          else if (msg.type === "ice")
            await peer?.addIceCandidate(msg.candidate);
          else if (msg.type === "left") {
            peer?.close();
            set([]);
            change("Peer left");
          }
        } catch {
          change("Media unavailable");
        }
      };
      socket.onclose = (e) => {
        peer?.close();
        set([]);
        if (!closed) {
          change("Disconnected");
          if (e.code === 4001 || e.code === 4000) {
            if (secondary && devices) {
              stop(devices);
              change("Camera session closed");
            }
          } else timer = window.setTimeout(open, 4000);
        }
      };
    };
    open();
    return () => {
      closed = true;
      clearTimeout(timer);
      socket?.close();
      peer?.close();
    };
  }, [id, devices, staff, secondary]);
  return { feeds, state };
}
