"""Equihash(48, 3) su BLAKE2b-48. Stesso byte layout della console µEQ."""

from __future__ import annotations

import hashlib
from typing import Iterable

N_BITS = 48
K_PARAM = 3
COLLISION_BITS = N_BITS // (K_PARAM + 1)
LIST_SIZE = 8192
SOLUTION_LEN = 1 << K_PARAM
WINDOW_MS = 48
DIFF_BITS = 8
XZSOL_PER_SHARE = 0.05


def build_header(node_id: str, ts: int, nonce: int, tick: int) -> bytes:
    header = bytearray(128)
    header[0:8] = b"uEQ/48/3"
    header[8:12] = N_BITS.to_bytes(4, "little")
    header[12:16] = K_PARAM.to_bytes(4, "little")
    nid = node_id.encode("utf-8")[:32]
    header[16 : 16 + len(nid)] = nid
    header[48:53] = b"xzSOL"
    header[56:59] = b"uEQ"
    header[64:72] = int(ts).to_bytes(8, "little")
    header[72:76] = WINDOW_MS.to_bytes(4, "little")
    header[76:80] = (int(nonce) & 0xFFFFFFFF).to_bytes(4, "little")
    header[80:84] = (int(tick) & 0xFFFFFFFF).to_bytes(4, "little")
    return bytes(header)


def hash_index(header: bytes, index: int) -> int:
    digest = hashlib.blake2b(header + int(index).to_bytes(4, "little"), digest_size=6).digest()
    return int.from_bytes(digest, "big")


def _ordered(indices: list[int]) -> bool:
    for round_i in range(K_PARAM):
        step = 1 << round_i
        span = step << 1
        for base in range(0, SOLUTION_LEN, span):
            if not indices[base] < indices[base + step]:
                return False
    return True


def _difficulty(header: bytes, indices: Iterable[int]) -> bool:
    msg = header + b"".join(int(i).to_bytes(4, "little") for i in indices)
    return hashlib.blake2b(msg, digest_size=4).digest()[0] == 0


def verify_share(
    share: dict,
    last_tick: int = 0,
    now_ms: int | None = None,
    max_skew_ms: int | None = None,
) -> dict:
    """Verifica uno share µEQ.

    `now_ms` e `max_skew_ms` sono opzionali: se passati, il verifier scarta
    gli share con timestamp lontano dal proprio orologio (`stale_ts`).
    Nota: `elapsed_ms` è dichiarato dal worker e non è verificabile.
    """
    def fail(reason: str, node_id: str = "", tick: int = 0) -> dict:
        return {
            "accepted": False,
            "reason": reason,
            "reward_share": 0,
            "node_id": node_id,
            "tick": tick,
        }

    if not isinstance(share, dict) or share.get("v") != 1 or share.get("type") != "heartbeat_share":
        return fail("bad_shape")
    proof = share.get("proof")
    if not isinstance(proof, dict):
        return fail("bad_shape")
    node_id = proof.get("node_id")
    tick = share.get("tick")
    if not isinstance(node_id, str) or not (1 <= len(node_id) <= 32):
        return fail("bad_shape")
    if any(ord(ch) < 32 or ord(ch) > 126 for ch in node_id):
        return fail("bad_shape")
    if proof.get("asset") != "xzSOL" or proof.get("proof_asset") != "uEQ":
        return fail("bad_shape")
    if proof.get("window_ms") != WINDOW_MS or proof.get("diff_bits") != DIFF_BITS:
        return fail("bad_shape")
    if not isinstance(tick, int) or isinstance(tick, bool) or tick < 1:
        return fail("bad_shape", node_id)
    nonce = proof.get("nonce")
    ts = proof.get("ts")
    elapsed = share.get("elapsed_ms")
    indices = proof.get("indices")
    if not isinstance(nonce, int) or isinstance(nonce, bool) or not 0 <= nonce <= 0xFFFFFFFF:
        return fail("bad_shape", node_id, tick)
    if not isinstance(ts, int) or isinstance(ts, bool) or ts < 0:
        return fail("bad_shape", node_id, tick)
    if now_ms is not None and max_skew_ms is not None and abs(int(now_ms) - ts) > max_skew_ms:
        return fail("stale_ts", node_id, tick)
    if not isinstance(elapsed, int) or isinstance(elapsed, bool) or not 1 <= elapsed <= WINDOW_MS:
        return fail("window_exceeded", node_id, tick)
    if not isinstance(indices, list) or len(indices) != SOLUTION_LEN:
        return fail("equihash_mismatch", node_id, tick)
    if any((not isinstance(i, int)) or isinstance(i, bool) or i < 0 or i >= LIST_SIZE for i in indices):
        return fail("out_of_range", node_id, tick)
    if len(set(indices)) != SOLUTION_LEN:
        return fail("duplicate_index", node_id, tick)
    if not _ordered(indices):
        return fail("index_order", node_id, tick)
    if not tick > last_tick:
        return fail("replay_or_stale_tick", node_id, tick)

    header = build_header(node_id, ts, nonce, tick)
    rows = [hash_index(header, i) for i in indices]
    for round_i in range(K_PARAM):
        shift = N_BITS - (round_i + 1) * COLLISION_BITS
        mask = (1 << COLLISION_BITS) - 1
        nxt: list[int] = []
        for p in range(0, len(rows), 2):
            mixed = rows[p] ^ rows[p + 1]
            if ((mixed >> shift) & mask) != 0:
                return fail("equihash_mismatch", node_id, tick)
            nxt.append(mixed)
        rows = nxt
    if rows[0] != 0:
        return fail("equihash_mismatch", node_id, tick)
    if not _difficulty(header, indices):
        return fail("difficulty", node_id, tick)
    return {"accepted": True, "reason": "ok", "reward_share": 1, "node_id": node_id, "tick": tick}


def _key(hi: int, lo: int, shift: int) -> int:
    if shift == 36:
        return (hi >> 4) & 0xFFF
    if shift == 24:
        return ((hi & 0xF) << 8) | (lo >> 24)
    return (hi << 32 | lo) & 0xFFFFFF


def _pair(rows: list[tuple[int, int, list[int]]], shift: int) -> list[tuple[int, int, list[int]]]:
    buckets: list[list[tuple[int, int, list[int]]]] = [[] for _ in range(4096 if shift else 0)]
    wide: dict[int, list[tuple[int, int, list[int]]]] = {}
    use_wide = shift == 0
    for row in rows:
        key = _key(row[0], row[1], shift)
        if use_wide:
            wide.setdefault(key, []).append(row)
        else:
            buckets[key].append(row)
    groups = wide.values() if use_wide else buckets
    out: list[tuple[int, int, list[int]]] = []
    for bucket in groups:
        n = len(bucket)
        if n < 2:
            continue
        if n > 24:
            n = 24
        for a in range(n):
            left_row = bucket[a]
            for b in range(a + 1, n):
                right_row = bucket[b]
                a_idx = left_row[2]
                b_idx = right_row[2]
                if len(a_idx) > 1 and set(a_idx) & set(b_idx):
                    continue
                if a_idx[0] < b_idx[0]:
                    left, right = left_row, right_row
                else:
                    left, right = right_row, left_row
                out.append(((left[0] ^ right[0]) & 0xFFFFFFFF, (left[1] ^ right[1]) & 0xFFFFFFFF, left[2] + right[2]))
    return out


def solve(header: bytes) -> list[list[int]]:
    rows = []
    blob = header
    for i in range(LIST_SIZE):
        digest = hashlib.blake2b(blob + i.to_bytes(4, "little"), digest_size=6).digest()
        h = int.from_bytes(digest, "big")
        rows.append((h >> 32, h & 0xFFFFFFFF, [i]))
    cur = _pair(rows, 36)
    cur = _pair(cur, 24)
    cur = _pair(cur, 0)
    return [row[2] for row in cur if row[0] == 0 and row[1] == 0 and len(row[2]) == SOLUTION_LEN]


def first_share(node_id: str, ts: int, nonce: int, tick: int) -> tuple[list[int] | None, int]:
    import time

    header = build_header(node_id, ts, nonce, tick)
    started = time.perf_counter()
    sols = solve(header)
    elapsed = max(1, round((time.perf_counter() - started) * 1000))
    if elapsed > WINDOW_MS:
        return None, elapsed
    for indices in sols:
        if _difficulty(header, indices):
            return indices, elapsed
    return None, elapsed
