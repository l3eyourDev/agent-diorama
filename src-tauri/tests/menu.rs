//! The menus on the left against a made-up database: right numbers, and a hidden agent in none of them.
#[path = "../examples/sample.rs"]
mod sample;

use agent_diorama::{
    data::{self, View},
    menu,
};
use sample::Sample;
use serde_json::{json, Value};
use std::path::PathBuf;

const ALL: [&str; 6] = ["usage", "activity", "routines", "skills", "library", "talk"];

struct T {
    s: Sample,
    p: PathBuf,
    d: tempfile::TempDir,
}

impl T {
    fn new() -> T {
        let d = tempfile::tempdir().unwrap();
        let p = d.path().join("openbot.db");
        T { s: Sample::new(&p), p, d }
    }
    fn read(&self, v: &View, what: &str, agent: &str) -> Value {
        menu::read(&self.p, v, what, agent).unwrap_or_else(|p| panic!("{what}: {}", p.json()))
    }
    /// An UTC time so many days before today, at this local time of the day.
    fn at(&self, days: i64, clock: &str) -> String {
        self.s.con.query_row("select strftime('%Y-%m-%dT%H:%M:%fZ', date('now', 'localtime', ?) || ' ' || ?, 'utc')", [format!("-{days} days"), clock.into()], |r| r.get(0)).unwrap()
    }
}

fn view(text: bool, private: &[&str], hidden: &[&str]) -> View {
    let set = |s: &[&str]| s.iter().map(|x| x.to_string()).collect();
    View { text, private: set(private), hidden: set(hidden) }
}

#[test]
fn usage_by_local_day() {
    let t = T::new();
    t.s.spend("a1", "big", &t.at(0, "00:00:00.000"), [100, 1000, 10, 5], Some(0.5));
    t.s.spend("a1", "small", &t.at(0, "23:59:59.999"), [1, 0, 0, 1], None); // no price
    t.s.spend("a2", "big", &t.at(1, "23:59:59.999"), [10, 0, 0, 0], Some(0.25));
    t.s.spend("a2", "big", &t.at(6, "00:00:00.000"), [20, 0, 0, 0], Some(0.25));
    t.s.spend("gone", "big", &t.at(7, "23:59:59.999"), [40, 0, 0, 0], Some(1.0));
    t.s.spend("a2", "big", &t.at(29, "00:00:00.000"), [80, 0, 0, 0], Some(1.0));
    t.s.spend("a2", "big", &t.at(30, "23:59:59.999"), [9999, 0, 0, 0], Some(99.0)); // too old
    let u = t.read(&View::default(), "usage", "");
    let line = |p: &str| (u[p]["tokens"].clone(), u[p]["cost"].clone(), u[p]["n"].clone(), u[p]["free"].clone());
    assert_eq!(line("today"), (json!(1117), json!(0.5), json!(2), json!(1)));
    assert_eq!(line("week"), (json!(1147), json!(1.0), json!(4), json!(1)));
    assert_eq!(line("month"), (json!(1267), json!(3.0), json!(6), json!(1)));
    assert_eq!((&u["today"]["in"], &u["today"]["cached"], &u["today"]["write"], &u["today"]["out"]), (&json!(101), &json!(1000), &json!(10), &json!(6)));
    // a model without any price has no price at all, not 0
    let small = u["today"]["models"].as_array().unwrap().iter().find(|m| m["key"] == "small").unwrap();
    assert_eq!((&small["cost"], &small["free"]), (&Value::Null, &json!(1)));
    let who: Vec<_> = u["month"]["agents"].as_array().unwrap().iter().map(|a| (a["key"].as_str().unwrap(), a["tokens"].as_i64().unwrap())).collect();
    assert_eq!(who, [("a1", 1117), ("a2", 110), ("", 40)]); // "" is an agent that OpenBot does not have now
    // the top bar has the same numbers
    let s = data::snapshot(&t.p, &View::default()).unwrap_or_else(|p| panic!("{}", p.json()));
    assert_eq!((&s["today"]["tokens"], &s["today"]["cost"], &s["today"]["free"]), (&json!(1117), &json!(0.5), &json!(1)));
}

/// Fills every menu with rows of agents 1, 2 and 3.
fn full() -> T {
    let t = T::new();
    std::fs::write(t.d.path().join("file.txt"), "x").unwrap();
    for n in 1..=3 {
        t.s.spend(&format!("a{n}"), "big", &t.at(0, "00:00:01.000"), [10_i64.pow(n as u32), 0, 0, 0], Some(n as f64));
        t.s.turn(n, "completed", 20.0, 10.0);
        t.s.turn(n, "failed", 20.0, 9.0);
        t.s.lost(n, 5.0);
        t.s.skill(n, &format!("skill-{n}"));
        t.s.skill(n, &format!("skill-{n}"));
        t.s.file(&format!("file{n}"), "generated", n, t.d.path().join("file.txt").to_str().unwrap());
        t.s.routine(&format!("r{n}"), n, n != 2, r#"{"kind":"daily","time":"09:00","note":"secret plan"}"#, Some("failed"));
        t.s.message(n, None, "final_answer", &format!(r#"{{"author":"assistant","text":"answer of {n}"}}"#), 1.0);
        t.s.con.execute("insert into projection_mailbox_messages values (?, 'agent', ?, 'work', null, ?, '{}')", [format!("m{n}"), format!("a{n}"), t.s.stamp(3.0)]).unwrap();
        t.s.con.execute("insert into projection_deliveries values (?, ?, ?, 'completed', 'x', ?)", [format!("dm{n}"), format!("m{n}"), format!("a{}", n % 3 + 1), t.s.stamp(3.0)]).unwrap();
    }
    t.s.room_routine("open", r#"["a1","a2"]"#);
    t.s.room_routine("shut", r#"[{"id":"a3"},"a1"]"#);
    t
}

#[test]
fn a_hidden_agent_is_nowhere() {
    let t = full();
    let v = view(true, &[], &["a3"]);
    for what in ALL {
        let j = t.read(&v, what, "a3").to_string();
        for bad in ["\"a3\"", "skill-3", "file3", "Routine r3", "answer of 3", "Room shut", "Routine shut"] {
            assert!(!j.contains(bad), "{what} shows {bad}: {j}");
        }
        // the same words are there when nobody is hidden, so this test can fail
        assert!(t.read(&view(true, &[], &[]), what, "a3").to_string().contains(match what { "talk" => "answer of 3", _ => "\"a3\"" }), "{what}");
    }
    assert_eq!(t.read(&v, "usage", "")["today"]["tokens"], 110);
    assert_eq!(t.read(&v, "usage", "")["today"]["cost"], 3.0);
    assert_eq!(data::snapshot(&t.p, &v).ok().unwrap()["today"]["tokens"], 110);
    assert!(menu::place(&t.p, &v, "file3").is_none() && menu::place(&t.p, &v, "file1").is_some());
    assert!(!menu::open_to(&t.p, &v, "a3") && menu::open_to(&t.p, &v, "a1") && !menu::open_to(&t.p, &v, "a99"));
}

#[test]
fn an_agent_without_text() {
    let t = full();
    let v = view(true, &["a2"], &[]);
    for what in ALL {
        let j = t.read(&v, what, "a2").to_string();
        for bad in ["skill-2", "file2", "Routine r2", "answer of 2", "Routine open"] {
            assert!(!j.contains(bad), "{what} shows {bad}: {j}");
        }
    }
    assert!(t.read(&v, "activity", "")["rows"].as_array().unwrap().iter().filter(|r| r["agent"] == "a2").all(|r| r["job"].is_null()));
    assert!(menu::place(&t.p, &v, "file2").is_none() && !menu::open_to(&t.p, &v, "a2"));
}

#[test]
fn text_is_off_at_first() {
    let t = full();
    assert_eq!(t.read(&View::default(), "talk", "a1"), json!({"rows": [], "text": false}));
    assert!(t.read(&View::default(), "activity", "")["rows"].as_array().unwrap().iter().all(|r| r["job"].is_null() && r["work"].as_str().unwrap_or("").is_empty()));
    let on = t.read(&view(true, &[], &[]), "talk", "a1");
    assert_eq!(on["rows"].as_array().unwrap().len(), 1);
    assert_eq!((&on["rows"][0]["me"], &on["rows"][0]["text"]), (&json!(false), &json!("answer of 1")));
}

#[test]
fn activity_and_routines() {
    let t = full();
    let v = View::default();
    let a = t.read(&v, "activity", "");
    let n = |k: &str| a["rows"].as_array().unwrap().iter().filter(|r| r["k"] == k).count();
    assert_eq!((n("hand"), n("done"), n("fail")), (3, 3, 6)); // 3 failed turns and 3 that never started
    let r = t.read(&v, "routines", "");
    let r = r["rows"].as_array().unwrap();
    assert_eq!(r.len(), 5);
    let one = r.iter().find(|x| x["id"] == "r1").unwrap();
    assert_eq!((&one["name"], &one["last"]["status"], &one["next"]), (&json!("Routine r1"), &json!("failed"), &json!("2099-01-01T09:00:00.000Z")));
    assert_eq!(one["plan"], json!([{"kind": "daily", "time": "09:00"}]));
    let off = r.last().unwrap();
    assert_eq!((&off["id"], &off["on"], &off["next"]), (&json!("r2"), &json!(false), &Value::Null));
    assert_eq!(t.read(&v, "skills", "")["rows"][0], json!({"agent": "a1", "skills": [{"name": "skill-1", "n": 2, "at": t.read(&v, "skills", "")["rows"][0]["skills"][0]["at"]}]}));
}

#[test]
fn a_file_only_from_the_library() {
    let t = full();
    let here = t.d.path().join("file.txt");
    let v = View::default();
    t.s.file("mail", "mailbox-message", 1, here.to_str().unwrap());
    t.s.file("lost", "generated", 1, t.d.path().join("no.txt").to_str().unwrap());
    t.s.file("net", "generated", 1, r"\\server\share\file.txt");
    t.s.file("short", "generated", 1, "file.txt");
    t.s.file("folder", "generated", 1, t.d.path().to_str().unwrap());
    assert_eq!(menu::place(&t.p, &v, "file1").unwrap(), here);
    for id in ["mail", "lost", "net", "short", "folder", "nothing", "", here.to_str().unwrap()] {
        assert!(menu::place(&t.p, &v, id).is_none(), "{id}");
    }
    let l = t.read(&v, "library", "").to_string();
    assert!(!l.contains("mail.txt") && !l.contains("path") && !l.contains(&t.d.path().file_name().unwrap().to_string_lossy().to_string()), "{l}");
}

#[test]
fn an_openbot_without_these_tables() {
    let t = T::new();
    t.s.con.execute_batch("drop table agent_usage_records; drop table projection_attachments").unwrap();
    assert!(data::snapshot(&t.p, &View::default()).ok().unwrap()["today"].is_null());
    for (what, table) in [("usage", "agent_usage_records"), ("library", "projection_attachments")] {
        let e = menu::read(&t.p, &View::default(), what, "").err().unwrap().json();
        assert_eq!(e, json!({"state": "schema", "missing": [table]}));
    }
}
