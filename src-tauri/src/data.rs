//! Reads the user's own OpenBot data. Read-only: the database is opened with mode=ro and query_only.
//! No model calls, no writes, no network.
use crate::{
    attention::{self, Person},
    menu,
    text::{brief, clean},
};
use rusqlite::{params, Connection, OpenFlags, OptionalExtension};
use serde_json::{json, Map, Value};
use std::{
    collections::{HashMap, HashSet},
    path::{Path, PathBuf},
    sync::{LazyLock, Mutex},
    time::{Duration, Instant},
};

const RECENT: usize = 40; // newest rows to look at in each table
const PAGE: usize = 40; // lines per page
const FEED_MAX: usize = 6000; // progress lines kept in memory while a panel is open

/// Tables and columns this app reads. Without the first list there is no office, without the second there are no lines or handoffs.
const CORE: &[(&str, &[&str])] = &[
    ("projection_agents", &["agent_id", "sort_order", "agent_json"]),
    ("projection_threads", &["thread_id", "agent_id", "title", "active_turn_id"]),
];
const EXTRA: &[(&str, &[&str])] = &[
    ("projection_queue_state", &["agent_id", "paused"]),
    ("projection_agent_routines", &["agent_id", "active"]),
    ("projection_thread_messages", &["thread_id", "message_id", "turn_id", "item_type", "created_at", "ordinal", "message_json"]),
    ("projection_channels", &["channel_id", "channel_json"]),
    ("projection_channel_messages", &["channel_id", "message_id", "message_json"]),
    ("projection_channel_tasks", &["task_id", "channel_id", "task_json"]),
    ("projection_channel_assignments", &["task_id", "delivery_id"]),
    ("projection_deliveries", &["delivery_id", "message_id", "recipient_agent_id", "turn_id", "created_at"]),
    ("projection_mailbox_messages", &["message_id", "sender_kind", "sender_agent_id", "text", "reply_to_message_id", "created_at", "message_json"]),
    ("projection_mailbox_idempotency", &["idempotency_key", "message_id"]),
];

/// What the user chose. `private`: seen in the office, no text from or to this agent. `hidden`: not in the office at all.
#[derive(Default, Clone)]
pub struct View {
    pub text: bool,
    pub private: HashSet<String>,
    pub hidden: HashSet<String>,
}

pub enum Problem {
    Missing,
    NotOpenBot,
    Schema(Vec<String>),
    Other(String),
}

impl From<rusqlite::Error> for Problem {
    fn from(e: rusqlite::Error) -> Self {
        use rusqlite::ErrorCode::*;
        match e.sqlite_error_code() {
            Some(NotADatabase) => Problem::NotOpenBot,
            Some(CannotOpen) => Problem::Missing,
            _ => Problem::Other(e.to_string()),
        }
    }
}

impl Problem {
    pub fn json(&self) -> Value {
        match self {
            Problem::Missing => json!({"state": "missing"}),
            Problem::NotOpenBot => json!({"state": "notdb"}),
            Problem::Schema(m) => json!({"state": "schema", "missing": m}),
            Problem::Other(m) => json!({"state": "error", "message": m}),
        }
    }
}

pub type Res<T> = Result<T, Problem>;

/// The folders where programs keep their settings on this computer.
pub fn roots() -> Vec<PathBuf> {
    let env = |k: &str| std::env::var_os(k).map(PathBuf::from);
    let mut roots = vec![];
    if cfg!(windows) {
        roots.extend(env("APPDATA"));
    } else if cfg!(target_os = "macos") {
        roots.extend(env("HOME").map(|h| h.join("Library/Application Support")));
    } else {
        roots.extend(env("XDG_CONFIG_HOME"));
        roots.extend(env("HOME").map(|h| h.join(".config")));
    }
    roots
}

/// Where OpenBot keeps its data on this computer.
pub fn find_db() -> Option<PathBuf> {
    roots().into_iter().map(|r| r.join("OpenBot").join("openbot.db")).find(|p| p.is_file())
}

/// The tables and columns of this list that the file does not have.
pub fn lack(con: &Connection, list: &[(&str, &[&str])]) -> Res<Vec<String>> {
    let mut out = vec![];
    for (t, cols) in list {
        let have: HashSet<String> = con.prepare("select name from pragma_table_info(?)")?.query_map([t], |r| r.get(0))?.collect::<Result<_, _>>()?;
        if have.is_empty() {
            out.push(t.to_string());
        } else {
            out.extend(cols.iter().filter(|c| !have.contains(**c)).map(|c| format!("{t}.{c}")));
        }
    }
    Ok(out)
}

/// Opens the file read-only and checks its tables. The list holds optional tables or columns that are not there.
pub fn open(db: &Path) -> Res<(Connection, Vec<String>)> {
    if !db.is_file() {
        return Err(Problem::Missing);
    }
    let con = Connection::open_with_flags(db, OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX)?;
    con.busy_timeout(Duration::from_millis(2500))?;
    con.pragma_update(None, "query_only", true)?;
    let core = lack(&con, CORE)?;
    if core.len() == CORE.len() && core.iter().all(|c| !c.contains('.')) {
        return Err(Problem::NotOpenBot);
    }
    if !core.is_empty() {
        return Err(Problem::Schema(core));
    }
    let extra = lack(&con, EXTRA)?;
    Ok((con, extra))
}

pub struct Agent {
    pub id: String,
    pub full: String,
    pub json: Map<String, Value>,
}

/// "🟢 07 — Ann | Writer" -> "Ann". Any other name stays as it is.
pub fn short(full: &str) -> String {
    static RE: LazyLock<regex::Regex> = LazyLock::new(|| regex::Regex::new(r"[—–]\s*([^|]+?)\s*(?:\||$)").unwrap());
    RE.captures(full).map_or(full.trim(), |c| c.get(1).unwrap().as_str()).to_string()
}

pub fn load_agents(con: &Connection, extra: &[String], view: &View, sections: &HashMap<String, String>) -> Res<Vec<Agent>> {
    let ok = |t: &str| !extra.iter().any(|x| x == t || x.starts_with(&format!("{t}.")));
    let paused = if ok("projection_queue_state") { "(select paused from projection_queue_state s where s.agent_id = p.agent_id)" } else { "0" };
    let sql = format!(
        "select p.agent_id, p.agent_json,
           (select count(*) from projection_threads t where t.agent_id = p.agent_id and t.active_turn_id is not null), {paused}
         from projection_agents p order by p.sort_order"
    );
    let mut st = con.prepare(&sql)?;
    let rows = st.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, i64>(2)?, r.get::<_, Option<i64>>(3)?)))?;
    let mut out = vec![];
    for row in rows {
        let (id, raw, active, paused) = row?;
        if view.hidden.contains(&id) {
            continue;
        }
        let j: Value = serde_json::from_str(&raw).unwrap_or(Value::Null);
        let s = |k: &str| j[k].as_str().unwrap_or("").to_string();
        let full = s("name");
        let status = if active > 0 { "working" } else if paused.unwrap_or(0) != 0 { "paused" } else { "idle" };
        let Value::Object(json) = json!({
            "id": id, "full": full, "short": short(&full), "title": s("title"), "model": s("model"),
            "hue": j["avatarHue"].as_f64().unwrap_or(210.0), "status": status,
            "section": sections.get(&id), "private": view.private.contains(&id),
        }) else { unreachable!() };
        out.push(Agent { id, full, json });
    }
    Ok(out)
}

/// The sidebar sections: (list of {id, name} in the user's order, agent id -> section id). Empty when OpenBot changed that file.
fn sidebar(db: &Path) -> (Vec<Value>, HashMap<String, String>) {
    let read = || -> Option<Value> {
        let f = db.parent()?.join("openbot-sidebar-layout-v1.json");
        serde_json::from_str(&std::fs::read_to_string(f).ok()?).ok()
    };
    let j = read().unwrap_or(Value::Null);
    let order: Vec<&str> = j["order"].as_array().into_iter().flatten().filter_map(Value::as_str).collect();
    let mut list: Vec<Value> = j["sections"].as_array().into_iter().flatten()
        .filter(|s| s["id"].is_string() && s["name"].is_string())
        .map(|s| json!({"id": s["id"], "name": s["name"]})).collect();
    list.sort_by_key(|s| order.iter().position(|o| Some(*o) == s["id"].as_str()).unwrap_or(usize::MAX));
    let of = j["agentAssignments"].as_object().into_iter().flatten().filter_map(|(k, v)| Some((k.clone(), v.as_str()?.to_string()))).collect();
    (list, of)
}

/// Everything the page needs every few seconds: agents, sections, newest handoffs.
pub fn snapshot(db: &Path, view: &View) -> Res<Value> {
    let (con, extra) = open(db)?;
    let (sections, of) = sidebar(db);
    let mut agents = load_agents(&con, &extra, view, &of)?;
    let mut hands = vec![];
    if extra.is_empty() {
        if view.text {
            let mut now = current(&con)?;
            let full: HashSet<String> = agents.iter().map(|a| a.full.clone()).collect();
            for a in agents.iter_mut().filter(|a| a.json["status"] == "working" && !view.private.contains(&a.id)) {
                if let Some((id, at, text, job)) = now.remove(&a.id) {
                    let job = (!full.contains(&job)).then(|| clean(&job));
                    a.json.insert("now".into(), json!({"id": id, "at": at, "text": clean(&text), "job": job}));
                }
            }
        }
        hands = handoffs(&con, &agents, RECENT)?;
        hands.truncate(RECENT);
        explain(&con, &mut hands, view)?;
    }
    let spent = menu::today(&con, view)?;
    let (care, lost) = attention::read(&con)?;
    for a in agents.iter_mut() {
        let Some(c) = care.get(&a.id) else { continue };
        if let Some(w) = c.wait.first() {
            a.json.insert("wait".into(), json!({"kind": w.kind, "at": w.at, "n": c.wait.len()}));
        }
        if let Some(t) = &c.trouble {
            a.json.insert("trouble".into(), json!({"kind": t.kind, "at": t.at}));
        }
    }
    let mut missing = extra;
    missing.extend(lost);
    missing.sort();
    missing.dedup();
    Ok(json!({"agents": agents.into_iter().map(|a| Value::Object(a.json)).collect::<Vec<_>>(), "sections": sections, "handoffs": hands, "missing": missing, "text": view.text, "today": spent}))
}

/// Every agent with its state, also the hidden ones: the notifications must know them to stay quiet about them.
pub fn people(db: &Path) -> Res<Vec<Person>> {
    let (con, extra) = open(db)?;
    let (mut care, _) = attention::read(&con)?;
    let all = load_agents(&con, &extra, &View::default(), &HashMap::new())?;
    Ok(all.into_iter().map(|a| Person { name: short(&a.full), care: care.remove(&a.id).unwrap_or_default(), id: a.id }).collect())
}

type Line = (String, String, String, String); // id, time, text, thread title

/// Agent id -> latest progress line of the turn that runs now.
fn current(con: &Connection) -> Res<HashMap<String, Line>> {
    let mut st = con.prepare(
        "select t.agent_id, t.title, m.message_id, m.created_at, json_extract(m.message_json, '$.text')
         from projection_threads t join projection_thread_messages m
           on m.thread_id = t.thread_id and m.turn_id = t.active_turn_id and m.item_type = 'commentary' and m.message_id like '%:narration:%'
         where t.active_turn_id is not null order by m.created_at, m.ordinal")?;
    let mut out = HashMap::new();
    let rows = st.query_map([], |r| Ok((r.get::<_, String>(0)?, (r.get(2)?, r.get(3)?, r.get::<_, Option<String>>(4)?.unwrap_or_default(), r.get::<_, Option<String>>(1)?.unwrap_or_default()))))?;
    for r in rows {
        let (agent, line) = r?;
        out.insert(agent, line); // the newest line comes last
    }
    Ok(out)
}

fn key(r: &Value) -> (&str, &str) {
    (r["at"].as_str().unwrap_or(""), r["id"].as_str().unwrap_or(""))
}

/// Newest work handoffs between two agents, newest first. A reply to the sender is not a handoff.
pub fn handoffs(con: &Connection, agents: &[Agent], limit: usize) -> Res<Vec<Value>> {
    let known: HashSet<&str> = agents.iter().map(|a| a.id.as_str()).collect();
    let mut out: Vec<(String, String, String, String)> = vec![];
    let mut st = con.prepare(
        "select d.delivery_id, m.sender_agent_id, d.recipient_agent_id, m.created_at
         from (select * from projection_deliveries order by rowid desc limit ?) d
         join projection_mailbox_messages m on m.message_id = d.message_id
         where m.sender_kind = 'agent' and m.reply_to_message_id is null and m.sender_agent_id is not null and m.created_at is not null")?;
    for r in st.query_map([(limit * 5) as i64], |r| Ok((r.get::<_, String>(0)?, r.get(1)?, r.get(2)?, r.get(3)?)))? {
        let (d, a, b, t) = r?;
        out.push((format!("mail:{d}"), a, b, t));
    }
    // Channel work: a child task whose owner differs from the owner of its parent task.
    // The task has no time, so use its first delivery, or the message that asked for the work.
    type Row = (String, String, Option<String>, Option<String>, Option<String>);
    let tasks: Vec<Row> = con.prepare(
        "select task_id, channel_id, json_extract(task_json, '$.ownerAgentId'), json_extract(task_json, '$.parentTaskId'), json_extract(task_json, '$.requestMessageId')
         from projection_channel_tasks order by rowid desc")?
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)))?.collect::<Result<_, _>>()?;
    let up: HashMap<&str, (Option<&str>, Option<&str>)> = tasks.iter().map(|t| (t.0.as_str(), (t.2.as_deref(), t.3.as_deref()))).collect();
    let owner = |id: Option<&str>| id.and_then(|i| up.get(i)).copied().unwrap_or((None, None));
    let first: HashMap<String, Option<String>> = con.prepare(
        "select s.task_id, min(d.created_at) from projection_channel_assignments s join projection_deliveries d on d.delivery_id = s.delivery_id group by s.task_id")?
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?.collect::<Result<_, _>>()?;
    for (id, room, b, parent, ask) in tasks.iter().take(limit.saturating_mul(2)) {
        let (a, grand) = owner(parent.as_deref());
        let (Some(a), Some(b)) = (a, b.as_deref()) else { continue };
        if a == b || owner(grand).0 == Some(b) {
            continue;
        }
        let at = match first.get(id).cloned().flatten() {
            Some(t) => Some(t),
            None => con.query_row("select json_extract(message_json, '$.message.createdAt') from projection_channel_messages where channel_id = ? and message_id = ?",
                params![room, ask], |r| r.get::<_, Option<String>>(0)).optional()?.flatten(),
        };
        if let Some(at) = at {
            out.push((format!("task:{id}"), a.into(), b.into(), at));
        }
    }
    let mut out: Vec<Value> = out.into_iter()
        .filter(|(_, a, b, t)| a != b && !t.is_empty() && known.contains(a.as_str()) && known.contains(b.as_str()))
        .map(|(i, a, b, t)| json!({"id": i, "from": a, "to": b, "at": t})).collect();
    out.sort_by(|a, b| b["at"].as_str().cmp(&a["at"].as_str()));
    Ok(out)
}

// ---- the history of one agent or of everybody

struct Feed {
    at: Instant,
    key: String,
    rows: Vec<Value>,
}
static FEED: Mutex<Option<Feed>> = Mutex::new(None);

/// Progress lines and handoffs, newest first. Only lines that OpenBot marks as progress ('commentary'):
/// no user messages, no final answers. Kept for 5 seconds in memory, never on disk.
fn feed(con: &Connection, extra: &[String], view: &View, stamp: String) -> Res<Vec<Value>> {
    let mut slot = FEED.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(f) = slot.as_ref().filter(|f| f.key == stamp && f.at.elapsed() < Duration::from_secs(5)) {
        return Ok(f.rows.clone());
    }
    let agents = load_agents(con, extra, view, &HashMap::new())?;
    let mut rows = vec![];
    if view.text {
        let show: HashSet<&str> = agents.iter().map(|a| a.id.as_str()).filter(|i| !view.private.contains(*i)).collect();
        let full: HashSet<&str> = agents.iter().map(|a| a.full.as_str()).collect();
        let rooms: HashMap<String, Option<String>> = con.prepare("select channel_id, json_extract(channel_json, '$.name') from projection_channels")?
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?.collect::<Result<_, _>>()?;
        type L = (Option<String>, Option<String>, Option<String>, Option<String>);
        let mut lines: HashMap<String, L> = HashMap::new();
        let mut st = con.prepare(
            "select m.message_id, t.agent_id, t.title, m.created_at, json_extract(m.message_json, '$.text')
             from projection_thread_messages m join projection_threads t on t.thread_id = m.thread_id
             where m.item_type = 'commentary' and m.message_id like '%:narration:%' order by m.created_at desc limit ?")?;
        for r in st.query_map([FEED_MAX as i64], |r| Ok((r.get::<_, String>(0)?, (r.get(1)?, r.get::<_, Option<String>>(2)?, r.get(3)?, r.get(4)?))))? {
            let (id, (agent, title, at, text)) = r?;
            let job = title.filter(|t| !full.contains(t.as_str()));
            lines.insert(id, (agent, job, at, text));
        }
        let mut st = con.prepare(
            "select message_id, channel_id, json_extract(message_json, '$.author.id'), json_extract(message_json, '$.message.createdAt'),
               json_extract(message_json, '$.message.itemType'), json_extract(message_json, '$.message.text'), json_extract(message_json, '$.deleted')
             from projection_channel_messages where message_id like '%:narration:%'")?;
        type C = (String, String, Option<String>, Option<String>, Option<String>, Option<String>, Option<bool>);
        let said: Vec<C> = st.query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?, r.get(6)?)))?.collect::<Result<_, _>>()?;
        let mut gone = HashSet::new();
        for (id, room, agent, at, kind, text, deleted) in said {
            if deleted == Some(true) {
                gone.insert(id);
            } else if kind.as_deref() == Some("commentary") {
                lines.insert(id, (agent, Some(rooms.get(&room).cloned().flatten().unwrap_or_default()), at, text));
            }
        }
        for (id, (agent, job, at, text)) in lines {
            let (Some(agent), Some(at), Some(text)) = (agent, at, text) else { continue };
            if show.contains(agent.as_str()) && !gone.contains(&id) && !text.trim().is_empty() {
                rows.push(json!({"k": "line", "id": id, "agent": agent, "job": job.map(|j| clean(&j)), "at": at, "text": clean(&text)}));
            }
        }
    }
    rows.extend(handoffs(con, &agents, 100_000)?.into_iter().map(|mut h| { h["k"] = "hand".into(); h }));
    rows.sort_by(|a, b| key(b).cmp(&key(a)));
    *slot = Some(Feed { at: Instant::now(), key: stamp, rows: rows.clone() });
    Ok(rows)
}

/// One page of the history. `before` is the `next` value of the page above it.
pub fn lines(db: &Path, view: &View, agent: &str, before: &str) -> Res<Value> {
    let (con, extra) = open(db)?;
    if !extra.is_empty() {
        return Ok(json!({"rows": [], "next": null}));
    }
    let set = |s: &HashSet<String>| { let mut v: Vec<_> = s.iter().cloned().collect(); v.sort(); v.join(",") };
    let stamp = format!("{}|{}|{}|{}", db.display(), view.text, set(&view.private), set(&view.hidden));
    let (at, id) = before.split_once('|').unwrap_or(("", ""));
    let mut rows: Vec<Value> = feed(&con, &extra, view, stamp)?.into_iter()
        .filter(|r| agent.is_empty() || [&r["agent"], &r["from"], &r["to"]].iter().any(|v| v.as_str() == Some(agent)))
        .filter(|r| before.is_empty() || key(r) < (at, id)).take(PAGE + 1).collect();
    let more = rows.len() > PAGE;
    rows.truncate(PAGE);
    explain(&con, &mut rows, view)?;
    let next = more.then(|| { let (a, i) = key(rows.last().unwrap()); format!("{a}|{i}") });
    Ok(json!({"rows": rows, "next": next}))
}

/// Adds the two texts to the handoffs: the work, and the command that started it. Nothing is read when text is off.
pub fn explain(con: &Connection, rows: &mut [Value], view: &View) -> Res<()> {
    if !rows.iter().any(|r| r["from"].is_string()) {
        return Ok(());
    }
    if !view.text {
        for r in rows.iter_mut().filter(|r| r["from"].is_string()) {
            r["src"] = "off".into();
        }
        return Ok(());
    }
    let mut o = Orders::new(con, view)?;
    for r in rows.iter_mut().filter(|r| r["from"].is_string()) {
        let t = o.tell(r)?;
        r["work"] = brief(&t.work).into();
        r["src"] = t.src.into();
        r["ask"] = brief(&t.ask).into();
        r["via"] = t.via.into();
    }
    Ok(())
}

/// What was given in a handoff, and the command that started it. Follows only saved links, never a guess from the time:
/// direct message -> the sender's turn (the send key holds the turn id) -> the message that started this turn;
/// channel task -> its request message, or the request of the task above it when a teammate wrote it.
struct Orders<'a> {
    con: &'a Connection,
    private: HashSet<String>,
    turn_of: HashMap<String, String>,              // message id -> turn that sent it
    into: HashMap<String, Vec<(String, String)>>,  // turn id -> (delivery id, message id)
    done: HashMap<String, Origin>,
}

#[derive(Clone, PartialEq)]
struct Origin {
    src: &'static str, // user, mate, routine, file, gone, private, none
    text: String,
    key: String,
    via: bool,
}

fn origin(src: &'static str) -> Origin {
    Origin { src, text: String::new(), key: String::new(), via: false }
}

struct Told {
    work: String,
    src: &'static str,
    ask: String,
    via: bool,
}

struct Mail {
    kind: String,
    agent: Option<String>,
    text: String,
    reply: Option<String>,
    at: String,
    json: Value,
}

impl<'a> Orders<'a> {
    fn new(con: &'a Connection, view: &View) -> Res<Self> {
        let private = view.private.union(&view.hidden).cloned().collect();
        let mut turn_of = HashMap::new();
        let mut st = con.prepare("select idempotency_key, message_id from projection_mailbox_idempotency")?;
        for r in st.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))? {
            let (k, m) = r?;
            let p: Vec<&str> = k.split(':').collect();
            if p.len() == 3 {
                turn_of.insert(m, p[1].to_string());
            }
        }
        let mut into: HashMap<String, Vec<_>> = HashMap::new();
        let mut st = con.prepare("select delivery_id, message_id, turn_id from projection_deliveries where turn_id is not null")?;
        for r in st.query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get::<_, String>(2)?)))? {
            let (d, m, t) = r?;
            into.entry(t).or_default().push((d, m));
        }
        Ok(Self { con, private, turn_of, into, done: HashMap::new() })
    }

    fn mail(&self, mid: &str) -> Res<Option<Mail>> {
        Ok(self.con.query_row(
            "select sender_kind, sender_agent_id, text, reply_to_message_id, created_at, message_json from projection_mailbox_messages where message_id = ?", [mid],
            |r| Ok(Mail {
                kind: r.get::<_, Option<String>>(0)?.unwrap_or_default(), agent: r.get(1)?, text: r.get::<_, Option<String>>(2)?.unwrap_or_default(),
                reply: r.get(3)?, at: r.get::<_, Option<String>>(4)?.unwrap_or_default(),
                json: serde_json::from_str(&r.get::<_, String>(5)?).unwrap_or(Value::Null),
            })).optional()?)
    }

    fn task(&self, tid: Option<&str>) -> Res<Option<Value>> {
        let Some(tid) = tid else { return Ok(None) };
        Ok(self.con.query_row("select channel_id, task_json from projection_channel_tasks where task_id = ?", [tid], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))
            .optional()?.map(|(room, j)| {
                let mut t: Value = serde_json::from_str(&j).unwrap_or_else(|_| json!({}));
                t["room"] = room.into();
                t
            }))
    }

    fn is_private(&self, id: &Value) -> bool {
        id.as_str().is_some_and(|i| self.private.contains(i))
    }

    fn from_task(&self, t: Option<Value>, at: &str) -> Res<Origin> {
        let (mut chain, mut t) = (vec![], t); // this task, the task above it, and so on
        while let Some(x) = t.take().filter(|_| chain.len() < 20) {
            t = self.task(x["parentTaskId"].as_str())?;
            chain.push(x);
        }
        if chain.iter().any(|t| self.is_private(&t["ownerAgentId"])) {
            return Ok(origin("private"));
        }
        let mut last = "none";
        for t in &chain {
            let ask = t["requestMessageId"].as_str().unwrap_or("");
            let raw: Option<String> = self.con.query_row("select message_json from projection_channel_messages where channel_id = ? and message_id = ?",
                params![t["room"].as_str(), ask], |r| r.get(0)).optional()?;
            let m: Value = raw.and_then(|r| serde_json::from_str(&r).ok()).unwrap_or(Value::Null);
            let (who, body) = (&m["author"], &m["message"]);
            let wid = who["id"].as_str().unwrap_or("");
            // a later revision can point to a newer message: that one did not start this work
            if body.is_object() && body["createdAt"].as_str().unwrap_or("~") <= at {
                if wid.starts_with("routine:") {
                    return Ok(origin("routine"));
                }
                if wid.strip_prefix("agent:").is_some_and(|i| self.private.contains(i)) {
                    return Ok(origin("private"));
                }
                if who["kind"] == "member" && !wid.starts_with("agent:") {
                    let text = body["text"].as_str().unwrap_or("");
                    let file = body["attachments"].as_array().is_some_and(|a| !a.is_empty()) && m["deleted"] != true;
                    let src = if !text.trim().is_empty() { "user" } else if file { "file" } else { "gone" };
                    return Ok(Origin { src, text: if src == "user" { text.into() } else { String::new() }, key: ask.into(), via: false });
                }
                last = "mate";
            }
        }
        Ok(origin(last))
    }

    /// What started the turn that sent this direct message. Each message is worked out once.
    fn from_mail(&mut self, mid: &str) -> Res<Origin> {
        if let Some(o) = self.done.get(mid) {
            return Ok(o.clone());
        }
        self.done.insert(mid.into(), origin("none")); // stops a circle
        let o = self.trace(mid)?;
        self.done.insert(mid.into(), o.clone());
        Ok(o)
    }

    fn trace(&mut self, mid: &str) -> Res<Origin> {
        let mut found: Vec<Origin> = vec![];
        let mut add = |o: Origin| match found.iter_mut().find(|f| f.src == o.src && f.text == o.text && f.key == o.key) {
            Some(f) => f.via &= o.via,
            None => found.push(o),
        };
        let Some(me) = self.mail(mid)? else { return Ok(origin("none")) };
        let from = self.turn_of.get(mid).and_then(|t| self.into.get(t)).cloned().unwrap_or_default();
        for (d, m) in from {
            let Some(x) = self.mail(&m)?.filter(|x| x.at <= me.at) else { continue };
            if x.agent.as_ref().is_some_and(|a| self.private.contains(a)) {
                return Ok(origin("private"));
            }
            let j = &x.json;
            let set = |k: &str| !j[k].is_null() && j[k] != false;
            if x.kind == "routine" {
                add(origin("routine"));
            } else if x.kind == "agent" {
                // a teammate gave the work, or answered an earlier message of the same job: go one step back
                let o = self.from_mail(x.reply.as_deref().unwrap_or(&m))?;
                match o.src {
                    "private" => return Ok(o),
                    "user" | "gone" | "file" | "routine" => add(Origin { via: true, ..o }),
                    _ => add(Origin { via: true, ..origin("mate") }),
                }
            } else if set("channelId") {
                // this text is made by the app, so read the request of its task
                let a: Option<String> = self.con.query_row("select task_id from projection_channel_assignments where delivery_id = ?", [&d], |r| r.get(0)).optional()?;
                let t = self.task(a.as_deref())?;
                let o = if t.is_some() { self.from_task(t, &x.at)? } else { origin("none") };
                if o.src == "private" {
                    return Ok(o);
                }
                add(o);
            } else if set("messaging") || set("agentSetup") || set("welcome") || !set("senderMember") {
                add(origin("none"));
            } else if !x.text.trim().is_empty() {
                add(Origin { src: "user", text: x.text, key: m, via: false });
            } else {
                let file = j["attachments"].as_array().is_some_and(|a| !a.is_empty());
                add(Origin { key: m, ..origin(if file { "file" } else { "gone" }) });
            }
        }
        // nothing found, or more than one possible command: say so
        Ok(if found.len() == 1 { found.remove(0) } else { origin("none") })
    }

    fn tell(&mut self, h: &Value) -> Res<Told> {
        let private = Told { work: String::new(), src: "private", ask: String::new(), via: false };
        if self.is_private(&h["from"]) || self.is_private(&h["to"]) {
            return Ok(private);
        }
        let (at, id) = key(h);
        let (kind, i) = id.split_once(':').unwrap_or(("", ""));
        let (work, o) = if kind == "task" {
            let Some(t) = self.task(Some(i))? else { return Ok(private) };
            let work = t["instruction"].as_str().unwrap_or("").to_string();
            // the sender got this work from a teammate when the task above has a task above it
            let via = self.task(t["parentTaskId"].as_str())?.is_some_and(|u| u["parentTaskId"].is_string());
            (work, Origin { via, ..self.from_task(Some(t), at)? })
        } else {
            let mid: Option<String> = self.con.query_row("select message_id from projection_deliveries where delivery_id = ?", [i], |r| r.get(0)).optional()?;
            let Some(mid) = mid else { return Ok(private) };
            (self.mail(&mid)?.map(|m| m.text).unwrap_or_default(), self.from_mail(&mid)?)
        };
        Ok(if o.src == "private" { private } else { Told { work, src: o.src, ask: o.text, via: o.via } })
    }
}
