using System.Text.Json;
using System.Text.Json.Nodes;
using PersonalOS.Api.Modules.Workspace;
internal static class WorkContractChecks {
 public static void Run(){
  JsonObject Work()=>JsonNode.Parse("""{"description":"","stage":"todo","parentId":null,"dependencies":[],"labels":[],"fields":[],"milestones":[],"links":[],"lifecycle":"active","estimateMinutes":0}""")!.AsObject();
  void Check(bool c){if(!c)throw new Exception("Work contract check failed");}
  JsonElement E(JsonNode n)=>JsonSerializer.SerializeToElement(n);
  var w=Work();var p=new JsonObject{["projectId"]=null,["dueDate"]=null,["priority"]=0,["work"]=w};
  Check(DomainPayload.Planning(E(p)));w["stage"]=null;Check(!DomainPayload.Planning(E(p)));w["stage"]="doing";Check(DomainPayload.Planning(E(p)));
  w["dependencies"]=new JsonArray("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");Check(!DomainPayload.Planning(E(p)));
  w["dependencies"]=new JsonArray();w["fields"]=JsonNode.Parse("""[{"id":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","label":"Date","kind":"date","value":"2026-02-30"}]""");Check(!DomainPayload.Planning(E(p)));
  p.Remove("work");Check(DomainPayload.Planning(E(p)));
  var project=new JsonObject{["title"]="Project",["body"]="",["state"]="active",["pinned"]=false,["work"]=Work()};
  WorkspaceOperation Op()=>new("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","create",0,E(project));
  Check(WorkspaceModule.Valid("project",Op()));Check(!WorkspaceModule.Valid("note",Op()));
  project["work"]!["description"]=new string('x',31000);Check(!WorkspaceModule.Valid("project",Op()));
  Console.WriteLine("PASS work API contracts: old/new payloads, malformed values, dates, duplicate references and size limits");
 }
}
