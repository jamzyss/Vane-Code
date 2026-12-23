use tauri_plugin_updater::UpdaterExt;

#[test]
fn update_flow_from_old_version() {
    let endpoint = std::env::var("UPDATE_TEST_ENDPOINT").unwrap_or_else(|_| {
        "https://github.com/jamzyss/Vane-Code/releases/latest/download/latest.json".to_string()
    });
    eprintln!("endpoint: {endpoint}");
    let app = tauri::test::mock_builder()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .build(tauri::generate_context!())
        .expect("failed to build mock app");
    let handle = app.handle().clone();
    tauri::async_runtime::block_on(async move {
        let url = tauri::Url::parse(&endpoint).unwrap();
        let updater = handle
            .updater_builder()
            .endpoints(vec![url])
            .unwrap()
            .version_comparator(|_current, _release| true)
            .build()
            .expect("build updater");
        let update = updater
            .check()
            .await
            .expect("check failed")
            .expect("no update found");
        eprintln!(
            "FOUND update version={} current={} target={} url={}",
            update.version, update.current_version, update.target, update.download_url
        );
        let bytes = update
            .download(
                |chunk, total| {
                    if total.is_some() {
                        eprintln!("progress chunk={chunk} total={total:?}");
                    }
                },
                || {},
            )
            .await
            .expect("download failed");
        eprintln!("DOWNLOAD OK: {} bytes, signature valid", bytes.len());
    });
}
