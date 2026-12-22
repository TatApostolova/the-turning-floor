// A "Free model" list in the assistant's AI model settings, under "Saved setup".
// Choosing a model fills the runtime's own Model field; "Save and start" then applies it
// as usual, so the runtime (copied unchanged from the skill) stays untouched.
import { freeToolModels, isOpenRouter } from "./free-models.js";

/** The provider used when the Provider URL field is empty (agent-manifest.json). */
const DEFAULT_ROUTER = "https://openrouter.ai/api/v1";

/**
 * Add the list to the settings the runtime drew in root. Does nothing if they are missing.
 *
 * :param root: The element the runtime mounted into.
 */
export async function addFreeModelPicker(root) {
  const profile = root.querySelector("#ns-profile")?.closest("label");
  const modelEl = root.querySelector("#ns-model");
  const routerEl = root.querySelector("#ns-router");
  if (!profile || !modelEl || root.querySelector("#tf-free-model")) return;

  const label = document.createElement("label");
  label.textContent = "Free model (OpenRouter) ";
  const pick = document.createElement("select");
  pick.id = "tf-free-model";
  const hint = document.createElement("div");
  hint.className = "ns-hint";
  hint.textContent = "Pick one if the current model is busy, then select Save and start.";
  label.append(pick);
  profile.after(label, hint);

  const placeholder = new Option("Choose a free model…", "");
  const models = await freeToolModels();
  pick.replaceChildren(placeholder, ...models.map(id => new Option(id, id)));

  // Show the model the form holds, if it is one of these.
  const sync = () => { pick.value = models.includes(modelEl.value.trim()) ? modelEl.value.trim() : ""; };
  // Only for OpenRouter: a free model name means nothing to another provider.
  const toggle = () => {
    const show = isOpenRouter(routerEl?.value.trim() || DEFAULT_ROUTER);
    label.hidden = hint.hidden = !show;
  };
  sync(); toggle();
  modelEl.addEventListener("input", sync);
  routerEl?.addEventListener("input", toggle);
  root.querySelector("#ns-profile").addEventListener("change", () => setTimeout(() => { sync(); toggle(); }));

  pick.addEventListener("change", () => {
    if (!pick.value) return;
    modelEl.value = pick.value;
    // The runtime's own handler updates the setup name and hints.
    modelEl.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
