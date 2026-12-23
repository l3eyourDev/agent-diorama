//! The marks "waiting for you" and "in trouble", and their notifications, against a made-up database.
#[path = "../examples/sample.rs"]
mod sample;

use agent_diorama::{
    attention::{Care, Mark, News, Person, Watch},
    data::{self, View},
};
use sample::Sample;
use serde_json::{json, Value};
use std::{collections::HashSet, path::PathBuf};

struct T {
    s: Sample,
    p: PathBuf,
    _d: tempfile::TempDir,
}

fn new() -> T {
    let d = tempfile::tempdir().unwrap();
    let p = d.path().join("openbot.db");
    T { s: Sample::new(&p), p, _d: d }
}

impl T {
    /// (kind of the raised hand, kind of the problem) of agent `n`, as the page gets them.
    fn see(&self, n: usize) -> (String, String) {
        let j = data::snapshot(&self.p, &View::default()).unwrap_or_else(|p| panic!("{}", p.json()));
        assert_eq!(j["missing"], json!([]));
        let k = |v: &Value| v["kind"].as_str().unwrap_or("").to_string();
        let a = &j["agents"][n - 1];
        (k(&a["wait"]), k(&a["trouble"]))
    }
    fn is(&self, n: usize, wait: &str, trouble: &str) {
        assert_eq!(self.see(n), (wait.to_string(), trouble.to_string()), "agent {n}");
    }
}

#[test]
fn asked_then_answered_cancelled_or_expired() {
    let t = new();
    for (n, how) in ["answered", "cancelled", "expired"].iter().enumerate() {
        let n = n + 1;
        t.is(n, "", "");
        let turn = t.s.turn(n, "running", 5.0, 0.0);
        t.s.ask(n, &turn, 4.0);
        t.is(n, "ask", "");
        t.s.resolve(n, how);
        t.is(n, "", "");
    }
    t.is(4, "", ""); // nobody else gets a mark
}

#[test]
fn a_question_stays_open_after_its_turn_ended() {
    let t = new();
    let turn = t.s.turn(1, "running", 600.0, 0.0);
    t.s.ask(1, &turn, 500.0);
    t.s.end(1, "completed");
    t.is(1, "ask", "");
    t.s.turn(1, "running", 1.0, 0.0); // the agent goes on without the answer
    t.is(1, "", "");
}

#[test]
fn a_question_of_stopped_or_failed_work_is_over() {
    let t = new();
    for (n, how) in [(1, "interrupted"), (2, "failed")] {
        let turn = t.s.turn(n, "running", 5.0, 0.0);
        t.s.ask(n, &turn, 4.0);
        t.s.end(n, how);
        assert_eq!(t.see(n).0, "");
    }
}

#[test]
fn a_routine_waits_for_approval() {
    let t = new();
    t.s.step("approve", 1);
    t.is(1, "approve", "");
    t.s.step("approved", 1);
    t.is(1, "", "");
}

#[test]
fn failed_then_new_work() {
    let t = new();
    t.s.turn(1, "failed", 60.0, 50.0);
    t.is(1, "", "failed");
    t.s.turn(1, "running", 5.0, 0.0); // new work runs
    t.is(1, "", "");
    t.s.end(1, "completed");
    t.is(1, "", "");
    t.s.turn(2, "completed", 60.0, 50.0);
    t.s.turn(2, "failed", 40.0, 30.0);
    t.is(2, "", "failed");
    t.s.turn(2, "completed", 20.0, 10.0);
    t.is(2, "", "");
}

#[test]
fn work_that_failed_after_a_shorter_job_counts() {
    let t = new();
    t.s.turn(1, "failed", 600.0, 10.0);
    t.s.turn(1, "completed", 300.0, 200.0); // began later, but ended before the failure
    t.is(1, "", "failed");
}

#[test]
fn work_that_never_started_and_failed_routines() {
    let t = new();
    t.s.lost(1, 30.0);
    t.is(1, "", "failed");
    t.s.turn(1, "completed", 20.0, 10.0);
    t.is(1, "", "");
    t.s.run(2, "failed", 30.0);
    t.is(2, "", "failed");
    t.s.turn(2, "completed", 20.0, 10.0);
    t.is(2, "", "");
}

#[test]
fn stopped_by_the_user_is_no_problem() {
    let t = new();
    t.s.turn(1, "interrupted", 20.0, 10.0);
    t.is(1, "", "");
    t.s.turn(2, "failed", 60.0, 50.0); // and it does not hide an earlier failure
    t.s.turn(2, "interrupted", 20.0, 10.0);
    t.is(2, "", "failed");
}

#[test]
fn limits_and_service_errors() {
    let t = new();
    for (n, k, step) in [(1, "limit", "usage-limit"), (2, "error", "provider-error")] {
        t.s.message(n, None, &format!("model-switch:{step}"), "{}", 60.0);
        t.is(n, "", k);
        t.s.message(n, None, &format!("model-switch:{step}-ended"), "{}", 30.0);
        t.is(n, "", "");
        t.s.message(n, None, &format!("model-switch:{step}"), "{}", 20.0);
        t.is(n, "", k);
        t.s.turn(n, "completed", 15.0, 10.0); // the backup model did new work
        t.is(n, "", "");
    }
    // the turn that met the limit goes on with the backup model
    t.s.turn(3, "running", 60.0, 0.0);
    t.s.message(3, None, "model-switch:usage-limit", "{}", 30.0);
    t.is(3, "", "");
    t.s.end(3, "failed");
    t.is(3, "", "limit"); // the reason, not only "failed"
}

#[test]
fn old_problems_do_not_stay() {
    let t = new();
    let h = 3600.0;
    t.s.turn(1, "failed", 24.2 * h, 24.1 * h);
    t.s.turn(2, "failed", 24.1 * h, 23.9 * h);
    t.s.lost(3, 25.0 * h);
    t.s.message(4, None, "model-switch:usage-limit", "{}", 25.0 * h);
    t.is(1, "", "");
    t.is(2, "", "failed");
    t.is(3, "", "");
    t.is(4, "", "");
}

#[test]
fn hidden_agents_are_not_in_the_office_and_an_older_file_still_opens() {
    let t = new();
    t.s.step("fail", 1);
    let v = View { hidden: HashSet::from(["a1".to_string()]), ..View::default() };
    let j = data::snapshot(&t.p, &v).unwrap_or_else(|p| panic!("{}", p.json()));
    assert!(!j.to_string().contains("trouble"));
    t.s.con.execute_batch("drop table projection_turns").unwrap();
    let j = data::snapshot(&t.p, &View::default()).unwrap_or_else(|p| panic!("{}", p.json()));
    assert_eq!(j["missing"], json!(["projection_turns"]));
    assert_eq!(j["agents"].as_array().unwrap().len(), 6);
}

// ---- notifications

fn look(t: &T, w: &mut Watch, now: f64, hidden: &[&str]) -> News {
    let p = data::people(&t.p).unwrap_or_else(|p| panic!("{}", p.json()));
    w.step(now, &p, &hidden.iter().map(|s| s.to_string()).collect())
}
fn news(wait: &[&str], trouble: &[&str]) -> News {
    let v = |l: &[&str]| l.iter().map(|s| s.to_string()).collect();
    News { wait: v(wait), trouble: v(trouble) }
}

#[test]
fn nothing_for_what_was_there_at_the_start_and_each_event_once() {
    let (t, mut w) = (new(), Watch::default());
    t.s.step("ask", 1);
    t.s.step("fail", 2);
    for s in 0..20 {
        assert_eq!(look(&t, &mut w, s as f64 * 5.0, &[]), News::default());
    }
    t.s.step("ask", 3);
    t.s.step("ask", 4);
    t.s.step("fail", 5);
    assert_eq!(look(&t, &mut w, 100.0, &[]), News::default());
    assert_eq!(look(&t, &mut w, 105.0, &[]), news(&["Cleo", "Dan"], &[])); // several in one message
    assert_eq!(look(&t, &mut w, 110.0, &[]), News::default());
    assert_eq!(look(&t, &mut w, 120.0, &[]), news(&[], &["Eve"]));
    for s in 0..20 {
        assert_eq!(look(&t, &mut w, 125.0 + s as f64 * 5.0, &[]), News::default());
    }
    t.s.step("ok", 5);
    look(&t, &mut w, 300.0, &[]);
    t.s.step("fail", 5); // a new problem is a new event
    look(&t, &mut w, 305.0, &[]);
    assert_eq!(look(&t, &mut w, 325.0, &[]), news(&[], &["Eve"]));
}

#[test]
fn a_problem_that_ends_at_once_is_not_told() {
    let (t, mut w) = (new(), Watch::default());
    look(&t, &mut w, 0.0, &[]);
    t.s.step("fail", 1);
    look(&t, &mut w, 5.0, &[]);
    t.s.step("run", 1);
    for s in 2..20 {
        assert_eq!(look(&t, &mut w, s as f64 * 5.0, &[]), News::default());
    }
    t.s.step("stop", 1); // the old failure shows again, and now it stays
    look(&t, &mut w, 100.0, &[]);
    assert_eq!(look(&t, &mut w, 121.0, &[]), news(&[], &["Ann"]));
    t.s.step("run", 1);
    look(&t, &mut w, 125.0, &[]);
    t.s.step("stop", 1);
    look(&t, &mut w, 130.0, &[]);
    assert_eq!(look(&t, &mut w, 155.0, &[]), News::default()); // but the same failure is told only once
}

#[test]
fn hidden_agents_never_notify_not_even_after_they_are_shown_again() {
    let (t, mut w) = (new(), Watch::default());
    look(&t, &mut w, 0.0, &["a1", "a2"]);
    t.s.step("ask", 1);
    t.s.step("fail", 2);
    t.s.step("ask", 3);
    look(&t, &mut w, 5.0, &["a1", "a2"]);
    assert_eq!(look(&t, &mut w, 30.0, &["a1", "a2"]), news(&["Cleo"], &[]));
    look(&t, &mut w, 35.0, &[]);
    assert_eq!(look(&t, &mut w, 60.0, &[]), News::default());
}

#[test]
fn an_older_problem_or_question_behind_a_newer_one_is_not_news() {
    let mark = |k: &str, at: &str, kind| Mark { key: k.into(), at: at.into(), kind };
    let one = |wait: Vec<Mark>, trouble: Option<Mark>| [Person { id: "a".into(), name: "Ann".into(), care: Care { wait, trouble } }];
    let (mut w, no) = (Watch::default(), HashSet::new());
    w.step(0.0, &one(vec![mark("q1", "1", "ask"), mark("q2", "2", "ask")], Some(mark("limit", "5", "limit"))), &no);
    for s in 1..30 {
        assert_eq!(w.step(s as f64 * 5.0, &one(vec![mark("q1", "1", "ask")], Some(mark("turn", "4", "failed"))), &no), News::default());
    }
}
