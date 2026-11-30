using System.Text.Json;
using System.Text.Json.Nodes;
using PersonalOS.Api.Modules.Workspace;
internal static class MoneyContractChecks{
 public static void Run(){
  bool Valid(string k,JsonNode p)=>DomainPayload.Valid(k,JsonSerializer.SerializeToElement(p));
  void Check(bool ok){if(!ok)throw new Exception("Money API contract failed");}
  var a=JsonNode.Parse("""{"title":"Bank","kind":"bank","currency":"TRY","openingCents":-100,"openingDate":"2026-01-01","archived":false}""")!;
  Check(Valid("account",a));a["openingCents"]=0.5;Check(!Valid("account",a));a["openingCents"]=0;a["openingDate"]="2026-02-30";Check(!Valid("account",a));
  var t=JsonNode.Parse("""{"title":"Move","fromAccountId":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","toAccountId":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","amountCents":12345,"entryDate":"2026-01-01","currency":"TRY","memo":"","voided":false,"reason":""}""")!;
  Check(Valid("transfer",t));t["toAccountId"]=t["fromAccountId"]!.DeepClone();Check(!Valid("transfer",t));
  var f=JsonNode.Parse("""{"title":"Old","direction":"expense","category":"Food","amountCents":100,"entryDate":"2026-01-01","currency":"TRY"}""")!;
  Check(Valid("finance",f));f["book"]=JsonNode.Parse("""{"accountId":null,"memo":"note","voided":false,"reason":""}""");Check(Valid("finance",f));f["book"]!["accountId"]="foreign-invalid";Check(!Valid("finance",f));
  var card=JsonNode.Parse("""{"title":"Card","kind":"credit","currency":"TRY","openingCents":0,"openingDate":"2028-01-01","archived":false,"card":{"limitCents":50000,"closingDay":31,"dueDays":10}}""")!;
  Check(Valid("account",card));card["card"]!["closingDay"]=32;Check(!Valid("account",card));card.AsObject().Remove("kind");Check(!Valid("account",card));
  var plan=JsonNode.Parse("""{"title":"Purchase","accountId":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","category":"Home","amountCents":10000,"entryDate":"2028-01-15","firstDate":"2028-01-31","count":3,"currency":"TRY","memo":"","voided":false,"reason":""}""")!;
  Check(Valid("installment",plan));plan["amountCents"]=2;Check(!Valid("installment",plan));plan["amountCents"]=10000;plan["firstDate"]="9999-12-31";Check(!Valid("installment",plan));plan["firstDate"]="2028-01-14";Check(!Valid("installment",plan));
  Console.WriteLine("PASS money API contracts: integer amounts, dates, distinct accounts and compatible finance books");
 }
}
