use serde_json::Value;
use std::process::Stdio;
use std::time::Duration;
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::Command;

fn executable() -> &'static str {
    if cfg!(windows) { "opencode.exe" } else { "opencode" }
}

pub fn parse_models(text: &str) -> Vec<String> {
    let mut models = Vec::new();
    for line in text.lines().map(str::trim) {
        if line.contains('/') && !line.chars().any(char::is_whitespace)
            && !line.starts_with('/') && !models.iter().any(|m| m == line) {
            models.push(line.to_owned());
        }
    }
    models
}

pub async fn models() -> Result<Vec<String>, String> {
    let mut command = Command::new(executable());
    command.arg("models").stdin(Stdio::null()).kill_on_drop(true);
    let output = tokio::time::timeout(Duration::from_secs(30), command.output()).await
        .map_err(|_| "OpenCode nie odpowiedział na czas.".to_owned())?
        .map_err(|_| "Nie znaleziono aplikacji OpenCode w PATH.".to_owned())?;
    if !output.status.success() { return Err("OpenCode nie zwrócił listy modeli.".into()); }
    Ok(parse_models(&String::from_utf8_lossy(&output.stdout)))
}

pub fn event(value: &Value) -> (Option<String>, u64) {
    let text = if value.get("type").and_then(Value::as_str) == Some("text") {
        value.pointer("/part/text").and_then(Value::as_str).map(str::to_owned)
    } else { None };
    let tokens = if value.get("type").and_then(Value::as_str) == Some("step_finish") {
        ["input", "output"].iter().filter_map(|key| value.get("part")?.get("tokens")?.get(*key)?.as_u64()).sum()
    } else { 0 };
    (text, tokens)
}

pub async fn generate<F>(
    model: &str, prompt: &str, stopped: &mut tokio::sync::watch::Receiver<bool>, mut emit: F
) -> Result<(String, u64), String>
where F: FnMut(&str) -> Result<(), String> {
    if prompt.encode_utf16().count() > 16000 {
        return Err("Rozmowa jest zbyt długa dla wywołania OpenCode. Otwórz nowy czat.".into());
    }
    let mut child = Command::new(executable())
        .args(["run", "--format", "json", "--agent", "plan", "--model", model, "--", prompt])
        .stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::null())
        .kill_on_drop(true).spawn().map_err(|_| "Nie można uruchomić OpenCode.".to_owned())?;
    let stdout = child.stdout.take().ok_or("Brak wyjścia OpenCode.")?;
    let mut lines = BufReader::new(stdout).lines();
    let mut output = String::new();
    let mut tokens = 0u64;
    let read = async {
        while let Some(line) = lines.next_line().await.map_err(|e| e.to_string())? {
            if let Ok(value) = serde_json::from_str::<Value>(&line) {
                let (text, count) = event(&value);
                tokens = tokens.saturating_add(count);
                if let Some(text) = text { emit(&text)?; output.push_str(&text); }
                if value.get("type").and_then(Value::as_str) == Some("error") {
                    return Err("OpenCode zgłosił błąd podczas generowania.".to_owned());
                }
            }
        }
        let status = child.wait().await.map_err(|e| e.to_string())?;
        if !status.success() || output.is_empty() { return Err("OpenCode nie zwrócił odpowiedzi.".into()); }
        Ok((output, tokens))
    };
    tokio::select! {
        _ = stopped.changed() => Err("Generowanie zatrzymane.".into()),
        result = tokio::time::timeout(Duration::from_secs(180), read) =>
            result.map_err(|_| "OpenCode przekroczył limit czasu.".to_owned())?,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn parses_models_and_events() {
        assert_eq!(parse_models("openai/gpt\nopenai/gpt\nother/model\nnot a model"), vec!["openai/gpt", "other/model"]);
        assert_eq!(event(&serde_json::json!({"type":"text","part":{"text":"Hello"}})).0.as_deref(), Some("Hello"));
        assert_eq!(event(&serde_json::json!({"type":"step_finish","part":{"tokens":{"input":3,"output":5}}})).1, 8);
    }
}
