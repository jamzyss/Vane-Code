use async_trait::async_trait;
use futures_util::{Stream, StreamExt};
use serde::{Deserialize, Serialize};
use std::{pin::Pin, time::Duration};

pub mod anthropic;
pub mod gemini;
pub mod ollama;
pub mod openai;

pub(crate) fn json_sse(
    response: ProviderResponse,
    decode: fn(&serde_json::Value) -> Result<Option<StreamEvent>, ProviderError>,
) -> ProviderStream {
    let mut bytes = response.http.bytes_stream();
    Box::pin(async_stream::try_stream! {
        let mut buffer = LineBuffer::default();
        while let Some(chunk) = bytes.next().await {
            let chunk = chunk.map_err(|error| ProviderError::Request(error.to_string()))?;
            for line in buffer.push(&chunk)? {
                if let Some(data) = line.trim().strip_prefix("data:").map(str::trim) {
                    if data.is_empty() || data == "[DONE]" { continue; }
                    let value = serde_json::from_str(data).map_err(|error| ProviderError::Decode(error.to_string()))?;
                    if let Some(event) = decode(&value)? { yield event; }
                }
            }
        }
        let tail = buffer.finish()?;
        if let Some(data) = tail.trim().strip_prefix("data:").map(str::trim) {
            if !data.is_empty() && data != "[DONE]" {
                let value = serde_json::from_str(data).map_err(|error| ProviderError::Decode(error.to_string()))?;
                if let Some(event) = decode(&value)? { yield event; }
            }
        }
    })
}

/// Decode complete lines only, since a UTF-8 character may span HTTP chunks.
#[derive(Default)]
pub(crate) struct LineBuffer {
    bytes: Vec<u8>,
}

impl LineBuffer {
    pub fn push(&mut self, chunk: &[u8]) -> Result<Vec<String>, ProviderError> {
        self.bytes.extend_from_slice(chunk);
        let mut lines = Vec::new();
        while let Some(end) = self.bytes.iter().position(|byte| *byte == b'\n') {
            let line: Vec<u8> = self.bytes.drain(..=end).collect();
            lines.push(
                String::from_utf8(line)
                    .map_err(|error| ProviderError::Decode(error.to_string()))?,
            );
        }
        Ok(lines)
    }

    pub fn finish(self) -> Result<String, ProviderError> {
        String::from_utf8(self.bytes).map_err(|error| ProviderError::Decode(error.to_string()))
    }
}

#[cfg(test)]
mod line_buffer_tests {
    use super::LineBuffer;

    #[test]
    fn preserves_split_unicode_and_final_line() {
        let mut buffer = LineBuffer::default();
        let bytes = "Zażółć\nkoniec".as_bytes();
        let mut lines = Vec::new();
        for byte in bytes {
            lines.extend(buffer.push(&[*byte]).unwrap());
        }
        assert_eq!(lines, vec!["Zażółć\n"]);
        assert_eq!(buffer.finish().unwrap(), "koniec");
    }
}

pub type ProviderStream = Pin<Box<dyn Stream<Item = Result<StreamEvent, ProviderError>> + Send>>;

/// Wait for visible output before committing to a provider.
pub async fn first_text(
    mut stream: ProviderStream,
) -> Result<(String, ProviderStream), ProviderError> {
    let (mut input, mut output) = (None, None);
    while let Some(event) = stream.next().await {
        let event = event?;
        if event.input_tokens.is_some() {
            input = event.input_tokens;
        }
        if event.output_tokens.is_some() {
            output = event.output_tokens;
        }
        if !event.delta.is_empty() {
            if input.is_some() || output.is_some() {
                let usage = StreamEvent {
                    delta: String::new(),
                    done: false,
                    input_tokens: input,
                    output_tokens: output,
                };
                let rest = futures_util::stream::once(async move { Ok(usage) }).chain(stream);
                return Ok((event.delta, Box::pin(rest)));
            }
            return Ok((event.delta, stream));
        }
        if event.done {
            break;
        }
    }
    Err(ProviderError::EmptyResponse)
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct ModelId(pub String);

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct ChatMessage {
    pub role: String,
    pub content: String,
    #[serde(default)]
    pub images: Vec<crate::domain::ImageAttachment>,
}

#[derive(Clone, Debug)]
pub struct SendRequest {
    pub model: ModelId,
    pub messages: Vec<ChatMessage>,
    pub temperature: Option<f32>,
}

pub struct ProviderResponse {
    pub http: reqwest::Response,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct StreamEvent {
    pub delta: String,
    pub done: bool,
    pub input_tokens: Option<u64>,
    pub output_tokens: Option<u64>,
}

#[derive(Debug, thiserror::Error)]
pub enum ProviderError {
    #[error("model returned an empty response")]
    EmptyResponse,
    #[error("provider request failed: {0}")]
    Request(String),
    #[error("authentication failed")]
    Authentication,
    #[error("response could not be decoded: {0}")]
    Decode(String),
}

#[cfg(test)]
mod stream_tests {
    use super::*;

    #[tokio::test]
    async fn first_text_preserves_remaining_events() {
        let event = |delta: &str, done| {
            Ok(StreamEvent {
                delta: delta.to_owned(),
                done,
                input_tokens: None,
                output_tokens: None,
            })
        };
        let stream: ProviderStream = Box::pin(futures_util::stream::iter(vec![
            event("", false),
            event("Cześć", false),
            event("!", true),
        ]));
        let (first, mut rest) = first_text(stream).await.unwrap();
        assert_eq!(first, "Cześć");
        assert_eq!(rest.next().await.unwrap().unwrap().delta, "!");
    }

    #[tokio::test]
    async fn empty_or_failed_stream_can_be_retried() {
        let empty: ProviderStream = Box::pin(futures_util::stream::empty());
        assert!(matches!(
            first_text(empty).await,
            Err(ProviderError::EmptyResponse)
        ));
        let failed: ProviderStream = Box::pin(futures_util::stream::iter(vec![Err(
            ProviderError::Decode("fragment".to_owned()),
        )]));
        assert!(matches!(
            first_text(failed).await,
            Err(ProviderError::Decode(_))
        ));
    }
}

#[async_trait]
pub trait Provider: Send + Sync {
    async fn list_models(&self, api_key: Option<&str>) -> Result<Vec<ModelId>, ProviderError>;
    async fn send_task(
        &self,
        request: SendRequest,
        api_key: Option<&str>,
        timeout: Duration,
    ) -> Result<ProviderResponse, ProviderError>;
    fn read_response(&self, response: ProviderResponse) -> ProviderStream;
}
