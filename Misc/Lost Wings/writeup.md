# Lost Wings — Writeup

| Field | Value |
| --- | --- |
| Category | Misc |
| Difficulty | EASY |
| Author | D@m0n |
| Points | 100 |
| Flag | `EXOQ{B1rds_r3qu1r3s_fl@ppy_w1ngs_t0_fly}` |

## Summary

The provided `FB.zip` contains a 7z archive that extracts into an unpacked Android/Flappy Bird APK-like directory. Most text and `.dat` files contain decoy flags or random noise. The real payload is hidden in a file that is named like an image but is actually ASCII text:

`FB/res/drawable-xxhdpi/flappy.webp`

It is the only file in the archive with a much newer modification timestamp (2026-08-17) than the original 2014 APK files. Its contents are a 400-character Base64 string with no trailing newline.

## Solution

### 1. Extract the attachments

```bash
unzip FB.zip          # -> FB.7z
7z x FB.7z            # -> FB/
```

Inspect the extracted tree. The many `expX{...}` strings in `.txt`/`.cfg` files are decoys (the actual event flag format is `EXOQ{...}`), and the 80-character `.dat` files are noise.

The suspicious file is `FB/res/drawable-xxhdpi/flappy.webp`:

```bash
file FB/res/drawable-xxhdpi/flappy.webp
# ASCII text, with very long lines (400), with no line terminators
```

### 2. Decode the nested layers

The file contains:

```text
UFZFeVRXZFJNazFuUlZST1oxbHFUbWROZWs1blRXMU9aMDE2VFdkTmFrNW5XV3BPWjBsRVRtZEZNazVuUlZkT1oxbHFUbWRGVjA1blkwUk9aMUZxVG1kbmFrNW5XVVJPWjBWdFRtZEZhazVuV1dwT1oyZDZUbWRKZWsxbmExUk9aMFZ0VG1kSlJFNW5WVlJPWjFWcVRtZEZNazVuYTNwTlowMXRUbWRGVjA1blJUSk9aMVZVVG1kalZFNW5VVWRPWjFsdFRtZEpWRTVuU1hwTloxRkhUbWROYlU1bmEzcE5aMDF0VG1kRlYwNW5aM3BPWjFsVVRtZGpWRTVuVVVkT1owRlVUbWRSZWs1blowUk9aMGxVVG1kTlJFNW5VWHBPWjBsdFRtZFZWRTQ9
```

The layers are:

1. **Base64 decode** → 300-character Base64 string (`PVEyTWdRMk1n...`).
2. **Base64 decode** → 224-character string starting with `=` (`=Q2MgQ2Mg...`).
3. **Reverse the string** → valid Base64 (`TNguTgIm...`).
4. **Base64 decode** → ASCII hex pairs separated by spaces:
   ```text
   55 6b 74 43 52 48 74 50 4d 57 56 78 5a 6c 39 6c 4d 32 52 6f 4d 57 55 7a 5a 6c 39 7a 65 55 42 6a 59 32 78 66 61 6a 46 68 64 47 5a 66 5a 7a 42 66 63 33 6c 73 66 51 3d 3d
   ```
5. **Remove spaces and hex-decode** → Base64 string:
   ```text
   UktCRHtPMWVxZl9lM2RoMWUzZl9zeUBjY2xfajFhdGZfZzBfc3lsfQ==
   ```
6. **Base64 decode** →
   ```text
   RKBD{O1eqf_e3dh1e3f_sy@ccl_j1atf_g0_syl}
   ```
7. **ROT13** →
   ```text
   EXOQ{B1rds_r3qu1r3s_fl@ppy_w1ngs_t0_fly}
   ```

### 3. Solver

```python
import base64, binascii, codecs

s = open("FB/res/drawable-xxhdpi/flappy.webp").read().strip()

s = base64.b64decode(s).decode()               # layer 1
s = base64.b64decode(s).decode()               # layer 2
s = s[::-1]                                    # layer 3: reverse
s = base64.b64decode(s).decode()               # layer 4
s = binascii.unhexlify(s.replace(" ", "")).decode()  # layer 5: hex
s = base64.b64decode(s).decode()               # layer 6
flag = codecs.decode(s, "rot_13")              # layer 7: ROT13

print(flag)
```

Output:

```text
EXOQ{B1rds_r3qu1r3s_fl@ppy_w1ngs_t0_fly}
```

## Flag

```text
EXOQ{B1rds_r3qu1r3s_fl@ppy_w1ngs_t0_fly}
```
