import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import type { Browser, Page } from "playwright-core";

const USER_PROFILE_URL = "https://www.free4talk.me/tracker/user/VD2HFC6DR0AG";

test("visitUserProfile direct URL flow with screenshots at each step", async () => {
  // Launch browser using regular playwright (no Cloudflare binding needed)
  const browser: Browser = await chromium.launch({ headless: false });
  const page: Page = await browser.newPage();

  const results: string[] = [];
  const screenshots: { step: string; path: string }[] = [];

  try {
    // Step 1: Navigate directly to user profile URL
    console.log("Step 1: Navigating to user profile URL:", USER_PROFILE_URL);
    await page.goto(USER_PROFILE_URL, {
      waitUntil: "networkidle",
      timeout: 60000,
    });
    await page.waitForLoadState("networkidle", { timeout: 30000 });

    // Step 1: Capture full page
    await page.screenshot({
      path: "tests/screenshots/step1-profile-loaded.png",
      fullPage: true,
    });
    results.push(
      "Step 1: Navigated to user profile URL and captured screenshot",
    );
    screenshots.push({
      step: "Step 1: profile-loaded",
      path: "tests/screenshots/step1-profile-loaded.png",
    });
    console.log("Screenshot saved: tests/screenshots/step1-profile-loaded.png");

    // Step 2: Look for username "Aurtho" - try multiple selectors
    console.log("Step 2: Looking for username");
    let usernameFound = false;
    const usernameSelectors = [
      ".username",
      ".user-name",
      "h1",
      "h2",
      ".profile-header",
    ];
    for (const sel of usernameSelectors) {
      const locator = page.locator(sel).first();
      if ((await locator.count()) > 0) {
        try {
          await locator.waitFor({ state: "visible", timeout: 5000 });
          const usernameText = await locator.textContent();
          results.push(
            `Step 2: Found username with "${sel}": ${usernameText?.trim()}`,
          );
          usernameFound = true;
          break;
        } catch {
          continue;
        }
      }
    }
    if (!usernameFound) {
      results.push("Step 2: Username not found with selected selectors");
    }
    await page.screenshot({
      path: "tests/screenshots/step2-username.png",
      fullPage: true,
    });
    screenshots.push({
      step: "Step 2: username",
      path: "tests/screenshots/step2-username.png",
    });
    console.log("Screenshot saved: tests/screenshots/step2-username.png");

    // Step 3: Look for rooms count
    console.log("Step 3: Looking for rooms count");
    let roomsFound = false;
    const roomSelectors = [".total-rooms", ".room-count", ".rooms-count"];
    for (const sel of roomSelectors) {
      const locator = page.locator(sel).first();
      if ((await locator.count()) > 0) {
        try {
          await locator.waitFor({ state: "visible", timeout: 5000 });
          const roomText = await locator.textContent();
          results.push(
            `Step 3: Found rooms with "${sel}": ${roomText?.trim()}`,
          );
          roomsFound = true;
          break;
        } catch {
          continue;
        }
      }
    }
    if (!roomsFound) {
      results.push("Step 3: Rooms count not found");
    }
    await page.screenshot({
      path: "tests/screenshots/step3-rooms.png",
      fullPage: true,
    });
    screenshots.push({
      step: "Step 3: rooms",
      path: "tests/screenshots/step3-rooms.png",
    });
    console.log("Screenshot saved: tests/screenshots/step3-rooms.png");

    // Step 4: Click Activity tab
    console.log("Step 4: Clicking Activity tab");
    const activityTab = page
      .locator('button:has-text("Activity"), a:has-text("Activity")')
      .first();
    if ((await activityTab.count()) > 0) {
      try {
        await activityTab.waitFor({ state: "visible", timeout: 5000 });
        await activityTab.click();
        await page.waitForTimeout(3000);
        results.push("Step 4: Clicked Activity tab");
      } catch {
        results.push("Step 4: Could not click Activity tab");
      }
    } else {
      results.push("Step 4: Activity tab not found");
    }
    await page.screenshot({
      path: "tests/screenshots/step4-activity.png",
      fullPage: true,
    });
    screenshots.push({
      step: "Step 4: activity",
      path: "tests/screenshots/step4-activity.png",
    });
    console.log("Screenshot saved: tests/screenshots/step4-activity.png");

    // Step 5: Click Rooms link
    console.log("Step 5: Clicking Rooms");
    const roomsLink = page.locator("text=Rooms").first();
    if ((await roomsLink.count()) > 0) {
      try {
        await roomsLink.waitFor({ state: "visible", timeout: 5000 });
        await roomsLink.click();
        await page.waitForTimeout(3000);
        results.push("Step 5: Clicked Rooms link");
      } catch {
        results.push("Step 5: Could not click Rooms link");
      }
    } else {
      results.push("Step 5: Rooms link not found");
    }
    await page.screenshot({
      path: "tests/screenshots/step5-rooms2.png",
      fullPage: true,
    });
    screenshots.push({
      step: "Step 5: rooms2",
      path: "tests/screenshots/step5-rooms2.png",
    });
    console.log("Screenshot saved: tests/screenshots/step5-rooms2.png");

    // Step 6: Get final page title
    console.log("Step 6: Getting page title");
    await page.waitForTimeout(1000);
    const title = page.title();
    results.push(`Step 6: Page title: ${title}`);
    console.log("Final page title:", title);

    console.log("\n=== Test Results ===");
    for (const r of results) {
      console.log(r);
    }
    console.log("\n=== Screenshots Captured ===");
    for (const s of screenshots) {
      console.log(`  - ${s.path}`);
    }
    console.log("\nAll steps completed!");
  } catch (err) {
    console.error("Error during test:", err);
    try {
      await page.screenshot({
        path: "tests/screenshots/error-screenshot.png",
        fullPage: true,
      });
      results.push(
        "ERROR: " + (err instanceof Error ? err.message : String(err)),
      );
      screenshots.push({
        step: "ERROR",
        path: "tests/screenshots/error-screenshot.png",
      });
    } catch (screenshotErr) {
      results.push(
        "ERROR: " +
          (err instanceof Error ? err.message : String(err)) +
          " | Screenshot failed",
      );
    }
    throw err;
  } finally {
    await browser.close();
  }
});
