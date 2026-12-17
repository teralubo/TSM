using System.IO.Pipes;
using System.Security.Principal;
using System.Security.Cryptography;
using System.Text;
using System.Runtime.Versioning;

[SupportedOSPlatform("windows")]
static class Recovery {
 static string Pipe(string dir) => "TSM-Recovery-"+Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(Path.GetFullPath(dir).ToUpperInvariant())));
 static bool Elevated(WindowsIdentity id)=>new WindowsPrincipal(id).IsInRole(WindowsBuiltInRole.Administrator);
 public static int Run(string dir,string name){
 using var actor=WindowsIdentity.GetCurrent();
 if(!Elevated(actor)||Console.IsInputRedirected||!Environment.UserInteractive){
 Console.Error.WriteLine(Localization.Text("Wymagana lokalna konsola uruchomiona jako administrator Windows.","Run this command from a local console as a Windows administrator."));return 1;
 }
 Console.WriteLine(Localization.Text($"Konto {name}: unieważnienie WebAuthn i sesji. Konieczna ponowna rejestracja po kluczu i PIN-ie.",$"Account {name}: WebAuthn credentials and sessions will be revoked. Sign in again with your key and PIN to re-register."));
 Console.Write(Localization.Text($"Aby potwierdzić, wpisz RESET {name}: ",$"To confirm, type RESET {name}: "));
 if(Console.ReadLine()!="RESET "+name){Console.WriteLine(Localization.Text("Anulowano.","Canceled."));return 2;}
 try{
 using var pipe=new NamedPipeClientStream(".",Pipe(dir),PipeDirection.InOut,PipeOptions.Asynchronous|PipeOptions.CurrentUserOnly,TokenImpersonationLevel.Identification);
 pipe.Connect(3000);
 using var writer=new StreamWriter(pipe,new UTF8Encoding(false),leaveOpen:true){AutoFlush=true};
 using var reader=new StreamReader(pipe,leaveOpen:true);
 writer.WriteLine(name);
 var result=reader.ReadLineAsync().WaitAsync(TimeSpan.FromSeconds(15)).GetAwaiter().GetResult();
 Console.WriteLine(result??Localization.Text("Brak odpowiedzi.","No response."));return result=="OK"?0:1;
 }catch(Exception e)when(e is IOException or TimeoutException or UnauthorizedAccessException){
 Console.Error.WriteLine(Localization.Text("Sprawdź, czy TSM działa na tym samym koncie Windows z uprawnieniami administratora. Sprawdź audyt.","Check that TSM is running under the same Windows account with administrator rights. Review the audit log."));return 1;
 }
 }
 public static async Task Listen(string dir,Func<string,string,string> reset,CancellationToken stop){
 using var server=new NamedPipeServerStream(Pipe(dir),PipeDirection.InOut,1,PipeTransmissionMode.Byte,PipeOptions.Asynchronous|PipeOptions.CurrentUserOnly);
 while(!stop.IsCancellationRequested){
 try{
 await server.WaitForConnectionAsync(stop);
 using var timeout=CancellationTokenSource.CreateLinkedTokenSource(stop);timeout.CancelAfter(5000);
 using var reader=new StreamReader(server,leaveOpen:true);
 using var writer=new StreamWriter(server,new UTF8Encoding(false),leaveOpen:true){AutoFlush=true};
 var name=await reader.ReadLineAsync(timeout.Token);
 string? sid=null;
 server.RunAsClient(()=>{
 using var actor=WindowsIdentity.GetCurrent(true);
 if(actor!=null&&Elevated(actor)&&!new WindowsPrincipal(actor).IsInRole(new SecurityIdentifier(WellKnownSidType.NetworkSid,null)))sid=actor.User?.Value;
 });
 var result=sid!=null&&name is {Length:>0 and <=48}?reset(name,sid):Localization.Text("Odmowa dostępu.","Access denied.");
 await writer.WriteLineAsync(result.AsMemory(),timeout.Token);
 }catch(Exception e)when(e is IOException or OperationCanceledException or UnauthorizedAccessException or Microsoft.Data.Sqlite.SqliteException){
 Console.Error.WriteLine(Localization.Text("Przerwano lokalną operację WebAuthn.","Local WebAuthn operation interrupted."));
 }finally{if(server.IsConnected)server.Disconnect();}
 }
 }
}
