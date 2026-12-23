//! Sending through "Local scripts" against a made-up OpenBot on this computer. Nothing here reaches a real agent.
use agent_diorama::chat::{Chat, Stop};
use serde_json::{json, Value};
use std::{
    io::{Read, Write},
    net::TcpListener,
    sync::{Arc, Mutex},
    time::Duration,
};

const KEY: &str = "sample-key-0123456789";
const ID: &str = "11111111-2222-3333-4444-555555555555";

type Seen = Arc<Mutex<Vec<(String, Value, bool)>>>; // request line without the protocol, body, was the key right

struct Fake {
    dir: tempfile::TempDir,
    seen: Seen,
}

/// `say` gives the status code and the body for one request. Code 0: OpenBot never answers.
fn fake(key: &'static str, say: impl Fn(&str, &Value) -> (u16, Value) + Send + 'static) -> Fake {
    let l = TcpListener::bind("127.0.0.1:0").unwrap();
    let dir = tempfile::tempdir().unwrap();
    std::fs::write(dir.path().join("url"), format!("http://{}\n", l.local_addr().unwrap())).unwrap();
    std::fs::write(dir.path().join("token"), format!("{KEY}\n")).unwrap();
    let seen = Seen::default();
    let log = seen.clone();
    std::thread::spawn(move || {
        let mut open = vec![];
        for s in l.incoming() {
            let mut s = s.unwrap();
            let (mut got, mut part) = (vec![], [0u8; 4096]);
            let (head, body) = loop {
                let n = s.read(&mut part).unwrap();
                got.extend_from_slice(&part[..n]);
                let Some(i) = got.windows(4).position(|w| w == b"\r\n\r\n") else { continue };
                let head = String::from_utf8(got[..i].to_vec()).unwrap();
                let len: usize = head.lines().find_map(|l| l.strip_prefix("Content-Length: ")).unwrap().parse().unwrap();
                if got.len() >= i + 4 + len {
                    break (head, serde_json::from_slice(&got[i + 4..]).unwrap_or(Value::Null));
                }
            };
            let line = head.lines().next().unwrap().trim_end_matches(" HTTP/1.1").to_string();
            let right = head.lines().any(|l| l == format!("Authorization: Bearer {key}"));
            log.lock().unwrap().push((line.clone(), body.clone(), right));
            // `say` also hears about a wrong key, to act like an OpenBot that starts again
            let (code, v) = if right { say(&line, &body) } else { say("401", &body); (401, json!({"error": "bad key"})) };
            if code == 0 {
                open.push(s); // the line stays open and silent
                continue;
            }
            // in chunks, as Node sends it, and cut in the middle of a character
            let b = v.to_string().into_bytes();
            let (x, y) = b.split_at(b.len() / 2);
            let mut out = format!("HTTP/1.1 {code} X\r\ncontent-type: application/json\r\ntransfer-encoding: chunked\r\n\r\n").into_bytes();
            for c in [x, y].iter().filter(|c| !c.is_empty()) {
                out.extend(format!("{:x}\r\n", c.len()).bytes().chain(c.iter().copied()).chain(*b"\r\n"));
            }
            out.extend(b"0\r\n\r\n");
            let _ = s.write_all(&out);
        }
    });
    Fake { dir, seen }
}

fn chat(f: &Fake) -> Chat {
    let mut c = Chat::new(Some(f.dir.path().into()));
    c.reply = Duration::from_millis(600);
    c
}

/// An OpenBot where agent a1 has Local scripts on and each message is `status`.
fn normal(status: &'static str, pending: Value) -> impl Fn(&str, &Value) -> (u16, Value) + Send + 'static {
    move |line, body| match line {
        "GET /v1/agents" => (200, json!([{"id": "a1", "name": "Ann"}])),
        "GET /v1/agents/a1/pending" => (200, pending.clone()),
        "POST /v1/agents/a1/messages" => (200, json!({"messageId": "m1", "deliveries": [{"id": "other", "recipientAgentId": "a9"}, {"id": "d:1", "recipientAgentId": "a1", "status": "queued", "echo": body["text"]}]})),
        "GET /v1/agents/a1/deliveries/d%3A1" => (200, json!({"id": "d:1", "status": status, "answer": "สวัสดี\nพร้อมแล้ว", "error": "it broke"})),
        _ => (404, json!({"error": "no such place"})),
    }
}

fn none() -> Value {
    json!({"prompts": [], "approvals": [], "browserTakeovers": []})
}

#[test]
fn a_message_goes_out_and_the_answer_comes_back() {
    let f = fake(KEY, normal("completed", none()));
    let c = chat(&f);
    let r = c.send("a1", ID, "  ช่วยสรุปงานวันนี้ 'ให้' \"หน่อย\" 🙂  ").unwrap();
    assert_eq!(r, json!({"state": "sent", "delivery": "d:1"}));
    assert_eq!(c.check("a1", "d:1").unwrap(), json!({"state": "completed", "answer": "สวัสดี\nพร้อมแล้ว"}));
    // a repeat of the same message has the same id, so OpenBot can drop it
    c.send("a1", ID, "ช่วยสรุปงานวันนี้ 'ให้' \"หน่อย\" 🙂").unwrap();
    let seen = f.seen.lock().unwrap();
    let posts: Vec<_> = seen.iter().filter(|s| s.0.starts_with("POST")).collect();
    assert_eq!(posts.len(), 2);
    assert!(posts.iter().all(|p| p.1 == json!({"clientMessageId": ID, "text": "ช่วยสรุปงานวันนี้ 'ให้' \"หน่อย\" 🙂"})));
}

#[test]
fn an_agent_without_the_permission_gets_nothing() {
    let f = fake(KEY, normal("queued", none()));
    let c = chat(&f);
    assert_eq!(c.ready("a2"), Err(Stop::Closed));
    assert_eq!(c.send("a2", ID, "hello"), Err(Stop::Closed));
    assert!(f.seen.lock().unwrap().iter().all(|s| s.0 == "GET /v1/agents"));
    // OpenBot takes the permission away between two requests
    let f = fake(KEY, |line, b| if line.starts_with("POST") { (403, json!({"error": "off"})) } else { normal("queued", none())(line, b) });
    assert_eq!(chat(&f).send("a1", ID, "hello"), Err(Stop::Closed));
}

#[test]
fn openbot_is_closed() {
    assert_eq!(Chat::new(None).ready("a1"), Err(Stop::Off));
    let d = tempfile::tempdir().unwrap();
    let c = Chat::new(Some(d.path().into()));
    assert_eq!(c.send("a1", ID, "hello"), Err(Stop::Off)); // no files
    let free = TcpListener::bind("127.0.0.1:0").unwrap().local_addr().unwrap();
    std::fs::write(d.path().join("url"), format!("http://{free}")).unwrap();
    std::fs::write(d.path().join("token"), KEY).unwrap();
    assert_eq!(c.send("a1", ID, "hello"), Err(Stop::Off)); // old files, nobody listens
    std::fs::write(d.path().join("url"), "http://example.com:80").unwrap();
    assert_eq!(c.send("a1", ID, "hello"), Err(Stop::Off)); // not this computer
    std::fs::write(d.path().join("url"), format!("http://{free}")).unwrap();
    std::fs::write(d.path().join("token"), "two\r\nlines").unwrap();
    assert_eq!(c.ready("a1"), Err(Stop::Off));
}

#[test]
fn an_agent_that_waits_for_a_person() {
    for p in [json!({"prompts": [{"id": "q"}], "approvals": [], "browserTakeovers": []}), json!({"prompts": [], "approvals": [{"id": "x"}], "browserTakeovers": []}),
        json!({"prompts": [], "approvals": [], "browserTakeovers": [{"id": "x"}]})] {
        let f = fake(KEY, normal("running", p));
        assert_eq!(chat(&f).send("a1", ID, "yes"), Err(Stop::Waits));
        assert!(f.seen.lock().unwrap().iter().all(|s| s.0.starts_with("GET")), "nothing may be sent");
    }
    // a question that does not stop the agent
    let f = fake(KEY, normal("running", json!({"prompts": [{"detached": true}], "approvals": [], "browserTakeovers": []})));
    let c = chat(&f);
    c.send("a1", ID, "hello").unwrap();
    assert_eq!(c.check("a1", "d:1").unwrap()["state"], "running");
    // the agent starts to wait after the message
    let n = Mutex::new(0);
    let f = fake(KEY, move |line, b| {
        if line.ends_with("/pending") {
            *n.lock().unwrap() += 1;
            return (200, if *n.lock().unwrap() > 1 { json!({"approvals": [{}]}) } else { none() });
        }
        normal("running", none())(line, b)
    });
    let c = chat(&f);
    c.send("a1", ID, "hello").unwrap();
    assert_eq!(c.check("a1", "d:1").unwrap(), json!({"state": "waits"}));
}

#[test]
fn time_runs_out() {
    // OpenBot takes the message but does not answer: it may have arrived
    let f = fake(KEY, |line, b| if line.starts_with("POST") { (0, Value::Null) } else { normal("queued", none())(line, b) });
    assert_eq!(chat(&f).send("a1", ID, "hello"), Err(Stop::Unsure));
    // OpenBot does not answer at all: nothing was sent
    let f = fake(KEY, |_, _| (0, Value::Null));
    assert_eq!(chat(&f).send("a1", ID, "hello"), Err(Stop::Off));
    assert!(!f.seen.lock().unwrap().iter().any(|s| s.0.starts_with("POST")));
    // the agent works for too long
    let f = fake(KEY, normal("running", none()));
    let mut c = chat(&f);
    c.work = Duration::ZERO;
    c.send("a1", ID, "hello").unwrap();
    assert_eq!(c.check("a1", "d:1").unwrap(), json!({"state": "late"}));
}

#[test]
fn work_that_fails_and_a_refusal() {
    let f = fake(KEY, normal("failed", none()));
    let c = chat(&f);
    c.send("a1", ID, "hello").unwrap();
    assert_eq!(c.check("a1", "d:1").unwrap(), json!({"state": "failed", "message": "it broke"}));
    let f = fake(KEY, |line, b| if line.starts_with("POST") { (429, json!({"error": format!("Too many messages {KEY}")})) } else { normal("queued", none())(line, b) });
    let e = chat(&f).send("a1", ID, "hello").unwrap_err();
    assert_eq!(e, Stop::Refused("Too many messages •••".into()));
    assert!(!format!("{e:?}{}", e.json()).contains(KEY));
}

#[test]
fn a_new_key_is_read_once_more() {
    const NEW: &str = "new-sample-key-987654321";
    let f = fake(NEW, normal("queued", none()));
    assert_eq!(chat(&f).ready("a1"), Err(Stop::Off)); // the same wrong key: no second try
    assert_eq!(f.seen.lock().unwrap().len(), 1);
    // OpenBot starts again while the program asks: the file has the new key after the first request
    let place = Arc::new(Mutex::new(std::path::PathBuf::new()));
    let to = place.clone();
    let f = fake(NEW, move |line, b| {
        if line == "401" {
            std::fs::write(to.lock().unwrap().join("token"), NEW).unwrap();
        }
        normal("queued", none())(line, b)
    });
    *place.lock().unwrap() = f.dir.path().into();
    assert_eq!(chat(&f).ready("a1"), Ok(()));
    assert_eq!(f.seen.lock().unwrap().iter().map(|s| s.2).collect::<Vec<_>>(), [false, true, true]);
}

#[test]
fn only_good_messages_and_only_own_ones() {
    let f = fake(KEY, normal("completed", none()));
    let c = chat(&f);
    for (id, words) in [(ID, "   "), ("short", "hello"), ("bad id\r\nx: y", "hello"), (ID, &"x".repeat(8001))] {
        assert_eq!(c.send("a1", id, words), Err(Stop::Bad));
    }
    assert_eq!(c.check("a1", "d:1"), Err(Stop::Bad)); // this program did not send it
    assert!(f.seen.lock().unwrap().is_empty());
    c.send("a1", ID, "hello").unwrap();
    assert_eq!(c.check("a2", "d:1"), Err(Stop::Bad));
}
