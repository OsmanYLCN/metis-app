using System.Text;
using System.Text.Json;
using System.Text.Encodings.Web;
using System.Globalization;
namespace PersonalOS.Api.Modules.Workspace;

// A synced conversation is data, never an instruction or executable approval.
public static class AssistantPayload
{
 static bool Fields(JsonElement p,params string[] names)=>p.ValueKind==JsonValueKind.Object&&p.EnumerateObject().Count()==names.Length&&names.All(name=>p.TryGetProperty(name,out _));
 static bool Bool(JsonElement p)=>p.ValueKind is JsonValueKind.True or JsonValueKind.False;
 static bool Text(JsonElement p,int max,bool blank=true)=>p.ValueKind==JsonValueKind.String&&p.GetString() is {} s&&(blank||!string.IsNullOrWhiteSpace(s))&&s.EnumerateRunes().Count()<=max&&!s.Contains('\0');
 static bool Id(JsonElement p)=>p.ValueKind==JsonValueKind.String&&p.GetString() is {} s&&s.Length==32&&s.All(c=>char.IsAsciiDigit(c)||c is >= 'a' and <= 'f')&&s!=new string('0',32);
 static bool Array(JsonElement p,int max)=>p.ValueKind==JsonValueKind.Array&&p.GetArrayLength()<=max;
 static bool One(JsonElement p,params string[] values)=>p.ValueKind==JsonValueKind.String&&values.Contains(p.GetString());
 static bool Stamp(JsonElement p)=>Text(p,100,false)&&DateTimeOffset.TryParse(p.GetString(),CultureInfo.InvariantCulture,DateTimeStyles.None,out _);
 static bool Number(JsonElement p)=>p.ValueKind==JsonValueKind.Number&&p.TryGetUInt32(out var n)&&n<=1000000;
 public static bool Valid(JsonElement p)
 {
  if(!Fields(p,"title","archived","turns","actions")||!Text(p.GetProperty("title"),120,false)||!Bool(p.GetProperty("archived"))||!Array(p.GetProperty("turns"),50)||!Array(p.GetProperty("actions"),100))return false;
  if(JsonSerializer.SerializeToUtf8Bytes(p,new JsonSerializerOptions{Encoder=JavaScriptEncoder.UnsafeRelaxedJsonEscaping}).Length>1024*1024)return false;
  var ids=new HashSet<string>();var done=new HashSet<string>();
  foreach(var t in p.GetProperty("turns").EnumerateArray()){
   if(!Fields(t,"id","day","prompt","context","history","provider","state","reply","model","inputTokens","outputTokens","truncated","at")||!Id(t.GetProperty("id"))||!ids.Add(t.GetProperty("id").GetString()!)||!Text(t.GetProperty("day"),10,false)||!DateOnly.TryParseExact(t.GetProperty("day").GetString(),"yyyy-MM-dd",CultureInfo.InvariantCulture,DateTimeStyles.None,out _)||!Text(t.GetProperty("prompt"),4000,false)||!Array(t.GetProperty("context"),5)||!Array(t.GetProperty("history"),6)||!One(t.GetProperty("provider"),"demo","openai","ollama","personal")||!One(t.GetProperty("state"),"pending","done")||!Text(t.GetProperty("reply"),6000)||!Text(t.GetProperty("model"),100)||!Number(t.GetProperty("inputTokens"))||!Number(t.GetProperty("outputTokens"))||!Bool(t.GetProperty("truncated"))||!Stamp(t.GetProperty("at")))return false;
   if(t.GetProperty("state").GetString()=="done"){if(!Text(t.GetProperty("reply"),6000,false))return false;done.Add(t.GetProperty("id").GetString()!);}
   foreach(var c in t.GetProperty("context").EnumerateArray())if(!Fields(c,"kind","id","title","text")||!One(c.GetProperty("kind"),"task","note","project","goal","event","file")||!Id(c.GetProperty("id"))||!Text(c.GetProperty("title"),200,false)||!Text(c.GetProperty("text"),3000))return false;
   foreach(var h in t.GetProperty("history").EnumerateArray())if(!Fields(h,"role","content")||!One(h.GetProperty("role"),"user","assistant")||!Text(h.GetProperty("content"),6000,false))return false;
  }
  var actions=new HashSet<string>();
  foreach(var a in p.GetProperty("actions").EnumerateArray()){
   if(!Fields(a,"turnId","kind","targetId","title","body","at")||!Id(a.GetProperty("turnId"))||!done.Contains(a.GetProperty("turnId").GetString()!)||!One(a.GetProperty("kind"),"task","note")||!Id(a.GetProperty("targetId"))||!Text(a.GetProperty("title"),200,false)||!Text(a.GetProperty("body"),6000)||!Stamp(a.GetProperty("at"))||!actions.Add(a.GetProperty("turnId").GetString()+":"+a.GetProperty("kind").GetString()))return false;
   var title=a.GetProperty("title").GetString()!;var body=a.GetProperty("body").GetString()!;
   if(title!=title.Trim()||title.Any(char.IsControl)||body.Any(c=>char.IsControl(c)&&c is not ('\n' or '\r' or '\t')))return false;
  }
  return true;
 }
 static bool TryGetPropertyName(this JsonElement p,string name)=>p.TryGetProperty(name,out _);
}
