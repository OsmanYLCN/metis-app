using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Options;
using Npgsql;
using NpgsqlTypes;
using PersonalOS.Api.Modules.Tasks;
using PersonalOS.Api.Modules.Workspace;
namespace PersonalOS.Api.Modules.Files;

public sealed class FileStorageOptions{
 public string Provider{get;set;}="Disabled";
 public string AccountId{get;set;}="";public string Bucket{get;set;}="";
 public string AccessKeyId{get;set;}="";public string SecretAccessKey{get;set;}="";
}
public interface IFileContentStore{bool Ready{get;}bool Demo{get;}Task Put(string key,byte[] content,CancellationToken ct);Task<byte[]?> Get(string key,CancellationToken ct);}
public static class FileModule{
 public static IServiceCollection AddFiles(this IServiceCollection services,IConfiguration configuration){services.Configure<FileStorageOptions>(configuration.GetSection("FileStorage"));services.AddSingleton<IFileManifestReader,FileManifestReader>();services.AddSingleton<IFileContentStore,FileContentStore>();return services;}
 public static IEndpointRouteBuilder MapFiles(this IEndpointRouteBuilder endpoints){var group=endpoints.MapGroup("/api/v1/files").AddEndpointFilter<TaskAccountFilter>();group.MapGet("/status",(IFileContentStore store)=>Results.Ok(new{configured=store.Ready,demo=store.Demo,maxBytes=FilePayload.MaxSize,chunkBytes=FilePayload.ChunkSize}));group.MapMethods("/{id}/chunks/{part}",["GET","POST"],Chunk);return endpoints;}
 static async Task<IResult> Chunk(string id,int part,HttpContext context,IFileManifestReader reader,IFileContentStore store){
  if(!Regex.IsMatch(id,"^[0-9a-f]{32}$")||id==new string('0',32)||part<0||part>=80||context.Request.Query.Count!=0)return Results.BadRequest(new{code="invalid_file_part"});
  if(!store.Ready)return Results.Json(new{code="file_storage_not_configured"},statusCode:503);
  using var timeout=CancellationTokenSource.CreateLinkedTokenSource(context.RequestAborted);timeout.CancelAfter(TimeSpan.FromSeconds(25));var ct=timeout.Token;
  try{
   var owner=context.Features.Get<VerifiedTaskAccount>()!.Id;var payload=await reader.Read(owner,Guid.ParseExact(id,"N"),ct);if(payload is not {} p)return Results.NotFound(new{code="file_not_found"});
   var chunks=p.GetProperty("chunks");if(part>=chunks.GetArrayLength())return Results.BadRequest(new{code="invalid_file_part"});
   var hash=chunks[part].GetString()!;var size=Math.Min(FilePayload.ChunkSize,p.GetProperty("bytes").GetInt32()-part*FilePayload.ChunkSize);
   var key=$"{reader.Project}/{owner:N}/{id}/{p.GetProperty("sha256").GetString()}/{part:D3}-{hash}";
   if(context.Request.Method=="POST"){
    if(p.GetProperty("lifecycle").GetString()=="trashed")return Results.Conflict(new{code="file_trashed"});
    if(context.Request.ContentType!="application/octet-stream"||context.Request.ContentLength>size)return Results.BadRequest(new{code="invalid_file_content"});
    var data=await ReadBounded(context.Request.Body,size,ct);if(data.Length!=size||Hex(data)!=hash)return Results.BadRequest(new{code="file_checksum_mismatch"});
    await store.Put(key,data,ct);return Results.Ok(new{part,sha256=hash});
   }
   var content=await store.Get(key,ct);if(content is null)return Results.NotFound(new{code="file_part_missing"});if(content.Length!=size||Hex(content)!=hash)return Results.Json(new{code="file_checksum_mismatch"},statusCode:502);
   context.Response.Headers["X-Content-Type-Options"]="nosniff";return Results.Bytes(content,"application/octet-stream");
  }catch(Exception e)when(e is NpgsqlException or TaskStoreUnavailableException or HttpRequestException or IOException or OperationCanceledException or InvalidDataException){return Results.Json(new{code="file_transfer_unavailable"},statusCode:503);}
 }
 public static string Hex(byte[] bytes)=>Convert.ToHexStringLower(SHA256.HashData(bytes));
 public static async Task<byte[]> ReadBounded(Stream stream,int max,CancellationToken ct){var buffer=new byte[max+1];var count=0;while(count<buffer.Length){var n=await stream.ReadAsync(buffer.AsMemory(count),ct);if(n==0)break;count+=n;}if(count>max)throw new InvalidDataException();return buffer[..count];}
}
public interface IFileManifestReader{string Project{get;} Task<JsonElement?> Read(Guid user,Guid id,CancellationToken ct);}
public sealed class FileManifestReader:IFileManifestReader,IAsyncDisposable{
 readonly NpgsqlDataSource? source;public string Project{get;}
 public FileManifestReader(IOptions<CentralTaskOptions> options){var o=options.Value;Project=o.ProjectRef;if(o.Provider=="PostgreSql")source=NpgsqlDataSource.Create(o.ConnectionString());}
 public async Task<JsonElement?> Read(Guid user,Guid id,CancellationToken ct){
  if(source is null)throw new TaskStoreUnavailableException();await using var db=await source.OpenConnectionAsync(ct);await using var tx=await db.BeginTransactionAsync(ct);
  await using(var setup=new NpgsqlCommand("SET TRANSACTION READ ONLY;SET LOCAL row_security=on;SET LOCAL statement_timeout='5s'",db,tx))await setup.ExecuteNonQueryAsync(ct);
  await using(var guard=new NpgsqlCommand("""
   SELECT current_user='metis_reader' AND session_user='metis_reader' AND NOT r.rolsuper AND NOT r.rolbypassrls AND NOT r.rolcreaterole AND NOT r.rolcreatedb AND NOT r.rolreplication
   AND NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE member=r.oid)
   AND EXISTS(SELECT 1 FROM pg_class WHERE oid='metis.domain_records'::regclass AND relrowsecurity AND relforcerowsecurity AND relowner<>r.oid)
   AND NOT has_table_privilege(current_user,'metis.domain_records','INSERT,UPDATE,DELETE,TRUNCATE')
   AND NOT has_any_column_privilege(current_user,'metis.domain_records','INSERT,UPDATE')
   AND EXISTS(SELECT 1 FROM metis.schema_migrations WHERE version=16 AND name='files')
   AND EXISTS(SELECT 1 FROM metis.installation WHERE id=1 AND project_ref=$1)
   FROM pg_roles r WHERE rolname=current_user
   """,db,tx)){guard.Parameters.AddWithValue(NpgsqlDbType.Text,Project);if(await guard.ExecuteScalarAsync(ct) is not true)throw new TaskStoreUnavailableException();}
  await using(var claims=new NpgsqlCommand("SELECT set_config('request.jwt.claims',$1,true)",db,tx)){claims.Parameters.AddWithValue(NpgsqlDbType.Text,JsonSerializer.Serialize(new{sub=user.ToString(),role="authenticated",is_anonymous=false}));await claims.ExecuteScalarAsync(ct);}
  await using var command=new NpgsqlCommand("SELECT payload::text FROM metis.domain_records WHERE user_id=$1 AND id=$2 AND kind='file' AND deleted_at IS NULL",db,tx);command.Parameters.AddWithValue(user);command.Parameters.AddWithValue(id);var result=await command.ExecuteScalarAsync(ct);await tx.CommitAsync(ct);if(result is not string text)return null;using var doc=JsonDocument.Parse(text);if(!FilePayload.Valid("file",doc.RootElement))throw new TaskStoreUnavailableException();return doc.RootElement.Clone();
 }
 public ValueTask DisposeAsync()=>source?.DisposeAsync()??ValueTask.CompletedTask;
}
public sealed class FileContentStore:IFileContentStore,IDisposable{
 readonly FileStorageOptions options;readonly string demoRoot;readonly HttpClient http=new(new HttpClientHandler{AllowAutoRedirect=false}){Timeout=TimeSpan.FromSeconds(20)};
 public bool Demo{get;}public bool Ready{get;}
 public FileContentStore(IOptions<FileStorageOptions> options,IHostEnvironment env){this.options=options.Value;var o=this.options;Demo=o.Provider=="LocalDemo"&&env.IsDevelopment();demoRoot=Path.Combine(env.ContentRootPath,"work","file-demo");Ready=Demo||o.Provider=="R2"&&Regex.IsMatch(o.AccountId,"^[0-9a-f]{32}$")&&Regex.IsMatch(o.Bucket,"^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$")&&Regex.IsMatch(o.AccessKeyId,"^[A-Za-z0-9]{16,128}$")&&o.SecretAccessKey.Length is >=32 and <=256;}
 static bool ValidKey(string key)=>Regex.IsMatch(key,"^[a-z0-9-]{1,63}/[a-f0-9]{32}/[a-f0-9]{32}/[a-f0-9]{64}/[0-9]{3}-[a-f0-9]{64}$");
 string DemoPath(string key){if(!ValidKey(key))throw new InvalidDataException();return Path.Combine(demoRoot,key.Replace('/',Path.DirectorySeparatorChar));}
 public async Task Put(string key,byte[] content,CancellationToken ct){if(!Ready||!ValidKey(key)||content.Length>FilePayload.ChunkSize)throw new InvalidDataException();if(Demo){var path=DemoPath(key);Directory.CreateDirectory(Path.GetDirectoryName(path)!);var temp=path+"."+Guid.NewGuid().ToString("N")+".tmp";try{await File.WriteAllBytesAsync(temp,content,ct);File.Move(temp,path,true);}finally{if(File.Exists(temp))File.Delete(temp);}return;}using var req=Signed(HttpMethod.Put,key,content,DateTimeOffset.UtcNow);using var response=await http.SendAsync(req,HttpCompletionOption.ResponseHeadersRead,ct);if(!response.IsSuccessStatusCode)throw new HttpRequestException("Object storage write failed");}
 public async Task<byte[]?> Get(string key,CancellationToken ct){if(!Ready||!ValidKey(key))throw new InvalidDataException();if(Demo){var path=DemoPath(key);if(!File.Exists(path))return null;await using var f=File.OpenRead(path);return await FileModule.ReadBounded(f,FilePayload.ChunkSize,ct);}using var req=Signed(HttpMethod.Get,key,[],DateTimeOffset.UtcNow);using var response=await http.SendAsync(req,HttpCompletionOption.ResponseHeadersRead,ct);if(response.StatusCode==System.Net.HttpStatusCode.NotFound)return null;if(!response.IsSuccessStatusCode)throw new HttpRequestException("Object storage read failed");await using var stream=await response.Content.ReadAsStreamAsync(ct);return await FileModule.ReadBounded(stream,FilePayload.ChunkSize,ct);}
 internal async Task<bool> CheckBucket(CancellationToken ct){
  if(!Ready || Demo)return false;
  using var request=Signed(HttpMethod.Head,"",[],DateTimeOffset.UtcNow);
  using var response=await http.SendAsync(request,HttpCompletionOption.ResponseHeadersRead,ct);
  return response.IsSuccessStatusCode;
 }
 public HttpRequestMessage Signed(HttpMethod method,string key,byte[] content,DateTimeOffset now){
  var bucketOnly=method==HttpMethod.Head&&key=="";
  if(!bucketOnly&&!ValidKey(key))throw new InvalidDataException();
  var host=options.AccountId+".r2.cloudflarestorage.com";var path="/"+options.Bucket+(bucketOnly?"":"/"+key);var hash=FileModule.Hex(content);var stamp=now.UtcDateTime.ToString("yyyyMMddTHHmmssZ",System.Globalization.CultureInfo.InvariantCulture);var day=stamp[..8];var scope=day+"/auto/s3/aws4_request";
  const string headers="host;x-amz-content-sha256;x-amz-date";var canonical=$"{method.Method}\n{path}\n\nhost:{host}\nx-amz-content-sha256:{hash}\nx-amz-date:{stamp}\n\n{headers}\n{hash}";
  static byte[] H(byte[] key,string value)=>HMACSHA256.HashData(key,Encoding.UTF8.GetBytes(value));
  var signing=H(H(H(H(Encoding.UTF8.GetBytes("AWS4"+options.SecretAccessKey),day),"auto"),"s3"),"aws4_request");var signature=Convert.ToHexStringLower(H(signing,$"AWS4-HMAC-SHA256\n{stamp}\n{scope}\n{FileModule.Hex(Encoding.UTF8.GetBytes(canonical))}"));CryptographicOperations.ZeroMemory(signing);
  var request=new HttpRequestMessage(method,"https://"+host+path);request.Headers.Host=host;request.Headers.TryAddWithoutValidation("x-amz-content-sha256",hash);request.Headers.TryAddWithoutValidation("x-amz-date",stamp);request.Headers.TryAddWithoutValidation("Authorization",$"AWS4-HMAC-SHA256 Credential={options.AccessKeyId}/{scope}, SignedHeaders={headers}, Signature={signature}");if(method==HttpMethod.Put){request.Content=new ByteArrayContent(content);request.Content.Headers.ContentType=new("application/octet-stream");}return request;
 }
 public void Dispose()=>http.Dispose();
}
