import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
test("register a verified passkey and use it after logout", async ({
  page,
  context,
}) => {
  const dev = await context.newCDPSession(page);
  await dev.send("WebAuthn.enable");
  await dev.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  const slug = "key-" + randomUUID().slice(0, 5),
    password = randomUUID(),
    email = "tester@example.org";
  const res = await page.request.post("/api/v1/auth/register", {
    data: { organization: "School", slug, name: "Tester", email, password },
  });
  const { local_link } = await res.json();
  await page.goto(local_link);
  await page.getByText("Verify and continue").click();
  await page.getByRole("link", { name: "Account", exact: true }).click();
  await page.getByLabel("Confirm password", { exact: true }).fill(password);
  await page.getByText("Register passkey").click();
  await expect(page.getByText("Passkey registered")).toBeVisible();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.getByLabel("Organization ID").fill(slug);
  await page.getByLabel("Email address").fill(email);
  await page.getByText("Sign in with a passkey").click();
  await expect(page.getByText("Welcome, Tester")).toBeVisible();
});
