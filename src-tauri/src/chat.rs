//! Sends the user's own message to an agent through OpenBot's "Local scripts" and reads the answer.
//! This is the only part of the program that opens a connection: it talks to OpenBot on this computer (127.0.0.1) and to nothing else.
//! It writes nothing to disk. The key that OpenBot made is read for each request and never reaches the page, a text or a log.
use crate::text;
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    io::{ErrorKind, Read, Write},
    net::{Ipv4Addr, SocketAddr, TcpStream},
    path::PathBuf,
    sync::Mutex,
    time::{Duration, Instant},
};

const REPLY_MAX: usize = 4 << 20;
pub const TEXT_MAX: usize = 8000; // characters in one message

/// Why there is no answer. The page has a text for each word.
#[derive(Debug, PartialEq)]
pub enum Stop {
    /// OpenBot is closed, or no agent has Local scripts on.
    Off,
    /// OpenBot runs, but this agent does not have Local scripts on.
    Closed,
    /// The agent waits for a person: the user must answer in OpenBot.
    Waits,
    /// OpenBot took the request but did not answer in time: the message may have arrived.
    Unsure,
    /// OpenBot said no, for example because of its limit of messages per hour.
    Refused(String),
    Bad,
}

impl Stop {
    pub fn json(&self) -> Value {
        match self {
            Stop::Off => json!({"state": "off"}),
            Stop::Closed => json!({"state": "closed"}),
            Stop::Waits => json!({"state": "waits"}),
            Stop::Unsure => json!({"state": "unsure"}),
            Stop::Refused(m) => json!({"state": "refused", "message": m}),
            Stop::Bad => json!({"state": "bad"}),
        }
    }
}

struct Sent {
    agent: String,
    at: Instant,
}

pub struct Chat {
    dir: Option<PathBuf>,
    /// Longest wait for one reply of OpenBot, and for the work of the agent.
    pub reply: Duration,
    pub work: Duration,
    sent: Mutex<HashMap<String, Sent>>,
}

struct Door {
    at: SocketAddr,
    key: String,
}

/// Where OpenBot puts the address and the key while it runs.
pub fn find_dir() -> Option<PathBuf> {
    if let Some(d) = std::env::var_os("OPENBOT_AUTOMATION_DIR").filter(|d| !d.is_empty()) {
        return Some(d.into());
    }
    crate::data::roots().into_iter().map(|r| r.join("OpenBot").join("automation")).next()
}

/// Only a plain address on this computer, such as http://127.0.0.1 and a port
fn local(url: &str) -> Option<SocketAddr> {
    let port = url.trim().strip_prefix("http://127.0.0.1:")?;
    let port = port.strip_suffix('/').unwrap_or(port);
    if port.is_empty() || !port.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    Some((Ipv4Addr::LOCALHOST, port.parse::<u16>().ok().filter(|p| *p > 0)?).into())
}

fn encode(s: &str) -> String {
    s.bytes().map(|b| if b.is_ascii_alphanumeric() || b"-_.~".contains(&b) { (b as char).to_string() } else { format!("%{b:02X}") }).collect()
}

/// The body when the reply is complete, else nothing.
fn body(head: &str, rest: &[u8], ended: bool) -> Option<Vec<u8>> {
    let get = |k: &str| head.lines().skip(1).filter_map(|l| l.split_once(':')).find(|(n, _)| n.trim().eq_ignore_ascii_case(k)).map(|(_, v)| v.trim().to_ascii_lowercase());
    if get("transfer-encoding").is_some_and(|v| v.contains("chunked")) {
        let (mut out, mut at) = (vec![], 0);
        loop {
            let end = at + rest.get(at..)?.windows(2).position(|w| w == b"\r\n")?;
            let size = std::str::from_utf8(&rest[at..end]).ok()?.split(';').next()?.trim();
            let size = usize::from_str_radix(size, 16).ok().filter(|s| *s <= REPLY_MAX)?;
            if size == 0 {
                return Some(out);
            }
            out.extend_from_slice(rest.get(end + 2..end + 2 + size)?);
            at = end + 2 + size + 2;
        }
    }
    match get("content-length").and_then(|v| v.parse::<usize>().ok()) {
        Some(n) => rest.get(..n).map(<[u8]>::to_vec),
        None => ended.then(|| rest.to_vec()),
    }
}

/// One request, no redirects, no proxy.
fn ask(door: &Door, wait: Duration, method: &str, path: &str, send: Option<&Value>) -> Result<(u16, Value), Stop> {
    let end = Instant::now() + wait;
    let left = || end.checked_duration_since(Instant::now()).filter(|d| !d.is_zero()).ok_or(Stop::Unsure);
    let mut s = TcpStream::connect_timeout(&door.at, wait.min(Duration::from_secs(5))).map_err(|_| Stop::Off)?;
    let data = send.map(|v| v.to_string()).unwrap_or_default();
    let kind = if send.is_some() { "Content-Type: application/json\r\n" } else { "" };
    let ask = format!("{method} {path} HTTP/1.1\r\nHost: {}\r\nAuthorization: Bearer {}\r\nAccept: application/json\r\n{kind}Content-Length: {}\r\nConnection: close\r\n\r\n{data}", door.at, door.key, data.len());
    s.set_write_timeout(Some(left()?)).map_err(|_| Stop::Off)?;
    s.write_all(ask.as_bytes()).map_err(|_| Stop::Unsure)?;
    let (mut got, mut part) = (vec![], [0u8; 16384]);
    loop {
        s.set_read_timeout(Some(left()?)).map_err(|_| Stop::Unsure)?;
        let n = match s.read(&mut part) {
            Ok(n) => n,
            Err(e) if e.kind() == ErrorKind::Interrupted => continue,
            Err(_) => return Err(Stop::Unsure),
        };
        got.extend_from_slice(&part[..n]);
        if got.len() > REPLY_MAX {
            return Err(Stop::Unsure);
        }
        if let Some(i) = got.windows(4).position(|w| w == b"\r\n\r\n") {
            let head = String::from_utf8_lossy(&got[..i]);
            if let Some(b) = body(&head, &got[i + 4..], n == 0) {
                let code = head.split_whitespace().nth(1).and_then(|c| c.parse().ok()).ok_or(Stop::Unsure)?;
                return Ok((code, serde_json::from_slice(&b).unwrap_or(Value::Null)));
            }
        }
        if n == 0 {
            return Err(Stop::Unsure);
        }
    }
}

impl Chat {
    pub fn new(dir: Option<PathBuf>) -> Self {
        Self { dir, reply: Duration::from_secs(30), work: Duration::from_secs(600), sent: Mutex::default() }
    }

    fn door(&self) -> Result<Door, Stop> {
        let dir = self.dir.as_ref().ok_or(Stop::Off)?;
        let read = |f: &str| std::fs::read_to_string(dir.join(f)).map(|s| s.trim().to_string()).map_err(|_| Stop::Off);
        let (at, key) = (local(&read("url")?).ok_or(Stop::Off)?, read("token")?);
        if key.is_empty() || !key.bytes().all(|b| b.is_ascii_graphic()) {
            return Err(Stop::Off);
        }
        Ok(Door { at, key })
    }

    fn call(&self, method: &str, path: &str, send: Option<&Value>) -> Result<Value, Stop> {
        let door = self.door()?;
        let (mut code, mut v) = ask(&door, self.reply, method, path, send)?;
        if code == 401 {
            // OpenBot makes a new key when it starts: read it once more
            let new = self.door()?;
            if new.key == door.key && new.at == door.at {
                return Err(Stop::Off);
            }
            let key = new.key.clone();
            (code, v) = ask(&new, self.reply, method, path, send)?;
            v = hide(v, &key);
        }
        match code {
            200..=299 => Ok(hide(v, &door.key)),
            401 => Err(Stop::Off),
            403 => Err(Stop::Closed),
            _ => Err(Stop::Refused(text::clean(hide(v, &door.key)["error"].as_str().unwrap_or("")))),
        }
    }

    fn waits(&self, agent: &str) -> Result<bool, Stop> {
        let p = self.call("GET", &format!("/v1/agents/{}/pending", encode(agent)), None)?;
        let some = |k: &str| p[k].as_array().is_some_and(|a| !a.is_empty());
        Ok(some("approvals") || some("browserTakeovers") || p["prompts"].as_array().into_iter().flatten().any(|q| q["detached"] != true))
    }

    /// Can the user write to this agent now?
    pub fn ready(&self, agent: &str) -> Result<(), Stop> {
        let list = self.call("GET", "/v1/agents", None).map_err(quiet)?;
        if !list.as_array().into_iter().flatten().any(|a| a["id"] == agent) {
            return Err(Stop::Closed);
        }
        if self.waits(agent).map_err(quiet)? { Err(Stop::Waits) } else { Ok(()) }
    }

    /// Sends one message. The same `id` never makes a second message, so a repeat after `Unsure` is safe.
    pub fn send(&self, agent: &str, id: &str, words: &str) -> Result<Value, Stop> {
        let words = words.trim();
        let good = (8..=64).contains(&id.len()) && id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-');
        if !good || words.is_empty() || words.chars().count() > TEXT_MAX {
            return Err(Stop::Bad);
        }
        self.ready(agent)?;
        let v = self.call("POST", &format!("/v1/agents/{}/messages", encode(agent)), Some(&json!({"clientMessageId": id, "text": words})))?;
        let d = v["deliveries"].as_array().into_iter().flatten().find(|d| d["recipientAgentId"] == agent).and_then(|d| d["id"].as_str()).ok_or(Stop::Unsure)?;
        let mut sent = self.sent.lock().unwrap_or_else(|e| e.into_inner());
        sent.retain(|_, s| s.at.elapsed() < Duration::from_secs(86_400));
        sent.entry(d.into()).or_insert(Sent { agent: agent.into(), at: Instant::now() });
        Ok(json!({"state": "sent", "delivery": d}))
    }

    /// How a message is doing. Only for messages that this program sent since it started.
    pub fn check(&self, agent: &str, delivery: &str) -> Result<Value, Stop> {
        let at = self.sent.lock().unwrap_or_else(|e| e.into_inner()).get(delivery).filter(|s| s.agent == agent).map(|s| s.at).ok_or(Stop::Bad)?;
        let v = self.call("GET", &format!("/v1/agents/{}/deliveries/{}", encode(agent), encode(delivery)), None).map_err(quiet)?;
        let status = v["status"].as_str().unwrap_or("");
        Ok(match status {
            "completed" => json!({"state": "completed", "answer": text::long(v["answer"].as_str().unwrap_or(""))}),
            "failed" | "cancelled" | "interrupted" => json!({"state": status, "message": text::clean(v["error"].as_str().unwrap_or(""))}),
            _ if self.waits(agent).map_err(quiet)? => json!({"state": "waits"}),
            _ if at.elapsed() >= self.work => json!({"state": "late"}),
            "queued" => json!({"state": "queued"}),
            _ => json!({"state": "running"}),
        })
    }
}

/// For a question that changes nothing, "no reply" only means that OpenBot cannot be reached.
fn quiet(s: Stop) -> Stop {
    if s == Stop::Unsure { Stop::Off } else { s }
}

/// The key must not come back in any text, also when OpenBot itself repeats it.
fn hide(v: Value, key: &str) -> Value {
    match v {
        Value::String(s) if s.contains(key) => s.replace(key, "•••").into(),
        Value::Array(a) => a.into_iter().map(|x| hide(x, key)).collect(),
        Value::Object(o) => o.into_iter().map(|(k, x)| (k, hide(x, key))).collect(),
        v => v,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_this_computer() {
        let at = |tail: &str| local(&format!("http://127.0.0.1{tail}"));
        assert!(at(":4567").is_some() && at(":4567/\n").is_some());
        for bad in ["", ":0", ":99999", ":80@example.com", ".example.com:80", ":4567/other"] {
            assert!(at(bad).is_none(), "{bad}");
        }
        for bad in [concat!("https://127.0.0.1", ":4567"), concat!("http://localhost", ":4567"), "http://10.0.0.2:4567", "http://0.0.0.0:4567", ""] {
            assert!(local(bad).is_none(), "{bad}");
        }
    }

    #[test]
    fn bodies() {
        assert_eq!(body("HTTP/1.1 200 OK\r\nContent-Length: 4", b"abcd", false).unwrap(), b"abcd");
        assert!(body("HTTP/1.1 200 OK\r\nContent-Length: 5", b"abcd", true).is_none());
        assert_eq!(body("HTTP/1.1 200 OK\r\ntransfer-encoding: Chunked", b"3\r\nabc\r\n2\r\nde\r\n0\r\n\r\n", false).unwrap(), b"abcde");
        assert!(body("HTTP/1.1 200 OK\r\ntransfer-encoding: chunked", b"3\r\nabc\r\n2\r\nd", true).is_none());
        assert!(body("HTTP/1.1 200 OK", b"abcd", false).is_none());
    }
}
