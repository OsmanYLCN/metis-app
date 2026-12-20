fn main() {
    println!("cargo:rustc-check-cfg=cfg(metis_embedded_api)");
    println!("cargo:rerun-if-env-changed=METIS_API_BINARY");
    if let Some(binary) = std::env::var_os("METIS_API_BINARY") {
        println!("cargo:rustc-cfg=metis_embedded_api");
        println!("cargo:rerun-if-changed={}", std::path::Path::new(&binary).display());
    }
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&["device_lock","linked_calendar","assistant_device","tracking_data","assistant_list","assistant_get","assistant_update","assistant_context","assistant_begin","assistant_finish","assistant_share","assistant_action","desktop_session","desktop_status","desktop_config","desktop_pause","desktop_retry","desktop_test","desktop_exit","automations_list","automations_save","automations_run","automations_settings","automations_messages","automations_read","files_list","directory_items","file_extract","file_drop","open_bookmark","time_entries","files_queue","files_get","files_save","files_import","files_export","files_chunk","files_ack","files_verify","notes_get","notes_save","notes_list","notes_import","notes_export","finance_plan","money_cards","money_get","money_save","money_page","cadence_get","cadence_list","cadence_save","cadence_check","cadence_generate","cadence_auto","events_commit","events_occurrences","goal_plan_get","goal_plan_save",
            "work_create_child","work_get","work_save","work_catalog","portable_export","portable_inspect","portable_activate", "merge_receive","merge_run","merge_conflicts","merge_resolve","task_reject", "sync_status","sync_enable","sync_pending","sync_scan","recovery_begin","recovery_preview","recovery_apply","recovery_finish", "outbound_removed", "outbound_delete", "outbound_reject", "outbound_discard", "outbound_list", "outbound_prepare", "outbound_ack", "inbox_apply", "inbox_status", "inbox_stage", "inbox_compare", "local_storage_status", "session_vault_read", "session_vault_write", "session_vault_clear",
            "tasks_list", "tasks_create", "tasks_set_completed", "tasks_rename", "tasks_delete", "tasks_set_planning", "tasks_scheduled",
            "outbox_count", "outbox_statuses", "outbox_pending", "outbox_pending_for_task", "outbox_begin", "outbox_acknowledge",
            "task_actions_pending", "task_action_prepare", "task_action_begin", "task_action_acknowledge",
            "workspace_search", "workspace_get", "workspace_list", "workspace_create", "workspace_save", "workspace_delete",
            "project_progress", "goals_get", "events_get", "delivery_status", "backup_protection","backup_create", "backup_list", "backup_preview", "backup_restore", "notifications_page", "finance_get", "finance_save", "finance_categories", "events_overlaps", "tasks_get", "workspace_summary", "goals_summary", "goals_page", "goals_list", "goals_create", "goals_save", "goals_delete",
            "finance_page", "finance_list", "finance_totals", "finance_create", "finance_delete",
            "events_list", "events_create", "events_save", "events_delete",
            "notifications_list", "notifications_set",
            "budgets_list", "budgets_set",
        ]),
    )).expect("Tauri permission manifest could not be built");
}
