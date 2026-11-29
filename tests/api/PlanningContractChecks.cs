using System.Text.Json;
using System.Text.Json.Nodes;
using PersonalOS.Api.Modules.Workspace;
internal static class PlanningContractChecks{
 public static void Run(){
  var p=JsonNode.Parse("""{"title":"Focus","details":"","eventDate":"2026-01-31","startTime":"09:00","endTime":"10:00","plan":{"timeZone":"Europe/Istanbul","recurrence":{"frequency":"monthly","interval":1,"weekdays":[],"until":null,"count":3},"exceptions":[],"taskId":null,"category":"block"}}""")!;
  void Check(bool expected){if(DomainPayload.Valid("event",JsonSerializer.SerializeToElement(p))!=expected)throw new Exception("Planning contract failed");}
  Check(true);p["plan"]!["recurrence"]!["interval"]=0;Check(false);p["plan"]!["recurrence"]!["interval"]=1;
  p["plan"]!["exceptions"]=JsonNode.Parse("""[{"date":"2026-03-31","cancelled":false,"movedDate":"2026-04-01","startTime":"09:00","endTime":"10:00"}]""");Check(true);
  p["plan"]!["exceptions"]![0]!["date"]="2026-02-28";Check(false);p["plan"]!["exceptions"]![0]!["date"]="2026-07-31";Check(false);
  p["plan"]!["exceptions"]=new JsonArray();p["plan"]!["timeZone"]="No/Such_Zone";Check(false);p["plan"]!["timeZone"]="UTC";p.AsObject().Remove("eventDate");Check(false);p["eventDate"]="2026-01-31";p.AsObject().Remove("plan");Check(true);
  var g=JsonNode.Parse("""{"title":"Goal","description":"","state":"active","targetDate":null,"progress":25,"plan":{"mode":"tasks","taskIds":["aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"],"projectId":null}}""")!;
  if(!DomainPayload.Valid("goal",JsonSerializer.SerializeToElement(g)))throw new Exception("Goal plan rejected");
  g["plan"]!["taskIds"]=new JsonArray();if(DomainPayload.Valid("goal",JsonSerializer.SerializeToElement(g)))throw new Exception("Empty source accepted");
  Console.WriteLine("PASS planning API contracts: typed recurrence, invalid dates/counts, zones, legacy payloads and goal sources");
 }
}
