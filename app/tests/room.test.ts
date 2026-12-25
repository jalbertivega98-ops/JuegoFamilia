/**
 * Room behaviour, exercised through real WebSockets in workerd.
 *
 * These tests are the safety net for the whole games migration: every existing
 * game speaks the wire protocol asserted here, so a regression in this file is a
 * regression in every migrated game. They deliberately drive the PUBLIC surface
 * (connect, send frames, read frames) rather than poking at internals.
 */

import { SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";

import * as logic from "../src/logic.js";
import { YEARS } from "../src/years.js";

/** Open a socket to a room and collect frames as they arrive. */
async function open(room = "main") {
  const res = await SELF.fetch(`https://game.test/ws/${room}`, {
    headers: { Upgrade: "websocket" },
  });
  expect(res.status).toBe(101);
  const ws = res.webSocket;
  if (!ws) throw new Error("no webSocket on the upgrade response");
  ws.accept();

  const frames: unknown[] = [];
  ws.addEventListener("message", (event: MessageEvent) => {
    const data = typeof event.data === "string" ? event.data : "";
    // Keepalive auto-responses are not protocol traffic.
    if (data === "__pong") return;
    try {
      frames.push(JSON.parse(data));
    } catch {
      frames.push(data);
    }
  });

  /** Wait for the next frame matching `pred` (frames can arrive out of step). */
  const next = async (pred: (f: any) => boolean, label: string) => {
    for (let i = 0; i < 100; i++) {
      const hit = frames.find(pred);
      if (hit) return hit as any;
      await scheduler.wait(10);
    }
    throw new Error(`timed out waiting for ${label}; got ${JSON.stringify(frames)}`);
  };

  return {
    ws,
    frames,
    next,
    send: (msg: unknown) => ws.send(JSON.stringify(msg)),
    state: () => next((f) => f?.type === "state", "a state frame"),
    error: () => next((f) => f?.type === "error", "an error frame"),
  };
}

/**
 * A fresh room name per call. Durable Object state persists across tests in the
 * pool, so reusing a literal name would inherit the previous test's seats and
 * make the suite order-dependent.
 */
let seq = 0;
function uniq(label: string): string {
  seq += 1;
  return `${label}-${seq}-${crypto.randomUUID().slice(0, 6)}`;
}

describe("routing", () => {
  it("rejects a non-upgrade request to /ws instead of waking a room", async () => {
    const res = await SELF.fetch("https://game.test/ws");
    expect(res.status).toBe(426);
  });

  it("rejects a room name that isn't a short safe label", async () => {
    const res = await SELF.fetch("https://game.test/ws/../../etc/passwd", {
      headers: { Upgrade: "websocket" },
    });
    // Either the URL normalises away or the guard rejects it — never a 101.
    expect(res.status).not.toBe(101);
  });

  it("404s a non-asset, non-ws path for a non-HTML request", async () => {
    const res = await SELF.fetch("https://game.test/api/nope");
    expect(res.status).toBe(404);
  });
});


const act = (c: any, action: unknown) => c.send({ type: "action", action });
const JPG = "/9j/" + "A".repeat(20_000);
const last = async (c: any, pred: (v: any) => boolean, label: string) => (await c.next((f: any) => f === c.frames.findLast((x: any) => x?.view) && pred(f.view), label)).view;

/** Cinco personas listas; "ana" organiza y también juega. */
async function table(n = 5) {
  const r = uniq("mesa");
  const ids = ["ana", "beto", "cruz", "dora", "eli"].slice(0, n);
  const c: any = {};
  for (const id of ids) {
    c[id] = await open(r);
    c[id].send({ type: "join", playerId: "pid-" + id });
    await c[id].state();
    act(c[id], { t: "name", name: id });
    const me = (await last(c[id], (v) => v.me, "me")).me.k;
    act(c[id], { t: "photo", k: me, data: JPG });
    act(c[id], { t: "song", kind: "verdad", title: "V-" + id, artist: "x", preview: "https://audio-ssl.itunes.apple.com/a/b.m4a", art: "javascript:alert(1)" });
    act(c[id], { t: "song", kind: "oculta", title: "O-" + id, artist: "x", preview: "https://audio-ssl.itunes.apple.com/a/b.m4a" });
    act(c[id], { t: "text", kind: "anecdotas", text: "Anecdota larga y secreta de " + id });
    act(c[id], { t: "text", kind: "odios", text: "Odio las aceitunas, firmado " + id });
    act(c[id], { t: "text", kind: "anecdotas", text: "Otra cosa que le ocurrio a " + id });
    act(c[id], { t: "text", kind: "odios", text: "Y las pasas, firmado " + id });
    act(c[id], { t: "born", year: 1950 + ids.indexOf(id) * 10 });
    await last(c[id], (v) => v.me.ready && v.me.year, "ready");
  }
  act(c.ana, { t: "host", pin: "1234" });
  const v = await last(c.ana, (x) => x.isHost && x.readyCount === n, "host");
  const k: any = Object.fromEntries(v.players.map((p: any) => [p.name, p.k]));
  return { c, k, ids, room: r, name: (x: string) => ids.find((i) => k[i] === x)! };
}

describe("la cancion secreta", () => {
  it("apuesta: todos a la vez, nadie sabe si acierta hasta el final, y se gana o pierde lo apostado", async () => {
    const { c, k, ids } = await table();
    act(c.ana, { t: "game", game: "apuesta" });
    act(c.ana, { t: "next" });
    expect((await last(c.beto, (x) => x.phase === "intro", "intro")).intro).toMatchObject({ game: "apuesta", at: 1, of: 6, rounds: 5 });
    const fichas: any = Object.fromEntries(ids.map((x) => [x, 10]));
    const seen = new Set<string>();
    for (let n = 1; n <= 3; n++) {
      act(c.ana, { t: "next" });
      const v = await last(c.ana, (x) => x.phase === "vote" && x.rounds === n, "vote");
      expect(v.round.cands.length).toBe(5);
      expect(v.due).toBeGreaterThan(Date.now());
      let owner = "";
      for (const id of ids) if ((await last(c[id], (x) => x.phase === "vote" && x.rounds === n, "vote")).round.own) owner = id;
      c.beto.frames.length = 0;
      act(c.beto, { t: "vote", who: k.cruz, bet: 3 });
      expect((await c.beto.error()).error).toMatch(/Espera a que suene/);
      await scheduler.wait(3300);
      const crowd = ids.filter((x) => x !== owner), other = k[crowd[0]!];
      const mark = Object.fromEntries(ids.map((x) => [x, c[x].frames.length]));
      act(c[crowd[1]!], { t: "vote", who: k[owner], bet: 1 });
      await last(c.ana, (x) => x.round.votes === 1, "1");
      act(c[crowd[2]!], { t: "vote", who: k[owner], bet: 3 });
      await last(c.ana, (x) => x.round.votes === 2, "2");
      act(c[crowd[3]!], { t: "vote", who: other, bet: 3 });
      act(c[owner], { t: "vote", who: other, bet: 3 });
      await last(c.ana, (x) => x.round.votes === 4, "4");
      const secret = JSON.stringify(ids.flatMap((x) => c[x].frames.slice(mark[x]).map((f: any) => [f.view?.round?.tally, f.view?.round?.reveal])));
      expect(secret).not.toMatch(/who|gains/);
      act(c[crowd[0]!], { t: "vote", who: k[crowd[1]!], bet: 2 });
      const r = await last(c.ana, (x) => x.phase === "reveal" && x.rounds === n, "reveal");
      expect(r.round.reveal.by).toBe(k[owner]);
      seen.add(r.round.reveal.song.title);
      const want: any = { [crowd[1]!]: 1, [crowd[2]!]: 3, [crowd[3]!]: -2, [crowd[0]!]: -1 };
      for (const [id, g] of Object.entries(want) as any) { const real = Math.max(g, -fichas[id]); fichas[id] += real; if (real) expect(r.round.reveal.gains[k[id]]).toBe(real); }
      for (const p of r.players) expect(p.score).toBe(fichas[p.name]);
    }
    expect(seen.size).toBe(3);
  }, 20000);

  it("textos: tres lo defienden, votos a la vista y salidas repartidas", async () => {
    const { c, k, ids, name } = await table();
    act(c.ana, { t: "game", game: "odios" });
    act(c.ana, { t: "next" });
    const times: any = Object.fromEntries(ids.map((x) => [x, 0]));
    for (let i = 0; i < 5; i++) {
      act(c.ana, { t: "next" });
      const r = (await last(c.ana, (x) => x.phase === "stage" && x.rounds === i + 1, "stage")).round;
      const stage = r.cands.map(name), crowd = ids.filter((x) => !stage.includes(x)), owner = ids.find((x) => r.text.endsWith(x))!;
      expect(stage).toContain(owner);
      stage.forEach((x: string) => times[x]++);
      expect(Math.max(...(Object.values(times) as number[])) - Math.min(...(Object.values(times) as number[]))).toBeLessThanOrEqual(2);
      act(c.ana, { t: "tovote" });
      await last(c[crowd[0]!], (x) => x.phase === "vote" && x.rounds === i + 1, "vote");
      const pick = i % 2 ? r.cands.find((x: string) => x !== k[owner]) : k[owner];
      act(c[crowd[0]!], { t: "vote", who: pick });
      expect((await last(c[stage[0]], (x) => x.round.votes === 1, "tally")).round.tally).toMatchObject([{ k: k[crowd[0]!], who: pick }]);
      act(c[crowd[1]!], { t: "vote", who: pick });
      const g = (await last(c.ana, (x) => x.phase === "reveal" && x.rounds === i + 1, "reveal")).round.reveal;
      expect(g.gains).toEqual(pick === k[owner] ? { [pick]: 3, [k[crowd[0]!]]: 2, [k[crowd[1]!]]: 2 } : { [pick]: 3 });
    }
    act(c.ana, { t: "next" });
    expect((await last(c.ana, (x) => x.phase === "intro" && x.rounds === 5, "siguiente")).game).toBe("canciones");
  });

  it("con menos de 4 no empieza y los secretos no llegan ni a quien organiza", async () => {
    const { c } = await table(3);
    act(c.ana, { t: "next" });
    expect((await c.ana.error()).error).toMatch(/4 personas/);
    expect(JSON.stringify(c.ana.frames)).not.toMatch(/V-beto|O-cruz/);
  });

  it("solo manda quien organiza y el PIN protege el puesto", async () => {
    const { c } = await table(4);
    for (const [a, re] of [[{ t: "next" }, /organiza/], [{ t: "host", pin: "9999" }, /PIN/], [{ t: "photo", k: "p1", data: JPG }, /no es tuya/]] as const) {
      c.beto.frames.length = 0;
      act(c.beto, a);
      expect((await c.beto.error()).error).toMatch(re);
    }
    c.beto.frames.length = 0;
    c.beto.send({ type: "reset" });
    expect((await c.beto.error()).error).toBe("reset disabled");
  });

  it("paralo y canta: tres equipos con portavoz y el titulo escondido", async () => {
    const { c } = await table(5);
    act(c.ana, { t: "game", game: "batalla" });
    act(c.ana, { t: "next" });
    act(c.ana, { t: "next" });
    const v = await last(c.ana, (x) => x.phase === "battle", "teams");
    expect([0, 1, 2].map((i) => v.players.filter((p: any) => p.team === i).length)).toEqual([2, 2, 1]);
    v.teams.forEach((x: any, i: number) => expect(v.players.find((p: any) => p.k === x.cap).team).toBe(i));
    act(c.ana, { t: "next" });
    const b = (await last(c.dora, (x) => x.battle, "song")).battle;
    expect(b.track).toBeGreaterThan(0);
    expect(b.song).toBeNull();
  });

  it("se puede organizar desde el ordenador y el movil a la vez", async () => {
    const { c, room } = await table(4);
    const pc = await open(room);
    pc.send({ type: "join", playerId: "ordenador" });
    act(pc, { t: "host", pin: "1234" });
    const v = await last(pc, (x) => x.isHost, "pc");
    expect(v.me).toBeNull();
    expect(JSON.stringify(v)).not.toMatch(/V-ana|O-beto|Anecdota|Odio/);
    act(pc, { t: "music" });
    expect((await last(c.ana, (x) => x.music === "dj", "music")).isHost).toBe(true);
  });

  it("sirve las fotos aparte y rechaza lo que no sea JPEG", async () => {
    const { c, k, room } = await table(4);
    const r = await SELF.fetch(`https://game.test/foto/${room}/${k.ana}`);
    expect(r.headers.get("content-type")).toBe("image/jpeg");
    await r.arrayBuffer();
    expect(JSON.stringify(c.beto.frames)).not.toContain("AAAA");
    act(c.beto, { t: "photo", k: k.beto, data: "PHN2Zz4=" });
    expect((await c.beto.error()).error).toMatch(/no vale/);
  });
});

describe("final", () => {
  it("corona, baile a eleccion de quien gana y resumen", () => {
    let s: any = logic.setup([]);
    const go = (pid: string, a: any) => { const x = logic.validateAction(s, pid, a); if (x.ok) s = logic.applyAction(s, pid, a); return x; };
    for (const p of "abcd") { go(p, { t: "name", name: p }); const k = s.players.at(-1).k; go(p, { t: "photo", k }); for (const kind of ["verdad", "oculta"]) go(p, { t: "song", kind, title: kind + p }); go(p, { t: "text", kind: "anecdotas", text: "Una anecdota bien larga de " + p }); }
    go("a", { t: "host", pin: "1234" });
    go("a", { t: "game", game: "canciones" });
    go("a", { t: "next" });
    go("a", { t: "next", now: 0, rnd: [] });
    const own = s.round.owner, rest = s.players.filter((p: any) => p.k !== own);
    go(rest[0].pid, { t: "vote", who: own, now: 9000 });
    go(rest[1].pid, { t: "vote", who: rest[0].k, now: 9001 });
    go(rest[2].pid, { t: "vote", who: rest[0].k, now: 9002 });
    go("a", { t: "reveal", now: 9003 });
    go("a", { t: "game", game: "anecdotas" });
    go("a", { t: "next" });
    go("a", { t: "next", now: 9500, rnd: [] });
    go("a", { t: "tovote" });
    const fake = s.round.cands.find((k: string) => k !== s.round.owner), voter = s.players.find((p: any) => !s.round.cands.includes(p.k));
    go(voter.pid, { t: "vote", who: fake, now: 9600 });
    expect(go("a", { t: "end" }).ok).toBe(true);
    const e = (logic.viewFor(s, "b") as any).end;
    expect(e.best.song).toMatchObject({ n: 2, of: 3, by: own });
    expect(e.best.anecdotas).toMatchObject({ n: 1, who: fake });
    expect(e.eye).toEqual({ n: 1, who: [rest[0].k] });
    const win = s.players.find((p: any) => e.winners.includes(p.k)), other = s.players.find((p: any) => !e.winners.includes(p.k));
    expect(go(other.pid, { t: "dance", title: "Macarena" }).ok).toBe(false);
    expect(go(win.pid, { t: "dance", title: "Macarena", artist: "Los del Río" }).ok).toBe(true);
    expect((logic.viewFor(s, "b") as any).end.dance.title).toBe("Macarena");
    go("a", { t: "restart" });
    expect([s.songs.length, s.songs.some((x: any) => x.played), s.players[0].score, s.done, s.phase]).toEqual([8, false, 10, [], "lobby"]);
    go("a", { t: "again" });
    expect([s.best, s.dance, s.players.every((p: any) => p.score === 10 && !p.hits)]).toEqual([{}, null, true]);
  });
});

describe("reloj y pulsador (reglas puras)", () => {
  it("el rapido paga por orden de llegada y espera a quien organiza", () => {
    let s: any = logic.setup([]);
    const go = (pid: string, a: any) => { const x = logic.validateAction(s, pid, a); if (x.ok) s = logic.applyAction(s, pid, a); return x; };
    for (const p of "abcdef") { go(p, { t: "name", name: p }); const k = s.players.at(-1).k; go(p, { t: "photo", k }); for (const kind of ["verdad", "oculta"]) go(p, { t: "song", kind, title: kind + p }); }
    go("a", { t: "host", pin: "1234" });
    go("a", { t: "game", game: "canciones" });
    expect((logic.viewFor(s, "a") as any).left).toBe(6);
    go("a", { t: "next" });
    expect(s.phase).toBe("intro");
    expect(go("a", { t: "next", now: 1000, rnd: Array(9).fill(0) }).ok).toBe(true);
    const own = s.players.find((p: any) => p.k === s.round.owner), rest = s.players.filter((p: any) => p !== own);
    rest.forEach((p: any, i: number) => go(p.pid, { t: "vote", who: i === 1 ? rest[0].k : own.k, bet: 3, now: 5000 + i }));
    expect(s.phase).toBe("vote");
    go("", { t: "timeup", server: true, now: s.due });
    expect(rest.map((p: any) => s.round.gains[p.k] || 0)).toEqual([3, 0, 2, 1, 1]);
    const was = s.round.song;
    // Al descubrir se para: la siguiente la saca quien organiza.
    expect([s.phase, s.due]).toEqual(["reveal", null]);
    expect(go("", { t: "timeup", server: true, now: 999999 }).ok).toBe(false);
    expect(go("a", { t: "next", now: 999999, rnd: Array(9).fill(0.5) }).ok).toBe(true);
    expect([s.phase, s.rounds, s.round.song !== was]).toEqual(["vote", 2, true]);
  });
  it("los años: ganan los que mas se acercan, el empate es del mas rapido y los votos se ven", () => {
    let s: any = logic.setup([]);
    const go = (pid: string, a: any) => { const x = logic.validateAction(s, pid, a); if (x.ok) s = logic.applyAction(s, pid, a); return x; };
    const Y: any = { a: 1984, b: 1986, c: 1957, d: 1982, e: 2010, f: 1935 };
    for (const p of "abcdef") { go(p, { t: "name", name: p }); go(p, { t: "photo", k: s.players.at(-1).k }); for (const kind of ["verdad", "oculta"]) go(p, { t: "song", kind, title: kind + p }); go(p, { t: "born", year: Y[p] }); }
    go("a", { t: "host", pin: "1234" });
    go("a", { t: "game", game: "epoca" });
    go("a", { t: "next" });
    go("a", { t: "next", now: 0, rnd: [], years: YEARS });
    const k = (n: string) => s.players.find((p: any) => p.name === n).k;
    expect(s.round.year).toBe(1984);
    for (const [who, pick] of [["b", "c"], ["c", "d"], ["d", "b"], ["e", "a"]] as const) expect(go(who, { t: "vote", who: k(pick), now: 9000 }).ok).toBe(true);
    const seen: any = logic.viewFor(s, "f");
    expect(seen.round.tally.map((x: any) => x.who)).toEqual(["c", "d", "b", "a"].map(k));
    expect(JSON.stringify(seen)).not.toMatch(/1957|1986|2010/);
    go("a", { t: "vote", who: k("f"), now: 9001 });
    go("f", { t: "vote", who: k("a"), now: 9002 });
    expect(s.phase).toBe("reveal");
    expect(["b", "c", "d", "e", "f"].map((n) => s.round.gains[k(n)] || 0)).toEqual([0, 1, 0, 3, 2]);
    expect((logic.viewFor(s, "b") as any).round.reveal.podium).toEqual(["e", "f", "c"].map(k));
  });
  it("paralo y canta: solo portavoces, +3 a cada uno si acierta, -1 si falla", () => {
    const H = Array.from({ length: 9 }, (_, id) => ({ id, era: "80", title: "T" + id, artist: "A", track: 7, cuts: [] }));
    let s: any = logic.setup([]);
    const go = (pid: string, a: any) => { const x = logic.validateAction(s, pid, a); if (x.ok) s = logic.applyAction(s, pid, a); return x; };
    for (const p of "abcdef") { go(p, { t: "name", name: p }); go(p, { t: "photo", k: s.players.at(-1).k }); for (const kind of ["verdad", "oculta"]) go(p, { t: "song", kind, title: kind + p }); }
    go("a", { t: "host", pin: "1234" });
    go("a", { t: "game", game: "batalla" });
    go("a", { t: "next" });
    go("a", { t: "next", rnd: [0.1, 0.2, 0.3, 0.4, 0.5, 0.6] });
    const cap = (i: number) => s.players.find((p: any) => p.k === s.teams[i].cap).pid;
    const mate = s.players.find((p: any) => p.team === 0 && p.k !== s.teams[0].cap);
    go("a", { t: "next", now: 1000, hits: H });
    expect(go(cap(0), { t: "buzz", now: 2000 }).ok).toBe(false);
    expect(go(mate.pid, { t: "buzz", now: 9000 }).ok).toBe(false);
    expect(go("a", { t: "judge", good: true }).ok).toBe(false);
    expect(go(cap(1), { t: "buzz", now: 9000 }).ok).toBe(true);
    expect(go(cap(0), { t: "buzz", now: 9001 }).ok).toBe(false);
    expect([s.battle.step, s.due]).toEqual(["sing", 21000]);
    expect(go(s.players.find((p: any) => p.pid !== "a" && p.pid !== cap(1)).pid, { t: "sung", now: 12000 }).ok).toBe(false);
    expect(go(cap(1), { t: "sung", now: 12000 }).ok).toBe(true);
    expect([s.battle.step, s.due]).toEqual(["check", null]);
    expect(go(cap(2), { t: "judge", good: true }).ok).toBe(false);
    go("a", { t: "judge", good: true });
    go("a", { t: "cap", k: mate.k });
    go("a", { t: "next", now: 20000, hits: H });
    expect(s.battle.song.id).toBe(1);
    expect(go(mate.pid, { t: "buzz", now: 29000 }).ok).toBe(true);
    go("", { t: "timeup", server: true, now: s.due }); expect(s.battle.step).toBe("check");
    go("a", { t: "judge", good: false });
    expect(s.teams.map((x: any) => x.score)).toEqual([-1, 3, 0]);
    for (const p of s.players) expect(p.score).toBe(10 + [-1, 3, 0][p.team]!);
    go("a", { t: "next", now: 40000, hits: H });
    go("", { t: "timeup", server: true, now: s.due });
    expect([s.battle.won, s.teams.map((x: any) => x.score)]).toEqual([-1, [-1, 3, 0]]);
    // Quien organiza decide cuántas canciones hay, también a mitad.
    expect((logic.viewFor(s, "a") as any).left).toBe(13);
    expect(go(cap(0) === "a" ? cap(1) : cap(0), { t: "size", n: 5 }).ok).toBe(false);
    for (const n of [0, 41, 2.5, "9"]) expect(go("a", { t: "size", n }).ok).toBe(false);
    expect(go("a", { t: "size", n: 5 }).ok).toBe(true);
    expect((logic.viewFor(s, "a") as any).left).toBe(2);
    go("a", { t: "size", n: 3 });
    expect((logic.viewFor(s, "a") as any).left).toBe(0);
    const old = [...s.heard];
    go("a", { t: "wipe" });
    expect([s.players.length, s.heard]).toEqual([0, old]);
  });
});

describe("los años", () => {
  it("todos tienen tres sucesos que no chivan el año, y su canción", () => {
    expect(Object.keys(YEARS).map(Number)).toEqual(Array.from({ length: 94 }, (_, i) => 1930 + i));
    for (const [y, { facts, song }] of Object.entries(YEARS)) {
      expect(facts.length).toBe(3);
      for (const [text, img] of facts) { expect(text).not.toContain(y); expect(img).toMatch(/^$|\.(jpe?g|png|svg)$/i); }
      expect(song.track).toBeGreaterThan(0);
    }
  });
});

describe("la noche entera", () => {
  it("seis juegos seguidos, cada uno presentado, y todos salen una vez", () => {
    const H = Array.from({ length: 40 }, (_, id) => ({ id, era: "80", title: "T" + id, artist: "A", track: 7, cuts: [] }));
    for (const n of [4, 9, 14]) {
      let s: any = logic.setup([]), now = 0;
      const go = (pid: string, a: any) => { const x = logic.validateAction(s, pid, a); if (x.ok) s = logic.applyAction(s, pid, a); return x; };
      const ids = "abcdefghijklmn".slice(0, n);
      for (const p of ids) { go(p, { t: "name", name: p }); go(p, { t: "photo", k: s.players.at(-1).k }); for (const kind of ["verdad", "oculta"]) go(p, { t: "song", kind, title: kind + p }); go(p, { t: "text", kind: "anecdotas", text: "Una anecdota bien larga de " + p }); go(p, { t: "text", kind: "odios", text: "Odio mucho a " + p }); expect(go(p, { t: "text", kind: "odios", text: "Odio mucho a " + p }).ok).toBe(false); go(p, { t: "text", kind: "anecdotas", text: "Otra anecdota bien larga de " + p }); go(p, { t: "text", kind: "odios", text: "Tampoco aguanto a " + p }); expect(go(p, { t: "text", kind: "odios", text: "Una tercera cosa de " + p }).ok).toBe(false); expect(go(p, { t: "born", year: 1940 + 5 * (ids.indexOf(p) >> 1) }).ok).toBe(true); }
      expect(go("a", { t: "born", year: 1890 }).ok).toBe(false);
      go("a", { t: "host", pin: "1234" });
      const intros: string[] = [], owners: any = {}; const texts: string[] = [];
      for (let i = 0; i < 400; i++) {
        const v: any = logic.viewFor(s, "a"), rnd = Array.from({ length: 200 }, Math.random);
        now += 50000;
        if (s.phase === "intro") { if (v.intro.at !== intros.length) intros.push(s.game); expect(v.last).toBe(intros.length === 6); }
        if (s.phase === "stage") { go("a", { t: "tovote" }); continue; }
        if (s.phase === "vote") { (owners[s.round.game] ??= []).push(s.round.owner); if (v.round.text) texts.push(v.round.text);
          if (s.round.game === "epoca") {
            const r = s.round, right = s.players.filter((p: any) => !r.owners.includes(p.k));
            expect([v.round.clues.length, JSON.stringify(v.round.clues.map((x: any) => x[0])).includes(String(r.year))]).toEqual([3, false]);
            right.slice(0, 2).forEach((p: any, j: number) => expect(go(p.pid, { t: "vote", who: r.owners.at(-1 * (j % r.owners.length) - 1), now }).ok).toBe(true));
            if (s.phase === "vote") go("a", { t: "reveal", now });
            expect(right.slice(0, 2).map((p: any) => s.round.gains[p.k])).toEqual([3, 2]);
            expect(v.round.tally).toEqual([]);
            continue;
          }
          go("a", { t: "reveal", now }); continue; }
        if (s.phase === "battle" && s.battle?.won === null) { go("a", { t: "skip" }); continue; }
        if (!v.left && !v.then && s.phase !== "intro") break;
        expect(go("a", { t: "next", now, rnd, hits: H, years: YEARS }).ok).toBe(true);
      }
      expect(intros).toEqual(["canciones", "anecdotas", "epoca", "odios", "apuesta", "batalla"]);
      // Cada texto sale una vez como mucho, y las dos canciones de cada uno entre los dos juegos.
      for (const g of ["canciones", "anecdotas", "apuesta", "odios"]) expect(owners[g].length).toBe(n);
      expect([texts.length, new Set(texts).size]).toEqual([2 * n, 2 * n]);
      for (const p of s.players) expect([...owners.canciones, ...owners.apuesta].filter((k) => k === p.k).length).toBe(2);
      expect(owners.epoca.length).toBe(Math.ceil(n / 2));
      expect(s.count.batalla).toBe(16);
      expect(go("a", { t: "next", now }).ok).toBe(false);
      expect(go("a", { t: "end" }).ok).toBe(true);
      // Cada uno se lleva su foto: título propio (salvo empate en cabeza) y datos suyos.
      const mine = [...ids].map((p) => (logic.viewFor(s, p) as any).end.mine);
      expect(mine.every((m) => m.title && m.of === n && m.place >= 1)).toBe(true);
      const ids2 = mine.map((m) => m.title.id).filter((x) => x !== "rey" && !x.startsWith("resto"));
      expect(new Set(ids2).size).toBe(ids2.length);
      expect((logic.viewFor(s, "nadie") as any).end.mine).toBeNull();
    }
  });
});

describe("partidas guardadas con la version anterior", () => {
  it("conserva a la gente y reparte sus canciones", () => {
    const old = { host: "h", pin: "1", n: 9, phase: "vote", round: { song: "s2", mode: "liar", cands: ["p1"], votes: [] },
      players: [{ k: "p1", pid: "a", name: "joel", score: 2, code: null }],
      songs: [1, 2, 3].map((i) => ({ id: "s" + i, by: "p1", title: "T" + i, moment: "amor", story: "", played: false })) };
    const v: any = logic.viewFor(old, "a");
    expect(v.phase).toBe("lobby");
    expect(v.me.name).toBe("joel");
    expect([v.mySongs.verdad.title, v.mySongs.oculta.title]).toEqual(["T1", "T2"]);
  });
});
