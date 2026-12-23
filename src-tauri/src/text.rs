//! Text that may reach the page: short, plain, and without things that look like a secret.
use std::sync::LazyLock;

const LONG: usize = 700; // longest text that the page gets, in characters
const ANSWER: usize = 6000; // longest answer in the chat panel
const MASK: &str = "•••";

static SECRET: LazyLock<fancy_regex::Regex> = LazyLock::new(|| {
    fancy_regex::Regex::new(&[
        r"(?<![\w.+-])[\w.+-]+@[\w-]+\.[\w.]+", // mail address
        r"\b(?:sk|pk|rk|ghp|gho|ghs|github_pat|xox[abprs]|AIza|AKIA|eyJ)[\w.-]{14,}",
        r"(?i:(?:password|passwd|token|secret|api[_ -]?key|authorization|รหัสผ่าน|รหัส|\b(?:pass|pwd|pin))\s*(?:[:=]|คือ|\bis\b)\s*(?:bearer\s+)?\S+)",
        r"(?i:\bbearer\s+[\w.~+/-]{12,}=*)",
        r"(?i:[?&](?:key|sig|auth|code)=[^\s&]+)",
        r"\b(?=\w*\d)(?=\w*[A-Za-z])[A-Za-z0-9_]{32,}\b", // long mixed code
    ].join("|")).expect("secret pattern")
});
static MARK: LazyLock<regex::Regex> = LazyLock::new(|| regex::Regex::new(r"@?\[([^\]]*)\]\((attachment|agent|quote|channel|skill|file):[^)]*\)").unwrap());
static SPACE: LazyLock<regex::Regex> = LazyLock::new(|| regex::Regex::new(r"[^\S\n]+").unwrap());
static LINES: LazyLock<regex::Regex> = LazyLock::new(|| regex::Regex::new(r" ?\n\s*").unwrap());

/// Hides secrets. When the pattern engine gives up on a strange text, the whole text is hidden.
fn mask(text: &str) -> String {
    let (mut out, mut at) = (String::new(), 0);
    for m in SECRET.find_iter(text) {
        let Ok(m) = m else { return MASK.into() };
        out.push_str(&text[at..m.start()]);
        out.push_str(MASK);
        at = m.end();
    }
    out.push_str(&text[at..]);
    out
}

fn cut(text: String, max: usize) -> String {
    match text.char_indices().nth(max) {
        Some((i, _)) => format!("{}…", text[..i].trim_end()),
        None => text,
    }
}

/// One line of plain text.
pub fn clean(text: &str) -> String {
    cut(mask(&text.split_whitespace().collect::<Vec<_>>().join(" ")), LONG)
}

/// Text of a handoff: keeps the line breaks, drops chat markup and bold marks.
pub fn brief(text: &str) -> String {
    cut(plain(text), LONG)
}

/// An answer in the chat panel: the same rules, with more room.
pub fn long(text: &str) -> String {
    cut(plain(text), ANSWER)
}

fn plain(text: &str) -> String {
    let t = MARK.replace_all(text, |m: &regex::Captures| {
        let pre = match &m[2] { "agent" => "@", "attachment" | "file" => "📎 ", _ => "" };
        format!("{pre}{}", m[1].trim_start_matches('@'))
    });
    let t = t.replace("**", "").replace('`', "");
    let t = SPACE.replace_all(&t, " ");
    mask(LINES.replace_all(&t, "\n").trim())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hides_secrets() {
        for (t, bad) in [
            ("mail me at a.b@example.com now", "example.com"),
            (concat!("key s", "k-abcdefghijklmnop123456"), "abcdefghijk"),
            ("password: hunter2 ok", "hunter2"),
            ("รหัสผ่านคือ แมวเหมียว", "แมวเหมียว"),
            ("Authorization: Bearer abcdefgh12345678", "abcdefgh"),
            ("https://x.test/?a=1&code=zzz9", "zzz9"),
            ("id 0123456789abcdef0123456789abcdef0", "0123456789"),
        ] {
            assert!(!clean(t).contains(bad), "{t}");
            assert!(!brief(t).contains(bad), "{t}");
            assert!(clean(t).contains(MASK));
        }
    }

    #[test]
    fn keeps_normal_text() {
        assert_eq!(clean("  build   the\n page "), "build the page");
        assert_eq!(brief("**Do** [@Ann](agent:1) \n\n  read [plan.md](file:C:/x)"), "Do @Ann\nread 📎 plan.md");
        assert_eq!(clean(&"ก".repeat(900)).chars().count(), 701);
    }
}
