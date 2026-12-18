import { rmSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { resolve } from "node:path";
import { defineConfig } from "vite";

/* IPv4 address of this PC on the local network: the Android app's default SimData host
 * (in the app, "localhost" is the phone itself). Virtual adapters (Hyper-V, WSL, VMs, Docker) are
 * skipped; SIMDATA_HOST overrides the choice. */
function lanHost() {
  if (process.env.SIMDATA_HOST) return process.env.SIMDATA_HOST;
  const virtual =
    /vEthernet|WSL|VirtualBox|VMware|Docker|Hyper-V|vboxnet|docker|br-|veth/i;
  const found = [];
  for (const [name, list] of Object.entries(networkInterfaces()))
    for (const i of list || [])
      if (i.family === "IPv4" && !i.internal && !virtual.test(name))
        found.push(i.address);
  const rank = (a) =>
    a.startsWith("192.168.") ? 0 : a.startsWith("10.") ? 1 : 2;
  return found.sort((a, b) => rank(a) - rank(b))[0] || "localhost";
}

/* The public site (`vite build --mode public`, deployed by .github/workflows/public.yml from the `demo-v2` branch):
 * Create your refuge (v2) only. v1 (the game videos) and v4 (the Hollow Knight game) are left out: their modules
 * become empty stubs, game.html is not built, and their local media are removed from the output even when
 * built on a PC that has them. */
const LEFT_OUT = /[\\/]src[\\/](v1[\\/]v1|v4[\\/]choice)\.js$/;
function onlyV2() {
  return {
    name: "only-v2",
    enforce: "pre",
    async resolveId(source, importer, options) {
      const r = await this.resolve(source, importer, { ...options, skipSelf: true });
      return r && LEFT_OUT.test(r.id) ? "\0left-out" : null;
    },
    load: (id) => (id === "\0left-out" ? "export const openV1 = null, openGames = null;" : null),
    // the landing (never shown there) loses its v1 and v4 buttons
    transformIndexHtml: (html) => html.replace(/\s*<button data-go="v[14]">[\s\S]*?<\/button>/g, ""),
    closeBundle() {
      // (also the old folders from before the 17.12 refactor, see .gitignore)
      for (const dir of ["v1", "v4", "shared/audio", "videos", "bench", "audio"])
        rmSync(resolve("dist", dir), { recursive: true, force: true });
    },
  };
}

export default defineConfig(({ mode }) => {
  const isPublic = mode === "public";
  return {
    base: "./", // the build also works from a subfolder (GitHub Pages, school server…)
    define: { __LAN_HOST__: JSON.stringify(lanHost()), __PUBLIC__: isPublic },
    plugins: isPublic ? [onlyV2()] : [],
    server: {
      port: 5180, // 5173 is taken by the SimData interface
      host: true, // reachable from the phone on the same Wi-Fi
      open: true,
    },
    preview: { port: 5180, host: true },
    // three pages: the refuges (index.html), the game page (game.html) and the v2 design system (design-system.html);
    // the public site has only the refuges
    build: {
      rollupOptions: {
        input: isPublic
          ? { main: "index.html" }
          : { main: "index.html", game: "game.html", design: "design-system.html" },
      },
    },
  };
});
