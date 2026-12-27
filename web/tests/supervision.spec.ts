import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
// Generate only synthetic media in this isolated test profile.
test("Ultra • permission gate, local inference, live media, pausing and encrypted evidence", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(70000);
  const ctx = await browser.newContext({ baseURL });
  const user = await ctx.newPage();
  const synthetic = () => {
    async function generate(face: boolean) {
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 426;
      const g = canvas.getContext("2d")!;
      if (face) {
        const img = new Image();
        img.src = "/candidate.png";
        await img.decode();
        g.drawImage(img, 0, 0, 640, 426);
      }
      const draw = () => {
        g.fillStyle = "blue";
        g.fillRect(0, 391, 640, 35);
        g.fillStyle = "white";
        g.fillText("Synthetic test " + Date.now(), 0, 410);
      };
      draw();
      setInterval(draw, 100);
      const s = canvas.captureStream(10);
      if (face) {
        const audio = new AudioContext(),
          out = audio.createMediaStreamDestination(),
          osc = audio.createOscillator();
        osc.connect(out);
        osc.start();
        await audio.resume();
        s.addTrack(out.stream.getAudioTracks()[0]);
      }
      return s;
    }
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: () => generate(true),
    });
    Object.defineProperty(navigator.mediaDevices, "getDisplayMedia", {
      value: () => generate(false),
    });
  };
  await user.addInitScript(synthetic);
  const logs: string[] = [];
  for (const p of [page, user]) {
    p.on("pageerror", (e) => logs.push(e.message));
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 150));
    });
  }
  const post = async (path: string, data: any, csrf = "") => {
    const r = await page.request.post("/api/v1/" + path, {
      data,
      headers: { "X-CSRF": csrf },
    });
    if (!r.ok()) throw Error(await r.text());
    return r.json();
  };
  const slug = "org-" + randomUUID().slice(0, 7);
  const a = await post("auth/register", {
    slug,
    name: "Author",
    email: "owner@example.org",
    password: randomUUID(),
    organization: "Quality",
  });
  const { csrf } = await post("auth/verify", {
    token: a.local_link.split("/").pop(),
  });
  const add = (p: string, data: any = {}) => post(p, data, csrf);
  const c = await add("invitations", {
    name: "Learner",
    role: "candidate",
    email: "learner@example.org",
  });
  const proctor = await add("invitations", {
    name: "Proctor",
    role: "proctor",
    email: "proctor@example.org",
  });
  const members = await (await page.request.get("/api/v1/members")).json();
  const member = (role: string) => members.find((m: any) => m.role === role).id;
  const q = await add("questions", {
    kind: "Code",
    language: "Python",
    prompt: "Discuss",
    points: 1,
  });
  await add("questions/" + q.id + "/approve");
  const e = await add("exams", {
    title: "Monitored assessment",
    level: "Ultra",
    questions: [q.id],
    passing: 50,
    minutes: 10,
    objects: ["book"],
  });
  await add("exams/" + e.id + "/publish");
  const ass = await add("exams/" + e.id + "/assign", {
    candidate: member("candidate"),
    proctor: member("proctor"),
  });
  await add("assignments/" + ass.id + "/verify", {
    reason: "Checked in person",
  });
  await user.goto(c.local_link);
  await user.getByLabel(/Password/).fill(randomUUID());
  await user.getByText("Activate account").click();
  await user.getByText("Review instructions").click();
  await expect(user.getByText("Check camera & microphone")).toHaveCount(0);
  await user.getByLabel(/I consent/).check();
  await user.getByText("Check camera & microphone").click();
  await user.getByText("Share entire screen").click();
  await expect(user.getByText(/1 face/)).toBeVisible({ timeout: 15000 });
  await user.getByLabel(/I have read/).check();
  await user.getByText("Start examination").click();
  await user.getByText("Discuss").waitFor();
  await expect(user.locator(".monaco-editor").first()).toBeVisible();
  await user.locator(".monaco-editor .view-lines").first().click();
  await user.keyboard.type("answer");
  const companion = await browser.newContext({ baseURL });
  const mobile = await companion.newPage();
  await mobile.addInitScript(synthetic);
  const pairing = user.waitForResponse((r) => r.url().endsWith("/pair"));
  await user.getByRole("button", { name: "Secondary camera" }).click();
  await user.getByText("Generate private QR code").click();
  const qr = await (await pairing).json();
  await user.keyboard.press("Escape");
  await mobile.goto(qr.link);
  await mobile.getByLabel(/I agree to share/).check();
  await mobile.getByRole("button", { name: "Connect camera" }).click();
  await page.goto("/#/app/supervision");
  await page.getByText("Inspect session").click();
  await page.getByText("View live streams").click();
  await expect(page.getByText("Live connection · connected")).toBeVisible({
    timeout: 12000,
  });
  await expect
    .poll(() =>
      page
        .locator("video")
        .evaluateAll((videos) => videos.filter((v) => v.videoWidth > 0).length),
    )
    .toBeGreaterThanOrEqual(3);
  await page.getByRole("button", { name: "pause", exact: true }).click();
  await page.getByLabel("Reason for pause").fill("Connectivity check");
  await page.getByText("Confirm pause").click();
  await expect(user.getByText("Session paused by proctor")).toBeVisible({
    timeout: 9000,
  });
  await page.getByRole("button", { name: "resume", exact: true }).click();
  await page.getByLabel("Reason for resume").fill("Verified");
  await page.getByText("Confirm resume").click();
  await expect(user.getByText("Discuss")).toBeVisible({ timeout: 9000 });
  await expect(page.getByText(/Recording ·/)).toBeVisible({ timeout: 20000 });
  await expect
    .poll(() =>
      page
        .locator("video[src]")
        .evaluateAll((v) => v.filter((x) => x.videoWidth > 0).length),
    )
    .toEqual(2);
  await user.getByText("Submit examination").click();
  await user.getByText("Confirm submission").click();
  await expect(user.getByText("Submission receipt")).toBeVisible();
  await expect(mobile.getByText("Camera session closed")).toBeVisible({
    timeout: 16000,
  });
  await companion.close();
  expect(logs).toEqual([]);
  await ctx.close();
});
