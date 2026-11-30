using System.Text.Json;
using System.Text.Json.Nodes;
using PersonalOS.Api.Modules.Workspace;
internal static class CadenceContractChecks {
 public static void Run(){
 var p=JsonNode.Parse("""{"title":"Read","details":"","mode":"habit","startDate":"2026-01-01","timeZone":"Europe/Istanbul","recurrence":{"frequency":"daily","interval":1,"weekdays":[],"until":null,"count":null},"steps":[],"target":20,"unit":"pages","goalId":null,"projectId":null,"paused":false}""")!;
 void Check(bool expected){if(DomainPayload.Valid("practice",JsonSerializer.SerializeToElement(p))!=expected)throw new Exception("Cadence API contract failed");}
 Check(true);p["mode"]=null;Check(false);p["mode"]="routine";Check(false);p["target"]=1;p["steps"]=JsonNode.Parse("""[{"id":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","title":"First"}]""");Check(true);
 p["recurrence"]!["interval"]=0;Check(false);p["recurrence"]!["interval"]=1;p["timeZone"]="floating";Check(false);
 var log=JsonNode.Parse("""{"title":"Read","ruleId":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","day":"2026-01-05","stepId":"habit","value":1,"target":20}""")!;
 if(!DomainPayload.Valid("checkin",JsonSerializer.SerializeToElement(log)))throw new Exception("Log rejected");
 log["day"]="2026-02-30";if(DomainPayload.Valid("checkin",JsonSerializer.SerializeToElement(log)))throw new Exception("Bad date accepted");
 Console.WriteLine("PASS cadence API contracts: modes, routine steps, targets, recurrence and daily logs");
 }
}
