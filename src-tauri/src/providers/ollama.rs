use super::{ModelId, Provider, ProviderError, ProviderResponse, ProviderStream, SendRequest};
use async_trait::async_trait;
use futures_util::StreamExt;
use std::time::Duration;

pub struct OllamaProvider {
    client: reqwest::Client,
    base_url: String,
}

impl OllamaProvider {
    pub fn new(client: reqwest::Client, base_url: String) -> Self {
        Self {
            client,
            base_url: base_url.trim_end_matches('/').to_owned(),
        }
    }
}

#[async_trait]
impl Provider for OllamaProvider {
    async fn list_models(&self, _api_key: Option<&str>) -> Result<Vec<ModelId>, ProviderError> {
        let response = self
            .client
            .get(format!("{}/api/tags", self.base_url))
            .timeout(Duration::from_secs(3))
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
            .get("models")
            .and_then(serde_json::Value::as_array)
            .into_iter()
            .flatten()
            .filter_map(|item| {
                item.get("name")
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
        _api_key: Option<&str>,
        timeout: Duration,
    ) -> Result<ProviderResponse, ProviderError> {
        let messages: Vec<_> = request.messages.iter().map(|message| serde_json::json!({
            "role":message.role,"content":message.content,"images":message.images.iter().map(|image| &image.data).collect::<Vec<_>>()
        })).collect();
        let body = serde_json::json!({ "model": request.model.0, "messages": messages, "stream": true });
        let response = self
            .client
            .post(format!("{}/api/chat", self.base_url))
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
                    if line.trim().is_empty() { continue; }
                    let value: serde_json::Value = serde_json::from_str(line.trim()).map_err(|error| ProviderError::Decode(error.to_string()))?;
                    let delta = value.pointer("/message/content").and_then(serde_json::Value::as_str).unwrap_or_default().to_owned();
                    let done = value.get("done").and_then(serde_json::Value::as_bool).unwrap_or(false);
                    let input_tokens = value.get("prompt_eval_count").and_then(serde_json::Value::as_u64);
                    let output_tokens = value.get("eval_count").and_then(serde_json::Value::as_u64);
                    if !delta.is_empty() || done { yield super::StreamEvent { delta, done, input_tokens, output_tokens }; }
                }
            }
            let tail = buffer.finish()?;
            if !tail.trim().is_empty() {
                let value: serde_json::Value = serde_json::from_str(tail.trim()).map_err(|error| ProviderError::Decode(error.to_string()))?;
                let delta = value.pointer("/message/content").and_then(serde_json::Value::as_str).unwrap_or_default().to_owned();
                let done = value.get("done").and_then(serde_json::Value::as_bool).unwrap_or(false);
                let input_tokens = value.get("prompt_eval_count").and_then(serde_json::Value::as_u64);
                let output_tokens = value.get("eval_count").and_then(serde_json::Value::as_u64);
                yield super::StreamEvent { delta, done, input_tokens, output_tokens };
            }
        })
    }
}
