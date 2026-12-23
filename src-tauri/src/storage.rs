use crate::domain::{ChatSummary, Message};
use chrono::Utc;
use rusqlite::{params, Connection};
use std::path::Path;

pub fn open_database(path: &Path) -> Result<Connection, String> {
    if let Some(parent) = path.parent() { std::fs::create_dir_all(parent).map_err(|error| error.to_string())?; }
    let connection = Connection::open(path).map_err(|error| error.to_string())?;
    connection.execute_batch(
        "PRAGMA journal_mode = WAL;
         PRAGMA foreign_keys = ON;
         CREATE TABLE IF NOT EXISTS chats (
           id TEXT PRIMARY KEY NOT NULL,
           title TEXT NOT NULL,
           created_at TEXT NOT NULL,
           updated_at TEXT NOT NULL
         );
         CREATE TABLE IF NOT EXISTS messages (
           id TEXT PRIMARY KEY NOT NULL,
           chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
           role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
           content TEXT NOT NULL,
           model_id TEXT,
           task_type TEXT,
           route_reason TEXT,
           created_at TEXT NOT NULL
         );
         CREATE INDEX IF NOT EXISTS messages_chat_created ON messages(chat_id, created_at);"
    ).map_err(|error| error.to_string())?;
    connection.execute_batch(
        "CREATE TABLE IF NOT EXISTS project_notes (
           id TEXT PRIMARY KEY NOT NULL,
           content TEXT NOT NULL,
           updated_at TEXT NOT NULL
         );
         CREATE TABLE IF NOT EXISTS project_spaces (
           id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL
         );
         CREATE TABLE IF NOT EXISTS space_notes (
           id TEXT PRIMARY KEY NOT NULL, space_id TEXT NOT NULL REFERENCES project_spaces(id) ON DELETE CASCADE,
           content TEXT NOT NULL, updated_at TEXT NOT NULL
         );
         CREATE TABLE IF NOT EXISTS chat_spaces (
           chat_id TEXT PRIMARY KEY NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
           space_id TEXT NOT NULL REFERENCES project_spaces(id) ON DELETE CASCADE
         );
         CREATE TABLE IF NOT EXISTS preferences (
           name TEXT PRIMARY KEY NOT NULL,
           value TEXT NOT NULL
         );
         CREATE TABLE IF NOT EXISTS comparison_results (
           id TEXT PRIMARY KEY NOT NULL,
           comparison_id TEXT NOT NULL,
           chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
           provider_id TEXT NOT NULL,
           model_id TEXT NOT NULL,
           content TEXT NOT NULL,
           task_type TEXT NOT NULL,
           created_at TEXT NOT NULL
         );
         CREATE TABLE IF NOT EXISTS comparison_votes (
           comparison_id TEXT PRIMARY KEY NOT NULL,
           winner_id TEXT NOT NULL REFERENCES comparison_results(id),
           created_at TEXT NOT NULL
         );
         CREATE TABLE IF NOT EXISTS agent_roles (
           id TEXT PRIMARY KEY NOT NULL,
           name TEXT NOT NULL,
           instruction TEXT NOT NULL,
           provider_id TEXT,
           model_id TEXT
         );
         CREATE TABLE IF NOT EXISTS agent_teams (
           id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, role_ids TEXT NOT NULL
         );
         CREATE TABLE IF NOT EXISTS model_budgets (
           provider_id TEXT NOT NULL,
           model_id TEXT NOT NULL,
           daily_requests INTEGER,
           PRIMARY KEY (provider_id, model_id)
         );
         CREATE TABLE IF NOT EXISTS model_usage (
           provider_id TEXT NOT NULL,
           model_id TEXT NOT NULL,
           day TEXT NOT NULL,
           requests INTEGER NOT NULL DEFAULT 0,
           PRIMARY KEY (provider_id, model_id, day)
         );
         CREATE TABLE IF NOT EXISTS routing_savings (
           day TEXT PRIMARY KEY NOT NULL,
           amount_pln REAL NOT NULL
         );
         CREATE TABLE IF NOT EXISTS model_costs (
           provider_id TEXT NOT NULL,
           model_id TEXT NOT NULL,
           cost_pln REAL NOT NULL,
           PRIMARY KEY (provider_id, model_id)
         );
         CREATE TABLE IF NOT EXISTS mcp_servers (
           id TEXT PRIMARY KEY NOT NULL,
           name TEXT NOT NULL,
           url TEXT NOT NULL
         );
         CREATE TABLE IF NOT EXISTS message_activity (
           id TEXT PRIMARY KEY NOT NULL,
           message_id TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
           position INTEGER NOT NULL,
           tool TEXT NOT NULL,
           title TEXT NOT NULL,
           detail TEXT,
           output TEXT
         );
         CREATE TABLE IF NOT EXISTS message_attachments (
           message_id TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
           position INTEGER NOT NULL,
           name TEXT NOT NULL,
           mime_type TEXT NOT NULL,
           data TEXT NOT NULL,
           PRIMARY KEY (message_id, position)
         );"
    ).map_err(|error| error.to_string())?;
    crate::profile::init(&connection)?;
    Ok(connection)
}

pub fn list_chats(connection: &Connection) -> Result<Vec<ChatSummary>, String> {
    let mut statement = connection.prepare("SELECT id, title, updated_at FROM chats ORDER BY updated_at DESC")
        .map_err(|error| error.to_string())?;
    let rows = statement.query_map([], |row| Ok(ChatSummary { id: row.get(0)?, title: row.get(1)?, updated_at: row.get(2)? }))
        .map_err(|error| error.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|error| error.to_string())
}

pub fn search_chats(connection: &Connection, query: &str) -> Result<Vec<crate::domain::ChatSearchResult>, String> {
    use crate::domain::{is_generated_image, ChatSearchResult};
    use std::collections::HashSet;
    let query = query.trim().to_lowercase();
    if query.is_empty() { return Ok(Vec::new()); }
    let mut statement = connection.prepare(
        "SELECT c.id, c.title, c.updated_at, m.content
         FROM messages m JOIN chats c ON c.id = m.chat_id
         WHERE substr(m.content, 1, ?1) != ?2
         ORDER BY m.created_at DESC"
    ).map_err(|error| error.to_string())?;
    let prefix = crate::domain::IMAGE_MESSAGE_PREFIX;
    let rows = statement.query_map(params![prefix.len() as i64, prefix], |row| {
        Ok((ChatSummary { id: row.get(0)?, title: row.get(1)?, updated_at: row.get(2)? }, row.get::<_, String>(3)?))
    }).map_err(|error| error.to_string())?;
    let mut seen = HashSet::new();
    let mut results = Vec::new();
    for row in rows {
        let (chat, content) = row.map_err(|error| error.to_string())?;
        if seen.contains(&chat.id) || is_generated_image(&content) { continue; }
        let lower = content.to_lowercase();
        let Some(position) = lower.find(&query) else { continue; };
        let offset = lower[..position].chars().count().saturating_sub(40);
        let excerpt: String = content.chars().skip(offset).take(160).collect();
        seen.insert(chat.id.clone());
        results.push(ChatSearchResult { chat, excerpt });
        if results.len() == 50 { break; }
    }
    Ok(results)
}

pub fn create_chat(connection: &Connection) -> Result<ChatSummary, String> {
    let now = Utc::now().to_rfc3339();
    let chat = ChatSummary { id: uuid::Uuid::new_v4().to_string(), title: "Nowa rozmowa".to_owned(), updated_at: now.clone() };
    connection.execute("INSERT INTO chats (id, title, created_at, updated_at) VALUES (?1, ?2, ?3, ?3)", params![chat.id, chat.title, now])
        .map_err(|error| error.to_string())?;
    Ok(chat)
}

pub fn rename_chat(connection: &Connection, id: &str, title: &str) -> Result<(), String> {
    let title = title.trim();
    if title.is_empty() || title.chars().count() > 100 {
        return Err("Podaj nazwę rozmowy do 100 znaków.".to_owned());
    }
    let changed = connection.execute("UPDATE chats SET title = ?2 WHERE id = ?1", params![id, title])
        .map_err(|error| error.to_string())?;
    if changed == 0 { return Err("Nie znaleziono rozmowy.".to_owned()); }
    Ok(())
}

pub fn delete_chat(connection: &mut Connection, id: &str) -> Result<(), String> {
    let transaction = connection.transaction().map_err(|error| error.to_string())?;
    transaction.execute("DELETE FROM comparison_votes WHERE winner_id IN (SELECT id FROM comparison_results WHERE chat_id = ?1)", [id])
        .map_err(|error| error.to_string())?;
    let changed = transaction.execute("DELETE FROM chats WHERE id = ?1", [id]).map_err(|error| error.to_string())?;
    if changed == 0 { return Err("Nie znaleziono rozmowy.".to_owned()); }
    transaction.commit().map_err(|error| error.to_string())
}

pub fn get_messages(connection: &Connection, chat_id: &str) -> Result<Vec<Message>, String> {
    let mut statement = connection.prepare("SELECT id, role, content, model_id, task_type, created_at, route_reason FROM messages WHERE chat_id = ?1 ORDER BY created_at ASC")
        .map_err(|error| error.to_string())?;
    let rows = statement.query_map([chat_id], |row| Ok(Message {
        id: row.get(0)?, role: row.get(1)?, content: row.get(2)?, model_id: row.get(3)?,
        task_type: row.get(4)?, created_at: row.get(5)?, route_reason: row.get(6)?,
        activities: Vec::new(),
        attachments: Vec::new(),
    })).map_err(|error| error.to_string())?;
    let mut messages = rows.collect::<Result<Vec<_>, _>>().map_err(|error| error.to_string())?;
    let mut activity_statement = connection.prepare("SELECT id, tool, title, detail, output FROM message_activity WHERE message_id = ?1 ORDER BY position ASC")
        .map_err(|error| error.to_string())?;
    let mut attachments_statement = connection.prepare("SELECT name, mime_type, data FROM message_attachments WHERE message_id = ?1 ORDER BY position ASC")
        .map_err(|error| error.to_string())?;
    for message in &mut messages {
        let rows = activity_statement.query_map([&message.id], |row| Ok(crate::domain::ChatActivity {
            id: row.get(0)?, tool: row.get(1)?, title: row.get(2)?, detail: row.get(3)?, output: row.get(4)?,
        })).map_err(|error| error.to_string())?;
        message.activities = rows.collect::<Result<Vec<_>, _>>().map_err(|error| error.to_string())?;
        let rows = attachments_statement.query_map([&message.id], |row| Ok(crate::domain::ImageAttachment {
                name: row.get(0)?, mime_type: row.get(1)?, data: row.get(2)?,
            })).map_err(|error| error.to_string())?.collect::<Result<Vec<_>, _>>().map_err(|error| error.to_string())?;
        message.attachments = rows;
    }
    Ok(messages)
}

fn insert_message_activity(connection: &Connection, message: &Message) -> Result<(), String> {
    for (position, activity) in message.activities.iter().enumerate() {
        connection.execute("INSERT OR REPLACE INTO message_activity (id, message_id, position, tool, title, detail, output) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![activity.id, message.id, position as i64, activity.tool, activity.title, activity.detail, activity.output])
            .map_err(|error| error.to_string())?;
    }
    Ok(())
}

fn insert_message_attachments(connection: &Connection, message: &Message) -> Result<(), String> {
    for (position, attachment) in message.attachments.iter().enumerate() {
        connection.execute("INSERT OR REPLACE INTO message_attachments (message_id, position, name, mime_type, data) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![message.id, position as i64, attachment.name, attachment.mime_type, attachment.data])
            .map_err(|error| error.to_string())?;
    }
    Ok(())
}

pub fn insert_message(connection: &Connection, message: &Message, chat_id: &str) -> Result<(), String> {
    connection.execute(
        "INSERT INTO messages (id, chat_id, role, content, model_id, task_type, route_reason, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
        params![message.id, chat_id, message.role, message.content, message.model_id, message.task_type, message.route_reason, message.created_at],
    ).map_err(|error| error.to_string())?;
    insert_message_activity(connection, message)?;
    insert_message_attachments(connection, message)?;
    connection.execute("UPDATE chats SET updated_at = ?2 WHERE id = ?1", params![chat_id, message.created_at]).map_err(|error| error.to_string())?;
    if message.role == "user" {
        connection.execute("UPDATE chats SET title = ?2 WHERE id = ?1 AND title = 'Nowa rozmowa'", params![chat_id, title_from_content(&message.content)]).map_err(|error| error.to_string())?;
    }
    Ok(())
}

pub fn update_assistant_message(connection: &Connection, message: &Message, chat_id: &str) -> Result<(), String> {
    connection.execute(
        "INSERT INTO messages (id, chat_id, role, content, model_id, task_type, route_reason, created_at) VALUES (?1, ?2, 'assistant', ?3, ?4, ?5, ?6, ?7)",
        params![message.id, chat_id, message.content, message.model_id, message.task_type, message.route_reason, message.created_at],
    ).map_err(|error| error.to_string())?;
    insert_message_activity(connection, message)?;
    insert_message_attachments(connection, message)?;
    connection.execute("UPDATE chats SET updated_at = ?2 WHERE id = ?1", params![chat_id, message.created_at]).map_err(|error| error.to_string())?;
    Ok(())
}

fn title_from_content(content: &str) -> String {
    let title: String = content.chars().take(42).collect();
    if content.chars().count() > 42 { format!("{title}…") } else { title }
}

#[derive(Clone, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectNote {
    pub id: String,
    pub content: String,
    pub updated_at: String,
}

pub fn list_notes(connection: &Connection) -> Result<Vec<ProjectNote>, String> {
    let mut statement = connection.prepare("SELECT id, content, updated_at FROM project_notes ORDER BY updated_at DESC")
        .map_err(|error| error.to_string())?;
    let rows = statement.query_map([], |row| Ok(ProjectNote { id: row.get(0)?, content: row.get(1)?, updated_at: row.get(2)? }))
        .map_err(|error| error.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|error| error.to_string())
}

pub fn add_note(connection: &Connection, content: &str) -> Result<ProjectNote, String> {
    let content = content.trim();
    if content.is_empty() { return Err("Notatka nie może być pusta.".to_owned()); }
    let note = ProjectNote { id: uuid::Uuid::new_v4().to_string(), content: content.to_owned(), updated_at: Utc::now().to_rfc3339() };
    connection.execute("INSERT INTO project_notes (id, content, updated_at) VALUES (?1, ?2, ?3)", params![note.id, note.content, note.updated_at])
        .map_err(|error| error.to_string())?;
    Ok(note)
}

pub fn delete_note(connection: &Connection, id: &str) -> Result<(), String> {
    connection.execute("DELETE FROM project_notes WHERE id = ?1", [id]).map_err(|error| error.to_string())?;
    Ok(())
}

pub fn get_preference(connection: &Connection, name: &str) -> Result<Option<String>, String> {
    use rusqlite::OptionalExtension;
    connection.query_row("SELECT value FROM preferences WHERE name = ?1", [name], |row| row.get(0))
        .optional().map_err(|error| error.to_string())
}

pub fn set_preference(connection: &Connection, name: &str, value: &str) -> Result<(), String> {
    connection.execute("INSERT INTO preferences (name, value) VALUES (?1, ?2) ON CONFLICT(name) DO UPDATE SET value = excluded.value", params![name, value])
        .map_err(|error| error.to_string())?;
    Ok(())
}

#[cfg(test)]
mod preference_tests {
    use super::{get_preference, open_database, set_preference};

    #[test]
    fn persists_agent_activity_with_the_assistant_message() {
        let directory = std::env::temp_dir().join(format!("vane-activity-{}", uuid::Uuid::new_v4()));
        let db = open_database(&directory.join("test.sqlite3")).unwrap();
        let chat = super::create_chat(&db).unwrap();
        let message = crate::domain::Message {
            id: uuid::Uuid::new_v4().to_string(), role: "assistant".into(), content: "Gotowe".into(),
            model_id: Some("openai/test".into()), task_type: Some("coding".into()),
            created_at: chrono::Utc::now().to_rfc3339(), route_reason: None,
            activities: vec![crate::domain::ChatActivity {
                id: "tool-1".into(), tool: "bash".into(), title: "cargo test".into(),
                detail: Some("cargo test".into()), output: Some("ok".into()),
            }],
            attachments: vec![crate::domain::ImageAttachment {
                name: "screen.png".into(), mime_type: "image/png".into(), data: "YWJj".into(),
            }],
        };
        super::update_assistant_message(&db, &message, &chat.id).unwrap();
        let loaded = super::get_messages(&db, &chat.id).unwrap();
        assert_eq!(loaded[0].activities[0].title, "cargo test");
        assert_eq!(loaded[0].attachments[0].name, "screen.png");
        drop(db);
        std::fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn preference_survives_reopening_database() {
        let directory = std::env::temp_dir().join(format!("smartrouter-test-{}", uuid::Uuid::new_v4()));
        let path = directory.join("test.sqlite3");
        {
            let db = open_database(&path).unwrap();
            set_preference(&db, "ollama_url", "http://localhost:11435").unwrap();
        }
        {
            let db = open_database(&path).unwrap();
            assert_eq!(get_preference(&db, "ollama_url").unwrap().as_deref(), Some("http://localhost:11435"));
        }
        std::fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn searches_message_content_with_polish_case_and_deduplicates() {
        let directory = std::env::temp_dir().join(format!("smartrouter-test-{}", uuid::Uuid::new_v4()));
        {
            let db = open_database(&directory.join("test.sqlite3")).unwrap();
            let chat = super::create_chat(&db).unwrap();
            for content in ["Pierwsza wiadomość", "Zażółć gęślą jaźń", "ZAŻÓŁĆ ponownie"] {
                let message = crate::domain::Message {
                    id: uuid::Uuid::new_v4().to_string(), role: "user".to_owned(), content: content.to_owned(),
                    model_id: None, task_type: None, created_at: chrono::Utc::now().to_rfc3339(), route_reason: None,
                    activities: Vec::new(),
                    attachments: Vec::new(),
                };
                super::insert_message(&db, &message, &chat.id).unwrap();
            }
            let found = super::search_chats(&db, "ZAŻÓŁĆ").unwrap();
            assert_eq!(found.len(), 1);
            assert_eq!(found[0].chat.id, chat.id);
            assert!(super::search_chats(&db, "nieistniejące").unwrap().is_empty());
        }
        std::fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn edits_deletes_projects_and_clears_chat_messages() {
        let directory = std::env::temp_dir().join(format!("smartrouter-test-{}", uuid::Uuid::new_v4()));
        {
            let mut db = open_database(&directory.join("test.sqlite3")).unwrap();
            let chat = super::create_chat(&db).unwrap();
            let message = crate::domain::Message {
                id: uuid::Uuid::new_v4().to_string(), role: "user".to_owned(), content: "Wiadomość".to_owned(),
                model_id: None, task_type: None, created_at: chrono::Utc::now().to_rfc3339(), route_reason: None,
                activities: Vec::new(),
                attachments: Vec::new(),
            };
            super::insert_message(&db, &message, &chat.id).unwrap();
            super::save_comparison_result(&db, "a", "pair", &chat.id, "ollama", "m", "odp", "coding").unwrap();
            super::save_comparison_result(&db, "b", "pair", &chat.id, "openai", "n", "odp", "coding").unwrap();
            super::select_comparison_winner(&mut db, "pair", "a").unwrap();
            let space = super::create_space(&db, "Stary").unwrap();
            super::assign_space(&db, &chat.id, Some(&space.id)).unwrap();
            super::add_space_note(&db, Some(&space.id), "notatka").unwrap();
            let renamed = super::rename_space(&db, &space.id, "  Nowy  ").unwrap();
            assert_eq!(renamed.name, "Nowy");
            assert!(super::rename_space(&db, &space.id, "   ").is_err());
            assert!(super::rename_space(&db, "brak", "Nowy").is_err());
            super::clear_chat_messages(&mut db, &chat.id).unwrap();
            assert!(super::get_messages(&db, &chat.id).unwrap().is_empty());
            assert!(super::display_messages(&db, &chat.id).unwrap().is_empty());
            let results: i64 = db.query_row("SELECT COUNT(*) FROM comparison_results WHERE chat_id = ?1", [&chat.id], |row| row.get(0)).unwrap();
            let votes: i64 = db.query_row("SELECT COUNT(*) FROM comparison_votes", [], |row| row.get(0)).unwrap();
            assert_eq!((results, votes), (0, 0));
            super::delete_space(&mut db, &space.id).unwrap();
            assert!(super::list_spaces(&db).unwrap().is_empty());
            assert_eq!(super::chat_space(&db, &chat.id).unwrap(), None);
            assert!(super::space_notes(&db, Some(&space.id)).unwrap().is_empty());
            assert!(super::delete_space(&mut db, &space.id).is_err());
        }
        std::fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn stores_costs_and_accumulates_estimated_savings() {
        let directory = std::env::temp_dir().join(format!("smartrouter-test-{}", uuid::Uuid::new_v4()));
        {
            let db = open_database(&directory.join("test.sqlite3")).unwrap();
            let budget = super::ModelBudget {
                provider_id: "ollama".to_owned(), model_id: "test".to_owned(),
                daily_requests: Some(100), used_today: 0, cost_per_request_pln: Some(0.02),
            };
            super::set_model_budget(&db, &budget).unwrap();
            let saved = super::model_budgets(&db).unwrap();
            assert_eq!(saved[0].cost_per_request_pln, Some(0.02));
            super::record_savings(&db, 0.10).unwrap();
            super::record_savings(&db, 0.20).unwrap();
            let total = super::usage_summary(&db).unwrap().estimated_savings_pln.unwrap();
            assert!((total - 0.30).abs() < 0.00001);
        }
        std::fs::remove_dir_all(directory).unwrap();
    }
}

pub fn save_comparison_result(connection: &Connection, id: &str, comparison_id: &str, chat_id: &str, provider: &str, model: &str, content: &str, task: &str) -> Result<(), String> {
    connection.execute("INSERT INTO comparison_results (id, comparison_id, chat_id, provider_id, model_id, content, task_type, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
        params![id, comparison_id, chat_id, provider, model, content, task, Utc::now().to_rfc3339()]).map_err(|error| error.to_string())?;
    Ok(())
}

pub fn select_comparison_winner(connection: &mut Connection, comparison_id: &str, winner_id: &str) -> Result<Message, String> {
    let transaction = connection.transaction().map_err(|error| error.to_string())?;
    let (chat_id, message): (String, Message) = transaction.query_row(
        "SELECT chat_id, model_id, content, task_type, created_at FROM comparison_results WHERE id = ?1 AND comparison_id = ?2",
        params![winner_id, comparison_id], |row| Ok((row.get(0)?, Message {
            id: winner_id.to_owned(), role: "assistant".to_owned(), model_id: Some(row.get(1)?), content: row.get(2)?,
            task_type: Some(row.get(3)?), created_at: row.get(4)?, route_reason: Some("Wybrany wynik porównania".to_owned()),
            activities: Vec::new(),
            attachments: Vec::new(),
        }))
    ).map_err(|error| error.to_string())?;
    let count: i64 = transaction.query_row("SELECT COUNT(*) FROM comparison_results WHERE comparison_id = ?1", [comparison_id], |row| row.get(0))
        .map_err(|error| error.to_string())?;
    if count >= 2 {
        transaction.execute("INSERT INTO comparison_votes (comparison_id, winner_id, created_at) VALUES (?1, ?2, ?3)",
            params![comparison_id, winner_id, Utc::now().to_rfc3339()]).map_err(|error| error.to_string())?;
    }
    update_assistant_message(&transaction, &message, &chat_id)?;
    transaction.commit().map_err(|error| error.to_string())?;
    Ok(message)
}

pub fn apply_local_votes(connection: &Connection, ranking: &mut crate::domain::RankingDocument) -> Result<(), String> {
    let mut statement = connection.prepare(
        "SELECT r.task_type, r.provider_id, r.model_id, COUNT(*), SUM(CASE WHEN v.winner_id = r.id THEN 1 ELSE 0 END)
         FROM comparison_results r JOIN comparison_votes v ON v.comparison_id = r.comparison_id
         GROUP BY r.task_type, r.provider_id, r.model_id"
    ).map_err(|error| error.to_string())?;
    let rows = statement.query_map([], |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?, row.get::<_, String>(2)?, row.get::<_, i64>(3)? as u64, row.get::<_, i64>(4)? as u64)))
        .map_err(|error| error.to_string())?;
    for row in rows {
        let (task, provider, model, count, wins) = row.map_err(|error| error.to_string())?;
        if let Some(entry) = ranking.entries.iter_mut().find(|entry| entry.task_type == task && entry.provider_id == provider && entry.model_id == model) {
            let prior = 4.0_f32;
            entry.score = (entry.score * prior + wins as f32) / (prior + count as f32);
            entry.sample_count += count;
        }
    }
    Ok(())
}

#[derive(Clone, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentRole {
    pub id: String,
    pub name: String,
    pub instruction: String,
    pub provider_id: Option<String>,
    pub model_id: Option<String>,
}

pub fn list_roles(connection: &Connection) -> Result<Vec<AgentRole>, String> {
    let mut statement = connection.prepare("SELECT id, name, instruction, provider_id, model_id FROM agent_roles ORDER BY name")
        .map_err(|error| error.to_string())?;
    let rows = statement.query_map([], |row| Ok(AgentRole { id: row.get(0)?, name: row.get(1)?, instruction: row.get(2)?, provider_id: row.get(3)?, model_id: row.get(4)? }))
        .map_err(|error| error.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|error| error.to_string())
}

pub fn save_role(connection: &Connection, role: &AgentRole) -> Result<(), String> {
    if role.name.trim().is_empty() || role.instruction.trim().is_empty() { return Err("Podaj nazwę i opis roli.".to_owned()); }
    connection.execute("INSERT INTO agent_roles (id, name, instruction, provider_id, model_id) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(id) DO UPDATE SET name=excluded.name, instruction=excluded.instruction, provider_id=excluded.provider_id, model_id=excluded.model_id",
        params![role.id, role.name, role.instruction, role.provider_id, role.model_id]).map_err(|error| error.to_string())?;
    Ok(())
}

pub fn delete_role(connection: &Connection, id: &str) -> Result<(), String> {
    connection.execute("DELETE FROM agent_roles WHERE id = ?1", [id]).map_err(|error| error.to_string())?;
    Ok(())
}

#[derive(Clone, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelBudget {
    pub provider_id: String,
    pub model_id: String,
    pub daily_requests: Option<u64>,
    pub used_today: u64,
    pub cost_per_request_pln: Option<f64>,
}

pub fn model_budgets(connection: &Connection) -> Result<Vec<ModelBudget>, String> {
    let day = Utc::now().format("%Y-%m-%d").to_string();
    let mut statement = connection.prepare(
        "WITH models AS (
           SELECT provider_id, model_id FROM model_budgets
           UNION SELECT provider_id, model_id FROM model_usage WHERE day = ?1
         )
         SELECT m.provider_id, m.model_id, b.daily_requests, COALESCE(u.requests, 0), c.cost_pln
         FROM models m LEFT JOIN model_budgets b ON m.provider_id = b.provider_id AND m.model_id = b.model_id
         LEFT JOIN model_usage u ON m.provider_id = u.provider_id AND m.model_id = u.model_id AND u.day = ?1
         LEFT JOIN model_costs c ON m.provider_id = c.provider_id AND m.model_id = c.model_id
         ORDER BY m.provider_id, m.model_id"
    ).map_err(|error| error.to_string())?;
    let rows = statement.query_map([day], |row| Ok(ModelBudget {
        provider_id: row.get(0)?, model_id: row.get(1)?, daily_requests: row.get::<_, Option<i64>>(2)?.map(|value| value as u64), used_today: row.get::<_, i64>(3)? as u64,
        cost_per_request_pln: row.get(4)?
    })).map_err(|error| error.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|error| error.to_string())
}

pub fn set_model_budget(connection: &Connection, budget: &ModelBudget) -> Result<(), String> {
    if budget.daily_requests == Some(0) { return Err("Limit musi być większy od zera.".to_owned()); }
    if budget.cost_per_request_pln.is_some_and(|cost| !cost.is_finite() || cost < 0.0) {
        return Err("Koszt musi być nieujemną liczbą.".to_owned());
    }
    let daily_requests = budget.daily_requests.map(i64::try_from).transpose().map_err(|_| "Limit jest zbyt duży.".to_owned())?;
    connection.execute(
        "INSERT INTO model_budgets (provider_id, model_id, daily_requests) VALUES (?1, ?2, ?3)
         ON CONFLICT(provider_id, model_id) DO UPDATE SET daily_requests = excluded.daily_requests",
        params![budget.provider_id, budget.model_id, daily_requests],
    ).map_err(|error| error.to_string())?;
    if let Some(cost) = budget.cost_per_request_pln {
        connection.execute("INSERT INTO model_costs (provider_id, model_id, cost_pln) VALUES (?1, ?2, ?3)
            ON CONFLICT(provider_id, model_id) DO UPDATE SET cost_pln = excluded.cost_pln",
            params![budget.provider_id, budget.model_id, cost]).map_err(|error| error.to_string())?;
    } else {
        connection.execute("DELETE FROM model_costs WHERE provider_id = ?1 AND model_id = ?2",
            params![budget.provider_id, budget.model_id]).map_err(|error| error.to_string())?;
    }
    Ok(())
}

pub fn record_savings(connection: &Connection, amount: f64) -> Result<(), String> {
    if !amount.is_finite() || amount <= 0.0 { return Ok(()); }
    let day = Utc::now().format("%Y-%m-%d").to_string();
    connection.execute("INSERT INTO routing_savings (day, amount_pln) VALUES (?1, ?2)
        ON CONFLICT(day) DO UPDATE SET amount_pln = amount_pln + excluded.amount_pln",
        params![day, amount]).map_err(|error| error.to_string())?;
    Ok(())
}

pub fn record_model_request(connection: &Connection, provider: &str, model: &str) -> Result<(), String> {
    let day = Utc::now().format("%Y-%m-%d").to_string();
    connection.execute(
        "INSERT INTO model_usage (provider_id, model_id, day, requests) VALUES (?1, ?2, ?3, 1)
         ON CONFLICT(provider_id, model_id, day) DO UPDATE SET requests = requests + 1",
        params![provider, model, day],
    ).map_err(|error| error.to_string())?;
    Ok(())
}

#[derive(Clone, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UsageSummary {
    pub total_requests: u64,
    pub local_requests: u64,
    pub today_requests: u64,
    pub estimated_savings_pln: Option<f64>,
}

pub fn usage_summary(connection: &Connection) -> Result<UsageSummary, String> {
    let day = Utc::now().format("%Y-%m-%d").to_string();
    let savings: Option<f64> = connection.query_row("SELECT SUM(amount_pln) FROM routing_savings", [], |row| row.get(0))
        .map_err(|error| error.to_string())?;
    connection.query_row(
        "SELECT COALESCE(SUM(requests), 0),
         COALESCE(SUM(CASE WHEN provider_id = 'ollama' THEN requests ELSE 0 END), 0),
         COALESCE(SUM(CASE WHEN day = ?1 THEN requests ELSE 0 END), 0) FROM model_usage",
        [day], |row| Ok(UsageSummary { total_requests: row.get::<_, i64>(0)? as u64, local_requests: row.get::<_, i64>(1)? as u64, today_requests: row.get::<_, i64>(2)? as u64, estimated_savings_pln: savings }),
    ).map_err(|error| error.to_string())
}

#[derive(Clone, serde::Serialize, serde::Deserialize)]
pub struct McpServer {
    pub id: String,
    pub name: String,
    pub url: String,
}

pub fn list_mcp_servers(connection: &Connection) -> Result<Vec<McpServer>, String> {
    let mut statement = connection.prepare("SELECT id, name, url FROM mcp_servers ORDER BY name")
        .map_err(|error| error.to_string())?;
    let rows = statement.query_map([], |row| Ok(McpServer { id: row.get(0)?, name: row.get(1)?, url: row.get(2)? }))
        .map_err(|error| error.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|error| error.to_string())
}

pub fn save_mcp_server(connection: &Connection, server: &McpServer) -> Result<(), String> {
    if server.name.trim().is_empty() { return Err("Podaj nazwę serwera.".to_owned()); }
    let url = reqwest::Url::parse(&server.url).map_err(|_| "Podaj poprawny adres serwera.".to_owned())?;
    if !matches!(url.scheme(), "http" | "https") { return Err("Podaj adres HTTP lub HTTPS.".to_owned()); }
    connection.execute("INSERT INTO mcp_servers (id, name, url) VALUES (?1, ?2, ?3) ON CONFLICT(id) DO UPDATE SET name=excluded.name, url=excluded.url",
        params![server.id, server.name.trim(), server.url]).map_err(|error| error.to_string())?;
    Ok(())
}

pub fn delete_mcp_server(connection: &Connection, id: &str) -> Result<(), String> {
    connection.execute("DELETE FROM mcp_servers WHERE id = ?1", [id]).map_err(|error| error.to_string())?;
    Ok(())
}

#[derive(serde::Serialize)]
pub struct VoteAggregate {
    pub task_type: String,
    pub provider_id: String,
    pub model_id: String,
    pub comparisons: u64,
    pub wins: u64,
}

pub fn vote_aggregates(connection: &Connection) -> Result<Vec<VoteAggregate>, String> {
    let mut statement = connection.prepare(
        "SELECT r.task_type, r.provider_id, r.model_id, COUNT(*), SUM(CASE WHEN v.winner_id = r.id THEN 1 ELSE 0 END)
         FROM comparison_results r JOIN comparison_votes v ON v.comparison_id = r.comparison_id
         GROUP BY r.task_type, r.provider_id, r.model_id
         ORDER BY r.task_type, r.provider_id, r.model_id"
    ).map_err(|error| error.to_string())?;
    let rows = statement.query_map([], |row| Ok(VoteAggregate {
        task_type: row.get(0)?, provider_id: row.get(1)?, model_id: row.get(2)?,
        comparisons: row.get::<_, i64>(3)? as u64, wins: row.get::<_, i64>(4)? as u64,
    })).map_err(|error| error.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|error| error.to_string())
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DisplayMessage {
    #[serde(flatten)]
    pub message: Message,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub comparison_id: Option<String>,
    pub done: bool,
}

pub fn display_messages(connection: &Connection, chat_id: &str) -> Result<Vec<DisplayMessage>, String> {
    let mut statement = connection.prepare(
        "SELECT id, role, content, model_id, task_type, created_at, route_reason, comparison_id FROM (
           SELECT id, role, content, model_id, task_type, created_at, route_reason, NULL AS comparison_id
             FROM messages WHERE chat_id = ?1
           UNION ALL
           SELECT r.id, 'assistant', r.content, r.model_id, r.task_type, r.created_at, 'Porównanie modeli', r.comparison_id
             FROM comparison_results r WHERE r.chat_id = ?1 AND NOT EXISTS (
               SELECT 1 FROM comparison_results selected JOIN messages m ON m.id = selected.id
               WHERE selected.comparison_id = r.comparison_id
             )
         ) ORDER BY created_at ASC, comparison_id ASC, id ASC"
    ).map_err(|error| error.to_string())?;
    let rows = statement.query_map([chat_id], |row| Ok(DisplayMessage {
        message: Message { id: row.get(0)?, role: row.get(1)?, content: row.get(2)?, model_id: row.get(3)?,
            task_type: row.get(4)?, created_at: row.get(5)?, route_reason: row.get(6)?, activities: Vec::new(), attachments: Vec::new() },
        comparison_id: row.get(7)?, done: true,
    })).map_err(|error| error.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|error| error.to_string())
}

#[derive(serde::Serialize)]
pub struct ProjectSpace { pub id: String, pub name: String }

pub fn list_spaces(db: &Connection) -> Result<Vec<ProjectSpace>, String> {
    let mut statement = db.prepare("SELECT id, name FROM project_spaces ORDER BY name").map_err(|e| e.to_string())?;
    let rows = statement.query_map([], |row| Ok(ProjectSpace { id: row.get(0)?, name: row.get(1)? })).map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

pub fn create_space(db: &Connection, name: &str) -> Result<ProjectSpace, String> {
    let name = name.trim();
    if name.is_empty() || name.chars().count() > 100 { return Err("Podaj nazwę projektu do 100 znaków.".to_owned()); }
    let space = ProjectSpace { id: uuid::Uuid::new_v4().to_string(), name: name.to_owned() };
    db.execute("INSERT INTO project_spaces (id, name) VALUES (?1, ?2)", params![space.id, space.name]).map_err(|e| e.to_string())?;
    Ok(space)
}

pub fn rename_space(db: &Connection, id: &str, name: &str) -> Result<ProjectSpace, String> {
    let name = name.trim();
    if name.is_empty() || name.chars().count() > 100 { return Err("Podaj nazwę projektu do 100 znaków.".to_owned()); }
    let changed = db.execute("UPDATE project_spaces SET name = ?2 WHERE id = ?1", params![id, name]).map_err(|e| e.to_string())?;
    if changed == 0 { return Err("Nie znaleziono projektu.".to_owned()); }
    Ok(ProjectSpace { id: id.to_owned(), name: name.to_owned() })
}

pub fn delete_space(db: &mut Connection, id: &str) -> Result<(), String> {
    let transaction = db.transaction().map_err(|e| e.to_string())?;
    let changed = transaction.execute("DELETE FROM project_spaces WHERE id = ?1", [id]).map_err(|e| e.to_string())?;
    if changed == 0 { return Err("Nie znaleziono projektu.".to_owned()); }
    transaction.commit().map_err(|e| e.to_string())
}

pub fn assign_space(db: &Connection, chat_id: &str, space_id: Option<&str>) -> Result<(), String> {
    if let Some(id) = space_id {
        db.execute("INSERT INTO chat_spaces (chat_id, space_id) VALUES (?1, ?2) ON CONFLICT(chat_id) DO UPDATE SET space_id=excluded.space_id",
            params![chat_id, id]).map_err(|e| e.to_string())?;
    } else {
        db.execute("DELETE FROM chat_spaces WHERE chat_id = ?1", [chat_id]).map_err(|e| e.to_string())?;
    }
    Ok(())
}

pub fn chat_space(db: &Connection, chat_id: &str) -> Result<Option<String>, String> {
    use rusqlite::OptionalExtension;
    db.query_row("SELECT space_id FROM chat_spaces WHERE chat_id = ?1", [chat_id], |row| row.get(0))
        .optional().map_err(|e| e.to_string())
}

pub fn space_notes(db: &Connection, space_id: Option<&str>) -> Result<Vec<ProjectNote>, String> {
    let Some(id) = space_id else { return list_notes(db); };
    let mut statement = db.prepare("SELECT id, content, updated_at FROM space_notes WHERE space_id = ?1 ORDER BY updated_at DESC")
        .map_err(|e| e.to_string())?;
    let rows = statement.query_map([id], |row| Ok(ProjectNote { id: row.get(0)?, content: row.get(1)?, updated_at: row.get(2)? }))
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

pub fn add_space_note(db: &Connection, space_id: Option<&str>, content: &str) -> Result<ProjectNote, String> {
    let Some(id) = space_id else { return add_note(db, content); };
    let content = content.trim();
    if content.is_empty() { return Err("Notatka nie może być pusta.".to_owned()); }
    let note = ProjectNote { id: uuid::Uuid::new_v4().to_string(), content: content.to_owned(), updated_at: Utc::now().to_rfc3339() };
    db.execute("INSERT INTO space_notes (id, space_id, content, updated_at) VALUES (?1, ?2, ?3, ?4)",
        params![note.id, id, note.content, note.updated_at]).map_err(|e| e.to_string())?;
    Ok(note)
}

pub fn delete_space_note(db: &Connection, id: &str) -> Result<(), String> {
    delete_note(db, id)?;
    db.execute("DELETE FROM space_notes WHERE id = ?1", [id]).map_err(|e| e.to_string())?;
    Ok(())
}

pub fn chat_notes(db: &Connection, chat_id: &str) -> Result<Vec<ProjectNote>, String> {
    let space = chat_space(db, chat_id)?;
    space_notes(db, space.as_deref())
}

/// Usuwa wiadomości i wyniki porównań rozmowy z bazy.
pub fn clear_chat_messages(connection: &mut Connection, chat_id: &str) -> Result<(), String> {
    let transaction = connection.transaction().map_err(|e| e.to_string())?;
    transaction.execute("DELETE FROM comparison_votes WHERE winner_id IN (SELECT id FROM comparison_results WHERE chat_id = ?1)", [chat_id])
        .map_err(|e| e.to_string())?;
    transaction.execute("DELETE FROM comparison_results WHERE chat_id = ?1", [chat_id]).map_err(|e| e.to_string())?;
    transaction.execute("DELETE FROM messages WHERE chat_id = ?1", [chat_id]).map_err(|e| e.to_string())?;
    transaction.commit().map_err(|e| e.to_string())
}

#[derive(Clone, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentTeam {
    pub id: String,
    pub name: String,
    pub role_ids: Vec<String>,
}

pub fn list_teams(db: &Connection) -> Result<Vec<AgentTeam>, String> {
    let mut statement = db.prepare("SELECT id, name, role_ids FROM agent_teams ORDER BY name").map_err(|e| e.to_string())?;
    let rows = statement.query_map([], |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?, row.get::<_, String>(2)?)))
        .map_err(|e| e.to_string())?;
    let mut teams = Vec::new();
    for row in rows {
        let (id, name, ids) = row.map_err(|e| e.to_string())?;
        let role_ids = serde_json::from_str(&ids).map_err(|e| e.to_string())?;
        teams.push(AgentTeam { id, name, role_ids });
    }
    Ok(teams)
}

pub fn save_team(db: &Connection, team: &AgentTeam) -> Result<(), String> {
    let unique: std::collections::HashSet<_> = team.role_ids.iter().collect();
    if team.name.trim().is_empty() || team.name.chars().count() > 100 || team.role_ids.is_empty() || unique.len() != team.role_ids.len() {
        return Err("Podaj nazwę zespołu i unikalne role.".to_owned());
    }
    let roles = list_roles(db)?;
    if team.role_ids.iter().any(|id| !roles.iter().any(|role| &role.id == id)) {
        return Err("Zespół zawiera nieznaną rolę.".to_owned());
    }
    let ids = serde_json::to_string(&team.role_ids).map_err(|e| e.to_string())?;
    db.execute("INSERT INTO agent_teams (id, name, role_ids) VALUES (?1, ?2, ?3)
        ON CONFLICT(id) DO UPDATE SET name=excluded.name, role_ids=excluded.role_ids",
        params![team.id, team.name.trim(), ids]).map_err(|e| e.to_string())?;
    Ok(())
}

pub fn delete_team(db: &Connection, id: &str) -> Result<(), String> {
    db.execute("DELETE FROM agent_teams WHERE id = ?1", [id]).map_err(|e| e.to_string())?;
    Ok(())
}

#[derive(serde::Deserialize)]
pub struct TeamTemplate {
    pub version: u32,
    pub name: String,
    pub roles: Vec<TemplateRole>,
}

#[derive(serde::Deserialize)]
pub struct TemplateRole {
    pub name: String,
    pub instruction: String,
}

#[derive(serde::Serialize)]
pub struct ImportedTeam {
    pub team: AgentTeam,
    pub roles: Vec<AgentRole>,
}

pub fn import_team(db: &mut Connection, template: TeamTemplate) -> Result<ImportedTeam, String> {
    if template.version != 1 || template.name.trim().is_empty() || template.name.chars().count() > 100 ||
        template.roles.is_empty() || template.roles.len() > 50 ||
        template.roles.iter().any(|role| role.name.trim().is_empty() || role.name.chars().count() > 100 ||
            role.instruction.trim().is_empty() || role.instruction.chars().count() > 10000) {
        return Err("Nieprawidłowy szablon zespołu.".to_owned());
    }
    let transaction = db.transaction().map_err(|e| e.to_string())?;
    let roles: Vec<AgentRole> = template.roles.into_iter().map(|role| AgentRole {
        id: uuid::Uuid::new_v4().to_string(), name: role.name.trim().to_owned(),
        instruction: role.instruction.trim().to_owned(), provider_id: None, model_id: None,
    }).collect();
    for role in &roles { save_role(&transaction, role)?; }
    let team = AgentTeam { id: uuid::Uuid::new_v4().to_string(), name: template.name.trim().to_owned(),
        role_ids: roles.iter().map(|role| role.id.clone()).collect() };
    save_team(&transaction, &team)?;
    transaction.commit().map_err(|e| e.to_string())?;
    Ok(ImportedTeam { team, roles })
}
