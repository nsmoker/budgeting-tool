mod menu;
mod storage;

use menu::{apply_menu_sync, build_app_menu, handle_menu_event, AppMenuHandles, MenuSyncPayload};
use serde_json::Value;
use std::sync::atomic::{AtomicBool, Ordering};
use storage::{
    delete_budget_in_dir, duplicate_budget_in_dir, list_budgets_in_dir, load_budget_in_dir,
    load_settings_from_path, rename_budget_in_dir, resolve_budgets_dir, resolve_settings_path,
    save_budget_in_dir, save_settings_to_path, AppSettings, BudgetSummary, LoadedBudget,
};
use tauri::{AppHandle, Emitter, Manager, State, Theme, WindowEvent};
use tauri_plugin_clipboard_manager::ClipboardExt;

struct AppDirtyState {
    is_dirty: AtomicBool,
    allow_close: AtomicBool,
}

#[tauri::command]
fn get_budgets_dir(app: AppHandle) -> Result<String, String> {
    let dir = resolve_budgets_dir(&app)?;
    Ok(dir.to_string_lossy().to_string())
}

#[tauri::command]
fn list_budgets(app: AppHandle) -> Result<Vec<BudgetSummary>, String> {
    let dir = resolve_budgets_dir(&app)?;
    list_budgets_in_dir(&dir)
}

#[tauri::command]
fn load_budget(app: AppHandle, id: String) -> Result<LoadedBudget, String> {
    let dir = resolve_budgets_dir(&app)?;
    load_budget_in_dir(&dir, &id)
}

#[tauri::command]
fn save_budget(
    app: AppHandle,
    id: Option<String>,
    name: String,
    data: Value,
) -> Result<BudgetSummary, String> {
    let dir = resolve_budgets_dir(&app)?;
    save_budget_in_dir(&dir, id.as_deref(), &name, data)
}

#[tauri::command]
fn rename_budget(app: AppHandle, id: String, new_name: String) -> Result<BudgetSummary, String> {
    let dir = resolve_budgets_dir(&app)?;
    rename_budget_in_dir(&dir, &id, &new_name)
}

#[tauri::command]
fn duplicate_budget(
    app: AppHandle,
    id: String,
    new_name: String,
) -> Result<BudgetSummary, String> {
    let dir = resolve_budgets_dir(&app)?;
    duplicate_budget_in_dir(&dir, &id, &new_name)
}

#[tauri::command]
fn delete_budget(app: AppHandle, id: String) -> Result<(), String> {
    let dir = resolve_budgets_dir(&app)?;
    delete_budget_in_dir(&dir, &id)
}

#[tauri::command]
fn get_app_settings(app: AppHandle) -> Result<AppSettings, String> {
    let path = resolve_settings_path(&app)?;
    Ok(load_settings_from_path(&path))
}

#[tauri::command]
fn save_app_settings(app: AppHandle, settings: AppSettings) -> Result<(), String> {
    let path = resolve_settings_path(&app)?;
    save_settings_to_path(&path, &settings)
}

#[tauri::command]
fn set_window_theme(app: AppHandle, theme: String) -> Result<(), String> {
    let target = match theme.as_str() {
        "light" => Some(Theme::Light),
        "dark" => Some(Theme::Dark),
        _ => None, // Follow OS / system theme
    };
    if let Some(window) = app.get_webview_window("main") {
        window
            .set_theme(target)
            .map_err(|e| format!("Failed to update window theme: {}", e))?;
    }
    Ok(())
}

#[tauri::command]
fn sync_menu_state(
    handles: State<'_, AppMenuHandles>,
    payload: MenuSyncPayload,
) -> Result<(), String> {
    apply_menu_sync(&handles, &payload);
    Ok(())
}

#[tauri::command]
fn set_dirty_state(dirty_state: State<'_, AppDirtyState>, is_dirty: bool) {
    dirty_state.is_dirty.store(is_dirty, Ordering::SeqCst);
}

#[tauri::command]
fn confirm_close_window(app: AppHandle, dirty_state: State<'_, AppDirtyState>) {
    dirty_state.allow_close.store(true, Ordering::SeqCst);
    dirty_state.is_dirty.store(false, Ordering::SeqCst);
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.close();
    }
}

#[tauri::command]
fn read_clipboard_text(app: AppHandle) -> Result<String, String> {
    app.clipboard()
        .read_text()
        .map_err(|e| format!("Clipboard read failed: {}", e))
}

#[tauri::command]
fn write_clipboard_text(app: AppHandle, text: String) -> Result<(), String> {
    app.clipboard()
        .write_text(text)
        .map_err(|e| format!("Clipboard write failed: {}", e))
}

#[tauri::command]
fn get_app_version(app: AppHandle) -> String {
    app.package_info().version.to_string()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .manage(AppDirtyState {
            is_dirty: AtomicBool::new(false),
            allow_close: AtomicBool::new(false),
        })
        .setup(|app| {
            let handle = app.handle();
            let (app_menu, menu_handles) = build_app_menu(handle)?;
            app.set_menu(app_menu)?;
            app.manage(menu_handles);

            // Apply persisted window theme immediately on startup
            if let Ok(settings_path) = resolve_settings_path(handle) {
                let settings = load_settings_from_path(&settings_path);
                let target = match settings.theme.as_str() {
                    "light" => Some(Theme::Light),
                    "dark" => Some(Theme::Dark),
                    _ => None,
                };
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.set_theme(target);
                }
            }

            // Ensure budgets directory exists right away
            let _ = resolve_budgets_dir(handle);

            Ok(())
        })
        .on_menu_event(|app, event| {
            handle_menu_event(app, event.id().as_ref());
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let dirty_state = window.state::<AppDirtyState>();
                let is_dirty = dirty_state.is_dirty.load(Ordering::SeqCst);
                let allow_close = dirty_state.allow_close.load(Ordering::SeqCst);
                if is_dirty && !allow_close {
                    api.prevent_close();
                    let _ = window.emit("window-close-requested", ());
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_budgets_dir,
            list_budgets,
            load_budget,
            save_budget,
            rename_budget,
            duplicate_budget,
            delete_budget,
            get_app_settings,
            save_app_settings,
            set_window_theme,
            sync_menu_state,
            set_dirty_state,
            confirm_close_window,
            read_clipboard_text,
            write_clipboard_text,
            get_app_version,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Budgeting Tool");
}
