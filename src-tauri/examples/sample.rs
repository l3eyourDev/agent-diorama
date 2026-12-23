//! A made-up openbot.db for tests of the marks and notifications. It never touches the real file.
//! cargo run --example sample -- <new or existing sample file> <step> [agent 1-6]
//! Steps: new, ask, answer, cancel, fail, ok, run, stop, limit, limit-ended, error, error-ended, approve, approved
use rusqlite::{params, Connection};
use std::path::Path;

pub struct Sample {
    pub con: Connection,
}

const NAMES: [&str; 6] = ["Ann", "Ben", "Cleo", "Dan", "Eve", "Finn"];

#[allow(dead_code)]
impl Sample {
    pub fn new(p: &Path) -> Self {
        let con = Connection::open(p).unwrap();
        con.execute_batch(
            "pragma journal_mode = wal;
             create table projection_agents(agent_id text primary key, sort_order integer, agent_json text);
             create table projection_threads(thread_id text primary key, agent_id text, title text, active_turn_id text);
             create table projection_turns(turn_id text primary key, thread_id text, status text, started_at text not null, completed_at text);
             create table projection_thread_messages(thread_id text, message_id text, turn_id text, item_type text, created_at text, ordinal integer, message_json text, primary key(thread_id, message_id));
             create index thread_messages_page_order on projection_thread_messages(thread_id, created_at, ordinal, message_id);
             create table projection_routine_runs(run_id text primary key, agent_id text, delivery_id text, status text, updated_at text, routine_id text, created_at text);
             create table projection_deliveries(delivery_id text primary key, message_id text, recipient_agent_id text, status text, turn_id text, created_at text);
             create table projection_queue_state(agent_id text, paused integer);
             create table projection_agent_routines(agent_id text, active integer, routine_id text, name text, timezone text);
             create table projection_routine_triggers(routine_id text, schedule_json text, next_run_at text);
             create table projection_channel_routines(routine_id text, channel_id text, name text, active integer, timezone text);
             create table projection_channel_routine_triggers(routine_id text, schedule_json text, next_run_at text);
             create table projection_channel_routine_runs(routine_id text, status text, created_at text, updated_at text);
             create table agent_usage_records(agent_id text, provider text, model text, occurred_at text, tokens_json text, estimated_cost_usd real);
             create index agent_usage_occurred on agent_usage_records(occurred_at);
             create table agent_usage_skill_loads(agent_id text, skill text, occurred_at text);
             create table projection_attachments(attachment_id text primary key, owner_kind text, name text, path text, metadata_json text, created_at text);
             create table projection_channels(channel_id text, channel_json text);
             create table projection_channel_messages(channel_id text, message_id text, message_json text);
             create table projection_channel_tasks(task_id text, channel_id text, task_json text);
             create table projection_channel_assignments(task_id text, delivery_id text);
             create table projection_mailbox_messages(message_id text, sender_kind text, sender_agent_id text, text text, reply_to_message_id text, created_at text, message_json text);
             create table projection_mailbox_idempotency(idempotency_key text, message_id text);").unwrap();
        for (i, n) in NAMES.iter().enumerate() {
            let i = i + 1;
            con.execute("insert into projection_agents values (?, ?, ?)", params![format!("a{i}"), i, format!("{{\"name\":\"{i:02} — {n} | Tester\",\"title\":\"Tester\",\"model\":\"sample\",\"avatarHue\":{}}}", i * 55)]).unwrap();
            con.execute("insert into projection_threads values (?, ?, 'Sample chat', null)", params![format!("t{i}"), format!("a{i}")]).unwrap();
        }
        Self { con }
    }

    pub fn open(p: &Path) -> Self {
        assert!(p.is_file(), "make the sample first with the step: new");
        let con = Connection::open(p).unwrap();
        // the sample has six agents with these ids: any other file is not a sample
        let ids: String = con.query_row("select group_concat(agent_id) from (select agent_id from projection_agents order by sort_order)", [], |r| r.get(0)).unwrap();
        assert_eq!(ids, "a1,a2,a3,a4,a5,a6", "this is not a sample file");
        Self { con }
    }

    pub fn stamp(&self, ago: f64) -> String {
        self.con.query_row("select strftime('%Y-%m-%dT%H:%M:%fZ', 'now', ?)", [format!("-{ago} seconds")], |r| r.get(0)).unwrap()
    }

    fn id(&self, k: &str) -> String {
        format!("{k}{}", self.con.query_row("select lower(hex(randomblob(6)))", [], |r| r.get::<_, String>(0)).unwrap())
    }

    /// A turn of agent `n` that started and ended so many seconds ago.
    pub fn turn(&self, n: usize, status: &str, start: f64, end: f64) -> String {
        let id = self.id("turn");
        let end = (status != "running").then(|| self.stamp(end));
        self.con.execute("insert into projection_turns values (?, ?, ?, ?, ?)", params![id, format!("t{n}"), status, self.stamp(start), end]).unwrap();
        if status == "running" {
            self.con.execute("update projection_threads set active_turn_id = ? where thread_id = ?", params![id, format!("t{n}")]).unwrap();
        }
        id
    }

    /// The running turn of agent `n` ends now.
    pub fn end(&self, n: usize, status: &str) {
        let now = self.stamp(0.0);
        self.con.execute("update projection_turns set status = ?, completed_at = ? where thread_id = ? and status = 'running'", params![status, now, format!("t{n}")]).unwrap();
        self.con.execute("update projection_threads set active_turn_id = null where thread_id = ?", [format!("t{n}")]).unwrap();
    }

    pub fn message(&self, n: usize, turn: Option<&str>, kind: &str, json: &str, ago: f64) -> String {
        let id = self.id("msg");
        self.con.execute("insert into projection_thread_messages values (?, ?, ?, ?, ?, 0, ?)", params![format!("t{n}"), id, turn, kind, self.stamp(ago), json]).unwrap();
        id
    }

    pub fn ask(&self, n: usize, turn: &str, ago: f64) -> String {
        self.message(n, Some(turn), "question_prompt", r#"{"questionPrompt":{"requestId":"r","questions":[],"resolution":null}}"#, ago)
    }

    /// `how`: answered, cancelled, expired
    pub fn resolve(&self, n: usize, how: &str) {
        self.con.execute("update projection_thread_messages set message_json = json_set(message_json, '$.questionPrompt.resolution', json_object('status', ?)) where thread_id = ? and item_type = 'question_prompt'",
            params![how, format!("t{n}")]).unwrap();
    }

    pub fn lost(&self, n: usize, ago: f64) {
        self.con.execute("insert into projection_deliveries values (?, 'm', ?, 'failed', null, ?)", params![self.id("d"), format!("a{n}"), self.stamp(ago)]).unwrap();
    }

    pub fn run(&self, n: usize, status: &str, ago: f64) {
        self.con.execute("delete from projection_routine_runs where agent_id = ?", [format!("a{n}")]).unwrap();
        self.con.execute("insert into projection_routine_runs values (?1, ?2, null, ?3, ?4, null, ?4)", params![self.id("run"), format!("a{n}"), status, self.stamp(ago)]).unwrap();
    }

    /// `price`: none means that OpenBot has no price for it. `parts`: new input, cached input, cache write, output
    pub fn spend(&self, who: &str, model: &str, at: &str, parts: [i64; 4], price: Option<f64>) {
        let j = format!(r#"{{"uncachedInput":{},"cachedInput":{},"cacheCreation":{},"output":{}}}"#, parts[0], parts[1], parts[2], parts[3]);
        self.con.execute("insert into agent_usage_records values (?, 'sample', ?, ?, ?, ?)", params![who, model, at, j, price]).unwrap();
    }

    pub fn file(&self, id: &str, kind: &str, n: usize, path: &str) {
        let j = format!(r#"{{"ownerAgentId":"a{n}","size":2048,"kind":"file"}}"#);
        self.con.execute("insert into projection_attachments values (?, ?, ?, ?, ?, ?)", params![id, kind, format!("{id}.txt"), path, j, self.stamp(n as f64)]).unwrap();
    }

    pub fn routine(&self, id: &str, n: usize, on: bool, plan: &str, last: Option<&str>) {
        self.con.execute("insert into projection_agent_routines values (?, ?, ?, ?, 'UTC')", params![format!("a{n}"), on, id, format!("Routine {id}")]).unwrap();
        self.con.execute("insert into projection_routine_triggers values (?, ?, '2099-01-01T09:00:00.000Z')", params![id, plan]).unwrap();
        for (status, ago) in [Some("succeeded"), last].into_iter().flatten().zip([500.0, 60.0]) {
            self.con.execute("insert into projection_routine_runs values (?1, ?2, null, ?3, ?4, ?5, ?4)", params![self.id("run"), format!("a{n}"), status, self.stamp(ago), id]).unwrap();
        }
    }

    pub fn room_routine(&self, id: &str, members: &str) {
        self.con.execute("insert into projection_channels values (?, ?)", params![format!("c-{id}"), format!(r#"{{"name":"Room {id}","members":{members}}}"#)]).unwrap();
        self.con.execute("insert into projection_channel_routines values (?, ?, ?, 1, 'UTC')", params![id, format!("c-{id}"), format!("Routine {id}")]).unwrap();
        self.con.execute(r#"insert into projection_channel_routine_triggers values (?, '{"kind":"once","at":"2099-01-01T08:00:00.000Z"}', '2099-01-01T08:00:00.000Z')"#, [id]).unwrap();
    }

    pub fn skill(&self, n: usize, name: &str) {
        self.con.execute("insert into agent_usage_skill_loads values (?, ?, ?)", params![format!("a{n}"), name, self.stamp(0.0)]).unwrap();
    }

    pub fn step(&self, step: &str, n: usize) {
        match step {
            "ask" => { let t = self.turn(n, "running", 1.0, 0.0); self.ask(n, &t, 0.0); }
            "answer" => { self.resolve(n, "answered"); self.end(n, "completed"); }
            "cancel" => { self.resolve(n, "cancelled"); self.end(n, "completed"); }
            "fail" => { self.turn(n, "failed", 1.0, 0.0); }
            "ok" => { self.turn(n, "completed", 0.0, 0.0); }
            "run" => { self.turn(n, "running", 0.0, 0.0); }
            "stop" => self.end(n, "interrupted"),
            "limit" => { self.message(n, None, "model-switch:usage-limit", "{}", 0.0); }
            "limit-ended" => { self.message(n, None, "model-switch:usage-limit-ended", "{}", 0.0); }
            "error" => { self.message(n, None, "model-switch:provider-error", "{}", 0.0); }
            "error-ended" => { self.message(n, None, "model-switch:provider-error-ended", "{}", 0.0); }
            "approve" => self.run(n, "needs-attention", 0.0),
            "approved" => self.run(n, "succeeded", 0.0),
            _ => panic!("unknown step: {step}"),
        }
    }
}

#[allow(dead_code)]
fn main() {
    let a: Vec<String> = std::env::args().collect();
    let p = Path::new(a.get(1).expect("sample file"));
    match a.get(2).map(String::as_str) {
        Some("new") => { assert!(!p.exists(), "the file exists already"); Sample::new(p); }
        Some(step) => Sample::open(p).step(step, a.get(3).map_or(1, |n| n.parse().unwrap())),
        None => panic!("which step?"),
    }
}
