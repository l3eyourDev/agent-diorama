//! What may reach the YouTube player: only ids from YouTube links, only a player that can be seen, only YouTube's own hosts.
use agent_diorama::tube::{args, clean, news, read, room, HOSTS, MOST};
use serde_json::json;

// made-up ids
const V: &str = "AAAAAAAAAAA";
const L: &str = "PLAAAAAAAAAAAAAAAA";

#[test]
fn links_give_only_ids() {
    for (link, v, l) in [
        (format!("https://www.youtube.com/watch?v={V}&t=42&si=secret"), Some(V), None),
        (format!("https://youtu.be/{V}?si=secret"), Some(V), None),
        (format!("youtu.be/{V}"), Some(V), None),
        (format!("https://m.youtube.com/shorts/{V}"), Some(V), None),
        (format!("https://music.youtube.com/watch?v={V}&list={L}"), Some(V), Some(L)),
        (format!("https://www.youtube.com/playlist?list={L}"), None, Some(L)),
        (format!("https://www.youtube.com/watch?v={V}&list=WL"), Some(V), None),
    ] {
        assert_eq!(read(&link), Ok(json!({"v": v, "l": l})), "{link}");
    }
}

#[test]
fn other_addresses_are_refused() {
    for (link, why) in [
        ("", "not-link"),
        ("https://example.com/watch?v=AAAAAAAAAAA", "not-youtube"),
        ("https://youtube.com.example.com/watch?v=AAAAAAAAAAA", "not-youtube"),
        ("https://notyoutube.com/watch?v=AAAAAAAAAAA", "not-youtube"),
        ("https://youtube.com@example.com/watch?v=AAAAAAAAAAA", "not-youtube"),
        ("https://user:pass@www.youtube.com/watch?v=AAAAAAAAAAA", "not-youtube"),
        ("https://youtube.com:8443/watch?v=AAAAAAAAAAA", "not-youtube"),
        ("http://127.0.0.1/watch?v=AAAAAAAAAAA", "not-youtube"),
        ("file:///C:/watch?v=AAAAAAAAAAA", "not-youtube"),
        ("javascript://youtube.com/watch?v=AAAAAAAAAAA", "not-youtube"),
        ("https://www.youtube.com/@someone", "no-video"),
        ("https://www.youtube.com/watch?v=<script>", "no-video"),
        ("https://www.youtube.com/playlist?list=WL", "private-list"),
    ] {
        assert_eq!(read(link), Err(why), "{link}");
    }
}

#[test]
fn a_changed_settings_file_cannot_send_more_than_ids() {
    let got = clean(&json!([{"v": V, "l": null, "n": "a name stays here"}, {"v": "\"});alert(1)//", "l": null}, {"v": null, "l": "../../x"}, 7, {"l": L}]));
    assert_eq!(got, vec![json!({"v": V, "l": null}), json!({"v": null, "l": L})]);
    assert_eq!(clean(&json!(vec![json!({"v": V}); MOST + 50])).len(), MOST);
    assert!(clean(&json!("x")).is_empty());
}

#[test]
fn the_player_tells_numbers_only() {
    assert_eq!(news(r#"{"s":1,"i":2,"e":0,"f":0,"x":"words"}"#), Some(json!({"s": 1, "i": 2, "e": 0, "f": 0})));
    for bad in ["YouTube", "{}", r#"{"s":"1","i":0,"e":0,"f":0}"#, r#"{"s":9,"i":0,"e":0,"f":0}"#, r#"{"s":1,"i":-1,"e":0,"f":0}"#] {
        assert_eq!(news(bad), None, "{bad}");
    }
}

#[test]
fn a_player_that_cannot_be_seen_does_not_play() {
    let at = |x: f64, y: f64, w: f64, h: f64| room(&json!({"x": x, "y": y, "w": w, "h": h}), (1200.0, 700.0));
    assert!(at(10.0, 400.0, 356.0, 200.0).is_some());
    assert!(at(10.0, 400.0, 199.0, 200.0).is_none() && at(10.0, 400.0, 356.0, 199.0).is_none());
    assert!(at(-5.0, 400.0, 356.0, 200.0).is_none() && at(900.0, 400.0, 356.0, 200.0).is_none() && at(10.0, 600.0, 356.0, 200.0).is_none());
    assert!(room(&json!({"x": 0, "y": 0, "w": "356", "h": 200}), (1200.0, 700.0)).is_none());
}

#[test]
fn every_other_host_stays_unknown() {
    let a = args();
    assert!(a.contains("MAP * ~NOTFOUND"));
    for h in HOSTS {
        assert!(a.contains(&format!("EXCLUDE {h}")) && !h.contains("localhost") && !h.starts_with("127."));
    }
}
