"""Test end-to-end µEQ su znote-ledger (TESTNET) · ZDOS1.3.
Uso (dalla box, MAI sul VPS): UEQ_REPO=/percorso/uEQ ZNOTE_TOKEN=... python3 test-ueq.py <api> [--stale]
"""
import copy, json, os, sys, time
sys.path.insert(0, os.environ.get("UEQ_REPO", "."))
from ueq.client import call, mine  # noqa: E402

api, tok = sys.argv[1], os.environ["ZNOTE_TOKEN"]
ok = True
def check(name, cond, extra=""):
    global ok; ok &= bool(cond); print(("PASS " if cond else "FAIL ") + name, extra)

c, j = call(api + "/ueq/job", "x" * 30); check("senza sessione -> 401", c == 401, c)
c, j = call(api + "/ueq/job", tok); share = mine(j, j["ts"] / 1000 + j["ttlSec"] - 1)
c, r = call(api + "/ueq/submit", tok, {"jobId": j["jobId"], "share": share}); check("share valido accettato", c == 200 and r.get("accepted"), r.get("reward"))
c, r = call(api + "/ueq/submit", tok, {"jobId": j["jobId"], "share": share}); check("replay rifiutato", c == 409, r.get("reason"))
c, j = call(api + "/ueq/job", tok); share = mine(j, j["ts"] / 1000 + j["ttlSec"] - 1)
bad = copy.deepcopy(share); bad["proof"]["indices"][0] ^= 1
c, r = call(api + "/ueq/submit", tok, {"jobId": j["jobId"], "share": bad}); check("indici alterati rifiutati", c == 422, r.get("reason"))
bad = copy.deepcopy(share); bad["proof"]["ts"] -= 1
c, r = call(api + "/ueq/submit", tok, {"jobId": j["jobId"], "share": bad}); check("ts diverso dal job rifiutato", c == 422, r.get("reason"))
c, r = call(api + "/ueq/submit", tok, {"jobId": j["jobId"], "share": share}); check("share buono dopo i tentativi accettato", c == 200 and r.get("accepted"))
if "--stale" in sys.argv:
    c, j = call(api + "/ueq/job", tok); share = mine(j, j["ts"] / 1000 + j["ttlSec"] - 1)
    wait = j["ts"] / 1000 + j["ttlSec"] + 2 - time.time(); print(f"attendo {wait:.0f}s per il test stale"); time.sleep(max(0, wait))
    c, r = call(api + "/ueq/submit", tok, {"jobId": j["jobId"], "share": share}); check("share oltre la finestra del server rifiutato (stale)", c == 410, r.get("reason"))
print("TUTTI OK" if ok else "QUALCOSA NON VA"); sys.exit(0 if ok else 1)
