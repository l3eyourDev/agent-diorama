//! The window and the small set of read and save requests that the page may make.
//! The page talks to this program only through the `office` address inside its own window: there is no network port.
//! Two connections can be opened, and only when the user asks: `chat.rs` to OpenBot on this computer, when messages are allowed,
//! and `player.rs` to YouTube, when the user presses play on a link of their own.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod notify;
mod player;

use agent_diorama::{
    agentmap,
    chat::{self, Chat, Stop},
    data::{self, View},
    menu,
    store::{self, Store},
    tube,
};
use base64::Engine;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    borrow::Cow,
    fs,
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, Ordering},
        Mutex,
    },
};
use tauri::{
    http::{Request, Response},
    Manager, WebviewUrl, WebviewWindowBuilder,
};

/// Switches that keep the browser part of Windows quiet: the page cannot look up any host, few background services.
/// The WebView2 runtime itself still opens one connection to Microsoft after start. No switch we tried stops it.
const BROWSER_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection,OptimizationHints,MediaRouter,Translate \
 --host-resolver-rules=\"MAP * ~NOTFOUND\" --disable-background-networking --disable-component-update --disable-domain-reliability --disable-sync --no-pings --no-first-run";

struct Office {
    root: PathBuf,
    store: Store,
    write: Mutex<()>,
    chat: Chat,
}

type Reply = Response<Cow<'static, [u8]>>;

fn reply(code: u16, kind: &str, body: Vec<u8>) -> Reply {
    Response::builder().status(code).header("Content-Type", kind).header("Cache-Control", "no-store").header("X-Content-Type-Options", "nosniff")
        .body(Cow::Owned(body)).unwrap()
}

fn answer(v: Value) -> Reply {
    reply(200, "application/json", v.to_string().into_bytes())
}

fn fail(why: impl Into<String>) -> Reply {
    reply(400, "application/json", json!({"error": why.into()}).to_string().into_bytes())
}

fn kind_of(p: &str) -> Option<&'static str> {
    Some(match p.rsplit_once('.')?.1.to_ascii_lowercase().as_str() {
        "js" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" => "application/json",
        "gltf" => "model/gltf+json",
        "glb" => "model/gltf-binary",
        "bin" | "hdr" => "application/octet-stream",
        "webp" => "image/webp",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "svg" => "image/svg+xml",
        "mp3" => "audio/mpeg",
        "ogg" => "audio/ogg",
        "wav" => "audio/wav",
        "m4a" => "audio/mp4",
        "flac" => "audio/flac",
        _ => return None,
    })
}

fn decode(s: &str) -> Option<String> {
    let b = s.as_bytes();
    let (mut out, mut i) = (vec![], 0);
    while i < b.len() {
        if b[i] == b'%' {
            out.push(u8::from_str_radix(s.get(i + 1..i + 3)?, 16).ok()?);
            i += 3;
        } else {
            out.push(b[i]);
            i += 1;
        }
    }
    String::from_utf8(out).ok()
}

/// One value from the part of an address after the question mark.
fn part(query: &str, key: &str) -> String {
    query.split('&').filter_map(|p| p.split_once('=')).find(|p| p.0 == key).and_then(|p| decode(p.1)).unwrap_or_default()
}

fn read(r: data::Res<Value>) -> Reply {
    r.map_or_else(|p| reply(503, "application/json", p.json().to_string().into_bytes()), answer)
}

/// A file below `root`, or nothing. Every part must be a plain name, and the real place must still be below `root`.
fn inside(root: &Path, path: &str) -> Option<PathBuf> {
    if path.is_empty() || path.split('/').any(|p| p.is_empty() || p.starts_with('.') || p.ends_with(['.', ' ']) || p.contains(['\\', ':', '\0'])) {
        return None;
    }
    let p = fs::canonicalize(root.join(path)).ok()?;
    (p.is_file() && p.starts_with(fs::canonicalize(root).ok()?)).then_some(p)
}

impl Office {
    fn view(&self) -> View {
        let mut v = View { text: self.store.get("settings.json")["showText"] == true, ..View::default() };
        for (id, p) in self.store.get("people.json").as_object().into_iter().flatten() {
            match p["vis"].as_str() {
                Some("private") => v.private.insert(id.clone()),
                Some("hidden") => v.hidden.insert(id.clone()),
                _ => false,
            };
        }
        v
    }

    /// The path the user chose, else the usual place.
    fn db(&self) -> Option<PathBuf> {
        match self.store.get("settings.json")["dbPath"].as_str().filter(|p| !p.is_empty()) {
            Some(p) => Some(p.into()),
            None => data::find_db(),
        }
    }

    fn status(&self) -> Value {
        let Some(db) = self.db() else { return json!({"source": {"state": "missing"}}) };
        let mut out = match data::snapshot(&db, &self.view()) {
            Ok(mut s) => { s["source"] = json!({"state": "ok"}); s }
            Err(p) => json!({"source": p.json()}),
        };
        out["source"]["path"] = db.display().to_string().into();
        out
    }

    fn page(&self) -> Reply {
        let Ok(html) = fs::read_to_string(self.root.join("index.html")) else { return reply(500, "text/plain", b"index.html is missing".to_vec()) };
        let html = html.replace("\r\n", "\n");
        // the import map is the only script inside the page: allow exactly this text
        let map = html.split_once("<script type=\"importmap\">").and_then(|x| x.1.split_once("</script>")).map_or("", |x| x.0);
        let hash = base64::engine::general_purpose::STANDARD.encode(Sha256::digest(map.as_bytes()));
        let csp = format!("default-src 'none'; script-src 'self' 'sha256-{hash}'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self' blob: data:; media-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
        let mut r = reply(200, "text/html; charset=utf-8", html.into_bytes());
        r.headers_mut().insert("Content-Security-Policy", csp.parse().unwrap());
        r
    }

    fn handle(&self, app: &tauri::AppHandle, req: Request<Vec<u8>>) -> Reply {
        let Some(path) = decode(req.uri().path()) else { return reply(404, "text/plain", vec![]) };
        let path = path.trim_start_matches('/');
        let post = req.method() == "POST";
        if let Some(call) = path.strip_prefix("api/") {
            if !post {
                return match call {
                    "status" => answer(self.status()),
                    "config" => answer(self.config()),
                    "music" => answer(self.music()),
                    "agent" => answer(match self.agent_dir() { Some(d) => agentmap::peek(&d, std::time::Duration::from_millis(1200)), None => json!({"on": false}) }),
                    "lines" => self.lines(req.uri().query().unwrap_or("")),
                    "usage" | "activity" | "routines" | "skills" | "library" | "talk" => self.menu(call, req.uri().query().unwrap_or("")),
                    _ => reply(404, "text/plain", vec![]),
                };
            }
            let Ok(body) = serde_json::from_slice::<Value>(req.body()) else { return fail("not-json") };
            return match call {
                "chat" => answer(self.talk(&body).unwrap_or_else(|s| s.json())),
                "reveal" => self.reveal(body["id"].as_str().unwrap_or("")).map_or_else(fail, answer),
                _ => self.change(app, call, body).map_or_else(fail, answer),
            };
        }
        if path.is_empty() || path == "index.html" {
            return self.page();
        }
        if let Some(name) = path.strip_prefix("music/") {
            // a sound file directly in the folder that the user chose, nothing below it and nothing else
            let file = self.music_dir().filter(|_| !name.contains('/')).and_then(|d| inside(&d, name)).and_then(|f| fs::read(f).ok());
            return match (file, kind_of(name).filter(|k| k.starts_with("audio/"))) {
                (Some(b), Some(k)) => reply(200, k, b),
                _ => reply(404, "text/plain", vec![]),
            };
        }
        let file = match path.strip_prefix("packs/") {
            // only a model that a checked manifest names
            Some(p) => p.split_once('/').filter(|(id, f)| store::is_id(id) && store::is_file(f) && f.to_ascii_lowercase().ends_with(".glb"))
                .and_then(|_| inside(&self.store.dir.join("packs"), p)),
            None if ["web/", "vendor/", "assets/", "assets-s/"].iter().any(|d| path.starts_with(d)) => inside(&self.root, path),
            None => None,
        };
        match (file.and_then(|f| fs::read(f).ok()), kind_of(path)) {
            (Some(b), Some(k)) => reply(200, k, b),
            _ => reply(404, "text/plain", vec![]),
        }
    }

    /// The folder for agent edits, only while the user has this switched on.
    fn agent_dir(&self) -> Option<PathBuf> {
        (self.store.get("settings.json")["agentMaps"] == true).then(|| self.store.dir.join("agent-maps"))
    }

    fn music_dir(&self) -> Option<PathBuf> {
        self.store.get("settings.json")["musicDir"].as_str().filter(|p| !p.is_empty()).map(PathBuf::from)
    }

    /// The names of the user's own songs. The page gets no path of the folder's files, only their names.
    fn music(&self) -> Value {
        let Some(dir) = self.music_dir() else { return json!({"own": false, "files": []}) };
        let mut names: Vec<String> = fs::read_dir(&dir).into_iter().flatten().flatten().filter_map(|e| e.file_name().into_string().ok())
            .filter(|n| kind_of(n).is_some_and(|k| k.starts_with("audio/")) && inside(&dir, n).is_some()).take(500).collect();
        names.sort_by_key(|n| n.to_lowercase());
        json!({"own": true, "files": names})
    }

    fn lines(&self, query: &str) -> Reply {
        let Some(db) = self.db() else { return fail("missing") };
        read(data::lines(&db, &self.view(), &part(query, "agent"), &part(query, "before")))
    }

    fn menu(&self, what: &str, query: &str) -> Reply {
        let Some(db) = self.db() else { return fail("missing") };
        read(menu::read(&db, &self.view(), what, &part(query, "agent")))
    }

    /// A message to an agent. `do`: ready, send, check. The switch in the settings is checked here too, not only in the page.
    fn talk(&self, b: &Value) -> Result<Value, Stop> {
        let s = |k: &str| b[k].as_str().unwrap_or("");
        let set = self.store.get("settings.json");
        if set["chat"] != true || set["demo"] == true {
            return Ok(json!({"state": "switch"}));
        }
        let agent = s("agent");
        if !self.db().is_some_and(|db| menu::open_to(&db, &self.view(), agent)) {
            return Err(Stop::Bad);
        }
        match s("do") {
            "ready" => self.chat.ready(agent).map(|_| json!({"state": "ready"})),
            "send" => self.chat.send(agent, s("id"), s("text")),
            "check" => self.chat.check(agent, s("delivery")),
            _ => Err(Stop::Bad),
        }
    }

    /// Shows a file of an agent in its folder. The file itself is never opened or started.
    fn reveal(&self, id: &str) -> Result<Value, String> {
        let p = self.db().and_then(|db| menu::place(&db, &self.view(), id)).ok_or("gone")?;
        #[cfg(windows)]
        let done = {
            use std::os::windows::process::CommandExt;
            std::process::Command::new("explorer").raw_arg(format!("/select,\"{}\"", p.display())).spawn()
        };
        #[cfg(target_os = "macos")]
        let done = std::process::Command::new("open").arg("-R").arg(&p).spawn();
        #[cfg(not(any(windows, target_os = "macos")))]
        let done = std::process::Command::new("xdg-open").arg(p.parent().unwrap_or(&p)).spawn();
        done.map(|_| json!({"ok": true})).map_err(|e| e.to_string())
    }

    fn config(&self) -> Value {
        json!({"settings": self.store.get("settings.json"), "people": self.store.get("people.json"), "places": self.store.all("places"),
            "maps": self.store.all("maps"), "packs": self.store.packs(), "version": env!("CARGO_PKG_VERSION")})
    }

    fn change(&self, app: &tauri::AppHandle, call: &str, body: Value) -> Result<Value, String> {
        if call == "tube" {
            // the switch in the settings is the user's yes to a connection with YouTube
            if body["do"] == "open" && self.store.get("settings.json")["tubeOn"] != true {
                return Err("tube-off".into());
            }
            return player::call(app, &body);
        }
        let _one = if call == "pick" { None } else { Some(self.write.lock().unwrap_or_else(|e| e.into_inner())) };
        let ok = json!({"ok": true});
        let (what, id) = call.split_once('/').unwrap_or((call, ""));
        if !id.is_empty() && !store::is_id(id) {
            return Err("bad-id".into());
        }
        match (what, id) {
            ("settings", "") => {
                let mut new = body;
                let old = self.store.get("settings.json");
                let new = new.as_object_mut().ok_or("not-json")?;
                // the page can go back to the automatic place, but a new place comes only from the file window
                for key in ["dbPath", "musicDir"] {
                    let auto = new.remove(key).is_some_and(|v| v == "auto");
                    if let Some(p) = old[key].as_str().filter(|_| !auto) {
                        new.insert(key.into(), p.into());
                    }
                }
                self.store.put("settings.json", &json!(new))?;
            }
            ("agent", "") => return agentmap::change(&self.agent_dir().ok_or("agent-off")?, &body),
            ("people", "") if body.is_object() => self.store.put("people.json", &body)?,
            ("places" | "maps", id) if !id.is_empty() && body.is_object() => self.store.put(&format!("{what}/{id}.json"), &body)?,
            ("places" | "maps", id) if !id.is_empty() && body.is_null() => self.store.remove(what, id)?,
            ("packs", id) if !id.is_empty() && body.is_null() => self.store.uninstall(id)?,
            ("folder", "") => {
                let dir = match body["what"].as_str() { Some("packs") => self.store.dir.join("packs"), Some("agent") => self.agent_dir().ok_or("agent-off")?, _ => self.store.dir.clone() };
                let tool = if cfg!(windows) { "explorer" } else if cfg!(target_os = "macos") { "open" } else { "xdg-open" };
                std::process::Command::new(tool).arg(dir).spawn().map_err(|e| e.to_string())?;
            }
            ("full", "") => {
                let w = app.get_webview_window("main").ok_or("no-window")?;
                w.set_fullscreen(body["on"] == true).map_err(|e| e.to_string())?;
            }
            ("link", "") => return tube::read(body["link"].as_str().unwrap_or("")).map_err(String::from),
            // two fixed pages, in the user's own browser
            ("web", "") => player::outside(match body["what"].as_str() {
                Some("terms") => "https://www.youtube.com/t/terms",
                Some("privacy") => "https://policies.google.com/privacy",
                _ => return Err("unknown".into()),
            }),
            ("notify", "") => return Ok(json!({"shown": notify::test(app, &self.store.get("settings.json"))?})),
            ("pick", "") => return self.pick(app, &body),
            _ => return Err("unknown".into()),
        }
        Ok(ok)
    }

    /// Windows' own file window. The page never sees or sends a path of its own.
    fn pick(&self, app: &tauri::AppHandle, body: &Value) -> Result<Value, String> {
        let title = body["title"].as_str().unwrap_or("Agent Diorama");
        let mut d = rfd::FileDialog::new().set_title(title);
        if let Some(w) = app.get_webview_window("main") {
            d = d.set_parent(&w);
        }
        let none = json!({"cancel": true});
        match body["kind"].as_str().unwrap_or("") {
            "db" => {
                let Some(p) = d.add_filter("openbot.db", &["db"]).pick_file() else { return Ok(none) };
                data::open(&p).map_err(|e| e.json()["state"].as_str().unwrap_or("error").to_string())?;
                let mut s = self.store.get("settings.json");
                s["dbPath"] = p.display().to_string().into();
                s["demo"] = false.into();
                self.store.put("settings.json", &s)?;
                Ok(json!({"ok": true}))
            }
            "music" => {
                let Some(p) = d.pick_folder() else { return Ok(none) };
                let _one = self.write.lock().unwrap_or_else(|e| e.into_inner());
                let mut s = self.store.get("settings.json");
                s["musicDir"] = p.display().to_string().into();
                self.store.put("settings.json", &s)?;
                Ok(json!({"ok": true}))
            }
            "open" => {
                let Some(p) = d.add_filter("JSON", &["json"]).pick_file() else { return Ok(none) };
                Ok(json!({"data": store::read_json(&p)?}))
            }
            "save" => {
                let name: String = body["name"].as_str().unwrap_or("map").chars().map(|c| if c.is_alphanumeric() || "-_ .".contains(c) { c } else { '-' }).take(60).collect();
                let Some(p) = d.add_filter("JSON", &["json"]).set_file_name(format!("{name}.json")).save_file() else { return Ok(none) };
                fs::write(p, serde_json::to_string_pretty(&body["data"]).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
                Ok(json!({"ok": true}))
            }
            "pack" => {
                let Some(p) = d.add_filter("ZIP", &["zip"]).pick_file() else { return Ok(none) };
                let _one = self.write.lock().unwrap_or_else(|e| e.into_inner());
                Ok(json!({"pack": self.store.install(&p)?}))
            }
            _ => Err("unknown".into()),
        }
    }
}

fn root(app: &tauri::App) -> PathBuf {
    if cfg!(feature = "devroot") {
        return Path::new(env!("CARGO_MANIFEST_DIR")).join("../app");
    }
    app.path().resource_dir().map(|d| d.join("app")).unwrap_or_default()
}

/// SmartScreen asks a Microsoft server about each page. This window shows only files of this program, so the question is not needed.
#[cfg(windows)]
fn quiet(c: &webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2Controller) {
    use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2Settings8;
    use windows_core::Interface;
    let done = unsafe { c.CoreWebView2().and_then(|w| w.Settings()).and_then(|s| s.cast::<ICoreWebView2Settings8>()).and_then(|s| s.SetIsReputationCheckingRequired(false)) };
    if let Err(e) = done {
        eprintln!("SmartScreen setting: {e}");
    }
}

fn main() {
    tauri::Builder::default()
        // must stay the first plugin: a second start ends here and only brings the open window to the front
        .plugin(tauri_plugin_single_instance::init(|app, _, _| notify::front(app)))
        .register_asynchronous_uri_scheme_protocol("office", |ctx, req, out| {
            let app = ctx.app_handle().clone();
            tauri::async_runtime::spawn_blocking(move || out.respond(app.state::<Office>().handle(&app, req)));
        })
        .setup(|app| {
            let dir = app.path().app_config_dir()?;
            app.manage(Office { root: root(app), store: Store::new(dir), write: Mutex::new(()), chat: Chat::new(chat::find_dir()) });
            let url: tauri::Url = "office://localhost/".parse()?;
            let _window = WebviewWindowBuilder::new(app, "main", WebviewUrl::CustomProtocol(url))
                .title("Agent Diorama")
                .inner_size(1360.0, 860.0)
                .min_inner_size(760.0, 520.0)
                .center()
                .additional_browser_args(BROWSER_ARGS)
                .on_navigation(|u| u.scheme() == "office" || u.host_str() == Some("office.localhost"))
                .on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny)
                .on_download(|_, _| false)
                // a new or reloaded page knows of no player, so none may go on
                .on_page_load(|w, _| player::stop(w.app_handle()))
                .build()?;
            #[cfg(windows)]
            _window.with_webview(|v| quiet(&v.controller()))?;
            // WebView2 does not always tell the page that its window is minimised. The page must stop drawing then.
            let (w, was) = (_window.clone(), AtomicBool::new(false));
            _window.on_window_event(move |e| {
                if let tauri::WindowEvent::Resized(_) = e {
                    let now = w.is_minimized().unwrap_or(false);
                    if now {
                        player::stop(w.app_handle());
                    }
                    if was.swap(now, Ordering::Relaxed) != now {
                        let _ = w.eval(format!("window.diorama?.small?.({now})"));
                    }
                }
            });
            notify::start(app.handle().clone());
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Agent Diorama could not start");
}
