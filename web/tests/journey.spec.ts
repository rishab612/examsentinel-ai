import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";

test("public website and keyboard accessibility", async ({ page }) => {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await page.getByText("Trusted results.").waitFor();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: "../.local/home" + width + ".png" });
    expect(
      await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  const report = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(
    report.violations.map((v) => ({
      issue: v.id,
      nodes: v.nodes.map((n) => n.target),
    })),
  ).toEqual([]);
  await page.getByRole("button", { name: "Resources" }).click();
  await page.getByRole("link", { name: "System check" }).first().click();
  await page.getByText("Run system check").click();
  await expect(page.getByText("Browser and OS")).toBeVisible();
});
test("publish, assign, save offline, recover, grade, release", async ({
  page: admin,
  browser,
  baseURL,
}) => {
  const user = await browser.newContext({ baseURL });
  const candidate = await user.newPage();
  const errors: string[] = [];
  for (const p of [admin, candidate])
    p.on("pageerror", (e) => errors.push(e.message));
  const password = randomUUID(),
    slug = "qa-" + randomUUID().slice(0, 8);
  await admin.goto("/");
  await admin.getByText("Start free trial").first().click();
  await admin.getByLabel("Full name").fill("Exam Admin");
  await admin.getByLabel("Organization name").fill("University");
  await admin.getByLabel("Organization ID").fill(slug);
  await admin.getByLabel("Email address").fill("admin@example.org");
  await admin.getByLabel(/Password/).fill(password);
  await admin.getByRole("button", { name: "Create workspace" }).click();
  await admin.getByText("Open verification link").click();
  await admin.getByText("Verify and continue").click();
  await admin.getByText("Welcome, Exam").waitFor();
  await admin.screenshot({ path: "../.local/workspace.png" });
  await admin.getByRole("link", { name: "People" }).click();
  await admin.getByText("Invite member").click();
  await admin.getByLabel("Name", { exact: true }).fill("Candidate");
  await admin
    .getByLabel("Email", { exact: true })
    .fill("candidate@example.org");
  await admin.getByText("Create invitation").click();
  const link = await admin.getByLabel("Invitation link").inputValue();
  await admin.keyboard.press("Escape");
  await candidate.goto(link);
  await candidate.getByLabel(/Password/).fill(password);
  await candidate.getByText("Activate account").click();
  await candidate.getByText("No exams assigned yet").waitFor();
  await admin.getByRole("link", { name: "Question bank" }).click();
  await admin.getByText("Add question").click();
  await admin.getByLabel("Question", { exact: true }).fill("Two plus two?");
  await admin.getByLabel("Options, one per line").fill("3\n4");
  await admin.getByLabel("Correct answer").fill("4");
  await admin.getByText("Save question").click();
  admin.on("dialog", (d) => d.accept());
  await admin.getByRole("button", { name: "Approve" }).click();
  await admin.getByText("Approved ·", { exact: false }).waitFor();
  await admin.getByRole("link", { name: "Exams", exact: true }).first().click();
  await admin.getByText("Create exam").click();
  await admin.getByLabel("Exam title").fill("Arithmetic");
  await admin.getByLabel(/Two plus two/).check();
  await admin.getByText("Save draft").click();
  await admin.getByRole("button", { name: "Publish" }).click();
  await admin.getByRole("button", { name: "Assign" }).click();
  await admin.getByRole("button", { name: "Assign exam" }).click();
  await admin.getByRole("dialog").waitFor({ state: "hidden" });
  await candidate.reload();
  await candidate.getByText("Review instructions").click();
  await candidate.getByLabel(/I consent/).check();
  await candidate.getByLabel(/I have read/).check();
  await candidate.getByText("Start examination").click();
  await candidate.getByText("Two plus two?").waitFor();
  await candidate.screenshot({ path: "../.local/attempt.png" });
  await user.setOffline(true);
  await candidate.getByLabel("4", { exact: true }).check();
  await candidate.getByText(/Buffered in this tab|drafts buffered/).waitFor();
  await user.setOffline(false);
  await candidate.getByText("Saved", { exact: true }).waitFor();
  await candidate.reload();
  await expect(candidate.getByLabel("4", { exact: true })).toBeChecked();
  await candidate.getByText("Submit examination").click();
  await candidate.getByText("Confirm submission").click();
  await expect(candidate.getByText("Submission receipt")).toBeVisible();
  await admin.getByRole("link", { name: "Results" }).click();
  await admin.getByText("Open report").click();
  await admin.getByText("Publish result").click();
  await admin.getByRole("dialog").waitFor({ state: "hidden" });
  await candidate.getByText("Back to my exams").click();
  await candidate.getByText("View results").click();
  await candidate.getByText("Open report").click();
  await expect(candidate.getByText(/100.0%/)).toBeVisible();
  expect(errors).toEqual([]);
  await user.close();
});
