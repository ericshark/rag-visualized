import { expect, test, type Page } from "@playwright/test";

function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  return errors;
}

const step = (page: Page, n: number) => page.locator(".stepper li button").nth(n - 1);

test("walks an example question through every step to a cited answer", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Documents" })).toBeVisible();
  await expect(page.locator(".doc-card")).toHaveCount(5);

  await page.getByRole("button", { name: /Next: Chunks/ }).click();
  await page.getByRole("radio", { name: /Small/ }).click();
  await expect(page.locator(".stat-line")).toContainText("62 chunks");

  await step(page, 3).click();
  await expect(page.locator(".map .point")).toHaveCount(62);
  await expect(page.locator(".vector-grid rect")).toHaveCount(384);

  await page.getByRole("button", { name: "What causes ocean tides?" }).click();
  await expect(page.getByRole("heading", { name: "Question" })).toBeVisible();
  await expect(page.locator(".query-pin")).toBeVisible();

  await step(page, 6).click();
  await expect(page.locator(".rank-list li.is-in")).toHaveCount(4);
  await page.locator(".slider input").fill("6");
  await expect(page.locator(".rank-list li.is-in")).toHaveCount(6);
  await expect(page.locator(".match-line")).toHaveCount(6);

  await step(page, 7).click();
  await expect(page.locator(".answer-text")).toContainText("tide");
  const cite = page.locator(".answer-text .cite").first();
  await cite.hover();
  await expect(page.locator(".map .point.is-focus")).toHaveCount(1);
  await expect(page.locator(".tooltip")).toBeVisible();

  await page.getByRole("button", { name: "Show prompt" }).click();
  await expect(page.locator(".prompt")).toContainText("Question:\nWhat causes ocean tides?");
  expect(errors).toEqual([]);
});

test("declines an off-topic question", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Who won the 2022 World Cup?" }).click();
  await step(page, 7).click();
  await expect(page.locator(".answer-text")).toContainText("do not answer this question");
});

test("embeds a custom question on the device, with no third-party requests", async ({ page }) => {
  const errors = trackErrors(page);
  const external: string[] = [];
  page.on("request", (r) => {
    const url = new URL(r.url());
    if (url.protocol.startsWith("http") && url.hostname !== "localhost") external.push(r.url());
  });
  await page.goto("/");
  await page.getByLabel("Ask a question about the documents").fill("How hot is a pyroclastic flow?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.locator(".model-status")).toContainText("Model loaded", { timeout: 45_000 });
  await step(page, 7).click();
  await expect(page.locator(".answer-q")).toHaveText("How hot is a pyroclastic flow?");
  await expect(page.locator(".source-list li").first()).toContainText("How Volcanoes Work");
  expect(external).toEqual([]);
  expect(errors).toEqual([]);
});
