use serde::Deserialize;
use tauri::{
    menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu},
    AppHandle, Emitter, Manager, Wry,
};

pub struct AppMenuHandles {
    pub file_save: MenuItem<Wry>,
    pub edit_undo: MenuItem<Wry>,
    pub edit_redo: MenuItem<Wry>,
    pub edit_duplicate: MenuItem<Wry>,
    pub edit_delete: MenuItem<Wry>,
    pub theme_system: CheckMenuItem<Wry>,
    pub theme_light: CheckMenuItem<Wry>,
    pub theme_dark: CheckMenuItem<Wry>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MenuSyncPayload {
    pub can_undo: bool,
    pub can_redo: bool,
    pub has_selection: bool,
    pub can_save: bool,
    pub theme: String,
}

pub fn build_app_menu(app: &AppHandle) -> tauri::Result<(Menu<Wry>, AppMenuHandles)> {
    // --- File Menu ---
    let file_new = MenuItem::with_id(app, "file-new", "New Budget...", true, Some("CmdOrCtrl+N"))?;
    let file_open = MenuItem::with_id(
        app,
        "file-open",
        "Open / Manage Budgets...",
        true,
        Some("CmdOrCtrl+O"),
    )?;
    let file_save = MenuItem::with_id(app, "file-save", "Save", true, Some("CmdOrCtrl+S"))?;
    let file_save_as = MenuItem::with_id(
        app,
        "file-save-as",
        "Save As...",
        true,
        Some("CmdOrCtrl+Shift+S"),
    )?;
    let file_import = MenuItem::with_id(
        app,
        "file-import",
        "Import Legacy .rmap File...",
        true,
        None::<&str>,
    )?;

    #[cfg(target_os = "macos")]
    let file_submenu = Submenu::with_items(
        app,
        "File",
        true,
        &[
            &file_new,
            &file_open,
            &PredefinedMenuItem::separator(app)?,
            &file_save,
            &file_save_as,
            &PredefinedMenuItem::separator(app)?,
            &file_import,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::close_window(app, Some("Close Window"))?,
        ],
    )?;

    #[cfg(not(target_os = "macos"))]
    let file_submenu = Submenu::with_items(
        app,
        "File",
        true,
        &[
            &file_new,
            &file_open,
            &PredefinedMenuItem::separator(app)?,
            &file_save,
            &file_save_as,
            &PredefinedMenuItem::separator(app)?,
            &file_import,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::close_window(app, Some("Close Window"))?,
            &PredefinedMenuItem::quit(app, Some("Quit"))?,
        ],
    )?;

    // --- Edit Menu ---
    let edit_undo = MenuItem::with_id(app, "edit-undo", "Undo", false, Some("CmdOrCtrl+Z"))?;

    #[cfg(target_os = "windows")]
    let redo_accel = Some("Ctrl+Y");
    #[cfg(not(target_os = "windows"))]
    let redo_accel = Some("CmdOrCtrl+Shift+Z");

    let edit_redo = MenuItem::with_id(app, "edit-redo", "Redo", false, redo_accel)?;
    let edit_cut = MenuItem::with_id(app, "edit-cut", "Cut", true, Some("CmdOrCtrl+X"))?;
    let edit_copy = MenuItem::with_id(app, "edit-copy", "Copy", true, Some("CmdOrCtrl+C"))?;
    let edit_paste = MenuItem::with_id(app, "edit-paste", "Paste", true, Some("CmdOrCtrl+V"))?;
    let edit_duplicate = MenuItem::with_id(
        app,
        "edit-duplicate",
        "Duplicate Selected Node",
        false,
        Some("CmdOrCtrl+D"),
    )?;
    let edit_delete = MenuItem::with_id(
        app,
        "edit-delete",
        "Delete Selected Node",
        false,
        None::<&str>,
    )?;

    let edit_submenu = Submenu::with_items(
        app,
        "Edit",
        true,
        &[
            &edit_undo,
            &edit_redo,
            &PredefinedMenuItem::separator(app)?,
            &edit_cut,
            &edit_copy,
            &edit_paste,
            &edit_duplicate,
            &edit_delete,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::select_all(app, Some("Select All"))?,
        ],
    )?;

    // --- Budget Menu ---
    let budget_add_bill = MenuItem::with_id(
        app,
        "budget-add-bill",
        "Add Monthly Bill",
        true,
        None::<&str>,
    )?;
    let budget_add_debt_bill = MenuItem::with_id(
        app,
        "budget-add-debt-bill",
        "Add Debt Bill",
        true,
        None::<&str>,
    )?;
    let budget_add_step = MenuItem::with_id(
        app,
        "budget-add-step",
        "Add Priority Step",
        true,
        None::<&str>,
    )?;
    let budget_add_goal = MenuItem::with_id(
        app,
        "budget-add-goal",
        "Add Goal to Selected Step",
        true,
        None::<&str>,
    )?;
    let budget_split_evenly = MenuItem::with_id(
        app,
        "budget-split-evenly",
        "Split Evenly Within Steps",
        true,
        None::<&str>,
    )?;

    let budget_submenu = Submenu::with_items(
        app,
        "Budget",
        true,
        &[
            &budget_add_bill,
            &budget_add_debt_bill,
            &PredefinedMenuItem::separator(app)?,
            &budget_add_step,
            &budget_add_goal,
            &PredefinedMenuItem::separator(app)?,
            &budget_split_evenly,
        ],
    )?;

    // --- View Menu (with Theme submenu & Fullscreen) ---
    let view_zoom_in = MenuItem::with_id(app, "view-zoom-in", "Zoom In", true, Some("CmdOrCtrl+="))?;
    let view_zoom_out =
        MenuItem::with_id(app, "view-zoom-out", "Zoom Out", true, Some("CmdOrCtrl+-"))?;
    let view_zoom_reset = MenuItem::with_id(
        app,
        "view-zoom-reset",
        "Reset Zoom",
        true,
        Some("CmdOrCtrl+0"),
    )?;
    let view_expand_all = MenuItem::with_id(
        app,
        "view-expand-all",
        "Expand All Steps",
        true,
        None::<&str>,
    )?;
    let view_collapse_all = MenuItem::with_id(
        app,
        "view-collapse-all",
        "Collapse All Steps",
        true,
        None::<&str>,
    )?;

    let theme_system = CheckMenuItem::with_id(
        app,
        "theme-system",
        "Follow System Theme",
        true,
        true,
        None::<&str>,
    )?;
    let theme_light =
        CheckMenuItem::with_id(app, "theme-light", "Light", true, false, None::<&str>)?;
    let theme_dark = CheckMenuItem::with_id(app, "theme-dark", "Dark", true, false, None::<&str>)?;

    let theme_submenu = Submenu::with_items(
        app,
        "Theme",
        true,
        &[&theme_system, &theme_light, &theme_dark],
    )?;

    let view_submenu = Submenu::with_items(
        app,
        "View",
        true,
        &[
            &view_zoom_in,
            &view_zoom_out,
            &view_zoom_reset,
            &PredefinedMenuItem::separator(app)?,
            &view_expand_all,
            &view_collapse_all,
            &PredefinedMenuItem::separator(app)?,
            &theme_submenu,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::fullscreen(app, Some("Enter Full Screen"))?,
        ],
    )?;

    // --- Window Menu ---
    let window_submenu = Submenu::with_items(
        app,
        "Window",
        true,
        &[
            &PredefinedMenuItem::minimize(app, Some("Minimize"))?,
            &PredefinedMenuItem::maximize(app, Some("Zoom"))?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::close_window(app, Some("Close Window"))?,
        ],
    )?;

    // --- Assemble Top-Level Menu ---
    let check_updates = MenuItem::with_id(
        app,
        "app-check-updates",
        "Check for Updates...",
        true,
        None::<&str>,
    )?;

    #[cfg(target_os = "macos")]
    let menu = {
        let app_submenu = Submenu::with_items(
            app,
            "Budgeting Tool",
            true,
            &[
                &PredefinedMenuItem::about(app, Some("About Budgeting Tool"), None)?,
                &check_updates,
                &PredefinedMenuItem::separator(app)?,
                &PredefinedMenuItem::services(app, Some("Services"))?,
                &PredefinedMenuItem::separator(app)?,
                &PredefinedMenuItem::hide(app, Some("Hide Budgeting Tool"))?,
                &PredefinedMenuItem::hide_others(app, Some("Hide Others"))?,
                &PredefinedMenuItem::show_all(app, Some("Show All"))?,
                &PredefinedMenuItem::separator(app)?,
                &PredefinedMenuItem::quit(app, Some("Quit Budgeting Tool"))?,
            ],
        )?;
        Menu::with_items(
            app,
            &[
                &app_submenu,
                &file_submenu,
                &edit_submenu,
                &budget_submenu,
                &view_submenu,
                &window_submenu,
            ],
        )?
    };

    #[cfg(not(target_os = "macos"))]
    let menu = {
        let help_submenu = Submenu::with_items(
            app,
            "Help",
            true,
            &[
                &check_updates,
                &PredefinedMenuItem::separator(app)?,
                &PredefinedMenuItem::about(app, Some("About Budgeting Tool"), None)?,
            ],
        )?;
        Menu::with_items(
            app,
            &[
                &file_submenu,
                &edit_submenu,
                &budget_submenu,
                &view_submenu,
                &window_submenu,
                &help_submenu,
            ],
        )?
    };

    let handles = AppMenuHandles {
        file_save,
        edit_undo,
        edit_redo,
        edit_duplicate,
        edit_delete,
        theme_system,
        theme_light,
        theme_dark,
    };

    Ok((menu, handles))
}

pub fn handle_menu_event(app: &AppHandle, id: &str) {
    if let Some(handles) = app.try_state::<AppMenuHandles>() {
        if id == "theme-system" || id == "theme-light" || id == "theme-dark" {
            let _ = handles.theme_system.set_checked(id == "theme-system");
            let _ = handles.theme_light.set_checked(id == "theme-light");
            let _ = handles.theme_dark.set_checked(id == "theme-dark");
        }
    }
    let _ = app.emit("menu-action", id);
}

pub fn apply_menu_sync(handles: &AppMenuHandles, payload: &MenuSyncPayload) {
    let _ = handles.file_save.set_enabled(payload.can_save);
    let _ = handles.edit_undo.set_enabled(payload.can_undo);
    let _ = handles.edit_redo.set_enabled(payload.can_redo);
    let _ = handles.edit_duplicate.set_enabled(payload.has_selection);
    let _ = handles.edit_delete.set_enabled(payload.has_selection);
    let _ = handles.theme_system.set_checked(payload.theme == "system");
    let _ = handles.theme_light.set_checked(payload.theme == "light");
    let _ = handles.theme_dark.set_checked(payload.theme == "dark");
}
