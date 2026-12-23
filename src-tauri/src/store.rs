//! The user's own settings, maps and furniture packs: plain data files in the app's data folder.
//! A pack is data only. Every file is checked before it is copied, and again before it is shown.
use serde_json::{json, Value};
use std::{
    collections::{BTreeMap, HashSet},
    fs,
    io::Read,
    path::{Path, PathBuf},
};

pub const JSON_MAX: u64 = 2 << 20;
const GLB_MAX: u64 = 25 << 20;
const PACK_MAX: u64 = 150 << 20;
const FILES_MAX: usize = 220;
const ITEMS_MAX: usize = 100;
const TRIANGLES_MAX: u64 = 300_000;
const IMAGE_MAX: u32 = 4096;
/// glTF features the viewer can read without extra decoders.
const EXTENSIONS: &[&str] = &[
    "KHR_materials_unlit", "KHR_materials_emissive_strength", "KHR_materials_clearcoat", "KHR_materials_sheen", "KHR_materials_specular", "KHR_materials_ior",
    "KHR_materials_transmission", "KHR_materials_volume", "KHR_materials_iridescence", "KHR_materials_anisotropy", "KHR_texture_transform", "KHR_mesh_quantization", "KHR_lights_punctual",
];

/// Names for maps and packs: small letters, digits and a dash. Nothing that can leave its folder.
pub fn is_id(s: &str) -> bool {
    !s.is_empty() && s.len() <= 48 && !s.starts_with('-') && s.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-') && !reserved(s)
}

/// File names in a pack: one plain name, no folder, no device name.
pub fn is_file(s: &str) -> bool {
    !s.is_empty() && s.len() <= 80 && !s.starts_with('.') && !s.contains("..") && !s.ends_with('.')
        && s.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.')) && !reserved(s.split('.').next().unwrap_or(""))
}

fn reserved(s: &str) -> bool {
    let s = s.to_ascii_lowercase();
    matches!(s.as_str(), "con" | "prn" | "aux" | "nul") || (s.len() == 4 && (s.starts_with("com") || s.starts_with("lpt")) && s.as_bytes()[3].is_ascii_digit())
}

pub struct Store {
    pub dir: PathBuf,
}

impl Store {
    pub fn new(dir: PathBuf) -> Self {
        for d in ["maps", "places", "packs"] {
            let _ = fs::create_dir_all(dir.join(d));
        }
        Self { dir }
    }

    pub fn get(&self, name: &str) -> Value {
        read_json(&self.dir.join(name)).unwrap_or_else(|_| json!({}))
    }

    /// Writes a file in one step, so a crash cannot leave half a file.
    pub fn put(&self, name: &str, v: &Value) -> Result<(), String> {
        let text = serde_json::to_string_pretty(v).map_err(|e| e.to_string())?;
        if text.len() as u64 > JSON_MAX {
            return Err("too-big".into());
        }
        let (to, tmp) = (self.dir.join(name), self.dir.join(format!("{name}.tmp")));
        fs::write(&tmp, text).and_then(|_| fs::rename(&tmp, &to)).map_err(|e| e.to_string())
    }

    /// All saved files of one kind: id -> content.
    pub fn all(&self, kind: &str) -> BTreeMap<String, Value> {
        let mut out = BTreeMap::new();
        for f in fs::read_dir(self.dir.join(kind)).into_iter().flatten().flatten().take(200) {
            let name = f.file_name().to_string_lossy().into_owned();
            if let Some(id) = name.strip_suffix(".json").filter(|i| is_id(i)) {
                if let Ok(v) = read_json(&f.path()) {
                    out.insert(id.to_string(), v);
                }
            }
        }
        out
    }

    pub fn remove(&self, kind: &str, id: &str) -> Result<(), String> {
        let p = self.dir.join(kind).join(format!("{id}.json"));
        if p.is_file() { fs::remove_file(p).map_err(|e| e.to_string()) } else { Ok(()) }
    }

    /// Every pack in the packs folder: a checked manifest, or the reason it cannot be used.
    pub fn packs(&self) -> Vec<Value> {
        let mut out = vec![];
        for d in fs::read_dir(self.dir.join("packs")).into_iter().flatten().flatten().take(100) {
            let id = d.file_name().to_string_lossy().into_owned();
            if !d.file_type().is_ok_and(|t| t.is_dir()) || id.starts_with('.') {
                continue;
            }
            out.push(match from_folder(&d.path()).and_then(|f| check_pack(&f)) {
                Ok(m) if m["id"] == id.as_str() => m,
                Ok(_) => json!({"id": id, "error": "folder-name"}),
                Err(e) => json!({"id": id, "error": e}),
            });
        }
        out
    }

    /// Copies a checked pack into the packs folder. `from` is a folder or a .zip file.
    pub fn install(&self, from: &Path) -> Result<Value, String> {
        let files = if from.is_dir() { from_folder(from)? } else { from_zip(from)? };
        let m = check_pack(&files)?;
        let to = self.dir.join("packs").join(m["id"].as_str().unwrap());
        let tmp = self.dir.join("packs").join(format!(".new-{}", m["id"].as_str().unwrap()));
        let _ = fs::remove_dir_all(&tmp);
        let copy = || -> std::io::Result<()> {
            fs::create_dir_all(&tmp)?;
            for (name, data) in &files {
                fs::write(tmp.join(name), data)?;
            }
            if to.exists() {
                fs::remove_dir_all(&to)?;
            }
            fs::rename(&tmp, &to)
        };
        copy().map_err(|e| { let _ = fs::remove_dir_all(&tmp); e.to_string() })?;
        Ok(m)
    }

    pub fn uninstall(&self, id: &str) -> Result<(), String> {
        let p = self.dir.join("packs").join(id);
        if is_id(id) && p.is_dir() { fs::remove_dir_all(p).map_err(|e| e.to_string()) } else { Err("not-found".into()) }
    }
}

pub fn read_json(p: &Path) -> Result<Value, String> {
    let f = fs::File::open(p).map_err(|e| e.to_string())?;
    let mut s = String::new();
    f.take(JSON_MAX + 1).read_to_string(&mut s).map_err(|_| "not-json")?;
    if s.len() as u64 > JSON_MAX {
        return Err("too-big".into());
    }
    serde_json::from_str(s.trim_start_matches('\u{feff}')).map_err(|_| "not-json".into())
}

type Files = BTreeMap<String, Vec<u8>>;

fn wanted(name: &str) -> Result<bool, String> {
    if !is_file(name) {
        return Err(format!("bad-name: {}", name.chars().take(80).collect::<String>()));
    }
    let low = name.to_ascii_lowercase();
    if low.ends_with(".glb") || low == "manifest.json" || low.starts_with("license") || low.starts_with("readme") || low.starts_with("credits") {
        return Ok(true);
    }
    Err(format!("file-type: {name}"))
}

fn from_folder(dir: &Path) -> Result<Files, String> {
    let (mut out, mut total) = (Files::new(), 0);
    for f in fs::read_dir(dir).map_err(|e| e.to_string())? {
        let f = f.map_err(|e| e.to_string())?;
        let (name, meta) = (f.file_name().to_string_lossy().into_owned(), fs::symlink_metadata(f.path()).map_err(|e| e.to_string())?);
        if !meta.is_file() {
            return Err(format!("folder-or-link: {name}"));
        }
        wanted(&name)?;
        total += meta.len();
        if meta.len() > GLB_MAX || total > PACK_MAX || out.len() >= FILES_MAX {
            return Err(format!("too-big: {name}"));
        }
        out.insert(name, fs::read(f.path()).map_err(|e| e.to_string())?);
    }
    Ok(out)
}

/// The files may be at the top of the zip or in one folder, as when a folder is zipped.
fn from_zip(path: &Path) -> Result<Files, String> {
    let mut z = zip::ZipArchive::new(fs::File::open(path).map_err(|e| e.to_string())?).map_err(|_| "not-zip")?;
    if z.len() > FILES_MAX {
        return Err("too-many-files".into());
    }
    let (mut out, mut total, mut root) = (Files::new(), 0, None::<String>);
    for i in 0..z.len() {
        let f = z.by_index(i).map_err(|_| "not-zip")?;
        let full = f.name().to_string();
        if f.is_dir() {
            continue;
        }
        if f.is_symlink() || full.contains('\\') || full.contains(':') || full.starts_with('/') || full.split('/').any(|p| p == ".." || p == ".") {
            return Err(format!("bad-name: {}", full.chars().take(80).collect::<String>()));
        }
        let (dir, name) = full.rsplit_once('/').unwrap_or(("", &full));
        if dir.contains('/') || root.as_deref().is_some_and(|r| r != dir) {
            return Err(format!("folder-or-link: {name}"));
        }
        root = Some(dir.into());
        wanted(name)?;
        let mut data = vec![];
        f.take(GLB_MAX + 1).read_to_end(&mut data).map_err(|_| "not-zip")?; // the real size, not the size the zip claims
        total += data.len() as u64;
        if data.len() as u64 > GLB_MAX || total > PACK_MAX {
            return Err(format!("too-big: {name}"));
        }
        out.insert(name.to_string(), data);
    }
    Ok(out)
}

/// Text the page may show, in one language or as {th, en}.
fn label(v: &Value, max: usize) -> Value {
    let cut = |s: &str| s.chars().filter(|c| !c.is_control()).take(max).collect::<String>();
    match v {
        Value::String(s) => json!(cut(s)),
        Value::Object(o) => o.iter().filter(|(k, v)| matches!(k.as_str(), "th" | "en") && v.is_string()).map(|(k, v)| (k.clone(), json!(cut(v.as_str().unwrap())))).collect(),
        _ => json!(""),
    }
}

fn num(v: &Value, lo: f64, hi: f64, or: f64) -> f64 {
    v.as_f64().filter(|n| n.is_finite()).map_or(or, |n| n.clamp(lo, hi))
}

/// Checks a pack and returns a clean manifest with only known fields.
fn check_pack(files: &Files) -> Result<Value, String> {
    let raw = files.get("manifest.json").ok_or("no-manifest")?;
    if raw.len() > 256 << 10 {
        return Err("too-big: manifest.json".into());
    }
    let m: Value = serde_json::from_slice(raw.strip_prefix(b"\xef\xbb\xbf").unwrap_or(raw)).map_err(|_| "not-json: manifest.json")?;
    if m["format"] != "agent-diorama-pack" || m["version"] != 1 {
        return Err("format".into());
    }
    let id = m["id"].as_str().filter(|i| is_id(i)).ok_or("bad-id")?;
    let list = m["items"].as_array().ok_or("no-items")?;
    if list.is_empty() || list.len() > ITEMS_MAX {
        return Err("item-count".into());
    }
    let (mut seen, mut done, mut items) = (HashSet::new(), HashSet::new(), vec![]);
    for it in list {
        let iid = it["id"].as_str().filter(|i| is_id(i)).ok_or("bad-id")?;
        if !seen.insert(iid) {
            return Err(format!("double-id: {iid}"));
        }
        let file = it["file"].as_str().filter(|f| is_file(f) && f.to_ascii_lowercase().ends_with(".glb")).ok_or_else(|| format!("bad-name: {iid}"))?;
        let data = files.get(file).ok_or_else(|| format!("no-file: {file}"))?;
        if done.insert(file) {
            check_glb(data).map_err(|e| format!("{e}: {file}"))?;
        }
        let seats: Vec<Value> = it["seats"].as_array().into_iter().flatten().take(8).map(|s| json!({
            "x": num(&s["x"], -5.0, 5.0, 0.0), "z": num(&s["z"], -5.0, 5.0, 0.0), "ry": num(&s["ry"], -360.0, 360.0, 0.0),
            "kind": match s["kind"].as_str() { Some("sit") => "sit", Some("work") => "work", _ => "stand" },
        })).collect();
        let size = |i: usize| it["size"][i].as_f64().filter(|n| n.is_finite()).map(|n| n.clamp(0.02, 12.0));
        items.push(json!({
            "id": iid, "file": file, "name": label(&it["name"], 60),
            "cat": match it["category"].as_str() { Some(c @ ("work" | "seat" | "table" | "storage" | "plant" | "light" | "wall" | "food" | "decor")) => c, _ => "decor" },
            "size": match (size(0), size(1), size(2)) { (Some(a), Some(b), Some(c)) => json!([a, b, c]), _ => Value::Null },
            "scale": num(&it["scale"], 0.001, 1000.0, 1.0), "turn": num(&it["turn"], -360.0, 360.0, 0.0),
            "y": num(&it["y"], 0.0, 4.0, 0.0), "solid": it["solid"] != false, "wall": it["wall"] == true, "seats": seats,
        }));
    }
    Ok(json!({"id": id, "name": label(&m["name"], 60), "author": label(&m["author"], 80), "license": label(&m["license"], 80), "items": items,
        "bytes": files.values().map(Vec::len).sum::<usize>()}))
}

/// A GLB file may hold only its own data: no links to other files, no decoder add-ons, no huge meshes or pictures.
fn check_glb(b: &[u8]) -> Result<(), String> {
    let u = |i: usize| b.get(i..i + 4).map(|x| u32::from_le_bytes(x.try_into().unwrap()) as usize);
    if b.get(..4) != Some(b"glTF") || u(4) != Some(2) || u(8) != Some(b.len()) || b.get(16..20) != Some(b"JSON") {
        return Err("not-glb".into());
    }
    let n = u(12).unwrap_or(0);
    let j: Value = serde_json::from_slice(b.get(20..20usize.saturating_add(n)).ok_or("not-glb")?).map_err(|_| "not-glb")?;
    let at = 20 + n + 8;
    let bin = if b.get(20 + n + 4..at) == Some(b"BIN\0") { b.get(at..at.saturating_add(u(20 + n).unwrap_or(0))).ok_or("not-glb")? } else { &[] };
    let list = |k: &str| j[k].as_array().map(Vec::as_slice).unwrap_or(&[]);
    if list("buffers").len() > 1 || list("buffers").iter().chain(list("images")).any(|x| !x["uri"].is_null()) {
        return Err("outside-file".into());
    }
    for e in list("extensionsUsed").iter().chain(list("extensionsRequired")) {
        let e = e.as_str().unwrap_or("?");
        if !EXTENSIONS.contains(&e) {
            return Err(format!("extension {}", e.chars().take(60).collect::<String>()));
        }
    }
    if list("nodes").len() > 2000 || list("materials").len() > 64 || list("images").len() > 32 || list("meshes").len() > 500 {
        return Err("too-complex".into());
    }
    let count = |a: &Value| a.as_u64().and_then(|i| list("accessors").get(i as usize)).and_then(|a| a["count"].as_u64()).unwrap_or(0);
    let tri: Vec<u64> = list("meshes").iter().map(|m| m["primitives"].as_array().into_iter().flatten()
        .map(|p| if p["indices"].is_null() { count(&p["attributes"]["POSITION"]) } else { count(&p["indices"]) } / 3).fold(0, u64::saturating_add)).collect();
    // a mesh counts once for each node that shows it
    let total = list("nodes").iter().filter_map(|n| tri.get(n["mesh"].as_u64()? as usize)).fold(0u64, |a, b| a.saturating_add(*b)).max(tri.iter().fold(0, |a, b| a.saturating_add(*b)));
    if total > TRIANGLES_MAX {
        return Err("too-many-triangles".into());
    }
    for i in list("images") {
        let v = i["bufferView"].as_u64().and_then(|v| list("bufferViews").get(v as usize)).ok_or("outside-file")?;
        let (o, n) = (v["byteOffset"].as_u64().unwrap_or(0) as usize, v["byteLength"].as_u64().unwrap_or(0) as usize);
        let (w, h) = image_size(bin.get(o..o.saturating_add(n)).ok_or("not-glb")?).ok_or("image-type")?;
        if w > IMAGE_MAX || h > IMAGE_MAX {
            return Err("image-too-big".into());
        }
    }
    Ok(())
}

/// Width and height of a PNG or JPEG.
fn image_size(b: &[u8]) -> Option<(u32, u32)> {
    let be = |i: usize, n: usize| b.get(i..i + n).map(|x| x.iter().fold(0u32, |a, c| a << 8 | *c as u32));
    if b.starts_with(b"\x89PNG\r\n\x1a\n") {
        return Some((be(16, 4)?, be(20, 4)?));
    }
    if !b.starts_with(&[0xff, 0xd8]) {
        return None;
    }
    let mut i = 2;
    while *b.get(i)? == 0xff {
        let k = *b.get(i + 1)?;
        if matches!(k, 0xc0..=0xc3 | 0xc5..=0xc7 | 0xc9..=0xcb | 0xcd..=0xcf) {
            return Some((be(i + 7, 2)?, be(i + 5, 2)?));
        }
        i += if k == 0xff { 1 } else { 2 + be(i + 2, 2)? as usize };
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    fn glb(json: &str, bin: &[u8]) -> Vec<u8> {
        let mut j = json.as_bytes().to_vec();
        while j.len() % 4 != 0 { j.push(b' '); }
        let total = 12 + 8 + j.len() + 8 + bin.len();
        let mut o = b"glTF".to_vec();
        for n in [2, total as u32, j.len() as u32] { o.extend(n.to_le_bytes()); }
        o.extend(b"JSON"); o.extend(&j);
        o.extend((bin.len() as u32).to_le_bytes()); o.extend(b"BIN\0"); o.extend(bin);
        o
    }
    fn pack(manifest: &str, file: Vec<u8>) -> Files {
        Files::from([("manifest.json".into(), manifest.as_bytes().to_vec()), ("a.glb".into(), file)])
    }
    const M: &str = r#"{"format":"agent-diorama-pack","version":1,"id":"my-pack","name":"<b>x</b>","items":[{"id":"a","file":"a.glb","script":"x.js","seats":[{"x":99,"kind":"sit"}]}]}"#;

    #[test]
    fn names() {
        for bad in ["", "..", "../a", "a/b", "a\\b", "C:x", "con", "Nul", "com1", "-a", "a b", "A"] { assert!(!is_id(bad), "{bad}"); }
        for bad in ["", "..", "../a.glb", "a/b.glb", "a\\b.glb", "C:a.glb", "con.glb", ".x", "a..glb", "a.glb.", "a b.glb"] { assert!(!is_file(bad), "{bad}"); }
        assert!(is_id("my-pack-2") && is_file("Lamp_01.glb"));
    }

    #[test]
    fn good_pack_is_cleaned() {
        let m = check_pack(&pack(M, glb(r#"{"asset":{"version":"2.0"}}"#, &[]))).unwrap();
        assert!(m["items"][0].get("script").is_none());
        assert_eq!(m["items"][0]["seats"][0]["x"], 5.0);
    }

    #[test]
    fn bad_glb_is_refused() {
        for (j, why) in [
            (r#"{"buffers":[{"uri":"http://x.test/a.bin"}]}"#, "outside-file"),
            (r#"{"images":[{"uri":"../../a.png"}]}"#, "outside-file"),
            (r#"{"extensionsUsed":["KHR_draco_mesh_compression"]}"#, "extension"),
            (r#"{"accessors":[{"count":9000000}],"meshes":[{"primitives":[{"indices":0,"attributes":{}}]}]}"#, "too-many-triangles"),
        ] {
            let e = check_pack(&pack(M, glb(j, &[]))).unwrap_err();
            assert!(e.starts_with(why), "{e}");
        }
        assert!(check_pack(&pack(M, b"MZ not a model".to_vec())).unwrap_err().starts_with("not-glb"));
        let mut png = b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR".to_vec();
        png.extend(60000u32.to_be_bytes()); png.extend(60000u32.to_be_bytes());
        let j = format!(r#"{{"bufferViews":[{{"byteLength":{}}}],"images":[{{"bufferView":0}}]}}"#, png.len());
        assert!(check_pack(&pack(M, glb(&j, &png))).unwrap_err().starts_with("image-too-big"));
    }

    #[test]
    fn bad_zip_is_refused() {
        let dir = tempfile::tempdir().unwrap();
        let store = Store::new(dir.path().join("data"));
        let good = glb(r#"{"asset":{"version":"2.0"}}"#, &[]);
        for (names, ok) in [(vec!["manifest.json", "a.glb"], true), (vec!["p/manifest.json", "p/a.glb"], true), (vec!["manifest.json", "../a.glb"], false),
            (vec!["manifest.json", "a.glb", "run.js"], false), (vec!["manifest.json", "a.glb", "b/c/d.glb"], false), (vec!["manifest.json", "C:\\a.glb"], false)] {
            let p = dir.path().join("t.zip");
            let mut z = zip::ZipWriter::new(fs::File::create(&p).unwrap());
            for n in &names {
                z.start_file(*n, zip::write::SimpleFileOptions::default()).unwrap();
                z.write_all(if n.ends_with("json") { M.as_bytes() } else { &good }).unwrap();
            }
            z.finish().unwrap();
            assert_eq!(store.install(&p).is_ok(), ok, "{names:?}");
        }
        assert_eq!(store.packs().len(), 1);
        assert!(!dir.path().join("a.glb").exists());
        assert!(store.uninstall("../data").is_err());
        store.uninstall("my-pack").unwrap();
    }
}
