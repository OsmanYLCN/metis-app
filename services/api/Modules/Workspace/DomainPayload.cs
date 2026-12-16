using System.Globalization;
using System.Text;
using System.Text.Json;

namespace PersonalOS.Api.Modules.Workspace;

// Explicit domain contracts; JSON is a storage envelope, not arbitrary user data.
public static class DomainPayload
{
    public static bool IsKind(string kind) => kind is "goal" or "event" or "finance" or "budget" or "practice" or "checkin" or "account" or "transfer" or "installment" or "file" or "folder" or "automation" or "assistant";
    public static bool Valid(string kind,JsonElement p)
    {
        if(kind=="assistant")return AssistantPayload.Valid(p);
        if(kind=="automation")return AutomationPayload.Valid(p);
        if(kind is "file" or "folder")return FilePayload.Valid(kind,p);
        if(kind is "account" or "transfer" or "installment")return MoneyPayload.Valid(kind,p);
        if(kind=="finance" && p.ValueKind==JsonValueKind.Object && p.TryGetProperty("book",out var book)){
            if(p.EnumerateObject().Count()!=p.EnumerateObject().Select(v=>v.Name).Distinct().Count() || !MoneyPayload.Book(book))return false;
            var node=System.Text.Json.Nodes.JsonNode.Parse(p.GetRawText())!.AsObject();node.Remove("book");return Valid(kind,JsonSerializer.SerializeToElement(node));
        }
        if(kind is "practice" or "checkin")return CadencePayload.Valid(kind,p);
        string[] fields=kind switch {
            "goal" => ["title","description","state","targetDate","progress"],
            "event" => ["title","details","eventDate","startTime","endTime"],
            "finance" => ["title","direction","category","amountCents","entryDate","currency"],
            "budget" => ["month","category","limitCents","currency"], _ => []
        };
        if(fields.Length==0 || p.ValueKind!=JsonValueKind.Object) return false;
        if(p.TryGetProperty("plan",out var plan) && (kind is not ("goal" or "event") || !CalendarGoalPlan.Valid(kind,plan,p)))return false;
        if(p.EnumerateObject().Count()!=p.EnumerateObject().Select(v=>v.Name).Distinct().Count())return false;
        var properties=p.EnumerateObject().Where(v=>v.Name!="plan").ToArray();
        if(properties.Length!=fields.Length || properties.Select(v=>v.Name).Distinct().Count()!=fields.Length
            || properties.Any(v=>!fields.Contains(v.Name))) return false;
        if(kind!="budget" && !Text(p.GetProperty("title"),200,false)) return false;
        return kind switch {
            "goal" => Text(p.GetProperty("description"),10000,true) && String(p,"state") is "active" or "paused" or "done"
                && Integer(p,"progress",0,100) && (p.GetProperty("targetDate").ValueKind==JsonValueKind.Null || Date(String(p,"targetDate"))),
            "event" => Text(p.GetProperty("details"),5000,true) && Date(String(p,"eventDate")) && EventTimes(p),
            "finance" => Text(p.GetProperty("category"),60,false) && String(p,"currency")=="TRY"
                && String(p,"direction") is "income" or "expense" && Integer(p,"amountCents",1,999999999999) && Date(String(p,"entryDate")),
            "budget" => Text(p.GetProperty("category"),60,false) && String(p,"currency")=="TRY"
                && Integer(p,"limitCents",1,999999999999) && String(p,"month") is {Length:7} month && Date(month+"-01"),
            _ => false
        };
    }
    public static bool Planning(JsonElement p)
    {
        if(p.ValueKind!=JsonValueKind.Object) return false;
        if(p.TryGetProperty("work",out var work)&&!WorkPayload.Valid("task",work))return false;
        var fields=p.EnumerateObject().Where(v=>v.Name!="work").ToArray();
        if(p.EnumerateObject().Count()!=p.EnumerateObject().Select(v=>v.Name).Distinct().Count())return false;
        if(fields.Length!=3 || fields.Select(v=>v.Name).Distinct().Count()!=3
            || fields.Any(v=>v.Name is not ("projectId" or "dueDate" or "priority"))) return false;
        if(work.ValueKind==JsonValueKind.Object&&work.TryGetProperty("taskPlan",out var timeline)
            &&String(p,"dueDate") is { } end && string.CompareOrdinal(String(timeline,"startDate"),end)>0)return false;
        var project=String(p,"projectId");
        return (p.GetProperty("projectId").ValueKind==JsonValueKind.Null
            || project is not null && Guid.TryParseExact(project,"N",out var id) && id!=Guid.Empty && id.ToString("N")==project)
            && (p.GetProperty("dueDate").ValueKind==JsonValueKind.Null || Date(String(p,"dueDate"))) && Integer(p,"priority",0,3);
    }
    private static string? String(JsonElement p,string key) => p.GetProperty(key).ValueKind==JsonValueKind.String ? p.GetProperty(key).GetString() : null;
    private static bool Integer(JsonElement p,string key,long min,long max) => p.GetProperty(key).ValueKind==JsonValueKind.Number
        && p.GetProperty(key).TryGetDecimal(out var value) && value==decimal.Truncate(value) && value>=min && value<=max;
    private static bool Date(string? value) => value?.Length==10 && DateOnly.TryParseExact(value,"yyyy-MM-dd",CultureInfo.InvariantCulture,DateTimeStyles.None,out _);
    private static bool Time(string? value) => value?.Length==5 && TimeOnly.TryParseExact(value,"HH:mm",CultureInfo.InvariantCulture,DateTimeStyles.None,out _);
    private static bool EventTimes(JsonElement p)
    {
        var start=String(p,"startTime");var end=String(p,"endTime");
        return (p.GetProperty("startTime").ValueKind==JsonValueKind.Null || Time(start))
            && (p.GetProperty("endTime").ValueKind==JsonValueKind.Null || (Time(end) && Time(start) && string.CompareOrdinal(end,start)>0));
    }
    private static bool Text(JsonElement element,int max,bool multiline)
    {
        if(element.ValueKind!=JsonValueKind.String) return false;
        var value=element.GetString()!;
        try { new UTF8Encoding(false,true).GetByteCount(value); } catch(EncoderFallbackException) { return false; }
        return value.EnumerateRunes().Count()<=max && (multiline || value.Length>0 && value==value.Trim())
            && !value.Any(c=>char.IsControl(c) && !(multiline && c is '\n' or '\r' or '\t'));
    }
}
