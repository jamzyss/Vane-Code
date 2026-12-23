use serde::{Deserialize, Serialize};

pub const IMAGE_MESSAGE_PREFIX: &str = "SMARTROUTER_IMAGE_V1\n";

pub fn is_generated_image(content: &str) -> bool {
    content.starts_with(IMAGE_MESSAGE_PREFIX)
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TesterResult {
    pub name: String,
    pub outcome: String,
    pub notes: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReleaseReview {
    pub version: String,
    #[serde(default)]
    pub changes: String,
    #[serde(default)]
    pub build_path: String,
    pub testers: Vec<TesterResult>,
    pub approved_at: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatSummary {
    pub id: String,
    pub title: String,
    pub updated_at: String,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatSearchResult {
    pub chat: ChatSummary,
    pub excerpt: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Message {
    pub id: String,
    pub role: String,
    pub content: String,
    pub model_id: Option<String>,
    pub task_type: Option<String>,
    pub created_at: String,
    pub route_reason: Option<String>,
    #[serde(default)]
    pub activities: Vec<ChatActivity>,
    #[serde(default)]
    pub attachments: Vec<ImageAttachment>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImageAttachment {
    pub name: String,
    pub mime_type: String,
    pub data: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderStatus {
    pub id: String,
    pub name: String,
    pub kind: String,
    pub connected: bool,
    pub connection_state: String,
    pub detail: String,
    pub remaining: Option<f32>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatDelta {
    pub chat_id: String,
    pub message_id: String,
    pub delta: String,
    pub done: bool,
    pub model_id: Option<String>,
    pub task_type: Option<String>,
    pub reason: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub activity: Option<ChatActivity>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub comparison_id: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatActivity {
    pub id: String,
    pub tool: String,
    pub title: String,
    pub detail: Option<String>,
    pub output: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelOption {
    pub provider_id: String,
    pub model_id: String,
    pub score: f32,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct RankingDocument {
    pub schema_version: u32,
    pub updated_at: String,
    pub source: String,
    pub entries: Vec<RankingEntry>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct RankingEntry {
    pub task_type: String,
    pub provider_id: String,
    pub model_id: String,
    pub score: f32,
    #[serde(default)]
    pub sample_count: u64,
    pub updated_at: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source_url: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source_label: Option<String>,
}
