import { launch } from "@cloudflare/playwright";

export interface VisitUserResult {
  success: boolean;
  error?: string;
}

export async function visitUserProfile(env: Env): Promise<VisitUserResult> {
  const browser = await launch(env.MYBROWSER, { keep_alive: 120000 });

  try {
    const page = await browser.newPage();

    await page.goto("https://www.free4talk.me/tracker/user/F65IP875U0UI", {
      waitUntil: "networkidle",
      timeout: 60000,
    });

    // const searchInput = page.locator('input[type="search"], input[placeholder*="search" i], input[placeholder*="Search" i]').first();
    // await searchInput.waitFor({ state: "visible", timeout: 10000 });
    // await searchInput.fill("Aurtho");
    // await page.waitForTimeout(1000);

    // const firstResult = page
    //   .locator(
    //     '[role="option"], .dropdown-item, .search-result-item, li:has-text("Aurtho")',
    //   )
    //   .first();
    // await firstResult.waitFor({ state: "visible", timeout: 10000 });
    // await firstResult.click();

    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(3000);

    const activityTab = page
      .locator(
        'button:has-text("Activity"), a:has-text("Activity"), [role="tab"]:has-text("Activity")',
      )
      .first();
    await activityTab.waitFor({ state: "visible", timeout: 10000 });
    await activityTab.click();
    await page.waitForTimeout(3000);

    const roomsTab = page
      .locator(
        'button:has-text("Rooms"), a:has-text("Rooms"), [role="tab"]:has-text("Rooms")',
      )
      .first();
    await roomsTab.waitFor({ state: "visible", timeout: 10000 });
    await roomsTab.click();
    await page.waitForTimeout(3000);

    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    await browser.close();
  }
}
