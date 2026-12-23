use serde_json::Value;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::time::Duration;
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::Command;

#[derive(Debug)]
pub struct ScanResult {
    pub installed: bool,
    pub endpoint_connected: bool,
    pub models: Vec<String>,
    pub detail: String,
}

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
        let local = PathBuf::from(local);
        candidates.extend([
            // The Windows desktop app bundles its own CLI outside PATH.
            local.join("Programs/ai.opencode.desktop/resources/opencode-cli.exe"),
            local.join("Programs/OpenCode/resources/opencode-cli.exe"),
            local.join("Programs/OpenCode/opencode.exe"),
            local.join("Microsoft/WinGet/Links/opencode.exe"),
        ]);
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
    models.sort();
    models
}

pub fn parse_api_models(value: &Value) -> Vec<String> {
    let mut models = Vec::new();
    if let Some(items) = value.as_array() {
        for item in items {
            let provider = item
                .get("providerID")
                .or_else(|| item.get("providerId"))
                .and_then(Value::as_str);
            let id = item.get("id").and_then(Value::as_str);
            if let Some(id) = id {
                let full_id = if id.contains('/') {
                    id.to_owned()
                } else if let Some(provider) = provider {
                    format!("{provider}/{id}")
                } else {
                    id.to_owned()
                };
                if full_id.contains('/') && !models.contains(&full_id) {
                    models.push(full_id);
                }
            }
        }
    } else if let Some(groups) = value.as_object() {
        for (provider, group) in groups {
            let Some(entries) = group.as_object() else {
                continue;
            };
            for (key, model) in entries {
                let id = model.get("id").and_then(Value::as_str).unwrap_or(key);
                let full_id = if id.contains('/') {
                    id.to_owned()
                } else {
                    format!("{provider}/{id}")
                };
                if !models.contains(&full_id) {
                    models.push(full_id);
                }
            }
        }
    }
    models.sort();
    models
}

pub async fn endpoint_models(
    client: &reqwest::Client,
    base_url: &str,
) -> Result<Vec<String>, String> {
    let base_url = base_url.trim().trim_end_matches('/');
    let info_url = format!("{base_url}/api/info");
    let info = client
        .get(&info_url)
        .timeout(Duration::from_millis(900))
        .send()
        .await
        .map_err(|error| {
            if error.is_timeout() {
                "OpenCode endpoint nie odpowiedział na czas.".to_owned()
            } else {
                "OpenCode endpoint jest niedostępny.".to_owned()
            }
        })?;
    if !info.status().is_success() {
        return Err(if info.status() == reqwest::StatusCode::UNAUTHORIZED {
            "OpenCode działa, ale endpoint wymaga uwierzytelnienia. Użyję lokalnego CLI, jeśli jest dostępne.".into()
        } else {
            format!("OpenCode endpoint zwrócił HTTP {}.", info.status())
        });
    }
    let response = client
        .get(format!("{base_url}/api/model"))
        .timeout(Duration::from_secs(2))
        .send()
        .await
        .map_err(|_| "OpenCode nie zwrócił modeli API.".to_owned())?;
    if !response.status().is_success() {
        return Err(format!(
            "OpenCode API modeli zwróciło HTTP {}.",
            response.status()
        ));
    }
    let value: Value = response
        .json()
        .await
        .map_err(|_| "OpenCode zwrócił nieprawidłowy format JSON modeli.".to_owned())?;
    Ok(parse_api_models(&value))
}

pub async fn scan(
    client: &reqwest::Client,
    base_url: &str,
    executable: Option<&Path>,
) -> ScanResult {
    let resolved = resolve_executable(executable).ok();
    match endpoint_models(client, base_url).await {
        Ok(models) => ScanResult {
            installed: resolved.is_some(),
            endpoint_connected: true,
            detail: format!(
                "Połączono z lokalnym serwerem OpenCode · {} modeli",
                models.len()
            ),
            models,
        },
        Err(endpoint_error) => {
            if let Some(path) = resolved {
                match models(Some(&path)).await {
                    Ok(models) => ScanResult {
                        installed: true,
                        endpoint_connected: false,
                        detail: if models.is_empty() {
                            format!("Wykryto OpenCode ({}) · brak modeli", path.display())
                        } else {
                            format!("Połączono przez OpenCode CLI · {} modeli", models.len())
                        },
                        models,
                    },
                    Err(error) => ScanResult {
                        installed: true,
                        endpoint_connected: false,
                        models: Vec::new(),
                        detail: format!(
                            "Wykryto OpenCode, ale nie udało się odczytać modeli: {error}"
                        ),
                    },
                }
            } else {
                ScanResult {
                    installed: false,
                    endpoint_connected: false,
                    models: Vec::new(),
                    detail: if endpoint_error.contains("wymaga uwierzytelnienia") {
                        endpoint_error
                    } else {
                        "Nie znaleziono OpenCode.".into()
                    },
                }
            }
        }
    }
}

pub async fn start_service(executable: Option<&Path>) -> Result<(), String> {
    let mut command = Command::new(resolve_executable(executable)?);
    command
        .args(["service", "start"])
        .stdin(Stdio::null())
        .kill_on_drop(true);
    let output = tokio::time::timeout(Duration::from_secs(20), command.output())
        .await
        .map_err(|_| "Uruchamianie usługi OpenCode przekroczyło limit czasu.".to_owned())?
        .map_err(|_| "Nie udało się uruchomić usługi OpenCode.".to_owned())?;
    if output.status.success() {
        Ok(())
    } else {
        Err("OpenCode nie uruchomił usługi. Spróbuj otworzyć OpenCode ręcznie.".into())
    }
}

pub async fn generate_http(
    client: &reqwest::Client,
    base_url: &str,
    model: &str,
    prompt: &str,
) -> Result<String, String> {
    let (provider_id, model_id) = model
        .split_once('/')
        .ok_or_else(|| "Model OpenCode ma nieprawidłowy identyfikator.".to_owned())?;
    let response = client.post(format!("{}/api/experimental/generate/text", base_url.trim_end_matches('/')))
        .timeout(Duration::from_secs(180))
        .json(&serde_json::json!({ "prompt": prompt, "model": { "providerID": provider_id, "id": model_id } }))
        .send().await.map_err(|_| "Nie udało się wysłać zadania do serwera OpenCode.".to_owned())?;
    if !response.status().is_success() {
        return Err(if response.status() == reqwest::StatusCode::UNAUTHORIZED {
            "OpenCode endpoint wymaga uwierzytelnienia. Uruchom przez lokalne CLI lub skonfiguruj dostęp.".into()
        } else {
            format!("OpenCode API zwróciło HTTP {}.", response.status())
        });
    }
    let value: Value = response
        .json()
        .await
        .map_err(|_| "OpenCode zwrócił nieprawidłową odpowiedź.".to_owned())?;
    value
        .pointer("/data/text")
        .and_then(Value::as_str)
        .filter(|text| !text.is_empty())
        .map(str::to_owned)
        .ok_or_else(|| "OpenCode nie zwrócił tekstu odpowiedzi.".into())
}

pub fn provider_login_command(provider_id: &str) -> Result<&'static str, String> {
    match provider_id {
        "openai" => Ok("opencode auth login openai"),
        "chatgpt" => Ok("opencode auth login openai"),
        "google" => Ok("opencode auth login google"),
        "gemini-account" => Ok("opencode auth login google"),
        "xai" => Ok("opencode auth login xai"),
        "grok-account" => Ok("opencode auth login xai"),
        "anthropic" => Ok("claude auth login && opencode auth login claude-agent"),
        "claude-account" => Ok("claude auth login && opencode auth login claude-agent"),
        "mistral" => Ok("opencode auth login mistral"),
        "deepseek" => Ok("opencode auth login deepseek"),
        "openrouter" => Ok("opencode auth login openrouter"),
        "moonshotai" => Ok("opencode auth login moonshotai"),
        "nous" => Ok("opencode auth login nous"),
        "inception" => Ok("opencode auth login inception"),
        "github-copilot" => Ok("opencode auth login github-copilot"),
        _ => Err("Wybierz obsługiwanego dostawcę OpenCode.".into()),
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
            .args(["-e", "sh", "-lc", &command])
            .spawn();
        if launch.is_err() {
            std::process::Command::new("xterm")
                .args(["-e", "sh", "-lc", &command])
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
        value
            .chars()
            .rev()
            .scan(0usize, |used, character| {
                let next = character.len_utf16();
                if *used + next > units {
                    None
                } else {
                    *used += next;
                    Some(character)
                }
            })
            .collect::<Vec<_>>()
            .into_iter()
            .rev()
            .collect()
    }
    fn head_and_tail(value: &str, units: usize) -> String {
        if value.encode_utf16().count() <= units {
            return value.to_owned();
        }
        const MARKER: &str = "\n[…]\n";
        if units <= MARKER.encode_utf16().count() {
            return tail(value, units);
        }
        let head_units = units.saturating_mul(2) / 3;
        let mut used = 0;
        let head: String = value
            .chars()
            .take_while(|character| {
                let next = character.len_utf16();
                if used + next > head_units {
                    false
                } else {
                    used += next;
                    true
                }
            })
            .collect();
        let tail_units =
            units.saturating_sub(head.encode_utf16().count() + MARKER.encode_utf16().count());
        format!("{head}{MARKER}{}", tail(value, tail_units))
    }

    let context_budget = max_utf16.min(3_000);
    let context = head_and_tail(context, context_budget);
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
        // A task's beginning usually contains its goal and constraints, while its end
        // often carries acceptance criteria or the newest error. Preserve both for user
        // turns instead of sending only the tail of a long prompt.
        let content_budget = entry_budget.saturating_sub(role.encode_utf16().count() + 4);
        let content = if role == "user" {
            head_and_tail(content, content_budget)
        } else {
            tail(content, content_budget)
        };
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

pub fn agent_for_mode(code_mode: bool) -> &'static str {
    if code_mode {
        "build"
    } else {
        "plan"
    }
}

pub fn idle_timeout_for_agent(agent: &str) -> Duration {
    if agent == "build" {
        Duration::from_secs(30 * 60)
    } else {
        Duration::from_secs(5 * 60)
    }
}

pub fn event(value: &Value) -> (Option<String>, u64, Option<crate::domain::ChatActivity>) {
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
    let activity = if value.get("type").and_then(Value::as_str) == Some("tool_use") {
        let part = value.get("part");
        let state = part.and_then(|part| part.get("state"));
        let tool = activity_string(part, "tool").unwrap_or("tool");
        let title = activity_string(state, "title").unwrap_or(tool);
        let detail = state.and_then(|state| state.pointer("/input/command")).and_then(Value::as_str)
            .or_else(|| state.and_then(|state| state.pointer("/input/filePath")).and_then(Value::as_str))
            .map(|value| safe_activity_text(value, 1000));
        let output = activity_string(state, "output").map(|value| safe_activity_text(value, 2000));
        Some(crate::domain::ChatActivity {
            id: activity_string(part, "callID").unwrap_or("").to_owned(),
            tool: tool.to_owned(),
            title: title.chars().take(180).collect(),
            detail,
            output,
        })
    } else { None };
    (text, tokens, activity)
}

fn activity_string<'a>(value: Option<&'a Value>, key: &str) -> Option<&'a str> {
    value.and_then(|value| value.get(key)).and_then(Value::as_str)
}

fn safe_activity_text(text: &str, max_chars: usize) -> String {
    let bounded: String = text.chars().take(max_chars).collect();
    regex::Regex::new(r"(?i)(api[_-]?key|token|password|secret)\s*[:=]\s*([^\s,;]+)")
        .map(|pattern| pattern.replace_all(&bounded, "$1=[ukryto]").into_owned())
        .unwrap_or(bounded)
}

fn generation_error(value: &Value) -> String {
    let kind = value
        .pointer("/error/type")
        .and_then(Value::as_str)
        .unwrap_or_default();
    match kind {
        "provider.free-limit" | "provider.ratelimit" => {
            "OpenCode odrzucił żądanie: limit dostawcy został wyczerpany (HTTP 429). Wybierz inny model albo połącz w OpenCode dostawcę z własnym dostępem.".into()
        }
        "provider.auth" | "provider_auth" => {
            "OpenCode nie ma aktywnego logowania do tego dostawcy. Zaloguj go w OpenCode i ponów próbę.".into()
        }
        _ => value.pointer("/error/message").and_then(Value::as_str)
            .filter(|message| !message.trim().is_empty())
            .map(|message| format!("OpenCode: {}", message.chars().take(400).collect::<String>()))
            .unwrap_or_else(|| "OpenCode zgłosił błąd podczas generowania odpowiedzi.".into()),
    }
}

pub async fn generate<F>(
    executable: Option<&Path>,
    model: &str,
    prompt: &str,
    agent: &str,
    working_directory: Option<&Path>,
    stopped: &mut tokio::sync::watch::Receiver<bool>,
    mut emit: F,
) -> Result<(String, u64), String>
where
    F: FnMut(&str, Option<crate::domain::ChatActivity>) -> Result<(), String>,
{
    if prompt.encode_utf16().count() > 16000 {
        return Err("Rozmowa jest zbyt długa dla wywołania OpenCode. Otwórz nowy czat.".into());
    }
    let mut child = Command::new(resolve_executable(executable)?)
        .args([
            "run", "--format", "json", "--agent", agent, "--model", model, "--", prompt,
        ])
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .kill_on_drop(true)
        .current_dir(working_directory.unwrap_or_else(|| Path::new(".")))
        .spawn()
        .map_err(|_| "Nie można uruchomić OpenCode.".to_owned())?;
    let stdout = child.stdout.take().ok_or("Brak wyjścia OpenCode.")?;
    let mut lines = BufReader::new(stdout).lines();
    let mut output = String::new();
    let mut tokens = 0u64;
    let idle_timeout = idle_timeout_for_agent(agent);
    let timeout_message = if agent == "build" {
        "OpenCode Build nie zgłosił postępu przez 30 minut."
    } else {
        "OpenCode nie zgłosił postępu przez 5 minut."
    };
    let read = async {
        loop {
            let Some(line) = tokio::time::timeout(idle_timeout, lines.next_line())
                .await
                .map_err(|_| timeout_message.to_owned())?
                .map_err(|error| error.to_string())?
            else {
                break;
            };
            if let Ok(value) = serde_json::from_str::<Value>(&line) {
                let (text, count, activity) = event(&value);
                tokens = tokens.saturating_add(count);
                if let Some(text) = text {
                    emit(&text, None)?;
                    output.push_str(&text);
                }
                if let Some(activity) = activity { emit("", Some(activity))?; }
                if value.get("type").and_then(Value::as_str) == Some("error") {
                    return Err(generation_error(&value));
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
        result = read => result,
    }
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
        assert_eq!(
            provider_login_command("xai").unwrap(),
            "opencode auth login xai"
        );
        assert_eq!(provider_login_command("mistral").unwrap(), "opencode auth login mistral");
        assert_eq!(provider_login_command("deepseek").unwrap(), "opencode auth login deepseek");
        assert_eq!(provider_login_command("openrouter").unwrap(), "opencode auth login openrouter");
        assert_eq!(provider_login_command("moonshotai").unwrap(), "opencode auth login moonshotai");
        assert_eq!(provider_login_command("github-copilot").unwrap(), "opencode auth login github-copilot");
        assert!(provider_login_command("anthropic")
            .unwrap()
            .contains("claude auth login"));
        assert!(provider_login_command("unsupported").is_err());
    }

    #[test]
    fn code_mode_uses_build_while_regular_chat_stays_read_only() {
        assert_eq!(agent_for_mode(true), "build");
        assert_eq!(agent_for_mode(false), "plan");
    }

    #[test]
    fn build_has_longer_idle_timeout_than_plan() {
        assert_eq!(
            idle_timeout_for_agent("build"),
            Duration::from_secs(30 * 60)
        );
        assert_eq!(idle_timeout_for_agent("plan"), Duration::from_secs(5 * 60));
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
    fn retains_the_goal_and_acceptance_criteria_of_a_long_user_turn() {
        let turns = vec![(
            "user".into(),
            format!(
                "CEL: napraw logowanie.{}KRYTERIUM: uruchom testy.",
                "x".repeat(500)
            ),
        )];
        let prompt = bounded_prompt("", &turns, 120);
        assert!(prompt.contains("CEL: napraw logowanie."));
        assert!(prompt.contains("KRYTERIUM: uruchom testy."));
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
    fn extracts_tool_activity_without_exposing_unbounded_output() {
        let (_, _, activity) = event(&serde_json::json!({"type":"tool_use","part":{"callID":"call-1","tool":"bash","state":{"title":"Uruchom testy","input":{"command":"cargo test"},"output":"ok"}}}));
        let activity = activity.unwrap();
        assert_eq!(activity.tool, "bash");
        assert_eq!(activity.title, "Uruchom testy");
        assert_eq!(activity.detail.as_deref(), Some("cargo test"));
        assert_eq!(activity.output.as_deref(), Some("ok"));
    }

    #[test]
    fn explains_opencode_free_usage_limit() {
        let error = generation_error(
            &serde_json::json!({"type":"error","error":{"type":"provider.free-limit","message":"Free usage limit reached","status":429}}),
        );
        assert!(error.contains("limit dostawcy został wyczerpany"));
        assert!(error.contains("HTTP 429"));
        assert!(error.contains("Wybierz inny model"));
    }

    #[test]
    fn maps_api_models_from_grouped_and_flat_responses() {
        let grouped = serde_json::json!({"openai": {"gpt-4.1": {"id":"gpt-4.1"}}, "google": {"gemini": {"id":"vendor/gemini"}}});
        assert_eq!(
            parse_api_models(&grouped),
            vec!["openai/gpt-4.1", "vendor/gemini"]
        );
        let flat = serde_json::json!([{"id":"claude-3","providerID":"anthropic"}]);
        assert_eq!(parse_api_models(&flat), vec!["anthropic/claude-3"]);
    }

    #[test]
    fn executable_override_requires_an_existing_file() {
        assert!(resolve_executable(Some(Path::new("this-file-does-not-exist-opencode"))).is_err());
        let current = std::env::current_exe().unwrap();
        assert_eq!(resolve_executable(Some(&current)).unwrap(), current);
    }
}
