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
async function table() {
  const r = uniq("mesa");
  const ids = ["dj", "ana", "beto", "cruz", "dora"];
  const c: any = { room: r };
  for (const id of ids) {
    c[id] = await open(r);
    c[id].send({ type: "join", playerId: "pid-" + id });
    await c[id].state();
  }
  act(c.dj, { t: "host", pin: "1234" });
  await c.dj.next((f: any) => f?.view?.isHost, "host");
  for (const id of ids.slice(1)) act(c[id], { t: "name", name: id });
  await c.dj.next((f: any) => f?.view?.players.length === 4, "players");
  act(c.ana, { t: "song", title: "Secretisima", moment: "viaje", story: "historia oculta" });
  const s = await c.dj.next((f: any) => f?.view?.songs?.length === 1, "song");
  const k: any = Object.fromEntries(s.view.players.map((p: any) => [p.name, p.k]));
  return { c, k, song: s.view.songs[0].id };
}

describe("la cancion secreta", () => {
  it("juega una ronda normal, puntua y no filtra secretos", async () => {
    const { c, k, song } = await table();
    act(c.dj, { t: "play", id: song });
    const open_ = await c.beto.next((f: any) => f?.view?.phase === "vote", "vote");
    expect(open_.view.round.yours).toBe(false);
    expect(JSON.stringify(c.beto.frames)).not.toMatch(/Secretisima|oculta|pid-ana|1234/);
    act(c.beto, { t: "vote", who: k.ana });
    act(c.beto, { t: "vote", moment: "viaje" });
    act(c.cruz, { t: "vote", who: k.dora });
    act(c.ana, { t: "vote", who: k.dora });
    await c.dj.next((f: any) => f?.view?.round?.votes === 3, "votes");
    act(c.dj, { t: "reveal" });
    const end = await c.beto.next((f: any) => f?.view?.phase === "reveal", "reveal");
    expect(end.view.round.reveal.gains).toEqual({ [k.beto]: 3, [k.ana]: 1 });
    expect(end.view.round.reveal.title).toBe("Secretisima");
  });

  it("quien miente: premia al mentiroso y a quien acierta", async () => {
    const { c, k, song } = await table();
    act(c.dj, { t: "play", id: song, mode: "liar", cands: [k.beto, k.ana, k.cruz] });
    expect((await c.cruz.next((f: any) => f?.view?.phase === "vote", "vote")).view.round.liar).toBe(true);
    act(c.beto, { t: "vote", who: k.ana });
    expect((await c.beto.error()).error).toMatch(/contar tu historia/);
    act(c.dora, { t: "vote", who: k.cruz });
    await c.dj.next((f: any) => f?.view?.round?.votes === 1, "votes");
    act(c.dj, { t: "reveal" });
    const end = await c.dora.next((f: any) => f?.view?.phase === "reveal", "reveal");
    expect(end.view.round.reveal.gains).toEqual({ [k.cruz]: 1 });
  });

  it("batalla: pulsador, rebote y puntos por equipo", async () => {
    const { c, k } = await table();
    act(c.dj, { t: "teams", n: 2, of: [k.ana, k.beto, k.cruz, k.dora].map((x, i) => ({ k: x, team: i % 2 })) });
    act(c.dj, { t: "test", test: "tres" });
    await c.dora.next((f: any) => f?.view?.battle, "battle");
    act(c.ana, { t: "buzz" });
    await c.dora.next((f: any) => f?.view?.battle?.buzz === k.ana, "buzz");
    act(c.beto, { t: "buzz" });
    expect((await c.beto.error()).error).toMatch(/adelantado/);
    act(c.dj, { t: "wrong" });
    await c.cruz.next((f: any) => f?.view?.battle?.out.length === 1, "wrong");
    act(c.cruz, { t: "buzz" });
    expect((await c.cruz.error()).error).toMatch(/ya ha fallado/);
    act(c.dora, { t: "buzz" });
    await c.dj.next((f: any) => f?.view?.battle?.buzz === k.dora, "rebote");
    act(c.dj, { t: "win", team: 1 });
    const e = await c.ana.next((f: any) => f?.view?.battle?.won === 1, "win");
    expect(e.view.teams.map((t: any) => t.score)).toEqual([0, 3]);
  });

  it("solo el DJ manda y el PIN protege el puesto", async () => {
    const { c, song } = await table();
    act(c.beto, { t: "play", id: song });
    expect((await c.beto.error()).error).toMatch(/DJ/);
    c.beto.frames.length = 0;
    act(c.beto, { t: "host", pin: "9999" });
    expect((await c.beto.error()).error).toMatch(/PIN/);
    c.beto.frames.length = 0;
    c.beto.send({ type: "reset" });
    expect((await c.beto.error()).error).toBe("reset disabled");
  });

  it("fotos: cada uno la suya, el DJ todas, y fuera del estado", async () => {
    const { c, k } = await table();
    const jpg = "/9j/" + "A".repeat(20_000);
    act(c.beto, { t: "photo", k: k.ana, data: jpg });
    expect((await c.beto.error()).error).toMatch(/no es tuya/);
    act(c.ana, { t: "photo", k: k.ana, data: "PHN2Zz4=" });
    expect((await c.ana.error()).error).toMatch(/no vale/);
    act(c.dj, { t: "photo", k: k.ana, data: jpg });
    await c.beto.next((f: any) => f?.view?.players.some((p: any) => p.photo), "photo");
    expect(JSON.stringify(c.beto.frames)).not.toContain("AAAA");
    const get = () => SELF.fetch(`https://game.test/foto/${c.room}/${k.ana}`);
    const r = await get();
    expect(r.headers.get("content-type")).toBe("image/jpeg");
    await r.arrayBuffer();
    act(c.dj, { t: "unphoto", k: k.ana });
    await c.beto.next((f: any) => f?.view?.players.length === 4 && f === c.beto.frames.at(-1) && !f.view.players.some((p: any) => p.photo), "gone");
    expect((await get()).status).toBe(404);
  });

  it("elige su nombre de la lista y nadie mas puede cogerlo", async () => {
    const { c } = await table();
    act(c.dj, { t: "add", name: "javi", gen: "joven" });
    const s = await c.dj.next((f: any) => f?.view?.players.length === 5, "javi");
    const g = s.view.players[4].k;
    act(c.beto, { t: "claim", k: g });
    expect((await c.beto.error()).error).toMatch(/ya tiene jugador/);
    act(c.dj, { t: "claim", k: g });
    expect((await c.dj.next((f: any) => f?.view?.me, "me")).view.me.name).toBe("javi");
  });

  it("recupera el sitio en otro movil con codigo", async () => {
    const { c, k } = await table();
    act(c.dj, { t: "add", name: "abuela" });
    const s = await c.dj.next((f: any) => f?.view?.players.length === 5, "abuela");
    const g = s.view.players[4].k;
    act(c.dj, { t: "code", k: k.ana, code: "4321" });
    await c.dj.next((f: any) => f?.view?.players.some((p: any) => p.code), "code");
    expect(JSON.stringify(c.beto.frames)).not.toContain("4321");
    act(c.dj, { t: "code", k: g, code: "5555" });
    act(c.beto, { t: "take", code: "4321" });
    expect((await c.beto.error()).error).toMatch(/ya tiene jugador/);
  });
});
