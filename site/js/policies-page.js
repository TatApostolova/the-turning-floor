// Draws the policies page from POLICIES in studio-data.js.
import { POLICIES } from "./studio-data.js";

const list = document.getElementById("policy-list");
for (const policy of POLICIES) {
  const section = document.createElement("section");
  section.id = policy.id;
  const heading = document.createElement("h2");
  heading.textContent = policy.title;
  section.append(heading);
  for (const paragraph of policy.text) {
    const p = document.createElement("p");
    p.textContent = paragraph;
    section.append(p);
  }
  list.append(section);
}
