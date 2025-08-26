import { Page } from "playwright";
import { SelectorSpec } from "@common/types";

export async function navigate(page: Page, target: string) {
  if (target.startsWith("http")) await page.goto(target, { waitUntil: "domcontentloaded" });
  else await page.goto(target);
}

export async function resolveLocator(page: Page, spec?: SelectorSpec) {
  if (!spec) return null;
  if (spec.prefer) {
    const loc = page.locator(spec.prefer);
    if (await loc.count()) return loc.first();
  }
  for (const fb of spec.fallback || []) {
    const loc = page.locator(fb);
    if (await loc.count()) return loc.first();
  }
  return null;
}

export async function click(page: Page, spec: SelectorSpec) {
  const loc = await resolveLocator(page, spec);
  if (!loc) throw new Error("Selector not found for click");
  await loc.click();
}

export async function type(page: Page, spec: SelectorSpec, value: string) {
  const loc = await resolveLocator(page, spec);
  if (!loc) throw new Error("Selector not found for type");
  await loc.fill("");
  await loc.type(value);
} 