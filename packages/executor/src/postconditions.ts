import { Page } from "playwright";

export async function checkPostcondition(page: Page, pc: { type: string; query?: string; value?: string }): Promise<boolean> {
  if (pc.type === "url-contains" && pc.value) return page.url().includes(pc.value);
  if (pc.type === "dom-contains" && pc.query) return !!(await page.locator(pc.query).count());
  return true;
} 