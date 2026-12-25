//! The folder through which an agent on this computer may change the map, only while the user has this switched on.
//! Plain files with fixed names. Nothing in the folder is ever run, and the page checks every map before it is used.
use crate::store;
use base64::Engine;
use serde_json::{json, Value};
use std::{
    fs,
    path::{Path, PathBuf},
    time::{Duration, SystemTime, UNIX_EPOCH},
};

const GUIDE: &str = include_str!("agent_guide.md");
const EDIT_MAX: u64 = 1 << 20;
const KEEP: usize = 20;

fn write(p: &Path, bytes: &[u8]) -> Result<(), String> {
    let tmp = p.with_extension("tmp");
    fs::write(&tmp, bytes).and_then(|_| fs::rename(&tmp, p)).map_err(|e| e.to_string())
}

fn pretty(v: &Value) -> Vec<u8> {
    serde_json::to_string_pretty(v).unwrap_or_default().into_bytes()
}

fn backups(dir: &Path) -> Vec<PathBuf> {
    let mut l: Vec<PathBuf> = fs::read_dir(dir.join("backups")).into_iter().flatten().flatten().map(|e| e.path())
        .filter(|p| p.extension().is_some_and(|x| x == "json")).collect();
    l.sort();
    l
}

/// What waits in the folder. A file that changed a moment ago may still be half written, so it waits for the next look.
pub fn peek(dir: &Path, settle: Duration) -> Value {
    let mut out = json!({"on": true, "folder": dir.display().to_string(), "undo": !backups(dir).is_empty()});
    let p = dir.join("edit.json");
    let Ok(m) = fs::symlink_metadata(&p) else { return out };
    if !m.is_file() || m.modified().ok().and_then(|t| t.elapsed().ok()).is_some_and(|age| age < settle) {
        return out;
    }
    if m.len() > EDIT_MAX {
        out["tooBig"] = true.into();
    } else {
        // not text: the page gets an empty text and refuses it
        out["edit"] = fs::read_to_string(&p).unwrap_or_default().into();
    }
    out
}

/// The requests of the page. `do`: state, backup, done, undo.
pub fn change(dir: &Path, b: &Value) -> Result<Value, String> {
    fs::create_dir_all(dir.join("backups")).map_err(|e| e.to_string())?;
    match b["do"].as_str().unwrap_or("") {
        "state" => {
            write(&dir.join("GUIDE.md"), GUIDE.as_bytes())?;
            for key in ["current", "catalog"] {
                if !b[key].is_null() {
                    write(&dir.join(format!("{key}.json")), &pretty(&b[key]))?;
                }
            }
            if let Some(data) = b["picture"].as_str().and_then(|s| s.strip_prefix("data:image/png;base64,")) {
                let png = base64::engine::general_purpose::STANDARD.decode(data).map_err(|_| "bad-picture")?;
                write(&dir.join("preview.png"), &png)?;
            }
        }
        "backup" => {
            let id = b["id"].as_str().filter(|i| store::is_id(i)).ok_or("bad-id")?;
            let now = SystemTime::now().duration_since(UNIX_EPOCH).map_err(|e| e.to_string())?.as_millis();
            write(&dir.join("backups").join(format!("{now:020}.json")), &pretty(&json!({"id": id, "map": b["map"]})))?;
            let l = backups(dir);
            for old in l.iter().take(l.len().saturating_sub(KEEP)) {
                let _ = fs::remove_file(old);
            }
        }
        "done" => {
            let ok = b["ok"] == true;
            let edit = dir.join("edit.json");
            if edit.exists() {
                let to = dir.join(if ok { "last-edit.json" } else { "rejected.json" });
                fs::rename(&edit, to).map_err(|e| e.to_string())?;
            }
            let message: String = b["message"].as_str().unwrap_or("").chars().take(400).collect();
            let at = SystemTime::now().duration_since(UNIX_EPOCH).map_err(|e| e.to_string())?.as_secs();
            write(&dir.join("result.json"), &pretty(&json!({"ok": ok, "message": message, "time": at})))?;
        }
        "undo" => {
            let Some(last) = backups(dir).pop() else { return Ok(json!({"none": true})) };
            let v = store::read_json(&last)?;
            fs::remove_file(last).map_err(|e| e.to_string())?;
            return Ok(v);
        }
        _ => return Err("unknown".into()),
    }
    Ok(json!({"ok": true}))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn edit_backup_undo() {
        let dir = std::env::temp_dir().join(format!("diorama-agent-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        change(&dir, &json!({"do": "state", "current": {"a": 1}, "picture": "data:image/png;base64,iVBORw0KGgo="})).unwrap();
        assert!(dir.join("GUIDE.md").is_file() && dir.join("current.json").is_file() && dir.join("preview.png").is_file());
        assert_eq!(peek(&dir, Duration::ZERO)["undo"], false);
        fs::write(dir.join("edit.json"), "{broken").unwrap();
        assert!(peek(&dir, Duration::from_secs(60))["edit"].is_null(), "a fresh file waits");
        assert_eq!(peek(&dir, Duration::ZERO)["edit"], "{broken");
        change(&dir, &json!({"do": "done", "ok": false, "message": "not JSON"})).unwrap();
        assert!(dir.join("rejected.json").is_file() && !dir.join("edit.json").exists());
        assert!(change(&dir, &json!({"do": "backup", "id": "../x", "map": {}})).is_err());
        for n in 0..25 {
            change(&dir, &json!({"do": "backup", "id": "tower", "map": {"n": n}})).unwrap();
            std::thread::sleep(Duration::from_millis(2));
        }
        assert_eq!(backups(&dir).len(), KEEP);
        assert_eq!(change(&dir, &json!({"do": "undo"})).unwrap()["map"]["n"], 24);
        assert_eq!(change(&dir, &json!({"do": "undo"})).unwrap()["map"]["n"], 23);
        fs::write(dir.join("edit.json"), vec![b' '; (EDIT_MAX + 1) as usize]).unwrap();
        assert_eq!(peek(&dir, Duration::ZERO)["tooBig"], true);
        let _ = fs::remove_dir_all(&dir);
    }
}
