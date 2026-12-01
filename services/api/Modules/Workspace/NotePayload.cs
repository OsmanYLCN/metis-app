using System.Text.Json;
namespace PersonalOS.Api.Modules.Workspace;
public static class NotePayload
{
 public static bool Valid(JsonElement p){
  if(p.ValueKind!=JsonValueKind.Object||p.EnumerateObject().Count()!=3||!p.TryGetProperty("collection",out var c)||!p.TryGetProperty("tags",out var t)||!p.TryGetProperty("lifecycle",out var l))return false;
  bool Text(JsonElement v,int max,bool blank)=>v.ValueKind==JsonValueKind.String&&v.GetString() is {} s&&(blank||s.Length>0)&&s==s.Trim()&&s.EnumerateRunes().Count()<=max&&!s.Any(char.IsControl);
  return Text(c,80,true)&&l.ValueKind==JsonValueKind.String&&l.GetString() is "active" or "archived" or "trashed"&&t.ValueKind==JsonValueKind.Array&&t.GetArrayLength()<=20&&t.EnumerateArray().All(v=>Text(v,40,false))&&t.EnumerateArray().Select(v=>v.GetString()!.ToLowerInvariant()).Distinct().Count()==t.GetArrayLength();
 }
}
