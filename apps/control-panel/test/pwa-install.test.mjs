import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
const javascript = readFileSync(new URL("../public/control-panel.js", import.meta.url), "utf8");
const manifest = JSON.parse(readFileSync(new URL("../public/manifest.webmanifest", import.meta.url), "utf8"));
const serviceWorker = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
const stylesheet = readFileSync(new URL("../public/control-panel.css", import.meta.url), "utf8");
const moduleCatalog = readFileSync(new URL("../public/control-panel.js", import.meta.url), "utf8");

describe("CGNForce installable Command Deck", () => {
  it("declares a standalone Thai PWA with the official CGNForce icon", () => {
    expect(html).toContain('rel="manifest" href="./manifest.webmanifest"');
    expect(html).toContain('id="install-app-button"');
    expect(manifest.name).toBe("CGNForce AI FinallyCore");
    expect(manifest.lang).toBe("th");
    expect(manifest.display).toBe("standalone");
    expect(manifest.icons[0].src).toBe("./cgnforce-mark.svg");
    expect(manifest.icons[0].sizes).toBe("any");
    expect(manifest.icons[0].purpose).toContain("maskable");
  });

  it("wires native install prompt and registers service worker on secure origins", () => {
    expect(javascript).toContain("beforeinstallprompt");
    expect(javascript).toContain("promptEvent.prompt()");
    expect(javascript).toContain('navigator.serviceWorker.register("./sw.js"');
    expect(javascript).toContain('window.matchMedia("(display-mode: standalone)")');
    expect(stylesheet).toContain(".install-app-button");
    expect(moduleCatalog).toContain("const modules = [");
    for (const slug of ["cgn-ai-center", "artifact-hub", "cgnflow-auto-gen", "cgnmeta-auto-bot", "cgnreel-auto-bot", "cgn-multiphone-manager", "cgnpettransform", "ai-image-studio", "feline-universe", "media-qc-checker", "publish-telemetry", "grooming-bridge"]) {
      expect(moduleCatalog).toContain('slug: "'+slug+'"');
    }
    expect(moduleCatalog).toContain("const workflowModules = [");
    expect(moduleCatalog).toContain("workflow-module-grid");
  });

  it("caches only the static app shell and provides an offline navigation fallback", () => {
    expect(serviceWorker).toContain("caches.open(CACHE_NAME)");
    expect(serviceWorker).toContain("caches.match(INDEX_URL)");
    expect(serviceWorker).toContain('if (request.method !== "GET") return;');
    expect(serviceWorker).toContain("if (url.origin !== self.location.origin) return;");
  });
});
