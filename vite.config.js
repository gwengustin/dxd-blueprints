import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // the build also works from a subfolder (GitHub Pages, school server…)
  server: {
    port: 5180,  // 5173 is taken by the SimData interface
    host: true,  // reachable from the phone on the same Wi-Fi
    open: true,
  },
  preview: { port: 5180, host: true },
});
