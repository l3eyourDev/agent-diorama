//! Developer check: prints counts and timings of the read-only data layer. Texts stay hashed.
//! cargo run --release --example dump -- [db] [private agent id,...]
use agent_diorama::data::{self, View};
use sha2::{Digest, Sha256};
use std::{path::PathBuf, time::Instant};

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let db = a.get(1).filter(|s| !s.is_empty()).map(PathBuf::from).or_else(data::find_db).expect("no database");
    let private = a.get(2).map(|s| s.split(',').map(String::from).collect()).unwrap_or_default();
    let hash = |v: &serde_json::Value| format!("{:x}", Sha256::digest(v.as_str().unwrap_or("").as_bytes()))[..12].to_string();
    for text in [false, true] {
        let view = View { text, private: std::clone::Clone::clone(&private), hidden: Default::default() };
        let t = Instant::now();
        let s = data::snapshot(&db, &view).unwrap_or_else(|p| panic!("{}", p.json()));
        println!("# text={text} snapshot {} agents, {} sections, {} ms", s["agents"].as_array().unwrap().len(), s["sections"].as_array().unwrap().len(), t.elapsed().as_millis());
        for a in s["agents"].as_array().unwrap() {
            for k in ["wait", "trouble"].iter().filter(|k| a[**k].is_object()) {
                println!("# mark {k} {} {} {}", a[*k]["kind"].as_str().unwrap(), a[*k]["at"].as_str().unwrap(), hash(&a["id"]));
            }
        }
        let t = Instant::now();
        let (mut before, mut n) = (String::new(), 0);
        for _ in 0..5 {
            let p = data::lines(&db, &view, "", &before).unwrap_or_else(|p| panic!("{}", p.json()));
            for r in p["rows"].as_array().unwrap() {
                n += 1;
                println!("{}\t{}\t{}\t{}\t{}\t{}", r["id"].as_str().unwrap(), r["at"].as_str().unwrap(), r["src"].as_str().unwrap_or(""), hash(&r["work"]), hash(&r["ask"]), hash(&r["text"]));
            }
            match p["next"].as_str() { Some(x) => before = x.into(), None => break }
        }
        println!("# lines {n}, {} ms", t.elapsed().as_millis());
    }
}
