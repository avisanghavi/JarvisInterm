import { Page } from "playwright";
import { SelectorSpec } from "@common/types";
import { resolveLocator } from "@executor/dom";

export async function resolveSelector(page: Page, spec: SelectorSpec) {
  return resolveLocator(page, spec);
} 