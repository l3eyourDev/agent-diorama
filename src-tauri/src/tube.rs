//! What may be asked of the YouTube player: which links are taken, which ids go on, which hosts the player may look up.
//! Nothing here opens a connection. The player itself is in `player.rs`.
use serde_json::{json, Value};

/// The only hosts that the player's own browser process can find. Everything else, this computer included, has no address there.
/// youtube-nocookie.com is the player, youtube.com its official script, googlevideo.com the picture and sound, ytimg.com and ggpht.com small pictures,
/// google.com and gstatic.com its checks and typeface. The last three carry the advertisements: YouTube's rules do not let a program stop those.
pub const HOSTS: [&str; 10] = ["youtube-nocookie.com", "youtube.com", "googlevideo.com", "ytimg.com", "ggpht.com", "google.com", "gstatic.com",
    "doubleclick.net", "googlesyndication.com", "googleadservices.com"];
/// The smallest player that YouTube allows, in both directions.
pub const LEAST: f64 = 200.0;
pub const MOST: usize = 100;

fn word(s: &str) -> bool {
    s.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}

pub fn is_video(s: &str) -> bool {
    s.len() == 11 && word(s)
}

pub fn is_list(s: &str) -> bool {
    (12..=64).contains(&s.len()) && word(s)
}

/// One YouTube link: only the video id and the playlist id are read, the rest of the link is thrown away.
pub fn read(link: &str) -> Result<Value, &'static str> {
    let link = link.trim();
    if link.is_empty() || link.len() > 2000 {
        return Err("not-link");
    }
    let whole = if link.contains("://") { link.to_string() } else { format!("https://{link}") };
    let u = tauri::Url::parse(&whole).map_err(|_| "not-link")?;
    if !matches!(u.scheme(), "https" | "http") || !u.username().is_empty() || u.password().is_some() || u.port().is_some() {
        return Err("not-youtube");
    }
    let of = |key: &str| u.query_pairs().find(|(k, _)| k == key).map(|(_, v)| v.into_owned());
    let mut path = u.path_segments().into_iter().flatten().filter(|s| !s.is_empty());
    let video = match u.host_str().unwrap_or("") {
        "youtu.be" => path.next().map(String::from),
        "youtube.com" | "www.youtube.com" | "m.youtube.com" | "music.youtube.com" => match path.next() {
            Some("watch") => of("v"),
            Some("shorts" | "live" | "embed") => path.next().map(String::from),
            Some("playlist") => None,
            _ => return Err("no-video"),
        },
        _ => return Err("not-youtube"),
    };
    let (raw, list) = (of("list"), of("list").filter(|l| is_list(l)));
    let video = video.filter(|v| is_video(v));
    // "Watch later" and "Liked" belong to a signed-in person, the player cannot open them
    if video.is_none() && matches!(raw.as_deref(), Some("WL" | "LL")) {
        return Err("private-list");
    }
    if video.is_none() && list.is_none() {
        return Err("no-video");
    }
    Ok(json!({"v": video, "l": list}))
}

/// The list that goes to the player: again only ids, whatever the page or the settings file says.
pub fn clean(items: &Value) -> Vec<Value> {
    let id = |v: &Value, ok: fn(&str) -> bool| v.as_str().filter(|s| ok(s)).map(String::from);
    items.as_array().into_iter().flatten().take(MOST)
        .map(|x| json!({"v": id(&x["v"], is_video), "l": id(&x["l"], is_list)}))
        .filter(|x| !x["v"].is_null() || !x["l"].is_null()).collect()
}

/// What the player's page may tell the program: a few whole numbers, never words.
/// `s` 1 plays, 2 waits, 3 loads, 0 stopped after errors; `i` place in the list; `e` error number; `f` full window.
pub fn news(title: &str) -> Option<Value> {
    let v: Value = serde_json::from_str(title).ok()?;
    let n = |k: &str, most: i64| v[k].as_i64().filter(|x| (0..=most).contains(x));
    Some(json!({"s": n("s", 3)?, "i": n("i", MOST as i64)?, "e": n("e", 1000)?, "f": n("f", 1)?}))
}

/// Room for the player inside the window, in the page's own points. `None`: too small or not wholly inside, so it may not play.
pub fn room(at: &Value, window: (f64, f64)) -> Option<[f64; 4]> {
    let n = |k: &str| at[k].as_f64().filter(|x| x.is_finite());
    let r = [n("x")?, n("y")?, n("w")?, n("h")?];
    (r[0] >= 0.0 && r[1] >= 0.0 && r[2] >= LEAST && r[3] >= LEAST && r[0] + r[2] <= window.0 + 1.0 && r[1] + r[3] <= window.1 + 1.0).then_some(r)
}

/// Switches for the player's browser process.
pub fn args() -> String {
    let free: String = HOSTS.iter().map(|h| format!(", EXCLUDE {h}, EXCLUDE *.{h}")).collect();
    format!("--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection,OptimizationHints,MediaRouter,Translate --autoplay-policy=no-user-gesture-required \
 --host-resolver-rules=\"MAP * ~NOTFOUND{free}\" --disable-background-networking --disable-component-update --disable-domain-reliability --disable-sync --no-first-run")
}
