use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc,
};
use std::time::Duration;
use tauri::{Emitter, Listener, Manager, WebviewUrl, WebviewWindowBuilder, WindowEvent};

static IS_CLOSING: AtomicBool = AtomicBool::new(false);

fn fnv1a_64(bytes: &[u8]) -> u64 {
    let mut hash: u64 = 0xcbf29ce484222325;
    for &b in bytes {
        hash ^= u64::from(b);
        hash = hash.wrapping_mul(0x100000001b3);
    }
    hash
}

fn sanitize_popout_label(raw: &str) -> String {
    let mut prefix = String::new();
    for ch in raw.chars() {
        if ch.is_ascii_alphanumeric() || ch == '-' || ch == '_' {
            prefix.push(ch);
        } else {
            prefix.push('-');
        }
        if prefix.len() >= 24 {
            break;
        }
    }
    let trimmed_prefix = prefix.trim_matches('-');
    let safe_prefix = if trimmed_prefix.is_empty() {
        "note"
    } else {
        trimmed_prefix
    };
    let hash = fnv1a_64(raw.as_bytes());
    format!("popout-{safe_prefix}-{hash:016x}")
}

#[tauri::command]
fn open_popout_window(
    app: tauri::AppHandle,
    path: String,
    label_hint: Option<String>,
    title: Option<String>,
) -> Result<(), String> {
    // Strictly allow only in-app routes starting with '/' (reject protocol-relative or external URLs).
    let trimmed = path.trim();
    if !trimmed.starts_with('/') || trimmed.starts_with("//") {
        return Err("Invalid in-app popout path".into());
    }

    let label = sanitize_popout_label(label_hint.as_deref().unwrap_or(trimmed));
    if let Some(existing) = app.get_webview_window(&label) {
        let _ = existing.unminimize();
        let _ = existing.show();
        let _ = existing.set_focus();
        return Ok(());
    }

    let app_url = format!("index.html#{trimmed}");
    let win_title = title
        .map(|t| t.trim().to_string())
        .filter(|t| !t.is_empty())
        .unwrap_or_else(|| "ZeroBox — Field Manual".to_string());

    WebviewWindowBuilder::new(&app, label, WebviewUrl::App(app_url.into()))
        .title(win_title)
        .inner_size(1100.0, 850.0)
        .min_inner_size(768.0, 600.0)
        .resizable(true)
        .build()
        .map_err(|e| e.to_string())?;

    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![open_popout_window]);

    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.set_focus();
            }
        }));
    }

    builder
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                // Only the main window runs the flush-then-exit path; any other window closes normally
                if window.label() != "main" {
                    return;
                }

                // Prevent multiple competing tasks if user spams Alt+F4 or window close button
                if IS_CLOSING.swap(true, Ordering::SeqCst) {
                    api.prevent_close();
                    return;
                }

                // Prevent immediate OS termination to allow webview flush
                api.prevent_close();
                let window_clone = window.clone();
                let app_handle = window.app_handle().clone();

                // Register flush-complete ack listener BEFORE emitting close request to avoid races
                let flush_done = Arc::new(AtomicBool::new(false));
                let flush_done_listener = Arc::clone(&flush_done);
                let _ = app_handle.once("tauri-app-flush-complete", move |_event| {
                    flush_done_listener.store(true, Ordering::SeqCst);
                });

                // Emit event to notify webview to flush pending states and IndexedDB writes
                let _ = window.emit("tauri-app-close-requested", ());

                // Wait for webview flush ack, capped by a 600ms safety timeout so hangs never block exit
                tauri::async_runtime::spawn(async move {
                    let deadline = tokio::time::Instant::now() + Duration::from_millis(600);
                    while !flush_done.load(Ordering::SeqCst)
                        && tokio::time::Instant::now() < deadline
                    {
                        tokio::time::sleep(Duration::from_millis(15)).await;
                    }
                    let _ = window_clone.destroy();

                    // Hard timeout fail-safe: Forcefully terminate process after 250ms extra grace period
                    // to prevent unkillable zombie processes if webview hangs
                    tokio::time::sleep(Duration::from_millis(250)).await;
                    app_handle.exit(0);
                });
            }
        })
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
