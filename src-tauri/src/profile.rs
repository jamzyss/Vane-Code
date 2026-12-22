use chrono::{Datelike, Duration, Local, NaiveDate};
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Profile {
    pub name: String,
    pub initials: String,
    pub color: String,
}
impl Default for Profile {
    fn default() -> Self { Self { name: "Profil lokalny".into(), initials: "VC".into(), color: "#174680".into() } }
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdatePreferences {
    pub early_access: bool,
    pub auto_download: bool,
    pub auto_install: bool,
    pub team_updates: bool,
}
impl Default for UpdatePreferences {
    fn default() -> Self { Self { early_access: false, auto_download: true, auto_install: false, team_updates: false } }
}
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Day { pub date: String, pub tokens: i64, pub messages: i64 }
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Stats {
    pub tokens: i64, pub messages: i64, pub active_days: usize,
    pub record: Option<Day>, pub current_streak: usize, pub current_start: Option<String>,
    pub longest_streak: usize, pub longest_start: Option<String>, pub longest_end: Option<String>,
}

pub fn init(db: &Connection) -> Result<(), String> {
    db.execute_batch("CREATE TABLE IF NOT EXISTS daily_usage (date TEXT PRIMARY KEY NOT NULL, tokens INTEGER NOT NULL DEFAULT 0 CHECK(tokens >= 0), messages INTEGER NOT NULL DEFAULT 0 CHECK(messages >= 0));").map_err(|e| e.to_string())
}
pub fn record_usage(db: &Connection, tokens: u64, messages: u64) -> Result<(), String> {
    let date = Local::now().date_naive().to_string();
    let tokens = i64::try_from(tokens).map_err(|e| e.to_string())?;
    let messages = i64::try_from(messages).map_err(|e| e.to_string())?;
    db.execute("INSERT INTO daily_usage(date,tokens,messages) VALUES (?1,?2,?3) ON CONFLICT(date) DO UPDATE SET tokens=tokens+excluded.tokens,messages=messages+excluded.messages", params![date,tokens,messages]).map_err(|e| e.to_string())?;
    Ok(())
}
/// Estimate token count from text length when a provider does not report usage.
pub fn estimate_tokens(text: &str) -> u64 {
    let chars = text.chars().count() as u64;
    chars.div_ceil(4)
}
pub fn read_days(db: &Connection, start: NaiveDate, end: NaiveDate) -> Result<Vec<Day>, String> {
    let mut stmt = db.prepare("SELECT date,tokens,messages FROM daily_usage WHERE date >= ?1 AND date <= ?2 ORDER BY date").map_err(|e| e.to_string())?;
    let rows = stmt.query_map(params![start.to_string(),end.to_string()], |r| Ok(Day { date: r.get(0)?, tokens: r.get(1)?, messages: r.get(2)? })).map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>,_>>().map_err(|e| e.to_string())
}
pub fn heatmap(db: &Connection, today: NaiveDate) -> Result<Vec<Day>, String> {
    let start = today - Duration::days(today.weekday().num_days_from_monday() as i64 + 51 * 7);
    let days: BTreeMap<_,_> = read_days(db,start,today)?.into_iter().map(|d| (d.date.clone(),d)).collect();
    Ok((0..364).map(|i| {
        let date = (start + Duration::days(i)).to_string();
        days.get(&date).cloned().unwrap_or(Day { date, tokens: 0, messages: 0 })
    }).collect())
}
pub fn stats(db: &Connection, today: NaiveDate) -> Result<Stats, String> {
    let days = read_days(db, today - Duration::days(364), today)?;
    let active: Vec<_> = days.iter().filter(|d| d.messages > 0 || d.tokens > 0).collect();
    let mut longest = 0;
    let mut run = 0;
    let mut previous: Option<NaiveDate> = None;
    let mut start = None;
    let mut longest_start = None;
    let mut longest_end = None;
    for day in &active {
        let date = NaiveDate::parse_from_str(&day.date, "%Y-%m-%d").map_err(|e| e.to_string())?;
        if previous == Some(date - Duration::days(1)) { run += 1; } else { run = 1; start = Some(day.date.clone()); }
        if run > longest { longest = run; longest_start = start.clone(); longest_end = Some(day.date.clone()); }
        previous = Some(date);
    }
    let current = previous == Some(today) || previous == Some(today - Duration::days(1));
    Ok(Stats {
        tokens: days.iter().map(|d| d.tokens).sum(), messages: days.iter().map(|d| d.messages).sum(),
        active_days: active.len(), record: active.iter().max_by_key(|d| (d.tokens, d.date.clone())).map(|d| (*d).clone()),
        current_streak: if current { run } else { 0 }, current_start: if current { start } else { None },
        longest_streak: longest, longest_start, longest_end,
    })
}
pub fn load<T: serde::de::DeserializeOwned + Default>(db: &Connection, key: &str) -> Result<T,String> {
    match crate::storage::get_preference(db,key)? {
        Some(value) => serde_json::from_str(&value).map_err(|e| e.to_string()),
        None => Ok(T::default()),
    }
}
pub fn save<T: Serialize>(db: &Connection, key: &str, value: &T) -> Result<(),String> {
    crate::storage::set_preference(db,key,&serde_json::to_string(value).map_err(|e| e.to_string())?)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn statistics_and_calendar_are_local_and_bounded() {
        let db = Connection::open_in_memory().unwrap();
        init(&db).unwrap();
        for (date, tokens, messages) in [
            ("2025-12-30", 10, 1), ("2025-12-31", 20, 2),
            ("2026-01-01", 30, 3), ("2026-01-03", 5, 1),
        ] {
            db.execute("INSERT INTO daily_usage VALUES (?1,?2,?3)", params![date,tokens,messages]).unwrap();
        }
        let today = NaiveDate::from_ymd_opt(2026,1,3).unwrap();
        let stats = stats(&db,today).unwrap();
        assert_eq!((stats.tokens,stats.messages,stats.active_days), (65,7,4));
        assert_eq!((stats.current_streak,stats.longest_streak), (1,3));
        assert_eq!(stats.longest_start.as_deref(),Some("2025-12-30"));
        assert_eq!(stats.record.unwrap().date,"2026-01-01");
        let days = heatmap(&db,today).unwrap();
        assert_eq!(days.len(),364);
        assert_eq!(days.last().unwrap().date,"2026-01-04");
        assert_eq!(super::stats(&db, today + Duration::days(2)).unwrap().current_streak,0);
    }
    #[test]
    fn usage_accumulates_and_preferences_round_trip() {
        let db = Connection::open_in_memory().unwrap();
        db.execute_batch("CREATE TABLE preferences (name TEXT PRIMARY KEY, value TEXT NOT NULL)").unwrap();
        init(&db).unwrap();
        record_usage(&db,10,1).unwrap();
        record_usage(&db,20,1).unwrap();
        let stats = stats(&db,Local::now().date_naive()).unwrap();
        assert_eq!((stats.tokens,stats.messages),(30,2));
        assert_eq!(estimate_tokens(""),0);
        assert_eq!(estimate_tokens("abcd"),1);
        assert_eq!(estimate_tokens("zażółć gęślą"),3);
        let prefs = UpdatePreferences::default();
        assert!(prefs.auto_download && !prefs.auto_install);
        save(&db,"updates",&prefs).unwrap();
        assert!(load::<UpdatePreferences>(&db,"updates").unwrap().auto_download);
    }
}
