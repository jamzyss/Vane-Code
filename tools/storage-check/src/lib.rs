#![allow(dead_code)]
#[path = "../../../src-tauri/src/domain.rs"]
mod domain;
#[path = "../../../src-tauri/src/storage.rs"]
mod storage;
#[path = "../../../src-tauri/src/profile.rs"]
mod profile;
#[path = "../../../src-tauri/src/opencode.rs"]
mod opencode;
#[path = "../../../src-tauri/src/providers/mod.rs"]
mod providers;

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn aggregates_only_completed_comparisons() {
        let path = std::env::temp_dir().join(format!("smartrouter-votes-{}.sqlite", std::process::id()));
        let mut db = storage::open_database(&path).unwrap();
        db.execute_batch(
            "INSERT INTO chats VALUES ('chat', 'title', 'now', 'now');
             INSERT INTO comparison_results VALUES ('a', 'pair', 'chat', 'ollama', 'a', 'private', 'coding', 'now');
             INSERT INTO comparison_results VALUES ('b', 'pair', 'chat', 'openai', 'b', 'private', 'coding', 'now');
             INSERT INTO comparison_results VALUES ('c', 'unfinished', 'chat', 'ollama', 'a', 'private', 'coding', 'now');
             INSERT INTO comparison_votes VALUES ('pair', 'a', 'now');"
        ).unwrap();
        let votes = storage::vote_aggregates(&db).unwrap();
        assert_eq!(votes.len(), 2);
        let winner = votes.iter().find(|vote| vote.model_id == "a").unwrap();
        assert_eq!((winner.comparisons, winner.wins), (1, 1));
        let loser = votes.iter().find(|vote| vote.model_id == "b").unwrap();
        assert_eq!((loser.comparisons, loser.wins), (1, 0));
        let display = storage::display_messages(&db, "chat").unwrap();
        assert_eq!(display.iter().filter(|item| item.comparison_id.is_some()).count(), 3);
        storage::select_comparison_winner(&mut db, "unfinished", "c").unwrap();
        let vote_count: i64 = db.query_row("SELECT COUNT(*) FROM comparison_votes WHERE comparison_id = 'unfinished'", [], |row| row.get(0)).unwrap();
        assert_eq!(vote_count, 0);
        let display = storage::display_messages(&db, "chat").unwrap();
        assert_eq!(display.iter().filter(|item| item.comparison_id.is_some()).count(), 2);
        assert!(display.iter().any(|item| item.message.id == "c" && item.comparison_id.is_none()));
        let a = storage::create_space(&db, "Projekt A").unwrap();
        let b = storage::create_space(&db, "Projekt B").unwrap();
        storage::add_note(&db, "domyślna").unwrap();
        storage::add_space_note(&db, Some(&a.id), "notatka A").unwrap();
        storage::add_space_note(&db, Some(&b.id), "notatka B").unwrap();
        storage::assign_space(&db, "chat", Some(&a.id)).unwrap();
        let notes = storage::chat_notes(&db, "chat").unwrap();
        assert_eq!(notes.len(), 1);
        assert_eq!(notes[0].content, "notatka A");
        storage::assign_space(&db, "chat", None).unwrap();
        assert_eq!(storage::chat_notes(&db, "chat").unwrap()[0].content, "domyślna");
        storage::record_model_request(&db, "ollama", "unbudgeted").unwrap();
        storage::record_model_request(&db, "ollama", "unbudgeted").unwrap();
        let usage = storage::model_budgets(&db).unwrap();
        let unbudgeted = usage.iter().find(|item| item.model_id == "unbudgeted").unwrap();
        assert_eq!(unbudgeted.used_today, 2);
        assert!(unbudgeted.daily_requests.is_none());
        let role = storage::AgentRole { id: "role".into(), name: "Projektant".into(),
            instruction: "Przygotuj układ".into(), provider_id: None, model_id: None };
        storage::save_role(&db, &role).unwrap();
        let team = storage::AgentTeam { id: "team".into(), name: "Zespół".into(), role_ids: vec!["role".into()] };
        storage::save_team(&db, &team).unwrap();
        assert_eq!(storage::list_teams(&db).unwrap()[0].role_ids, vec!["role"]);
        let invalid = storage::AgentTeam { id: "bad".into(), name: "Błąd".into(), role_ids: vec!["missing".into()] };
        assert!(storage::save_team(&db, &invalid).is_err());
        storage::delete_team(&db, "team").unwrap();
        assert!(storage::list_teams(&db).unwrap().is_empty());
        let template = || storage::TeamTemplate { version: 1, name: "Import".into(),
            roles: vec![storage::TemplateRole { name: "Rola".into(), instruction: "Opis".into() }] };
        let imported = storage::import_team(&mut db, template()).unwrap();
        assert_eq!(imported.team.role_ids, vec![imported.roles[0].id.clone()]);
        let before = storage::list_roles(&db).unwrap().len();
        db.execute_batch("CREATE TRIGGER fail_team BEFORE INSERT ON agent_teams BEGIN SELECT RAISE(ABORT, 'test'); END;").unwrap();
        assert!(storage::import_team(&mut db, template()).is_err());
        assert_eq!(storage::list_roles(&db).unwrap().len(), before);
        drop(db);
        let _ = std::fs::remove_file(path);
    }
}
#[path = "../../../src-tauri/src/generations.rs"] mod generations;
