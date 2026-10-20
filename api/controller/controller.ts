import { AsyncLocalStorage } from "node:async_hooks";
import { Router } from "../http/context.ts";
import { EnTranslations, Translatable } from "../i18n/translatable.ts";

const translations = new AsyncLocalStorage<Translatable>();
export function runWithTranslation(t: Translatable, callback: () => void): void {
  translations.run(t, callback);
}

export default abstract class Controller {
  private defaultTranslation: Translatable = new EnTranslations();
  get $t(): Translatable { return translations.getStore() ?? this.defaultTranslation; }
  set $t(value: Translatable) { this.defaultTranslation = value; }
  constructor(protected router: Router) {}
  abstract handleRequests(): void;
}
