//! YouTube's official player, in a browser view of its own that lies in the main window.
//! It is walled off from the rest: its own browser process and data folder, no `office` address, no message channel into this program, no Tauri.
//! The program calls into it; the only way back is the page title, and `tube::news` takes nothing from that but four numbers.
//! No player, no connection: it is made when the user presses play and thrown away when they stop, leave the close view or minimise the window.
use agent_diorama::tube;
use serde_json::{json, Value};
use tauri::{AppHandle, Manager};

/// A press on "Watch on YouTube", on an advertisement or on one of our two links: the user's own browser opens it.
pub fn outside(url: &str) {
    let fine = tauri::Url::parse(url).is_ok_and(|u| u.scheme() == "https" && u.username().is_empty() && u.host_str().is_some_and(|h| h.contains('.')));
    if fine {
        #[cfg(windows)]
        let _ = std::process::Command::new("rundll32").args(["url.dll,FileProtocolHandler", url]).spawn();
        #[cfg(not(windows))]
        let _ = std::process::Command::new(if cfg!(target_os = "macos") { "open" } else { "xdg-open" }).arg(url).spawn();
    }
}

#[cfg(not(windows))]
pub fn call(_: &AppHandle, _: &Value) -> Result<Value, String> {
    Err("tube-windows".into())
}
#[cfg(not(windows))]
pub fn stop(_: &AppHandle) {}

#[cfg(windows)]
pub use here::{call, stop};

#[cfg(windows)]
mod here {
    use super::*;
    use base64::Engine;
    use sha2::{Digest, Sha256};
    use std::{borrow::Cow, cell::RefCell};
    use wry::{dpi::{LogicalPosition, LogicalSize}, http::Response, NewWindowResponse, PermissionResponse, Rect, WebContext, WebView, WebViewBuilder, WebViewBuilderExtWindows};

    /// The address of the player's page. YouTube wants to know which program shows its player: the browser sends this as the `Referer`.
    const HOME: &str = "https://app.agentdiorama.desktop/";
    /// `wry` serves this name for every address that starts with `https://app.agentdiorama.`
    const NAME: &str = "app.agentdiorama";
    const PAGE: &str = include_str!("player.html");

    struct Player { view: WebView, at: [f64; 4], full: bool }
    thread_local!(static PLAYER: RefCell<Option<Player>> = const { RefCell::new(None) });

    fn rect(r: [f64; 4]) -> Rect {
        Rect { position: LogicalPosition::new(r[0], r[1]).into(), size: LogicalSize::new(r[2], r[3]).into() }
    }

    fn window(app: &AppHandle) -> Option<(f64, f64)> {
        let w = app.get_webview_window("main")?;
        if w.is_minimized().unwrap_or(true) || !w.is_visible().unwrap_or(false) {
            return None;
        }
        let s = w.inner_size().ok()?.to_logical::<f64>(w.scale_factor().ok()?);
        Some((s.width, s.height))
    }

    /// Runs on the window's own thread and waits for the answer.
    fn there<T: Send + 'static>(app: &AppHandle, f: impl FnOnce() -> T + Send + 'static) -> Result<T, String> {
        let (tx, rx) = std::sync::mpsc::channel();
        app.run_on_main_thread(move || { let _ = tx.send(f()); }).map_err(|e| e.to_string())?;
        rx.recv_timeout(std::time::Duration::from_secs(20)).map_err(|_| "tube-start".to_string())
    }

    fn page() -> Response<Cow<'static, [u8]>> {
        let js = PAGE.split_once("<script>").and_then(|(_, r)| r.split_once("</script>")).map(|(s, _)| s).unwrap_or("");
        let hash = base64::engine::general_purpose::STANDARD.encode(Sha256::digest(js.as_bytes()));
        Response::builder().header("Content-Type", "text/html; charset=utf-8").header("Cache-Control", "no-store").header("X-Content-Type-Options", "nosniff")
            .header("Referrer-Policy", "strict-origin-when-cross-origin")
            .header("Content-Security-Policy", format!("default-src 'none'; script-src 'sha256-{hash}' https://www.youtube.com/iframe_api https://www.youtube.com/s/player/; \
                frame-src https://www.youtube-nocookie.com/embed/; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"))
            .body(Cow::Borrowed(PAGE.as_bytes())).unwrap()
    }

    fn told(app: &AppHandle, title: &str) {
        let Some(v) = tube::news(title) else { return };
        let app2 = app.clone();
        // after this call: the player is still busy with it
        std::thread::spawn(move || {
            let app = app2.clone();
            let _ = app2.run_on_main_thread(move || {
                PLAYER.with_borrow_mut(|p| {
                    let (Some(p), Some(w)) = (p.as_mut(), window(&app)) else { return };
                    let full = v["f"] == 1;
                    if full != p.full {
                        p.full = full;
                        let _ = p.view.set_bounds(rect(if full { [0.0, 0.0, w.0, w.1] } else { p.at }));
                    }
                });
                if let Some(w) = app.get_webview_window("main") {
                    let _ = w.eval(format!("window.diorama?.tube?.({v})"));
                }
            });
        });
    }

    fn open(app: &AppHandle, at: [f64; 4], start: String) -> Result<(), String> {
        PLAYER.with_borrow_mut(|p| p.take());
        let w = app.get_webview_window("main").ok_or("no-window")?;
        let dir = app.path().app_local_data_dir().map_err(|e| e.to_string())?.join("YouTube");
        let mut own = WebContext::new(Some(dir));
        let (a, b) = (app.clone(), start);
        let view = WebViewBuilder::new_with_web_context(&mut own)
            .with_additional_browser_args(tube::args())
            .with_incognito(true)
            .with_https_scheme(true)
            .with_custom_protocol(NAME.into(), |_, _| page())
            .with_url(format!("{NAME}://desktop/"))
            .with_bounds(rect(at))
            .with_background_color((11, 11, 13, 255))
            .with_focused(false)
            .with_devtools(cfg!(feature = "devroot"))
            .with_default_context_menus(false)
            .with_navigation_handler(|u| u == HOME)
            .with_new_window_req_handler(|u, _| { outside(&u); NewWindowResponse::Deny })
            .with_download_started_handler(|_, _| false)
            .with_permission_handler(|_| PermissionResponse::Deny)
            .with_document_title_changed_handler(move |t| told(&a, &t))
            .with_initialization_script_for_main_only(format!("if (location.href === '{HOME}') addEventListener('DOMContentLoaded', () => {{ {b} }});"), true)
            .build_as_child(&w.as_ref().window()).map_err(|e| e.to_string())?;
        PLAYER.with_borrow_mut(|p| *p = Some(Player { view, at, full: false }));
        Ok(())
    }

    fn run(app: &AppHandle, js: String) -> Result<bool, String> {
        there(app, move || PLAYER.with_borrow(|p| p.as_ref().is_some_and(|p| p.view.evaluate_script(&js).is_ok())))
    }

    pub fn call(app: &AppHandle, body: &Value) -> Result<Value, String> {
        let vol = body["vol"].as_f64().filter(|v| v.is_finite()).map_or(70, |v| (v * 100.0).round().clamp(0.0, 100.0) as i64);
        let mute = body["mute"] == true;
        let on = match body["do"].as_str().unwrap_or("") {
            "open" => {
                let list = tube::clean(&body["list"]);
                if list.is_empty() {
                    return Err("tube-empty".into());
                }
                let i = body["i"].as_u64().unwrap_or(0).min(list.len() as u64 - 1);
                let at = tube::room(&body["at"], window(app).ok_or("tube-hidden")?).ok_or("tube-room")?;
                let (a, start) = (app.clone(), format!("start({}, {i}, {vol}, {mute})", json!(list)));
                there(app, move || open(&a, at, start))??;
                true
            }
            "move" => {
                let at = window(app).and_then(|w| tube::room(&body["at"], w));
                there(app, move || PLAYER.with_borrow_mut(|p| match (p.as_mut(), at) {
                    (Some(q), Some(r)) => { q.at = r; q.full || q.view.set_bounds(rect(r)).is_ok() }
                    // no room for a whole player: it may not go on unseen
                    _ => { p.take(); false }
                }))?
            }
            "next" => run(app, "next(1)".into())?,
            "back" => run(app, "next(-1)".into())?,
            "go" => run(app, "P?.playVideo?.()".into())?,
            "wait" => run(app, "P?.pauseVideo?.()".into())?,
            "vol" => run(app, format!("sound = [{vol}, {mute}]; loud()"))?,
            "stop" => { stop(app); false }
            _ => return Err("unknown".into()),
        };
        Ok(json!({"on": on}))
    }

    /// Ends the player and with it its sound, on any thread.
    pub fn stop(app: &AppHandle) {
        let _ = app.run_on_main_thread(|| { PLAYER.with_borrow_mut(|p| p.take()); });
    }
}
