//! Tells the user through Windows when an agent waits for an answer or has a problem.
//! It runs in the program and not in the page, because the page rests while the window is minimised.
//! A message has names and a state only, never a text from a chat.
use crate::Office;
use agent_diorama::{
    attention::{News, Watch},
    data,
};
use serde_json::Value;
use std::{
    path::{Path, PathBuf},
    time::{Duration, Instant, SystemTime},
};
use tauri::{AppHandle, Manager};

const NAMES: usize = 6; // more names are only counted

pub struct Want {
    pub toast: bool,
    pub sound: bool,
    pub thai: bool,
}

pub fn want(s: &Value) -> Want {
    Want { toast: s["notify"] != false, sound: s["notifySound"] != false, thai: s["lang"] == "th" }
}

/// The lines of one message, however many agents it is about.
fn lines(n: &News, thai: bool) -> Vec<String> {
    let list = |l: &[String]| {
        let more = l.len().saturating_sub(NAMES);
        l[..l.len() - more].join(", ") + &if more > 0 { format!(" +{more}") } else { String::new() }
    };
    let (ask, bad) = if thai { ("รอคุณตอบ", "ติดปัญหา") } else { ("Waiting for your answer", "Has a problem") };
    match (n.wait.is_empty(), n.trouble.is_empty()) {
        (true, true) => vec![],
        (false, true) => vec![ask.into(), list(&n.wait)],
        (true, false) => vec![bad.into(), list(&n.trouble)],
        _ => vec![format!("{ask}: {}", list(&n.wait)), format!("{bad}: {}", list(&n.trouble))],
    }
}

pub fn front(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

/// Shows one message. The answer is false when Windows is set to show none from this app.
#[cfg(windows)]
pub fn show(app: &AppHandle, text: &[String], w: &Want) -> windows::core::Result<bool> {
    use std::sync::Mutex;
    use windows::{
        core::{w, HSTRING},
        Data::Xml::Dom::XmlDocument,
        Foundation::TypedEventHandler,
        Win32::Media::Audio::{PlaySoundW, SND_ALIAS, SND_ASYNC},
        UI::Notifications::{NotificationSetting, ToastNotification, ToastNotificationManager},
    };
    static LAST: Mutex<Vec<ToastNotification>> = Mutex::new(vec![]); // a click is only heard while the object lives

    let mut shown = false;
    if w.toast {
        let esc = |s: &str| s.chars().filter(|c| !c.is_control()).collect::<String>().replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;");
        let body: String = text.iter().map(|l| format!("<text>{}</text>", esc(l))).collect();
        let quiet = if w.sound { "" } else { "<audio silent=\"true\"/>" };
        let x = XmlDocument::new()?;
        x.LoadXml(&HSTRING::from(format!("<toast><visual><binding template=\"ToastGeneric\">{body}</binding></visual>{quiet}</toast>")))?;
        let n = ToastNotification::CreateToastNotification(&x)?;
        let a = app.clone();
        n.Activated(&TypedEventHandler::new(move |_, _| {
            let b = a.clone();
            let _ = a.run_on_main_thread(move || front(&b));
            Ok(())
        }))?;
        let out = ToastNotificationManager::CreateToastNotifierWithId(&HSTRING::from(app.config().identifier.as_str()))?;
        shown = out.Setting().map_or(true, |s| s == NotificationSetting::Enabled);
        out.Show(&n)?;
        let mut l = LAST.lock().unwrap_or_else(|e| e.into_inner());
        l.push(n);
        let old = l.len().saturating_sub(20);
        l.drain(..old);
    } else if w.sound {
        shown = unsafe { PlaySoundW(w!("Notification.Default"), None, SND_ALIAS | SND_ASYNC) }.as_bool();
    }
    Ok(shown)
}

#[cfg(not(windows))]
pub fn show(_: &AppHandle, _: &[String], _: &Want) -> Result<bool, String> {
    Err("only on Windows".into())
}

/// The button in the settings.
pub fn test(app: &AppHandle, s: &Value) -> Result<bool, String> {
    let w = want(s);
    let text = if w.thai { ["ทดสอบการแจ้งเตือน", "ข้อความจริงจะมีแค่ชื่อกับสถานะ"] } else { ["Test notification", "A real one has only the name and the state."] };
    show(app, &text.map(String::from), &w).map_err(|e| e.to_string())
}

type Stamp = Vec<Option<(u64, SystemTime)>>;

/// Size and time of the database and of its newest changes: equal means that there is nothing new to read.
fn stamp(db: &Path) -> Stamp {
    ["", "-wal"].iter().map(|end| {
        let mut p = db.as_os_str().to_owned();
        p.push(end);
        let m = std::fs::metadata(p).ok()?;
        Some((m.len(), m.modified().ok()?))
    }).collect()
}

pub fn start(app: AppHandle) {
    let run = move || {
        let clock = Instant::now();
        let (mut watch, mut from, mut seen, mut read): (Watch, Option<PathBuf>, Stamp, Instant) = (Watch::default(), None, vec![], clock);
        loop {
            std::thread::sleep(Duration::from_secs(if watch.open() { 3 } else { 5 }));
            let office = app.state::<Office>();
            let s = office.store.get("settings.json");
            let w = want(&s);
            // nothing to tell: made-up data, or both switches off. Later the first look only learns what is there.
            let db = if s["demo"] == true || !(w.toast || w.sound) { None } else { office.db() };
            if db != from {
                watch.reset();
                seen.clear();
                from = db;
            }
            let Some(db) = &from else { continue };
            let new = stamp(db);
            if new == seen && !watch.open() && read.elapsed() < Duration::from_secs(30) {
                continue;
            }
            let Ok(mut people) = data::people(db) else { continue }; // busy or not there: keep what we know and try again
            (seen, read) = (new, Instant::now());
            let own = office.store.get("people.json");
            for p in people.iter_mut() {
                if let Some(n) = own[&p.id]["name"].as_str().filter(|n| !n.trim().is_empty()) {
                    p.name = n.trim().into();
                }
            }
            let text = lines(&watch.step(clock.elapsed().as_secs_f64(), &people, &office.view().hidden), w.thai);
            if !text.is_empty() {
                if let Err(e) = show(&app, &text, &w) {
                    eprintln!("notification: {e}");
                }
            }
        }
    };
    let _ = std::thread::Builder::new().name("notify".into()).spawn(run);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn one_message_with_names_and_states_only() {
        let v = |n: usize| (1..=n).map(|i| format!("A{i}")).collect::<Vec<_>>();
        let n = |w, t| News { wait: v(w), trouble: v(t) };
        assert!(lines(&n(0, 0), false).is_empty());
        assert_eq!(lines(&n(1, 0), false), ["Waiting for your answer", "A1"]);
        assert_eq!(lines(&n(0, 2), true), ["ติดปัญหา", "A1, A2"]);
        assert_eq!(lines(&n(1, 8), false), ["Waiting for your answer: A1", "Has a problem: A1, A2, A3, A4, A5, A6 +2"]);
    }

    #[test]
    fn both_switches_are_on_at_first() {
        let w = want(&serde_json::json!({}));
        assert!(w.toast && w.sound && !w.thai);
        let w = want(&serde_json::json!({"notify": false, "notifySound": false, "lang": "th"}));
        assert!(!w.toast && !w.sound && w.thai);
    }
}
