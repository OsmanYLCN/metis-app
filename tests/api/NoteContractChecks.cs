using System.Text.Json;
using PersonalOS.Api.Modules.Workspace;
internal static class NoteContractChecks{
 public static void Run(){
  bool Valid(string kind,object p)=>WorkspaceModule.Valid(kind,new WorkspaceOperation("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","create",0,JsonSerializer.SerializeToElement(p)));
  void Check(bool b){if(!b)throw new Exception("Note API contract failed");}
  var library=new {collection="Ideas",tags=new[]{"source"},lifecycle="active"};
  Check(Valid("note",new{title="Note",body="Text",state="active",pinned=false}));
  Check(Valid("note",new{title="Note",body="Text",state="active",pinned=false,library}));
  Check(!Valid("project",new{title="Project",body="",state="active",pinned=false,library}));
  Check(!Valid("note",new{title="Note",body="",state="active",pinned=false,library=new{collection="",tags=new[]{"Tag","tag"},lifecycle="active"}}));
  Check(!Valid("note",new{title="Note",body="",state="active",pinned=false,library=new{collection="",tags=Array.Empty<string>(),lifecycle="deleted"}}));
  Check(!Valid("note",new{title="Note",body=new string('x',20001),state="active",pinned=false,library}));
  Console.WriteLine("PASS notes API: legacy compatibility, kind isolation, tag uniqueness, lifecycle and content limits");
 }
}
