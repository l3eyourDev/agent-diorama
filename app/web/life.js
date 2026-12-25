// Life in the office: an agent with no work gets up, has a coffee, writes on the board, sits on the sofa or has a chat, then goes back.
// Only pictures in this window. Agents that work, wait for the user or have a problem stay at their place.
import { spots, use } from './use.js';

const R = Math.random, rr = (a, b) => a + (b - a) * R(), pick = (a) => a[Math.floor(R() * a.length)];
const LIKE = { coffee: 3, water: 2, board: 3, sit: 3, books: 2, screen: 1, rest: 1, heat: 0.5, print: 0.5, walk: 0.5, wash: 0.3, open: 0.2, laundry: 0.2 };     // desks are for work, so nobody goes there on a break

// E: the handoff engine. held(a): the user looks at this person now. on(): the user wants this
export function life({ E, B, people, held, on }) {
  const runs = E.play, cool = new Map(), think = new Map(); let clock = 0, wait = 1.5;
  // the places that are not free: every agent's own seats, the ones on a break, the user's one
  E.used = (f) => { const s = new Set(); for (const a of people.values()) if (a.f === f) { s.add(a.spot.own.key); if (a.spot.rest) s.add(a.spot.rest.key); if (a.station && a.st === 'working') s.add(a.station.key); } for (const q of [...runs.map((r) => r.key), ...E.taken]) if (q?.startsWith(f + ':')) s.add(q.slice(String(f).length + 1)); return s; };
  const queued = (a) => E.jobs.some((j) => j.state === 'wait' && (j.a === a || j.b === a));
  const settled = (a) => a.p.ready && !a.ride && a.at === a.f && !a.dirty && !E.busy(a) && !E.away(a) && !queued(a) && !held(a) && a.seated === !!(a.home.desk || a.home.sit);
  const can = (a) => a.st === 'idle' && !a.m.wait && !a.m.trouble && settled(a) && (cool.get(a) || 0) <= clock;

  function* chat(r, b) {
    const a = r.a, T = E.tools; r.b = b; yield* T.to(a, B[a.at].nav.beside(b.x, b.z, b.face, [a.x, a.z])); if (r.stop) { r.b = null; return; }
    yield* T.face(a, Math.atan2(b.x - a.x, b.z - a.z)); a.p.play(['gestic_talk_neutral_01', 'gestic_talk_relaxed_01'], 0.5); yield* T.listen(b, a);
    for (let t = rr(7, 13); t > 0 && !r.stop; ) t -= yield;
    a.p.play(['idle_neutral_01'], 0.5); yield* T.unlisten(b); r.b = null; b.done();
  }
  function* outing(r) {
    const a = r.a, T = E.tools; let home = false;
    try {
      yield; yield* T.standUp(a); a.p.play(['idle_neutral_01'], 0.4);
      let last = '';
      for (let n = 1 + Math.floor(R() * 3); n > 0 && !r.stop; n--) {
        const mates = [...people.values()].filter((b) => b !== a && b.f === a.f && b.st !== 'working' && !b.m.wait && settled(b));
        if (mates.length && last !== 'chat' && R() < 0.22) { last = 'chat'; yield* chat(r, pick(mates)); continue; }
        const used = E.used(a.f), list = spots(B[a.f].fl).filter((s) => LIKE[s.act] && !used.has(s.key) && s.act !== last && B[a.f].nav.path([a.x, a.z], s.at));
        if (!list.length) break; let w = R() * list.reduce((t, s) => t + LIKE[s.act], 0); const s = list.find((q) => (w -= LIKE[q.act]) <= 0) || list[0];
        last = s.act; r.key = `${a.f}:${s.key}`; yield* T.to(a, s.at); if (r.stop) break;
        let t = s.sit ? rr(12, 24) : rr(8, 15); yield* use(a, s, { chairs: B[a.f].chairs, group: B[a.f].fl.g, still: (dt) => !r.stop && (t -= dt) > 0 }); r.key = null;
      }
      a.p.play(['idle_neutral_01'], 0.4); yield* T.to(a, a.home.stand || [a.home.x, a.home.z]); yield* T.sitDown(a); home = true;
    } finally {
      a.cup.visible = home && !!a.home.cup; a.fold.visible = false; a.p.wt = 0; a.p.rw = 0; if (r.b) { r.b.busy = 0; r.b.reset(); r.b = null; }
    }
  }
  const go = (a) => { const r = { a, b: null, key: null, stop: false }; r.gen = outing(r); runs.push(r); r.gen.next(); return r; };
  const end = (r) => { const i = runs.indexOf(r); if (i >= 0) runs.splice(i, 1); cool.set(r.a, clock + rr(12, 35)); r.a.done(); };

  return {
    go,                                               // tests: send one person out now
    tick(dt) {
      clock += dt; const want = on();
      for (const r of [...runs]) {
        if (!want) r.stop = true;
        if (held(r.a) && !r.stop) { r.a.p.wt = 0; continue; }     // the user talks to this person: stay here
        let d; try { d = r.gen.next(dt).done; } catch (e) { console.error('life', e); d = true; r.a.reset(); } if (d) end(r);
      }
      // at the desk: now and then a working person stops typing to think or to look around
      for (const a of people.values()) {
        if (a.st !== 'working' || !a.home.desk || E.busy(a) || !a.p.ready) { think.delete(a); continue; }
        let q = think.get(a); if (!q) think.set(a, (q = { t: rr(4, 20), off: false })); q.t -= dt; if (q.t > 0) continue;
        if (q.off) { a.pose(0.8); q.off = false; q.t = rr(12, 30); } else if (want) { a.p.typing = 0; a.p.play([pick(['sit_table_gestic_thoughtful', 'sit_table_idle_look_around', 'sit_table_idle_relaxed_01'])], 0.8); q.off = true; q.t = rr(3, 6); } else q.t = 10;
      }
      if (!want || (wait -= dt) > 0) return; wait = rr(1.5, 4);
      const free = [...people.values()].filter(can); if (!free.length || runs.length >= Math.min(6, Math.ceil((free.length + runs.length) * 0.5))) return; go(pick(free));
    },
  };
}
