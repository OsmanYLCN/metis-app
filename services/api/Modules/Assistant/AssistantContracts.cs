using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
namespace PersonalOS.Api.Modules.Assistant;

public sealed class AssistantOptions
{
 public string Provider { get; set; } = "Disabled";
 public string ApiKey { get; set; } = "";
 public string Model { get; set; } = "";
 public int DailyRequests { get; set; } = 20;
 public int DailyTokenAllowance { get; set; } = 100000;
 public int MaxOutputTokens { get; set; } = 1200;
 // A durable, server-controlled directory is mandatory for paid calls.
 public string LedgerDirectory { get; set; } = "";
 public bool Valid() => Provider == "OpenAI" && ApiKey.Length is >= 20 and <= 512
  && !ApiKey.Any(char.IsWhiteSpace) && Regex.IsMatch(Model,"^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$")
  && DailyRequests is >=1 and <=100 && DailyTokenAllowance is >=1000 and <=1000000
  && MaxOutputTokens is >=128 and <=4096 && Path.IsPathFullyQualified(LedgerDirectory);
}
[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed record ContextItem(string Kind,string Id,string Title,string Text);
[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed record HistoryItem(string Role,string Content);
[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed record AssistantRequest(string RequestId,string Day,string Prompt,ContextItem[] Context,HistoryItem[] History,bool Consent)
{
 public static readonly JsonSerializerOptions WireJson=new(){Encoder=System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping};
 public bool Valid() => Regex.IsMatch(RequestId??"","^[a-f0-9]{32}$") && RequestId!=new string('0',32)
  && DateOnly.TryParseExact(Day,"yyyy-MM-dd",out _) && Text(Prompt,4000) && Consent && Context is {Length:<=5} && History is {Length:<=6}
  && Context.All(c=>c is not null && c.Kind is "task" or "note" or "project" or "goal" or "event" or "file"
    && Regex.IsMatch(c.Id??"","^[a-f0-9]{32}$") && Text(c.Title,200) && c.Text is not null && c.Text.Length<=3000 && !c.Text.Contains('\0'))
  && Context.Select(c=>c.Kind+":"+c.Id).Distinct().Count()==Context.Length
  && History.All(h=>h is not null && h.Role is "user" or "assistant" && Text(h.Content,6000))
  && Encoding.UTF8.GetByteCount(JsonSerializer.Serialize(this,WireJson))<=32000;
 static bool Text(string? s,int max)=>!string.IsNullOrWhiteSpace(s)&&s.Length<=max&&!s.Contains('\0');
}
public sealed record AssistantReply(string RequestId,string Provider,string Model,string Text,int InputTokens,int OutputTokens,bool Truncated);
public sealed class AssistantFailure(string code,int status):Exception(code){public string Code=>Message;public int Status=>status;}
