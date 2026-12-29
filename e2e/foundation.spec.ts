import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
/** Full registration, note, task and task-assistant browser journey. */
test("workspace journey", async ({ page }, testInfo) => {
  await page.goto("/register");
  await page.getByLabel("Email address").fill("browser-" + randomUUID() + "@example.test");
  await page.getByLabel("Password", { exact: true }).fill("short");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("alert")).toHaveText("Password must be at least 10 characters.");
  await page.getByLabel("Password", { exact: true }).fill("test_password_123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Recent notes" })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("overview.png") });
  await page.getByRole("link", { name: "New note", exact: true }).click();
  await page.getByLabel("Title", { exact: true }).fill("Sunrise run");
  await page.getByLabel("Note", { exact: true }).fill("Meet at Gate 3.");
  await page.getByRole("button", { name: "Save note" }).click();
  await expect(page).toHaveURL(/\/notes\/[0-9a-f-]{36}$/);
  await page.reload();
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("Sunrise run");
  await page.getByRole("button", { name: "Labels", exact: true }).click();
  await page.getByLabel("categories name").fill("Training");
  await page.getByRole("dialog").getByRole("button", { name: "Add", exact: true }).first().click();
  await expect(page.getByRole("button", { name: "Training", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByLabel("Category", { exact: true }).selectOption({ label: "Training" });
  await page.getByLabel("Note", { exact: true }).fill("Meet at Gate 3. Bring water.");
  await page.getByRole("button", { name: "Save note" }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("notes.png") });
  await page.reload();
  await expect(page.getByLabel("Note", { exact: true })).toHaveValue(
    "Meet at Gate 3. Bring water.",
  );
  await page.getByRole("link", { name: "Tasks", exact: true }).click();
  await page.getByRole("button", { name: "New task" }).click();
  await page.getByLabel("Title", { exact: true }).fill("Plan training");
  await page.getByLabel("Due date").fill("2000-01-01");
  await page.getByRole("button", { name: "Save task" }).click();
  await expect(page.getByRole("button", { name: "Plan training" })).toBeVisible();
  await page.getByLabel("Move Plan training").selectOption("in_progress");
  await page.getByRole("button", { name: "Plan training" }).click();
  await page.getByLabel("Priority", { exact: true }).selectOption("high");
  await page.getByRole("button", { name: "Save task" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(
    page.locator(".task-card").filter({ hasText: "Plan training" }).locator(".badge.high"),
  ).toHaveText("high");
  await page.screenshot({ path: testInfo.outputPath("board.png") });
  await page.getByRole("link", { name: "Overview", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Recent notes" })).toBeVisible();
  await expect(page.getByText("Sunrise run", { exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("overview.png") });
  await page.getByRole("link", { name: "Assistant", exact: true }).click();
  await page.getByRole("button", { name: "Overdue tasks" }).click();
  await page.getByRole("button", { name: "Find tasks" }).click();
  await expect(page.getByText("You have 1 overdue task(s).", { exact: false })).toBeVisible();
  for (const width of [1440, 768, 360]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.getByRole("heading", { name: "Assistant" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
  await page.screenshot({ path: testInfo.outputPath("assistant-mobile.png") });
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/login$/);
});
