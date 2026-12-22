use serde_json::Value;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::time::Duration;
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::Command;

pub fn find_executable() -> Option<PathBuf> {
    let exe = if cfg!(windows) {
        "opencode.exe"
    } else {
        "opencode"
    };
    if let Some(paths) = std::env::var_os("PATH") {
        for dir in std::env::split_paths(&paths) {
            let candidate = dir.join(exe);
            if candidate.is_file() {
                return Some(candidate);
            }
            #[cfg(windows)]
            for suffix in [".cmd", ".bat"] {
                let candidate = dir.join(format!("opencode{suffix}"));
                if candidate.is_file() {
                    return Some(candidate);
                }
            }
        }
    }
    let mut candidates = Vec::new();
    if let Some(home) =
        std::env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" }).map(PathBuf::from)
    {
        candidates.extend([
            home.join(".opencode/bin").join(exe),
            home.join(".local/bin").join(exe),
        ]);
        #[cfg(windows)]
        candidates.push(home.join("AppData/Roaming/npm/opencode.cmd"));
    }
    #[cfg(windows)]
    if let Some(local) = std::env::var_os("LOCALAPPDATA") {
        candidates.push(PathBuf::from(&local).join("Programs/OpenCode/opencode.exe"));
        candidates.push(PathBuf::from(local).join("Microsoft/WinGet/Links/opencode.exe"));
    }
    #[cfg(target_os = "macos")]
    candidates.extend([
        PathBuf::from("/opt/homebrew/bin/opencode"),
        PathBuf::from("/usr/local/bin/opencode"),
    ]);
    #[cfg(target_os = "linux")]
    candidates.extend([
        PathBuf::from("/usr/local/bin/opencode"),
        PathBuf::from("/usr/bin/opencode"),
    ]);
    candidates.into_iter().find(|candidate| candidate.is_file())
}

pub fn resolve_executable(override_path: Option<&Path>) -> Result<PathBuf, String> {
    if let Some(path) = override_path.filter(|path| !path.as_os_str().is_empty()) {
        return if path.is_file() {
            Ok(path.to_owned())
        } else {
            Err("Nie znaleziono wskazanej binarki OpenCode.".into())
        };
    }
    find_executable().ok_or_else(|| {
        "Nie znaleziono OpenCode. Zainstaluj aplikację lub wskaż jej plik wykonywalny.".into()
    })
}

pub fn parse_models(text: &str) -> Vec<String> {
    let mut models = Vec::new();
    for line in text.lines().map(str::trim) {
        if line.contains('/')
            && !line.chars().any(char::is_whitespace)
            && !line.starts_with('/')
            && !models.iter().any(|m| m == line)
        {
            models.push(line.to_owned());
        }
    }
    models
}

pub fn provider_login_command(provider_id: &str) -> Result<&'static str, String> {
    match provider_id {
        "openai" => Ok("opencode auth login openai"),
        "google" => Ok("opencode auth login google"),
        "anthropic" => Ok("claude auth login && opencode auth login claude-agent"),
        _ => Err("Wybierz OpenAI, Claude lub Gemini.".into()),
    }
}

pub fn begin_provider_login(provider_id: &str, executable: Option<&Path>) -> Result<(), String> {
    let command = provider_login_command(provider_id)?;
    let executable = resolve_executable(executable)?;
    let executable = format!("\"{}\"", executable.display());
    let command = command.replace("opencode ", &format!("{executable} "));

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        let mut terminal = std::process::Command::new("cmd.exe");
        terminal.args(["/K", &command]).creation_flags(0x0000_0010);
        terminal
            .spawn()
            .map_err(|error| format!("Nie udało się otworzyć logowania w terminalu: {error}"))?;
        return Ok(());
    }

    #[cfg(target_os = "macos")]
    {
        let script = format!("tell application \"Terminal\" to do script \"{command}\"");
        std::process::Command::new("osascript")
            .args(["-e", &script])
            .spawn()
            .map_err(|error| format!("Nie udało się otworzyć Terminala: {error}"))?;
        return Ok(());
    }

    #[cfg(target_os = "linux")]
    {
        let launch = std::process::Command::new("x-terminal-emulator")
            .args(["-e", "sh", "-lc", command])
            .spawn();
        if launch.is_err() {
            std::process::Command::new("xterm")
                .args(["-e", "sh", "-lc", command])
                .spawn()
                .map_err(|error| {
                    format!("Zainstaluj emulator terminala, aby dokończyć logowanie: {error}")
                })?;
        }
        return Ok(());
    }

    #[allow(unreachable_code)]
    Err("Logowanie dostawcy nie jest dostępne na tej platformie.".into())
}

pub async fn models(executable: Option<&Path>) -> Result<Vec<String>, String> {
    let mut command = Command::new(resolve_executable(executable)?);
    command
        .arg("models")
        .stdin(Stdio::null())
        .kill_on_drop(true);
    let output = tokio::time::timeout(Duration::from_secs(30), command.output())
        .await
        .map_err(|_| "OpenCode nie odpowiedział na czas.".to_owned())?
        .map_err(|_| "Nie znaleziono aplikacji OpenCode w PATH.".to_owned())?;
    if !output.status.success() {
        return Err("OpenCode nie zwrócił listy modeli.".into());
    }
    Ok(parse_models(&String::from_utf8_lossy(&output.stdout)))
}

pub fn bounded_prompt(context: &str, turns: &[(String, String)], max_utf16: usize) -> String {
    fn tail(value: &str, units: usize) -> String {
        let mut kept = Vec::new();
        let mut used = 0;
        for character in value.chars().rev() {
            let next = character.len_utf16();
            if used + next > units {
                break;
            }
            kept.push(character);
            used += next;
        }
        kept.into_iter().rev().collect()
    }

    let context_budget = max_utf16.min(3_000);
    let context = tail(context, context_budget);
    let header = if context.is_empty() {
        String::new()
    } else {
        format!(
            "Instrukcje i pamięć projektu:
{context}

"
        )
    };
    let mut budget = max_utf16.saturating_sub(header.encode_utf16().count());
    let mut selected = Vec::new();
    for (role, content) in turns.iter().rev() {
        let entry_budget = if selected.is_empty() { 8_000 } else { 2_500 }.min(budget);
        if entry_budget < 8 {
            break;
        }
        let content = tail(
            content,
            entry_budget.saturating_sub(role.encode_utf16().count() + 4),
        );
        let entry = format!(
            "{role}: {content}
"
        );
        let cost = entry.encode_utf16().count();
        if cost > budget {
            break;
        }
        budget -= cost;
        selected.push(entry);
    }
    selected.reverse();
    format!("{}{}", header, selected.concat())
}
pub fn event(value: &Value) -> (Option<String>, u64) {
    let text = if value.get("type").and_then(Value::as_str) == Some("text") {
        value
            .pointer("/part/text")
            .and_then(Value::as_str)
            .map(str::to_owned)
    } else {
        None
    };
    let tokens = if value.get("type").and_then(Value::as_str) == Some("step_finish") {
        ["input", "output"]
            .iter()
            .filter_map(|key| value.get("part")?.get("tokens")?.get(*key)?.as_u64())
            .sum()
    } else {
        0
    };
    (text, tokens)
}

pub async fn generate<F>(
    executable: Option<&Path>,
    model: &str,
    prompt: &str,
    stopped: &mut tokio::sync::watch::Receiver<bool>,
    mut emit: F,
) -> Result<(String, u64), String>
where
    F: FnMut(&str) -> Result<(), String>,
{
    if prompt.encode_utf16().count() > 16000 {
        return Err("Rozmowa jest zbyt długa dla wywołania OpenCode. Otwórz nowy czat.".into());
    }
    let mut child = Command::new(resolve_executable(executable)?)
        .args([
            "run", "--format", "json", "--agent", "plan", "--model", model, "--", prompt,
        ])
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .kill_on_drop(true)
        .spawn()
        .map_err(|_| "Nie można uruchomić OpenCode.".to_owned())?;
    let stdout = child.stdout.take().ok_or("Brak wyjścia OpenCode.")?;
    let mut lines = BufReader::new(stdout).lines();
    let mut output = String::new();
    let mut tokens = 0u64;
    let read = async {
        while let Some(line) = lines.next_line().await.map_err(|e| e.to_string())? {
            if let Ok(value) = serde_json::from_str::<Value>(&line) {
                let (text, count) = event(&value);
                tokens = tokens.saturating_add(count);
                if let Some(text) = text {
                    emit(&text)?;
                    output.push_str(&text);
                }
                if value.get("type").and_then(Value::as_str) == Some("error") {
                    return Err("OpenCode zgłosił błąd podczas generowania.".to_owned());
                }
            }
        }
        let status = child.wait().await.map_err(|e| e.to_string())?;
        if !status.success() || output.is_empty() {
            return Err("OpenCode nie zwrócił odpowiedzi.".into());
        }
        Ok((output, tokens))
    };
    tokio::select! {
        _ = stopped.changed() => Err("Generowanie zatrzymane.".into()),
        result = tokio::time::timeout(Duration::from_secs(180), read) =>
            result.map_err(|_| "OpenCode przekroczył limit czasu.".to_owned())?,
    }
}

pub fn launch(executable: Option<&Path>) -> Result<(), String> {
    let executable = resolve_executable(executable)?;
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        std::process::Command::new("cmd.exe")
            .args(["/K"])
            .arg(executable)
            .creation_flags(0x0000_0010)
            .spawn()
            .map_err(|error| format!("Nie udało się uruchomić OpenCode: {error}"))?;
    }
    #[cfg(target_os = "macos")]
    {
        let command = format!(
            "'{}'",
            executable.display().to_string().replace('\'', "'\\''")
        );
        let script = format!("tell application \"Terminal\" to do script \"{command}\"");
        std::process::Command::new("osascript")
            .args(["-e", &script])
            .spawn()
            .map_err(|error| format!("Nie udało się uruchomić Terminala: {error}"))?;
    }
    #[cfg(target_os = "linux")]
    {
        if std::process::Command::new("x-terminal-emulator")
            .arg("-e")
            .arg(&executable)
            .spawn()
            .is_err()
        {
            std::process::Command::new("xterm")
                .arg("-e")
                .arg(&executable)
                .spawn()
                .map_err(|error| {
                    format!("Nie udało się uruchomić terminala dla OpenCode: {error}")
                })?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn provider_login_launches_only_supported_account_flows() {
        assert_eq!(
            provider_login_command("openai").unwrap(),
            "opencode auth login openai"
        );
        assert_eq!(
            provider_login_command("google").unwrap(),
            "opencode auth login google"
        );
        assert!(provider_login_command("anthropic")
            .unwrap()
            .contains("claude auth login"));
        assert!(provider_login_command("unsupported").is_err());
    }

    #[test]
    fn retains_recent_turns_within_utf16_budget() {
        let turns = vec![
            ("user".into(), "stare pytanie".into()),
            ("assistant".into(), "stara odpowiedź".into()),
            ("user".into(), "najnowszy problem 🚀".into()),
        ];
        let prompt = bounded_prompt("zasady", &turns, 100);
        assert!(prompt.contains("najnowszy problem"));
        assert!(prompt.contains("zasady"));
        assert!(prompt.encode_utf16().count() <= 100);
    }

    #[test]
    fn parses_models_and_events() {
        assert_eq!(
            parse_models("openai/gpt\nopenai/gpt\nother/model\nnot a model"),
            vec!["openai/gpt", "other/model"]
        );
        assert_eq!(
            event(&serde_json::json!({"type":"text","part":{"text":"Hello"}}))
                .0
                .as_deref(),
            Some("Hello")
        );
        assert_eq!(
            event(
                &serde_json::json!({"type":"step_finish","part":{"tokens":{"input":3,"output":5}}})
            )
            .1,
            8
        );
    }

    #[test]
    fn executable_override_requires_an_existing_file() {
        assert!(resolve_executable(Some(Path::new("this-file-does-not-exist-opencode"))).is_err());
        let current = std::env::current_exe().unwrap();
        assert_eq!(resolve_executable(Some(&current)).unwrap(), current);
    }
}
