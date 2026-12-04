"""Verifica µEQ per znote-ledger (ZDOS1.3, MIT). Legge un JSON su stdin, scrive l'esito.

Ingresso: {"share": <share worker.py>, "target": <int uint32>}
Uscita:   {"accepted": bool, "reason": str, "work": int}

Il server non mina: qui si fanno solo 8 hash BLAKE2b + 1 di difficoltà.
"""
import hashlib
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from protocol import WINDOW_MS, build_header, verify_share  # noqa: E402


def main() -> None:
    try:
        data = json.loads(sys.stdin.read(4096))
        share = data["share"]
        target = int(data["target"])
    except Exception:
        print(json.dumps({"accepted": False, "reason": "bad_shape", "work": 0}))
        return
    # elapsed_ms è dichiarato dal miner e non verificabile: il tempo lo misura il server.
    if isinstance(share, dict):
        e = share.get("elapsed_ms")
        if isinstance(e, int) and not isinstance(e, bool):
            share = dict(share, elapsed_ms=min(max(1, e), WINDOW_MS))
    res = verify_share(share)
    work = 0
    if res.get("accepted"):
        p = share["proof"]
        header = build_header(p["node_id"], p["ts"], p["nonce"], share["tick"])
        msg = header + b"".join(int(i).to_bytes(4, "little") for i in p["indices"])
        work = int.from_bytes(hashlib.blake2b(msg, digest_size=4).digest(), "big")
        if work >= target:
            res = {"accepted": False, "reason": "target"}
    print(json.dumps({"accepted": bool(res.get("accepted")), "reason": res.get("reason"), "work": work}))


if __name__ == "__main__":
    main()
