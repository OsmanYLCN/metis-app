using System.Globalization;
using System.Text.Json;
namespace PersonalOS.Api.Modules.Workspace;
public static class CalendarGoalPlan {
 static bool Shape(JsonElement p,params string[] keys)=>p.ValueKind==JsonValueKind.Object&&p.EnumerateObject().Count()==keys.Length&&p.EnumerateObject().Select(v=>v.Name).Distinct().Count()==keys.Length&&keys.All(k=>p.TryGetProperty(k,out _));
 static string? S(JsonElement p,string k)=>p.GetProperty(k).ValueKind==JsonValueKind.String?p.GetProperty(k).GetString():null;
 static bool Null(JsonElement p,string k)=>p.GetProperty(k).ValueKind==JsonValueKind.Null;
 static bool Id(string? s)=>s is {Length:32}&&Guid.TryParseExact(s,"N",out var g)&&g!=Guid.Empty&&g.ToString("N")==s;
 static bool Integer(JsonElement p,string k,int min,int max)=>p.GetProperty(k).TryGetInt32(out var n)&&n>=min&&n<=max;
 static bool Day(string? s)=>s?.Length==10&&DateOnly.TryParseExact(s,"yyyy-MM-dd",CultureInfo.InvariantCulture,DateTimeStyles.None,out _);
 static DateOnly Date(string s)=>DateOnly.ParseExact(s,"yyyy-MM-dd",CultureInfo.InvariantCulture);
 static bool Clock(string? s)=>s?.Length==5&&TimeOnly.TryParseExact(s,"HH:mm",CultureInfo.InvariantCulture,DateTimeStyles.None,out _);
 static bool Times(JsonElement p)=>(Null(p,"startTime")||Clock(S(p,"startTime")))&&(Null(p,"endTime")||Clock(S(p,"endTime"))&&Clock(S(p,"startTime"))&&string.CompareOrdinal(S(p,"endTime"),S(p,"startTime"))>0);
 public static bool Valid(string kind,JsonElement p,JsonElement record){
  try{return Check(kind,p,record);}catch(Exception e)when(e is KeyNotFoundException or InvalidOperationException or ArgumentException or FormatException or OverflowException or TimeZoneNotFoundException or InvalidTimeZoneException){return false;}
 }
 static bool Check(string kind,JsonElement p,JsonElement record){
  if(p.GetRawText().Length>30000)return false;
  if(kind=="goal"){
   if(!Shape(p,"mode","taskIds","projectId")||p.GetProperty("taskIds").ValueKind!=JsonValueKind.Array)return false;
   var ids=p.GetProperty("taskIds").EnumerateArray().ToArray();if(ids.Length>100||ids.Any(i=>i.ValueKind!=JsonValueKind.String||!Id(i.GetString()))||ids.Select(i=>i.GetString()).Distinct().Count()!=ids.Length)return false;
   return S(p,"mode") switch{"manual"=>ids.Length==0&&Null(p,"projectId"),"tasks"=>ids.Length>0&&Null(p,"projectId"),"project"=>ids.Length==0&&Id(S(p,"projectId")),_=>false};
  }
  if(kind!="event"||!Shape(p,"timeZone","recurrence","exceptions","taskId","category")||S(p,"category") is not ("event" or "block" or "reminder")||!Null(p,"taskId")&&!Id(S(p,"taskId")))return false;
  var zone=S(p,"timeZone");if(zone is null||zone.Length>100||zone.Length==0)return false;
  if(zone!="floating"){if(zone!="UTC"&&!zone.Contains('/'))return false;TimeZoneInfo.FindSystemTimeZoneById(zone);}
  var r=p.GetProperty("recurrence");if(!Shape(r,"frequency","interval","weekdays","until","count")||!Integer(r,"interval",1,99)||S(r,"frequency") is not ("none" or "daily" or "weekly" or "monthly" or "yearly")||!Null(r,"count")&&!Integer(r,"count",1,2000)||!Null(r,"until")&&!Day(S(r,"until")))return false;
  if(!Day(S(record,"eventDate"))||!Times(record)||S(p,"category")=="block"&&(Null(record,"startTime")||Null(record,"endTime")))return false;
  if(S(p,"category")=="reminder"&&Null(record,"startTime"))return false;
  var start=Date(S(record,"eventDate")!);if(!Null(r,"until")&&Date(S(r,"until")!)<start)return false;
  if(r.GetProperty("weekdays").ValueKind!=JsonValueKind.Array)return false;
  var days=r.GetProperty("weekdays").EnumerateArray().Select(v=>v.GetInt32()).ToArray();if(days.Length>7||days.Any(d=>d<1||d>7)||days.Distinct().Count()!=days.Length||S(r,"frequency")!="weekly"&&days.Length>0)return false;
  var ex=p.GetProperty("exceptions");if(ex.ValueKind!=JsonValueKind.Array||ex.GetArrayLength()>250)return false;var seen=new HashSet<string>();
  foreach(var e in ex.EnumerateArray()){
   if(!Shape(e,"date","cancelled","movedDate","startTime","endTime")||e.GetProperty("cancelled").ValueKind is not (JsonValueKind.True or JsonValueKind.False)||!Day(S(e,"date"))||!Day(S(e,"movedDate"))||!seen.Add(S(e,"date")!)||!Times(e)||!Occurs(start,r,Date(S(e,"date")!),days))return false;
   if(S(p,"category")=="reminder"&&!e.GetProperty("cancelled").GetBoolean()&&Null(e,"startTime"))return false;
   if(S(p,"category")=="block"&&!e.GetProperty("cancelled").GetBoolean()&&(Null(e,"startTime")||Null(e,"endTime")))return false;
  }return true;
 }
 static bool Occurs(DateOnly start,JsonElement r,DateOnly d,int[] days){
  if(d<start||!Null(r,"until")&&d>Date(S(r,"until")!))return false;
  var step=r.GetProperty("interval").GetInt32();var limit=Null(r,"count")?int.MaxValue:r.GetProperty("count").GetInt32();int ordinal;
  switch(S(r,"frequency")){
   case "none":return d==start;
   case "daily":return (d.DayNumber-start.DayNumber)%step==0&&(d.DayNumber-start.DayNumber)/step+1<=limit;
   case "weekly":
    int W(DateOnly v)=>((int)v.DayOfWeek+6)%7+1;
    if(days.Length==0)days=[W(start)];var weeks=(d.DayNumber-(start.DayNumber-W(start)+1))/7;
    if(weeks%step!=0||!days.Contains(W(d)))return false;
    ordinal=weeks/step*days.Length-days.Count(v=>v<W(start))+days.Count(v=>v<=W(d));return ordinal<=limit;
   default:
    var months=(d.Year-start.Year)*12+d.Month-start.Month;if(S(r,"frequency")=="yearly")step*=12;
    if(months%step!=0||d.Day!=start.Day)return false;if(limit==int.MaxValue)return true;
    ordinal=0;for(var n=0;n<=months;n+=step){var month=new DateOnly(start.Year,start.Month,1).AddMonths(n);if(DateTime.DaysInMonth(month.Year,month.Month)>=start.Day)ordinal++;if(ordinal>limit)return false;}return true;
  }
 }
}
