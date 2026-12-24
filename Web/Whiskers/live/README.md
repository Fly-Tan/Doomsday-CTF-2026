# Whiskers — Local Live Instance Recreation

**Original service (ExoQuest per-participant Docker instance):**
`https://whiskers-33e024-2c88dc7f.chall.exoquest.dev` (container port `8000`, HTTP)

This folder recreates the live web application from a snapshot of the running container,
taken while the instance was active. It includes:

- `pages/` — captured HTML for every public route (`/`, `/episodes`, `/characters`,
  `/gallery`, `/museum`, `/timeline`, `/about`, `/contact`, `/search`, all 15 `/watch/<id>`
  episodes) plus the discovered hidden routes `/internal-eec88619` and `/employee-2e77eca9`.
- `static/` — captured stylesheet (`css/style.css`) and all 14 SVG images.
- `chall_secrets.py` — sealed clues and their de-sealed values, recovered using the
  `X-Whiskers-Studio` header key advertised by the server.
- `server.py` — Flask server that serves the snapshot and re-implements the
  studio-cipher hint headers, the djb2 proof-of-work employee portal, and the
  `/archive` / `/vault` gate.

## Run

```bash
cd "Web/Whiskers/live"
pip install -r requirements.txt
python3 server.py        # http://localhost:8000
```

Or with Docker:

```bash
docker build -t whiskers-live .
docker run --rm -p 8000:8000 whiskers-live
```

## Recovered stage chain (for context)

1. View source on any page: `archive_index (sealed): eAEHBw4XHBJBbBcGC1FOV10U`.
2. Response headers reveal `X-Whiskers-Vault: clues are sealed with the studio cipher;
   the key is the X-Whiskers-Studio header` and `X-Whiskers-Studio: Whiskers-Archival-System`.
3. Base64 + repeating-key XOR with `Whiskers-Archival-System` unseals:
   - `archive_index` -> `/internal-eec88619`
   - `EMP-ACCESS-TOKEN` (`YgpdS1pcFhccIhcFDFBOBVoeZx8SEgRZ`) -> `5b4819dd1cefd98d634fafa4`
   - migration codex -> `staff_portal=/employee-2e77eca9;master_reel=ep-master`
4. `/employee-2e77eca9` requires a JS-computed djb2 proof-of-work, the access token,
   the lore answer `1953` (Inky's debut year), and a blank honeypot `company` field.
5. Deeper stages (`/archive`, `/vault`) are gated by an additional request header.
