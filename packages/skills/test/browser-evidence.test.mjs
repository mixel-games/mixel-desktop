import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { after, before, test } from "node:test";
import { chromium } from "playwright-core";
import { collectBrowserEvidence, percentile95 } from "../skills/mixel-verification/helpers/browser-evidence.mjs";

let browser;
before(async () => {
  const edge = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
  const executablePath = process.env.E2E_BROWSER || (process.platform === "win32" && existsSync(edge) ? edge : undefined);
  browser = await chromium.launch({ executablePath, headless: true });
});
after(async () => { await browser?.close(); });

/** Only the reviewed fixture runs inside the opaque player. It receives real Playwright clicks/keys. */
async function observe(fault = "none") {
  const html = `<button id="start">Start run</button><div id="runner" hidden></div>
    <style>#runner { width:24px;height:24px;background:teal;position:absolute;left:10px;top:30px }</style>
    <script>
      const mode=${JSON.stringify(fault)}, runner=document.getElementById('runner');
      document.getElementById('start').onclick=e=>{
        if (!e.isTrusted || mode==='menu') return;
        e.target.hidden=true; runner.hidden=false;
        if (mode==='console') console.error('injected fixture error');
        if (mode==='slow') requestAnimationFrame(function delay(){
          const start=performance.now(); while(performance.now()-start<50) {}
          requestAnimationFrame(delay);
        });
      };
      window.addEventListener('keydown', e=>{
        if(e.isTrusted && e.key==='ArrowRight' && !runner.hidden && mode!=='inert') runner.style.left='50px';
      });
    </script>`;
  return collectBrowserEvidence(browser, {
    open: async page => {
      const playerUrl = "http://mixel.test/play";
      await page.route(playerUrl, route => route.fulfill({
        contentType: "text/html",
        body: '<link rel="icon" href="data:,"><iframe sandbox="allow-scripts" title="Reviewed game" src="/game"></iframe>',
      }));
      await page.route("http://mixel.test/game", route => route.fulfill({ contentType: "text/html", body: html }));
      await page.goto(playerUrl);
    },
    frameSelector: 'iframe[title="Reviewed game"]',
    start: game => game.getByRole("button",{name:"Start run"}).click(),
    playing: game => game.locator("#runner").isVisible(),
    readPosition: async game => {
      const box = await game.locator("#runner").boundingBox();
      return box && {x:box.x, y:box.y};
    },
    key: "ArrowRight", minDistancePx: 8, holdMs: 80, samples: 20, frameBudgetMs: fault === "slow" ? 33 : 240,
    timeoutMs: fault === "menu" ? 700 : 8000,
  });
}

test("a cold browser reaches play from a real menu click and a trusted key moves the visible actor", async () => {
  const report = await observe();
  assert.equal(report.passed, true, JSON.stringify(report));
  assert.ok(report.checks.input.evidence.directedChange >= 8);
  assert.equal(report.checks.frames.evidence.samples, 20);
  assert.equal(percentile95([...Array(95).fill(16), ...Array(5).fill(120)]), 16);
});

for (const [fault, check] of [["inert","input"], ["menu","menu"], ["console","console"], ["slow","frames"]]) {
  test("browser negative control: " + fault + " fails " + check, async () => {
    const report = await observe(fault);
    assert.equal(report.passed, false, JSON.stringify(report));
    assert.equal(report.checks[check].status, "failed", JSON.stringify(report));
    if (fault === "menu") assert.equal(report.checks.input.status,"unverified");
    if (fault === "console") assert.equal(report.checks.console.evidence.consoleErrors,1);
    if (fault === "slow") assert.ok(report.checks.frames.evidence.p95Ms > 33);
  });
}
