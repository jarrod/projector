import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { Button, Code, Details, Drawer, defineUi, html, Icon, Kv, Pagination, Progress, Tabs } from "../dist/index.js";
import { start } from "../src/client/runtime.js";

describe("rich UI components and runtime features", () => {
  test("Icon uses shared SVG sprite and shell/preview embed the sprite", async () => {
    const ui = defineUi({
      name: "rich",
      view: () => html`${Icon("plus")}${Icon("unknown")}`,
    });
    const rendered = await ui.render();
    expect(rendered).toContain('<use href="#p-i-plus"/>');
    expect(rendered).not.toContain("unknown");
    const preview = await ui.preview();
    expect(preview).toContain('<symbol id="p-i-plus"');
    expect(ui.shell()).toContain('<symbol id="p-i-plus"');
  });

  test("Details, Progress, Code, Drawer, and Pagination render expected markup", () => {
    const d = Details({ id: "d1", summary: "More", open: true }, "Body").__html;
    expect(d).toContain('class="details"');
    expect(d).toContain("open");
    expect(d).toContain("<summary>More</summary>");

    const pr = Progress({ value: 150, max: 200, tone: "ok", label: "Upload" }).__html;
    expect(pr).toContain('class="prog ok"');
    expect(pr).toContain('aria-valuenow="150"');
    expect(pr).toContain('style="width:75%"');

    const c = Code({ title: "main.ts" }, "const x = 1;").__html;
    expect(c).toContain("<header>main.ts</header>");
    expect(c).toContain("<pre><code>const x = 1;</code></pre>");

    const dr = Drawer({ id: "dr1", title: "Inspector" }, "Details").__html;
    expect(dr).toContain('class="dialog drawer"');
    expect(dr).toContain("popover");

    const pg = Pagination({ page: 2, totalPages: 5 }).__html;
    expect(pg).toContain("Page 2 of 5");
    expect(pg).toContain("Previous");
    expect(pg).toContain("Next");

    const kv = Kv({
      cols: 2,
      items: [
        { label: "ID", value: "n-42", mono: true },
        { label: "Status", value: "ready" },
      ],
    }).__html;
    expect(kv).toContain('class="kv cols"');
    expect(kv).toContain("--cols:2");
    expect(kv).toContain('<dd class="mono">n-42</dd>');
  });

  describe("runtime: confirm, >6 tabs, and URL sync", () => {
    beforeAll(() => {
      GlobalRegistrator.register({ url: "http://localhost/ui/?page=2", settings: { disableCSSFileLoading: true } });
    });
    afterAll(async () => {
      await GlobalRegistrator.unregister();
    });

    test("p-confirm prompts before calling tool, >6 tabs toggle data-open, syncUrl syncs query params", async () => {
      document.body.innerHTML = "";
      const calls: Array<{ tool: string; args: Record<string, unknown> }> = [];
      let syncCount = 0;

      const tabs = Array.from({ length: 8 }, (_, i) => ({ label: `T${i}`, content: `Panel ${i}` }));
      const viewHtml = `<p-f id="p-root">${html`${Tabs({ id: "many", tabs })}${Button({ tool: "del_item", confirm: "Delete item?", variant: "danger" }, "Delete")}${Button({ set: { page: 3 } }, "P3")}`.__html}</p-f>`;

      start(
        {
          async call(tool, args) {
            if (tool === "p_sync") {
              syncCount++;
              return { structuredContent: { h: "h1", html: viewHtml } };
            }
            calls.push({ tool, args });
            return { structuredContent: {} };
          },
        },
        { poll: 60_000, syncUrl: true },
      );

      await expect.poll(() => document.querySelector("#many")).not.toBeNull();
      // Initial sync should have received page: 2 from URL
      expect(syncCount).toBeGreaterThanOrEqual(1);

      // 8th tab (index 7) toggles data-open on panel 7
      const r7 = document.getElementById("many-7") as HTMLInputElement;
      r7.click();
      const panels = document.querySelectorAll("#many > .panel");
      expect(panels[7].hasAttribute("data-open")).toBe(true);
      expect(panels[0].hasAttribute("data-open")).toBe(false);

      // p-set updates URL
      document.querySelector<HTMLButtonElement>("[p-set]")!.click();
      expect(window.location.search).toBe("?page=3");

      // p-confirm blocks immediate call until confirmed
      document.querySelector<HTMLButtonElement>('[hx-tool="del_item"]')!.click();
      expect(calls).toHaveLength(0);
      const dlg = document.querySelector("dialog.p-confirm")!;
      expect(dlg.querySelector("p")!.textContent).toBe("Delete item?");
      const buttons = dlg.querySelectorAll("button");
      expect(buttons[1].className).toContain("danger");
      buttons[1].click();
      await expect.poll(() => calls.length).toBe(1);
      expect(calls[0].tool).toBe("del_item");
    });
  });
});
