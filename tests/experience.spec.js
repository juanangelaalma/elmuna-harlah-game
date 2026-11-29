import { test, expect } from "@playwright/test";

test("sponsor packages open WhatsApp with the selected support", async ({ browser, baseURL }) => {
  const page = await browser.newPage({ javaScriptEnabled: false });
  await page.goto(baseURL);
  const packages = [
    ["Tunggal", "paket Tunggal"],
    ["Utama", "paket Utama"],
    ["Mitra", "paket Mitra"],
    ["Pendukung", "paket Pendukung"],
    ["Sahabat Harlah", "paket Sahabat Harlah [nominal pilihan]"],
    ["Donatur", "sebagai donatur dengan donasi [bentuk dukungan]"],
    ["Barang & Jasa", "barang atau jasa [bentuk dukungan]"],
  ];
  for (const [name, selection] of packages) {
    const link = page.locator(".sponsor-ticket").filter({ has: page.getByRole("heading", { name, exact: true }) });
    const url = new URL(await link.getAttribute("href"));
    expect(url.origin + url.pathname).toBe("https://wa.me/6283117737967");
    const message = url.searchParams.get("text");
    expect(message).toContain("Saya [nama] dari [usaha/instansi].");
    expect(message).toContain(selection);
    expect(message).toContain("Mohon informasi kerja samanya. Terima kasih.");
  }
  await page.route("https://wa.me/**", (route) => route.fulfill({ body: "WhatsApp" }));
  await page.locator(".sponsor-ticket").filter({ has: page.getByRole("heading", { name: "Mitra", exact: true }) }).click();
  expect(new URL(page.url()).searchParams.get("text")).toContain("paket Mitra");
  await page.close();
});

test("sponsor attention plays once and replays after reload", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() => {
    window.arrowSamples = [];
    const sample = () => {
      const arrow = document.querySelector(".sponsor-cta-arrow");
      if (arrow) {
        const style = getComputedStyle(arrow);
        window.arrowSamples.push({
          opacity: Number(style.opacity),
          offset: parseFloat(getComputedStyle(arrow.querySelector("path")).strokeDashoffset),
          y: style.transform === "none" ? 0 : new DOMMatrixReadOnly(style.transform).f,
        });
      }
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });

  const observe = async () => {
    await page.waitForTimeout(4500);
    const samples = await page.evaluate(() => window.arrowSamples);
    let episodes = 0;
    let visible = false;
    for (const sample of samples) {
      if (sample.opacity > 0.1 && !visible) episodes += 1;
      visible = sample.opacity > 0.1;
    }
    expect(episodes).toBe(1);
    expect(samples.some((sample) => sample.opacity > 0.1 && sample.offset > 0 && sample.offset < 100)).toBe(true);
    expect(samples.some((sample) => sample.opacity > 0.1 && sample.y > 0)).toBe(true);
    await expect(page.locator(".sponsor-cta-arrow")).toHaveCSS("opacity", "0");
  };

  await page.goto("/");
  await observe();
  await page.reload();
  await observe();
  await page.evaluate(() => { window.arrowSamples = []; });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(4500);
  expect(await page.evaluate(() => Math.max(...window.arrowSamples.map((sample) => sample.opacity)))).toBe(0);
});

test("sponsor attention respects reduced motion and keeps navigation", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const cta = page.getByRole("link", { name: "Jadi sponsor" });
  const arrow = page.locator(".sponsor-cta-arrow");
  await expect(cta).toBeVisible();
  await expect(arrow).toHaveCSS("opacity", "0");
  while (!(await cta.evaluate((element) => element === document.activeElement))) {
    await page.keyboard.press("Tab");
  }
  expect(await cta.evaluate((element) => getComputedStyle(element).outlineStyle)).not.toBe("none");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#sponsorship$/);
  await expect(page.locator("#sponsorship")).toBeInViewport();

  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await expect.poll(async () => Number(await arrow.evaluate((element) => getComputedStyle(element).opacity))).toBeGreaterThan(0.1);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(arrow).toHaveCSS("opacity", "0");
  await cta.click();
  await expect(page).toHaveURL(/#sponsorship$/);
  await expect(page.locator("#sponsorship")).toBeInViewport();
});

test("all four event posters tilt independently and reset with reduced motion", async ({ page }) => {
  await page.goto("/");
  const cards = page.locator(".event-card");
  for (const card of await cards.all()) {
    const art = card.locator(".poster-art");
    await art.hover({ position: { x: 30, y: 30 } });
    await expect(art).toHaveCSS("--poster-shine", "1");
    await expect(card.locator(".poster-surface")).not.toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, 0)");
    for (const other of await cards.all()) {
      if (await other.getAttribute("data-event") !== await card.getAttribute("data-event")) {
        await expect(other.locator(".poster-art")).not.toHaveCSS("--poster-shine", "1");
      }
    }
    await page.mouse.move(0, 0);
    await expect(art).not.toHaveCSS("--poster-shine", "1");
  }
  await cards.last().locator(".poster-art").hover();
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const card of await cards.all()) {
    const art = card.locator(".poster-art");
    await art.hover({ position: { x: 30, y: 30 } });
    await expect(art).not.toHaveCSS("--poster-shine", "1");
    await expect(card.locator(".poster-surface")).toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, 0)");
  }
});

test("mobile reveals cards individually and respects motion preference changes", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const cards = page.locator(".event-card");
  await expect(cards.nth(0)).toHaveCSS("opacity", "0");
  await cards.nth(0).scrollIntoViewIfNeeded();
  await expect(cards.nth(0)).toHaveCSS("opacity", "1");
  await expect(cards.nth(2)).toHaveCSS("opacity", "0");
  await cards.nth(0).click();
  await expect(page.locator("#event-dialog h2")).toHaveText("Dialog Interaktif");
  await page.keyboard.press("Escape");

  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const card of await cards.all()) await expect(card).toHaveCSS("opacity", "1");
  const date = page.locator(".date-banner strong");
  await expect(date).toHaveCSS("opacity", "1");
  await expect(date).toHaveCSS("clip-path", "none");

  await page.emulateMedia({ reducedMotion: "no-preference" });
  await date.scrollIntoViewIfNeeded();
  await expect(date).toHaveCSS("opacity", "1");
  await expect(date).toHaveCSS("clip-path", "none");
  await page.locator(".hero").scrollIntoViewIfNeeded();
  await date.scrollIntoViewIfNeeded();
  await expect(date).toHaveCSS("opacity", "1");
});

test("posters cycle through all four events and honor reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const carousel = page.getByRole("region", { name: "Poster empat acara" });
  const poster = carousel.getByRole("img", { name: "Poster unggulan Dialog Interaktif" });
  await expect(poster).toBeInViewport();
  await expect.poll(() => poster.evaluate((image) => image.naturalWidth)).toBeGreaterThan(0);
  const front = page.locator('.swap-card[data-position="0"]');
  await expect(front.getByRole("img")).toBeVisible();
  const next = page.getByRole("button", { name: "Poster berikutnya" });
  await next.click();
  await expect(front.getByRole("img", { name: "Poster unggulan El Muna Fun Cup" })).toBeVisible();
  await next.click();
  await expect(front.getByRole("img", { name: "Poster unggulan Kompetisi Kreatif Video" })).toBeVisible();
  await next.click();
  await expect(front.getByRole("img", { name: "Poster unggulan Puncak Harlah ke-43" })).toBeVisible();
  await next.click();
  await expect(front.getByRole("img")).toBeVisible();
  await page.mouse.move(0, 0);
  await next.blur();
  await page.waitForTimeout(5000);
  await expect(front.getByRole("img")).toBeVisible();
});

test("posters follow a drag, snap back on short drags, and swap on swipe or tap", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Jeda pergantian poster" }).click();
  const stack = page.locator(".poster-stack");
  const box = await stack.boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const status = page.locator("#poster-status");
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 25, y, { steps: 5 });
  await page.mouse.up();
  await expect(status).toContainText("Dialog Interaktif");
  await page.locator('.swap-card[data-position="0"]').evaluate(async (card) => {
    await Promise.all(card.getAnimations().map((animation) => animation.finished));
  });
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 110, y, { steps: 8 });
  const moved = await page.locator('.swap-card[data-position="0"]').boundingBox();
  expect(moved.x).toBeLessThan(box.x - 70);
  await page.mouse.up();
  await expect(status).toContainText("El Muna Fun Cup");
  await page.waitForTimeout(700);
  await page.mouse.click(x, y);
  await expect(status).toContainText("Kompetisi Kreatif Video");
  await page.waitForTimeout(700);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 110, y, { steps: 8 });
  await page.mouse.up();
  await expect(status).toContainText("Puncak Harlah ke-43");
});

test("events are accessible without playing and the celebration can be saved", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/ROAD TO 43 — Stronger Through Generations/);
  await expect(page.locator("html")).toHaveAttribute("lang", "id");
  await expect(page.locator(".hero .eyebrow")).toContainText(
    "STRONGER THROUGH GENERATIONS",
  );
  await expect(page.locator(".hero h1")).toHaveText(
    /Warisan\s+lintas\s+generasi\./,
  );
  await expect(page.locator(".hero-copy > p")).toContainText(
    "Merawat Warisan, Menguatkan Perjuangan.",
  );
  await expect(page.locator("#countdown")).toContainText("DETIK");
  const poster = page.getByRole("img", { name: /Poster Dialog Interaktif/ });
  await poster.scrollIntoViewIfNeeded();
  await expect(poster).toBeVisible();
  await expect
    .poll(() => poster.evaluate((image) => image.naturalWidth))
    .toBeGreaterThan(0);
  const names = [
    "Dialog Interaktif",
    "El Muna Fun Cup",
    "Kompetisi Kreatif Video",
    "Puncak Harlah ke-43",
  ];
  for (let i = 0; i < names.length; i++) {
    await page.locator(`.event-card[data-event="${i}"]`).click();
    await expect(page.locator("#event-dialog h2")).toHaveText(names[i]);
    await expect(page.locator("#event-content")).toContainText(
      ["21 November 2026", "13 Desember 2026", "20 Desember 2026", "20 Desember 2026"][i],
    );
    await page.keyboard.press("Escape");
  }
  await expect(page.locator("#game-dialog")).not.toBeVisible();
  const downloadEvent = page.waitForEvent("download");
  await page.locator("#calendar-button").click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe("road-to-43.ics");
  const stream = await download.createReadStream();
  let calendar = "";
  for await (const chunk of stream) calendar += chunk;
  expect(calendar).toContain("DTSTART;VALUE=DATE:20261220");
  expect(calendar).toContain("DTEND;VALUE=DATE:20261221");
  expect(calendar).toContain(
    "SUMMARY:ROAD TO 43 — Stronger Through Generations",
  );
  expect(calendar).toContain(
    "DESCRIPTION:Merawat Warisan\\, Menguatkan Perjuangan.",
  );
  for (const width of [320, 390, 1024]) {
    await page.setViewportSize({ width, height: 844 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    expect(
      await page
        .locator(".card-bottom h3")
        .evaluateAll((headings) =>
          headings.every(
            (heading) => heading.scrollWidth <= heading.clientWidth,
          ),
        ),
    ).toBe(true);
  }
});

test("event modal shows the correct poster for each event", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.locator('.event-card[data-event="0"]').click();
  const modal = page.locator("#event-dialog");
  const poster = modal.getByRole("img", { name: /Poster Dialog Interaktif/ });
  await expect(poster).toBeVisible();
  await expect
    .poll(() => poster.evaluate((image) => image.naturalWidth))
    .toBeGreaterThan(0);
  await page.locator("#event-play").scrollIntoViewIfNeeded();
  await expect(modal.getByRole("heading")).toHaveText("Dialog Interaktif");
  const close = modal.getByRole("button", { name: "Tutup detail acara" });
  await expect(close).toBeInViewport();
  await close.click();
  await expect(modal).not.toBeVisible();
  await page.locator('.event-card[data-event="1"]').click();
  await expect(modal.getByRole("heading")).toHaveText("El Muna Fun Cup");
  await expect(modal.getByRole("img")).toHaveAttribute("src", "/images/el-muna-fun-cup-poster.jpg");
});

test("Marble Rush visits all three events, rewards the player, and resets for replay", async ({
  page,
  context,
}, testInfo) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await page.locator("[data-start]").first().click();
  await expect(page.locator("#game-overlay")).toBeVisible();
  await page.locator("#sound-button").click();
  await expect(page.locator("#sound-button")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.locator("#sound-button").click();
  await page.locator("#begin-game").click();
  await expect(page.locator("#world-name")).toHaveText(
    "01 / DIALOG INTERAKTIF",
  );
  await expect
    .poll(async () =>
      parseFloat(
        (await page.locator("#game-time").innerText()).replace(",", "."),
      ),
    )
    .toBeGreaterThan(3);
  await page
    .locator("#game-dialog")
    .screenshot({ path: testInfo.outputPath("talkshow-world.png") });
  await expect(page.locator("#world-name")).toHaveText(
    "02 / TURNAMEN BULU TANGKIS",
    { timeout: 40_000 },
  );
  await page
    .locator("#game-dialog")
    .screenshot({ path: testInfo.outputPath("badminton-world.png") });
  await expect(page.locator("#world-name")).toHaveText(
    "03 / LOMBA VIDEO KREATIF",
    { timeout: 40_000 },
  );
  await page
    .locator("#game-dialog")
    .screenshot({ path: testInfo.outputPath("creative-world.png") });
  await expect(page.locator(".game-result")).toBeVisible({ timeout: 40_000 });
  await page
    .locator("#game-dialog")
    .screenshot({ path: testInfo.outputPath("results.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: testInfo.outputPath("mobile-results.png") });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await expect(page.locator("#result-time")).toHaveText(/^\d+,\d dtk$/);
  const time = parseFloat(
    (await page.locator("#result-time").innerText()).replace(",", "."),
  );
  expect(time).toBeGreaterThanOrEqual(45);
  expect(time).toBeLessThanOrEqual(65);
  await expect(page.locator("#result-sparks")).toHaveText("18 / 48");
  const personalBest = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("road43-best")),
  );
  expect(personalBest.time).toBeCloseTo(time, 0);
  expect(personalBest.score).toBe(18);
  const downloadEvent = page.waitForEvent("download");
  await page.locator("#download-card").click();
  const cardDownload = await downloadEvent;
  expect(cardDownload.suggestedFilename()).toBe("my-road-to-43.png");
  await cardDownload.saveAs(testInfo.outputPath("achievement-card.png"));
  await page.locator("#share-game").click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain("18 percikan semangat");
  await page.locator("#replay-game").click();
  await expect(page.locator(".game-result")).not.toBeVisible();
  await expect(page.locator("#world-name")).toHaveText(
    "01 / DIALOG INTERAKTIF",
  );
  await expect(page.locator("#game-score")).toHaveText("✦ 0");
  await page.keyboard.press("Escape");
  await page.locator("[data-start]").first().click();
  await expect(page.locator("#game-overlay")).toBeVisible();
  expect(errors).toEqual([]);
});

test("keyboard and touch controls keep the marble journey playable at mobile sizes", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: testInfo.outputPath("mobile-landing.png"),
    fullPage: true,
  });
  await page.locator("[data-start]").first().click();
  await page.locator("#begin-game").click();
  await page.locator('[data-control="right"]').hover();
  await page.mouse.down();
  await expect
    .poll(
      async () =>
        parseFloat(
          (await page.locator("#game-time").innerText()).replace(",", "."),
        ),
      { timeout: 10_000 },
    )
    .toBeGreaterThan(4.1);
  await page.mouse.up();
  // An unsteered marble would have collected the two center-lane sparks by now.
  await expect(page.locator("#game-score")).toHaveText("✦ 0");
  await page.keyboard.down("Space");
  await page.waitForTimeout(200);
  await page.keyboard.up("Space");
  await page.locator('[data-control="jump"]').hover();
  await page.mouse.down();
  await page.waitForTimeout(200);
  await page.screenshot({ path: testInfo.outputPath("mobile-game.png") });
  await page.mouse.up();
  await expect(page.locator(".game-hud")).toBeVisible();
  await expect(page.locator("#game-dialog")).toBeInViewport();
  await page.locator("#game-dialog .close-button").click();
  await expect(page.locator("#game-dialog")).not.toBeVisible();
});
