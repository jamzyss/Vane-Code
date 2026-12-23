use super::{
    json_sse, ModelId, Provider, ProviderError, ProviderResponse, ProviderStream, SendRequest,
    StreamEvent,
};
use async_trait::async_trait;
use serde_json::{json, Value};
use std::time::Duration;

pub struct GeminiProvider {
    client: reqwest::Client,
}

impl GeminiProvider {
    pub fn new(client: reqwest::Client) -> Self {
        Self { client }
    }

    pub async fn generate_image(
        &self,
        model: &str,
        prompt: &str,
        key: &str,
    ) -> Result<Value, ProviderError> {
        let response = self
            .client
            .post(format!(
                "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
            ))
            .header("x-goog-api-key", key)
            .timeout(Duration::from_secs(180))
            .json(&json!({
                "contents": [{ "role": "user", "parts": [{ "text": prompt }] }],
                "generationConfig": { "responseModalities": ["TEXT", "IMAGE"] }
            }))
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
        extract_image(&body)
    }
}

fn extract_image(body: &Value) -> Result<Value, ProviderError> {
    body.pointer("/candidates/0/content/parts")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(|part| part.get("inlineData"))
        .find(|data| {
            data.get("mimeType")
                .and_then(Value::as_str)
                .is_some_and(|mime| matches!(mime, "image/png" | "image/jpeg" | "image/webp"))
                && data
                    .get("data")
                    .and_then(Value::as_str)
                    .is_some_and(|data| !data.is_empty())
        })
        .cloned()
        .ok_or_else(|| ProviderError::Decode("Gemini nie zwrócił obrazu".to_owned()))
}

fn decode(value: &Value) -> Result<Option<StreamEvent>, ProviderError> {
    if value.get("error").is_some() {
        return Err(ProviderError::Request(
            "Gemini przerwał odpowiedź".to_owned(),
        ));
    }
    let text = value
        .pointer("/candidates/0/content/parts")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter(|part| part.get("thought").and_then(Value::as_bool) != Some(true))
        .filter_map(|part| part.get("text").and_then(Value::as_str))
        .collect::<String>();
    let done = value
        .pointer("/candidates/0/finishReason")
        .and_then(Value::as_str)
        .is_some();
    if text.is_empty() && !done {
        return Ok(None);
    }
    Ok(Some(StreamEvent {
        delta: text,
        done,
        input_tokens: value
            .pointer("/usageMetadata/promptTokenCount")
            .and_then(Value::as_u64),
        output_tokens: value
            .pointer("/usageMetadata/candidatesTokenCount")
            .and_then(Value::as_u64),
    }))
}

#[async_trait]
impl Provider for GeminiProvider {
    async fn list_models(&self, api_key: Option<&str>) -> Result<Vec<ModelId>, ProviderError> {
        let key = api_key.ok_or(ProviderError::Authentication)?;
        let response = self
            .client
            .get("https://generativelanguage.googleapis.com/v1beta/models")
            .header("x-goog-api-key", key)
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
            .get("models")
            .and_then(Value::as_array)
            .into_iter()
            .flatten()
            .filter(|item| {
                item.get("supportedGenerationMethods")
                    .and_then(Value::as_array)
                    .is_some_and(|methods| {
                        methods
                            .iter()
                            .any(|method| method.as_str() == Some("generateContent"))
                    })
            })
            .filter_map(|item| {
                item.get("name")
                    .and_then(Value::as_str)
                    .map(|name| ModelId(name.trim_start_matches("models/").to_owned()))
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
        let contents: Vec<_> = request.messages.iter().filter(|m| m.role != "system").map(|m| {
            let mut parts = vec![json!({"text":m.content})];
            parts.extend(m.images.iter().map(|image| json!({"inlineData":{"mimeType":image.mime_type,"data":image.data}})));
            json!({ "role": if m.role == "assistant" { "model" } else { "user" }, "parts": parts })
        }).collect();
        let mut body = json!({ "contents": contents });
        if !system.is_empty() {
            body["systemInstruction"] = json!({ "parts": [{ "text": system }] });
        }
        let response = self.client.post(format!("https://generativelanguage.googleapis.com/v1beta/models/{}:streamGenerateContent?alt=sse", request.model.0))
            .header("x-goog-api-key", key).timeout(timeout).json(&body).send().await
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
    fn decodes_visible_parts() {
        let event = decode(&json!({"candidates":[{"content":{"parts":[
            {"text":"hidden","thought":true},{"text":"Cześć"},{"text":"!"}
        ]},"finishReason":"STOP"}]}))
        .unwrap()
        .unwrap();
        assert_eq!(event.delta, "Cześć!");
        assert!(event.done);
    }
    #[test]
    fn extracts_image_from_mixed_response() {
        let body = json!({"candidates":[{"content":{"parts":[
            {"text":"Gotowe"},{"inlineData":{"mimeType":"image/png","data":"YWJj"}}
        ]}}]});
        assert_eq!(extract_image(&body).unwrap()["data"], "YWJj");
        assert!(extract_image(&json!({"candidates":[]})).is_err());
    }
}
