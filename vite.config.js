import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // le build marche aussi dans un sous-dossier (GitHub Pages, serveur de l'école…)
  server: {
    port: 5180,  // 5173 est pris par l'interface SimData
    host: true,  // accessible depuis le téléphone sur le même wifi
    open: true,
  },
  preview: { port: 5180, host: true },
});
