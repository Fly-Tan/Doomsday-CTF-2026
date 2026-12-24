# Hollow Knights — Writeup

| Field | Value |
| --- | --- |
| Category | Web |
| Difficulty | EASY |
| Author | Diavolo |
| Points | 100 |
| Live game | https://hollow-knight-psi.vercel.app/ |
| Flag | `EXOQ{h0ll0w_r3m@1ns_1n_th3_p0rt@l}` |

## Summary

The challenge is a single-page, entirely **client-side** Hollow Knight–style canvas game. There is no backend and no server-side validation of progress. The flag is a static XOR-encrypted byte array embedded in `game.js`, decrypted with a key built from four boolean game-state checks. Because all state lives in JavaScript globals, you can either set the winning state directly in DevTools or reconstruct the key statically from the source.

## Analysis

`index.html` loads `sound.js` and `game.js`. The victory modal initially displays a decoy placeholder `expX{...}`, which is replaced when `winGame()` calls `decryptFlag()` (`game.js:2463-2478`).

The flag logic (`game.js:2447-2461`):

```js
function getPart1() { return bossDefeated ? "void_" : "fail1_"; }
function getPart2() { return pogoCount >= 1 ? "knight_" : "fail2_"; }
function getPart3() { return visitedRoom3 ? "radiance_" : "fail3_"; }
function getPart4() { return gameState === STATES.VICTORY ? "key_99" : "fail4"; }

function decryptFlag() {
  const key = getPart1() + getPart2() + getPart3() + getPart4();
  const encrypted = [51, 55, 38, 53, 36, 3, 94, 5, 11, 88, 3, 0, 0, 82, 9, 41, 80, 0, 16, 58, 110, 5, 58, 13, 55, 10, 102, 6, 95, 27, 16, 31, 7, 19];
  let flag = "";
  for (let i = 0; i < encrypted.length; i++) {
    flag += String.fromCharCode(encrypted[i] ^ key.charCodeAt(i % key.length));
  }
  return flag;
}
```

The four state checks correspond to gameplay achievements:

| Variable | Gameplay requirement |
| --- | --- |
| `bossDefeated` | Defeat The Radiance in Room 3 |
| `pogoCount >= 1` | Perform at least one downward nail pogo on spikes, saws, or enemies |
| `visitedRoom3` | Enter Room 3 (The Void Sanctum) |
| `gameState === STATES.VICTORY` | Reach the victory state |

When all four hold, the repeating XOR key is `void_knight_radiance_key_99`.

## Solution 1 — DevTools console (no script needed)

Open the game in a browser, press `F12` → **Console**, and run:

```js
pogoCount = 1; visitedRoom3 = true; winGame();
```

`winGame()` is the exact function the game calls on boss death (`game.js:2040`); it sets `bossDefeated = true` and `gameState = STATES.VICTORY`, then renders `decryptFlag()` into the victory screen. The other two assignments fill in the conditions `winGame()` does not set itself — omitting them changes the key to `void_fail2_fail3_key_99` and produces garbage.

The **VOID CONQUERED** modal then shows the flag with a **Copy** button.

## Solution 2 — Static decryption from source

Since the encrypted array and the success key are both in `game.js`, the flag can be recovered without ever running the game:

```python
enc = [51, 55, 38, 53, 36, 3, 94, 5, 11, 88, 3, 0, 0, 82, 9, 41, 80, 0,
       16, 58, 110, 5, 58, 13, 55, 10, 102, 6, 95, 27, 16, 31, 7, 19]
key = "void_knight_radiance_key_99"
print("".join(chr(enc[i] ^ ord(key[i % len(key)])) for i in range(len(enc))))
```

Output:

```
EXOQ{h0ll0w_r3m@1ns_1n_th3_p0rt@l}
```

## Note on legit play

Playing through normally is technically possible but impractical: Room 1 requires clearing all 4 enemies to unlock the gate, Room 2 is a spike/sawblade gauntlet, and Room 3's boss has `maxHp: 1000` while each nail hit deals only `1` damage (`game.js:469`) with an 18-frame attack cooldown, i.e. 1000 hits while dodging five attack patterns. The intended solution is client-side state manipulation or source analysis.

## Root cause

Trusting client-side state to protect a secret. The flag is neither fetched from nor verified by a server, so any player can set the required flags or decrypt the embedded ciphertext offline.
