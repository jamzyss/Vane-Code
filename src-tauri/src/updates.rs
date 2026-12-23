use crate::profile::UpdatePreferences;
use chrono::Utc;
use serde::Serialize;
use std::{
    path::PathBuf,
    sync::{Arc, Mutex},
    time::Duration,
};
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_updater::{Error as UpdateError, Update, Updater, UpdaterExt};

pub const STABLE_ENDPOINT: &str =
    "https://github.com/jamzyss/Vane-Code/releases/latest/download/latest.json";
pub const EARLY_ENDPOINT: &str =
    "https://github.com/jamzyss/Vane-Code/releases/download/early-access/latest.json";
pub const EARLY_TAG: &str = "early-access";
const CHECK_INTERVAL: Duration = Duration::from_secs(6 * 60 * 60);
const START_DELAY: Duration = Duration::from_secs(8);
const TEAM_REQUEST_FILE: &str = "team-update-request";

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateStatus {
    pub channel: String,
    pub state: String,
    pub current_version: String,
    pub available_version: Option<String>,
    pub notes: Option<String>,
    pub progress: Option<u64>,
    pub total: Option<u64>,
    pub message: String,
    pub checked_at: Option<String>,
}

impl UpdateStatus {
    fn idle(channel: &str, current_version: &str) -> Self {
        Self {
            channel: channel.to_owned(),
            state: "idle".into(),
            current_version: current_version.to_owned(),
            available_version: None,
            notes: None,
            progress: None,
            total: None,
            message: String::new(),
            checked_at: None,
        }
    }
}

struct PendingUpdate {
    raw_json: serde_json::Value,
    bytes: Vec<u8>,
    version: String,
}

struct Inner {
    prefs: UpdatePreferences,
    status: UpdateStatus,
    pending: Option<PendingUpdate>,
    running: bool,
}

pub struct UpdateManager {
    inner: Mutex<Inner>,
    notify: Arc<tokio::sync::Notify>,
}

pub fn channel_for(prefs: &UpdatePreferences) -> &'static str {
    if prefs.early_access { "early" } else { "stable" }
}

pub fn channel_label(channel: &str) -> &'static str {
    if channel == "early" { "Wczesny dostęp" } else { "Stabilny" }
}

pub fn endpoint_for(channel: &str) -> &'static str {
    if channel == "early" { EARLY_ENDPOINT } else { STABLE_ENDPOINT }
}

fn friendly_error(error: UpdateError, channel: &str) -> String {
    let label = channel_label(channel);
    match error {
        UpdateError::ReleaseNotFound => format!(
            "Kanał „{label}” nie ma opublikowanego wydania z plikiem latest.json. Opublikuj wydanie na GitHubie albo sprawdź konfigurację kanału."
        ),
        UpdateError::Reqwest(err)
            if err.status().map(|status| status.as_u16()) == Some(404) =>
        {
            format!(
                "Kanał „{label}” nie ma jeszcze wydania z plikiem latest.json (HTTP 404). Opublikuj wydanie na GitHubie i upewnij się, że repozytorium jest publiczne."
            )
        }
        UpdateError::Reqwest(err) if err.is_connect() || err.is_timeout() => {
            format!("Nie można połączyć się z kanałem „{label}”: {err}")
        }
        UpdateError::Reqwest(err) => format!("Kanał „{label}” zwrócił błąd: {err}"),
        UpdateError::Minisign(err) => format!(
            "Nie udało się zweryfikować podpisu aktualizacji z kanału „{label}”: {err}"
        ),
        UpdateError::SignedVersionMismatch { signed, announced } => format!(
            "Podpis aktualizacji dotyczy wersji {signed}, a kanał ogłasza wersję {announced}."
        ),
        other => format!("Błąd kanału „{label}”: {other}"),
    }
}

impl UpdateManager {
    pub fn new(prefs: UpdatePreferences, current_version: &str) -> Self {
        let channel = channel_for(&prefs);
        Self {
            inner: Mutex::new(Inner {
                prefs,
                status: UpdateStatus::idle(channel, current_version),
                pending: None,
                running: false,
            }),
            notify: Arc::new(tokio::sync::Notify::new()),
        }
    }

    fn lock(&self) -> Result<std::sync::MutexGuard<'_, Inner>, String> {
        self.inner.lock().map_err(|error| error.to_string())
    }

    pub fn snapshot(&self) -> UpdateStatus {
        self.lock()
            .map(|inner| inner.status.clone())
            .unwrap_or_else(|_| UpdateStatus::idle("stable", ""))
    }

    pub fn wake(&self) {
        self.notify.notify_one();
    }

    pub fn notify_handle(&self) -> Arc<tokio::sync::Notify> {
        self.notify.clone()
    }

    pub fn prefs(&self) -> UpdatePreferences {
        self.lock().map(|inner| inner.prefs.clone()).unwrap_or_default()
    }

    fn has_pending(&self) -> bool {
        self.lock().map(|inner| inner.pending.is_some()).unwrap_or(false)
    }

    fn try_begin(&self) -> Result<(), String> {
        let mut inner = self.lock()?;
        if inner.running {
            return Err("Operacja aktualizacji już trwa.".into());
        }
        inner.running = true;
        Ok(())
    }

    fn end(&self) {
        if let Ok(mut inner) = self.lock() {
            inner.running = false;
        }
    }

    fn update_status(
        &self,
        app: &AppHandle,
        mutate: impl FnOnce(&mut UpdateStatus),
    ) -> UpdateStatus {
        let next = match self.lock() {
            Ok(mut inner) => {
                mutate(&mut inner.status);
                inner.status.clone()
            }
            Err(_) => return self.snapshot(),
        };
        let _ = app.emit("updates:status", &next);
        next
    }

    /// Zapisuje nowe preferencje i zeruje pobraną aktualizację po zmianie kanału.
    pub fn set_prefs(&self, app: &AppHandle, prefs: UpdatePreferences) -> UpdateStatus {
        let channel = channel_for(&prefs);
        let (status, changed_channel) = match self.lock() {
            Ok(mut inner) => {
                let changed = inner.status.channel != channel;
                inner.prefs = prefs;
                if changed {
                    inner.pending = None;
                    inner.status = UpdateStatus::idle(channel, &inner.status.current_version);
                } else {
                    inner.status.channel = channel.to_owned();
                }
                (inner.status.clone(), changed)
            }
            Err(_) => return self.snapshot(),
        };
        let _ = app.emit("updates:status", &status);
        if changed_channel {
            self.wake();
        }
        status
    }
}

fn team_request_path(app: &AppHandle) -> Option<PathBuf> {
    app.path()
        .app_data_dir()
        .ok()
        .map(|dir| dir.join(TEAM_REQUEST_FILE))
}

fn build_updater(app: &AppHandle, channel: &str) -> Result<Updater, String> {
    let url = tauri::Url::parse(endpoint_for(channel)).map_err(|error| error.to_string())?;
    app.updater_builder()
        .endpoints(vec![url])
        .map_err(|error| error.to_string())?
        .build()
        .map_err(|error| friendly_error(error, channel))
}

async fn check_channel(app: &AppHandle, channel: &str) -> Result<Option<Update>, String> {
    build_updater(app, channel)?
        .check()
        .await
        .map_err(|error| friendly_error(error, channel))
}

async fn with_running<F, T>(app: &AppHandle, task: F) -> Result<T, String>
where
    F: std::future::Future<Output = Result<T, String>>,
{
    let manager = &app.state::<crate::AppState>().updates;
    manager.try_begin()?;
    let result = task.await;
    manager.end();
    result
}

async fn download_update(
    app: &AppHandle,
    channel: &str,
    update: Update,
) -> Result<UpdateStatus, String> {
    let version = update.version.clone();
    let raw_json = update.raw_json.clone();
    let notes = update.body.clone();
    let manager = &app.state::<crate::AppState>().updates;
    manager.update_status(app, |status| {
        status.state = "downloading".into();
        status.available_version = Some(version.clone());
        status.notes = notes.clone();
        status.progress = Some(0);
        status.total = None;
        status.message = format!("Pobieranie wersji {version}…");
    });

    let progress_app = app.clone();
    let mut downloaded: u64 = 0;
    let bytes = update
        .download(
            move |chunk, total| {
                downloaded += chunk as u64;
                let app = progress_app.clone();
                let version = version.clone();
                app.state::<crate::AppState>().updates.update_status(&app, |status| {
                    status.progress = Some(downloaded);
                    status.total = total;
                    status.message = match total {
                        Some(total) if total > 0 => format!(
                            "Pobieranie wersji {version}… {}%",
                            (downloaded.min(total) * 100 / total)
                        ),
                        _ => format!("Pobieranie wersji {version}…"),
                    };
                });
            },
            || {},
        )
        .await
        .map_err(|error| {
            let message = friendly_error(error, channel);
            manager.update_status(app, |status| {
                status.state = "error".into();
                status.progress = None;
                status.message = message.clone();
            });
            message
        })?;

    if let Ok(mut inner) = manager.lock() {
        inner.pending = Some(PendingUpdate {
            raw_json,
            bytes,
            version: update.version.clone(),
        });
    }
    Ok(manager.update_status(app, |status| {
        status.state = "ready".into();
        status.available_version = Some(update.version.clone());
        status.progress = None;
        status.total = None;
        status.message = format!(
            "Wersja {} jest pobrana i gotowa do instalacji.",
            update.version
        );
    }))
}

fn install_ready(app: &AppHandle) -> Result<(), String> {
    let state = app.state::<crate::AppState>();
    let manager = &state.updates;
    let channel = manager.snapshot().channel;
    let pending = {
        let inner = manager.lock()?;
        inner
            .pending
            .as_ref()
            .map(|pending| (pending.raw_json.clone(), pending.bytes.clone(), pending.version.clone()))
    }
    .ok_or_else(|| "Brak pobranej aktualizacji do zainstalowania.".to_owned())?;

    manager.update_status(app, |status| {
        status.state = "installing".into();
        status.available_version = Some(pending.2.clone());
        status.progress = None;
        status.message = format!("Instalowanie wersji {}…", pending.2);
    });

    let result = (|| -> Result<(), String> {
        let updater = build_updater(app, &channel)?;
        let update = updater
            .restore_update(pending.0)
            .map_err(|error| friendly_error(error, &channel))?
            .ok_or_else(|| {
                "Pobrana aktualizacja nie jest nowsza od zainstalowanej wersji.".to_owned()
            })?;
        update
            .install(&pending.1)
            .map_err(|error| friendly_error(error, &channel))
    })();

    if let Err(message) = result {
        manager.update_status(app, |status| {
            status.state = "error".into();
            status.message = message.clone();
        });
        return Err(message);
    }
    #[cfg(not(windows))]
    {
        app.restart()
    }
    #[cfg(windows)]
    {
        Ok(())
    }
}

async fn check_inner(app: &AppHandle, download: bool, install: bool) -> Result<UpdateStatus, String> {
    let manager = &app.state::<crate::AppState>().updates;
    let prefs = manager.prefs();
    let channel = channel_for(&prefs).to_owned();
    let busy = app.state::<crate::AppState>().generations.is_active();
    let can_install = install && !busy;
    let should_download = download || can_install;

    manager.update_status(app, |status| {
        status.state = "checking".into();
        status.message = format!("Sprawdzam kanał „{}”…", channel_label(&channel));
        status.progress = None;
        status.total = None;
    });

    let result = check_channel(app, &channel).await;
    let update = match result {
        Ok(Some(update)) => update,
        Ok(None) => {
            manager.update_status(app, |status| {
                status.state = "upToDate".into();
                status.available_version = None;
                status.notes = None;
                status.checked_at = Some(Utc::now().to_rfc3339());
                status.message = format!(
                    "Masz najnowszą wersję (kanał „{}”).",
                    channel_label(&channel)
                );
            });
            return Ok(manager.snapshot());
        }
        Err(message) => {
            manager.update_status(app, |status| {
                status.state = "error".into();
                status.message = message.clone();
                status.checked_at = Some(Utc::now().to_rfc3339());
            });
            return Err(message);
        }
    };

    let version = update.version.clone();
    let notes = update.body.clone();
    manager.update_status(app, |status| {
        status.state = "available".into();
        status.available_version = Some(version.clone());
        status.notes = notes.clone();
        status.checked_at = Some(Utc::now().to_rfc3339());
        status.message = format!("Dostępna wersja {version}.");
    });

    if should_download {
        download_update(app, &channel, update).await?;
        if can_install {
            install_ready(app)?;
        }
    }
    Ok(manager.snapshot())
}

pub async fn manual_check(app: &AppHandle) -> Result<UpdateStatus, String> {
    let prefs = app.state::<crate::AppState>().updates.prefs();
    with_running(app, check_inner(app, prefs.auto_download, prefs.auto_install)).await
}

pub async fn install_now(app: &AppHandle) -> Result<UpdateStatus, String> {
    let state = app.state::<crate::AppState>();
    if state.generations.is_active() {
        return Err(
            "Agent pracuje. Instalacja rozpocznie się, gdy aplikacja będzie bezczynna.".into(),
        );
    }
    with_running(app, async {
        let manager = &app.state::<crate::AppState>().updates;
        if !manager.has_pending() {
            let status = check_inner(app, true, false).await?;
            if status.available_version.is_none() {
                return Ok(status);
            }
        }
        install_ready(app)?;
        Ok(manager.snapshot())
    })
    .await
}

async fn run_scheduled(app: &AppHandle) {
    let state = app.state::<crate::AppState>();
    let manager = &state.updates;
    let prefs = manager.prefs();
    let busy = state.generations.is_active();

    let team_requested = if prefs.team_updates {
        team_request_path(app).is_some_and(|path| path.exists())
    } else {
        false
    };
    if team_requested && !busy {
        if let Some(path) = team_request_path(app) {
            let _ = std::fs::remove_file(path);
        }
        let _ = with_running(app, check_inner(app, true, true)).await;
        return;
    }

    if manager.has_pending() {
        if prefs.auto_install && !busy {
            let _ = with_running(app, async { install_ready(app) }).await;
        }
        return;
    }
    if prefs.auto_download || prefs.auto_install {
        let install = prefs.auto_install && !busy;
        let _ = with_running(app, check_inner(app, prefs.auto_download, install)).await;
    }
}

pub fn spawn_background(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(START_DELAY).await;
        loop {
            run_scheduled(&app).await;
            let notify = app.state::<crate::AppState>().updates.notify_handle();
            tokio::select! {
                _ = notify.notified() => {},
                _ = tokio::time::sleep(CHECK_INTERVAL) => {},
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn channels_use_separate_release_endpoints() {
        let stable = UpdatePreferences::default();
        let early = UpdatePreferences { early_access: true, ..UpdatePreferences::default() };
        assert_eq!(channel_for(&stable), "stable");
        assert_eq!(channel_for(&early), "early");
        assert!(endpoint_for("stable").ends_with("/releases/latest/download/latest.json"));
        assert!(endpoint_for("early").ends_with("/releases/download/early-access/latest.json"));
        assert_eq!(channel_label("stable"), "Stabilny");
        assert_eq!(channel_label("early"), "Wczesny dostęp");
    }

    #[test]
    fn missing_channel_has_a_clear_message() {
        let message = friendly_error(UpdateError::ReleaseNotFound, "early");
        assert!(message.contains("Wczesny dostęp"));
        assert!(message.contains("latest.json"));
    }

    #[test]
    fn manager_reports_channel_from_preferences() {
        let manager = UpdateManager::new(UpdatePreferences::default(), "0.17.0");
        let status = manager.snapshot();
        assert_eq!(status.channel, "stable");
        assert_eq!(status.current_version, "0.17.0");
        assert_eq!(status.state, "idle");
    }
}
