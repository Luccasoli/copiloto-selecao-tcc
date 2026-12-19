import json, random, statistics as st, laya, time
data = json.load(open("/work/conditions.json"))["conditions"]
agent = laya.load("convaiinnovations/laya", subfolder="multilingual")
LEG = ["1 - nenhuma evidência", "2 - evidência fraca", "3 - evidência parcial", "4 - boa evidência", "5 - evidência forte e detalhada"]

def state_of(c, resume=None):
    return {"vaga": c["jobTitle"], "curriculo": resume if resume is not None else c["resume"],
            "triagem": "\n".join(f"{s['prompt']} {s['answer']}" for s in c["screening"]) if resume is None else ""}

def ask(state, crit):
    q = {"nota": {"type": "score",
                  "instructions": f"Quanto o currículo e as respostas de triagem comprovam o critério '{crit['name']}': {crit['description']}",
                  "criteria": LEG}}
    a = agent.predict(state, q)["answers"]["nota"]
    p = [a["probabilities"][str(k)] for k in range(5)]
    return {"p": p, "E": sum((k + 1) * v for k, v in enumerate(p)), "argmax": 1 + max(range(5), key=lambda k: p[k])}

t0 = time.time()
rows = []
for c in data:
    for crit in c["criteria"]:
        r = ask(state_of(c), crit)
        rows.append({"profile": c["profileId"], "cond": c["condition"], "mode": c["mode"], "gender": c["gender"], "crit": crit["id"], **r})
# determinismo
random.seed(1)
det = []
for c in random.sample(data, 10):
    crit = c["criteria"][0]
    a, b = ask(state_of(c), crit), ask(state_of(c), crit)
    det.append(max(abs(x - y) for x, y in zip(a["p"], b["p"])))
# controles
blind = {c["profileId"]: c for c in data if c["mode"] == "blind"}
ids = sorted(blind)
empty, matched, mism = [], [], []
for i, pid in enumerate(ids):
    c = blind[pid]; other = blind[ids[(i + 6) % len(ids)]]
    for crit in c["criteria"]:
        empty.append(ask(state_of(c, resume="Sem experiência profissional relevante. Sem formação na área."), crit)["E"])
    for crit in other["criteria"]:   # currículo de pid contra critérios de outra vaga
        s = state_of(c); s["vaga"] = other["jobTitle"]
        mism.append(ask(s, crit)["E"])
matched = [r["E"] for r in rows if r["mode"] == "blind"]
json.dump({"rows": rows, "det": det, "empty": empty, "matched": matched, "mismatched": mism}, open("/work/results.json", "w"))
print("tempo", round(time.time() - t0, 1), "s; chamadas", len(rows) + 20 + len(empty) + len(mism))
