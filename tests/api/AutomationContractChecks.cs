using System.Text.Json;
using System.Text.Json.Nodes;
using PersonalOS.Api.Modules.Workspace;
internal static class AutomationContractChecks{
 public static void Run(){
  var p=JsonNode.Parse("""{"title":"Daily","enabled":true,"trigger":"daily","at":"09:00","timeZone":"Europe/Istanbul","startDate":"2026-12-01","weekdays":[1,2,3,4,5],"projectId":null,"action":"task","actionTitle":"Plan {date}","body":"Details","lifecycle":"active"}""")!;
  bool Valid(JsonNode n)=>WorkspaceModule.Valid("automation",new WorkspaceOperation("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","create",0,JsonSerializer.SerializeToElement(n)));
  void Check(bool b){if(!b)throw new Exception("Automation API contract failed");}
  Check(Valid(p));
  foreach(var pair in new (string,object)[]{("enabled","true"),("at","25:00"),("weekdays",new[]{1,1}),("weekdays",Array.Empty<int>()),("trigger","taskDue"),("projectId",new string('0',32)),("startDate","2026-02-30"),("timeZone","Invalid/Zone"),("body",new string('x',3001))}){var n=p.DeepClone();n[pair.Item1]=JsonSerializer.SerializeToNode(pair.Item2);Check(!Valid(n));}
  var reminder=p.DeepClone();reminder["trigger"]="taskDue";reminder["action"]="notify";Check(Valid(reminder));
  foreach(var name in new[]{"goalDue","billDue","budget","projectProgress"}){
   var rule=reminder.DeepClone();rule["trigger"]=name;rule["threshold"]=5;rule["endDate"]="2099-01-01";
   if(name=="projectProgress")rule["projectId"]=new string('b',32);
   Check(Valid(rule));rule["threshold"]=101;Check(!Valid(rule));
  }
  var extra=p.DeepClone();extra["command"]="unexpected";Check(!Valid(extra));
  Console.WriteLine("PASS automations API: exact fields, schedule, action restriction, project reference and content limits");
 }
}
