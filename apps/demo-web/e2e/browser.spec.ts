import { expect, test } from "@playwright/test";

test("works as an ordinary website", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).not.toHaveAttribute("data-native");
  await page.getByRole("link", { name: "#1100" }).tap();
  await expect(page).toHaveURL("/orders/1100");
  await expect(page.getByRole("heading", { name: "Ada Park" })).toBeVisible();
  await page.getByRole("link", { name: "Orders" }).tap();
  await expect(page.getByRole("heading", { name: "Orders" })).toBeVisible();
});

test("inside the shell, a tap asks native to navigate", async ({ browser }) => {
  const context = await browser.newContext({ userAgent: "Test NextShell/1", hasTouch: true });
  const page = await context.newPage();
  await page.addInitScript(() => {
    const sent: string[] = [];
    Object.assign(window, {
      sent,
      ReactNativeWebView: { postMessage: (m: string) => sent.push(m) },
    });
  });
  const sent = () =>
    page.evaluate(() => (window as unknown as { sent: string[] }).sent.map((m) => JSON.parse(m)));
  const receive = (detail: object) =>
    page.evaluate(
      (d) => window.dispatchEvent(new CustomEvent("nextshell:message", { detail: d })),
      detail,
    );

  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-native", "");
  await expect(page.locator("nav")).toBeHidden();
  await expect.poll(sent).toContainEqual({ type: "ready", protocol: 1, path: "/" });

  await receive({
    type: "init",
    protocol: 1,
    platform: "ios",
    screenId: "root",
    capabilities: ["navigate"],
  });
  await page.getByRole("link", { name: "#1099" }).tap();
  await expect
    .poll(sent)
    .toContainEqual({ type: "navigate", path: "/orders/1099", title: "Order 1099" });
  await expect(page).toHaveURL("/");

  await receive({ type: "replace", path: "/orders/1098" });
  await expect(page).toHaveURL("/orders/1098");
  await context.close();
});
