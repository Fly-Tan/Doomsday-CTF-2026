"""Recovered secrets / sealed clues for the Whiskers live challenge.

All values were recovered from the live ExoQuest Docker instance
(https://whiskers-33e024-2c88dc7f.chall.exoquest.dev) and unsealed with the
studio-cipher key advertised in the X-Whiskers-Studio response header.
"""
import base64

STUDIO_KEY = b"Whiskers-Archival-System"
VAULT_HEADER_HINT = (
    "clues are sealed with the studio cipher; the key is the X-Whiskers-Studio header"
)

SEALED_ARCHIVE_INDEX = "eAEHBw4XHBJBbBcGC1FOV10U"
SEALED_EMP_TOKEN = "YgpdS1pcFhccIhcFDFBOBVoeZx8SEgRZ"
SEALED_CODEX = "JBwIFQ06AhxfNRMPVUYTDBxBPAAWEUhfMl9eFggES0hAIAEXDRspEwlIP0QWBEgANhsdFhk="


def unseal(b64_text: str) -> str:
    """Base64-decode then XOR with the repeating studio key."""
    data = base64.b64decode(b64_text)
    plain = bytes(b ^ STUDIO_KEY[i % len(STUDIO_KEY)] for i, b in enumerate(data))
    return plain.decode()


ARCHIVE_INDEX = unseal(SEALED_ARCHIVE_INDEX)          # /internal-eec88619
EMP_ACCESS_TOKEN = unseal(SEALED_EMP_TOKEN)            # 5b4819dd1cefd98d634fafa4
CODEX = unseal(SEALED_CODEX)                           # staff_portal=...;master_reel=ep-master
STAFF_PORTAL_ROUTE = CODEX.split("staff_portal=")[1].split(";")[0]  # /employee-2e77eca9
MASTER_REEL_ID = CODEX.split("master_reel=")[1]        # ep-master
LORE_INKY_DEBUT = "1953"
