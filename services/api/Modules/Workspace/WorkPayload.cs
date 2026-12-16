using System.Globalization;
using System.Text.Json;
using System.Text.Json.Serialization;
namespace PersonalOS.Api.Modules.Workspace;

public static class WorkPayload
{
    private static readonly JsonSerializerOptions Options=new(JsonSerializerDefaults.Web){UnmappedMemberHandling=JsonUnmappedMemberHandling.Disallow};
    private sealed record Field(string Id,string Label,string Kind,string Value);
    private sealed record Milestone(string Id,string Title,string? DueDate,bool Completed);
    private sealed record Link(string Kind,string Id);
    private sealed record Work(string Description,string Stage,string? ParentId,string[] Dependencies,string[] Labels,Field[] Fields,Milestone[] Milestones,Link[] Links,string Lifecycle,int EstimateMinutes) { public JsonElement TaskPlan {get;init;} }
    private static bool Id(string? s)=>s is not null && Guid.TryParseExact(s,"N",out var g)&&g!=Guid.Empty&&g.ToString("N")==s;
    private static bool Text(string? s,int max,bool blank=false,bool multi=false)=>s is not null&&(blank||!string.IsNullOrWhiteSpace(s))&&s.EnumerateRunes().Count()<=max&&!s.Any(c=>char.IsControl(c)&&!(multi&&c is '\n' or '\r' or '\t'));
    private static bool Date(string s)=>DateOnly.TryParseExact(s,"yyyy-MM-dd",CultureInfo.InvariantCulture,DateTimeStyles.None,out _);
    private static bool Unique(IEnumerable<string> values)=>values.Count()==values.Distinct(StringComparer.OrdinalIgnoreCase).Count();

    private static bool Shape(JsonElement p,params string[] keys) =>
        p.ValueKind==JsonValueKind.Object && p.EnumerateObject().Count()==keys.Length && keys.All(k=>p.TryGetProperty(k,out _));

    private static bool ValidTaskPlan(JsonElement plan)
    {
        if(!Shape(plan,"startDate","status","group","checklist","attachments"))return false;
        foreach(var key in new[]{"group","status"}){
            var text=plan.GetProperty(key).GetString();
            if(!Text(text,60,true)||text!=text!.Trim())return false;
        }
        var start=plan.GetProperty("startDate").GetString();
        if(start==null || start!=""&&!Date(start))return false;
        var steps=plan.GetProperty("checklist");
        if(steps.GetArrayLength()>100)return false;
        foreach(var step in steps.EnumerateArray()){
            if(!Shape(step,"title","done")||!Text(step.GetProperty("title").GetString(),200)
                ||step.GetProperty("done").ValueKind is not (JsonValueKind.True or JsonValueKind.False))return false;
        }
        var files=plan.GetProperty("attachments");
        if(files.GetArrayLength()>20)return false;
        var seen=new HashSet<string>();
        foreach(var file in files.EnumerateArray()){
            var id=file.GetString();
            if(!Id(id)||!seen.Add(id!))return false;
        }
        return true;
    }
    public static bool Valid(string kind,JsonElement p)
    {
        try {
            if(p.ValueKind!=JsonValueKind.Object||System.Text.Encoding.UTF8.GetByteCount(p.GetRawText())>30000)return false;
            var extended=p.TryGetProperty("taskPlan",out var plan);
            if(extended&&(kind!="task"||!ValidTaskPlan(plan)))return false;
            var required=new[]{"description","stage","parentId","dependencies","labels","fields","milestones","links","lifecycle","estimateMinutes"};
            if(p.EnumerateObject().Count()!=(extended?11:10)||!required.All(k=>p.TryGetProperty(k,out _)))return false;
            var w=p.Deserialize<Work>(Options);
            if(w is null||!Text(w.Description,10000,true,true)||w.Stage is not("todo" or "doing" or "blocked")||w.Lifecycle is not("active" or "archived" or "trashed")||w.EstimateMinutes is <0 or >525600
                ||w.ParentId is not null&&!Id(w.ParentId)||w.Dependencies is null||w.Dependencies.Length>50||w.Dependencies.Any(x=>!Id(x))||!Unique(w.Dependencies)
                ||w.Labels is null||w.Labels.Length>20||w.Labels.Any(x=>!Text(x,40)||x!=x.Trim())||!Unique(w.Labels)
                ||w.Fields is null||w.Fields.Length>30||w.Fields.Any(x=>x is null)||!Unique(w.Fields.Select(x=>x.Id))||!Unique(w.Fields.Select(x=>x.Label))
                ||w.Milestones is null||w.Milestones.Length>50||w.Milestones.Any(x=>x is null)||!Unique(w.Milestones.Select(x=>x.Id))
                ||w.Links is null||w.Links.Length>50||w.Links.Any(x=>x is null)||!Unique(w.Links.Select(x=>x.Kind+":"+x.Id))) return false;
            if(kind=="project"&&(w.ParentId is not null||w.Dependencies.Length!=0||w.Stage!="todo")||kind=="task"&&w.Milestones.Length!=0)return false;
            foreach(var f in w.Fields) {
                if(!Id(f.Id)||!Text(f.Label,60)||!Text(f.Value,500,true))return false;
                if(!(f.Kind switch {"text"=>true,"number"=>f.Value==""||double.TryParse(f.Value,NumberStyles.Float,CultureInfo.InvariantCulture,out var n)&&double.IsFinite(n)&&Math.Abs(n)<=1e15,"date"=>f.Value==""||Date(f.Value),"checkbox"=>f.Value is "true" or "false",_=>false}))return false;
            }
            return w.Milestones.All(m=>Id(m.Id)&&Text(m.Title,200)&&(m.DueDate is null||Date(m.DueDate)))&&w.Links.All(l=>Id(l.Id)&&l.Kind is "task" or "project" or "note" or "goal" or "event" or "finance");
        } catch(Exception e) when(e is JsonException or ArgumentException or InvalidOperationException or NullReferenceException){return false;}
    }
}
