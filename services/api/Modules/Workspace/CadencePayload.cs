using System.Globalization;
using System.Text.Json;
using System.Text.Json.Nodes;
namespace PersonalOS.Api.Modules.Workspace;
public static class CadencePayload{
 static bool Shape(JsonElement p,params string[] fields)=>p.ValueKind==JsonValueKind.Object&&p.EnumerateObject().Count()==fields.Length&&p.EnumerateObject().Select(v=>v.Name).Distinct().Count()==fields.Length&&fields.All(k=>p.TryGetProperty(k,out _));
 static string? S(JsonElement p,string k)=>p.GetProperty(k).ValueKind==JsonValueKind.String?p.GetProperty(k).GetString():null;
 static bool Id(string? s)=>s is {Length:32}&&Guid.TryParseExact(s,"N",out var id)&&id!=Guid.Empty&&id.ToString("N")==s;
 static bool Text(string? s,int max,bool multi=false)=>s is not null&&s.EnumerateRunes().Count()<=max&&(multi||s.Length>0&&s==s.Trim())&&!s.Any(c=>char.IsControl(c)&&!(multi&&new[]{(char)10,(char)13,(char)9}.Contains(c)));
 static bool NullId(JsonElement p,string k)=>p.GetProperty(k).ValueKind==JsonValueKind.Null||Id(S(p,k));
 static bool Num(JsonElement p,string k,int min,int max)=>p.GetProperty(k).TryGetInt32(out var n)&&n>=min&&n<=max;
 public static bool Valid(string kind,JsonElement p){
 try{
  if(p.GetRawText().Length>20000)return false;
  if(kind=="checkin")return Shape(p,"title","ruleId","day","stepId","value","target")&&Text(S(p,"title"),200)&&Id(S(p,"ruleId"))&&(S(p,"stepId")=="habit"||Id(S(p,"stepId")))&&Num(p,"value",0,S(p,"stepId")=="habit"?10000:1)&&Num(p,"target",1,S(p,"stepId")=="habit"?10000:30)&&S(p,"day") is {Length:10} date&&DateOnly.TryParseExact(date,"yyyy-MM-dd",CultureInfo.InvariantCulture,DateTimeStyles.None,out _);
  if(kind!="practice"||!Shape(p,"title","details","mode","startDate","timeZone","recurrence","steps","target","unit","goalId","projectId","paused")||!Text(S(p,"title"),200)||!Text(S(p,"details"),5000,true)||!Text(S(p,"unit"),40)||!NullId(p,"goalId")||!NullId(p,"projectId")||!Num(p,"target",1,10000)||p.GetProperty("paused").ValueKind is not (JsonValueKind.True or JsonValueKind.False))return false;
  var mode=S(p,"mode");if(mode is not ("habit" or "routine" or "task")||p.GetProperty("steps").ValueKind!=JsonValueKind.Array)return false;
  var steps=p.GetProperty("steps").EnumerateArray().ToArray();if(steps.Length>30||steps.Any(v=>!Shape(v,"id","title")||!Id(S(v,"id"))||!Text(S(v,"title"),200))||steps.Select(v=>S(v,"id")).Distinct().Count()!=steps.Length)return false;
  if(mode=="routine"&&(steps.Length==0||p.GetProperty("target").GetInt32()!=1)||mode!="routine"&&steps.Length!=0||mode=="task"&&p.GetProperty("target").GetInt32()!=1||mode!="task"&&p.GetProperty("projectId").ValueKind!=JsonValueKind.Null||S(p,"timeZone")=="floating")return false;
  var ep=new JsonObject{["timeZone"]=S(p,"timeZone"),["recurrence"]=JsonNode.Parse(p.GetProperty("recurrence").GetRawText()),["exceptions"]=new JsonArray(),["taskId"]=null,["category"]="event"};
  var record=new JsonObject{["eventDate"]=S(p,"startDate"),["startTime"]=null,["endTime"]=null};
  return CalendarGoalPlan.Valid("event",JsonSerializer.SerializeToElement(ep),JsonSerializer.SerializeToElement(record));
 }catch(Exception e)when(e is KeyNotFoundException or InvalidOperationException or ArgumentException or FormatException){return false;}
 }
}
