const changes = new Set([
  'tasks_create','tasks_delete','tasks_rename','tasks_set_completed','tasks_set_planning',
  'workspace_create','workspace_save','workspace_delete','work_save','work_create_child',
  'notes_save','notes_import','goals_create','goals_save','goals_delete','goal_plan_save',
  'events_commit','events_create','events_save','events_delete','cadence_save','cadence_check','cadence_generate',
  'finance_create','finance_delete','money_save','budgets_set','files_import','file_drop','files_save',
  'automations_save','automations_run','assistant_finish','assistant_share','assistant_action','assistant_update',
  'merge_resolve','inbox_apply','outbound_discard'
]);
export const localCommit = 'metis-local-commit';

// Only successful native mutations wake the coordinator. No record contents leave the caller.
export async function invokeLocal(command:string,args?:Record<string,unknown>) {
  const value=await window.__TAURI__!.core.invoke(command,args);
  if(changes.has(command) && typeof window.dispatchEvent==='function') window.dispatchEvent(new Event(localCommit));
  return value;
}
