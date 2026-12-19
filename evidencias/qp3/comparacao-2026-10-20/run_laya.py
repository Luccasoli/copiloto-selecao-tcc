# Executa o Laya na QP3 (protocolo-qp3.md §6): 6 currículos da QP1 × 3 repetições,
# as três perguntas na mesma chamada, como no Jev. Mesmo checkpoint do teste de 11/10.
# Uso (no container isolado): python /work/run_laya.py /work/inputs.json /work/raw-laya.jsonl
import json, sys, time, platform
import laya

REVISION = "7b928d828b7b0e022f929d9bd2e44165aa270148"
REPS = 3
inputs = json.load(open(sys.argv[1]))
out = open(sys.argv[2], "w")

t = time.time()
agent = laya.load("convaiinnovations/laya", subfolder="multilingual", revision=REVISION)
load_s = time.time() - t
print("carga", round(load_s, 1), "s")

for q in inputs["qp1"]:
    for rep in range(1, REPS + 1):
        t0 = time.perf_counter()
        r = agent.predict(q["state"], q["questions"])
        wall_ms = (time.perf_counter() - t0) * 1000
        answers = {k: {"probabilities": {str(i): float(a["probabilities"][str(i)]) for i in range(5)}}
                   for k, a in r["answers"].items()}
        out.write(json.dumps({"id": f"qp1|{q['profileId']}|{rep}", "phase": "qp1", "profileId": q["profileId"],
                              "rep": rep, "status": "ok", "model": f"laya-multilingual@{REVISION[:7]}",
                              "laya": laya.__version__, "machine": platform.machine(), "loadSeconds": load_s,
                              "wallMs": wall_ms, "answers": answers}, ensure_ascii=False) + "\n")
        print(q["profileId"], rep, round(wall_ms), "ms")
out.close()
