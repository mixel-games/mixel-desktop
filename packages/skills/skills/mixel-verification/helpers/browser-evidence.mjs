/** Run from trusted test code with a Playwright Browser. The callbacks are reviewer-owned. */
export function percentile95(intervals) {
  if (!intervals.length || !intervals.every(ms => Number.isFinite(ms) && ms > 0)) {
    throw new RangeError("Expected positive frame intervals");
  }
  const ordered = [...intervals].sort((a, b) => a - b);
  return ordered[Math.ceil(ordered.length * 0.95) - 1];
}

const outcome = (status, evidence) => ({ status, evidence });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function within(promise, ms) {
  let timer;
  try {
    return await Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("Observation timed out")), ms);
    })]);
  } finally {
    clearTimeout(timer);
  }
}

async function measureFrames(game, samples, budget, timeoutMs) {
  try {
    const intervals = await within(game.locator("html").evaluate((_, count) => new Promise(resolve => {
      const deltas = [];
      let previous;
      function onFrame(now) {
        if (previous !== undefined) deltas.push(now - previous);
        previous = now;
        if (deltas.length === count) resolve(deltas);
        else requestAnimationFrame(onFrame);
      }
      requestAnimationFrame(onFrame);
    }), samples), timeoutMs);
    const p95Ms = percentile95(intervals);
    return outcome(p95Ms <= budget ? "passed" : "failed", { samples: intervals.length, p95Ms, budgetMs: budget });
  } catch {
    return outcome("unverified", { reason: "No complete animation-frame sample", samples });
  }
}

function point(value) {
  if (!value || !Number.isFinite(value.x) || !Number.isFinite(value.y)) throw new Error("Position unavailable");
  return { x: value.x, y: value.y };
}

async function measureInput(page, game, plan) {
  const { key, axis, direction, holdMs, minDistancePx } = plan;
  try {
    const initial = point(await plan.readPosition(game));
    await sleep(holdMs);
    const before = point(await plan.readPosition(game));
    await page.keyboard.down(key);
    let after;
    try {
      await sleep(holdMs);
      after = point(await plan.readPosition(game));
    } finally {
      await page.keyboard.up(key);
    }
    const drift = before[axis] - initial[axis];
    const displacement = after[axis] - before[axis];
    const directedChange = (displacement - drift) * direction;
    return outcome(directedChange >= minDistancePx ? "passed" : "failed", {
      key, axis, direction, holdMs, drift, displacement, directedChange, minDistancePx,
    });
  } catch {
    return outcome("unverified", { reason: "Input or visible position unavailable" });
  }
}

/**
 * open(page) navigates to the player; start(game) activates the visible menu.
 * playing(game) observes a visible transition from the opening menu to gameplay.
 * readPosition(game) returns observed screen pixels. Never pass callbacks from the game.
 * Supply contextOptions to reproduce the target viewport, locale and device settings.
 */
export async function collectBrowserEvidence(browser, options) {
  const plan = { samples: 48, holdMs: 120, timeoutMs: 10000, direction: 1, axis: "x", ...options };
  if (!plan.frameSelector || !plan.key || !["x","y"].includes(plan.axis) || ![-1,1].includes(plan.direction) ||
      ![plan.frameBudgetMs, plan.minDistancePx, plan.holdMs, plan.timeoutMs].every(n => Number.isFinite(n) && n > 0) ||
      !Number.isSafeInteger(plan.samples) || plan.samples < 20 || plan.samples > 600 ||
      ![plan.open, plan.start, plan.playing, plan.readPosition].every(fn => typeof fn === "function")) {
    throw new TypeError("Provide a player frame, real menu action, observable position, input and frame budget");
  }
  const context = await browser.newContext(plan.contextOptions);
  const checks = {
    menu: outcome("unverified", { reason: "Menu not reached" }),
    input: outcome("unverified", { reason: "Play not reached" }),
    frames: outcome("unverified", { reason: "Play not reached" }),
  };
  let consoleErrors = 0, pageErrors = 0;
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(plan.timeoutMs);
    page.on("console", message => { if (message.type() === "error") consoleErrors++; });
    page.on("pageerror", () => { pageErrors++; });
    // Avoid retaining URLs, console strings, request bodies or player state in shareable reports.
    await within(plan.open(page), plan.timeoutMs);
    const host = page.locator(plan.frameSelector);
    const sandbox = await host.getAttribute("sandbox");
    const flags = (sandbox ?? "").split(/\s+/);
    if (!flags.includes("allow-scripts") || flags.includes("allow-same-origin") || flags.includes("allow-modals")) {
      throw new Error("Opaque sandbox required");
    }
    const game = page.frameLocator(plan.frameSelector);
    if (await within(plan.playing(game), plan.timeoutMs)) throw new Error("Menu already bypassed");
    const observed = await within(plan.start(game), plan.timeoutMs);
    // A callback can signal an explicitly unavailable menu before any input test runs.
    if (observed === false) throw new Error("Menu unavailable");
    const deadline = Date.now() + plan.timeoutMs;
    while (!(await within(plan.playing(game), plan.timeoutMs))) {
      if (Date.now() >= deadline) throw new Error("Play not reached");
      await sleep(32);
    }
    checks.menu = outcome("passed", { coldContext: true, action: "Start control activated; play appeared" });
    [checks.input, checks.frames] = await Promise.all([
      within(measureInput(page, game, plan), plan.timeoutMs).catch(() =>
        outcome("unverified", { reason: "Input observation timed out" })),
      measureFrames(game, plan.samples, plan.frameBudgetMs, plan.timeoutMs),
    ]);
  } catch {
    if (checks.menu.status === "unverified") checks.menu = outcome("failed", { reason: "Cold-start/menu action incomplete" });
  } finally {
    await context.close();
  }
  checks.console = outcome(consoleErrors || pageErrors ? "failed" : "passed", { consoleErrors, pageErrors });
  return { passed: Object.values(checks).every(check => check.status === "passed"), checks };
}
