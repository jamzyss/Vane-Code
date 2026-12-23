use super::{
    ChatMessage, ModelId, Provider, ProviderError, ProviderResponse, ProviderStream, SendRequest,
};
use async_trait::async_trait;
use futures_util::StreamExt;
use std::time::Duration;

pub struct OpenAiProvider {
    client: reqwest::Client,
    base_url: &'static str,
    provider_id: &'static str,
}

impl OpenAiProvider {
    pub fn new(client: reqwest::Client) -> Self {
        Self {
            client,
            base_url: "https://api.openai.com/v1",
            provider_id: "openai",
        }
    }

    pub fn grok(client: reqwest::Client) -> Self {
        Self {
            client,
            base_url: "https://api.grok.com/v1",
            provider_id: "xai",
        }
    }
}

#[async_trait]
impl Provider for OpenAiProvider {
    async fn list_models(&self, api_key: Option<&str>) -> Result<Vec<ModelId>, ProviderError> {
        let key = api_key.ok_or(ProviderError::Authentication)?;
        let endpoint = if self.provider_id == "xai" {
            "language-models"
        } else {
            "models"
        };
        let response = self
            .client
            .get(format!("{}/{endpoint}", self.base_url))
            .bearer_auth(key)
            .send()
            .await
            .map_err(|error| ProviderError::Request(error.to_string()))?;
        let status = response.status();
        if !status.is_success() {
            return Err(ProviderError::Request(format!("HTTP {status}")));
        }
        let body: serde_json::Value = response
            .json()
            .await
            .map_err(|error| ProviderError::Decode(error.to_string()))?;
        let models = body
            .get(if self.provider_id == "xai" {
                "models"
            } else {
                "data"
            })
            .and_then(serde_json::Value::as_array)
            .into_iter()
            .flatten()
            .filter_map(|item| {
                item.get("id")
                    .and_then(serde_json::Value::as_str)
                    .map(str::to_owned)
            })
            .map(ModelId)
            .collect();
        Ok(models)
    }

    async fn send_task(
        &self,
        request: SendRequest,
        api_key: Option<&str>,
        timeout: Duration,
    ) -> Result<ProviderResponse, ProviderError> {
        let key = api_key.ok_or(ProviderError::Authentication)?;
        let messages: Vec<serde_json::Value> = request.messages.iter().map(|message| {
            let content = if message.images.is_empty() {
                serde_json::Value::String(message.content.clone())
            } else {
                let mut blocks = vec![serde_json::json!({"type":"text","text":message.content})];
                blocks.extend(message.images.iter().map(|image| serde_json::json!({
                    "type":"image_url","image_url":{"url":format!("data:{};base64,{}",image.mime_type,image.data)}
                })));
                serde_json::Value::Array(blocks)
            };
            serde_json::json!({"role":message.role,"content":content})
        }).collect();
        let mut body = serde_json::json!({
            "model": request.model.0,
            "messages": messages,
            "stream": true,
            "temperature": request.temperature.unwrap_or(0.7)
        });
        if self.provider_id == "openai" {
            body["stream_options"] = serde_json::json!({ "include_usage": true });
        }
        let response = self
            .client
            .post(format!("{}/chat/completions", self.base_url))
            .bearer_auth(key)
            .timeout(timeout)
            .json(&body)
            .send()
            .await
            .map_err(|error| ProviderError::Request(error.to_string()))?;
        let status = response.status();
        if !status.is_success() {
            let detail = response.text().await.unwrap_or_default();
            return Err(ProviderError::Request(format!(
                "HTTP {status}: {}",
                detail.chars().take(240).collect::<String>()
            )));
        }
        Ok(ProviderResponse { http: response })
    }

    fn read_response(&self, response: ProviderResponse) -> ProviderStream {
        let mut bytes = response.http.bytes_stream();
        Box::pin(async_stream::try_stream! {
            let mut buffer = super::LineBuffer::default();
            while let Some(chunk) = bytes.next().await {
                let chunk = chunk.map_err(|error| ProviderError::Request(error.to_string()))?;
                for line in buffer.push(&chunk)? {
                    if let Some(data) = line.trim().strip_prefix("data:").map(str::trim) {
                        if data == "[DONE]" { yield super::StreamEvent { delta: String::new(), done: true, input_tokens: None, output_tokens: None }; return; }
                        if data.is_empty() { continue; }
                        let value: serde_json::Value = serde_json::from_str(data).map_err(|error| ProviderError::Decode(error.to_string()))?;
                        if let Some(usage) = value.get("usage").filter(|v| !v.is_null()) {
                            yield super::StreamEvent { delta: String::new(), done: false,
                                input_tokens: usage.get("prompt_tokens").and_then(serde_json::Value::as_u64),
                                output_tokens: usage.get("completion_tokens").and_then(serde_json::Value::as_u64) };
                        }
                        if let Some(text) = value.pointer("/choices/0/delta/content").and_then(serde_json::Value::as_str) {
                            if !text.is_empty() { yield super::StreamEvent { delta: text.to_owned(), done: false, input_tokens: None, output_tokens: None }; }
                        }
                    }
                }
            }
            let tail = buffer.finish()?;
            if let Some(data) = tail.trim().strip_prefix("data:").map(str::trim) {
                if data == "[DONE]" { yield super::StreamEvent { delta: String::new(), done: true, input_tokens: None, output_tokens: None }; return; }
                if !data.is_empty() {
                    let value: serde_json::Value = serde_json::from_str(data).map_err(|error| ProviderError::Decode(error.to_string()))?;
                    if let Some(text) = value.pointer("/choices/0/delta/content").and_then(serde_json::Value::as_str) {
                        if !text.is_empty() { yield super::StreamEvent { delta: text.to_owned(), done: false, input_tokens: None, output_tokens: None }; }
                    }
                }
            }
            yield super::StreamEvent { delta: String::new(), done: true, input_tokens: None, output_tokens: None };
        })
    }
}

#[allow(dead_code)]
fn _request_shape_is_provider_neutral(_messages: Vec<ChatMessage>) {}
