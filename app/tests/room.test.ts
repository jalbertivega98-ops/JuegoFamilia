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
    await last(c[id], (v) => v.me.ready && v.me.texts.odios, "ready");
  }
  act(c.ana, { t: "host", pin: "1234" });
  const v = await last(c.ana, (x) => x.isHost && x.readyCount === n, "host");
  const k: any = Object.fromEntries(v.players.map((p: any) => [p.name, p.k]));
  return { c, k, ids, room: r, name: (x: string) => ids.find((i) => k[i] === x)! };
}

describe("la cancion secreta", () => {
  it("juega todas las canciones: formatos, cierre solo, puntos y ningun secreto", async () => {
    const { c, k, ids, name } = await table();
    const seen = new Set<string>();
    const fmts = new Set<string>();
    for (let i = 0; i < 10; i++) {
      act(c.ana, { t: "next" });
      const v = await last(c.ana, (x) => x.phase === "stage" && x.rounds === i + 1, "stage");
      const r = v.round;
      expect(new Set(r.cands).size).toBe(3);
      const roles: any = {};
      for (const id of ids) roles[id] = (await last(c[id], (x) => x.phase === "stage" && x.rounds === i + 1, "stage")).round;
      const stage = r.cands.map(name);
      const owner = stage.find((id: string) => roles[id].role.owner)!;
      const title = roles[owner].role.song.title;
      expect(title.slice(2)).toBe(owner);
      seen.add(title);
      // La oculta siempre la niega su dueño y la verdadera siempre la defiende.
      expect(roles[owner].role.claim).toBe(title[0] === "V");
      const crowd = ids.filter((id) => !stage.includes(id));
      for (const id of crowd) expect(roles[id].role).toBeNull();
      act(c.ana, { t: "tovote" });
      await last(c[crowd[0]!], (x) => x.phase === "vote", "vote");
      act(c[stage[0]], { t: "vote", who: r.cands[1] });
      const before = c[crowd[0]!].frames.length;
      act(c[crowd[0]!], { t: "vote", who: k[owner] });
      await last(c[crowd[0]!], (x) => x.round.votes === 1, "one vote");
      const all = JSON.stringify(c[crowd[0]!].frames.slice(0, before).filter((f: any) => f?.view?.rounds === i + 1 && f.view.phase !== "reveal").map((f: any) => f.view.round));
      expect(all).not.toContain(title);
      // Ni quién va a decir "es mía": eso lo cuentan ellos.
      expect(all).not.toMatch(/claim|fmt/);
      act(c[crowd[1]!], { t: "vote", who: r.cands.find((x: string) => x !== k[owner]) });
      const end = await last(c.ana, (x) => x.phase === "reveal", "auto reveal");
      expect(end.round.reveal.by).toBe(k[owner]);
      const says = end.round.reveal.claim.length;
      expect([1, 3]).toContain(says);
      fmts.add(says + title[0]);
      expect(end.round.reveal.gains[k[crowd[0]!]]).toBe(1);
      expect(end.round.reveal.gains[k[crowd[1]!]]).toBeUndefined();
      expect(end.round.reveal.gains[k[owner]]).toBe(title[0] === "V" ? 2 : undefined);
    }
    expect(seen.size).toBe(10);
    expect(fmts.has("3O")).toBe(false);
    c.ana.frames.length = 0;
    act(c.ana, { t: "next" });
    expect((await c.ana.error()).error).toMatch(/No queda nada/);
    expect(JSON.stringify(c.beto.frames)).not.toMatch(/pid-ana|1234|javascript/);
  });

  it("textos y mezcla: alterna juegos, reparte salidas y puntua igual para todos", async () => {
    const { c, k, ids, name } = await table();
    c.beto.frames.length = 0;
    act(c.beto, { t: "game", game: "odios" });
    expect((await c.beto.error()).error).toMatch(/organiza/);
    act(c.ana, { t: "game", game: "odios" });
    expect((await last(c.ana, (x) => x.game === "odios", "game")).left).toBe(5);
    act(c.ana, { t: "game", game: "mezcla" });
    expect((await last(c.ana, (x) => x.game === "mezcla", "game")).left).toBe(20);
    const times: any = Object.fromEntries(ids.map((x) => [x, 0]));
    const games: string[] = [];
    for (let i = 0; i < 20; i++) {
      act(c.ana, { t: "next" });
      const r = (await last(c.ana, (x) => x.phase === "stage" && x.rounds === i + 1, "stage")).round;
      const stage = r.cands.map(name);
      stage.forEach((x: string) => times[x]++);
      const n = Object.values(times) as number[];
      if (i < 10) { expect(Math.max(...n) - Math.min(...n)).toBeLessThanOrEqual(1); if (i) expect(r.game).not.toBe(games.at(-1)); }
      games.push(r.game);
      const crowd = ids.filter((x) => !stage.includes(x));
      const roles: any = {};
      for (const id of stage) roles[id] = (await last(c[id], (x) => x.phase === "stage" && x.rounds === i + 1, "s")).round.role;
      const owner = stage.find((x: string) => roles[x].owner)!;
      if (r.game !== "canciones") {
        expect(r.text.endsWith(owner)).toBe(true);
        expect(r.text.startsWith(r.game === "odios" ? "Odio" : "Anecdota")).toBe(true);
        expect(stage.every((x: string) => roles[x].claim)).toBe(true);
      }
      act(c.ana, { t: "tovote" });
      await last(c[crowd[0]!], (x) => x.phase === "vote" && x.rounds === i + 1, "vote");
      const pick = i % 2 ? r.cands.find((x: string) => x !== k[owner]) : k[owner];
      act(c[crowd[0]!], { t: "vote", who: pick });
      expect((await last(c[stage[0]], (x) => x.round.votes === 1, "tally")).round.tally).toEqual([{ k: k[crowd[0]!], who: pick }]);
      act(c[crowd[1]!], { t: "vote", who: pick });
      const g = (await last(c.ana, (x) => x.phase === "reveal" && x.rounds === i + 1, "reveal")).round.reveal;
      const want: any = {};
      if (pick === k[owner]) { want[k[crowd[0]!]] = want[k[crowd[1]!]] = 1; if (roles[owner].claim) want[pick] = 2; }
      else { want[pick] = 2; if (!roles[owner].claim) want[k[owner]] = 2; }
      expect(g.gains).toEqual(want);
    }
    expect(games.filter((x) => x === "canciones").length).toBe(10);
    expect((await last(c.ana, () => true, "x")).left).toBe(0);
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

  it("batalla: pulsador, rebote y puntos por equipo", async () => {
    const { c, k } = await table(4);
    act(c.ana, { t: "teams", n: 2, of: [k.ana, k.beto, k.cruz, k.dora].map((x, i) => ({ k: x, team: i % 2 })) });
    act(c.ana, { t: "test", test: "tres" });
    await last(c.dora, (v) => v.battle, "battle");
    act(c.ana, { t: "buzz" });
    await last(c.dora, (v) => v.battle.buzz === k.ana, "buzz");
    act(c.ana, { t: "wrong" });
    await last(c.dora, (v) => v.battle.out.length === 1, "wrong");
    act(c.dora, { t: "buzz" });
    await last(c.ana, (v) => v.battle.buzz === k.dora, "rebote");
    act(c.ana, { t: "win", team: 1 });
    expect((await last(c.beto, (v) => v.battle.won === 1, "win")).teams.map((t: any) => t.score)).toEqual([0, 3]);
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
