#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[cfg(not(target_os = "windows"))]
compile_error!("M0.2 desktop storage targets Windows. Other platform adapters are deferred.");

mod device_lock;
mod linked_calendar;
mod storage;
mod bookmark;
mod desktop_runtime;
#[cfg(metis_embedded_api)]
mod local_api;
mod session_vault;
mod assistant_device;
use std::path::PathBuf;
use tauri::Manager;
use storage::tasks::{Task, TaskOwner, TaskPage, TaskError, ProjectProgress};
use storage::goals::Goal;
use storage::finance::{FinanceEntry,Budget};
use storage::calendar::Event;
use storage::notifications::NotificationState;
use storage::workspace::{Entry, EntryPage};
use storage::outbox::{PendingOperation, PendingAction, TaskCloudStatus};
use session_vault::{SessionVault, VaultError, Secret};
use std::{collections::HashMap, sync::{LazyLock, Mutex}};

// Exclusive Windows file handles also prevent two app processes rotating one refresh token.
static VAULTS: LazyLock<Mutex<HashMap<PathBuf, (SessionVault, std::fs::File)>>> = LazyLock::new(|| Mutex::new(HashMap::new()));

fn with_vault<T>(app: &tauri::AppHandle, project_ref: &str, action: impl FnOnce(&SessionVault) -> Result<T, VaultError>) -> Result<T, VaultError> {
    let root = storage_directory(app).map_err(|_| VaultError::Unavailable)?.join("sessions");
    let vault = SessionVault::new(&root, project_ref)?;
    let key = root.join(project_ref);
    let mut vaults = VAULTS.lock().map_err(|_| VaultError::Unavailable)?;
    if !vaults.contains_key(&key) {
        let lock = vault.lock()?;
        vaults.insert(key.clone(), (vault, lock));
    }
    action(&vaults.get(&key).ok_or(VaultError::Unavailable)?.0)
}





#[tauri::command]
async fn cadence_get(app:tauri::AppHandle,owner:TaskOwner,id:String)->Result<serde_json::Value,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::cadence::get(&path,&owner,&id)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn cadence_list(app:tauri::AppHandle,owner:TaskOwner,day:String,query:String,mode:String,offset:u32,goal_id:Option<String>,scheduled_only:Option<bool>)->Result<serde_json::Value,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::cadence::list(&path,&owner,&day,&query,&mode,offset,goal_id.as_deref(),scheduled_only.unwrap_or(false))).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn cadence_save(app:tauri::AppHandle,owner:TaskOwner,id:String,digest:String,payload:serde_json::Value)->Result<serde_json::Value,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::cadence::save(&path,&owner,&id,&digest,&payload)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn cadence_check(app:tauri::AppHandle,owner:TaskOwner,id:String,day:String,step:String,value:u16,expected:String)->Result<serde_json::Value,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::cadence::check(&path,&owner,&id,&day,&step,value,&expected)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn cadence_generate(app:tauri::AppHandle,owner:TaskOwner,id:Option<String>,day:Option<String>,automatic:bool)->Result<serde_json::Value,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::cadence::generate(&path,&owner,id.as_deref(),day.as_deref(),automatic)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn cadence_auto(app:tauri::AppHandle,owner:TaskOwner,enabled:bool)->Result<(),TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::cadence::set_auto(&path,&owner,enabled)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn events_commit(app:tauri::AppHandle,owner:TaskOwner,id:String,expected_revision:i64,title:String,details:String,event_date:String,start_time:Option<String>,end_time:Option<String>,plan:serde_json::Value)->Result<Event,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::calendar::commit(&path,&owner,&id,expected_revision,&title,&details,&event_date,start_time.as_deref(),end_time.as_deref(),&plan)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn events_occurrences(app:tauri::AppHandle,owner:TaskOwner,from:String,to:String,view_zone:String)->Result<storage::planning::Occurrences,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::planning::occurrences(&path,&owner,&from,&to,&view_zone)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn goal_plan_get(app:tauri::AppHandle,owner:TaskOwner,id:String)->Result<serde_json::Value,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::planning::goal_get(&path,&owner,&id)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn goal_plan_save(app:tauri::AppHandle,owner:TaskOwner,id:String,digest:String,plan:serde_json::Value)->Result<(),TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::planning::goal_save(&path,&owner,&id,&digest,&plan)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn merge_receive(app:tauri::AppHandle,owner:TaskOwner,enabled:bool)->Result<(),TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::merge::receive(&path,&owner,enabled)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn merge_run(app:tauri::AppHandle,owner:TaskOwner,offset:u32)->Result<storage::merge::Report,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::merge::run(&path,&owner,offset)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn merge_conflicts(app:tauri::AppHandle,owner:TaskOwner,offset:u32)->Result<Vec<storage::merge::Conflict>,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::merge::conflicts(&path,&owner,offset)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn merge_resolve(app:tauri::AppHandle,owner:TaskOwner,entity:String,id:String,digest:String,choice:String)->Result<(),TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::merge::resolve(&path,&owner,&entity,&id,&digest,&choice)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn task_reject(app:tauri::AppHandle,owner:TaskOwner,operation:String,id:String)->Result<(),TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::outbox::reject(&path,&owner,&operation,&id)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn sync_status(app:tauri::AppHandle,owner:TaskOwner)->Result<storage::sync::Status,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::sync::status(&path,&owner)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn sync_enable(app:tauri::AppHandle,owner:TaskOwner,enabled:bool)->Result<(),TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::sync::enable(&path,&owner,enabled)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn sync_pending(app:tauri::AppHandle,owner:TaskOwner)->Result<Vec<storage::outbound::Operation>,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::sync::pending(&path,&owner)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn sync_scan(app:tauri::AppHandle,owner:TaskOwner,offset:u32)->Result<storage::sync::Scan,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::sync::scan(&path,&owner,offset)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn recovery_begin(app:tauri::AppHandle,owner:TaskOwner)->Result<(),TaskError>{
 desktop_runtime::status(&app,&owner)?;
 let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::sync::recovery_begin(&path,&owner)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn recovery_preview(app:tauri::AppHandle,owner:TaskOwner)->Result<storage::sync::RecoveryPreview,TaskError>{
 desktop_runtime::status(&app,&owner)?;
 let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::sync::recovery_preview(&path,&owner)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn recovery_apply(app:tauri::AppHandle,owner:TaskOwner,digest:String)->Result<(),TaskError>{
 desktop_runtime::status(&app,&owner)?;
 let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::sync::recovery_apply(&path,&owner,&digest)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn recovery_finish(app:tauri::AppHandle,owner:TaskOwner,digest:String)->Result<(),TaskError>{
 desktop_runtime::status(&app,&owner)?;
 let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::sync::recovery_finish(&path,&owner,&digest)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn outbound_removed(app:tauri::AppHandle,owner:TaskOwner,offset:u32)->Result<Vec<storage::outbound::Removed>,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::outbound::removed(&path,&owner,offset)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn outbound_delete(app:tauri::AppHandle,owner:TaskOwner,entity:String,id:String,digest:String)->Result<storage::outbound::Operation,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::outbound::prepare_delete(&path,&owner,&entity,&id,&digest)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn outbound_reject(app:tauri::AppHandle,owner:TaskOwner,entity:String,id:String,operation:String)->Result<(),TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::outbound::reject(&path,&owner,&entity,&id,&operation)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn outbound_discard(app:tauri::AppHandle,owner:TaskOwner,entity:String,id:String)->Result<(),TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::outbound::discard_rejected(&path,&owner,&entity,&id)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn outbound_list(app:tauri::AppHandle,owner:TaskOwner,offset:u32)->Result<Vec<storage::outbound::Candidate>,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::outbound::list(&path,&owner,offset)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn outbound_prepare(app:tauri::AppHandle,owner:TaskOwner,entity:String,id:String,expected_digest:String,month:String,category:String)->Result<storage::outbound::Operation,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::outbound::prepare(&path,&owner,&entity,&id,&expected_digest,&month,&category)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn outbound_ack(app:tauri::AppHandle,owner:TaskOwner,entity:String,id:String,operation:String,revision:i64)->Result<(),TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::outbound::acknowledge(&path,&owner,&entity,&id,&operation,revision)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn inbox_apply(app:tauri::AppHandle,owner:TaskOwner,entity:String,id:String,local_digest:String,cloud_digest:String)->Result<storage::inbox::Applied,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::inbox::apply(&path,&owner,&entity,&id,&local_digest,&cloud_digest)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn inbox_status(app:tauri::AppHandle,owner:TaskOwner)->Result<storage::inbox::Status,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::inbox::status(&path,&owner)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn inbox_stage(app:tauri::AppHandle,owner:TaskOwner,expected:String,page:storage::inbox::Page)->Result<storage::inbox::Status,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::inbox::stage(&path,&owner,&expected,page)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn inbox_compare(app:tauri::AppHandle,owner:TaskOwner,offset:u32)->Result<storage::inbox::Comparison,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::inbox::compare(&path,&owner,offset)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn delivery_status(app:tauri::AppHandle,owner:TaskOwner)->Result<storage::backup::DeliveryStatus,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::backup::delivery_status(&path,&owner)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn backup_protection(app:tauri::AppHandle,owner:TaskOwner,action:String,hours:u32,keep:usize)->Result<storage::backup::protection::Status,TaskError>{
 desktop_runtime::status(&app,&owner)?;
 let path=data_path(&app)?;
 tauri::async_runtime::spawn_blocking(move||storage::backup::protection::run(&path,&owner,&action,hours,keep)).await.map_err(|_|storage::StorageError::Unavailable)?
}
#[tauri::command]
async fn backup_create(app:tauri::AppHandle,owner:TaskOwner)->Result<storage::backup::BackupInfo,TaskError>{
 desktop_runtime::status(&app,&owner)?;
 let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::backup::create(&path,&owner)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn backup_list(app:tauri::AppHandle,owner:TaskOwner)->Result<storage::backup::BackupList,TaskError>{
 desktop_runtime::status(&app,&owner)?;
 let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::backup::list(&path,&owner)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn backup_preview(app:tauri::AppHandle,owner:TaskOwner,id:String)->Result<storage::backup::RestorePreview,TaskError>{
 desktop_runtime::status(&app,&owner)?;
 let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::backup::preview(&path,&owner,&id)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn backup_restore(app:tauri::AppHandle,owner:TaskOwner,id:String,current_digest:String,backup_digest:String)->Result<storage::backup::RestoreResult,TaskError>{
 desktop_runtime::status(&app,&owner)?;
 let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::backup::restore(&path,&owner,&id,&current_digest,&backup_digest)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn notifications_page(app:tauri::AppHandle,owner:TaskOwner,today:String,to:String,query:String,kind:String,mode:String,offset:u32)->Result<storage::notifications::ReminderPage,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::notifications::page(&path,&owner,&today,&to,&query,&kind,&mode,offset)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn finance_get(app:tauri::AppHandle,owner:TaskOwner,id:String)->Result<storage::finance::FinanceEntry,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::finance::get_record(&path,&owner,&id)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn finance_save(app:tauri::AppHandle,owner:TaskOwner,expected:storage::finance::FinanceEntry,kind:String,title:String,category:String,amount_cents:i64,entry_date:String)->Result<storage::finance::FinanceEntry,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::finance::save(&path,&owner,&expected,&kind,&title,&category,amount_cents,&entry_date)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn finance_categories(app:tauri::AppHandle,owner:TaskOwner)->Result<Vec<String>,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::finance::categories(&path,&owner)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn events_overlaps(app:tauri::AppHandle,owner:TaskOwner,id:String,day:String,start:String,end:String,view_zone:Option<String>)->Result<u64,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::calendar::overlaps_in_zone(&path,&owner,&id,&day,&start,&end,view_zone.as_deref().unwrap_or("UTC"))).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}

#[tauri::command]
async fn tasks_get(app:tauri::AppHandle,owner:TaskOwner,id:String)->Result<Task,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::tasks::get_record(&path,&owner,&id)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}

#[tauri::command]
async fn workspace_summary(app:tauri::AppHandle,owner:TaskOwner,today:String,week:String)->Result<storage::tasks::WorkspaceSummary,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::tasks::summary(&path,&owner,&today,&week)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}

#[tauri::command]
async fn goals_summary(app:tauri::AppHandle,owner:TaskOwner,today:String)->Result<storage::goals::GoalSummary,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::goals::summary(&path,&owner,&today)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}

#[tauri::command]
async fn goals_page(app:tauri::AppHandle,owner:TaskOwner,query:String,state:String,sort:String,offset:u32)->Result<storage::goals::GoalPage,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::goals::page(&path,&owner,&query,&state,&sort,offset)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn goals_get(app:tauri::AppHandle,owner:TaskOwner,id:String)->Result<Goal,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::goals::get_record(&path,&owner,&id)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn events_get(app:tauri::AppHandle,owner:TaskOwner,id:String)->Result<Event,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::calendar::get_record(&path,&owner,&id)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn workspace_get(app:tauri::AppHandle,owner:TaskOwner,kind:String,id:String)->Result<Entry,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::workspace::get_entry(&path,&owner,&kind,&id)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn workspace_search(app:tauri::AppHandle,owner:TaskOwner,query:String,kind:String,offset:u32,filters:Option<storage::search::Filters>)->Result<storage::search::SearchPage,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::search::filtered(&path,&owner,&query,&kind,offset,filters.unwrap_or_default())).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn session_vault_read(app: tauri::AppHandle, project_ref: String) -> Result<Option<String>, VaultError> {
    tauri::async_runtime::spawn_blocking(move || with_vault(&app, &project_ref, |vault| {
        vault.load()?.map(|secret| std::str::from_utf8(secret.bytes()).map(str::to_owned).map_err(|_| VaultError::InvalidData)).transpose()
    })).await.map_err(|_| VaultError::Unavailable)?
}
#[tauri::command]
async fn session_vault_write(app: tauri::AppHandle, project_ref: String, token: String) -> Result<(), VaultError> {
    let secret = Secret::from_string(token);
    tauri::async_runtime::spawn_blocking(move || with_vault(&app, &project_ref, |vault| vault.save(secret.bytes())))
        .await.map_err(|_| VaultError::Unavailable)?
}
#[tauri::command]
async fn session_vault_clear(app: tauri::AppHandle, project_ref: String) -> Result<(), VaultError> {
    tauri::async_runtime::spawn_blocking(move || with_vault(&app, &project_ref, SessionVault::clear))
        .await.map_err(|_| VaultError::Unavailable)?
}

fn storage_directory(app: &tauri::AppHandle) -> Result<PathBuf, storage::StorageError> {
    // Process-level override for isolated QA/portable development. Never supplied by the UI.
    if let Some(path) = std::env::var_os("PERSONAL_OS_DATA_DIR") {
        let path = PathBuf::from(path);
        if !path.is_absolute() { return Err(storage::StorageError::Unavailable); }
        return Ok(path);
    }
    app.path().app_local_data_dir().map_err(|_| storage::StorageError::Unavailable)
}

#[tauri::command]
async fn local_storage_status(app: tauri::AppHandle) -> Result<storage::StorageStatus, storage::StorageError> {
    let path = data_path(&app)?;
    // SQLite handles stay entirely on one blocking worker. No disk IO on the webview thread.
    tauri::async_runtime::spawn_blocking(move || storage::open_storage(&path))
        .await.map_err(|_| storage::StorageError::Unavailable)?
}

#[tauri::command]
async fn tasks_list(app: tauri::AppHandle, owner: TaskOwner, offset: u32, project_filter: Option<String>, filters: Option<storage::tasks::TaskFilters>) -> Result<TaskPage, TaskError> {
    let path = data_path(&app)?;
    tauri::async_runtime::spawn_blocking(move || if filters.is_some() { storage::tasks::list_filtered(&path,&owner,offset,project_filter.as_deref(),filters.as_ref()) } else { match project_filter { Some(project) => storage::tasks::list_for_project(&path,&owner,offset,Some(&project)), None => storage::tasks::list(&path,&owner,offset) } })
        .await.map_err(|_| TaskError::from(storage::StorageError::Unavailable))?
}
#[tauri::command]
async fn tasks_create(app: tauri::AppHandle, owner: TaskOwner, id: String, title: String, due_date: Option<String>, priority: Option<u8>, project_id:Option<String>,template:Option<serde_json::Value>) -> Result<Task, TaskError> {
    let path = data_path(&app)?;
    tauri::async_runtime::spawn_blocking(move || match priority {
        _ if project_id.is_some()||template.is_some()=>storage::tasks::create_from_template(&path,&owner,&id,&title,due_date.as_deref(),priority.unwrap_or(0),project_id.as_deref(),template.as_ref()),
        None if due_date.is_none()=>storage::tasks::create(&path,&owner,&id,&title),
        _=>storage::tasks::create_planned(&path,&owner,&id,&title,due_date.as_deref(),priority.unwrap_or(0))
    })
        .await.map_err(|_| TaskError::from(storage::StorageError::Unavailable))?
}
#[tauri::command]
async fn tasks_set_completed(app: tauri::AppHandle, owner: TaskOwner, id: String, completed: bool, expected_updated_at: Option<String>) -> Result<Task, TaskError> {
    let path = data_path(&app)?;
    tauri::async_runtime::spawn_blocking(move || storage::tasks::set_completed_checked(&path, &owner, &id, completed, expected_updated_at.as_deref()))
        .await.map_err(|_| TaskError::from(storage::StorageError::Unavailable))?
}

#[tauri::command]
async fn tasks_rename(app: tauri::AppHandle, owner: TaskOwner, id: String, title: String, expected_title: String) -> Result<Task, TaskError> {
    let path = data_path(&app)?;
    tauri::async_runtime::spawn_blocking(move || storage::tasks::rename(&path, &owner, &id, &title, &expected_title))
        .await.map_err(|_| TaskError::from(storage::StorageError::Unavailable))?
}
#[tauri::command]
async fn tasks_delete(app: tauri::AppHandle, owner: TaskOwner, id: String, expected_title: String) -> Result<(), TaskError> {
    let path = data_path(&app)?;
    tauri::async_runtime::spawn_blocking(move || storage::tasks::delete(&path, &owner, &id, &expected_title))
        .await.map_err(|_| TaskError::from(storage::StorageError::Unavailable))?
}
#[tauri::command]
async fn tasks_set_planning(app: tauri::AppHandle, owner: TaskOwner, id: String, project_id: Option<String>, due_date: Option<String>, priority: u8) -> Result<Task, TaskError> {
    let path = data_path(&app)?;
    tauri::async_runtime::spawn_blocking(move || storage::tasks::set_planning(&path,&owner,&id,project_id.as_deref(),due_date.as_deref(),priority))
        .await.map_err(|_| TaskError::from(storage::StorageError::Unavailable))?
}
#[tauri::command]
async fn tasks_scheduled(app: tauri::AppHandle, owner: TaskOwner, from: String, to: String) -> Result<Vec<Task>, TaskError> {
    let path = data_path(&app)?;
    tauri::async_runtime::spawn_blocking(move || storage::tasks::scheduled(&path,&owner,&from,&to))
        .await.map_err(|_| TaskError::from(storage::StorageError::Unavailable))?
}
#[tauri::command]
async fn project_progress(app:tauri::AppHandle,owner:TaskOwner,today:String)->Result<Vec<ProjectProgress>,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::tasks::project_progress(&path,&owner,&today)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn goals_list(app:tauri::AppHandle,owner:TaskOwner)->Result<Vec<Goal>,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::goals::list(&path,&owner)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn goals_create(app:tauri::AppHandle,owner:TaskOwner,id:String,title:String,description:String,state:String,target_date:Option<String>,progress:u8)->Result<Goal,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::goals::create(&path,&owner,&id,&title,&description,&state,target_date.as_deref(),progress)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn goals_save(app:tauri::AppHandle,owner:TaskOwner,id:String,expected_revision:i64,title:String,description:String,state:String,target_date:Option<String>,progress:u8)->Result<Goal,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::goals::save(&path,&owner,&id,expected_revision,&title,&description,&state,target_date.as_deref(),progress)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn goals_delete(app:tauri::AppHandle,owner:TaskOwner,id:String,expected_revision:i64)->Result<(),TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::goals::delete(&path,&owner,&id,expected_revision)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn finance_page(app:tauri::AppHandle,owner:TaskOwner,month:String,query:String,kind:String,offset:u32)->Result<storage::finance::FinancePage,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::finance::page(&path,&owner,&month,&query,&kind,offset)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn finance_list(app:tauri::AppHandle,owner:TaskOwner,month:String)->Result<Vec<FinanceEntry>,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::finance::list(&path,&owner,&month)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn finance_totals(app:tauri::AppHandle,owner:TaskOwner,month:String)->Result<Vec<storage::finance::FinanceTotal>,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::finance::totals(&path,&owner,&month)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn finance_create(app:tauri::AppHandle,owner:TaskOwner,id:String,kind:String,title:String,category:String,amount_cents:i64,entry_date:String)->Result<FinanceEntry,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::finance::create(&path,&owner,&id,&kind,&title,&category,amount_cents,&entry_date)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn finance_delete(app:tauri::AppHandle,owner:TaskOwner,id:String)->Result<(),TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::finance::delete(&path,&owner,&id)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn events_list(app:tauri::AppHandle,owner:TaskOwner,from:String,to:String)->Result<Vec<Event>,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::calendar::list(&path,&owner,&from,&to)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn events_create(app:tauri::AppHandle,owner:TaskOwner,id:String,title:String,details:String,event_date:String,start_time:Option<String>,end_time:Option<String>)->Result<Event,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::calendar::create(&path,&owner,&id,&title,&details,&event_date,start_time.as_deref(),end_time.as_deref())).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn events_save(app:tauri::AppHandle,owner:TaskOwner,id:String,expected_revision:i64,title:String,details:String,event_date:String,start_time:Option<String>,end_time:Option<String>)->Result<Event,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::calendar::save(&path,&owner,&id,expected_revision,&title,&details,&event_date,start_time.as_deref(),end_time.as_deref())).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn events_delete(app:tauri::AppHandle,owner:TaskOwner,id:String,expected_revision:i64)->Result<(),TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::calendar::delete(&path,&owner,&id,expected_revision)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn notifications_list(app:tauri::AppHandle,owner:TaskOwner)->Result<Vec<NotificationState>,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::notifications::list(&path,&owner)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn notifications_set(app:tauri::AppHandle,owner:TaskOwner,source_kind:String,source_id:String,due_date:String,is_read:bool,snoozed_until:Option<String>)->Result<(),TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::notifications::set(&path,&owner,&source_kind,&source_id,&due_date,is_read,snoozed_until.as_deref())).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn budgets_list(app:tauri::AppHandle,owner:TaskOwner,month:String)->Result<Vec<Budget>,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::finance::budgets(&path,&owner,&month)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn budgets_set(app:tauri::AppHandle,owner:TaskOwner,month:String,category:String,limit_cents:i64)->Result<(),TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::finance::set_budget(&path,&owner,&month,&category,limit_cents)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}

struct DeviceStorage { path:PathBuf, _lock:std::fs::File }
fn data_path(app:&tauri::AppHandle)->Result<PathBuf,storage::StorageError>{Ok(app.state::<DeviceStorage>().path.clone())}

#[tauri::command]
async fn portable_export(app:tauri::AppHandle,owner:TaskOwner,password:String)->Result<Option<String>,TaskError>{
 desktop_runtime::status(&app,&owner)?;
 let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::portable::export_dialog(&path,&owner,password,||desktop_runtime::status(&app,&owner).map(|_|()))).await.map_err(|_|storage::StorageError::Unavailable)?
}
#[tauri::command]
async fn portable_inspect(app:tauri::AppHandle,owner:TaskOwner,password:String)->Result<Option<storage::portable::Preview>,TaskError>{
 desktop_runtime::status(&app,&owner)?;
 let path=data_path(&app)?;let root=storage_directory(&app)?;tauri::async_runtime::spawn_blocking(move||storage::portable::inspect_dialog(&root,&path,&owner,password,||desktop_runtime::status(&app,&owner).map(|_|()))).await.map_err(|_|storage::StorageError::Unavailable)?
}
#[tauri::command]
async fn portable_activate(app:tauri::AppHandle,owner:TaskOwner,ticket:String,damaged:bool)->Result<(),TaskError>{
 desktop_runtime::status(&app,&owner)?;
 let path=data_path(&app)?;let root=storage_directory(&app)?;tauri::async_runtime::spawn_blocking(move||storage::portable::activate_empty(&root,&path,&owner,&ticket,damaged)).await.map_err(|_|storage::StorageError::Unavailable)??;
 app.request_restart(); Ok(())
}
// Use the work area in physical pixels so taskbar placement and display scaling
// are both respected. Only the initial size is constrained, not maximization.
fn open_main_window(app: &tauri::AppHandle) -> tauri::Result<()> {
    let Some(window) = app.get_webview_window("main") else { return Ok(()) };
    if let Ok(Some(monitor)) = window.current_monitor() {
        let area = monitor.work_area();
        let scale = monitor.scale_factor();
        let fit = |logical: u32, available: u32| {
            ((logical as f64 * scale).round() as u32).min(available * 9 / 10)
        };
        let width = fit(1140, area.size.width);
        let height = fit(740, area.size.height);
        if width > 0 && height > 0 {
            let minimum = tauri::PhysicalSize::new(fit(760, area.size.width), fit(620, area.size.height));
            let _ = window.set_min_size(Some(minimum));
            let _ = window.set_size(tauri::PhysicalSize::new(width, height));
            let _ = window.set_position(tauri::PhysicalPosition::new(
                area.position.x + ((area.size.width - width) / 2) as i32,
                area.position.y + ((area.size.height - height) / 2) as i32,
            ));
        }
    }
    window.show()?;
    window.set_focus()
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .on_window_event(desktop_runtime::window_event)
        .setup(|app| {
            if app.config().plugins.0.contains_key("updater") {
                app.handle().plugin(tauri_plugin_updater::Builder::new().build())?;
            }
            let root=storage_directory(app.handle()).map_err(|_|std::io::Error::other("Metis veri klasörü açılamadı"))?;
            std::fs::create_dir_all(&root)?;
            let lock=storage::portable::device_lock(&root)?;
            let path=storage::portable::start_or_recover(&root,||{
                rfd::MessageDialog::new().set_title("Geri yükleme yarıda kaldı")
                    .set_description("Bekleyen yedek doğrulanamadı. Önceki verilerinle devam etmek istiyor musun? Evet dersen bekleyen geri yükleme durdurulur ve kopyası korunur. Hayır dersen Metis kapanır.")
                    .set_buttons(rfd::MessageButtons::YesNo).show()==rfd::MessageDialogResult::Yes
            }).map_err(|_|std::io::Error::other("Metis kurtarma kopyası doğrulanamadı; mevcut veriler korunuyor"))?;
            app.manage(DeviceStorage{path,_lock:lock});
            #[cfg(metis_embedded_api)]
            local_api::start(root.join("runtime"));
            desktop_runtime::setup(app.handle())?;
            open_main_window(app.handle())?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![device_lock::device_lock,linked_calendar::linked_calendar,assistant_device::assistant_device,storage::tracking::tracking_data,storage::directory::directory_items,storage::directory::file_extract,storage::directory::file_drop,bookmark::open_bookmark,assistant_list,assistant_get,assistant_update,assistant_context,assistant_begin,assistant_finish,assistant_share,assistant_action,desktop_session,desktop_status,desktop_config,desktop_pause,desktop_retry,desktop_test,desktop_exit,automations_list,automations_save,automations_run,automations_settings,automations_messages,automations_read,files_list,files_queue,files_get,files_save,files_import,files_export,files_chunk,files_ack,files_verify,notes_get,notes_save,notes_list,notes_import,notes_export,time_entries,finance_plan,money_cards,money_get,money_save,money_page,cadence_get, cadence_list, cadence_save, cadence_check, cadence_generate, cadence_auto, events_commit, events_occurrences, goal_plan_get, goal_plan_save, work_create_child, work_get, work_save, work_catalog, portable_export, portable_inspect, portable_activate, merge_receive, merge_run, merge_conflicts, merge_resolve, task_reject, sync_status, sync_enable, sync_pending, sync_scan, recovery_begin, recovery_preview, recovery_apply, recovery_finish, outbound_removed, outbound_delete, outbound_reject, outbound_discard, outbound_list, outbound_prepare, outbound_ack, inbox_apply, inbox_status, inbox_stage, inbox_compare, delivery_status, backup_protection, backup_create, backup_list, backup_preview, backup_restore, notifications_page, finance_get, finance_save, finance_categories, events_overlaps, tasks_get, workspace_summary, goals_summary, goals_page, goals_get, events_get, workspace_get, workspace_search, workspace_list, workspace_create, workspace_save, workspace_delete, outbox_count, outbox_statuses, outbox_pending, outbox_pending_for_task, outbox_begin, outbox_acknowledge, task_actions_pending, task_action_prepare, task_action_begin, task_action_acknowledge, local_storage_status, session_vault_read, session_vault_write, session_vault_clear, tasks_list, tasks_create, tasks_set_completed, tasks_rename, tasks_delete, tasks_set_planning, tasks_scheduled, project_progress, goals_list, goals_create, goals_save, goals_delete, finance_page, finance_list, finance_totals, finance_create, finance_delete, events_list, events_create, events_save, events_delete, notifications_list, notifications_set, budgets_list, budgets_set])
        .run(tauri::generate_context!())
        .expect("Metis could not start");
}

#[tauri::command]
async fn workspace_list(app: tauri::AppHandle, owner: TaskOwner, kind: String, query: String, offset: u32, filter: Option<String>, sort: Option<String>, preview: Option<bool>) -> Result<EntryPage, TaskError> {
    let path=data_path(&app)?;
    tauri::async_runtime::spawn_blocking(move || if preview==Some(true){storage::workspace::page(&path,&owner,&kind,&query,offset,filter.as_deref().unwrap_or("all"),sort.as_deref().unwrap_or("updated"),true)}else if filter.is_none()&&sort.is_none(){storage::workspace::list(&path,&owner,&kind,&query,offset)}else{storage::workspace::list_filtered(&path,&owner,&kind,&query,offset,filter.as_deref().unwrap_or("all"),sort.as_deref().unwrap_or("updated"))})
        .await.map_err(|_| TaskError::from(storage::StorageError::Unavailable))?
}
#[tauri::command]
async fn workspace_create(app: tauri::AppHandle, owner: TaskOwner, id: String, kind: String, title: String, body: String, state: String, pinned: bool) -> Result<Entry, TaskError> {
    let path=data_path(&app)?;
    tauri::async_runtime::spawn_blocking(move || storage::workspace::create(&path,&owner,&id,&kind,&title,&body,&state,pinned))
        .await.map_err(|_| TaskError::from(storage::StorageError::Unavailable))?
}
#[tauri::command]
async fn workspace_save(app: tauri::AppHandle, owner: TaskOwner, id: String, kind: String, expected_revision: i64, title: String, body: String, state: String, pinned: bool) -> Result<Entry, TaskError> {
    let path=data_path(&app)?;
    tauri::async_runtime::spawn_blocking(move || storage::workspace::save(&path,&owner,&id,&kind,expected_revision,&title,&body,&state,pinned))
        .await.map_err(|_| TaskError::from(storage::StorageError::Unavailable))?
}
#[tauri::command]
async fn workspace_delete(app: tauri::AppHandle, owner: TaskOwner, id: String, kind: String, expected_revision: i64) -> Result<(), TaskError> {
    let path=data_path(&app)?;
    tauri::async_runtime::spawn_blocking(move || storage::workspace::delete(&path,&owner,&id,&kind,expected_revision))
        .await.map_err(|_| TaskError::from(storage::StorageError::Unavailable))?
}

#[tauri::command]
async fn outbox_count(app: tauri::AppHandle, owner: TaskOwner) -> Result<u32, TaskError> {
    let path = data_path(&app)?;
    tauri::async_runtime::spawn_blocking(move || storage::outbox::count(&path, &owner))
        .await.map_err(|_| TaskError::from(storage::StorageError::Unavailable))?
}

#[tauri::command]
async fn outbox_statuses(app: tauri::AppHandle, owner: TaskOwner, task_ids: Vec<String>) -> Result<Vec<TaskCloudStatus>, TaskError> {
    let path = data_path(&app)?;
    tauri::async_runtime::spawn_blocking(move || storage::outbox::statuses(&path, &owner, &task_ids))
        .await.map_err(|_| TaskError::from(storage::StorageError::Unavailable))?
}

#[tauri::command]
async fn outbox_pending(app: tauri::AppHandle, owner: TaskOwner, after: i64) -> Result<Vec<PendingOperation>, TaskError> {
    let path = data_path(&app)?;
    tauri::async_runtime::spawn_blocking(move || storage::outbox::pending(&path, &owner, after))
        .await.map_err(|_| TaskError::from(storage::StorageError::Unavailable))?
}

#[tauri::command]
async fn task_actions_pending(app: tauri::AppHandle, owner: TaskOwner) -> Result<Vec<PendingAction>, TaskError> {
    let path = data_path(&app)?;
    tauri::async_runtime::spawn_blocking(move || storage::outbox::pending_actions(&path, &owner))
        .await.map_err(|_| TaskError::from(storage::StorageError::Unavailable))?
}

#[tauri::command]
async fn task_action_prepare(app: tauri::AppHandle, owner: TaskOwner, task_id: String, kind: String, completed: Option<bool>) -> Result<PendingAction, TaskError> {
    let path = data_path(&app)?;
    tauri::async_runtime::spawn_blocking(move || storage::outbox::prepare_action(&path,&owner,&task_id,&kind,completed))
        .await.map_err(|_| TaskError::from(storage::StorageError::Unavailable))?
}

#[tauri::command]
async fn task_action_begin(app: tauri::AppHandle, owner: TaskOwner, operation_id: String) -> Result<PendingAction, TaskError> {
    let path = data_path(&app)?;
    tauri::async_runtime::spawn_blocking(move || storage::outbox::begin_action(&path,&owner,&operation_id))
        .await.map_err(|_| TaskError::from(storage::StorageError::Unavailable))?
}

#[tauri::command]
async fn task_action_acknowledge(app: tauri::AppHandle, owner: TaskOwner, operation_id: String, task_id: String, revision: i64) -> Result<(), TaskError> {
    let path = data_path(&app)?;
    tauri::async_runtime::spawn_blocking(move || storage::outbox::acknowledge_action(&path,&owner,&operation_id,&task_id,revision))
        .await.map_err(|_| TaskError::from(storage::StorageError::Unavailable))?
}

#[tauri::command]
async fn outbox_pending_for_task(app: tauri::AppHandle, owner: TaskOwner, task_id: String) -> Result<Option<PendingOperation>, TaskError> {
    let path = data_path(&app)?;
    tauri::async_runtime::spawn_blocking(move || storage::outbox::pending_for_task(&path, &owner, &task_id)).await.map_err(|_| TaskError::from(storage::StorageError::Unavailable))?
}

#[tauri::command]
async fn outbox_begin(app: tauri::AppHandle, owner: TaskOwner, sequence: i64) -> Result<PendingOperation, TaskError> {
    let path = data_path(&app)?;
    tauri::async_runtime::spawn_blocking(move || storage::outbox::begin_delivery(&path, &owner, sequence)).await.map_err(|_| TaskError::from(storage::StorageError::Unavailable))?
}

#[tauri::command]
async fn outbox_acknowledge(app: tauri::AppHandle, owner: TaskOwner, operation_id: String, task_id: String, revision: i64, outcome: String) -> Result<(), TaskError> {
    let path = data_path(&app)?;
    tauri::async_runtime::spawn_blocking(move || storage::outbox::acknowledge(&path, &owner, &operation_id, &task_id, revision, &outcome)).await.map_err(|_| TaskError::from(storage::StorageError::Unavailable))?
}

#[tauri::command]
async fn work_get(app:tauri::AppHandle,owner:TaskOwner,kind:String,id:String)->Result<storage::work::Detail,TaskError>{
 let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::work::get(&path,&owner,&kind,&id)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?
}
#[tauri::command]
async fn work_save(app:tauri::AppHandle,owner:TaskOwner,kind:String,id:String,digest:String,work:serde_json::Value,schedule:Option<storage::work::Reschedule>)->Result<(),TaskError>{
 let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::work::save_scheduled(&path,&owner,&kind,&id,&digest,&work,schedule.as_ref())).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?
}
#[tauri::command]
async fn work_catalog(app:tauri::AppHandle,owner:TaskOwner,filter:storage::work::Filter)->Result<storage::work::Catalog,TaskError>{
 let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::work::catalog(&path,&owner,&filter)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?
}

#[tauri::command]
async fn work_create_child(app:tauri::AppHandle,owner:TaskOwner,parent:String,id:String,title:String)->Result<(),TaskError>{
 let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::work::create_child(&path,&owner,&parent,&id,&title)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?
}

#[tauri::command]
async fn money_get(app:tauri::AppHandle,owner:TaskOwner,kind:String,id:String)->Result<serde_json::Value,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::money::get(&path,&owner,&kind,&id)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}

#[tauri::command]
async fn money_save(app:tauri::AppHandle,owner:TaskOwner,kind:String,id:String,digest:String,payload:serde_json::Value)->Result<serde_json::Value,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::money::save(&path,&owner,&kind,&id,&digest,&payload)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}

#[tauri::command]
async fn time_entries(app:tauri::AppHandle,owner:TaskOwner,entry:Option<storage::time_entries::Entry>,remove:Option<String>)->Result<Vec<storage::time_entries::Entry>,TaskError>{
    let path=data_path(&app)?;
    tauri::async_runtime::spawn_blocking(move||storage::time_entries::run(&path,&owner,entry,remove)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?
}
#[tauri::command]
async fn finance_plan(app:tauri::AppHandle,owner:TaskOwner,plan:Option<serde_json::Value>,expected:Option<String>)->Result<serde_json::Value,TaskError>{
    let path=data_path(&app)?;
    tauri::async_runtime::spawn_blocking(move||storage::finance_plan::run(&path,&owner,plan,expected.as_deref()))
        .await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?
}
#[tauri::command]
async fn money_page(app:tauri::AppHandle,owner:TaskOwner,month:String,query:String,account:String,offset:u32,show_void:bool)->Result<serde_json::Value,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::money::page(&path,&owner,&month,&query,&account,offset,show_void)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}

#[tauri::command]
async fn money_cards(app:tauri::AppHandle,owner:TaskOwner,month:String,as_of:String)->Result<serde_json::Value,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::cards::page(&path,&owner,&month,&as_of)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}

#[tauri::command]
async fn notes_get(app:tauri::AppHandle,owner:TaskOwner,id:String)->Result<serde_json::Value,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::notes::get(&path,&owner,&id)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn notes_save(app:tauri::AppHandle,owner:TaskOwner,id:String,digest:String,payload:serde_json::Value)->Result<serde_json::Value,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::notes::save(&path,&owner,&id,&digest,&payload)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn notes_list(app:tauri::AppHandle,owner:TaskOwner,query:String,collection:String,tag:String,lifecycle:String,pinned:bool,sort:String,offset:u32)->Result<serde_json::Value,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::notes::list(&path,&owner,&query,&collection,&tag,&lifecycle,pinned,&sort,offset)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn notes_import(owner:TaskOwner)->Result<Option<serde_json::Value>,TaskError>{tauri::async_runtime::spawn_blocking(move||storage::notes::import_markdown(&owner)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn notes_export(owner:TaskOwner,payload:serde_json::Value)->Result<bool,TaskError>{tauri::async_runtime::spawn_blocking(move||storage::notes::export_markdown(&owner,&payload)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}

#[tauri::command]
async fn files_queue(app:tauri::AppHandle,owner:TaskOwner,after:String)->Result<serde_json::Value,TaskError>{
    let path=data_path(&app)?;
    tauri::async_runtime::spawn_blocking(move||storage::files::queue(&path,&owner,&after))
        .await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?
}
#[tauri::command]
async fn files_get(app:tauri::AppHandle,owner:TaskOwner,kind:String,id:String)->Result<serde_json::Value,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::files::get(&path,&owner,&kind,&id)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn files_list(app:tauri::AppHandle,owner:TaskOwner,folder:String,note:String,query:String,trashed:bool,offset:u32,ordered_ids:Option<Vec<String>>,options:Option<storage::files::ListOptions>)->Result<serde_json::Value,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::files::list(&path,&owner,&folder,&note,&query,trashed,offset,ordered_ids.as_deref(),options.unwrap_or_default())).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn files_save(app:tauri::AppHandle,owner:TaskOwner,kind:String,id:String,digest:String,payload:serde_json::Value)->Result<serde_json::Value,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::files::save(&path,&owner,&kind,&id,&digest,&payload)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn files_import(app:tauri::AppHandle,owner:TaskOwner,folder:Option<String>,note:Option<String>)->Result<Option<serde_json::Value>,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::files::import(&path,&owner,folder.as_deref(),note.as_deref())).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn files_export(app:tauri::AppHandle,owner:TaskOwner,id:String)->Result<bool,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::files::export(&path,&owner,&id)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn files_verify(app:tauri::AppHandle,owner:TaskOwner,id:String)->Result<bool,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::files::verify_to(&path,&owner,&id,std::io::sink(),None).map(|_|true)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn files_chunk(app:tauri::AppHandle,owner:TaskOwner,id:String,part:usize,content:Option<String>)->Result<String,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::files::chunk(&path,&owner,&id,part,content.as_deref())).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn files_ack(app:tauri::AppHandle,owner:TaskOwner,id:String,part:Option<usize>)->Result<(),TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::files::ack(&path,&owner,&id,part)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}

#[tauri::command]
async fn automations_list(app:tauri::AppHandle,owner:TaskOwner,offset:u32,status:Option<String>,rule:Option<String>)->Result<serde_json::Value,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::automations::filtered(&path,&owner,offset,status.as_deref().unwrap_or(""),rule.as_deref().unwrap_or(""))).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}

#[tauri::command]
async fn automations_save(app:tauri::AppHandle,owner:TaskOwner,id:String,digest:String,payload:serde_json::Value)->Result<serde_json::Value,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::automations::save(&path,&owner,&id,&digest,&payload)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}

#[tauri::command]
async fn automations_run(app:tauri::AppHandle,owner:TaskOwner,id:Option<String>,digest:Option<String>,preview:bool,automatic:bool,draft:Option<serde_json::Value>,ticket:Option<String>)->Result<serde_json::Value,TaskError>{
 let path=data_path(&app)?;
 tauri::async_runtime::spawn_blocking(move||{
  if automatic{return Err(TaskError::InvalidInput)}
  let id=id.ok_or(TaskError::InvalidInput)?;
  if let Some(p)=draft{if !preview{return Err(TaskError::InvalidInput)}return storage::automations::simulate(&path,&owner,&id,&p)}
  storage::automations::reviewed(&path,&owner,&id,&digest.ok_or(TaskError::InvalidInput)?,preview,ticket.as_deref())
 }).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}

#[tauri::command]
async fn automations_settings(app:tauri::AppHandle,owner:TaskOwner,enabled:bool)->Result<(),TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::automations::settings(&path,&owner,enabled)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}

#[tauri::command]
async fn automations_messages(app:tauri::AppHandle,owner:TaskOwner,offset:u32,unread:bool)->Result<serde_json::Value,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::automations::messages(&path,&owner,offset,unread)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}

#[tauri::command]
async fn automations_read(app:tauri::AppHandle,owner:TaskOwner,id:String,read:bool)->Result<(),TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::automations::read_message(&path,&owner,&id,read)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}

#[tauri::command]
async fn desktop_session(app:tauri::AppHandle,owner:Option<TaskOwner>,expires:i64,sequence:u64)->Result<(),TaskError>{tauri::async_runtime::spawn_blocking(move||desktop_runtime::bind(&app,owner,expires,sequence)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}

#[tauri::command]
async fn desktop_status(app:tauri::AppHandle,owner:TaskOwner)->Result<serde_json::Value,TaskError>{tauri::async_runtime::spawn_blocking(move||desktop_runtime::status(&app,&owner)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}

#[tauri::command]
async fn desktop_config(app:tauri::AppHandle,owner:TaskOwner,payload:Option<storage::desktop::Preferences>,digest:Option<String>)->Result<serde_json::Value,TaskError>{tauri::async_runtime::spawn_blocking(move||desktop_runtime::config(&app,&owner,payload,digest.as_deref())).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}

#[tauri::command]
async fn desktop_pause(app:tauri::AppHandle,owner:TaskOwner,paused:bool)->Result<(),TaskError>{tauri::async_runtime::spawn_blocking(move||desktop_runtime::pause(&app,&owner,paused)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}

#[tauri::command]
async fn desktop_retry(app:tauri::AppHandle,owner:TaskOwner,id:String)->Result<(),TaskError>{tauri::async_runtime::spawn_blocking(move||desktop_runtime::retry(&app,&owner,&id)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}

#[tauri::command]
async fn desktop_test(app:tauri::AppHandle,owner:TaskOwner)->Result<(),TaskError>{tauri::async_runtime::spawn_blocking(move||desktop_runtime::test(&app,&owner)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}

#[tauri::command]
async fn desktop_exit(app:tauri::AppHandle)->Result<(),TaskError>{tauri::async_runtime::spawn_blocking(move||desktop_runtime::exit(&app)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}

#[tauri::command]
async fn assistant_list(app:tauri::AppHandle,owner:TaskOwner,archived:bool,offset:u32)->Result<serde_json::Value,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::assistant::list(&path,&owner,archived,offset)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}

#[tauri::command]
async fn assistant_get(app:tauri::AppHandle,owner:TaskOwner,id:String)->Result<serde_json::Value,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::assistant::get(&path,&owner,&id)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}

#[tauri::command]
async fn assistant_update(app:tauri::AppHandle,owner:TaskOwner,id:String,digest:String,title:String,archived:bool)->Result<serde_json::Value,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::assistant::update(&path,&owner,&id,&digest,&title,archived)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}

#[tauri::command]
async fn assistant_context(app:tauri::AppHandle,owner:TaskOwner,refs:Vec<storage::assistant::Reference>)->Result<serde_json::Value,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::assistant::context_packet(&path,&owner,&refs)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}

#[tauri::command]
async fn assistant_begin(app:tauri::AppHandle,owner:TaskOwner,id:String,digest:String,request:String,prompt:String,refs:Vec<storage::assistant::Reference>,context_digest:String,with_history:bool,provider:String)->Result<serde_json::Value,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::assistant::begin(&path,&owner,&id,&digest,&request,&prompt,&refs,&context_digest,with_history,&provider)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}

#[tauri::command]
async fn assistant_finish(app:tauri::AppHandle,owner:TaskOwner,id:String,request:String,reply:String,model:String,input:u32,output:u32,truncated:bool)->Result<serde_json::Value,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::assistant::finish(&path,&owner,&id,&request,&reply,&model,input,output,truncated)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}

#[tauri::command]
async fn assistant_share(app:tauri::AppHandle,owner:TaskOwner,id:String,digest:String,consent:bool)->Result<serde_json::Value,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::assistant::share(&path,&owner,&id,&digest,consent)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
#[tauri::command]
async fn assistant_action(app:tauri::AppHandle,owner:TaskOwner,id:String,digest:String,turn:String,kind:String,title:String,body:String,consent:bool)->Result<serde_json::Value,TaskError>{let path=data_path(&app)?;tauri::async_runtime::spawn_blocking(move||storage::assistant::apply_action(&path,&owner,&id,&digest,&turn,&kind,&title,&body,consent)).await.map_err(|_|TaskError::from(storage::StorageError::Unavailable))?}
