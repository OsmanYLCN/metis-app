using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;
namespace PersonalOS.Api.Modules.Workspace;
public static class AutomationPayload
{
    public static bool Valid(JsonElement p)
    {
        string[] fields=["title","enabled","trigger","at","timeZone","startDate","weekdays","projectId","action","actionTitle","body","lifecycle"];
        if(p.ValueKind!=JsonValueKind.Object||p.EnumerateObject().Count()!=fields.Length||!fields.All(f=>p.TryGetProperty(f,out _)))return false;
        bool Text(string key,int max,bool empty=false){var v=p.GetProperty(key);if(v.ValueKind!=JsonValueKind.String)return false;var s=v.GetString()!;return (empty||s.Length>0)&&s.EnumerateRunes().Count()<=max&&(key=="body"?!s.Contains('\0'):s==s.Trim()&&!s.Any(char.IsControl));}
        if(!Text("title",200)||!Text("actionTitle",200)||!Text("body",3000,true)||!Text("trigger",20)||!Text("action",20)||!Text("lifecycle",20)||!Text("timeZone",100)||!Text("at",5)||!Text("startDate",10))return false;
        var trigger=p.GetProperty("trigger").GetString();var action=p.GetProperty("action").GetString();var zone=p.GetProperty("timeZone").GetString()!;
        if(p.GetProperty("enabled").ValueKind is not (JsonValueKind.True or JsonValueKind.False)||trigger is not ("daily" or "taskDue")||action is not ("notify" or "task" or "note")||trigger=="taskDue"&&action!="notify"||p.GetProperty("lifecycle").GetString() is not ("active" or "trashed")||!TimeOnly.TryParseExact(p.GetProperty("at").GetString(),"HH:mm",CultureInfo.InvariantCulture,DateTimeStyles.None,out _)||!DateOnly.TryParseExact(p.GetProperty("startDate").GetString(),"yyyy-MM-dd",CultureInfo.InvariantCulture,DateTimeStyles.None,out _))return false;
        try{TimeZoneInfo.FindSystemTimeZoneById(zone);}catch(TimeZoneNotFoundException){return false;}catch(InvalidTimeZoneException){return false;}
        var days=p.GetProperty("weekdays");if(days.ValueKind!=JsonValueKind.Array||days.GetArrayLength() is <1 or >7)return false;var seen=new HashSet<int>();foreach(var d in days.EnumerateArray())if(d.ValueKind!=JsonValueKind.Number||!d.TryGetInt32(out var n)||n<1||n>7||!seen.Add(n))return false;
        var project=p.GetProperty("projectId");return project.ValueKind==JsonValueKind.Null||project.ValueKind==JsonValueKind.String&&Regex.IsMatch(project.GetString()!,"^[a-f0-9]{32}$")&&project.GetString()!=new string('0',32);
    }
}
