use super::*;
use std::{path::PathBuf, sync::atomic::{AtomicU64, Ordering}};

static SEQUENCE: AtomicU64 = AtomicU64::new(0);

#[test]
fn notes_persist_search_pin_and_keep_account_boundaries() {
    let temp=TestDirectory::new();
    let owner=task_owner("project-a",'1');
    let other=task_owner("project-a",'2');
    let id="a".repeat(32);
    let note=workspace::create(&temp.db(),&owner,&id,"note","İlk fikir","Türkçe içerik\nİkinci satır","active",true).unwrap();
    assert_eq!(note.revision,1);
    assert_eq!(workspace::create(&temp.db(),&owner,&id,"note","İlk fikir","Türkçe içerik\nİkinci satır","active",true).unwrap(),note);
    assert!(workspace::list(&temp.db(),&other,"note","",0).unwrap().items.is_empty());
    assert!(workspace::create(&temp.db(),&other,&id,"note","Yabancı","","active",false).is_err());
    assert_eq!(workspace::list(&temp.db(),&owner,"note","fikir",0).unwrap().items.len(),1);
    assert_eq!(workspace::list(&temp.db(),&owner,"project","",0).unwrap().items.len(),0);
    open_storage(&temp.db()).unwrap();
    assert_eq!(workspace::list(&temp.db(),&owner,"note","",0).unwrap().items[0],note);
    let changed=workspace::save(&temp.db(),&owner,&id,"note",1,"Yeni başlık","Güncel içerik","active",false).unwrap();
    assert_eq!(changed.revision,2);
    assert_eq!(workspace::save(&temp.db(),&owner,&id,"note",1,"Yeni başlık","Güncel içerik","active",false).unwrap(),changed);
    assert_eq!(workspace::save(&temp.db(),&owner,&id,"note",1,"Eski yazma","","active",false),Err(tasks::TaskError::Conflict));
    assert!(workspace::delete(&temp.db(),&owner,&id,"note",1).is_err());
    workspace::delete(&temp.db(),&owner,&id,"note",2).unwrap();
    workspace::delete(&temp.db(),&owner,&id,"note",2).unwrap();
    assert!(workspace::list(&temp.db(),&owner,"note","",0).unwrap().items.is_empty());
}

#[test]
fn projects_support_status_and_reject_invalid_content() {
    let temp=TestDirectory::new(); let owner=task_owner("project-a",'1'); let id="b".repeat(32);
    assert!(workspace::create(&temp.db(),&owner,&id,"project","  ","","active",false).is_err());
    assert!(workspace::create(&temp.db(),&owner,&id,"project","Plan","bad\0body","active",false).is_err());
    assert!(workspace::create(&temp.db(),&owner,&id,"project","Plan","","active",true).is_err());
    let first=workspace::create(&temp.db(),&owner,&id,"project"," Plan ","Açıklama","active",false).unwrap();
    assert_eq!(first.title,"Plan");
    let paused=workspace::save(&temp.db(),&owner,&id,"project",1,"Plan","Açıklama","paused",false).unwrap();
    assert_eq!(paused.state,"paused"); assert_eq!(paused.revision,2);
    let done=workspace::save(&temp.db(),&owner,&id,"project",2,"Plan","Açıklama","done",false).unwrap();
    assert_eq!(done.state,"done");
    assert_eq!(workspace::list(&temp.db(),&owner,"project","Plan",0).unwrap().items[0],done);
}

#[test]
fn cloud_actions_keep_one_operation_across_restart_and_acknowledge_locally() {
    let temp = TestDirectory::new();
    let owner = task_owner("project-a", '1');
    let id = "e".repeat(32);
    tasks::create(&temp.db(), &owner, &id, "Cloud task").unwrap();
    let create = outbox::pending(&temp.db(), &owner, 0).unwrap().remove(0);
    outbox::begin_delivery(&temp.db(), &owner, create.sequence).unwrap();
    outbox::acknowledge(&temp.db(), &owner, &create.operation_id, &id, 1, "applied").unwrap();

    let complete = outbox::prepare_action(&temp.db(), &owner, &id, "complete", Some(true)).unwrap();
    assert_eq!(complete.expected_revision, 1);
    assert_eq!(outbox::pending_actions(&temp.db(), &owner).unwrap()[0].operation_id, complete.operation_id);
    assert!(outbox::pending_actions(&temp.db(), &task_owner("project-a", '2')).unwrap().is_empty());
    assert_eq!(outbox::count(&temp.db(), &owner).unwrap(), 1);
    assert_eq!(outbox::statuses(&temp.db(), &owner, &[id.clone()]).unwrap()[0].phase, "pendingComplete");
    open_storage(&temp.db()).unwrap();
    assert_eq!(outbox::prepare_action(&temp.db(), &owner, &id, "complete", Some(true)).unwrap().operation_id, complete.operation_id);
    assert!(outbox::prepare_action(&temp.db(), &owner, &id, "delete", None).is_err());
    assert!(tasks::rename(&temp.db(), &owner, &id, "Changed", "Cloud task").is_err());
    assert!(outbox::acknowledge_action(&temp.db(), &owner, &complete.operation_id, &id, 2).is_err());
    outbox::begin_action(&temp.db(), &owner, &complete.operation_id).unwrap();
    assert!(outbox::acknowledge_action(&temp.db(), &task_owner("project-a", '2'), &complete.operation_id, &id, 2).is_err());
    outbox::acknowledge_action(&temp.db(), &owner, &complete.operation_id, &id, 2).unwrap();
    assert!(outbox::pending_actions(&temp.db(), &owner).unwrap().is_empty());
    outbox::acknowledge_action(&temp.db(), &owner, &complete.operation_id, &id, 2).unwrap();
    assert!(tasks::list(&temp.db(), &owner, 0).unwrap().items[0].completed);
    assert_eq!(outbox::statuses(&temp.db(), &owner, &[id.clone()]).unwrap()[0].revision, Some(2));

    let reopen = outbox::prepare_action(&temp.db(), &owner, &id, "complete", Some(false)).unwrap();
    assert_eq!(reopen.expected_revision, 2);
    outbox::begin_action(&temp.db(), &owner, &reopen.operation_id).unwrap();
    outbox::acknowledge_action(&temp.db(), &owner, &reopen.operation_id, &id, 3).unwrap();
    assert!(!tasks::list(&temp.db(), &owner, 0).unwrap().items[0].completed);

    let deletion = outbox::prepare_action(&temp.db(), &owner, &id, "delete", None).unwrap();
    assert_eq!(deletion.expected_revision, 3);
    assert_eq!(outbox::statuses(&temp.db(), &owner, &[id.clone()]).unwrap()[0].phase, "pendingDelete");
    assert_eq!(outbox::begin_action(&temp.db(), &owner, &deletion.operation_id).unwrap().operation_id, deletion.operation_id);
    outbox::acknowledge_action(&temp.db(), &owner, &deletion.operation_id, &id, 4).unwrap();
    assert!(tasks::list(&temp.db(), &owner, 0).unwrap().items.is_empty());
    assert_eq!(outbox::count(&temp.db(), &owner).unwrap(), 0);
}

#[test]
fn sent_task_rename_keeps_one_durable_operation_and_revision_chain() {
    let temp = TestDirectory::new();
    let owner = task_owner("project-a", '1');
    let id = "c".repeat(32);
    tasks::create(&temp.db(), &owner, &id, "Before").unwrap();
    assert_eq!(outbox::statuses(&temp.db(), &owner, &[id.clone()]).unwrap()[0].phase, "pendingCreate");
    let create = outbox::pending(&temp.db(), &owner, 0).unwrap().remove(0);
    outbox::begin_delivery(&temp.db(), &owner, create.sequence).unwrap();
    outbox::acknowledge(&temp.db(), &owner, &create.operation_id, &id, 1, "applied").unwrap();
    let sent = outbox::statuses(&temp.db(), &owner, &[id.clone()]).unwrap();
    assert_eq!(sent[0].phase, "sent"); assert_eq!(sent[0].revision, Some(1));

    tasks::rename(&temp.db(), &owner, &id, "After", "Before").unwrap();
    let rename = outbox::pending(&temp.db(), &owner, 0).unwrap().remove(0);
    assert_eq!(rename.kind, "rename"); assert_eq!(rename.expected_revision, 1);
    assert_eq!(rename.title, "After");
    assert_eq!(outbox::statuses(&temp.db(), &owner, &[id.clone()]).unwrap()[0].phase, "pendingRename");
    assert_eq!(tasks::rename(&temp.db(), &owner, &id, "Too soon", "After"), Err(tasks::TaskError::Conflict));
    assert_eq!(tasks::set_completed(&temp.db(), &owner, &id, true), Err(tasks::TaskError::Conflict));
    assert_eq!(tasks::delete(&temp.db(), &owner, &id, "After"), Err(tasks::TaskError::Conflict));
    let frozen = outbox::begin_delivery(&temp.db(), &owner, rename.sequence).unwrap();
    assert_eq!(frozen.operation_id, rename.operation_id);
    assert_eq!(outbox::begin_delivery(&temp.db(), &owner, rename.sequence).unwrap().operation_id, rename.operation_id);
    assert!(outbox::acknowledge(&temp.db(), &owner, &rename.operation_id, &id, 1, "applied").is_err());
    outbox::acknowledge(&temp.db(), &owner, &rename.operation_id, &id, 2, "applied").unwrap();
    outbox::acknowledge(&temp.db(), &owner, &rename.operation_id, &id, 2, "replayed").unwrap();
    assert!(outbox::acknowledge(&temp.db(), &owner, &rename.operation_id, &id, 3, "applied").is_err());
    assert_eq!(outbox::statuses(&temp.db(), &owner, &[id.clone()]).unwrap()[0].revision, Some(2));
    assert_eq!(outbox::statuses(&temp.db(), &task_owner("other", '1'), &[id.clone()]).unwrap()[0].phase, "localOnly");
    tasks::rename(&temp.db(), &owner, &id, "Again", "After").unwrap();
    assert_eq!(outbox::pending(&temp.db(), &owner, 0).unwrap()[0].expected_revision, 2);
}

#[test]
fn delivery_intent_survives_restart_and_receipts_are_scoped() {
    let temp = TestDirectory::new();
    let owner = task_owner("project-a", '1');
    let id = "a".repeat(32);
    tasks::create(&temp.db(), &owner, &id, "Frozen").unwrap();
    let seq = outbox::pending(&temp.db(), &owner, 0).unwrap()[0].sequence;
    assert!(outbox::acknowledge(&temp.db(), &owner, &id, &id, 1, "applied").is_err());
    assert!(outbox::begin_delivery(&temp.db(), &task_owner("project-a", '2'), seq).is_err());
    let first = outbox::begin_delivery(&temp.db(), &owner, seq).unwrap();
    open_storage(&temp.db()).unwrap();
    let retry = outbox::begin_delivery(&temp.db(), &owner, seq).unwrap();
    assert_eq!(first.operation_id, retry.operation_id);
    assert_eq!(first.title, retry.title);
    assert!(tasks::rename(&temp.db(), &owner, &id, "Changed", "Frozen").is_err());
    assert!(tasks::delete(&temp.db(), &owner, &id, "Frozen").is_err());
    assert!(tasks::set_completed(&temp.db(), &owner, &id, true).is_err());
    assert!(outbox::acknowledge(&temp.db(), &owner, &id, &"b".repeat(32), 1, "applied").is_err());
    assert!(outbox::acknowledge(&temp.db(), &owner, &id, &id, 2, "applied").is_err());
    assert!(outbox::acknowledge(&temp.db(), &task_owner("other", '1'), &id, &id, 1, "applied").is_err());
    assert_eq!(outbox::count(&temp.db(), &owner).unwrap(), 1);
    outbox::acknowledge(&temp.db(), &owner, &id, &id, 1, "replayed").unwrap();
    outbox::acknowledge(&temp.db(), &owner, &id, &id, 1, "replayed").unwrap();
    assert_eq!(outbox::count(&temp.db(), &owner).unwrap(), 0);
    assert!(outbox::begin_delivery(&temp.db(), &owner, seq).is_err());
    assert_eq!(tasks::list(&temp.db(), &owner, 0).unwrap().items[0].title, "Frozen");
}

#[test]
fn completed_local_task_queues_cloud_completion_after_create_receipt() {
    let temp = TestDirectory::new();
    let owner = task_owner("project-a", '1');
    let id = "b".repeat(32);
    tasks::create(&temp.db(), &owner, &id, "Done locally").unwrap();
    let seq = outbox::pending(&temp.db(), &owner, 0).unwrap()[0].sequence;
    tasks::set_completed(&temp.db(), &owner, &id, true).unwrap();
    assert_eq!(outbox::pending(&temp.db(), &owner, 0).unwrap()[0].sequence, seq);
    let create = outbox::begin_delivery(&temp.db(), &owner, seq).unwrap();
    assert!(tasks::set_completed(&temp.db(), &owner, &id, false).is_err());
    outbox::acknowledge(&temp.db(), &owner, &create.operation_id, &id, 1, "applied").unwrap();
    let queued = outbox::pending_actions(&temp.db(), &owner).unwrap();
    assert_eq!(queued.len(), 1);
    assert_eq!(queued[0].expected_revision, 1);
    assert_eq!(queued[0].completed, Some(true));
    outbox::acknowledge(&temp.db(), &owner, &create.operation_id, &id, 1, "replayed").unwrap();
    assert_eq!(outbox::pending_actions(&temp.db(), &owner).unwrap().len(), 1);
    outbox::begin_action(&temp.db(), &owner, &queued[0].operation_id).unwrap();
    outbox::acknowledge_action(&temp.db(), &owner, &queued[0].operation_id, &id, 2).unwrap();
    assert!(tasks::list(&temp.db(), &owner, 0).unwrap().items[0].completed);
}

#[test]
fn outgoing_queue_includes_completed_task_before_later_work() {
    let temp = TestDirectory::new();
    let owner = task_owner("project-a", '1');
    let blocked = "a".repeat(32); let ready = "b".repeat(32);
    tasks::create(&temp.db(), &owner, &blocked, "Already done locally").unwrap();
    tasks::set_completed(&temp.db(), &owner, &blocked, true).unwrap();
    tasks::create(&temp.db(), &owner, &ready, "Ready").unwrap();
    let queue = outbox::pending(&temp.db(), &owner, 0).unwrap();
    assert_eq!(queue.len(), 2);
    assert_eq!(queue[0].task_id, blocked);
    assert_eq!(queue[1].task_id, ready);
    assert_eq!(outbox::count(&temp.db(), &owner).unwrap(), 2);
    assert!(outbox::pending(&temp.db(), &task_owner("project-a", '2'), 0).unwrap().is_empty());
}

#[test]
fn unsent_rename_replaces_operation_and_delete_cancels_it() {
    let temp = TestDirectory::new();
    let owner = task_owner("project-a", '1');
    let id = "a".repeat(32);
    tasks::create(&temp.db(), &owner, &id, "Before").unwrap();
    tasks::rename(&temp.db(), &owner, &id, "After", "Before").unwrap();
    let queue = outbox::pending(&temp.db(), &owner, 0).unwrap();
    assert_eq!(queue.len(), 1);
    assert_ne!(queue[0].operation_id, id);
    assert_eq!(queue[0].title, "After");
    tasks::rename(&temp.db(), &owner, &id, "After", "Before").unwrap();
    assert_eq!(outbox::pending(&temp.db(), &owner, 0).unwrap()[0].operation_id, queue[0].operation_id);
    assert_eq!(outbox::count(&temp.db(), &task_owner("other", '1')).unwrap(), 0);
    tasks::delete(&temp.db(), &owner, &id, "After").unwrap();
    assert_eq!(outbox::count(&temp.db(), &owner).unwrap(), 0);
}

#[test]
fn failed_queue_replacement_rolls_back_title_and_original_operation() {
    let temp = TestDirectory::new();
    let owner = task_owner("project-a", '1');
    let id = "a".repeat(32);
    tasks::create(&temp.db(), &owner, &id, "Before").unwrap();
    let (db, _) = connect(&temp.db()).unwrap();
    db.execute("CREATE TRIGGER fail_replace BEFORE INSERT ON task_outbox BEGIN SELECT RAISE(ABORT,'test'); END;").unwrap();
    assert!(tasks::rename(&temp.db(), &owner, &id, "After", "Before").is_err());
    assert_eq!(tasks::list(&temp.db(), &owner, 0).unwrap().items[0].title, "Before");
    assert_eq!(outbox::pending(&temp.db(), &owner, 0).unwrap()[0].operation_id, id);
}

#[test]
fn create_and_outbox_are_atomic_and_retries_keep_one_operation() {
    let temp = TestDirectory::new();
    let owner = task_owner("project-a", '1');
    let id = "a".repeat(32);
    tasks::create(&temp.db(), &owner, &id, "Original").unwrap();
    tasks::create(&temp.db(), &owner, &id, "Original").unwrap();
    let pending = outbox::pending(&temp.db(), &owner, 0).unwrap();
    assert_eq!(pending.len(), 1);
    assert_eq!(pending[0].operation_id, id);
    assert_eq!(pending[0].title, "Original");
    assert!(outbox::pending(&temp.db(), &task_owner("other", '1'), 0).unwrap().is_empty());
    assert!(outbox::pending(&temp.db(), &task_owner("project-a", '2'), 0).unwrap().is_empty());
    assert!(outbox::pending(&temp.db(), &owner, pending[0].sequence).unwrap().is_empty());
    let (db, _) = connect(&temp.db()).unwrap();
    db.execute("CREATE TRIGGER fail_enqueue BEFORE INSERT ON task_outbox BEGIN SELECT RAISE(ABORT,'injected failure'); END;").unwrap();
    assert!(tasks::create(&temp.db(), &owner, &"b".repeat(32), "Must roll back").is_err());
    assert_eq!(tasks::list(&temp.db(), &owner, 0).unwrap().items.len(), 1);
    assert_eq!(outbox::pending(&temp.db(), &owner, 0).unwrap().len(), 1);
}

#[test]
fn outbox_payload_persists_and_cannot_be_replaced_on_retry() {
    let temp = TestDirectory::new();
    let (db, _) = connect(&temp.db()).unwrap();
    let insert = "INSERT INTO task_outbox(project_ref,user_id,operation_id,task_id,kind,expected_revision,title) VALUES('project-a','11111111-1111-4111-8111-111111111111','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb','create',0,'Test')";
    db.execute(insert).unwrap();
    assert!(db.execute(insert).is_err());
    assert!(db.execute("UPDATE task_outbox SET title='Changed'").is_err());
    assert!(db.execute("UPDATE task_outbox SET operation_id='cccccccccccccccccccccccccccccccc'").is_err());
    drop(db);
    let (db, _) = connect(&temp.db()).unwrap();
    assert_eq!(db.scalar("SELECT operation_id FROM task_outbox").unwrap(), "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
    assert_eq!(db.scalar("SELECT count(*) FROM task_outbox WHERE project_ref='other-project'").unwrap(), "0");
    assert_eq!(db.scalar("SELECT title FROM task_outbox").unwrap(), "Test");
    {
        let _transaction = Transaction::begin(&db).unwrap();
        db.execute("UPDATE task_outbox SET state='acknowledged'").unwrap();
    }
    assert_eq!(db.scalar("SELECT state FROM task_outbox").unwrap(), "pending");
}

#[test]
fn outbox_upgrade_preserves_v2_tasks() {
    let temp = TestDirectory::new();
    let db = old_database(&temp.db());
    db.execute(TASK_MIGRATION).unwrap();
    let checksum = format!("{:x}", Sha256::digest(TASK_MIGRATION.replace("\r\n", "\n").as_bytes()));
    db.execute(&format!("INSERT INTO schema_migrations(version,name,checksum) VALUES(2,'local_tasks','{checksum}'); PRAGMA user_version=2;")).unwrap();
    db.execute("INSERT INTO tasks(id,project_ref,user_id,title) VALUES('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','project-a','11111111-1111-4111-8111-111111111111','Keep me')").unwrap();
    drop(db);
    let (db, status) = connect(&temp.db()).unwrap();
    assert_eq!(status.schema_version, 30);
    assert_eq!(db.scalar("SELECT title FROM tasks").unwrap(), "Keep me");
    assert_eq!(db.scalar("SELECT count(*) FROM task_outbox").unwrap(), "0");
}

fn old_database(path: &Path) -> Connection {
    fs::create_dir_all(path.parent().unwrap()).unwrap();
    let db = Connection::open(path).unwrap();
    db.execute(MIGRATION).unwrap();
    let checksum = format!("{:x}", Sha256::digest(MIGRATION.replace("\r\n", "\n").as_bytes()));
    db.execute(&format!("INSERT INTO schema_migrations(version,name,checksum) VALUES(1,'local_foundation','{checksum}'); PRAGMA user_version=1; PRAGMA application_id={APPLICATION_ID};")).unwrap();
    db
}

#[test]
fn upgrades_v1_without_changing_identity_and_failed_v2_rolls_back() {
    let temp = TestDirectory::new();
    let db = old_database(&temp.db());
    let id = db.scalar("SELECT storage_id FROM local_metadata").unwrap();
    let failing = format!("{TASK_MIGRATION}\nINSERT INTO missing VALUES(1);");
    assert_eq!(migrate_with_tasks(&db, MIGRATION, &failing), Err(StorageError::MigrationFailed));
    assert_eq!(db.scalar("PRAGMA user_version").unwrap(), "1");
    assert_eq!(db.scalar("SELECT count(*) FROM schema_migrations").unwrap(), "1");
    assert_eq!(db.scalar("SELECT count(*) FROM sqlite_master WHERE name='tasks'").unwrap(), "0");
    drop(db);
    let status = open_storage(&temp.db()).unwrap();
    assert_eq!(status.storage_id, id);
    assert_eq!(status.schema_version, 30);
}

fn task_owner(project: &str, user: char) -> tasks::TaskOwner {
    tasks::TaskOwner { project_ref: project.into(), user_id: format!("{user}1111111-1111-4111-8111-111111111111") }
}

#[test]
fn tasks_persist_unicode_and_sql_text_without_executing_it() {
    let temp = TestDirectory::new();
    let owner = task_owner("project-a", '1');
    let title = "  Çalışma '); DROP TABLE tasks; -- 🗓️  ";
    let task = tasks::create(&temp.db(), &owner, &"a".repeat(32), title).unwrap();
    assert_eq!(task.title, title.trim());
    assert_eq!(tasks::list(&temp.db(), &owner, 0).unwrap().items, vec![task]);
    let done = tasks::set_completed(&temp.db(), &owner, &"a".repeat(32), true).unwrap();
    assert!(done.completed);
    assert_eq!(tasks::set_completed(&temp.db(), &owner, &done.id, true).unwrap(), done);
    assert!(!tasks::set_completed(&temp.db(), &owner, &done.id, false).unwrap().completed);
}

#[test]
fn task_owner_scope_and_idempotent_create_prevent_cross_account_mutation() {
    let temp = TestDirectory::new();
    let owner = task_owner("project-a", '1');
    let id = "a".repeat(32);
    let first = tasks::create(&temp.db(), &owner, &id, "Plan yap").unwrap();
    assert_eq!(tasks::create(&temp.db(), &owner, &id, "Plan yap").unwrap(), first);
    assert_eq!(tasks::create(&temp.db(), &owner, &id, "Farklı"), Err(tasks::TaskError::Conflict));
    for other in [task_owner("project-b", '1'), task_owner("project-a", '2')] {
        assert!(tasks::list(&temp.db(), &other, 0).unwrap().items.is_empty());
        assert_eq!(tasks::set_completed(&temp.db(), &other, &id, true), Err(tasks::TaskError::NotFound));
        assert_eq!(tasks::create(&temp.db(), &other, &id, "Plan yap"), Err(tasks::TaskError::Conflict));
    }
    assert_eq!(tasks::list(&temp.db(), &owner, 0).unwrap().items, vec![first]);
}

#[test]
fn invalid_task_input_is_rejected_before_creating_a_database() {
    let temp = TestDirectory::new();
    let owner = task_owner("project-a", '1');
    for title in [" ".into(), "a".repeat(201), "bad\0title".into(), "two\nlines".into()] {
        assert_eq!(tasks::create(&temp.db(), &owner, &"a".repeat(32), &title), Err(tasks::TaskError::InvalidInput));
    }
    assert_eq!(tasks::create(&temp.db(), &owner, "invalid", "Title"), Err(tasks::TaskError::InvalidInput));
    assert!(tasks::list(&temp.db(), &task_owner("../project", '1'), 0).is_err());
    assert!(!temp.db().exists());
}

#[test]
fn task_pages_have_stable_order_and_no_duplicates() {
    let temp = TestDirectory::new();
    let owner = task_owner("project-a", '1');
    for i in 1..104 { tasks::create(&temp.db(), &owner, &format!("{i:032x}"), "Test task").unwrap(); }
    let queued = outbox::pending(&temp.db(), &owner, 0).unwrap();
    assert_eq!(queued.len(), 100);
    let remainder = outbox::pending(&temp.db(), &owner, queued.last().unwrap().sequence).unwrap();
    assert_eq!(remainder.len(), 3);
    assert!(remainder[0].sequence > queued.last().unwrap().sequence);
    let first = tasks::list(&temp.db(), &owner, 0).unwrap();
    let second = tasks::list(&temp.db(), &owner, 100).unwrap();
    assert_eq!(first.items.len(), 100); assert!(first.has_more);
    assert_eq!(second.items.len(), 3); assert!(!second.has_more);
    assert!(second.items.iter().all(|task| !first.items.iter().any(|other| other.id == task.id)));
}

#[test]
fn rename_preserves_completion_identity_and_is_safe_to_retry() {
    let temp = TestDirectory::new(); let owner = task_owner("project-a", '1'); let id = "b".repeat(32);
    let original = tasks::create(&temp.db(), &owner, &id, "Eski başlık").unwrap();
    tasks::set_completed(&temp.db(), &owner, &id, true).unwrap();
    let renamed = tasks::rename(&temp.db(), &owner, &id, "  Yeni 'başlık' 📝  ", &original.title).unwrap();
    assert_eq!(renamed.title, "Yeni 'başlık' 📝"); assert!(renamed.completed);
    assert_eq!(renamed.id, original.id); assert_eq!(renamed.created_at, original.created_at);
    assert_eq!(tasks::rename(&temp.db(), &owner, &id, &renamed.title, &original.title).unwrap(), renamed);
    assert_eq!(tasks::list(&temp.db(), &owner, 0).unwrap().items, vec![renamed]);
}

#[test]
fn stale_titles_block_rename_and_delete_without_changing_the_record() {
    let temp = TestDirectory::new(); let owner = task_owner("project-a", '1'); let id = "b".repeat(32);
    tasks::create(&temp.db(), &owner, &id, "İlk").unwrap();
    let current = tasks::rename(&temp.db(), &owner, &id, "Başka pencereden", "İlk").unwrap();
    assert_eq!(tasks::rename(&temp.db(), &owner, &id, "Eski taslak", "İlk"), Err(tasks::TaskError::Conflict));
    assert_eq!(tasks::delete(&temp.db(), &owner, &id, "İlk"), Err(tasks::TaskError::Conflict));
    assert_eq!(tasks::list(&temp.db(), &owner, 0).unwrap().items, vec![current]);
}

#[test]
fn deleting_is_persistent_idempotent_and_owner_scoped() {
    let temp = TestDirectory::new(); let owner = task_owner("project-a", '1'); let id = "c".repeat(32);
    let task = tasks::create(&temp.db(), &owner, &id, "Silinecek görev").unwrap();
    for other in [task_owner("project-b", '1'), task_owner("project-a", '2')] {
        assert_eq!(tasks::rename(&temp.db(), &other, &id, "Yeni", &task.title), Err(tasks::TaskError::NotFound));
        tasks::delete(&temp.db(), &other, &id, &task.title).unwrap();
        assert_eq!(tasks::list(&temp.db(), &owner, 0).unwrap().items.as_slice(), std::slice::from_ref(&task));
    }
    tasks::delete(&temp.db(), &owner, &id, &task.title).unwrap();
    tasks::delete(&temp.db(), &owner, &id, &task.title).unwrap();
    assert!(tasks::list(&temp.db(), &owner, 0).unwrap().items.is_empty());
    assert_eq!(tasks::rename(&temp.db(), &owner, &id, "Yeni", &task.title), Err(tasks::TaskError::NotFound));
}

#[test]
fn invalid_edit_and_delete_do_not_touch_existing_tasks() {
    let temp = TestDirectory::new(); let owner = task_owner("project-a", '1'); let id = "d".repeat(32);
    let task = tasks::create(&temp.db(), &owner, &id, "Koru").unwrap();
    for title in [" ".into(), "x".repeat(201), "bad\0value".into()] {
        assert_eq!(tasks::rename(&temp.db(), &owner, &id, &title, &task.title), Err(tasks::TaskError::InvalidInput));
    }
    assert_eq!(tasks::delete(&temp.db(), &owner, "invalid-id", &task.title), Err(tasks::TaskError::InvalidInput));
    assert_eq!(tasks::list(&temp.db(), &owner, 0).unwrap().items, vec![task]);
}
struct TestDirectory(PathBuf);
impl TestDirectory {
    fn new() -> Self {
        let root = std::env::temp_dir().join(format!("personal-os-sqlite-{}-{}-{}", std::process::id(),
            std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos(),
            SEQUENCE.fetch_add(1, Ordering::Relaxed)));
        fs::create_dir(&root).unwrap(); // Never adopt an existing directory.
        Self(root)
    }
    fn db(&self) -> PathBuf { self.0.join("Türkçe alan").join("personal-os.sqlite3") }
}
impl Drop for TestDirectory {
    fn drop(&mut self) { fs::remove_dir_all(&self.0).unwrap(); }
}

#[test]
fn first_open_creates_real_sqlite_and_foundation_and_tasks_tables() {
    let temp = TestDirectory::new();
    let status = open_storage(&temp.db()).unwrap();
    assert_eq!(status.schema_version, 30);
    assert_ne!(&fs::read(temp.db()).unwrap()[..16], b"SQLite format 3\0");
    let db = Connection::open(&temp.db()).unwrap();
    assert!(!db.scalar("PRAGMA cipher_version").unwrap().is_empty());
    assert_eq!(db.scalar("SELECT group_concat(name, ',') FROM (SELECT name FROM sqlite_master WHERE type='table' ORDER BY name)").unwrap(), "assistant_permissions,assistant_receipts,assistant_threads,automation_messages,automation_rules,automation_runs,automation_settings,cadence_generated,cadence_records,cadence_settings,calendar_events,cloud_bindings,desktop_preferences,desktop_scan,directory_items,file_chunks,file_jobs,file_records,finance_budgets,finance_entries,finance_plans,goals,local_metadata,money_details,money_history,money_records,note_details,note_history,notification_deliveries,notification_state,outbox_delivery,planning_details,recovery_guard,schema_migrations,sqlite_sequence,task_action_outbox,task_attributes,task_outbox,tasks,time_entries,tracking_records,work_details,work_history,workspace_entries");
    assert_eq!(db.scalar("PRAGMA journal_mode").unwrap(), "wal");
}

#[test]
fn closing_and_reopening_preserves_identity_and_applies_migration_once() {
    let temp = TestDirectory::new();
    let first = open_storage(&temp.db()).unwrap();
    let second = open_storage(&temp.db()).unwrap();
    assert_eq!(first, second);
    let db = Connection::open(&temp.db()).unwrap();
    assert_eq!(db.scalar("SELECT count(*) FROM schema_migrations").unwrap(), VERSION.to_string());
}

#[test]
fn failed_migration_rolls_back_ddl_data_journal_and_version() {
    let temp = TestDirectory::new();
    fs::create_dir_all(temp.db().parent().unwrap()).unwrap();
    let db = Connection::open(&temp.db()).unwrap();
    let failing = format!("{MIGRATION}\nINSERT INTO missing_table VALUES (1);");
    assert_eq!(migrate(&db, &failing), Err(StorageError::MigrationFailed));
    assert_eq!(db.scalar("SELECT count(*) FROM sqlite_master WHERE type='table'").unwrap(), "0");
    assert_eq!(db.scalar("PRAGMA user_version").unwrap(), "0");
    assert_eq!(db.scalar("PRAGMA application_id").unwrap(), "0");
    drop(db);
    assert!(open_storage(&temp.db()).is_ok());
}

#[test]
fn newer_schema_is_rejected_without_resetting_existing_data() {
    let temp = TestDirectory::new();
    let original = open_storage(&temp.db()).unwrap();
    let db = Connection::open(&temp.db()).unwrap();
    db.execute(&format!("PRAGMA user_version={}",VERSION+1)).unwrap();
    assert_eq!(open_storage(&temp.db()), Err(StorageError::NewerSchema));
    assert_eq!(db.scalar("PRAGMA user_version").unwrap(), (VERSION+1).to_string());
    assert_eq!(db.scalar("SELECT storage_id FROM local_metadata").unwrap(), original.storage_id);
}

#[test]
fn foreign_database_is_not_adopted_or_overwritten() {
    let temp = TestDirectory::new();
    fs::create_dir_all(temp.db().parent().unwrap()).unwrap();
    let db = Connection::open(&temp.db()).unwrap();
    db.execute("CREATE TABLE unrelated (value TEXT); INSERT INTO unrelated VALUES ('keep');").unwrap();
    assert_eq!(open_storage(&temp.db()), Err(StorageError::InvalidSchema));
    assert_eq!(db.scalar("SELECT value FROM unrelated").unwrap(), "keep");
    assert_eq!(db.scalar("PRAGMA user_version").unwrap(), "0");
}

#[test]
fn corrupt_database_is_reported_and_original_bytes_are_preserved() {
    let temp = TestDirectory::new();
    fs::create_dir_all(temp.db().parent().unwrap()).unwrap();
    let bytes = b"This is not SQLite; do not replace this file.";
    fs::write(temp.db(), bytes).unwrap();
    assert_eq!(open_storage(&temp.db()), Err(StorageError::Corrupt));
    assert_eq!(fs::read(temp.db()).unwrap(), bytes);
}

#[test]
fn edited_migration_journal_is_rejected() {
    let temp = TestDirectory::new();
    open_storage(&temp.db()).unwrap();
    let db = Connection::open(&temp.db()).unwrap();
    db.execute("UPDATE schema_migrations SET checksum='changed'").unwrap();
    assert_eq!(open_storage(&temp.db()), Err(StorageError::InvalidSchema));
    assert_eq!(db.scalar("SELECT checksum FROM schema_migrations").unwrap(), "changed");
}

#[test]
fn sql_line_endings_do_not_change_the_migration_identity() {
    let temp = TestDirectory::new();
    let original = open_storage(&temp.db()).unwrap();
    let db = Connection::open(&temp.db()).unwrap();
    assert_eq!(migrate(&db, &MIGRATION.replace('\n', "\r\n")).unwrap(), original);
}

#[test]
fn busy_database_returns_a_bounded_error_then_recovers() {
    let temp = TestDirectory::new();
    let original = open_storage(&temp.db()).unwrap();
    let db = Connection::open(&temp.db()).unwrap();
    let lock = Transaction::begin(&db).unwrap();
    assert_eq!(open_storage(&temp.db()), Err(StorageError::Busy));
    drop(lock);
    assert_eq!(open_storage(&temp.db()).unwrap(), original);
}

#[test]
fn invalid_parent_path_is_reported_without_overwriting_it() {
    let temp = TestDirectory::new();
    let file = temp.0.join("occupied");
    fs::write(&file, b"keep").unwrap();
    assert_eq!(open_storage(&file.join("personal-os.sqlite3")), Err(StorageError::Unavailable));
    assert_eq!(fs::read(file).unwrap(), b"keep");
}

#[test]
fn simultaneous_first_opens_share_one_migration_and_identity() {
    let temp = TestDirectory::new();
    let barrier = std::sync::Arc::new(std::sync::Barrier::new(2));
    let handles: Vec<_> = (0..2).map(|_| {
        let path = temp.db();
        let barrier = barrier.clone();
        std::thread::spawn(move || { barrier.wait(); open_storage(&path).unwrap() })
    }).collect();
    let statuses: Vec<_> = handles.into_iter().map(|handle| handle.join().unwrap()).collect();
    assert_eq!(statuses[0], statuses[1]);
}

#[test]
fn persists_across_separate_process_restarts() {
    const CHILD_PATH: &str = "PERSONAL_OS_STORAGE_PROCESS_TEST";
    if let Some(path) = std::env::var_os(CHILD_PATH) {
        let status = open_storage(&PathBuf::from(path)).unwrap();
        println!("PERSISTED_STORAGE_ID={}", status.storage_id);
        return;
    }
    let temp = TestDirectory::new();
    let run = || {
        let output = std::process::Command::new(std::env::current_exe().unwrap())
            .args(["--exact", "storage::tests::persists_across_separate_process_restarts", "--nocapture"])
            .env(CHILD_PATH, temp.db()).output().unwrap();
        assert!(output.status.success(), "{}", String::from_utf8_lossy(&output.stderr));
        String::from_utf8(output.stdout).unwrap().lines()
            .find_map(|line| line.strip_prefix("PERSISTED_STORAGE_ID=")).unwrap().to_owned()
    };
    let first = run();
    assert_eq!(first.len(), 32);
    assert_eq!(first, run());
}

#[test]
fn project_task_query_filters_before_pagination_and_keeps_owner_scope() {
 let temp=TestDirectory::new();let owner=task_owner("project-a",'1');let other=task_owner("project-a",'2');
 let project="a".repeat(32);let task="b".repeat(32);let loose="c".repeat(32);
 workspace::create(&temp.db(),&owner,&project,"project","Project","","active",false).unwrap();
 tasks::create(&temp.db(),&owner,&task,"Assigned").unwrap();
 tasks::create(&temp.db(),&owner,&loose,"Loose").unwrap();
 tasks::set_planning(&temp.db(),&owner,&task,Some(&project),None,0).unwrap();
 let page=tasks::list_for_project(&temp.db(),&owner,0,Some(&project)).unwrap();
 assert_eq!(page.items.len(),1);assert_eq!(page.items[0].id,task);
 assert!(tasks::list_for_project(&temp.db(),&owner,1,Some(&project)).unwrap().items.is_empty());
 assert_eq!(tasks::list_for_project(&temp.db(),&owner,0,Some("none")).unwrap().items[0].id,loose);
 assert!(tasks::list_for_project(&temp.db(),&other,0,Some(&project)).unwrap().items.is_empty());
 assert!(tasks::list_for_project(&temp.db(),&owner,0,Some("invalid")).is_err());
}

#[test]
fn task_filters_search_turkish_titles_and_filter_dates() {
 let temp=TestDirectory::new();let owner=task_owner("project-a",'1');let task="d".repeat(32);
 tasks::create(&temp.db(),&owner,&task,"İSTANBUL işi").unwrap();
 tasks::set_planning(&temp.db(),&owner,&task,None,Some("2026-11-17"),3).unwrap();
 let mut f=tasks::TaskFilters{query:"istanbul".into(),status:"open".into(),date:"today".into(),priority:"critical".into(),sort:"due".into(),today:"2026-11-17".into(),week:"2026-11-24".into()};
 assert_eq!(tasks::list_filtered(&temp.db(),&owner,0,None,Some(&f)).unwrap().items.len(),1);
 assert!(tasks::list_filtered(&temp.db(),&owner,1,None,Some(&f)).unwrap().items.is_empty());
 f.date="overdue".into();assert!(tasks::list_filtered(&temp.db(),&owner,0,None,Some(&f)).unwrap().items.is_empty());
 f.date="all".into();f.status="done".into();assert!(tasks::list_filtered(&temp.db(),&owner,0,None,Some(&f)).unwrap().items.is_empty());
 tasks::create_planned(&temp.db(),&owner,&"a".repeat(32),"Low",Some("2026-11-24"),1).unwrap();
 tasks::create_planned(&temp.db(),&owner,&"b".repeat(32),"High",Some("2026-11-25"),2).unwrap();
 tasks::create(&temp.db(),&owner,&"c".repeat(32),"Normal").unwrap();
 f.query.clear();f.status="all".into();f.date="range".into();f.priority="all".into();f.sort="latestDue".into();
 let filtered=|filters:&tasks::TaskFilters| tasks::list_filtered(&temp.db(),&owner,0,None,Some(filters)).unwrap()
     .items.into_iter().map(|t|t.priority).collect::<Vec<_>>();
 assert_eq!(filtered(&f),vec![1,3]);
 f.week="2026-11-16".into();assert!(tasks::list_filtered(&temp.db(),&owner,0,None,Some(&f)).is_err());
 f.date="all".into();f.sort="priority".into();assert_eq!(filtered(&f),vec![3,2,0,1]);
 for (key,priority) in [("normal",0),("low",1),("highOnly",2),("critical",3)] {
     f.priority=key.into();assert_eq!(filtered(&f),vec![priority]);
 }

}

#[test]
fn finance_page_search_and_owner_scope(){
 let temp=TestDirectory::new();let owner=task_owner("project-a",'1');let other=task_owner("project-a",'2');
 finance::create(&temp.db(),&owner,&"e".repeat(32),"expense","İŞ","Market",1234,"2026-11-17").unwrap();
 assert_eq!(finance::page(&temp.db(),&owner,"2026-11","iş","expense",0).unwrap().items.len(),1);
 assert!(finance::page(&temp.db(),&owner,"2026-11","iş","expense",1).unwrap().items.is_empty());
 assert!(finance::page(&temp.db(),&owner,"2026-11","","income",0).unwrap().items.is_empty());
 assert!(finance::page(&temp.db(),&other,"2026-11","","all",0).unwrap().items.is_empty());
 assert!(finance::page(&temp.db(),&owner,"2026-10","","all",0).unwrap().items.is_empty());
}

#[test]
fn workspace_filter_sort_and_page(){
 let temp=TestDirectory::new();let owner=task_owner("project-a",'1');
 workspace::create(&temp.db(),&owner,&"a".repeat(32),"note","Zeta","","active",true).unwrap();
 workspace::create(&temp.db(),&owner,&"b".repeat(32),"note","Alpha","","active",false).unwrap();
 let pinned=workspace::list_filtered(&temp.db(),&owner,"note","",0,"pinned","title").unwrap();assert_eq!(pinned.items.len(),1);assert_eq!(pinned.items[0].title,"Zeta");
 assert_eq!(workspace::list_filtered(&temp.db(),&owner,"note","",0,"all","title").unwrap().items[0].title,"Alpha");
 assert!(workspace::list_filtered(&temp.db(),&owner,"note","",1,"pinned","title").unwrap().items.is_empty());
 assert!(workspace::list_filtered(&temp.db(),&owner,"note","",0,"done","title").is_err());
}

#[test]
fn global_search_planned_capture_and_private_conversations(){
 let temp=TestDirectory::new();let path=temp.db();let owner=task_owner("project-a",'1');let id="b".repeat(32);
 assert!(tasks::create_planned(&path,&owner,&id,"Rapor",Some("2026-02-30"),2).is_err());
 assert_eq!(outbox::count(&path,&owner).unwrap(),0);
 let task=tasks::create_planned(&path,&owner,&id,"Rapor",Some("2026-12-18"),2).unwrap();
 assert_eq!(task.priority,2);assert_eq!(task.due_date.as_deref(),Some("2026-12-18"));
 assert!(tasks::create_planned(&path,&owner,&id,"Rapor",Some("2026-12-19"),2).is_err());
 assert_eq!(outbox::count(&path,&owner).unwrap(),1);
 let chat=assistant::update(&path,&owner,&"d".repeat(32),"","İstanbul",false).unwrap();
 assert_eq!(search::search(&path,&owner,"istanbul","assistant",0).unwrap().total,1);
 assert_eq!(search::search(&path,&task_owner("project-a",'2'),"istanbul","all",0).unwrap().total,0);
 assistant::update(&path,&owner,&"d".repeat(32),chat["digest"].as_str().unwrap(),"İstanbul",true).unwrap();
 assert_eq!(search::search(&path,&owner,"istanbul","all",0).unwrap().total,0);
}

#[test]
fn global_search_covers_sources_and_account_scope(){
 let temp=TestDirectory::new();let owner=task_owner("project-a",'1');let other=task_owner("project-a",'2');
 tasks::create(&temp.db(),&owner,&"a".repeat(32),"İSTANBUL").unwrap();
 workspace::create(&temp.db(),&owner,&"b".repeat(32),"note","Not","İstanbul planı","active",false).unwrap();
 finance::create(&temp.db(),&owner,&"c".repeat(32),"expense","Ulaşım","İstanbul",100,"2026-11-17").unwrap();
 let results=search::search(&temp.db(),&owner,"istanbul","all",0).unwrap();assert_eq!(results.total,3);assert_eq!(results.items[0].kind,"task");
 assert_eq!(search::search(&temp.db(),&owner,"istanbul","finance",0).unwrap().total,1);
 assert_eq!(search::search(&temp.db(),&owner,"istanbul  ulasim","all",0).unwrap().items[0].kind,"finance");
 assert_eq!(search::search(&temp.db(),&owner,"plani not","all",0).unwrap().total,1);
 assert_eq!(search::search(&temp.db(),&owner,"planı ulaşım","all",0).unwrap().total,0);
 assert!(search::search(&temp.db(),&other,"istanbul","all",0).unwrap().items.is_empty());
 assert!(search::search(&temp.db(),&owner,"istanbul","all",3).unwrap().items.is_empty());
 assert!(search::search(&temp.db(),&owner,"istanbul","invalid",0).is_err());
}

#[test]
fn direct_entry_lookup_checks_owner_and_kind(){
 let temp=TestDirectory::new();let owner=task_owner("project-a",'1');let other=task_owner("project-a",'2');let id="f".repeat(32);
 workspace::create(&temp.db(),&owner,&id,"note","Direct","Body","active",true).unwrap();
 assert_eq!(workspace::get_entry(&temp.db(),&owner,"note",&id).unwrap().title,"Direct");
 assert_eq!(workspace::get_entry(&temp.db(),&other,"note",&id),Err(tasks::TaskError::NotFound));
 assert_eq!(workspace::get_entry(&temp.db(),&owner,"project",&id),Err(tasks::TaskError::NotFound));
 assert_eq!(workspace::get_entry(&temp.db(),&owner,"note","invalid"),Err(tasks::TaskError::InvalidInput));
}

#[test]
fn target_lookup_keeps_goals_and_events_account_scoped(){
 let temp=TestDirectory::new();let owner=task_owner("project-a",'1');let other=task_owner("project-a",'2');let id="a".repeat(32);
 goals::create(&temp.db(),&owner,&id,"Goal","","active",None,0).unwrap();
 calendar::create(&temp.db(),&owner,&id,"Event","","2026-11-17",None,None).unwrap();
 assert_eq!(goals::get_record(&temp.db(),&owner,&id).unwrap().title,"Goal");
 assert_eq!(calendar::get_record(&temp.db(),&owner,&id).unwrap().title,"Event");
 assert!(goals::get_record(&temp.db(),&other,&id).is_err());
 assert!(calendar::get_record(&temp.db(),&other,&id).is_err());
 assert!(calendar::get_record(&temp.db(),&owner,"invalid").is_err());
}

#[test]
fn goals_page_filters_orders_and_keeps_account_scope(){
 let temp=TestDirectory::new();let owner=task_owner("project-a",'1');let other=task_owner("project-a",'2');
 goals::create(&temp.db(),&owner,&"a".repeat(32),"Second","İSTANBUL","active",None,20).unwrap();
 goals::create(&temp.db(),&owner,&"b".repeat(32),"First","İSTANBUL","done",None,100).unwrap();
 let page=goals::page(&temp.db(),&owner,"istanbul","all","progress",0).unwrap();assert_eq!(page.total,2);assert_eq!(page.items[0].title,"First");
 assert_eq!(goals::page(&temp.db(),&owner,"istanbul","active","date",0).unwrap().total,1);
 assert_eq!(goals::page(&temp.db(),&owner,"istanbul","all","progress",1).unwrap().items[0].title,"Second");
 assert_eq!(goals::page(&temp.db(),&other,"istanbul","all","progress",0).unwrap().total,0);
}

#[test]
fn goal_summary_counts_beyond_list_limit_and_scopes_accounts(){
 let temp=TestDirectory::new();let owner=task_owner("project-a",'1');let other=task_owner("project-a",'2');
 for i in 1..=205 {goals::create(&temp.db(),&owner,&format!("{i:032x}"),"Goal","","active",Some("2026-11-16"),40).unwrap();}
 goals::create(&temp.db(),&owner,&"f".repeat(32),"Done","","done",Some("2026-11-16"),100).unwrap();
 goals::create(&temp.db(),&owner,&"e".repeat(32),"Paused","","paused",Some("2026-11-16"),80).unwrap();
 goals::create(&temp.db(),&owner,&"d".repeat(32),"Today","","active",Some("2026-11-17"),40).unwrap();
 let result=goals::summary(&temp.db(),&owner,"2026-11-17").unwrap();
 assert_eq!(result.total,208);assert_eq!(result.active,206);assert_eq!(result.done,1);assert_eq!(result.paused,1);assert_eq!(result.overdue,205);assert_eq!(result.average_progress,40);assert_eq!(result.upcoming.len(),5);
 assert_eq!(goals::summary(&temp.db(),&other,"2026-11-17").unwrap().total,0);
 assert!(goals::summary(&temp.db(),&owner,"2026-02-30").is_err());
}

#[test]
fn workspace_summary_counts_all_records_and_date_boundaries(){
 let temp=TestDirectory::new();let owner=task_owner("project-a",'1');let other=task_owner("project-a",'2');
 let(db,_)=connect(&temp.db()).unwrap();let tx=Transaction::begin(&db).unwrap();
 for i in 1..=1005 {db.query("INSERT INTO tasks(id,project_ref,user_id,title,completed) VALUES(?1,?2,?3,'Task',0)",&[&format!("{i:032x}"),&owner.project_ref,&owner.user_id]).unwrap();}
 for i in 1..=105 {db.query("INSERT INTO workspace_entries(id,project_ref,user_id,kind,title,body,state,pinned) VALUES(?1,?2,?3,'project','Project','','active',0)",&[&format!("{i:032x}"),&owner.project_ref,&owner.user_id]).unwrap();}
 db.query("UPDATE tasks SET completed=1 WHERE id=?1",&[&format!("{:032x}",1)]).unwrap();
 tx.commit().unwrap();
 tasks::set_planning(&temp.db(),&owner,&format!("{:032x}",2),None,Some("2020-01-01"),0).unwrap();
 tasks::set_planning(&temp.db(),&owner,&format!("{:032x}",3),None,Some("2026-11-17"),0).unwrap();
 tasks::set_planning(&temp.db(),&owner,&format!("{:032x}",4),None,Some("2026-11-24"),0).unwrap();
 calendar::create(&temp.db(),&owner,&"f".repeat(32),"Today","","2026-11-17",None,None).unwrap();
 let result=tasks::summary(&temp.db(),&owner,"2026-11-17","2026-11-24").unwrap();
 assert_eq!((result.week_total,result.week_completed),(1,0));
 tasks::set_planning(&temp.db(),&owner,&format!("{:032x}",1),None,Some("2026-11-16"),0).unwrap();
 let sunday=tasks::summary(&temp.db(),&owner,"2026-11-22","2026-11-29").unwrap();
 assert_eq!((sunday.week_total,sunday.week_completed),(2,1));
 assert_eq!(sunday.week_days,[[1,1],[1,0],[0,0],[0,0],[0,0],[0,0],[0,0]]);
 assert_eq!(result.total,1005);assert_eq!(result.completed,1);assert_eq!(result.overdue,1);assert_eq!(result.today,1);assert_eq!(result.upcoming,2);assert_eq!(result.unscheduled,1001);assert_eq!(result.active_projects,105);assert_eq!(result.today_events,1);
 assert_eq!(tasks::summary(&temp.db(),&other,"2026-11-17","2026-11-24").unwrap().total,0);
 assert_eq!(tasks::summary(&temp.db(),&other,"2026-11-17","2026-11-24").unwrap().active_projects,0);
 assert!(tasks::summary(&temp.db(),&owner,"2026-02-30","2026-11-24").is_err());
 assert!(tasks::summary(&temp.db(),&owner,"2026-11-24","2026-11-17").is_err());
}

#[test]
fn daily_workflow_lookup_and_overlap_boundaries(){
 let temp=TestDirectory::new();let owner=task_owner("project-a",'1');let other=task_owner("project-a",'2');let id="a".repeat(32);
 tasks::create(&temp.db(),&owner,&id,"Direct task").unwrap();
 tasks::set_planning(&temp.db(),&owner,&id,None,Some("2026-11-18"),2).unwrap();
 let task=tasks::get_record(&temp.db(),&owner,&id).unwrap();assert_eq!(task.priority,2);assert_eq!(task.due_date.as_deref(),Some("2026-11-18"));
 assert_eq!(tasks::get_record(&temp.db(),&other,&id),Err(tasks::TaskError::NotFound));
 assert_eq!(tasks::get_record(&temp.db(),&owner,"invalid"),Err(tasks::TaskError::InvalidInput));
 calendar::create(&temp.db(),&owner,&id,"Meeting","","2026-11-18",Some("10:00"),Some("11:00")).unwrap();
 assert_eq!(calendar::overlaps(&temp.db(),&owner,"","2026-11-18","10:30","11:30").unwrap(),1);
 assert_eq!(calendar::overlaps(&temp.db(),&owner,"","2026-11-18","09:00","12:00").unwrap(),1);
 assert_eq!(calendar::overlaps(&temp.db(),&owner,"","2026-11-18","11:00","12:00").unwrap(),0);
 assert_eq!(calendar::overlaps(&temp.db(),&owner,&id,"2026-11-18","10:00","11:00").unwrap(),0);
 assert_eq!(calendar::overlaps(&temp.db(),&other,"","2026-11-18","10:00","11:00").unwrap(),0);
 assert!(calendar::overlaps(&temp.db(),&owner,"","2026-11-18","11:00","10:00").is_err());
}

#[test]
fn finance_edit_scope_conflict_retry_and_month_totals(){
 let temp=TestDirectory::new();let owner=task_owner("project-a",'1');let other=task_owner("project-a",'2');let id="a".repeat(32);
 let old=finance::create(&temp.db(),&owner,&id,"expense","Original","Food",1500,"2026-11-18").unwrap();
 assert_eq!(finance::get_record(&temp.db(),&other,&id),Err(tasks::TaskError::NotFound));
 let saved=finance::save(&temp.db(),&owner,&old,"expense","Updated","Travel",2500,"2026-12-01").unwrap();
 assert_eq!(finance::save(&temp.db(),&owner,&old,"expense","Updated","Travel",2500,"2026-12-01").unwrap(),saved);
 assert_eq!(finance::save(&temp.db(),&owner,&old,"income","Stale","Food",1000,"2026-11-18"),Err(tasks::TaskError::Conflict));
 assert!(finance::totals(&temp.db(),&owner,"2026-11").unwrap().is_empty());
 assert_eq!(finance::totals(&temp.db(),&owner,"2026-12").unwrap()[0].amount_cents,2500);
 assert_eq!(finance::categories(&temp.db(),&owner).unwrap(),vec!["Travel"]);
 assert!(finance::categories(&temp.db(),&other).unwrap().is_empty());
 assert!(finance::save(&temp.db(),&owner,&saved,"expense","Bad","Travel",0,"2026-12-01").is_err());
 assert_eq!(finance::get_record(&temp.db(),&owner,&id).unwrap(),saved);
}

#[test]
fn reminder_page_covers_limits_states_dates_and_accounts(){
 let temp=TestDirectory::new();let owner=task_owner("project-a",'1');let other=task_owner("project-a",'2');
 for i in 1..=205{goals::create(&temp.db(),&owner,&format!("{i:032x}"),"İSTANBUL","","active",Some("2020-01-01"),0).unwrap();}
 let first=format!("{:032x}",1);let second=format!("{:032x}",2);
 notifications::set(&temp.db(),&owner,"goal",&first,"2020-01-01",true,None).unwrap();
 notifications::set(&temp.db(),&owner,"goal",&second,"2020-01-01",false,Some("2026-11-25")).unwrap();
 let page=notifications::page(&temp.db(),&owner,"2026-11-18","2026-12-18","istanbul","goal","new",0).unwrap();
 assert_eq!(page.total,203);assert_eq!(page.unread,203);assert_eq!(page.items.len(),50);assert!(page.has_more);
 assert_eq!(notifications::page(&temp.db(),&owner,"2026-11-18","2026-12-18","","all","all",200).unwrap().items.len(),5);
 assert_eq!(notifications::page(&temp.db(),&owner,"2026-11-18","2026-12-18","","all","snoozed",0).unwrap().total,1);
 assert_eq!(notifications::page(&temp.db(),&owner,"2026-11-25","2026-12-18","","all","new",0).unwrap().total,204);
 assert_eq!(notifications::page(&temp.db(),&other,"2026-11-18","2026-12-18","","all","all",0).unwrap().total,0);
 assert_eq!(notifications::page(&temp.db(),&owner,"2026-11-18","2026-12-18","","task","all",0).unwrap().total,0);
}

#[test]
fn recovery_roundtrip_preserves_modules_other_accounts_and_pauses_delivery() {
 let temp=TestDirectory::new();let owner=task_owner("project-a",'1');let other=task_owner("project-a",'2');
 let task_id="a".repeat(32);let project_id="b".repeat(32);
 workspace::create(&temp.db(),&owner,&project_id,"project","Project","","active",false).unwrap();
 workspace::create(&temp.db(),&owner,&"c".repeat(32),"note","Private note","SECRET_BACKUP_SENTINEL","active",true).unwrap();
 tasks::create(&temp.db(),&owner,&task_id,"Task").unwrap();
 tasks::set_planning(&temp.db(),&owner,&task_id,Some(&project_id),Some("2026-11-18"),2).unwrap();
 let queued=outbox::pending_for_task(&temp.db(),&owner,&task_id).unwrap().unwrap();
 outbox::begin_delivery(&temp.db(),&owner,queued.sequence).unwrap();
 outbox::acknowledge(&temp.db(),&owner,&queued.operation_id,&task_id,1,"applied").unwrap();
 tasks::create(&temp.db(),&other,&"d".repeat(32),"Other account").unwrap();
 goals::create(&temp.db(),&owner,&"e".repeat(32),"Goal","","active",None,20).unwrap();
 finance::create(&temp.db(),&owner,&"f".repeat(32),"expense","Food","Market",1234,"2026-11-18").unwrap();
 finance::set_budget(&temp.db(),&owner,"2026-11","Market",9999).unwrap();
 calendar::create(&temp.db(),&owner,&"1".repeat(32),"Event","","2026-11-18",None,None).unwrap();
 notifications::set(&temp.db(),&owner,"task",&task_id,"2026-11-18",true,None).unwrap();
 let saved=backup::create(&temp.db(),&owner).unwrap();
 let listing=backup::list(&temp.db(),&owner).unwrap();assert_eq!(listing.items.len(),1);
 let bytes=fs::read(PathBuf::from(&listing.directory).join(format!("{}.metisbackup",saved.id))).unwrap();
 assert!(!bytes.windows(22).any(|b|b==b"SECRET_BACKUP_SENTINEL"));
 assert!(backup::preview(&temp.db(),&other,&saved.id).is_err());
 finance::delete(&temp.db(),&owner,&"f".repeat(32)).unwrap();
 let preview=backup::preview(&temp.db(),&owner,&saved.id).unwrap();
 let restored=backup::restore(&temp.db(),&owner,&saved.id,&preview.current_digest,&preview.backup_digest).unwrap();
 assert!(restored.paused);assert!(backup::list(&temp.db(),&owner).unwrap().paused);
 assert_eq!(finance::get_record(&temp.db(),&owner,&"f".repeat(32)).unwrap().amount_cents,1234);
 assert_eq!(tasks::get_record(&temp.db(),&owner,&task_id).unwrap().project_id.as_deref(),Some(project_id.as_str()));
 assert_eq!(tasks::get_record(&temp.db(),&other,&"d".repeat(32)).unwrap().title,"Other account");
 assert_eq!(finance::budgets(&temp.db(),&owner,"2026-11").unwrap()[0].spent_cents,1234);
 assert_eq!(notifications::list(&temp.db(),&owner).unwrap().len(),1);
 let(db,_)=connect(&temp.db()).unwrap();
 assert_eq!(outbox::latest_revision(&db,&owner,&task_id).unwrap(),Some(1));
 assert_eq!(backup::ensure_send_allowed(&db,&owner),Err(tasks::TaskError::RecoveryRequired));
 assert!(backup::ensure_send_allowed(&db,&other).is_ok());
 assert_eq!(outbox::acknowledge(&temp.db(),&owner,&queued.operation_id,&task_id,1,"replayed"),Err(tasks::TaskError::RecoveryRequired));
 // The automatic safety snapshot is independently readable and retains the pre-restore state.
 let safety=backup::preview(&temp.db(),&owner,&restored.safety_backup.id).unwrap();
 assert_eq!(safety.backup.counts.iter().find(|v|v.name=="finance_entries").unwrap().count,0);
}
#[test]
fn recovery_rejects_stale_preview_inflight_and_corrupt_file() {
 let temp=TestDirectory::new();let owner=task_owner("project-a",'1');let id="a".repeat(32);
 tasks::create(&temp.db(),&owner,&id,"First").unwrap();let saved=backup::create(&temp.db(),&owner).unwrap();
 let preview=backup::preview(&temp.db(),&owner,&saved.id).unwrap();
 tasks::create(&temp.db(),&owner,&"b".repeat(32),"Later").unwrap();
 assert!(backup::restore(&temp.db(),&owner,&saved.id,&preview.current_digest,&preview.backup_digest).is_err());
 assert_eq!(tasks::list(&temp.db(),&owner,0).unwrap().items.len(),2);
 let pending=outbox::pending_for_task(&temp.db(),&owner,&id).unwrap().unwrap();
 outbox::begin_delivery(&temp.db(),&owner,pending.sequence).unwrap();
 let preview=backup::preview(&temp.db(),&owner,&saved.id).unwrap();
 assert!(backup::restore(&temp.db(),&owner,&saved.id,&preview.current_digest,&preview.backup_digest).is_err());
 let listing=backup::list(&temp.db(),&owner).unwrap();
 let file=PathBuf::from(listing.directory).join(format!("{}.metisbackup",saved.id));fs::write(file,b"corrupt").unwrap();
 assert!(backup::preview(&temp.db(),&owner,&saved.id).is_err());
 assert_eq!(tasks::list(&temp.db(),&owner,0).unwrap().items.len(),2);
 assert_eq!(backup::list(&temp.db(),&owner).unwrap().unreadable,1);
 assert!(backup::preview(&temp.db(),&owner,"../bad").is_err());
}

#[test]
fn recovery_failed_insert_rolls_back_all_account_changes(){
 let temp=TestDirectory::new();let owner=task_owner("project-a",'1');let other=task_owner("project-a",'2');let id="a".repeat(32);
 tasks::create(&temp.db(),&owner,&id,"Old").unwrap();let saved=backup::create(&temp.db(),&owner).unwrap();
 tasks::delete(&temp.db(),&owner,&id,"Old").unwrap();
 tasks::create(&temp.db(),&other,&id,"Other owner").unwrap();
 tasks::create(&temp.db(),&owner,&"b".repeat(32),"Current").unwrap();
 let preview=backup::preview(&temp.db(),&owner,&saved.id).unwrap();
 assert!(backup::restore(&temp.db(),&owner,&saved.id,&preview.current_digest,&preview.backup_digest).is_err());
 assert_eq!(tasks::get_record(&temp.db(),&other,&id).unwrap().title,"Other owner");
 assert_eq!(tasks::get_record(&temp.db(),&owner,&"b".repeat(32)).unwrap().title,"Current");
 assert!(!backup::list(&temp.db(),&owner).unwrap().paused);
}

#[test]
fn offline_completion_persists_and_can_be_undone_before_delivery() {
    let temp = TestDirectory::new();
    let owner = task_owner("project-a", '1');
    let id = "f".repeat(32);
    tasks::create(&temp.db(), &owner, &id, "Offline").unwrap();
    let seq = outbox::pending(&temp.db(), &owner, 0).unwrap()[0].sequence;
    outbox::begin_delivery(&temp.db(), &owner, seq).unwrap();
    outbox::acknowledge(&temp.db(), &owner, &id, &id, 1, "applied").unwrap();
    assert!(tasks::set_completed(&temp.db(), &owner, &id, true).unwrap().completed);
    open_storage(&temp.db()).unwrap();
    assert!(tasks::list(&temp.db(), &owner, 0).unwrap().items[0].completed);
    assert_eq!(outbox::pending_actions(&temp.db(), &owner).unwrap().len(), 1);
    tasks::set_completed(&temp.db(), &owner, &id, false).unwrap();
    assert!(outbox::pending_actions(&temp.db(), &owner).unwrap().is_empty());
    tasks::set_completed(&temp.db(), &owner, &id, true).unwrap();
    let action = outbox::pending_actions(&temp.db(), &owner).unwrap().remove(0);
    assert_eq!(action.expected_revision, 1);
    outbox::begin_action(&temp.db(), &owner, &action.operation_id).unwrap();
    assert!(tasks::set_completed(&temp.db(), &owner, &id, false).is_err());
    outbox::acknowledge_action(&temp.db(), &owner, &action.operation_id, &id, 2).unwrap();
    assert!(outbox::pending_actions(&temp.db(), &owner).unwrap().is_empty());
}

#[test]
fn task_undo_checks_saved_version_inside_transaction() {
    let temp = TestDirectory::new();
    let owner = task_owner("project-a", '1');
    let id = "b".repeat(32);
    tasks::create(&temp.db(), &owner, &id, "Test").unwrap();
    let done = tasks::set_completed(&temp.db(), &owner, &id, true).unwrap();
    assert!(matches!(tasks::set_completed_checked(&temp.db(), &owner, &id, false, Some("older")), Err(tasks::TaskError::Conflict)));
    assert!(tasks::list(&temp.db(), &owner, 0).unwrap().items[0].completed);
    assert!(!tasks::set_completed_checked(&temp.db(), &owner, &id, false, Some(&done.updated_at)).unwrap().completed);
}


#[test]
fn b2_global_search_range_typos_and_pinned_notes() {
    let temp=TestDirectory::new();
    let owner=task_owner("project-a",'1');
    let path=temp.db();
    let id="a".repeat(32);
    workspace::create(&path,&owner,&id,"note","İstanbul","Gezi","active",true).unwrap();
    for query in ["istnabul","istanbl","istanbbul","istanbul"] {
        assert_eq!(search::search(&path,&owner,query,"all",0).unwrap().total,1);
    }
    assert_eq!(search::search(&path,&owner,"istanxy","all",0).unwrap().total,0);
    finance::create(&path,&owner,&"c".repeat(32),"expense","Ulaşım","Gezi",100,"2026-11-17").unwrap();
    let range=search::Filters{from:"2026-11-17".into(),to:"2026-11-17".into(),..Default::default()};
    assert_eq!(search::filtered(&path,&owner,"","finance",0,range).unwrap().total,1);
    let catalog=||search::filtered(&path,&owner,"","all",0,search::Filters{library:true,..Default::default()}).unwrap();
    let mut labels=search::Filters::default();
    labels.labels.insert(format!("finance:{}","c".repeat(32)),vec!["Bütçe".into()]);
    assert_eq!(search::filtered(&path,&owner,"butce","all",0,labels).unwrap().total,1);
    assert!(catalog().items.iter().any(|i|i.pinned && i.kind=="note"));

    for life in ["archived","trashed","active"] {
        let record=notes::get(&path,&owner,&id).unwrap();
        let mut payload=record["payload"].clone();
        payload["library"]=serde_json::json!({"tags":["Gezi"],"collection":"Tatil","lifecycle":life});
        notes::save(&path,&owner,&id,record["digest"].as_str().unwrap(),&payload).unwrap();
        let item=catalog().items.into_iter().find(|r|r.kind=="note").unwrap();
        assert_eq!(item.lifecycle,life);
        assert_eq!(item.collection,"Tatil");
        assert_eq!(item.tags,["Gezi"]);
        assert_eq!(search::search(&path,&owner,"istanbul","note",0).unwrap().total,usize::from(life=="active"));
    }
    assert!(search::filtered(&path,&owner,"","all",0,search::Filters{to:"2026-02-30".into(),..Default::default()}).is_err());
}

#[test]
fn i1_warm_open_and_large_search_preserve_validation_and_order() {
    let temp=TestDirectory::new();
    let path=temp.db();
    let owner=task_owner("project-a",'1');
    let status=open_storage(&path).unwrap();
    let (db,_)=connect(&path).unwrap();
    db.query("WITH RECURSIVE ids(n) AS (VALUES(1) UNION ALL SELECT n+1 FROM ids WHERE n<1200)
        INSERT INTO tasks(id,project_ref,user_id,title)
        SELECT printf('%032x',n),?1,?2,'example '||n FROM ids",&[&owner.project_ref,&owner.user_id]).unwrap();
    let now=std::time::Instant::now();
    for _ in 0..5 {assert_eq!(open_storage(&path).unwrap(),status)}
    let full=now.elapsed();
    let now=std::time::Instant::now();
    for _ in 0..5 {assert_eq!(connect(&path).unwrap().1,status)}
    eprintln!("5 opens: full {:?}, warm {:?}",full,now.elapsed());
    workspace::create(&path,&owner,&"d".repeat(32),"note","preview","full body","active",true).unwrap();
    let preview=workspace::page(&path,&owner,"note","",0,"pinned","updated",true).unwrap();
    assert_eq!(preview.items[0].body,"");
    assert_eq!(workspace::list(&path,&owner,"note","",0).unwrap().items[0].body,"full body");
    let page=search::search(&path,&owner,"example","task",50).unwrap();
    assert_eq!(page.total,1200);
    assert_eq!(page.items.len(),50);
    assert_eq!(page.items[0].id,format!("{:032x}",51));
    db.execute("UPDATE schema_migrations SET checksum='changed' WHERE version=7").unwrap();
    assert!(matches!(connect(&path),Err(StorageError::InvalidSchema)));
}
