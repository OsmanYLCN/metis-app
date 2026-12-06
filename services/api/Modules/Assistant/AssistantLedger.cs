using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
namespace PersonalOS.Api.Modules.Assistant;

// Single-server durable reservation journal. Unknown provider outcomes never auto-repeat.
// The journal holds hashes/replies, never prompts, API keys, tokens or workspace context.
public sealed class AssistantLedger(string directory)
{
 public sealed record Entry(string Hash,int Allowance,AssistantReply? Reply);
 public sealed class Journal { public int Requests{get;set;} public int Allowance{get;set;} public Dictionary<string,Entry> Entries{get;set;}=[]; }
 static string Hash(string value)=>Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(value)));
 public static string Fingerprint(AssistantRequest request,string model)=>Hash(JsonSerializer.Serialize(request,AssistantRequest.WireJson)+"\n"+model);
 // Maximum UTF-8 bytes plus fixed message framing and completion allowance; deliberately conservative.
 public static int ReserveTokens(AssistantRequest request,int output)=>Encoding.UTF8.GetByteCount(JsonSerializer.Serialize(request,AssistantRequest.WireJson))+2048+output;
 T Access<T>(string account,Func<Journal,T> action,bool save)
 {
  Directory.CreateDirectory(directory);
  using var gate=new FileStream(Path.Combine(directory,"journal.lock"),FileMode.OpenOrCreate,FileAccess.ReadWrite,FileShare.None);
  var today=DateOnly.FromDateTime(DateTime.UtcNow);
  foreach(var old in Directory.EnumerateFiles(directory,"????-??-??.json")){if(DateOnly.TryParseExact(Path.GetFileNameWithoutExtension(old),"yyyy-MM-dd",out var day)&&day<today.AddDays(-7))File.Delete(old);}
  var file=Path.Combine(directory,today.ToString("yyyy-MM-dd")+".json");
  if(File.Exists(file)&&new FileInfo(file).Length>8*1024*1024)throw new IOException();
  var j=File.Exists(file)?JsonSerializer.Deserialize<Journal>(File.ReadAllText(file))??throw new IOException():new Journal();
  if(j.Entries is null||j.Requests<0||j.Allowance<0||j.Entries.Count>100||j.Requests!=j.Entries.Count||j.Entries.Values.Any(e=>e is null||e.Allowance<0)||j.Entries.Values.Sum(e=>(long)e.Allowance)!=j.Allowance)throw new IOException();
  var result=action(j);
  if(save){var tmp=file+".tmp";using(var stream=new FileStream(tmp,FileMode.Create,FileAccess.Write,FileShare.None)){JsonSerializer.Serialize(stream,j);stream.Flush(true);}File.Move(tmp,file,true);}
  return result;
 }
 public (int Requests,int Allowance) Usage(string scope)=>Access(scope,j=>(j.Requests,j.Allowance),false);
 public AssistantReply? Reserve(string scope,AssistantRequest request,string model,int allowance,AssistantOptions options)=>Access(scope,j=>{
  var hash=Fingerprint(request,model);var key=Hash(scope)+":"+request.RequestId;
  if(j.Entries.TryGetValue(Hash(scope)+":"+request.RequestId,out var entry)){
   if(entry.Hash!=hash)throw new AssistantFailure("assistant_request_changed",409);
   return entry.Reply??throw new AssistantFailure("assistant_outcome_unknown",409);
  }
  if(j.Requests>=options.DailyRequests||allowance>options.DailyTokenAllowance-j.Allowance)throw new AssistantFailure("assistant_daily_limit",429);
  j.Requests++;j.Allowance+=allowance;j.Entries.Add(key,new(hash,allowance,null));return null;
 },true);
 public void Complete(string scope,AssistantRequest request,string model,AssistantReply reply)=>Access(scope,j=>{
  if(!j.Entries.TryGetValue(Hash(scope)+":"+request.RequestId,out var entry)||entry.Hash!=Fingerprint(request,model))throw new IOException();
  j.Entries[Hash(scope)+":"+request.RequestId]=entry with {Reply=reply};return true;
 },true);
}
