use crate::{profile, providers::ChatMessage};

/// Reduces formatting-only prompt overhead without changing the user's wording or code.
///
/// Inline code is kept verbatim as well: whitespace can be meaningful in a command, a
/// regular expression, or an identifier example.
pub fn optimize_user_text(text: &str) -> String {
    let mut result = Vec::new();
    let mut in_code_fence = false;
    let mut blank_lines = 0;

    for raw_line in text.trim().lines() {
        let trimmed = raw_line.trim();
        if trimmed.starts_with("```") || trimmed.starts_with("~~~") {
            in_code_fence = !in_code_fence;
            result.push(raw_line.trim_end().to_owned());
            blank_lines = 0;
            continue;
        }
        if in_code_fence {
            result.push(raw_line.trim_end().to_owned());
            blank_lines = 0;
            continue;
        }
        if trimmed.is_empty() {
            blank_lines += 1;
            if blank_lines <= 1 {
                result.push(String::new());
            }
            continue;
        }
        blank_lines = 0;
        result.push(compact_prose_line(trimmed));
    }

    result.join("\n").trim().to_owned()
}

fn compact_prose_line(line: &str) -> String {
    let mut result = String::new();
    let mut inline_code = false;
    let mut pending_space = false;
    let mut escaped = false;

    for character in line.chars() {
        if character == '`' && !escaped {
            if pending_space && !result.is_empty() {
                result.push(' ');
            }
            pending_space = false;
            inline_code = !inline_code;
            result.push(character);
        } else if inline_code {
            result.push(character);
        } else if character.is_whitespace() {
            pending_space = !result.is_empty();
        } else {
            if pending_space {
                result.push(' ');
            }
            pending_space = false;
            result.push(character);
        }
        escaped = character == '\\' && !escaped;
        if character != '\\' {
            escaped = false;
        }
    }

    result
}

/// Retains every system instruction and the newest complete turns that fit the input budget.
/// Older turns are omitted rather than truncated, so the remaining context is coherent.
pub fn compact_history(messages: Vec<ChatMessage>, max_tokens: u64) -> Vec<ChatMessage> {
    let mut system = Vec::new();
    let mut conversation = Vec::new();
    for message in messages {
        if message.role == "system" {
            system.push(message);
        } else {
            conversation.push(message);
        }
    }
    let system_tokens = system
        .iter()
        .map(|message| profile::estimate_tokens(&message.content))
        .sum::<u64>();
    let mut remaining = max_tokens.saturating_sub(system_tokens);
    let mut retained = Vec::new();
    for message in conversation.into_iter().rev() {
        let tokens = profile::estimate_tokens(&message.content);
        if tokens <= remaining || retained.is_empty() {
            remaining = remaining.saturating_sub(tokens);
            retained.push(message);
        } else {
            break;
        }
    }
    retained.reverse();
    system.extend(retained);
    system
}

/// Bounds optional project memory without splitting a note in the middle.
/// Exact duplicate notes cost context but cannot add information, so only their newest copy
/// is retained.
pub fn compact_notes(notes: impl IntoIterator<Item = String>, max_chars: usize) -> String {
    let mut seen = std::collections::HashSet::new();
    let notes = notes
        .into_iter()
        .map(|note| optimize_user_text(&note))
        .filter(|note| !note.is_empty())
        .filter(|note| seen.insert(note.clone()))
        .collect::<Vec<_>>();
    let mut selected = Vec::new();
    let mut used = 0usize;
    for note in notes.into_iter().rev() {
        let cost = note.chars().count() + 2;
        if cost <= max_chars.saturating_sub(used) {
            used += cost;
            selected.push(note);
        }
    }
    selected.reverse();
    selected.join("\n\n")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_prose_but_keeps_code_intact() {
        let prompt = optimize_user_text("  Zrób   to. \n\n\n```ts\nconst  x =  1;\n```\n");
        assert_eq!(prompt, "Zrób to.\n\n```ts\nconst  x =  1;\n```");
    }

    #[test]
    fn preserves_inline_code_while_compacting_surrounding_prose() {
        let prompt = optimize_user_text(" Uruchom   `git   status`  i   opisz wynik. ");
        assert_eq!(prompt, "Uruchom `git   status` i opisz wynik.");
    }

    #[test]
    fn keeps_only_the_newest_copy_of_project_memory() {
        let notes = compact_notes(
            ["cel projektu", "  cel   projektu  ", "nowsza decyzja"].map(str::to_owned),
            100,
        );
        assert_eq!(notes, "cel projektu\n\nnowsza decyzja");
    }

    #[test]
    fn keeps_newest_complete_history_within_budget() {
        let messages = vec![
            ChatMessage {
                role: "user".into(),
                content: "a".repeat(40),
                images: Vec::new(),
            },
            ChatMessage {
                role: "assistant".into(),
                content: "b".repeat(40),
                images: Vec::new(),
            },
            ChatMessage {
                role: "user".into(),
                content: "najnowsze".into(),
                images: Vec::new(),
            },
        ];
        let compact = compact_history(messages, 15);
        assert_eq!(compact.last().unwrap().content, "najnowsze");
        assert_eq!(compact.len(), 2);
    }
}
