import { networkInterfaces } from "node:os";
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

export default defineConfig({
  base: "./", // the build also works from a subfolder (GitHub Pages, school server…)
  define: { __LAN_HOST__: JSON.stringify(lanHost()) },
  server: {
    port: 5180, // 5173 is taken by the SimData interface
    host: true, // reachable from the phone on the same Wi-Fi
    open: true,
  },
  preview: { port: 5180, host: true },
  // three pages: the refuges (index.html), the game page (game.html) and the v2 design system (design-system.html)
  build: { rollupOptions: { input: { main: "index.html", game: "game.html", design: "design-system.html" } } },
});
