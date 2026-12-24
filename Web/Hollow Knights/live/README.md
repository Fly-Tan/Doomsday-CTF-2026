# Hollow Knights — Local Live Instance Recreation

**Original service (external link provided with the challenge):**
`https://hollow-knight-psi.vercel.app/`

This folder is a complete static snapshot of the provided live web game:
`index.html`, `style.css`, `sound.js`, `game.js`.

## Run

```bash
cd "Web/Hollow Knights/live"
python3 -m http.server 8000
# open http://localhost:8000
```

Or with Docker:

```bash
docker build -t hollow-knights-live .
docker run --rm -p 8000:8000 hollow-knights-live
```

The game runs entirely client-side; the flag is produced by the game logic in `game.js`.
