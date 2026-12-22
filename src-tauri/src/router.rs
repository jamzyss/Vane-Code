use crate::domain::{RankingDocument, RankingEntry};
use std::{fs, path::Path};

pub fn classify_task(prompt: &str) -> &'static str {
    let text = prompt.to_lowercase();
    if contains_any(&text, &["image", "grafik", "zdjęc", "obraz", "ilustrac", "logo", "picture"]) { "image" }
    else if contains_any(&text, &["code", "kod", "bug", "debug", "rust", "typescript", "javascript", "react", "sql", "api", "funkcj", "program", "kompil"]) { "coding" }
    else if contains_any(&text, &["research", "zbadaj", "źródł", "porównaj", "analiz", "sprawdź aktual", "find out"]) { "research" }
    else if contains_any(&text, &["design", "projekt wizual", "interfejs", "ui", "ux", "layout", "kolor", "komponent wizual"]) { "design" }
    else if contains_any(&text, &["rozumowanie", "dowód", "udowodnij", "krok po kroku", "logicz", "złożon", "reason"]) { "reasoning" }
    else if contains_any(&text, &["napisz", "tekst", "mail", "email", "artykuł", "przeredag", "copywriting", "post", "opowiadanie"]) { "writing" }
    else { "other" }
}

fn contains_any(haystack: &str, needles: &[&str]) -> bool {
    needles.iter().any(|needle| {
        if needle.contains(' ') {
            return haystack.contains(needle);
        }
        haystack.split(|character: char| !character.is_alphanumeric())
            .filter(|word| !word.is_empty())
            .any(|word| {
                if needle.chars().count() <= 3 {
                    word == *needle
                } else {
                    word.starts_with(needle)
                }
            })
    })
}

#[cfg(test)]
mod classification_tests {
    use super::classify_task;

    #[test]
    fn classifies_each_task_type() {
        for (prompt, expected) in [
            ("Napisz funkcję w Rust", "coding"),
            ("Zaprojektuj interfejs aplikacji", "design"),
            ("Przygotuj ilustrację", "image"),
            ("Rozumowanie krok po kroku", "reasoning"),
            ("Zbadaj źródła", "research"),
            ("Napisz mail do zespołu", "writing"),
            ("Dzień dobry", "other"),
        ] {
            assert_eq!(classify_task(prompt), expected, "{prompt}");
        }
    }

    #[test]
    fn short_terms_do_not_match_inside_other_words() {
        assert_eq!(classify_task("Przygotuj building plan"), "other");
        assert_eq!(classify_task("Jak działa kapitan?"), "other");
        assert_eq!(classify_task("Opisz UI"), "design");
    }
}

pub fn load_ranking(path: &Path) -> Result<RankingDocument, String> {
    let raw = fs::read_to_string(path).map_err(|error| error.to_string())?;
    let ranking: RankingDocument = serde_json::from_str(&raw).map_err(|error| error.to_string())?;
    if ranking.schema_version != 1 { return Err(format!("Nieobsługiwana wersja rankingu: {}", ranking.schema_version)); }
    if ranking.entries.iter().any(|entry| !entry.score.is_finite() || !(0.0..=1.0).contains(&entry.score)) {
        return Err("Ranking zawiera wynik poza zakresem 0–1".to_owned());
    }
    Ok(ranking)
}

pub fn entries_for_task<'a>(ranking: &'a RankingDocument, task_type: &str) -> Vec<&'a RankingEntry> {
    let mut entries: Vec<_> = ranking.entries.iter().filter(|entry| entry.task_type == task_type).collect();
    entries.sort_by(|left, right| right.score.total_cmp(&left.score));
    entries
}

/// Keep a tenth of the configured daily allowance in reserve.
pub fn has_budget(used: u64, limit: Option<u64>) -> bool {
    !limit.is_some_and(|limit| used.saturating_mul(10) >= limit.saturating_mul(9))
}

/// Prefer spare daily capacity for lightweight tasks while keeping quality the main factor.
pub fn budget_adjusted_score(score: f32, task: &str, used: u64, limit: Option<u64>) -> f32 {
    let Some(limit) = limit.filter(|limit| *limit > 0) else { return score; };
    let fraction = (used as f64 / limit as f64).clamp(0.0, 1.0) as f32;
    let weight = if matches!(task, "writing" | "other") { 0.12 } else { 0.03 };
    score - fraction * weight
}

#[derive(serde::Deserialize)]
struct RegressionCase {
    prompt: String,
    task: String,
    available: Vec<String>,
    exhausted: Vec<String>,
    expected: Option<String>,
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RegressionResult {
    pub prompt: String,
    pub expected: Option<String>,
    pub actual: Option<String>,
    pub passed: bool,
}

pub fn run_regressions(ranking: &RankingDocument) -> Result<Vec<RegressionResult>, String> {
    let cases: Vec<RegressionCase> = serde_json::from_str(include_str!("../resources/router-cases.v1.json"))
        .map_err(|error| error.to_string())?;
    Ok(cases.into_iter().map(|case| {
        let task = classify_task(&case.prompt);
        let actual = entries_for_task(ranking, task).into_iter().find(|entry| {
            let id = format!("{}:{}", entry.provider_id, entry.model_id);
            case.available.contains(&id) && has_budget(if case.exhausted.contains(&id) { 90 } else { 0 }, Some(100))
        }).map(|entry| format!("{}:{}", entry.provider_id, entry.model_id));
        let passed = task == case.task && actual == case.expected;
        RegressionResult { prompt: case.prompt, expected: case.expected, actual, passed }
    }).collect())
}

#[cfg(test)]
mod regression_tests {
    use super::*;

    #[test]
    fn bundled_router_cases() {
        let ranking: RankingDocument = serde_json::from_str(include_str!("../resources/ranking.v1.json")).unwrap();
        for result in run_regressions(&ranking).unwrap() {
            assert!(result.passed, "{}: expected {:?}, got {:?}", result.prompt, result.expected, result.actual);
        }
    }

    #[test]
    fn budget_boundary() {
        assert!(has_budget(89, Some(100)));
        assert!(!has_budget(90, Some(100)));
        assert!(has_budget(u64::MAX, None));
    }

    #[test]
    fn lightweight_tasks_prefer_more_headroom_when_quality_is_close() {
        let busy = budget_adjusted_score(0.85, "writing", 80, Some(100));
        let free = budget_adjusted_score(0.80, "writing", 0, Some(100));
        assert!(free > busy);
        assert!(budget_adjusted_score(0.85, "reasoning", 80, Some(100)) > 0.80);
        assert_eq!(budget_adjusted_score(0.85, "writing", 80, None), 0.85);
    }
}
