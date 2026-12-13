# Breather

Web prototype of the Breather.

## Requirements

Node 20.19+ or 22.12+ (`node -v`).

## Development (live reload)

```
npm install      # once
npm run dev      # http://localhost:5180, opens automatically
```

On Windows, double-clicking `start.bat` does both.
Every saved file reloads the page (CSS updates without a reload).
The `Network: http://192.168.x.x:5180` line is the address to open on a phone (same Wi-Fi network).

## Production build

```
npm run build    # creates dist/: a static site to upload as is
npm run preview  # tests the build locally
```

Paths are relative, so the site also works from a subfolder (GitHub Pages, school server…).
