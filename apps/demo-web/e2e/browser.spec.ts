import { expect, test } from "@playwright/test";

test("works as an ordinary website", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).not.toHaveAttribute("data-native");
  await page.getByRole("link", { name: "#1100" }).tap();
  await expect(page).toHaveURL("/orders/1100");
  await expect(page.getByRole("heading", { name: "Ada Park" })).toBeVisible();
  await page.getByRole("button", { name: "Go back" }).tap();
  await expect(page).toHaveURL("/");
  await page.getByRole("link", { name: "Settings" }).tap();
  await expect(page).toHaveURL("/settings");
  await expect(page.getByText("A browser")).toBeVisible();
});

test("inside the app, a tap asks the app and Next.js opens its answer", async ({ browser }) => {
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
  await expect.poll(sent).toContainEqual({ type: "ready", protocol: 1 });

  const order = page.getByRole("link", { name: "#1099" });
  await order.dispatchEvent("touchstart");
  await expect.poll(sent).toContainEqual({ type: "prefetch", path: "/orders/1099" });
  await receive({ type: "prefetch", path: "/orders/1099" });
  await expect(page).toHaveURL("/");

  await order.tap();
  await expect
    .poll(sent)
    .toContainEqual({ type: "navigate", path: "/orders/1099", title: "Order 1099" });
  await expect(page).toHaveURL("/");

  const historyLength = await page.evaluate(() => history.length);
  expect(await sent()).not.toContainEqual({ type: "opened" });
  await receive({ type: "open", path: "/orders/1099" });
  await expect(page).toHaveURL("/orders/1099");
  await expect.poll(sent).toContainEqual({ type: "opened" });
  // Going back must never show the page the webview was on before.
  expect(await page.evaluate(() => history.length)).toBe(historyLength);

  const actions = [{ label: "Next order", icon: "chevron.down" }];
  await expect.poll(sent).toContainEqual({ type: "header", title: "Order 1099", actions });
  await receive({ type: "action", label: "Next order" });
  await expect
    .poll(sent)
    .toContainEqual({ type: "navigate", path: "/orders/1098", title: "Order 1098" });
  await expect(page).toHaveURL("/orders/1099");

  await page.getByRole("button", { name: "Go back" }).tap();
  await expect.poll(sent).toContainEqual({ type: "back" });
  await expect(page).toHaveURL("/orders/1099");

  await receive({ type: "open", path: "/settings" });
  await expect(page.getByText("The app")).toBeVisible();
  await expect.poll(sent).toContainEqual({ type: "header", actions: [] });
  await context.close();
});

test("inside the app, a reloaded page can go back to where it was", async ({ browser }) => {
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
  const scrollTo = (y: number) =>
    page.evaluate(
      (detail) => window.dispatchEvent(new CustomEvent("nextshell:message", { detail })),
      { type: "scroll", y },
    );

  await page.goto("/");
  await expect.poll(sent).toContainEqual({ type: "ready", protocol: 1 });
  await scrollTo(1200);
  await expect.poll(sent).toContainEqual({ type: "opened" });
  expect(await page.evaluate(() => window.scrollY)).toBe(1200);
  await expect.poll(sent).toContainEqual({ type: "scroll", y: 1200 });

  // A page that has become shorter shows anyway, scrolled as far as it goes.
  await page.reload();
  await expect.poll(sent).toContainEqual({ type: "ready", protocol: 1 });
  await scrollTo(1_000_000);
  await expect.poll(sent).toContainEqual({ type: "opened" });
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(1200);
  await context.close();
});

test("going back restores the scroll position", async ({ page }) => {
  await page.goto("/");
  const link = page.getByRole("link", { name: "#1050" });
  await link.scrollIntoViewIfNeeded();
  const scrollY = await page.evaluate(() => window.scrollY);
  expect(scrollY).toBeGreaterThan(0);
  await link.tap();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page).toHaveURL("/orders/1050");
  await page.goBack();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(scrollY);
});

test("inside the app, a row is highlighted by a press but not by a scroll", async ({ browser }) => {
  const context = await browser.newContext({ userAgent: "Test NextShell/1", hasTouch: true });
  const page = await context.newPage();
  await page.goto("/");
  const row = page.getByRole("link", { name: "#1099" });
  const pointer = (type: string, clientY: number) =>
    row.dispatchEvent(type, { pointerType: "touch", isPrimary: true, clientX: 50, clientY });
  await expect(page.locator("html")).toHaveAttribute("data-native", "");
  await page.waitForLoadState("networkidle");

  await pointer("pointerdown", 100);
  await expect(row).toHaveAttribute("data-pressed", "");
  await pointer("pointermove", 120);
  await expect(row).not.toHaveAttribute("data-pressed");

  // The finger pauses, then moves a little.
  await page.waitForTimeout(300);
  await pointer("pointermove", 121);
  await page.waitForTimeout(300);
  await expect(row).not.toHaveAttribute("data-pressed");
  await pointer("pointercancel", 121);

  // A scroll that starts at once never highlights the row.
  await pointer("pointerdown", 100);
  await pointer("pointercancel", 100);
  await page.waitForTimeout(300);
  await expect(row).not.toHaveAttribute("data-pressed");

  // A quick tap highlights it briefly.
  await pointer("pointerdown", 100);
  await pointer("pointerup", 100);
  await expect(row).toHaveAttribute("data-pressed", "");
  await expect(row).not.toHaveAttribute("data-pressed");
  await context.close();
});
