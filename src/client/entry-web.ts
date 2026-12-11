import { httpTransport } from "./http.js";
import { start } from "./runtime.js";

const st = JSON.parse(document.getElementById("p-state")!.textContent!);
start(httpTransport(st.base), { ...st, syncUrl: true });
