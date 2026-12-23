use super::{
    json_sse, ModelId, Provider, ProviderError, ProviderResponse, ProviderStream, SendRequest,
    StreamEvent,
};
use async_trait::async_trait;
use serde_json::{json, Value};
use std::time::Duration;

pub struct AnthropicProvider {
    client: reqwest::Client,
}

impl AnthropicProvider {
    pub fn new(client: reqwest::Client) -> Self {
        Self { client }
    }
}

fn decode(value: &Value) -> Result<Option<StreamEvent>, ProviderError> {
    match value.get("type").and_then(Value::as_str) {
        Some("error") => Err(ProviderError::Request(
            "Claude przerwał odpowiedź".to_owned(),
        )),
        Some("message_start") => Ok(Some(StreamEvent {
            delta: String::new(),
            done: false,
            input_tokens: value
                .pointer("/message/usage/input_tokens")
                .and_then(Value::as_u64),
            output_tokens: value
                .pointer("/message/usage/output_tokens")
                .and_then(Value::as_u64),
        })),
        Some("message_delta") => Ok(Some(StreamEvent {
            delta: String::new(),
            done: false,
            input_tokens: None,
            output_tokens: value
                .pointer("/usage/output_tokens")
                .and_then(Value::as_u64),
        })),
        Some("content_block_delta") => Ok(value
            .pointer("/delta/text")
            .and_then(Value::as_str)
            .map(|text| StreamEvent {
                delta: text.to_owned(),
                done: false,
                input_tokens: None,
                output_tokens: None,
            })),
        Some("message_stop") => Ok(Some(StreamEvent {
            delta: String::new(),
            done: true,
            input_tokens: None,
            output_tokens: None,
        })),
        _ => Ok(None),
    }
}

#[async_trait]
impl Provider for AnthropicProvider {
    async fn list_models(&self, api_key: Option<&str>) -> Result<Vec<ModelId>, ProviderError> {
        let key = api_key.ok_or(ProviderError::Authentication)?;
        let response = self
            .client
            .get("https://api.anthropic.com/v1/models")
            .header("x-api-key", key)
            .header("anthropic-version", "2023-06-01")
            .timeout(Duration::from_secs(15))
            .send()
            .await
            .map_err(|e| ProviderError::Request(e.to_string()))?;
        if !response.status().is_success() {
            return Err(ProviderError::Request(format!(
                "HTTP {}",
                response.status()
            )));
        }
        let body: Value = response
            .json()
            .await
            .map_err(|e| ProviderError::Decode(e.to_string()))?;
        Ok(body
            .get("data")
            .and_then(Value::as_array)
            .into_iter()
            .flatten()
            .filter_map(|item| {
                item.get("id")
                    .and_then(Value::as_str)
                    .map(|id| ModelId(id.to_owned()))
            })
            .collect())
    }

    async fn send_task(
        &self,
        request: SendRequest,
        api_key: Option<&str>,
        timeout: Duration,
    ) -> Result<ProviderResponse, ProviderError> {
        let key = api_key.ok_or(ProviderError::Authentication)?;
        let system = request
            .messages
            .iter()
            .filter(|m| m.role == "system")
            .map(|m| m.content.as_str())
            .collect::<Vec<_>>()
            .join("\n\n");
        let messages: Vec<_> = request
            .messages
            .into_iter()
            .filter(|m| m.role != "system")
            .map(|message| {
                let mut content = vec![json!({"type":"text","text":message.content})];
                content.extend(message.images.into_iter().map(|image| json!({
                    "type":"image","source":{"type":"base64","media_type":image.mime_type,"data":image.data}
                })));
                json!({"role":message.role,"content":content})
            })
            .collect();
        let body = json!({ "model": request.model.0, "system": system, "messages": messages,
            "max_tokens": 4096, "stream": true });
        let response = self
            .client
            .post("https://api.anthropic.com/v1/messages")
            .header("x-api-key", key)
            .header("anthropic-version", "2023-06-01")
            .timeout(timeout)
            .json(&body)
            .send()
            .await
            .map_err(|e| ProviderError::Request(e.to_string()))?;
        if !response.status().is_success() {
            return Err(ProviderError::Request(format!(
                "HTTP {}",
                response.status()
            )));
        }
        Ok(ProviderResponse { http: response })
    }

    fn read_response(&self, response: ProviderResponse) -> ProviderStream {
        json_sse(response, decode)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn decodes_text_and_stop() {
        assert_eq!(
            decode(&json!({"type":"content_block_delta","delta":{"text":"Cześć"}}))
                .unwrap()
                .unwrap()
                .delta,
            "Cześć"
        );
        assert!(
            decode(&json!({"type":"message_stop"}))
                .unwrap()
                .unwrap()
                .done
        );
        assert!(decode(&json!({"type":"ping"})).unwrap().is_none());
    }
}
