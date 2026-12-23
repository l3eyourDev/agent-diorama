//! Who waits for the user, and whose work has a problem. Read-only, and only from states that OpenBot itself saves: never a guess from a text.
//!
//! Not visible here: a question to approve a command or a file change in an ordinary chat. OpenBot keeps that only in its own memory.
use crate::data::{lack, Res};
use rusqlite::Connection;
use std::collections::{HashMap, HashSet};

/// A problem older than this shows no more, so work that nobody took up again does not mark an agent for ever.
pub const TROUBLE_HOURS: u32 = 24;
/// Questions older than this are not searched for: it keeps the search small in a large file.
pub const ASK_DAYS: u32 = 30;

#[derive(Clone, Debug, PartialEq)]
pub struct Mark {
    pub key: String,
    pub at: String,
    pub kind: &'static str, // ask, approve | failed, limit, error
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Care {
    pub wait: Vec<Mark>, // oldest first
    pub trouble: Option<Mark>,
}

type Need = (&'static str, &'static [&'static str]);
const TURNS: Need = ("projection_turns", &["turn_id", "thread_id", "status", "started_at", "completed_at"]);
const MESSAGES: Need = ("projection_thread_messages", &["thread_id", "message_id", "turn_id", "item_type", "created_at", "ordinal", "message_json"]);
const RUNS: Need = ("projection_routine_runs", &["run_id", "agent_id", "delivery_id", "status", "updated_at"]);
const DELIVERIES: Need = ("projection_deliveries", &["delivery_id", "recipient_agent_id", "status", "turn_id", "created_at"]);

struct Turn {
    status: String,
    id: String,
    start: String,
    end: String,
}

fn ago(what: &str) -> String {
    format!("strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-{what}')")
}

/// Agent id -> its state, and the tables or columns that this OpenBot version does not have.
pub fn read(con: &Connection) -> Res<(HashMap<String, Care>, Vec<String>)> {
    let missing = lack(con, &[TURNS, MESSAGES, RUNS, DELIVERIES])?;
    let mut out: HashMap<String, Care> = HashMap::new();
    if !missing.is_empty() {
        return Ok((out, missing)); // half of the facts would give wrong marks
    }

    // Questions, choices and approval cards. `resolution` is null until the user answers, or until OpenBot cancels or expires the card.
    // A later turn of the same conversation that runs or finished means that the agent went on without the answer.
    let mut st = con.prepare(&format!(
        "select t.agent_id, m.message_id, m.created_at from projection_threads t
           cross join projection_thread_messages m on m.thread_id = t.thread_id and m.created_at >= {}
           left join projection_turns u on u.turn_id = m.turn_id
         where m.item_type = 'question_prompt' and json_type(m.message_json, '$.questionPrompt.resolution') = 'null'
           and coalesce(u.status, '') not in ('interrupted', 'failed')
           and not exists (select 1 from projection_turns n where n.thread_id = m.thread_id and n.turn_id is not m.turn_id
             and n.started_at > m.created_at and n.status in ('running', 'completed'))
         order by m.created_at", ago(&format!("{ASK_DAYS} days"))))?;
    for r in st.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get(1)?, r.get(2)?)))? {
        let (agent, key, at) = r?;
        out.entry(agent).or_default().wait.push(Mark { key, at, kind: "ask" });
    }
    // A routine that waits for the user's approval.
    let mut st = con.prepare("select agent_id, run_id, updated_at from projection_routine_runs where status = 'needs-attention'")?;
    for r in st.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get(2)?)))? {
        let (agent, id, at) = r?;
        out.entry(agent).or_default().wait.push(Mark { key: format!("run:{id}"), at, kind: "approve" });
    }

    let since = ago(&format!("{TROUBLE_HOURS} hours"));
    // Work that the user stopped ('interrupted') is no problem and no sign of recovery, so it is left out.
    let mut turns: HashMap<String, Vec<Turn>> = HashMap::new();
    let mut st = con.prepare(&format!(
        "select t.agent_id, u.status, u.turn_id, u.started_at, coalesce(u.completed_at, u.started_at) from projection_turns u join projection_threads t on t.thread_id = u.thread_id
         where u.status in ('running', 'completed', 'failed') and (u.status = 'running' or coalesce(u.completed_at, u.started_at) >= {since})"))?;
    for r in st.query_map([], |r| Ok((r.get::<_, String>(0)?, Turn { status: r.get(1)?, id: r.get(2)?, start: r.get(3)?, end: r.get(4)? })))? {
        let (agent, t) = r?;
        turns.entry(agent).or_default().push(t);
    }

    // Each problem: agent, its mark, the turn it belongs to.
    let mut bad: Vec<(String, Mark, String)> = vec![];
    for (agent, list) in &turns {
        for t in list.iter().filter(|t| t.status == "failed") {
            bad.push((agent.clone(), Mark { key: t.id.clone(), at: t.end.clone(), kind: "failed" }, t.id.clone()));
        }
    }
    // Work that never got a turn, and routines that ended with a problem.
    let mut st = con.prepare(&format!(
        "select recipient_agent_id, delivery_id, created_at, '' from projection_deliveries where status = 'failed' and turn_id is null and created_at >= {since}
         union all
         select r.agent_id, r.run_id, r.updated_at, coalesce(d.turn_id, '') from projection_routine_runs r left join projection_deliveries d on d.delivery_id = r.delivery_id
         where r.status = 'failed' and r.updated_at >= {since}"))?;
    for r in st.query_map([], |r| Ok((r.get::<_, Option<String>>(0)?, r.get(1)?, r.get(2)?, r.get(3)?)))? {
        let (Some(agent), key, at, turn) = r? else { continue };
        bad.push((agent, Mark { key, at, kind: "failed" }, turn));
    }
    // OpenBot writes a line when a usage limit or an error of the AI service starts, and one when it is over. The newest line of each pair counts.
    let mut last: HashMap<(String, &str), (bool, String, String)> = HashMap::new();
    let mut st = con.prepare(&format!(
        "select t.agent_id, m.item_type, m.message_id, m.created_at from projection_threads t
           cross join projection_thread_messages m on m.thread_id = t.thread_id and m.created_at >= {since}
         where m.item_type in ('model-switch:usage-limit', 'model-switch:usage-limit-ended', 'model-switch:provider-error', 'model-switch:provider-error-ended')
         order by m.created_at, m.ordinal"))?;
    for r in st.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get(2)?, r.get(3)?)))? {
        let (agent, kind, key, at) = r?;
        last.insert((agent, if kind.contains("usage-limit") { "limit" } else { "error" }), (kind.ends_with("-ended"), key, at));
    }
    for ((agent, kind), (over, key, at)) in last {
        // the turn that met the limit can go on with the backup model: then nothing is stuck
        if !over && !turns.get(&agent).is_some_and(|l| l.iter().any(|t| t.status == "running")) {
            bad.push((agent, Mark { key, at, kind }, String::new()));
        }
    }

    // A problem is over when newer work of this agent runs or finished.
    let over = |agent: &str, m: &Mark, own: &str| turns.get(agent).is_some_and(|l| l.iter().any(|t| t.id != own
        && ((t.status == "running" && t.start > m.at) || (t.status == "completed" && t.end > m.at))));
    bad.retain(|(agent, m, own)| !over(agent, m, own));
    // the reason (limit, error) says more than "failed"; else the newest
    bad.sort_by(|a, b| (a.1.kind != "failed", &a.1.at).cmp(&(b.1.kind != "failed", &b.1.at)));
    for (agent, m, _) in bad {
        out.entry(agent).or_default().trouble = Some(m);
    }
    Ok((out, missing))
}

// ---- what is new since the last look

/// Seconds that a state must last before it is told. Most failures get new work or a backup model within seconds.
const HOLD_ASK: f64 = 3.0;
const HOLD_TROUBLE: f64 = 20.0;
/// A second problem this soon after the first belongs to it.
const SAME: f64 = 60.0;

pub struct Person {
    pub id: String,
    pub name: String,
    pub care: Care,
}

#[derive(Debug, Default, PartialEq)]
pub struct News {
    pub wait: Vec<String>, // names
    pub trouble: Vec<String>,
}

/// Turns states into news: each question and each problem once, nothing for what was there at the start.
#[derive(Default)]
pub struct Watch {
    ready: bool,
    told: HashSet<String>,
    first: HashMap<String, f64>,             // key -> when it was seen first
    stuck: HashMap<String, (String, f64)>, // agent -> time stamp of the problem already told, and when that was
}

impl Watch {
    /// Forget everything: the next look only learns what is there.
    pub fn reset(&mut self) {
        *self = Self::default();
    }

    /// Something was seen but not told yet: look again soon.
    pub fn open(&self) -> bool {
        !self.first.is_empty()
    }

    pub fn step(&mut self, now: f64, people: &[Person], hidden: &HashSet<String>) -> News {
        let quiet = !std::mem::replace(&mut self.ready, true);
        let (mut wait, mut trouble, mut due) = (vec![], vec![], false);
        let mut open = HashMap::new();
        for p in people {
            let mute = quiet || hidden.contains(&p.id);
            for m in p.care.wait.iter().filter(|m| !self.told.contains(&m.key)).collect::<Vec<_>>() {
                if mute {
                    self.told.insert(m.key.clone());
                    continue;
                }
                let t = *self.first.get(&m.key).unwrap_or(&now);
                due |= now - t >= HOLD_ASK;
                open.insert(m.key.clone(), t);
                wait.push((p, m.key.clone()));
            }
            let Some(m) = &p.care.trouble else {
                self.stuck.remove(&p.id);
                continue;
            };
            if self.told.contains(&m.key) {
                continue;
            }
            let same = self.stuck.get(&p.id).is_some_and(|(at, t)| m.at <= *at || now - t < SAME);
            if mute || same {
                self.told.insert(m.key.clone());
                self.stuck.entry(p.id.clone()).or_insert((m.at.clone(), now));
                continue;
            }
            let t = *self.first.get(&m.key).unwrap_or(&now);
            open.insert(m.key.clone(), t);
            if now - t >= HOLD_TROUBLE {
                due = true;
                trouble.push((p, m.clone()));
            }
        }
        self.first = open;
        let mut news = News::default();
        if !due {
            return news;
        }
        for (p, key) in wait {
            self.first.remove(&key);
            self.told.insert(key);
            if !news.wait.contains(&p.name) {
                news.wait.push(p.name.clone());
            }
        }
        for (p, m) in trouble {
            self.first.remove(&m.key);
            self.stuck.insert(p.id.clone(), (m.at.clone(), now));
            self.told.insert(m.key);
            news.trouble.push(p.name.clone());
        }
        news
    }
}
