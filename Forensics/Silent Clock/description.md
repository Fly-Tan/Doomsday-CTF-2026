# Silent Clock

| Field | Value |
| --- | --- |
| Category | Forensics |
| Difficulty | MEDIUM |
| Author | D@m0n |
| Points | 380 (initial: 500) |
| Solves | 13 |
| Challenge ID | `06dde22b-e752-459f-b89d-8cdbfb78c057` |
| Slug | `silent-clock-06dde2` |
| Live instance | No |

## Description

On August 15th, 2026, a Doombot implant went quiet on `EXO-SRV-01` just before containment. Inside the
host, it had been counting down to one date: **Christmas Day**, 132 days away.

Responders kept only two things: a packet capture from the final minutes and a kernel RAM snapshot taken as
the host went down. Nothing on the wire looks like a secret. Nothing in memory is labelled.

The implant sealed its last log in a vault before it stopped. Open it before the count reaches zero.

## Provided Files

- `chall.zip` (3.7 MB, sha256: `7397a8659bc3425e6809423ac61f4e86c33f168ae5a3aad839805d8493173883`)
