use std::{collections::HashMap, sync::Mutex};
use tokio::sync::watch;

#[derive(Default)]
pub struct Generations {
    active: Mutex<HashMap<String, watch::Sender<bool>>>,
}

pub struct Generation<'a> {
    chat_id: String,
    registry: &'a Generations,
}

impl Generations {
    pub fn begin(&self, chat_id: &str) -> Result<(Generation<'_>, watch::Receiver<bool>), String> {
        let mut active = self.active.lock().map_err(|error| error.to_string())?;
        if active.contains_key(chat_id) {
            return Err("Ta rozmowa już generuje odpowiedź.".to_owned());
        }
        let (sender, receiver) = watch::channel(false);
        active.insert(chat_id.to_owned(), sender);
        Ok((Generation { chat_id: chat_id.to_owned(), registry: self }, receiver))
    }

    pub fn is_active(&self) -> bool {
        self.active.lock().map(|active| !active.is_empty()).unwrap_or(true)
    }

    pub fn stop(&self, chat_id: &str) -> Result<(), String> {
        let active = self.active.lock().map_err(|error| error.to_string())?;
        if let Some(sender) = active.get(chat_id) { let _ = sender.send(true); }
        Ok(())
    }
}

impl Drop for Generation<'_> {
    fn drop(&mut self) {
        if let Ok(mut active) = self.registry.active.lock() { active.remove(&self.chat_id); }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn stop_is_scoped_and_cleanup_allows_restart() {
        let registry = Generations::default();
        let (generation, mut first) = registry.begin("a").unwrap();
        let (_other, second) = registry.begin("b").unwrap();
        assert!(registry.begin("a").is_err());
        registry.stop("a").unwrap();
        first.changed().await.unwrap();
        assert!(*first.borrow());
        assert!(!*second.borrow());
        drop(generation);
        assert!(registry.begin("a").is_ok());
    }
}
