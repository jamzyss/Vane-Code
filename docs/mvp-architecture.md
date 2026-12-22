# SmartRouter — architektura MVP (kroki 1–2)

## Pytania przed implementacją

1. Których dostawców API uruchamiamy w pierwszej wersji: OpenAI, Anthropic, Google Gemini? Proponuję zacząć od OpenAI + Ollama, a pozostałych dodać po ustabilizowaniu wspólnego interfejsu.
2. Czy ranking może być początkowo dostarczany jako wersjonowany plik JSON w aplikacji, z możliwością późniejszego pobrania aktualizacji? Proponuję tak — ranking nie będzie zaszyty w logice routera.
3. Czy w MVP wystarczy lokalne przechowywanie historii czatu bez synchronizacji? Proponuję SQLite wyłącznie na urządzeniu.

Poniższy szkic przyjmuje te domyślne warianty i nie obejmuje jeszcze kodu dostawców ani bootstrappera instalatora.

## Proponowana struktura

```text
smartrouter/
├─ src/                              # React + TypeScript
│  ├─ app/
│  │  ├─ App.tsx
│  │  └─ routes.tsx
│  ├─ components/
│  │  ├─ chat/                       # ChatView, Composer, MessageList
│  │  ├─ routing/                    # RouteDecision chip + wyjaśnienie
│  │  └─ providers/                  # status i formularz konfiguracji
│  ├─ features/
│  │  ├─ chat/
│  │  ├─ onboarding/
│  │  └─ settings/
│  ├─ lib/                           # invoke(), typy DTO, walidacja UI
│  ├─ styles/
│  └─ main.tsx
├─ src-tauri/
│  ├─ capabilities/default.json
│  ├─ icons/
│  ├─ migrations/
│  ├─ resources/ranking.v1.json      # początkowe dane, aktualizowalne
│  ├─ src/
│  │  ├─ main.rs
│  │  ├─ lib.rs
│  │  ├─ commands/                   # cienka warstwa Tauri
│  │  ├─ domain/                     # typy wiadomości, zadania i rankingu
│  │  ├─ providers/                  # trait + openai/ollama
│  │  ├─ router/                     # klasyfikacja, filtrowanie, wybór
│  │  ├─ storage/                    # SQLite i migracje
│  │  └─ secrets/                    # keyring; bez sekretów w SQLite
│  ├─ Cargo.toml
│  └─ tauri.conf.json
├─ package.json
└─ README.md
```

## Crate’y Rust

Minimalny zestaw dla kroku 1–2:

```toml
[dependencies]
tauri = { version = "2", features = [] }
async-trait = "0.1"
serde = { version = "1", features = ["derive"] }
serde_json = "1"
thiserror = "2"
tokio = { version = "1", features = ["rt-multi-thread", "macros", "sync", "time"] }
reqwest = { version = "0.12", default-features = false, features = ["json", "stream", "rustls-tls"] }
futures-util = "0.3"
rusqlite = { version = "0.32", features = ["bundled"] }
keyring = { version = "3", features = ["windows-native"] }
uuid = { version = "1", features = ["v4", "serde"] }
chrono = { version = "0.4", features = ["serde", "clock"] }
```

`tauri-plugin-shell`, updater, dialog i autostart nie są potrzebne do tych kroków. Włączyć tylko wtedy, gdy pojawi się konkretna funkcja wymagająca pluginu. `rusqlite/bundled` upraszcza dystrybucję SQLite; `keyring` przechowuje klucze w magazynie poświadczeń Windows, a nie w bazie. `aes-gcm` nie jest potrzebny do samego przechowywania kluczy w Credential Managerze; dodanie go wymaga osobnego projektu zarządzania kluczem szyfrującym.

## Szkic interfejsu dostawcy

Interfejs jest asynchroniczny i strumieniuje fragmenty odpowiedzi. Implementacje otrzymują jawnie przekazany sekret, pobrany przez warstwę `secrets`; nie powinny samodzielnie czytać bazy ani magazynu poświadczeń.

```rust
use async_trait::async_trait;
use futures_util::Stream;
use serde::{Deserialize, Serialize};
use std::{pin::Pin, time::Duration};

pub type ProviderStream =
    Pin<Box<dyn Stream<Item = Result<StreamEvent, ProviderError>> + Send>>;

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct ModelId(pub String);

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct ChatMessage {
    pub role: String,
    pub content: String,
}

#[derive(Clone, Debug)]
pub struct SendRequest {
    pub model: ModelId,
    pub messages: Vec<ChatMessage>,
    pub temperature: Option<f32>,
}

/// Ujednolicona odpowiedź HTTP; parser konkretnego dostawcy odczytuje jej strumień.
pub struct ProviderResponse {
    pub http: reqwest::Response,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub enum StreamEvent {
    TextDelta(String),
    Finished { input_tokens: Option<u64>, output_tokens: Option<u64> },
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct UsageAndLimits {
    pub remaining_fraction: Option<f32>,
    pub reset_at: Option<String>,
    pub source: UsageSource,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub enum UsageSource {
    ProviderReported,
    LocalEstimate,
    Unknown,
}

#[derive(Debug, thiserror::Error)]
pub enum ProviderError {
    #[error("provider request failed: {0}")]
    Request(String),
    #[error("authentication failed")]
    Authentication,
    #[error("model is unavailable: {0}")]
    ModelUnavailable(String),
    #[error("response could not be decoded: {0}")]
    Decode(String),
}

#[async_trait]
pub trait Provider: Send + Sync {
    fn id(&self) -> &'static str;
    async fn list_models(&self) -> Result<Vec<ModelId>, ProviderError>;
    async fn send_task(
        &self,
        request: SendRequest,
        api_key: Option<&str>,
        timeout: Duration,
    ) -> Result<ProviderResponse, ProviderError>;
    fn read_response(&self, response: ProviderResponse) -> ProviderStream;
    async fn get_usage_and_limits(
        &self,
        api_key: Option<&str>,
    ) -> Result<UsageAndLimits, ProviderError>;
}
```

Ollama może przyjmować `api_key: None` i bazowy URL z walidowanej konfiguracji. Nie każdy dostawca udostępnia limity przez API, dlatego brak danych jest reprezentowany jako `Unknown`, a router nie powinien udawać, że zna pozostały limit.

## Dane rankingu

Ranking przechowujemy jako dane z wersją schematu. W MVP plik JSON ładowany przy starcie wystarczy; SQLite przechowuje konfigurację czatów i może później przyjąć kopię rankingu oraz głosy. Router zależy od `RankingRepository`, nie od konkretnego pliku lub bazy.

```json
{
  "schema_version": 1,
  "updated_at": "2026-01-01T00:00:00Z",
  "source": "bundled",
  "entries": [
    {
      "task_type": "coding",
      "provider_id": "ollama",
      "model_id": "qwen2.5-coder:7b",
      "score": 0.78,
      "sample_count": 0,
      "updated_at": "2026-01-01T00:00:00Z"
    }
  ]
}
```

Dozwolone typy zadań: `coding`, `design`, `image`, `reasoning`, `research`, `writing`, `other`. `score` jest znormalizowany do zakresu 0–1. Wartość początkowa musi być oznaczona źródłem i datą; UI nie powinno przedstawiać jej jako wyniku społeczności, jeśli `sample_count` wynosi zero.

Odpowiednik tabeli SQLite, gdy ranking będzie lokalnie aktualizowany:

```sql
CREATE TABLE ranking_entries (
  task_type TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  model_id TEXT NOT NULL,
  score REAL NOT NULL CHECK (score >= 0 AND score <= 1),
  sample_count INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (task_type, provider_id, model_id, source)
);
```

Wybór routera: sklasyfikuj zadanie, pobierz wpisy dla typu, odfiltruj modele skonfigurowane przez użytkownika, a następnie wybierz najwyższy wynik. Przy remisie użyj stałej, jawnej reguły (np. preferuj model lokalny, jeśli użytkownik włączył tę preferencję). Każdy wynik routingu powinien zwracać `model_id`, `score`, `reason` i status limitu, żeby UI mogło pokazać decyzję i umożliwić ręczną zmianę.
