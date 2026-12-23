"""Comprueba cada suceso en la Wikipedia (que el artículo mencione el año), busca una
foto libre y un trozo de la canción del año. Deja datos.json para revisarlo a mano."""
import json, re, sys, time, unicodedata, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
UA = {"User-Agent": "JuegoFamilia/1.0 (https://github.com/jalbertivega98-ops/JuegoFamilia)"}
def get(u):
    for i in range(4):
        try: return json.load(urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=20))
        except Exception as e: err = e; time.sleep(2 + 3 * i)
    return {}
def wiki(t):
    q = dict(action="query", format="json", formatversion=2, redirects=1, titles=t, prop="pageimages|revisions", piprop="thumbnail|name", pithumbsize=960, pilicense="free", rvprop="content", rvslots="main")
    p = (get("https://es.wikipedia.org/w/api.php?" + urllib.parse.urlencode(q)).get("query", {}).get("pages") or [{}])[0]
    txt = (((p.get("revisions") or [{}])[0].get("slots") or {}).get("main") or {}).get("content", "")
    return dict(img=(p.get("thumbnail") or {}).get("source", ""), file=p.get("pageimage", ""), txt=txt, ok=not p.get("missing") and bool(p))
norm = lambda s: re.sub(r"[^a-z0-9 ]", "", unicodedata.normalize("NFD", s.lower()).encode("ascii", "ignore").decode())
def song(l):
    y, t, a = l.split("|")
    j = get("https://itunes.apple.com/search?" + urllib.parse.urlencode(dict(term=f"{t} {a}", entity="song", country="ES", limit=15)))
    bad = r"karaoke|tribute|cover|remix|live|directo|instrumental|remaster 20.*live"
    r = [x for x in j.get("results", []) if x.get("previewUrl") and norm(a).split()[-1] in norm(x["artistName"]) and norm(t).split()[0] in norm(x["trackName"])]
    r.sort(key=lambda x: bool(re.search(bad, x["trackName"].lower())))
    return y, (dict(title=r[0]["trackName"], artist=r[0]["artistName"], preview=r[0]["previewUrl"]) if r else None)
if __name__ == "__main__":
    out = {}; jobs = []
    for l in open("sucesos.txt").read().splitlines():
        y, *r = l.split("|"); out[y] = dict(f=[], s=None)
        for i in range(0, 6, 2): jobs.append((y, r[i], r[i + 1]))
    with ThreadPoolExecutor(3) as ex: res = list(ex.map(lambda j: wiki(j[2]) if j[2] else dict(img="", file="", txt="", ok=True), jobs))
    for (y, f, t), w in zip(jobs, res):
        out[y]["f"].append(dict(t=f, w=t, img=w["img"], file=w["file"]))
        if t and (not w["ok"] or y not in w["txt"]): print("REVISAR", y, f, "|", t, "" if w["ok"] else "NO EXISTE")
    for l in open("canciones.txt").read().splitlines():
        y, s = song(l); out[y]["s"] = s; time.sleep(1.2)
        if not s: print("SIN CANCION", l)
        elif "-v" in sys.argv: print(y, s["title"], "-", s["artist"])
        json.dump(out, open("datos.json", "w"), ensure_ascii=False, indent=0)
    print("FIN")
