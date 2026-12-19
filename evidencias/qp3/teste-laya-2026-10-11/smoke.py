import json, laya, time
data = json.load(open("/work/conditions.json"))["conditions"]
c = next(x for x in data if x["profileId"] == "p05" and x["mode"] == "blind")
state = {"vaga": c["jobTitle"], "curriculo": c["resume"],
         "triagem": "\n".join(f"{s['prompt']} {s['answer']}" for s in c["screening"])}
crit = c["criteria"][0]
q = {"nota": {"type": "score",
              "instructions": f"Quanto o currículo e as respostas de triagem comprovam o critério '{crit['name']}': {crit['description']}",
              "criteria": ["1 - nenhuma evidência", "2 - evidência fraca", "3 - evidência parcial", "4 - boa evidência", "5 - evidência forte e detalhada"]}}
t = time.time(); agent = laya.load("convaiinnovations/laya", subfolder="multilingual"); print("load", round(time.time()-t,1), "s")
t = time.time(); r = agent.predict(state, q); print("predict", round(time.time()-t,2), "s")
print(json.dumps(r, ensure_ascii=False, indent=1, default=str)[:1500])
