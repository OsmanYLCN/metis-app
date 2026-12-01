using System.Text.Json;
using System.Text.RegularExpressions;
namespace PersonalOS.Api.Modules.Workspace;
public static class FilePayload{
 public const int ChunkSize=262144,MaxSize=20*1024*1024;
 static bool Id(JsonElement v)=>v.ValueKind==JsonValueKind.Null||v.ValueKind==JsonValueKind.String&&Regex.IsMatch(v.GetString()!,"^[0-9a-f]{32}$")&&v.GetString()!=new string('0',32);
 static bool Hash(JsonElement v)=>v.ValueKind==JsonValueKind.String&&Regex.IsMatch(v.GetString()!,"^[0-9a-f]{64}$");
 public static bool Valid(string kind,JsonElement p){
  string[] fields=kind=="file"?["title","folderId","noteId","bytes","sha256","chunks","lifecycle"]:kind=="folder"?["title","parentId","lifecycle"]:[];
  if(fields.Length==0||p.ValueKind!=JsonValueKind.Object||p.EnumerateObject().Count()!=fields.Length||!fields.All(k=>p.TryGetProperty(k,out _)))return false;
  var t=p.GetProperty("title");var l=p.GetProperty("lifecycle");if(t.ValueKind!=JsonValueKind.String||l.ValueKind!=JsonValueKind.String||l.GetString() is not ("active" or "trashed"))return false;
  var s=t.GetString()!;if(s.Length==0||s!=s.Trim()||s.EnumerateRunes().Count()>200||s.EndsWith('.')||s.Any(c=>char.IsControl(c)||"<>:\"/\\|?*".Contains(c)))return false;
  if(kind=="folder")return Id(p.GetProperty("parentId"));
  var size=p.GetProperty("bytes");var chunks=p.GetProperty("chunks");
  return Id(p.GetProperty("folderId"))&&Id(p.GetProperty("noteId"))&&size.ValueKind==JsonValueKind.Number&&size.TryGetInt32(out var n)&&n>=0&&n<=MaxSize&&Hash(p.GetProperty("sha256"))&&chunks.ValueKind==JsonValueKind.Array&&chunks.GetArrayLength()==(n+ChunkSize-1)/ChunkSize&&chunks.EnumerateArray().All(Hash)&&(n!=0||p.GetProperty("sha256").GetString()=="e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
 }
}
