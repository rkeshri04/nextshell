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

  const actions = [
    { label: "Edit", icon: "pencil" },
    { label: "Next order", icon: "chevron.down" },
  ];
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

test("saving an order in a browser updates the order and the list", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "#1090" }).tap();
  await page.getByRole("link", { name: "Edit order" }).tap();
  await expect(page).toHaveURL("/orders/1090/edit");
  const customer = `Test ${Date.now()}`;
  await page.getByLabel("Customer").fill("");
  await page.getByRole("button", { name: "Save" }).tap();
  await expect(page.getByText("Couldn’t save")).toBeVisible();
  await page.getByLabel("Customer").fill(customer);
  await page.getByRole("button", { name: "Save" }).tap();
  await expect(page).toHaveURL("/orders/1090");
  await expect(page.getByRole("heading", { name: customer })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("link", { name: `${customer} #1090` })).toBeVisible();
});

test("inside the app, saving in a sheet refreshes the other pages", async ({ browser }) => {
  const context = await browser.newContext({ userAgent: "Test NextShell/1", hasTouch: true });
  await context.addInitScript(() => {
    const sent: string[] = [];
    Object.assign(window, {
      sent,
      ReactNativeWebView: { postMessage: (m: string) => sent.push(m) },
    });
  });
  const list = await context.newPage();
  const sheet = await context.newPage();
  const sentBy = (page: typeof list) =>
    page.evaluate(() => (window as unknown as { sent: string[] }).sent.map((m) => JSON.parse(m)));
  const send = (page: typeof list, detail: object) =>
    page.evaluate(
      (d) => window.dispatchEvent(new CustomEvent("nextshell:message", { detail: d })),
      detail,
    );

  await list.goto("/");
  await expect.poll(() => sentBy(list)).toContainEqual({ type: "ready", protocol: 1 });
  await sheet.goto("/orders/1080/edit");
  await expect(sheet.getByRole("button", { name: "Save" })).toBeHidden();
  const customer = `Test ${Date.now()}`;
  await sheet.getByLabel("Customer").fill(customer);
  await expect.poll(() => sentBy(sheet)).toContainEqual({ type: "ready", protocol: 1 });
  await send(sheet, { type: "action", label: "Save" });

  const saved = { type: "broadcast", name: "orders" };
  await expect.poll(() => sentBy(sheet)).toContainEqual({ type: "back" });
  const messages = await sentBy(sheet);
  expect(messages).toContainEqual({ type: "haptic", style: "success" });
  expect(messages).toContainEqual(saved);
  await expect(list.getByRole("link", { name: customer })).toBeHidden();
  await send(list, saved);
  await expect(list.getByRole("link", { name: customer })).toBeVisible();
  await context.close();
});

test("inside the app, a tap outside a field or a drag down closes the keyboard", async ({
  browser,
}) => {
  const context = await browser.newContext({ userAgent: "Test NextShell/1", hasTouch: true });
  const page = await context.newPage();
  await page.goto("/orders/new");
  await page.waitForLoadState("networkidle");
  const field = page.getByLabel("Customer");
  const drag = (selector: string, distance: number) =>
    page.locator(selector).evaluate((target, distance) => {
      const fire = (type: string, clientY: number) => {
        const event = new Event(type, { bubbles: true });
        const touches = type === "touchend" ? [] : [{ clientX: 50, clientY }];
        target.dispatchEvent(Object.assign(event, { touches }));
      };
      fire("touchstart", 300);
      if (distance) fire("touchmove", 300 + distance);
      fire("touchend", 300 + distance);
    }, distance);

  await field.focus();
  await drag("form", -40);
  await expect(field).toBeFocused();
  await drag("textarea", 40);
  await expect(field).toBeFocused();
  await drag("form", 40);
  await expect(field).not.toBeFocused();

  await field.focus();
  await drag("label:first-of-type", 0);
  await expect(field).toBeFocused();
  await drag("form", 0);
  await expect(field).not.toBeFocused();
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

test("inside the app, signing out and in tells the app", async ({ browser }) => {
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

  // The app has to know before it shows the first page, so before `ready`.
  await page.goto("/");
  await expect.poll(sent).toContainEqual({ type: "ready", protocol: 1 });
  const types = (await sent()).map(({ type }) => type);
  expect(types.indexOf("session")).toBeGreaterThanOrEqual(0);
  expect(types.indexOf("session")).toBeLessThan(types.indexOf("ready"));
  expect(await sent()).toContainEqual({ type: "session", signedIn: true });

  await page.goto("/settings");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Sign out" }).tap();
  await expect(page).toHaveURL("/login");
  await expect.poll(sent).toContainEqual({ type: "session", signedIn: false });

  // What the app loads next, after closing everything.
  await page.goto("/");
  await expect(page).toHaveURL("/login");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Sign in" }).tap();
  await expect(page).toHaveURL("/");
  await expect.poll(sent).toContainEqual({ type: "session", signedIn: true });
  await context.close();
});

test("inside the app, a page can change its bars, colors and back button", async ({ browser }) => {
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
  const themes = async () => (await sent()).filter(({ type }) => type === "theme");

  await page.goto("/debug/no-header");
  await expect.poll(sent).toContainEqual({ type: "ready", protocol: 1 });

  // The site writes its tint as oklch() in a variable.
  const [theme] = await themes();
  expect(theme).toMatchObject({
    colors: { background: "#ffffff", text: "#111111" },
    isDark: false,
  });
  expect(theme.colors.tint).toMatch(/^#[0-9a-f]{6}$/);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect
    .poll(async () => (await themes()).at(-1))
    .toMatchObject({
      colors: { background: "#000000" },
      isDark: true,
    });
  await page.evaluate(() => document.documentElement.style.setProperty("--bg", "#ffe600"));
  await expect
    .poll(async () => (await themes()).at(-1))
    .toMatchObject({
      colors: { background: "#ffe600" },
      isDark: false,
    });

  const back = page.getByRole("button", { name: "Back", exact: true });
  await expect(back).toBeHidden();
  await receive({ type: "screen", canGoBack: true });
  await back.tap();
  await expect.poll(sent).toContainEqual({ type: "back" });

  // `samePage` leaves the app out of it.
  await page.getByRole("button", { name: "Open Debug here" }).tap();
  await expect(page).toHaveURL("/debug");
  expect((await sent()).map(({ type }) => type)).not.toContain("navigate");

  await page.getByRole("button", { name: "Hide the bars" }).tap();
  await expect.poll(sent).toContainEqual({ type: "fullScreen", isFullScreen: true });
  await page.getByRole("button", { name: "Show the bars" }).tap();
  await expect.poll(sent).toContainEqual({ type: "fullScreen", isFullScreen: false });
  await context.close();
});

test("a browser is offered no plugin", async ({ page }) => {
  await page.goto("/settings");
  await expect(page.getByText("A browser")).toBeVisible();
  await expect(page.getByRole("link", { name: "Battery" })).toBeHidden();
  await page.goto("/battery");
  await expect(page.getByText("only be read in the app")).toBeVisible();
  await page.goto("/speech");
  await expect(page.getByText("only be written down in the app")).toBeVisible();
  await page.goto("/live-activity");
  await expect(page.getByText("Only the app can show something")).toBeVisible();
});

test("inside the app, a page calls a plugin and confirms its events", async ({ browser }) => {
  const context = await browser.newContext({
    userAgent: "Test NextShell/1 NextShellPlugins/battery",
    hasTouch: true,
  });
  const page = await context.newPage();
  await page.addInitScript(() => {
    const sent: string[] = [];
    Object.assign(window, {
      sent,
      nextshellKey: "secret",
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
  const message = { key: "secret", plugin: "battery" };

  await page.goto("/battery");
  await expect.poll(sent).toContainEqual({ ...message, type: "listen", event: "change" });
  await expect.poll(sent).toContainEqual(expect.objectContaining({ type: "call", method: "get" }));
  const { id } = (await sent()).find(({ type }) => type === "call");
  await receive({
    type: "result",
    plugin: "battery",
    id,
    value: { level: 0.8, isCharging: false },
  });
  await expect(page.getByText("80%", { exact: true })).toBeVisible();

  const data = { level: 0.75, isCharging: true, at: Date.now() };
  await receive({ type: "event", plugin: "battery", event: "change", data, seq: 1 });
  await expect(page.getByRole("listitem")).toContainText("75%, charging");
  await expect.poll(sent).toContainEqual({ ...message, type: "confirm", seq: 1 });
  await context.close();
});

test("inside the app, a page joins a running session and adds waiting text once, in order", async ({
  browser,
}) => {
  const context = await browser.newContext({
    userAgent: "Test NextShell/1 NextShellPlugins/battery,speech",
  });
  const page = await context.newPage();
  // Plays the app: a session is running, and three pieces waited, one of them sent twice.
  await page.addInitScript(() => {
    const send = (detail: object) =>
      window.dispatchEvent(new CustomEvent("nextshell:message", { detail }));
    const words = { session: "1766484000000-a", language: "en-US", isFinal: true };
    const texts = [
      { ...words, index: 2, start: 65, end: 70, text: "Second." },
      { ...words, index: 0, start: 5, end: 10, text: "First." },
      { ...words, index: 0, start: 5, end: 10, text: "First." },
    ];
    const gap = { session: words.session, index: 1, start: 10, end: 65, reason: "interrupted" };
    const postMessage = (json: string) => {
      const { type, event, method, id, plugin } = JSON.parse(json);
      if (plugin !== "speech") return;
      setTimeout(() => {
        if (method === "getSession") {
          const session = { language: "fr-FR", isMuted: false, elapsed: 70, problem: null };
          send({ type: "result", plugin, id, value: { session: words.session, ...session } });
        } else if (type === "listen" && event === "text") {
          texts.forEach((data, i) => {
            send({ type: "event", plugin, event, data, seq: i + 1 });
          });
        } else if (type === "listen" && event === "gap") {
          send({ type: "event", plugin, event, data: gap, seq: 4 });
        }
      });
    };
    Object.assign(window, { nextshellKey: "secret", ReactNativeWebView: { postMessage } });
  });

  await page.goto("/speech");
  await expect(page.getByRole("button", { name: "Stop" })).toBeVisible();
  await expect(page.getByRole("combobox")).toHaveValue("fr-FR");
  await expect(page.getByRole("listitem").filter({ hasText: /\d:\d\d$/ })).toHaveText([
    "First.0:05",
    "55.0 s not heard: a call or another app0:10",
    "Second.1:05",
  ]);
  await context.close();
});

test("inside the app, a page starts a Live Activity, and a tap on its button changes it once", async ({
  browser,
}) => {
  const context = await browser.newContext({
    userAgent: "Test NextShell/1 NextShellPlugins/live-activity",
    hasTouch: true,
  });
  const page = await context.newPage();
  // Plays the app, which has one activity at most.
  await page.addInitScript(() => {
    const plugin = "live-activity";
    const calls: { method: string; args: object }[] = [];
    let ids: string[] = [];
    const send = (detail: object) =>
      window.dispatchEvent(new CustomEvent("nextshell:message", { detail }));
    const postMessage = (json: string) => {
      const message = JSON.parse(json);
      if (message.plugin !== plugin || message.type !== "call") return;
      const { id, method, args } = message;
      calls.push({ method, args });
      if (method === "start") ids = ["a"];
      if (method === "end") ids = [];
      const value = { start: { id: "a" }, getActive: { ids } }[method as string];
      setTimeout(() => send({ type: "result", plugin, id, value }));
    };
    Object.assign(window, { calls, nextshellKey: "secret", ReactNativeWebView: { postMessage } });
  });
  const calls = (method: string) =>
    page.evaluate(
      (name) =>
        (window as unknown as { calls: { method: string; args: object }[] }).calls
          .filter((call) => call.method === name)
          .map((call) => call.args),
      method,
    );

  await page.goto("/live-activity");
  await page.getByRole("button", { name: "Start baking" }).tap();
  await expect(page.getByText("6 rolls")).toBeVisible();
  expect(await calls("start")).toEqual([expect.objectContaining({ path: "/live-activity" })]);

  // A tap can arrive twice.
  await page.evaluate(() => {
    const data = { activity: "a", button: "add", at: Date.now() };
    const detail = { type: "event", plugin: "live-activity", event: "press", data, seq: 1 };
    window.dispatchEvent(new CustomEvent("nextshell:message", { detail }));
    window.dispatchEvent(new CustomEvent("nextshell:message", { detail }));
  });
  await expect(page.getByText("7 rolls")).toBeVisible();
  expect(await calls("update")).toHaveLength(1);

  await page.getByRole("button", { name: "Take it away" }).tap();
  await expect(page.getByRole("button", { name: "Start baking" })).toBeVisible();
  expect(await calls("end")).toEqual([{ id: "a" }]);
  await context.close();
});

test("inside the app, a recording shows a Live Activity whose button stops it without the page", async ({
  browser,
}) => {
  const context = await browser.newContext({
    userAgent: "Test NextShell/1 NextShellPlugins/speech,live-activity",
    hasTouch: true,
  });
  const page = await context.newPage();
  // Plays the app, with one session and one activity at most.
  await page.addInitScript(() => {
    const calls: { name: string; args: unknown }[] = [];
    const confirmed: number[] = [];
    const app = { isRunning: false };
    const send = (detail: object) =>
      window.dispatchEvent(new CustomEvent("nextshell:message", { detail }));
    const postMessage = (json: string) => {
      const { type, plugin, id, method, args, seq } = JSON.parse(json);
      if (type === "confirm") confirmed.push(seq);
      if (type !== "call") return;
      const name = `${plugin}.${method}`;
      calls.push({ name, args });
      if (name === "speech.start") app.isRunning = true;
      if (name === "speech.stop") app.isRunning = false;
      const session = { session: "1-a", language: "en-US", isMuted: false, elapsed: 0 };
      const values: Record<string, unknown> = {
        "speech.isSupported": { isSupported: true, needsDownload: false },
        "speech.start": { session: "1-a" },
        "speech.getSession": app.isRunning ? { ...session, problem: null } : null,
        "live-activity.start": { id: "a" },
      };
      setTimeout(() => send({ type: "result", plugin, id, value: values[name] }));
    };
    const ReactNativeWebView = { postMessage };
    Object.assign(window, { app, calls, confirmed, nextshellKey: "secret", ReactNativeWebView });
  });
  type App = {
    app: { isRunning: boolean };
    calls: { name: string; args: unknown }[];
    confirmed: number[];
  };
  const calls = (name: string) =>
    page.evaluate(
      (n) => (window as unknown as App).calls.filter((c) => c.name === n).map((c) => c.args),
      name,
    );
  const press = (activity: string, seq: number) =>
    page.evaluate(
      ([id, number]) => {
        const data = { activity: id, button: "stop", at: Date.now() };
        const event = { type: "event", plugin: "live-activity", event: "press", data, seq: number };
        window.dispatchEvent(new CustomEvent("nextshell:message", { detail: event }));
      },
      [activity, seq] as const,
    );

  await page.goto("/speech");
  await page.getByRole("button", { name: "Start" }).tap();
  await expect(page.getByRole("button", { name: "Stop" })).toBeVisible();
  const action = expect.objectContaining({ call: { plugin: "speech", method: "stop" } });
  expect(await calls("live-activity.start")).toEqual([
    { path: "/speech", content: expect.objectContaining({ actions: { stop: action } }) },
  ]);

  // Someone else's tap stays with the app. This page's own has already stopped the recording.
  await press("other", 1);
  await page.evaluate(() => {
    (window as unknown as App).app.isRunning = false;
  });
  await press("a", 2);
  await expect(page.getByRole("button", { name: "Start" })).toBeVisible();
  expect(await calls("speech.stop")).toEqual([]);
  await expect.poll(() => page.evaluate(() => (window as unknown as App).confirmed)).toEqual([2]);

  // Stopped on the page, the activity goes too.
  await page.getByRole("button", { name: "Start" }).tap();
  await page.getByRole("button", { name: "Stop" }).tap();
  await expect(page.getByRole("button", { name: "Start" })).toBeVisible();
  expect(await calls("speech.stop")).toHaveLength(1);
  await expect.poll(() => calls("live-activity.end")).toEqual([{ id: "a" }, { id: "a" }]);
  await context.close();
});
