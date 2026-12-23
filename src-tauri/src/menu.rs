//! The data behind the menus on the left: activity, usage, routines, skills, files and the last messages. Read-only.
//! A hidden agent is in none of them, also not in a sum. An agent without text gives numbers and states, but no names of its work.
use crate::{
    data::{self, handoffs, lack, load_agents, Problem, Res, View},
    text::{brief, clean, long},
};
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Map, Value};
use std::{
    collections::{BTreeMap, HashMap, HashSet},
    path::{Path, PathBuf},
};

const ACTS: usize = 60; // newest rows of each kind in the activity list
const FILES: usize = 150;
const TALK: usize = 20;

type Need = (&'static str, &'static [&'static str]);
const USAGE: Need = ("agent_usage_records", &["agent_id", "provider", "model", "occurred_at", "tokens_json", "estimated_cost_usd"]);
const TURNS: Need = ("projection_turns", &["turn_id", "thread_id", "status", "completed_at"]);
const DELIVERIES: Need = ("projection_deliveries", &["delivery_id", "recipient_agent_id", "status", "turn_id", "created_at"]);
const SKILLS: Need = ("agent_usage_skill_loads", &["agent_id", "skill", "occurred_at"]);
const FILE: Need = ("projection_attachments", &["attachment_id", "owner_kind", "name", "path", "metadata_json", "created_at"]);
const ROUTINES: &[Need] = &[
    ("projection_agent_routines", &["routine_id", "agent_id", "name", "active", "timezone"]),
    ("projection_routine_triggers", &["routine_id", "schedule_json", "next_run_at"]),
    ("projection_routine_runs", &["routine_id", "status", "created_at", "updated_at"]),
];
const ROOMS: &[Need] = &[
    ("projection_channels", &["channel_id", "channel_json"]),
    ("projection_channel_routines", &["routine_id", "channel_id", "name", "active", "timezone"]),
    ("projection_channel_routine_triggers", &["routine_id", "schedule_json", "next_run_at"]),
    ("projection_channel_routine_runs", &["routine_id", "status", "created_at", "updated_at"]),
];

/// The first moment of today in the time zone of this computer, as OpenBot writes a time. `back`: days before today.
const DAY: &str = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now', 'localtime', 'start of day', ?1, 'utc')";
const PARTS: [(&str, &str); 4] = [("in", "uncachedInput"), ("cached", "cachedInput"), ("write", "cacheCreation"), ("out", "output")];

/// Tokens, their estimated price, and how many records have no price. A record without a price is never counted as zero in silence.
#[derive(Default, Clone)]
struct Sum {
    part: [i64; 4],
    cost: Option<f64>,
    n: i64,
    free: i64,
}

impl Sum {
    fn add(&mut self, o: &Sum) {
        for (a, b) in self.part.iter_mut().zip(o.part) {
            *a += b;
        }
        if let Some(c) = o.cost {
            self.cost = Some(self.cost.unwrap_or(0.0) + c);
        }
        self.n += o.n;
        self.free += o.free;
    }
    fn json(&self) -> Map<String, Value> {
        let mut m = Map::new();
        for (i, (k, _)) in PARTS.iter().enumerate() {
            m.insert((*k).into(), self.part[i].into());
        }
        m.insert("tokens".into(), self.part.iter().sum::<i64>().into());
        m.insert("cost".into(), json!(self.cost));
        m.insert("n".into(), self.n.into());
        m.insert("free".into(), self.free.into());
        m
    }
}

struct Spent {
    agent: String,
    model: (String, String),
    ago: i64,
    sum: Sum,
}

/// The records of the last days, added up for each agent, model and local day.
fn spent(con: &Connection, view: &View, days: i64) -> Res<Vec<Spent>> {
    let part = |k: &str| format!("sum(coalesce(json_extract(tokens_json, '$.{k}'), 0))");
    let sql = format!(
        "select agent_id, provider, model, cast(julianday('now', 'localtime', 'start of day') - julianday(occurred_at, 'localtime', 'start of day') + 0.5 as integer) ago,
           {}, sum(estimated_cost_usd), count(*), count(*) - count(estimated_cost_usd)
         from agent_usage_records where occurred_at >= {DAY} and json_valid(tokens_json) group by 1, 2, 3, 4", PARTS.map(|p| part(p.1)).join(", "));
    let mut st = con.prepare(&sql)?;
    let rows = st.query_map([format!("-{} days", days - 1)], |r| Ok(Spent {
        agent: r.get(0)?, model: (r.get(1)?, r.get(2)?), ago: r.get(3)?,
        sum: Sum { part: [r.get(4)?, r.get(5)?, r.get(6)?, r.get(7)?], cost: r.get(8)?, n: r.get(9)?, free: r.get(10)? },
    }))?;
    let mut out = rows.collect::<Result<Vec<_>, _>>()?;
    out.retain(|s| !view.hidden.contains(&s.agent));
    Ok(out)
}

/// The two numbers in the top bar. Nothing when this OpenBot does not have the table.
pub fn today(con: &Connection, view: &View) -> Res<Option<Value>> {
    if !lack(con, &[USAGE])?.is_empty() {
        return Ok(None);
    }
    let mut all = Sum::default();
    for s in spent(con, view, 1)? {
        all.add(&s.sum);
    }
    Ok(Some(all.json().into()))
}

fn usage(con: &Connection, view: &View, known: &HashSet<&str>) -> Res<Value> {
    let rows = spent(con, view, 30)?;
    let mut out = Map::new();
    for (name, days) in [("today", 1), ("week", 7), ("month", 30)] {
        let (mut all, mut who, mut what) = (Sum::default(), HashMap::<&str, Sum>::new(), HashMap::<&(String, String), Sum>::new());
        for s in rows.iter().filter(|s| s.ago < days) {
            all.add(&s.sum);
            // an agent that is no longer in OpenBot has no name: its records stay in the sum under one line
            who.entry(if known.contains(s.agent.as_str()) { &s.agent } else { "" }).or_default().add(&s.sum);
            what.entry(&s.model).or_default().add(&s.sum);
        }
        let line = |mut m: Map<String, Value>, k: Value| { m.insert("key".into(), k); Value::Object(m) };
        let sorted = |mut v: Vec<Value>| { v.sort_by_key(|x| std::cmp::Reverse(x["tokens"].as_i64())); v };
        let mut o = all.json();
        o.insert("agents".into(), sorted(who.iter().map(|(k, s)| line(s.json(), json!(k))).collect()).into());
        o.insert("models".into(), sorted(what.iter().map(|(k, s)| { let mut m = s.json(); m.insert("via".into(), clean(&k.0).into()); line(m, clean(&k.1).into()) }).collect()).into());
        out.insert(name.into(), o.into());
    }
    Ok(out.into())
}

fn activity(con: &Connection, extra: &[String], view: &View, agents: &[data::Agent]) -> Res<Vec<Value>> {
    let known: HashSet<&str> = agents.iter().map(|a| a.id.as_str()).collect();
    let full: HashSet<&str> = agents.iter().map(|a| a.full.as_str()).collect();
    let mut rows = vec![];
    if extra.is_empty() {
        let mut h = handoffs(con, agents, ACTS)?;
        h.truncate(ACTS);
        data::explain(con, &mut h, view)?;
        rows.extend(h.into_iter().map(|mut h| {
            h["k"] = "hand".into();
            if let Some(o) = h.as_object_mut() {
                o.remove("ask"); // the list shows the work; the panel "Handoffs" has the whole story
            }
            h
        }));
    }
    // the limit comes after the filter: a busy hidden agent must not push out the others
    if lack(con, &[TURNS])?.is_empty() {
        for (kind, status) in [("done", "completed"), ("fail", "failed")] {
            let mut st = con.prepare("select u.turn_id, t.agent_id, t.title, u.completed_at from projection_turns u join projection_threads t on t.thread_id = u.thread_id
                where u.status = ? and u.completed_at is not null order by u.completed_at desc")?;
            let mut q = st.query([status])?;
            let mut n = 0;
            while let (Some(r), true) = (q.next()?, n < ACTS) {
                let (id, agent, title, at) = (r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, Option<String>>(2)?.unwrap_or_default(), r.get::<_, String>(3)?);
                if known.contains(agent.as_str()) {
                    let job = (view.text && !view.private.contains(&agent) && !full.contains(title.as_str())).then(|| clean(&title));
                    rows.push(json!({"k": kind, "id": id, "agent": agent, "at": at, "job": job}));
                    n += 1;
                }
            }
        }
    }
    if lack(con, &[DELIVERIES])?.is_empty() {
        // work that never started
        let mut st = con.prepare("select delivery_id, recipient_agent_id, created_at from projection_deliveries where status = 'failed' and turn_id is null and created_at is not null order by created_at desc limit 500")?;
        let lost = st.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, String>(2)?)))?.collect::<Result<Vec<_>, _>>()?;
        rows.extend(lost.into_iter().filter(|l| known.contains(l.1.as_str())).take(ACTS).map(|(id, agent, at)| json!({"k": "fail", "id": id, "agent": agent, "at": at, "job": null, "lost": true})));
    }
    let at = |v: &Value| v["at"].as_str().unwrap_or("").to_string();
    rows.sort_by_key(|r| std::cmp::Reverse(at(r)));
    Ok(rows)
}

/// Routines of `table`, with the next time and the last result. `who` is an agent or a channel.
fn timers(con: &Connection, pre: &str, who: &str, runs: &str) -> Res<Vec<(String, Map<String, Value>)>> {
    let sql = format!(
        "select r.routine_id, r.{who}, r.name, r.active, r.timezone,
           (select json_group_array(json(schedule_json)) from {pre}_triggers t where t.routine_id = r.routine_id and json_valid(schedule_json)),
           (select min(next_run_at) from {pre}_triggers t where t.routine_id = r.routine_id),
           (select json_array(status, updated_at) from {runs} x where x.routine_id = r.routine_id order by created_at desc limit 1)
         from {} r", if who == "agent_id" { "projection_agent_routines" } else { "projection_channel_routines" });
    let mut st = con.prepare(&sql)?;
    let rows = st.query_map([], |r| {
        let v = |i: usize| -> rusqlite::Result<Value> { Ok(r.get::<_, Option<String>>(i)?.and_then(|s| serde_json::from_str(&s).ok()).unwrap_or(Value::Null)) };
        let on = r.get::<_, i64>(3)? != 0;
        let last = v(7)?;
        let mut m = Map::new();
        m.insert("id".into(), r.get::<_, String>(0)?.into());
        m.insert("name".into(), clean(&r.get::<_, String>(2)?).into());
        m.insert("on".into(), on.into());
        m.insert("zone".into(), r.get::<_, Option<String>>(4)?.into());
        // only the plain parts of a plan: no text, no ids
        m.insert("plan".into(), v(5)?.as_array().into_iter().flatten().map(|p| {
            let o: Map<String, Value> = ["kind", "time", "weekday", "amount", "unit", "at"].iter().filter(|k| p[**k].is_string() || p[**k].is_number()).map(|k| ((*k).into(), p[*k].clone())).collect();
            Value::Object(o)
        }).collect());
        m.insert("next".into(), if on { r.get::<_, Option<String>>(6)?.into() } else { Value::Null });
        m.insert("last".into(), if last.is_array() { json!({"status": last[0], "at": last[1]}) } else { Value::Null });
        Ok((r.get::<_, String>(1)?, m))
    })?;
    Ok(rows.collect::<Result<_, _>>()?)
}

fn routines(con: &Connection, view: &View, known: &HashSet<&str>) -> Res<Vec<Value>> {
    let mut out = vec![];
    for (agent, mut m) in timers(con, "projection_routine", "agent_id", "projection_routine_runs")? {
        if known.contains(agent.as_str()) {
            if view.private.contains(&agent) {
                m.insert("name".into(), Value::Null);
            }
            m.insert("agent".into(), agent.into());
            out.push(Value::Object(m));
        }
    }
    if lack(con, ROOMS)?.is_empty() {
        for (room, mut m) in timers(con, "projection_channel_routine", "channel_id", "projection_channel_routine_runs")? {
            let j: Option<String> = con.query_row("select channel_json from projection_channels where channel_id = ?", [&room], |r| r.get(0)).optional()?;
            let Some(j) = j.and_then(|j| serde_json::from_str::<Value>(&j).ok()) else { continue };
            // members are ids, or objects with an id: look for the ids in the whole list
            let who = j["members"].to_string() + &j["leadAgentId"].to_string();
            if view.hidden.iter().any(|h| who.contains(&format!("\"{h}\""))) {
                continue;
            }
            if view.private.iter().any(|p| who.contains(&format!("\"{p}\""))) {
                m.insert("name".into(), Value::Null);
            }
            m.insert("room".into(), clean(j["name"].as_str().unwrap_or("")).into());
            out.push(Value::Object(m));
        }
    }
    // the next one first, then the ones that are off
    out.sort_by_key(|r| (r["on"] != true, r["next"].as_str().unwrap_or("~").to_string()));
    Ok(out)
}

fn skills(con: &Connection, view: &View, known: &HashSet<&str>) -> Res<Vec<Value>> {
    let mut st = con.prepare("select agent_id, skill, count(*), max(occurred_at) from agent_usage_skill_loads group by 1, 2 order by 3 desc, 2")?;
    let rows = st.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, i64>(2)?, r.get::<_, String>(3)?)))?.collect::<Result<Vec<_>, _>>()?;
    let mut out: BTreeMap<String, Vec<Value>> = BTreeMap::new();
    for (agent, skill, n, at) in rows {
        if known.contains(agent.as_str()) && !view.private.contains(&agent) {
            out.entry(agent).or_default().push(json!({"name": clean(&skill), "n": n, "at": at}));
        }
    }
    Ok(out.into_iter().map(|(a, s)| json!({"agent": a, "skills": s})).collect())
}

fn library(con: &Connection, view: &View, known: &HashSet<&str>) -> Res<Vec<Value>> {
    let mut st = con.prepare("select attachment_id, name, metadata_json, created_at from projection_attachments where owner_kind = 'generated' order by created_at desc")?;
    let mut q = st.query([])?;
    let mut out = vec![];
    while let (Some(r), true) = (q.next()?, out.len() < FILES) {
        let j: Value = serde_json::from_str(&r.get::<_, String>(2)?).unwrap_or(Value::Null);
        let Some(agent) = j["ownerAgentId"].as_str().filter(|a| known.contains(a) && !view.private.contains(*a)) else { continue };
        out.push(json!({"id": r.get::<_, String>(0)?, "name": clean(&r.get::<_, String>(1)?), "agent": agent, "size": j["size"].as_u64(), "image": j["kind"] == "image", "at": r.get::<_, String>(3)?}));
    }
    Ok(out)
}

/// The last messages between the user and one agent. Only when the user turned the text on.
fn talk(con: &Connection, view: &View, agent: &str) -> Res<Vec<Value>> {
    if !view.text || view.private.contains(agent) {
        return Ok(vec![]);
    }
    let mut st = con.prepare(
        "select m.message_id, m.created_at, json_extract(m.message_json, '$.author'), json_extract(m.message_json, '$.text') t
         from projection_thread_messages m where m.thread_id in (select thread_id from projection_threads where agent_id = ?)
           and (m.item_type is null or m.item_type in ('agentMessage', 'final_answer')) and trim(coalesce(t, '')) <> ''
         order by m.created_at desc, m.ordinal desc limit ?")?;
    let mut rows = st.query_map(params![agent, TALK as i64], |r| {
        let me = r.get::<_, Option<String>>(2)?.as_deref() == Some("user");
        let t: String = r.get(3)?;
        Ok(json!({"id": r.get::<_, String>(0)?, "at": r.get::<_, String>(1)?, "me": me, "text": if me { brief(&t) } else { long(&t) }}))
    })?.collect::<Result<Vec<_>, _>>()?;
    rows.reverse();
    Ok(rows)
}

/// The data of one menu. `agent` is only for the messages.
pub fn read(db: &Path, view: &View, what: &str, agent: &str) -> Res<Value> {
    let (con, extra) = data::open(db)?;
    let agents = load_agents(&con, &extra, view, &HashMap::new())?;
    let known: HashSet<&str> = agents.iter().map(|a| a.id.as_str()).collect();
    let need: &[Need] = match what { "usage" => &[USAGE], "skills" => &[SKILLS], "library" => &[FILE], "routines" => ROUTINES, _ => &[] };
    let lost = lack(&con, need)?;
    if !lost.is_empty() {
        return Err(Problem::Schema(lost));
    }
    Ok(match what {
        "usage" => usage(&con, view, &known)?,
        "activity" => json!({"rows": activity(&con, &extra, view, &agents)?, "text": view.text}),
        "routines" => json!({"rows": routines(&con, view, &known)?}),
        "skills" => json!({"rows": skills(&con, view, &known)?}),
        "library" => json!({"rows": library(&con, view, &known)?}),
        "talk" => json!({"rows": if known.contains(agent) && extra.is_empty() { talk(&con, view, agent)? } else { vec![] }, "text": view.text && !view.private.contains(agent)}),
        _ => return Err(Problem::Other("unknown".into())),
    })
}

/// Is this an agent that the user sees and may write to?
pub fn open_to(db: &Path, view: &View, agent: &str) -> bool {
    !view.private.contains(agent) && data::open(db).and_then(|(c, x)| load_agents(&c, &x, view, &HashMap::new())).is_ok_and(|a| a.iter().any(|a| a.id == agent))
}

/// The place of a file from the library: only a real file on a drive of this computer, from an agent that the list may show.
pub fn place(db: &Path, view: &View, id: &str) -> Option<PathBuf> {
    let (con, extra) = data::open(db).ok()?;
    let agents = load_agents(&con, &extra, view, &HashMap::new()).ok()?;
    let (path, meta): (String, String) = con.query_row("select path, metadata_json from projection_attachments where attachment_id = ? and owner_kind = 'generated'", [id], |r| Ok((r.get(0)?, r.get(1)?))).ok()?;
    let j: Value = serde_json::from_str(&meta).ok()?;
    j["ownerAgentId"].as_str().filter(|o| !view.private.contains(*o) && agents.iter().any(|a| a.id == *o))?;
    let drive = !cfg!(windows) || (path.as_bytes().first().is_some_and(u8::is_ascii_alphabetic) && path.get(1..3).is_some_and(|c| c == ":\\" || c == ":/"));
    let p = PathBuf::from(if cfg!(windows) { path.replace('/', "\\") } else { path });
    (drive && !p.to_string_lossy().contains('"') && p.is_absolute() && p.is_file()).then_some(p)
}
