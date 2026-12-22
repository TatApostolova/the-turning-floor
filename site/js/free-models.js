// OpenRouter's free models that can call tools, for the model lists on the studio page
// and in the Lab. Read live from OpenRouter's public model list: no key is sent.

/** Shown if OpenRouter's model list can't be read. Free models come and go. */
export const FALLBACK_FREE_MODELS = [
  "z-ai/glm-5.3:free",
  "nvidia/nemotron-3-ultra-550b-a55b:free",
  "google/gemma-4-26b-a4b-it:free",
  "google/gemma-4-31b-it:free",
];

/** True when a provider address is OpenRouter's. */
export function isOpenRouter(router) {
  try { return new URL(router).hostname === "openrouter.ai"; } catch { return false; }
}

let cached = null;

/**
 * The free models that can call tools, sorted by name. Leaves out "~" names, which move
 * to a newer model without notice, so a recorded run always names the model it used.
 *
 * :return: A promise of model ids; the fallback list if OpenRouter can't be reached.
 */
export function freeToolModels() {
  cached ||= load();
  return cached;
}

async function load() {
  try {
    const response = await fetch("https://openrouter.ai/api/v1/models", { cache: "no-store" });
    if (!response.ok) throw new Error(String(response.status));
    const ids = ((await response.json()).data || [])
      .filter(m => m.id?.endsWith(":free") && !m.id.startsWith("~") && (m.supported_parameters || []).includes("tools"))
      .map(m => m.id).sort();
    return ids.length ? ids : FALLBACK_FREE_MODELS;
  } catch {
    return FALLBACK_FREE_MODELS;
  }
}
