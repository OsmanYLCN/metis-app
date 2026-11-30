using System.Globalization;
using System.Text.Json;
namespace PersonalOS.Api.Modules.Workspace;
public static class MoneyPayload
{
 static bool Shape(JsonElement p,params string[] f)=>p.ValueKind==JsonValueKind.Object&&p.EnumerateObject().Count()==f.Length&&p.EnumerateObject().Select(v=>v.Name).Distinct().Count()==f.Length&&f.All(k=>p.TryGetProperty(k,out _));
 static string? S(JsonElement p,string k)=>p.GetProperty(k).ValueKind==JsonValueKind.String?p.GetProperty(k).GetString():null;
 static bool Id(string? s)=>s is {Length:32}&&Guid.TryParseExact(s,"N",out var id)&&id!=Guid.Empty&&id.ToString("N")==s;
 static bool Text(string? s,int max,bool blank=false)=>s is not null&&s.EnumerateRunes().Count()<=max&&(blank||s.Length>0&&s==s.Trim())&&!s.Any(c=>char.IsControl(c)&&!(blank&&c is '\n' or '\r' or '\t'));
 static bool Num(JsonElement p,string k,long min,long max)=>p.GetProperty(k).ValueKind==JsonValueKind.Number&&p.GetProperty(k).TryGetInt64(out var n)&&n>=min&&n<=max;
 static bool Bool(JsonElement p,string k)=>p.GetProperty(k).ValueKind is JsonValueKind.True or JsonValueKind.False;
 static bool Date(string? s)=>s is {Length:10}&&DateOnly.TryParseExact(s,"yyyy-MM-dd",CultureInfo.InvariantCulture,DateTimeStyles.None,out _);
 public static bool Book(JsonElement p)=>Shape(p,"accountId","memo","voided","reason")&&(p.GetProperty("accountId").ValueKind==JsonValueKind.Null||Id(S(p,"accountId")))&&Text(S(p,"memo"),2000,true)&&Text(S(p,"reason"),500,true)&&Bool(p,"voided");
 public static bool Valid(string kind,JsonElement p){
  if(kind=="account"){
   if(p.ValueKind!=JsonValueKind.Object||!p.TryGetProperty("kind",out _))return false;
   if(p.TryGetProperty("card",out var card)){
    var node=System.Text.Json.Nodes.JsonNode.Parse(p.GetRawText())!.AsObject();node.Remove("card");
    if(S(p,"kind")!="credit")return card.ValueKind==JsonValueKind.Null&&Valid("account",JsonSerializer.SerializeToElement(node));
    if(!Shape(p,"title","kind","currency","openingCents","openingDate","archived","card")||!Shape(card,"limitCents","closingDay","dueDays")||!Num(card,"limitCents",1,999999999999)||!Num(card,"closingDay",1,31)||!Num(card,"dueDays",1,60))return false;
    node["kind"]="bank";return Valid("account",JsonSerializer.SerializeToElement(node));
   }
   return Shape(p,"title","kind","currency","openingCents","openingDate","archived")&&Text(S(p,"title"),100)&&S(p,"kind") is "bank" or "cash"&&S(p,"currency")=="TRY"&&Num(p,"openingCents",-999999999999,999999999999)&&Date(S(p,"openingDate"))&&Bool(p,"archived");
  }
  if(kind=="installment"){
   if(!Shape(p,"title","accountId","category","amountCents","entryDate","firstDate","count","currency","memo","voided","reason")||!Text(S(p,"title"),200)||!Text(S(p,"category"),60)||!Id(S(p,"accountId"))||!Num(p,"amountCents",1,999999999999)||!Num(p,"count",1,120)||!Date(S(p,"entryDate"))||!Date(S(p,"firstDate"))||S(p,"currency")!="TRY"||!Text(S(p,"memo"),2000,true)||!Text(S(p,"reason"),500,true)||!Bool(p,"voided"))return false;
   var d=DateOnly.ParseExact(S(p,"firstDate")!,"yyyy-MM-dd",CultureInfo.InvariantCulture);var count=p.GetProperty("count").GetInt32();
   return string.CompareOrdinal(S(p,"firstDate"),S(p,"entryDate"))>=0&&p.GetProperty("amountCents").GetInt64()>=count&&(long)d.Year*12+d.Month+count-1<=9999L*12+12;
  }
  return kind=="transfer"&&Shape(p,"title","fromAccountId","toAccountId","amountCents","entryDate","currency","memo","voided","reason")&&Text(S(p,"title"),200)&&Id(S(p,"fromAccountId"))&&Id(S(p,"toAccountId"))&&S(p,"fromAccountId")!=S(p,"toAccountId")&&S(p,"currency")=="TRY"&&Num(p,"amountCents",1,999999999999)&&Date(S(p,"entryDate"))&&Text(S(p,"memo"),2000,true)&&Text(S(p,"reason"),500,true)&&Bool(p,"voided");
 }
}
