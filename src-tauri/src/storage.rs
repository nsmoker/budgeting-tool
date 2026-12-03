use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BudgetSummary {
    pub id: String,
    pub name: String,
    pub created_at: String,
    pub updated_at: String,
    pub gross_monthly: f64,
    pub expense_count: usize,
    pub goal_count: usize,
    pub group_count: usize,
    pub file_path: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LoadedBudget {
    pub id: String,
    pub name: String,
    pub created_at: String,
    pub updated_at: String,
    pub data: Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    #[serde(default = "default_theme")]
    pub theme: String,
    #[serde(default)]
    pub last_budget_id: Option<String>,
}

fn default_theme() -> String {
    "system".to_string()
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            theme: default_theme(),
            last_budget_id: None,
        }
    }
}

/// Resolves the OS-conventional managed folder for budget files:
/// - Windows: `Documents/Budgeting Tool` (fallback: AppData/budgets)
/// - macOS: `~/Library/Application Support/com.budgeter.desktop/budgets`
/// - Linux: `~/.local/share/com.budgeter.desktop/budgets`
pub fn resolve_budgets_dir(app: &AppHandle) -> Result<PathBuf, String> {
    #[cfg(target_os = "windows")]
    let dir = app
        .path()
        .document_dir()
        .map(|d| d.join("Budgeting Tool"))
        .or_else(|_| app.path().app_data_dir().map(|d| d.join("budgets")))
        .map_err(|e| format!("Could not resolve budgets directory: {}", e))?;

    #[cfg(not(target_os = "windows"))]
    let dir = app
        .path()
        .app_data_dir()
        .map(|d| d.join("budgets"))
        .map_err(|e| format!("Could not resolve budgets directory: {}", e))?;

    fs::create_dir_all(&dir)
        .map_err(|e| format!("Failed to create budgets directory {}: {}", dir.display(), e))?;
    Ok(dir)
}

pub fn resolve_settings_path(app: &AppHandle) -> Result<PathBuf, String> {
    let data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Could not resolve app data directory: {}", e))?;
    fs::create_dir_all(&data_dir)
        .map_err(|e| format!("Failed to create app data directory: {}", e))?;
    Ok(data_dir.join("settings.json"))
}

pub fn sanitize_slug(name: &str) -> String {
    let mut slug = String::new();
    let mut last_dash = false;
    for ch in name.trim().chars() {
        if ch.is_ascii_alphanumeric() {
            slug.push(ch.to_ascii_lowercase());
            last_dash = false;
        } else if (ch.is_whitespace() || ch == '-' || ch == '_') && !slug.is_empty() && !last_dash {
            slug.push('-');
            last_dash = true;
        }
    }
    let slug = slug.trim_matches('-').to_string();
    let truncated: String = slug.chars().take(64).collect();
    if truncated.is_empty() {
        "budget".to_string()
    } else {
        truncated
    }
}

pub fn validate_budget_id(id: &str) -> Result<String, String> {
    let trimmed = id.trim();
    if trimmed.is_empty() || trimmed.len() > 120 {
        return Err("Invalid budget identifier.".to_string());
    }
    if !trimmed
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    {
        return Err("Budget identifier contains unsupported characters.".to_string());
    }
    Ok(trimmed.to_string())
}

fn budget_file_path(dir: &Path, id: &str) -> Result<PathBuf, String> {
    let safe_id = validate_budget_id(id)?;
    let rmap = dir.join(format!("{}.rmap", safe_id));
    if rmap.exists() {
        return Ok(rmap);
    }
    let json = dir.join(format!("{}.json", safe_id));
    if json.exists() {
        return Ok(json);
    }
    Ok(rmap)
}

fn unique_budget_id(dir: &Path, desired_name: &str) -> String {
    let base = sanitize_slug(desired_name);
    if !dir.join(format!("{}.rmap", base)).exists() && !dir.join(format!("{}.json", base)).exists()
    {
        return base;
    }
    for n in 2..10000 {
        let candidate = format!("{}-{}", base, n);
        if !dir.join(format!("{}.rmap", candidate)).exists()
            && !dir.join(format!("{}.json", candidate)).exists()
        {
            return candidate;
        }
    }
    format!("{}-{}", base, Utc::now().timestamp_millis())
}

fn humanize_id(id: &str) -> String {
    id.split(['-', '_'])
        .filter(|s| !s.is_empty())
        .map(|part| {
            let mut chars = part.chars();
            match chars.next() {
                None => String::new(),
                Some(first) => first.to_uppercase().collect::<String>() + chars.as_str(),
            }
        })
        .collect::<Vec<_>>()
        .join(" ")
}

fn file_mtime_iso(path: &Path) -> String {
    fs::metadata(path)
        .and_then(|m| m.modified())
        .map(|t| {
            let dt: DateTime<Utc> = t.into();
            dt.to_rfc3339()
        })
        .unwrap_or_else(|_| Utc::now().to_rfc3339())
}

fn extract_summary(path: &Path, id: &str, data: &Value) -> BudgetSummary {
    let mtime = file_mtime_iso(path);
    let meta = data.get("budgetMeta");

    let name = meta
        .and_then(|m| m.get("name"))
        .and_then(|v| v.as_str())
        .map(|s| s.trim())
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string())
        .unwrap_or_else(|| humanize_id(id));

    let created_at = meta
        .and_then(|m| m.get("createdAt"))
        .and_then(|v| v.as_str())
        .map(|s| s.to_string())
        .unwrap_or_else(|| mtime.clone());

    let updated_at = meta
        .and_then(|m| m.get("updatedAt"))
        .and_then(|v| v.as_str())
        .map(|s| s.to_string())
        .unwrap_or(mtime);

    let gross_monthly = data
        .get("income")
        .and_then(|i| i.get("grossMonthly"))
        .and_then(|v| v.as_f64())
        .unwrap_or(0.0);

    let expense_count = data
        .get("expenses")
        .and_then(|v| v.as_array())
        .map(|a| a.len())
        .unwrap_or(0);

    let goal_count = data
        .get("goals")
        .and_then(|v| v.as_array())
        .map(|a| a.len())
        .unwrap_or(0);

    let group_count = data
        .get("groups")
        .and_then(|v| v.as_array())
        .map(|a| a.len())
        .unwrap_or(0);

    BudgetSummary {
        id: id.to_string(),
        name,
        created_at,
        updated_at,
        gross_monthly,
        expense_count,
        goal_count,
        group_count,
        file_path: path.to_string_lossy().to_string(),
    }
}

fn write_atomic(path: &Path, contents: &str) -> Result<(), String> {
    let parent = path
        .parent()
        .ok_or_else(|| "Invalid file path.".to_string())?;
    fs::create_dir_all(parent).map_err(|e| format!("Failed to prepare directory: {}", e))?;

    let tmp_name = format!(
        ".{}.tmp",
        path.file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("budget")
    );
    let tmp_path = parent.join(tmp_name);
    fs::write(&tmp_path, contents).map_err(|e| format!("Failed to write temporary file: {}", e))?;
    fs::rename(&tmp_path, path).map_err(|e| {
        let _ = fs::remove_file(&tmp_path);
        format!("Failed to finalize file save: {}", e)
    })?;
    Ok(())
}

pub fn list_budgets_in_dir(dir: &Path) -> Result<Vec<BudgetSummary>, String> {
    fs::create_dir_all(dir)
        .map_err(|e| format!("Failed to access budgets directory: {}", e))?;

    let entries =
        fs::read_dir(dir).map_err(|e| format!("Failed to read budgets directory: {}", e))?;

    let mut summaries = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.to_ascii_lowercase());
        if ext.as_deref() != Some("rmap") && ext.as_deref() != Some("json") {
            continue;
        }
        let stem = match path.file_stem().and_then(|s| s.to_str()) {
            Some(s) if !s.starts_with('.') => s,
            _ => continue,
        };
        if validate_budget_id(stem).is_err() {
            continue;
        }
        if let Ok(raw) = fs::read_to_string(&path) {
            if let Ok(data) = serde_json::from_str::<Value>(&raw) {
                if data.is_object() {
                    summaries.push(extract_summary(&path, stem, &data));
                }
            }
        }
    }

    summaries.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));
    Ok(summaries)
}

pub fn load_budget_in_dir(dir: &Path, id: &str) -> Result<LoadedBudget, String> {
    let safe_id = validate_budget_id(id)?;
    let path = budget_file_path(dir, &safe_id)?;
    if !path.exists() {
        return Err(format!("Budget '{}' was not found.", safe_id));
    }
    let raw = fs::read_to_string(&path).map_err(|e| format!("Failed to read budget file: {}", e))?;
    let data: Value =
        serde_json::from_str(&raw).map_err(|e| format!("Budget file is not valid JSON: {}", e))?;
    if !data.is_object() {
        return Err("Budget file has an invalid format.".to_string());
    }
    let summary = extract_summary(&path, &safe_id, &data);
    Ok(LoadedBudget {
        id: summary.id,
        name: summary.name,
        created_at: summary.created_at,
        updated_at: summary.updated_at,
        data,
    })
}

pub fn save_budget_in_dir(
    dir: &Path,
    id: Option<&str>,
    name: &str,
    mut data: Value,
) -> Result<BudgetSummary, String> {
    fs::create_dir_all(dir)
        .map_err(|e| format!("Failed to prepare budgets directory: {}", e))?;

    let clean_name = name.trim();
    if clean_name.is_empty() {
        return Err("Please enter a name for this budget.".to_string());
    }
    if !data.is_object() {
        return Err("Budget data must be a JSON object.".to_string());
    }

    let resolved_id = match id {
        Some(existing) if !existing.trim().is_empty() => validate_budget_id(existing)?,
        _ => unique_budget_id(dir, clean_name),
    };

    let path = dir.join(format!("{}.rmap", resolved_id));
    let now = Utc::now().to_rfc3339();

    let existing_created_at = if path.exists() {
        fs::read_to_string(&path)
            .ok()
            .and_then(|s| serde_json::from_str::<Value>(&s).ok())
            .and_then(|v| {
                v.get("budgetMeta")
                    .and_then(|m| m.get("createdAt"))
                    .and_then(|c| c.as_str())
                    .map(|s| s.to_string())
            })
    } else {
        None
    };

    let created_at = existing_created_at
        .or_else(|| {
            data.get("budgetMeta")
                .and_then(|m| m.get("createdAt"))
                .and_then(|c| c.as_str())
                .map(|s| s.to_string())
        })
        .unwrap_or_else(|| now.clone());

    if let Some(obj) = data.as_object_mut() {
        obj.insert(
            "budgetMeta".to_string(),
            json!({
                "name": clean_name,
                "createdAt": created_at,
                "updatedAt": now
            }),
        );
    }

    let serialized = serde_json::to_string_pretty(&data)
        .map_err(|e| format!("Failed to serialize budget: {}", e))?;
    write_atomic(&path, &serialized)?;

    // If a legacy .json with the same stem existed, remove it so there aren't duplicates.
    let legacy_json = dir.join(format!("{}.json", resolved_id));
    if legacy_json.exists() && legacy_json != path {
        let _ = fs::remove_file(legacy_json);
    }

    Ok(extract_summary(&path, &resolved_id, &data))
}

pub fn rename_budget_in_dir(
    dir: &Path,
    id: &str,
    new_name: &str,
) -> Result<BudgetSummary, String> {
    let clean_name = new_name.trim();
    if clean_name.is_empty() {
        return Err("Budget name cannot be empty.".to_string());
    }
    let safe_id = validate_budget_id(id)?;
    let old_path = budget_file_path(dir, &safe_id)?;
    if !old_path.exists() {
        return Err("Budget file could not be found.".to_string());
    }

    let loaded = load_budget_in_dir(dir, &safe_id)?;
    let mut data = loaded.data;
    let now = Utc::now().to_rfc3339();

    // Pick a clean filename matching the new name unless the slug is unchanged
    let desired_slug = sanitize_slug(clean_name);
    let new_id = if desired_slug == safe_id {
        safe_id.clone()
    } else {
        unique_budget_id(dir, clean_name)
    };

    if let Some(obj) = data.as_object_mut() {
        obj.insert(
            "budgetMeta".to_string(),
            json!({
                "name": clean_name,
                "createdAt": loaded.created_at,
                "updatedAt": now
            }),
        );
    }

    let new_path = dir.join(format!("{}.rmap", new_id));
    let serialized = serde_json::to_string_pretty(&data)
        .map_err(|e| format!("Failed to serialize budget: {}", e))?;
    write_atomic(&new_path, &serialized)?;

    if old_path != new_path && old_path.exists() {
        let _ = fs::remove_file(&old_path);
    }

    Ok(extract_summary(&new_path, &new_id, &data))
}

pub fn duplicate_budget_in_dir(
    dir: &Path,
    id: &str,
    new_name: &str,
) -> Result<BudgetSummary, String> {
    let loaded = load_budget_in_dir(dir, id)?;
    let target_name = if new_name.trim().is_empty() {
        format!("{} (Copy)", loaded.name)
    } else {
        new_name.trim().to_string()
    };
    let mut data = loaded.data;
    if let Some(obj) = data.as_object_mut() {
        obj.remove("budgetMeta");
    }
    save_budget_in_dir(dir, None, &target_name, data)
}

pub fn delete_budget_in_dir(dir: &Path, id: &str) -> Result<(), String> {
    let safe_id = validate_budget_id(id)?;
    let path = budget_file_path(dir, &safe_id)?;
    if !path.exists() {
        return Err("Budget file was already removed.".to_string());
    }
    fs::remove_file(&path).map_err(|e| format!("Failed to delete budget: {}", e))
}

pub fn load_settings_from_path(path: &Path) -> AppSettings {
    fs::read_to_string(path)
        .ok()
        .and_then(|raw| serde_json::from_str::<AppSettings>(&raw).ok())
        .map(|mut s| {
            if s.theme != "light" && s.theme != "dark" && s.theme != "system" {
                s.theme = "system".to_string();
            }
            s
        })
        .unwrap_or_default()
}

pub fn save_settings_to_path(path: &Path, settings: &AppSettings) -> Result<(), String> {
    let mut normalized = settings.clone();
    if normalized.theme != "light" && normalized.theme != "dark" && normalized.theme != "system" {
        normalized.theme = "system".to_string();
    }
    let serialized = serde_json::to_string_pretty(&normalized)
        .map_err(|e| format!("Failed to serialize settings: {}", e))?;
    write_atomic(path, &serialized)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn temp_test_dir(label: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("budgeter_test_{}_{}", label, nanos));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn sanitizes_slugs_and_rejects_traversal() {
        assert_eq!(sanitize_slug("Mom's 2026 Budget!"), "moms-2026-budget");
        assert_eq!(sanitize_slug("   "), "budget");
        assert!(validate_budget_id("../etc/passwd").is_err());
        assert!(validate_budget_id("good-id_123").is_ok());
    }

    #[test]
    fn crud_lifecycle_works() {
        let dir = temp_test_dir("crud");
        let sample = json!({
            "income": { "grossMonthly": 7500 },
            "expenses": [{ "id": "e1", "amount": 500 }],
            "groups": [{ "id": "g1", "name": "Step 1" }],
            "goals": [{ "id": "goal1", "name": "Debt" }]
        });

        let saved = save_budget_in_dir(&dir, None, "Family Plan", sample.clone()).unwrap();
        assert_eq!(saved.id, "family-plan");
        assert_eq!(saved.name, "Family Plan");
        assert_eq!(saved.gross_monthly, 7500.0);
        assert_eq!(saved.expense_count, 1);
        assert_eq!(saved.goal_count, 1);

        let listed = list_budgets_in_dir(&dir).unwrap();
        assert_eq!(listed.len(), 1);

        let loaded = load_budget_in_dir(&dir, &saved.id).unwrap();
        assert_eq!(loaded.name, "Family Plan");

        let dup = duplicate_budget_in_dir(&dir, &saved.id, "Family Plan Copy").unwrap();
        assert_ne!(dup.id, saved.id);
        assert_eq!(list_budgets_in_dir(&dir).unwrap().len(), 2);

        let renamed = rename_budget_in_dir(&dir, &dup.id, "2027 Plan").unwrap();
        assert_eq!(renamed.name, "2027 Plan");
        assert_eq!(renamed.id, "2027-plan");

        delete_budget_in_dir(&dir, &renamed.id).unwrap();
        assert_eq!(list_budgets_in_dir(&dir).unwrap().len(), 1);

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn settings_roundtrip_normalizes_theme() {
        let dir = temp_test_dir("settings");
        let path = dir.join("settings.json");

        let default = load_settings_from_path(&path);
        assert_eq!(default.theme, "system");

        save_settings_to_path(
            &path,
            &AppSettings {
                theme: "dark".to_string(),
                last_budget_id: Some("family-plan".to_string()),
            },
        )
        .unwrap();

        let reloaded = load_settings_from_path(&path);
        assert_eq!(reloaded.theme, "dark");
        assert_eq!(reloaded.last_budget_id.as_deref(), Some("family-plan"));

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn loads_legacy_rmap_without_budget_meta_and_preserves_created_at_on_overwrite() {
        let dir = temp_test_dir("legacy");
        let legacy_path = dir.join("moms-roadmap.rmap");
        let legacy_json = json!({
            "income": { "grossMonthly": 6200.50 },
            "expenses": [],
            "groups": [{ "id": "grp-1", "name": "Step 1" }],
            "goals": []
        });
        fs::write(&legacy_path, serde_json::to_string_pretty(&legacy_json).unwrap()).unwrap();

        let listed = list_budgets_in_dir(&dir).unwrap();
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].id, "moms-roadmap");
        assert_eq!(listed[0].name, "Moms Roadmap");
        assert_eq!(listed[0].gross_monthly, 6200.50);

        let first_save = save_budget_in_dir(&dir, Some("moms-roadmap"), "Mom's Plan", legacy_json.clone()).unwrap();
        let second_save = save_budget_in_dir(&dir, Some("moms-roadmap"), "Mom's Plan", legacy_json).unwrap();
        assert_eq!(first_save.created_at, second_save.created_at);
        assert_eq!(second_save.name, "Mom's Plan");

        let _ = fs::remove_dir_all(&dir);
    }
}
