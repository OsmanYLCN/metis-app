mod encryption;
mod sqlite;
pub mod tasks;
pub mod outbox;
pub mod workspace;
pub mod search;
pub mod goals;
pub mod finance;
pub mod calendar;
pub mod notifications;
pub mod backup;
pub mod portable;
pub mod inbox;
pub mod outbound;
pub mod sync;
pub mod merge;
pub mod work;
pub mod planning;
pub mod cadence;
pub mod money;
pub mod cards;
pub mod notes;
pub mod files;
pub mod automations;
pub mod desktop;
pub mod assistant;
#[cfg(test)]
mod tests;
#[cfg(test)]
mod dual_client;

use serde::Serialize;
use sha2::{Digest, Sha256};
use sqlite::{Connection, Transaction};
use std::{fs, path::Path};

pub mod finance_plan;
pub mod time_entries;
pub mod directory;
pub mod tracking;
const VERSION: u32 = 30;
const TRACKING_MIGRATION:&str=include_str!("../../migrations/0029_tracking.sql");
const DIRECTORY_MIGRATION:&str=include_str!("../../migrations/0028_directory.sql");
const TIME_MIGRATION:&str=include_str!("../../migrations/0027_time_entries.sql");
const PLAN_MIGRATION:&str=include_str!("../../migrations/0026_finance_plans.sql");
const ASSISTANT_ACTIONS_MIGRATION:&str=include_str!("../../migrations/0025_assistant_actions.sql");
const ASSISTANT_MIGRATION:&str=include_str!("../../migrations/0024_assistant.sql");
const DESKTOP_MIGRATION:&str=include_str!("../../migrations/0023_desktop_runtime.sql");
const AUTOMATIONS_MIGRATION:&str=include_str!("../../migrations/0022_automations.sql");
const FILES_MIGRATION: &str = include_str!("../../migrations/0021_files.sql");
const NOTES_MIGRATION: &str = include_str!("../../migrations/0020_notes.sql");
const APPLICATION_ID: &str = "1347375921"; // POS1; identifies this database, not a user.
const CARDS_MIGRATION: &str = include_str!("../../migrations/0019_cards.sql");
const MONEY_MIGRATION: &str = include_str!("../../migrations/0018_money.sql");
const CADENCE_MIGRATION: &str = include_str!("../../migrations/0017_cadence.sql");
const PLANNING_MIGRATION: &str = include_str!("../../migrations/0016_planning.sql");
const WORK_MIGRATION: &str = include_str!("../../migrations/0015_work_management.sql");
const MIGRATION: &str = include_str!("../../migrations/0001_local_foundation.sql");
const TASK_MIGRATION: &str = include_str!("../../migrations/0002_local_tasks.sql");
const OUTBOX_MIGRATION: &str = include_str!("../../migrations/0003_local_outbox.sql");
const DELIVERY_MIGRATION: &str = include_str!("../../migrations/0004_outbox_delivery.sql");
const ACTION_MIGRATION: &str = include_str!("../../migrations/0005_task_actions.sql");
const WORKSPACE_MIGRATION: &str = include_str!("../../migrations/0006_workspace_entries.sql");
const TASK_PLANNING_MIGRATION: &str = include_str!("../../migrations/0007_task_planning.sql");
const GOALS_MIGRATION: &str = include_str!("../../migrations/0008_goals.sql");
const FINANCE_MIGRATION: &str = include_str!("../../migrations/0009_finance.sql");
const CALENDAR_MIGRATION: &str = include_str!("../../migrations/0010_calendar_events.sql");
const NOTIFICATION_MIGRATION: &str = include_str!("../../migrations/0011_notification_state.sql");
const BINDING_MIGRATION: &str = include_str!("../../migrations/0014_cloud_bindings.sql");
const RECOVERY_MIGRATION: &str = include_str!("../../migrations/0013_recovery_guard.sql");
const BUDGET_MIGRATION: &str = include_str!("../../migrations/0012_finance_budgets.sql");

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum StorageError {
    Unavailable,
    Busy,
    Corrupt,
    NewerSchema,
    InvalidSchema,
    MigrationFailed,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StorageStatus {
    engine: &'static str,
    schema_version: u32,
    migration_count: u32,
    storage_id: String,
    created_at: String,
}

/// Owns no long-lived handles: each blocking operation opens, validates, and closes SQLite.
/// The path is selected by Rust, never by a frontend argument.
pub fn open_storage(path: &Path) -> Result<StorageStatus, StorageError> {
    let status=connect_checked(path,true)?.1;
    // An offline startup must protect the pre-existing cloud journal, too.
    let cache=path.with_file_name("cloud-inbox.sqlite3");
    if cache.try_exists().map_err(|_|StorageError::Unavailable)? {
        let db=Connection::open(&cache)?;
        if db.scalar("PRAGMA application_id")?!="1296389193"{return Err(StorageError::InvalidSchema)}
    }
    Ok(status)
}

fn connect(path: &Path) -> Result<(Connection, StorageStatus), StorageError> {
    connect_checked(path,false)
}

mod validation;
fn connect_checked(path:&Path, force:bool) -> Result<(Connection,StorageStatus),StorageError> {
    let parent = path.parent().ok_or(StorageError::Unavailable)?;
    fs::create_dir_all(parent).map_err(|_| StorageError::Unavailable)?;
    let connection = Connection::open(path)?;
    connection.execute("PRAGMA foreign_keys=ON; PRAGMA trusted_schema=OFF; PRAGMA synchronous=FULL;")?;
    if !force {
        if let Some(status)=validation::reuse(path,&connection)? {
            return Ok((connection,status));
        }
    }
    // Parallel dashboard reads on a cold start should share the first validation.
    static CHECK:std::sync::Mutex<()>=std::sync::Mutex::new(());
    let _guard=CHECK.lock().map_err(|_|StorageError::Unavailable)?;
    if !force {
        if let Some(status)=validation::reuse(path,&connection)? {
            return Ok((connection,status));
        }
    }
    validation::forget(path);
    if connection.scalar("PRAGMA quick_check(1)")? != "ok" {
        return Err(StorageError::Corrupt);
    }
    let status = migrate_inner(&connection,MIGRATION,TASK_MIGRATION,Some(path))?;
    // Change journaling only after rejecting foreign/newer/corrupt schemas.
    if connection.scalar("PRAGMA journal_mode=WAL")? != "wal" {
        return Err(StorageError::Unavailable);
    }
    Ok((connection, status))
}

#[cfg(test)]
fn migrate(connection: &Connection, migration: &str) -> Result<StorageStatus, StorageError> {
    migrate_with_tasks(connection, migration, TASK_MIGRATION)
}

#[cfg(test)]
fn migrate_with_tasks(connection: &Connection, migration: &str, task_migration: &str) -> Result<StorageStatus, StorageError> {
    migrate_inner(connection,migration,task_migration,None)
}

fn migrate_inner(connection:&Connection,migration:&str,task_migration:&str,path:Option<&Path>)->Result<StorageStatus,StorageError>{
    // Serializes concurrent first launches and keeps schema + journal + version atomic.
    let transaction = Transaction::begin(connection)?;
    let version: u32 = connection.scalar("PRAGMA user_version")?
        .parse().map_err(|_| StorageError::InvalidSchema)?;
    if version > VERSION { return Err(StorageError::NewerSchema); }
    let checksum = format!("{:x}", Sha256::digest(migration.replace("\r\n", "\n").as_bytes()));
    if version == 0 {
        let tables = connection.scalar("SELECT count(*) FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'")?;
        if tables != "0" || connection.scalar("PRAGMA application_id")? != "0" {
            return Err(StorageError::InvalidSchema);
        }
        connection.execute(migration).map_err(|_| StorageError::MigrationFailed)?;
        // All interpolated values are compile-time constants or SHA-256 hex, never user input.
        connection.execute(&format!(
            "INSERT INTO schema_migrations(version,name,checksum) VALUES (1,'local_foundation','{checksum}');
             PRAGMA application_id={APPLICATION_ID}; PRAGMA user_version=1;"
        )).map_err(|_| StorageError::MigrationFailed)?;
    }
    // Validate the old journal before applying new DDL. Never adopt a modified v1 database.
    let old_version = version.max(1);
    validate(connection, &checksum, old_version)?;
    let task_checksum = format!("{:x}", Sha256::digest(task_migration.replace("\r\n", "\n").as_bytes()));
    if old_version == 1 {
        connection.execute(task_migration).map_err(|_| StorageError::MigrationFailed)?;
        connection.execute(&format!(
            "INSERT INTO schema_migrations(version,name,checksum) VALUES (2,'local_tasks','{task_checksum}'); PRAGMA user_version=2;"
        )).map_err(|_| StorageError::MigrationFailed)?;
    }
    if connection.scalar("SELECT name FROM schema_migrations WHERE version=2")? != "local_tasks"
        || connection.scalar("SELECT checksum FROM schema_migrations WHERE version=2")? != task_checksum {
        return Err(StorageError::InvalidSchema);
    }
    // Preparing the projection also rejects missing/renamed task columns before returning ready.
    connection.query("SELECT id,project_ref,user_id,title,completed,created_at,updated_at FROM tasks LIMIT 0", &[])?;
    let outbox_checksum = format!("{:x}", Sha256::digest(OUTBOX_MIGRATION.replace("\r\n", "\n").as_bytes()));
    if old_version < 3 {
        connection.execute(OUTBOX_MIGRATION).map_err(|_| StorageError::MigrationFailed)?;
        connection.execute(&format!("INSERT INTO schema_migrations(version,name,checksum) VALUES(3,'local_outbox','{outbox_checksum}'); PRAGMA user_version=3;"))
            .map_err(|_| StorageError::MigrationFailed)?;
    }
    if connection.scalar("SELECT name FROM schema_migrations WHERE version=3")? != "local_outbox"
        || connection.scalar("SELECT checksum FROM schema_migrations WHERE version=3")? != outbox_checksum {
        return Err(StorageError::InvalidSchema);
    }
    connection.query("SELECT sequence,project_ref,user_id,operation_id,task_id,kind,expected_revision,title,state,created_at FROM task_outbox LIMIT 0", &[])?;
    let delivery_checksum = format!("{:x}", Sha256::digest(DELIVERY_MIGRATION.replace("\r\n", "\n").as_bytes()));
    if old_version < 4 {
        connection.execute(DELIVERY_MIGRATION).map_err(|_| StorageError::MigrationFailed)?;
        connection.execute(&format!("INSERT INTO schema_migrations(version,name,checksum) VALUES(4,'outbox_delivery','{delivery_checksum}'); PRAGMA user_version=4;"))
            .map_err(|_| StorageError::MigrationFailed)?;
    }
    if connection.scalar("SELECT checksum FROM schema_migrations WHERE version=4 AND name='outbox_delivery'")? != delivery_checksum { return Err(StorageError::InvalidSchema); }
    connection.query("SELECT sequence,revision,started_at FROM outbox_delivery LIMIT 0", &[])?;
    let action_checksum = format!("{:x}", Sha256::digest(ACTION_MIGRATION.replace("\r\n", "\n").as_bytes()));
    if old_version < 5 {
        connection.execute(ACTION_MIGRATION).map_err(|_| StorageError::MigrationFailed)?;
        connection.execute(&format!("INSERT INTO schema_migrations(version,name,checksum) VALUES(5,'task_actions','{action_checksum}'); PRAGMA user_version=5;"))
            .map_err(|_| StorageError::MigrationFailed)?;
    }
    if connection.scalar("SELECT checksum FROM schema_migrations WHERE version=5 AND name='task_actions'")? != action_checksum { return Err(StorageError::InvalidSchema); }
    connection.query("SELECT sequence,project_ref,user_id,task_id,operation_id,kind,expected_revision,completed,state,started,revision FROM task_action_outbox LIMIT 0", &[])?;
    let workspace_checksum = format!("{:x}", Sha256::digest(WORKSPACE_MIGRATION.replace("\r\n", "\n").as_bytes()));
    if old_version < 6 {
        connection.execute(WORKSPACE_MIGRATION).map_err(|_| StorageError::MigrationFailed)?;
        connection.execute(&format!("INSERT INTO schema_migrations(version,name,checksum) VALUES(6,'workspace_entries','{workspace_checksum}'); PRAGMA user_version=6;"))
            .map_err(|_| StorageError::MigrationFailed)?;
    }
    if connection.scalar("SELECT checksum FROM schema_migrations WHERE version=6 AND name='workspace_entries'")? != workspace_checksum { return Err(StorageError::InvalidSchema); }
    connection.query("SELECT id,project_ref,user_id,kind,title,body,state,pinned,revision,created_at,updated_at FROM workspace_entries LIMIT 0", &[])?;
    let planning_checksum = format!("{:x}", Sha256::digest(TASK_PLANNING_MIGRATION.replace("\r\n", "\n").as_bytes()));
    if old_version < 7 {
        connection.execute(TASK_PLANNING_MIGRATION).map_err(|_| StorageError::MigrationFailed)?;
        connection.execute(&format!("INSERT INTO schema_migrations(version,name,checksum) VALUES(7,'task_planning','{planning_checksum}'); PRAGMA user_version=7;"))
            .map_err(|_| StorageError::MigrationFailed)?;
    }
    if connection.scalar("SELECT checksum FROM schema_migrations WHERE version=7 AND name='task_planning'")? != planning_checksum { return Err(StorageError::InvalidSchema); }
    connection.query("SELECT task_id,project_ref,user_id,project_id,due_date,priority FROM task_attributes LIMIT 0", &[])?;
    let goals_checksum=format!("{:x}",Sha256::digest(GOALS_MIGRATION.replace("\r\n","\n").as_bytes()));
    if old_version<8 { connection.execute(GOALS_MIGRATION).map_err(|_|StorageError::MigrationFailed)?;connection.execute(&format!("INSERT INTO schema_migrations(version,name,checksum) VALUES(8,'goals','{goals_checksum}'); PRAGMA user_version=8;")).map_err(|_|StorageError::MigrationFailed)?; }
    if connection.scalar("SELECT checksum FROM schema_migrations WHERE version=8 AND name='goals'")?!=goals_checksum{return Err(StorageError::InvalidSchema)}
    connection.query("SELECT id,project_ref,user_id,title,description,state,target_date,progress,revision,created_at,updated_at FROM goals LIMIT 0",&[])?;
    let finance_checksum=format!("{:x}",Sha256::digest(FINANCE_MIGRATION.replace("\r\n","\n").as_bytes()));
    if old_version<9 { connection.execute(FINANCE_MIGRATION).map_err(|_|StorageError::MigrationFailed)?;connection.execute(&format!("INSERT INTO schema_migrations(version,name,checksum) VALUES(9,'finance','{finance_checksum}'); PRAGMA user_version=9;")).map_err(|_|StorageError::MigrationFailed)?; }
    if connection.scalar("SELECT checksum FROM schema_migrations WHERE version=9 AND name='finance'")?!=finance_checksum{return Err(StorageError::InvalidSchema)}
    connection.query("SELECT id,project_ref,user_id,kind,title,category,amount_cents,entry_date,created_at FROM finance_entries LIMIT 0",&[])?;
    let calendar_checksum=format!("{:x}",Sha256::digest(CALENDAR_MIGRATION.replace("\r\n","\n").as_bytes()));
    if old_version<10 { connection.execute(CALENDAR_MIGRATION).map_err(|_|StorageError::MigrationFailed)?;connection.execute(&format!("INSERT INTO schema_migrations(version,name,checksum) VALUES(10,'calendar_events','{calendar_checksum}'); PRAGMA user_version=10;")).map_err(|_|StorageError::MigrationFailed)?; }
    if connection.scalar("SELECT checksum FROM schema_migrations WHERE version=10 AND name='calendar_events'")?!=calendar_checksum{return Err(StorageError::InvalidSchema)}
    connection.query("SELECT id,project_ref,user_id,title,details,event_date,start_time,end_time,revision,created_at,updated_at FROM calendar_events LIMIT 0",&[])?;
    let notification_checksum=format!("{:x}",Sha256::digest(NOTIFICATION_MIGRATION.replace("\r\n","\n").as_bytes()));
    if old_version<11 { connection.execute(NOTIFICATION_MIGRATION).map_err(|_|StorageError::MigrationFailed)?;connection.execute(&format!("INSERT INTO schema_migrations(version,name,checksum) VALUES(11,'notification_state','{notification_checksum}'); PRAGMA user_version=11;")).map_err(|_|StorageError::MigrationFailed)?; }
    if connection.scalar("SELECT checksum FROM schema_migrations WHERE version=11 AND name='notification_state'")?!=notification_checksum{return Err(StorageError::InvalidSchema)}
    connection.query("SELECT project_ref,user_id,source_kind,source_id,due_date,is_read,snoozed_until FROM notification_state LIMIT 0",&[])?;
    let budget_checksum=format!("{:x}",Sha256::digest(BUDGET_MIGRATION.replace("\r\n","\n").as_bytes()));
    if old_version<12 { connection.execute(BUDGET_MIGRATION).map_err(|_|StorageError::MigrationFailed)?;connection.execute(&format!("INSERT INTO schema_migrations(version,name,checksum) VALUES(12,'finance_budgets','{budget_checksum}'); PRAGMA user_version=12;")).map_err(|_|StorageError::MigrationFailed)?; }
    if connection.scalar("SELECT checksum FROM schema_migrations WHERE version=12 AND name='finance_budgets'")?!=budget_checksum{return Err(StorageError::InvalidSchema)}
    connection.query("SELECT project_ref,user_id,month,category,limit_cents FROM finance_budgets LIMIT 0",&[])?;
    let recovery_checksum=format!("{:x}",Sha256::digest(RECOVERY_MIGRATION.replace("\r\n","\n").as_bytes()));
    if old_version<13 {connection.execute(RECOVERY_MIGRATION).map_err(|_|StorageError::MigrationFailed)?;connection.execute(&format!("INSERT INTO schema_migrations(version,name,checksum) VALUES(13,'recovery_guard','{recovery_checksum}'); PRAGMA user_version=13;")).map_err(|_|StorageError::MigrationFailed)?;}
    if connection.scalar("SELECT checksum FROM schema_migrations WHERE version=13 AND name='recovery_guard'")?!=recovery_checksum{return Err(StorageError::InvalidSchema)}
    connection.query("SELECT project_ref,user_id,restored_at,backup_id FROM recovery_guard LIMIT 0",&[])?;
    let binding_checksum=format!("{:x}",Sha256::digest(BINDING_MIGRATION.replace("\r\n","\n").as_bytes()));
    if old_version<14 {connection.execute(BINDING_MIGRATION).map_err(|_|StorageError::MigrationFailed)?;connection.execute(&format!("INSERT INTO schema_migrations(version,name,checksum) VALUES(14,'cloud_bindings','{binding_checksum}'); PRAGMA user_version=14;")).map_err(|_|StorageError::MigrationFailed)?;}
    if connection.scalar("SELECT checksum FROM schema_migrations WHERE version=14 AND name='cloud_bindings'")?!=binding_checksum{return Err(StorageError::InvalidSchema)}
    connection.query("SELECT project_ref,user_id,entity,id,revision,snapshot FROM cloud_bindings LIMIT 0",&[])?;
    let work_checksum=format!("{:x}",Sha256::digest(WORK_MIGRATION.replace("\r\n","\n").as_bytes()));
    if old_version<15 {connection.execute(WORK_MIGRATION).map_err(|_|StorageError::MigrationFailed)?;connection.execute(&format!("INSERT INTO schema_migrations(version,name,checksum) VALUES(15,'work_management','{work_checksum}'); PRAGMA user_version=15;")).map_err(|_|StorageError::MigrationFailed)?;}
    if connection.scalar("SELECT checksum FROM schema_migrations WHERE version=15 AND name='work_management'")?!=work_checksum{return Err(StorageError::InvalidSchema)}
    connection.query("SELECT payload,revision,lifecycle,stage,parent_id FROM work_details LIMIT 0",&[])?;
    connection.query("SELECT kind,record_id,action,summary FROM work_history LIMIT 0",&[])?;
    let planning_checksum=format!("{:x}",Sha256::digest(PLANNING_MIGRATION.replace("\r\n","\n").as_bytes()));
    if old_version<16 {connection.execute(PLANNING_MIGRATION).map_err(|_|StorageError::MigrationFailed)?;connection.execute(&format!("INSERT INTO schema_migrations(version,name,checksum) VALUES(16,'planning','{planning_checksum}'); PRAGMA user_version=16;")).map_err(|_|StorageError::MigrationFailed)?;}
    if connection.scalar("SELECT checksum FROM schema_migrations WHERE version=16 AND name='planning'")?!=planning_checksum{return Err(StorageError::InvalidSchema)}
    connection.query("SELECT project_ref,user_id,kind,id,payload FROM planning_details LIMIT 0",&[])?;
    let cadence_checksum=format!("{:x}",Sha256::digest(CADENCE_MIGRATION.replace("\r\n","\n").as_bytes()));
    if old_version<17 {connection.execute(CADENCE_MIGRATION).map_err(|_|StorageError::MigrationFailed)?;connection.execute(&format!("INSERT INTO schema_migrations(version,name,checksum) VALUES(17,'cadence','{cadence_checksum}'); PRAGMA user_version=17;")).map_err(|_|StorageError::MigrationFailed)?;}
    if connection.scalar("SELECT checksum FROM schema_migrations WHERE version=17 AND name='cadence'")?!=cadence_checksum{return Err(StorageError::InvalidSchema)}
    connection.query("SELECT project_ref,user_id,kind,id,payload,revision FROM cadence_records LIMIT 0",&[])?;
    let money_checksum=format!("{:x}",Sha256::digest(MONEY_MIGRATION.replace("\r\n","\n").as_bytes()));
    if old_version<18 {connection.execute(MONEY_MIGRATION).map_err(|_|StorageError::MigrationFailed)?;connection.execute(&format!("INSERT INTO schema_migrations(version,name,checksum) VALUES(18,'money','{money_checksum}'); PRAGMA user_version=18;")).map_err(|_|StorageError::MigrationFailed)?;}
    if connection.scalar("SELECT checksum FROM schema_migrations WHERE version=18 AND name='money'")?!=money_checksum{return Err(StorageError::InvalidSchema)}
    let cards_checksum=format!("{:x}",Sha256::digest(CARDS_MIGRATION.replace("\r\n","\n").as_bytes()));
    if old_version<19{connection.execute(CARDS_MIGRATION).map_err(|_|StorageError::MigrationFailed)?;connection.execute(&format!("INSERT INTO schema_migrations(version,name,checksum) VALUES(19,'cards','{cards_checksum}'); PRAGMA user_version=19;")).map_err(|_|StorageError::MigrationFailed)?;}
    if connection.scalar("SELECT checksum FROM schema_migrations WHERE version=19 AND name='cards'")?!=cards_checksum{return Err(StorageError::InvalidSchema)}
    let notes_checksum=format!("{:x}",Sha256::digest(NOTES_MIGRATION.replace("\r\n","\n").as_bytes()));
    if old_version<20{connection.execute(NOTES_MIGRATION).map_err(|_|StorageError::MigrationFailed)?;connection.execute(&format!("INSERT INTO schema_migrations(version,name,checksum) VALUES(20,'notes','{notes_checksum}'); PRAGMA user_version=20;")).map_err(|_|StorageError::MigrationFailed)?;}
    if connection.scalar("SELECT checksum FROM schema_migrations WHERE version=20 AND name='notes'")?!=notes_checksum{return Err(StorageError::InvalidSchema)}
    let files_checksum=format!("{:x}",Sha256::digest(FILES_MIGRATION.replace("\r\n","\n").as_bytes()));
    if old_version<21{connection.execute(FILES_MIGRATION).map_err(|_|StorageError::MigrationFailed)?;connection.execute(&format!("INSERT INTO schema_migrations(version,name,checksum) VALUES(21,'files','{files_checksum}'); PRAGMA user_version=21;")).map_err(|_|StorageError::MigrationFailed)?;}
    if connection.scalar("SELECT checksum FROM schema_migrations WHERE version=21 AND name='files'")?!=files_checksum{return Err(StorageError::InvalidSchema)}
    let automation_checksum=format!("{:x}",Sha256::digest(AUTOMATIONS_MIGRATION.replace("\r\n","\n").as_bytes()));
    if old_version<22{connection.execute(AUTOMATIONS_MIGRATION).map_err(|_|StorageError::MigrationFailed)?;connection.execute(&format!("INSERT INTO schema_migrations(version,name,checksum) VALUES(22,'automations','{automation_checksum}'); PRAGMA user_version=22;")).map_err(|_|StorageError::MigrationFailed)?;}
    if connection.scalar("SELECT checksum FROM schema_migrations WHERE version=22 AND name='automations'")?!=automation_checksum{return Err(StorageError::InvalidSchema)}
    let desktop_checksum=format!("{:x}",Sha256::digest(DESKTOP_MIGRATION.replace("\r\n","\n").as_bytes()));
    if old_version<23{connection.execute(DESKTOP_MIGRATION).map_err(|_|StorageError::MigrationFailed)?;connection.execute(&format!("INSERT INTO schema_migrations(version,name,checksum) VALUES(23,'desktop_runtime','{desktop_checksum}'); PRAGMA user_version=23;")).map_err(|_|StorageError::MigrationFailed)?;}
    if connection.scalar("SELECT checksum FROM schema_migrations WHERE version=23 AND name='desktop_runtime'")?!=desktop_checksum{return Err(StorageError::InvalidSchema)}
    let assistant_checksum=format!("{:x}",Sha256::digest(ASSISTANT_MIGRATION.replace("\r\n","\n").as_bytes()));
    if old_version<24{connection.execute(ASSISTANT_MIGRATION).map_err(|_|StorageError::MigrationFailed)?;connection.execute(&format!("INSERT INTO schema_migrations(version,name,checksum) VALUES(24,'assistant','{assistant_checksum}'); PRAGMA user_version=24;")).map_err(|_|StorageError::MigrationFailed)?;}
    if connection.scalar("SELECT checksum FROM schema_migrations WHERE version=24 AND name='assistant'")?!=assistant_checksum{return Err(StorageError::InvalidSchema)}
    let actions_checksum=format!("{:x}",Sha256::digest(ASSISTANT_ACTIONS_MIGRATION.replace("\r\n","\n").as_bytes()));
    if old_version<25{connection.execute(ASSISTANT_ACTIONS_MIGRATION).map_err(|_|StorageError::MigrationFailed)?;connection.execute(&format!("INSERT INTO schema_migrations(version,name,checksum) VALUES(25,'assistant_actions','{actions_checksum}'); PRAGMA user_version=25;")).map_err(|_|StorageError::MigrationFailed)?;}
    if connection.scalar("SELECT checksum FROM schema_migrations WHERE version=25 AND name='assistant_actions'")?!=actions_checksum{return Err(StorageError::InvalidSchema)}
    let plan_checksum=format!("{:x}",Sha256::digest(PLAN_MIGRATION.replace("\r\n","\n").as_bytes()));
    if old_version<26{connection.execute(PLAN_MIGRATION).map_err(|_|StorageError::MigrationFailed)?;connection.execute(&format!("INSERT INTO schema_migrations(version,name,checksum) VALUES(26,'finance_plans','{plan_checksum}'); PRAGMA user_version=26;")).map_err(|_|StorageError::MigrationFailed)?;}
    if connection.scalar("SELECT checksum FROM schema_migrations WHERE version=26 AND name='finance_plans'")?!=plan_checksum{return Err(StorageError::InvalidSchema)}
    let time_checksum=format!("{:x}",Sha256::digest(TIME_MIGRATION.replace("\r\n","\n").as_bytes()));
    if old_version<27{connection.execute(TIME_MIGRATION).map_err(|_|StorageError::MigrationFailed)?;connection.execute(&format!("INSERT INTO schema_migrations(version,name,checksum) VALUES(27,'time_entries','{time_checksum}'); PRAGMA user_version=27;")).map_err(|_|StorageError::MigrationFailed)?;}
    if connection.scalar("SELECT checksum FROM schema_migrations WHERE version=27 AND name='time_entries'")?!=time_checksum{return Err(StorageError::InvalidSchema)}
    let directory_checksum=format!("{:x}",Sha256::digest(DIRECTORY_MIGRATION.replace("\r\n","\n").as_bytes()));
    if old_version<28{connection.execute(DIRECTORY_MIGRATION).map_err(|_|StorageError::MigrationFailed)?;connection.execute(&format!("INSERT INTO schema_migrations(version,name,checksum) VALUES(28,'directory','{directory_checksum}'); PRAGMA user_version=28;")).map_err(|_|StorageError::MigrationFailed)?;}
    if connection.scalar("SELECT checksum FROM schema_migrations WHERE version=28 AND name='directory'")?!=directory_checksum{return Err(StorageError::InvalidSchema)}
    let tracking_checksum=format!("{:x}",Sha256::digest(TRACKING_MIGRATION.replace("\r\n","\n").as_bytes()));
    if old_version<29{
        connection.execute(TRACKING_MIGRATION).map_err(|_|StorageError::MigrationFailed)?;
        connection.execute(&format!("INSERT INTO schema_migrations(version,name,checksum) VALUES(29,'tracking','{tracking_checksum}'); PRAGMA user_version=29;")).map_err(|_|StorageError::MigrationFailed)?;
    }
    if connection.scalar("SELECT checksum FROM schema_migrations WHERE version=29 AND name='tracking'")?!=tracking_checksum{return Err(StorageError::InvalidSchema)}
    let reminders=include_str!("../../migrations/0030_reminders.sql");
    let reminder_checksum=format!("{:x}",Sha256::digest(reminders.replace("\r\n","\n").as_bytes()));
    if old_version<30 {
        connection.execute(reminders).map_err(|_|StorageError::MigrationFailed)?;
        connection.execute(&format!("INSERT INTO schema_migrations(version,name,checksum) VALUES(30,'reminders','{reminder_checksum}'); PRAGMA user_version=30;")).map_err(|_|StorageError::MigrationFailed)?;
    }
    if connection.scalar("SELECT checksum FROM schema_migrations WHERE version=30 AND name='reminders'")?!=reminder_checksum{return Err(StorageError::InvalidSchema)}
    let status = validate(connection, &checksum, VERSION)?;
    // Capture the journal in the same transaction as schema validation.
    let stamp=path.map(|_|validation::stamp(connection)).transpose()?;
    transaction.commit()?;
    if let (Some(path),Some(stamp))=(path,stamp){validation::remember(path,stamp,&status)}
    Ok(status)
}

fn validate(connection: &Connection, checksum: &str, version: u32) -> Result<StorageStatus, StorageError> {
    if connection.scalar("PRAGMA application_id")? != APPLICATION_ID
        || connection.scalar("SELECT count(*) FROM schema_migrations")? != version.to_string()
        || connection.scalar("SELECT name FROM schema_migrations WHERE version=1")? != "local_foundation"
        || connection.scalar("SELECT checksum FROM schema_migrations WHERE version=1")? != checksum
        || connection.scalar("SELECT count(*) FROM local_metadata")? != "1"
    { return Err(StorageError::InvalidSchema); }
    let storage_id = connection.scalar("SELECT storage_id FROM local_metadata WHERE id=1")?;
    let created_at = connection.scalar("SELECT created_at FROM local_metadata WHERE id=1")?;
    if storage_id.len() != 32 || !storage_id.bytes().all(|byte| byte.is_ascii_hexdigit()) || created_at.is_empty() {
        return Err(StorageError::InvalidSchema);
    }
    Ok(StorageStatus { engine: "sqlite", schema_version: version, migration_count: version, storage_id, created_at })
}
