"""Who is calling: each browser holds a random secret device token.

The token is sent in the ``X-GymSense-Device`` header. The server never stores it:
workouts are keyed by its SHA-256 hash, so history can only be read or written by
the device that knows the token, and a leaked database does not reveal tokens.
"""
import hashlib
import re

from fastapi import Header, HTTPException

DEVICE_HEADER = "X-GymSense-Device"
# 32+ URL-safe characters is at least 192 bits from the client's generator; never guessable.
_TOKEN_RE = re.compile(r"^[A-Za-z0-9_-]{32,128}$")


def owner_id_for(token: str) -> str:
    return hashlib.sha256(token.encode("ascii")).hexdigest()


def get_owner_id(x_gymsense_device: str | None = Header(default=None)) -> str:
    if not x_gymsense_device or not _TOKEN_RE.fullmatch(x_gymsense_device):
        raise HTTPException(status_code=401, detail=f"Missing or invalid {DEVICE_HEADER} header")
    return owner_id_for(x_gymsense_device)
