import { mcpBridge } from "./bridge.js";
import { start } from "./runtime.js";

const st = JSON.parse(document.getElementById("p-state")?.textContent ?? "{}");
mcpBridge()
  .then((t) => start(t, st))
  .catch(console.error);
