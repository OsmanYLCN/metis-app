//! Bounded, process-local validation cache. Never caches keys, account rows or handles.
use super::{Connection, Path, StorageError, StorageStatus};
use std::{path::PathBuf, sync::Mutex, time::{Duration, Instant}};

struct Checked {
    path: PathBuf,
    stamp: String,
    status: StorageStatus,
    at: Instant,
}
static LAST: Mutex<Option<Checked>> = Mutex::new(None);

// One read snapshot. A schema change, journal edit, restore or identity change
// invalidates the fast path. Every connection still unlocks the encrypted file.
pub(super) fn stamp(db: &Connection) -> Result<String, StorageError> {
    db.scalar("SELECT json_array(application_id, user_version, schema_version,
        (SELECT json_group_array(json_array(id,storage_id,created_at)) FROM local_metadata),
        (SELECT json_group_array(json_array(version,name,checksum)) FROM
            (SELECT version,name,checksum FROM schema_migrations ORDER BY version)))
        FROM pragma_application_id, pragma_user_version, pragma_schema_version")
}

pub(super) fn reuse(path: &Path, db: &Connection) -> Result<Option<StorageStatus>, StorageError> {
    let fresh = |c:&Checked| c.path == path && c.at.elapsed() < Duration::from_secs(900);
    if !LAST.lock().map_err(|_|StorageError::Unavailable)?.as_ref().is_some_and(fresh) {
        return Ok(None);
    }
    if db.scalar("PRAGMA journal_mode")? != "wal" { return Ok(None) }
    let current = match stamp(db) {
        Ok(s) => s,
        Err(StorageError::InvalidSchema) => return Ok(None),
        Err(e) => return Err(e),
    };
    let last=LAST.lock().map_err(|_|StorageError::Unavailable)?;
    Ok(last.as_ref().filter(|c|fresh(c) && c.stamp==current).map(|c|c.status.clone()))
}

pub(super) fn remember(path:&Path, stamp:String, status:&StorageStatus) {
    if let Ok(mut last)=LAST.lock() {
        *last=Some(Checked{path:path.into(), stamp, status:status.clone(), at:Instant::now()});
    }
}

pub(super) fn forget(path:&Path) {
    if let Ok(mut last)=LAST.lock() {
        if last.as_ref().is_some_and(|c| c.path==path) { *last=None }
    }
}
