use rmcp::{
    model::{CallToolRequestParams, ClientConfig, ClientCapabilities, Implementation, ProtocolVersion},
    transport::StreamableHttpClientTransport,
    ClientLifecycleMode, ClientServiceExt,
};
use serde_json::{Map, Value};
use std::time::Duration;

pub async fn request(url: String, tool: Option<(String, Map<String, Value>)>) -> Result<Value, String> {
    let task = async move {
        let transport = StreamableHttpClientTransport::from_uri(url);
        let config = ClientConfig::new(ClientCapabilities::default(), Implementation::new("SmartRouter", env!("CARGO_PKG_VERSION")));
        let client = config.serve_with_lifecycle(transport, ClientLifecycleMode::Auto {
            preferred_versions: vec![ProtocolVersion::V_2026_07_28],
            legacy_version: Some(ProtocolVersion::V_2025_11_25),
        }).await.map_err(|error| error.to_string())?;
        let result = if let Some((name, arguments)) = tool {
            let params = CallToolRequestParams::new(name).with_arguments(arguments);
            client.call_tool(params).await.map_err(|error| error.to_string())
                .and_then(|value| serde_json::to_value(value).map_err(|error| error.to_string()))
        } else {
            client.list_all_tools().await.map_err(|error| error.to_string())
                .and_then(|value| serde_json::to_value(value).map_err(|error| error.to_string()))
        };
        let _ = client.cancel().await;
        result
    };
    tokio::time::timeout(Duration::from_secs(60), task).await
        .map_err(|_| "Serwer MCP nie odpowiedział na czas.".to_owned())?
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{io::{Read, Write}, net::TcpListener, sync::{Arc, atomic::{AtomicBool, Ordering}}, thread};

    fn mock_server() -> (String, Arc<AtomicBool>, thread::JoinHandle<()>) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let address = listener.local_addr().unwrap();
        listener.set_nonblocking(true).unwrap();
        let stopped = Arc::new(AtomicBool::new(false));
        let stop = stopped.clone();
        let worker = thread::spawn(move || {
            while !stop.load(Ordering::Relaxed) {
                let (mut socket, _) = match listener.accept() {
                    Ok(connection) => connection,
                    Err(_) => { thread::sleep(Duration::from_millis(10)); continue; }
                };
                socket.set_read_timeout(Some(Duration::from_secs(2))).unwrap();
                let mut bytes = Vec::new();
                let mut chunk = [0u8; 4096];
                let mut header_end = None;
                let mut length = 0;
                loop {
                    let count = match socket.read(&mut chunk) { Ok(0) | Err(_) => break, Ok(count) => count };
                    bytes.extend_from_slice(&chunk[..count]);
                    if header_end.is_none() {
                        if let Some(end) = bytes.windows(4).position(|part| part == b"\r\n\r\n") {
                            header_end = Some(end + 4);
                            let header = String::from_utf8_lossy(&bytes[..end]).to_lowercase();
                            length = header.lines().find_map(|line| line.strip_prefix("content-length:"))
                                .and_then(|value| value.trim().parse::<usize>().ok()).unwrap_or(0);
                        }
                    }
                    if header_end.is_some_and(|end| bytes.len() >= end + length) { break; }
                }
                let header_end = header_end.unwrap_or(bytes.len());
                let header = String::from_utf8_lossy(&bytes[..header_end]);
                let (status, body) = if header.starts_with("POST ") {
                    let message: Value = serde_json::from_slice(&bytes[header_end..]).unwrap_or(Value::Null);
                    if message.get("id").is_none() {
                        ("202 Accepted", String::new())
                    } else {
                        let method = message.get("method").and_then(Value::as_str).unwrap_or("");
                        let result = match method {
                            "initialize" => serde_json::json!({
                                "protocolVersion": "2025-11-25", "capabilities": {"tools": {}},
                                "serverInfo": {"name": "local-test", "version": "1"}
                            }),
                            "tools/list" => serde_json::json!({"tools": [{
                                "name": "echo", "description": "Returns text",
                                "inputSchema": {"type": "object", "properties": {"text": {"type": "string"}}}
                            }]}),
                            "tools/call" => serde_json::json!({"content": [{
                                "type": "text", "text": message.pointer("/params/arguments/text").and_then(Value::as_str).unwrap_or("")
                            }]}),
                            _ => Value::Null,
                        };
                        let reply = if result.is_null() {
                            serde_json::json!({"jsonrpc":"2.0", "id":message["id"], "error":{"code":-32601,"message":"Method not found"}})
                        } else {
                            serde_json::json!({"jsonrpc":"2.0", "id":message["id"], "result":result})
                        };
                        ("200 OK", reply.to_string())
                    }
                } else { ("405 Method Not Allowed", String::new()) };
                let response = format!("HTTP/1.1 {status}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}", body.len());
                let _ = socket.write_all(response.as_bytes());
            }
        });
        (format!("http://{address}/mcp"), stopped, worker)
    }

    #[tokio::test]
    async fn lists_and_calls_a_local_tool() {
        let (url, stop, worker) = mock_server();
        let result = tokio::time::timeout(Duration::from_secs(12), async {
            let tools = request(url.clone(), None).await?;
            assert!(tools.as_array().unwrap().iter().any(|tool| tool["name"] == "echo"));
            let mut arguments = Map::new();
            arguments.insert("text".to_owned(), Value::String("Cześć".to_owned()));
            let response = request(url, Some(("echo".to_owned(), arguments))).await?;
            assert_eq!(response.pointer("/content/0/text").and_then(Value::as_str), Some("Cześć"));
            Ok::<_, String>(())
        }).await;
        stop.store(true, Ordering::Relaxed);
        worker.join().unwrap();
        result.unwrap().unwrap();
    }
}
