using System.Buffers;
using Microsoft.AspNetCore.Connections;
using System.Net.NetworkInformation;
using Fido2NetLib;
using Fido2NetLib.Objects;
using Microsoft.AspNetCore.SignalR;
using Microsoft.Data.Sqlite;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using System.Text.Json;
using System.Threading.RateLimiting;
using NSec.Cryptography;
using Microsoft.Extensions.FileProviders;
using System.Collections.Concurrent;

if(!OperatingSystem.IsWindows())throw new PlatformNotSupportedException();
var cfg=JsonSerializer.Deserialize<Config>(File.ReadAllText("config.json"))!;
if(cfg.language is not ("pl" or "en"))cfg=cfg with{language="en"};
var test=Environment.GetEnvironmentVariable("TSM_TEST")=="1";
var port=test?18443:cfg.port;
var dir=test?"testdata":"data";

if(args.Length>0&&args[0] is "crl-check" or "crl-root" or "crl-issuer"){cfg.Validate();Crl.Run(args,cfg);return;}
var file=dir+"/users.json";
if(args.Length>0&&args[0] is "delegate" or "delegate-domain" or "renew"){Authority.Issue(args[0],cfg,dir);return;}
if(args is ["webauthn","reset",var account]){Environment.ExitCode=Recovery.Run(dir,account);return;}
if(args.Length>0&&args[0] is "recover-fido" or "webauthn"){Console.Error.WriteLine(Localization.Text("tsm.cmd webauthn reset NAZWA","tsm.cmd webauthn reset NAME"));Environment.ExitCode=2;return;}
cfg.Validate();
if(args.Length>0){Local.Run(args,cfg,dir,JsonSerializer.Deserialize<List<User>>(File.ReadAllText(file))!);return;}
using var lease=new FileStream(dir+"/server.lock",FileMode.OpenOrCreate,FileAccess.ReadWrite,FileShare.None);
var users=JsonSerializer.Deserialize<List<User>>(File.ReadAllText(file))!;
using var cert=X509CertificateLoader.LoadPkcs12FromFile(dir+"/server.pfx",null,X509KeyStorageFlags.EphemeralKeySet);
using var root=X509CertificateLoader.LoadCertificateFromFile("TSM-Root.cer");
var pending=new Dictionary<string,(string id,DateTime until)>();
var origins=cfg.names.Select(n=>new UriBuilder("https",n,port).Uri.GetLeftPart(UriPartial.Authority)).ToArray();
var builder=WebApplication.CreateBuilder(args);
builder.Logging.ClearProviders();
builder.WebHost.UseNamedPipes(o=>o.CurrentUserOnly=true);
var proxyProof=Encoding.ASCII.GetBytes("TSM HTTPS "+(Environment.GetEnvironmentVariable("TSM_TLS_SECRET")??throw new InvalidOperationException())+"\n");
builder.WebHost.ConfigureKestrel(k=>{k.AddServerHeader=false;k.Limits.MaxRequestBodySize=65536;k.ListenNamedPipe(Environment.GetEnvironmentVariable("TSM_PIPE")!,l=>l.Use(next=>async connection=>{
 var reader=connection.Transport.Input;
 using var timeout=new CancellationTokenSource(TimeSpan.FromSeconds(5));
 var result=await reader.ReadAtLeastAsync(proxyProof.Length,timeout.Token);
 var buf=result.Buffer;
 if(buf.Length<proxyProof.Length||!CryptographicOperations.FixedTimeEquals(buf.Slice(0,proxyProof.Length).ToArray(),proxyProof)){connection.Abort();return;}
 reader.AdvanceTo(buf.GetPosition(proxyProof.Length));
 await next(connection);
}));});
using var endpoint = cfg.endpoint.enabled ? new Endpoint(cfg.endpoint, dir, () => cfg.endpoint.enabled) : null;
if (endpoint != null) builder.WebHost.ConfigureKestrel(endpoint.Listen);
builder.Services.AddSignalR(o=>o.MaximumReceiveMessageSize=1024);
builder.Services.AddRateLimiter(o=>{
 o.RejectionStatusCode=429;
 o.GlobalLimiter=PartitionedRateLimiter.Create<HttpContext,string>(c=>{
 if(c.Request.Path=="/upload"||c.Request.Path=="/download")return RateLimitPartition.GetFixedWindowLimiter("files",_=>new FixedWindowRateLimiterOptions{PermitLimit=30,Window=TimeSpan.FromMinutes(1)});
 var login=c.Request.Path=="/challenge"||c.Request.Path=="/login";
 return RateLimitPartition.GetFixedWindowLimiter(c.Connection.RemoteIpAddress+"-"+login,_=>new FixedWindowRateLimiterOptions{PermitLimit=login?30:500,Window=TimeSpan.FromMinutes(1)});
 });
});
var app=builder.Build();
var hub=app.Services.GetRequiredService<IHubContext<Updates>>();
var gate=Updates.Gate;
var sessions=new Dictionary<string,(string id,DateTime until)>();
var challenges=new Dictionary<string,(string id,int version,DateTime until)>();
const string cookie="__Host-tsm";
string RandomToken()=>Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
User? Current(HttpContext c){
 var token=c.Request.Cookies[cookie]??"";
 return sessions.TryGetValue(token,out var v)&&v.until>DateTime.UtcNow?users.Find(u=>u.id==v.id&&u.status=="Active"):null;
}
void Drop(string token){
 sessions.Remove(token);
 foreach(var pair in Updates.Live.Where(x=>x.Value.token==token)){
 Updates.Live.TryRemove(pair.Key,out _);pair.Value.ctx.Abort();
 }
}
var steps=new Dictionary<string,(string uid,DateTime until,object opts,string action,string member,string name,string rp, LoginPin? pin)>();
using var timer=new Timer(_=>{lock(gate){
 foreach(var t in steps.Where(x=>x.Value.until<=DateTime.UtcNow).Select(x=>x.Key).ToArray())steps.Remove(t);
 foreach(var t in pending.Where(x=>x.Value.until<=DateTime.UtcNow).Select(x=>x.Key).ToArray())pending.Remove(t);
 foreach(var t in sessions.Where(x=>x.Value.until<=DateTime.UtcNow).Select(x=>x.Key).ToArray())Drop(t);
 foreach(var t in challenges.Where(x=>x.Value.until<=DateTime.UtcNow).Select(x=>x.Key).ToArray())challenges.Remove(t);
}},null,10000,10000);
using var db=new SqliteConnection("Data Source="+dir+"/messages.db");
db.Open();
using(var schema=db.CreateCommand()){
 schema.CommandText="CREATE TABLE IF NOT EXISTS msg(id TEXT UNIQUE,sender TEXT,recipient TEXT,sv INTEGER,rv INTEGER,cipher TEXT,ts INTEGER); CREATE INDEX IF NOT EXISTS pair ON msg(sender,recipient)";
 schema.ExecuteNonQuery();
}
SqliteCommand Q(string sql,params object[] values){
 var cmd=db.CreateCommand();cmd.CommandText=sql;
 for(int i=0;i<values.Length;i++)cmd.Parameters.AddWithValue("$"+i,values[i]);return cmd;
}
int Exec(string sql,params object[] values){using var q=Q(sql,values);return q.ExecuteNonQuery();}
List<string[]> Rows(string sql,params object[] values){
 using var q=Q(sql,values);using var r=q.ExecuteReader();var list=new List<string[]>();
 while(r.Read())list.Add(Enumerable.Range(0,r.FieldCount).Select(i=>r[i].ToString()!).ToArray());
 return list;
}
Exec("""
BEGIN IMMEDIATE;
CREATE TABLE IF NOT EXISTS rooms(id TEXT PRIMARY KEY,name TEXT,owner TEXT);
CREATE TABLE IF NOT EXISTS members(room TEXT,uid TEXT,PRIMARY KEY(room,uid));
CREATE TABLE IF NOT EXISTS delivery(mid TEXT,uid TEXT,level INTEGER DEFAULT 0,PRIMARY KEY(mid,uid));
CREATE INDEX IF NOT EXISTS inbox ON delivery(uid,level);
CREATE TABLE IF NOT EXISTS audience(mid TEXT PRIMARY KEY,roster TEXT);
CREATE TABLE IF NOT EXISTS activity(uid TEXT PRIMARY KEY,ts INTEGER);
CREATE TABLE IF NOT EXISTS failures(uid TEXT PRIMARY KEY,n INTEGER,until INTEGER);
INSERT OR IGNORE INTO delivery(mid,uid,level) SELECT id,sender,2 FROM msg;
INSERT OR IGNORE INTO delivery(mid,uid) SELECT id,recipient FROM msg WHERE recipient!='global' AND recipient NOT LIKE 'g-%';
COMMIT;
""");
Exec("""
CREATE TABLE IF NOT EXISTS credentials(cid TEXT PRIMARY KEY,uid TEXT,pub TEXT,counter INTEGER,name TEXT,created INTEGER,used INTEGER);
CREATE TABLE IF NOT EXISTS recovery(uid TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS recovery_audit(uid TEXT,actor TEXT,ts INTEGER,removed INTEGER);
CREATE TABLE IF NOT EXISTS policy(uid TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS files(mid TEXT PRIMARY KEY,size INTEGER);
""");
Exec("CREATE TABLE IF NOT EXISTS credential_scope(cid TEXT PRIMARY KEY,rp TEXT NOT NULL,origin TEXT NOT NULL,source TEXT NOT NULL)");
string RpOrigin(string rp)=>new UriBuilder("https",rp,port).Uri.GetLeftPart(UriPartial.Authority);
if(test)cfg=cfg with{allowedOrigins=[RpOrigin(cfg.rp)]};
var primary=cfg.allowedOrigins.Single();
var legacy=RpOrigin("localhost");
var verifiers=new Dictionary<string,Fido2>();
string[] OriginsForRp(string rp)=>[rp=="localhost"?legacy:primary];
foreach(var rp in new[]{cfg.rp,"localhost"}.Distinct()){
 verifiers[rp]=new Fido2(new Fido2Configuration{RPID=rp,RPName="TSM",Origins=OriginsForRp(rp).ToHashSet(StringComparer.Ordinal)});
}
// The only RP configured before this installation's migration was localhost.
// Never infer a credential's scope from a request or clientDataJSON.
Exec("INSERT OR IGNORE INTO credential_scope SELECT cid,$0,$1,'prior-config' FROM credentials","localhost",legacy);
string AccountRp(string uid){
 var values=Rows("SELECT DISTINCT s.rp FROM credentials c JOIN credential_scope s ON c.cid=s.cid WHERE c.uid=$0",uid);
 return values.Count==0?cfg.rp:values.Single()[0];
}
string SafeOrigin(string? input)=>input!=null&&origins.Contains(input)?input:string.IsNullOrEmpty(input)?"absent":"unrecognized";
void TraceFido(HttpContext c,string step,string rp,string outcome,string? client=null,bool? hashMatch=null,Exception? ex=null){
 try{
 var code=ex?.GetType().GetProperty("Code")?.GetValue(ex) as Enum;
 var line=JsonSerializer.Serialize(new{utc=DateTime.UtcNow,step,outcome,rp,expectedOrigin=RpOrigin(rp),
 origin=SafeOrigin(c.Request.Headers.Origin.ToString()),hostOrigin=SafeOrigin(c.Request.Scheme+"://"+c.Request.Host.Value),clientOrigin=SafeOrigin(client),
 tls=c.Request.IsHttps,forwardedIgnored=c.Items.ContainsKey("ignoredProto"),rpIdHashValid=hashMatch,
 exception=ex?.GetType().FullName,libraryCode=code?.ToString(),cause=ex?.InnerException?.GetType().FullName});
 var path=dir+"/webauthn.log";
 if(File.Exists(path)&&new FileInfo(path).Length>2097152)File.Move(path,path+".1",true);
 File.AppendAllText(path,line+Environment.NewLine);
 }catch(Exception err)when(err is IOException or UnauthorizedAccessException){Console.Error.WriteLine(Localization.Text("Dziennik diagnostyczny WebAuthn jest niedostępny.","WebAuthn diagnostic log unavailable."));}
}


bool Required(string uid)=>Rows("SELECT uid FROM policy WHERE uid IN ('*',$0) UNION ALL SELECT uid FROM recovery WHERE uid=$0",uid).Count>0;
List<string[]> Credentials(string uid)=>Rows("SELECT cid,pub,counter,name,created,used FROM credentials WHERE uid=$0",uid);
IResult Finish(User u,HttpContext c,string action,string member,string name,bool verified,LoginPin? deferredPin=null){
 var keys=Credentials(u.id);
 bool need=Required(u.id);
 bool enrolled=keys.Count>0;
 var origin=c.Request.Headers.Origin.ToString();
 var rp=AccountRp(u.id);
 if(!verifiers.TryGetValue(rp,out var web))return Results.StatusCode(403);
 if((need||enrolled||action!="")&&!OriginsForRp(rp).Contains(origin,StringComparer.Ordinal)){
 TraceFido(c,"before-options",rp,"origin-rejected");
 return Results.Json(new{rpOrigin=RpOrigin(rp)},statusCode:421);
 }
 if(action!=""&&action!="add"&&action!="remove")return Results.BadRequest();
 if(action!=""&&Current(c)?.id!=u.id)return Results.StatusCode(403);
 var descriptors=keys.Select(k=>new PublicKeyCredentialDescriptor(Convert.FromBase64String(k[0]))).ToList();
 string ticket=RandomToken();
 if(enrolled&&!verified){
 if(deferredPin==null)return Results.StatusCode(403);
 var options=web.GetAssertionOptions(new GetAssertionOptionsParams{AllowedCredentials=descriptors,UserVerification=UserVerificationRequirement.Required});
 steps[ticket]=(u.id,DateTime.UtcNow.AddMinutes(2),options,action,member,name,rp,deferredPin);
 TraceFido(c,"get",rp,"options");
 return Results.Json(new{ticket,expectedOrigin=RpOrigin(rp),kind="get",options});
 }
 if(deferredPin!=null&&!verified)return Results.StatusCode(403);
 if(action=="remove"){
 if(!verified||keys.Count<=1||Exec("DELETE FROM credentials WHERE uid=$0 AND cid=$1",u.id,member)!=1)return Results.BadRequest();
 Exec("DELETE FROM credential_scope WHERE cid=$0",member);
 Audit(u.id,"fido-remove",u.id);Invalidate(u.id);return Results.Json(new{restart=true});
 }
 if(action=="add"||need&&!enrolled){
 if(string.IsNullOrWhiteSpace(name))name="Passkey";
 if(name.Length>50||keys.Count>=20)return Results.BadRequest();
 var options=web.RequestNewCredential(new RequestNewCredentialParams{
 User=new Fido2User{Id=Encoding.UTF8.GetBytes(u.id),Name=u.name,DisplayName=u.name},
 ExcludeCredentials=descriptors,AuthenticatorSelection=new AuthenticatorSelection{UserVerification=UserVerificationRequirement.Required,ResidentKey=ResidentKeyRequirement.Preferred},
 AttestationPreference=AttestationConveyancePreference.None});
 steps[ticket]=(u.id,DateTime.UtcNow.AddMinutes(2),options,action,member,name,rp,null);
 TraceFido(c,"create",rp,"options");
 return Results.Json(new{ticket,expectedOrigin=RpOrigin(rp),kind="create",options});
 }
 Exec("INSERT OR REPLACE INTO activity VALUES($0,unixepoch())",u.id);
 var token=RandomToken();sessions[token]=(u.id,DateTime.UtcNow.AddHours(8));
 c.Response.Cookies.Append(cookie,token,new CookieOptions{HttpOnly=true,Secure=true,SameSite=SameSiteMode.Strict,Path="/"});
 return Results.Json(new{id=u.id});
}
IResult WebStep(Input x,HttpContext c,User? u){
 var denied=Results.StatusCode(403);
 if(!steps.Remove(x.ticket??"",out var stage)||stage.until<=DateTime.UtcNow||u?.status!="Active"||stage.uid!=u.id){
 TraceFido(c,"response",cfg.rp,"invalid-or-expired-step");return denied;
 }
 var rp=stage.rp;
 var phase=stage.opts is AssertionOptions?"get":"create";
 if(rp!=AccountRp(u.id)||!verifiers.TryGetValue(rp,out var web)||!OriginsForRp(rp).Contains(c.Request.Headers.Origin.ToString(),StringComparer.Ordinal)){
 TraceFido(c,phase,rp,"origin-or-scope-rejected");return denied;
 }
 if(x.action=="browser-error"){
 TraceFido(c,phase,rp,x.name is "SecurityError" or "NotAllowedError" or "InvalidStateError" or "AbortError" or "NotSupportedError"?x.name:"browser-error");return denied;
 }
 string? client=null;bool? match=null;
 if(stage.action!=""&&Current(c)?.id!=u.id)return denied;
 try{
 var opt=new JsonSerializerOptions(JsonSerializerDefaults.Web);
 var reply=x.response.GetProperty("response");
 byte[] Field(string field)=>Microsoft.AspNetCore.WebUtilities.WebEncoders.Base64UrlDecode(reply.GetProperty(field).GetString()!);
 using var json=JsonDocument.Parse(Field("clientDataJSON"));
 client=json.RootElement.GetProperty("origin").GetString();
 if(!OriginsForRp(rp).Contains(client,StringComparer.Ordinal)){TraceFido(c,phase,rp,"client-origin-rejected",client);return denied;}
 if(stage.opts is AssertionOptions get){
 var authData=Field("authenticatorData");
 match=authData.Length>=32&&CryptographicOperations.FixedTimeEquals(authData.AsSpan(0,32),SHA256.HashData(Encoding.UTF8.GetBytes(rp)));
 // Diagnostic comparison only. Fido2NetLib must validate the full assertion.
 var response=x.response.Deserialize<AuthenticatorAssertionRawResponse>(opt)!;
 var id=Convert.ToBase64String(response.RawId);
 var key=Credentials(u.id).SingleOrDefault(k=>k[0]==id);
 if(key==null){TraceFido(c,phase,rp,"unknown-credential",client,match);return denied;}
 var verified=web.MakeAssertionAsync(new MakeAssertionParams{
 AssertionResponse=response,OriginalOptions=get,StoredPublicKey=Convert.FromBase64String(key[1]),StoredSignatureCounter=uint.Parse(key[2]),
 IsUserHandleOwnerOfCredentialIdCallback=(p,ct)=>Task.FromResult(p.UserHandle.SequenceEqual(Encoding.UTF8.GetBytes(u.id))&&p.CredentialId.SequenceEqual(response.RawId))
 }).GetAwaiter().GetResult();
 if(match!=true){TraceFido(c,phase,rp,"hash-rejected",client,match);return denied;}
 TraceFido(c,phase,rp,"verified",client,match);
 Exec("UPDATE credentials SET used=unixepoch(),counter=$1 WHERE cid=$0",id,verified.SignCount);
 // Only a valid assertion for this consumed step can reach PIN verification.
 if(stage.pin is not { } pin || WaitPin(u.id) || !Verify(u,pin.Value))return denied;
 if(!UpdateTemporaryPin(u,pin.Value,pin.Next))return denied;
 return Finish(users.Single(a=>a.id==u.id),c,stage.action,stage.member,stage.name,true);
 }
 var created=web.MakeNewCredentialAsync(new MakeNewCredentialParams{
 OriginalOptions=(CredentialCreateOptions)stage.opts,AttestationResponse=x.response.Deserialize<AuthenticatorAttestationRawResponse>(opt)!,
 IsCredentialIdUniqueToUserCallback=(p,ct)=>Task.FromResult(Rows("SELECT cid FROM credentials WHERE cid=$0",Convert.ToBase64String(p.CredentialId)).Count==0)
 }).GetAwaiter().GetResult();
 using var registration=db.BeginTransaction();
 Exec("INSERT INTO credentials VALUES($0,$1,$2,$3,$4,unixepoch(),NULL)",Convert.ToBase64String(created.Id),u.id,Convert.ToBase64String(created.PublicKey),created.SignCount,stage.name);
 Exec("INSERT OR REPLACE INTO credential_scope VALUES($0,$1,$2,'registration')",Convert.ToBase64String(created.Id),rp,client);
 TraceFido(c,phase,rp,"registered",client);
 Exec("DELETE FROM recovery WHERE uid=$0",u.id);registration.Commit();
 Invalidate(u.id);Audit(u.id,"fido-add",u.id);
 return Results.Json(new{restart=true});
 }catch(Exception ex){TraceFido(c,phase,rp,"rejected",client,match,ex);return denied;}
}

void Save(User u){
 var copy=users.ToList();copy[copy.FindIndex(a=>a.id==u.id)]=u;
 File.WriteAllText(file+".tmp",JsonSerializer.Serialize(copy));File.Move(file+".tmp",file,true);users=copy;
}
void Audit(string actor,string action,string id)=>File.AppendAllText(dir+"/audit.log",$"{DateTime.UtcNow:O} {actor} {action} {id}\n");
void Invalidate(string id){
 foreach(var step in steps.Where(k=>k.Value.uid==id).ToArray())steps.Remove(step.Key);
 foreach(var t in pending.Where(p=>p.Value.id==id).Select(p=>p.Key).ToArray())pending.Remove(t);
 foreach(var t in challenges.Where(p=>p.Value.id==id).Select(p=>p.Key).ToArray())challenges.Remove(t);
 foreach(var t in sessions.Where(p=>p.Value.id==id).Select(p=>p.Key).ToArray())Drop(t);
}
string[] Members(string room)=>Rows("SELECT uid FROM members WHERE room=$0",room).Select(r=>r[0]).ToArray();
void Signal(IEnumerable<string> ids,string method="refresh",object? data=null){
 var selected=Updates.Live.Where(p=>ids.Contains(p.Value.uid)).Select(p=>p.Key).ToArray();
 _=hub.Clients.Clients(selected).SendAsync(method,data);
}
bool WaitPin(string id)=>Rows("SELECT uid FROM failures WHERE uid=$0 AND until>unixepoch()",id).Count!=0;
bool Verify(User u,string pin){
 if(Pins.Check(u.hash,pin)){Exec("DELETE FROM failures WHERE uid=$0",u.id);return true;}
 Exec("INSERT INTO failures VALUES($0,1,unixepoch()+2) ON CONFLICT(uid) DO UPDATE SET n=n+1,until=unixepoch()+(1 << min(n+1,9))",u.id);
 return false;
}
bool UpdateTemporaryPin(User user,string pin,string next){
 if(!user.temporary)return true;
 if(!Pins.Valid(next)||next==pin)return false;
 Save(user with{hash=Pins.Hash(next),temporary=false});
 Invalidate(user.id);
 Audit(user.id,"change",user.id);
 return true;
}
bool CheckPackets(string cipher,User[] audience){
 try{
 var bytes=Convert.FromBase64String(cipher.Split("\n\n")[1].Split("\n=")[0].Split("-----")[0]);
 int pos=0;
 var keys=audience.Select(u=>{
 var p=Convert.FromBase64String(u.pgp);
 int i=0;while(i<p.Length){
 int tag=p[i++],len=p[i++];if(len>=192)len=(len-192)*256+p[i++]+192;
 if(tag==206)return Convert.ToHexString(SHA256.HashData(new byte[]{155,0,0,0,42}.Concat(p.Skip(i).Take(42)).ToArray())[..8]);
 i+=len;
 }
 throw new FormatException();
 }).ToList();
 while(bytes[pos]==193){
 if(bytes[pos+1]!=84||bytes[pos+2]!=3||bytes[pos+11]!=25||!keys.Remove(Convert.ToHexString(bytes,pos+3,8)))return false;
 pos+=86;
 }
 if(keys.Count!=0||bytes[pos++]!=210)return false;
 int len=bytes[pos++];
 if(len==255){len=System.Buffers.Binary.BinaryPrimitives.ReadInt32BigEndian(bytes.AsSpan(pos,4));pos+=4;}
 else if(len>=224)return false;
 else if(len>=192)len=(len-192)*256+bytes[pos++]+192;
 return len>32&&bytes.Length-pos==len&&bytes[pos] is 1 or 2;
 }catch{return false;}
}

var uploads=new SemaphoreSlim(2);
app.Use(async(c,next)=>{
 if (endpoint?.OnDevicePort(c) == true) { await endpoint.ServeDevice(c); return; }
 // Only the authenticated TLS pipe reaches this middleware. Never trust client forwarding headers.
 if(c.Request.Headers.ContainsKey("X-Forwarded-Proto")||c.Request.Headers.ContainsKey("Forwarded"))c.Items["ignoredProto"]=true;
 c.Request.Headers.Remove("X-Forwarded-Proto");
 c.Request.Headers.Remove("Forwarded");
 c.Request.Scheme=Uri.UriSchemeHttps;
 var origin=c.Request.Scheme+"://"+c.Request.Host.Value;
 var r=c.Request;var h=c.Response.Headers;
 h["Content-Security-Policy"]="default-src 'self'; connect-src 'self' "+origin.Replace("https://","wss://")+"; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";
 h["X-Content-Type-Options"]="nosniff";h["Cache-Control"]="no-store";h["Referrer-Policy"]="no-referrer";
 if(!origins.Contains(origin)||(r.Headers.Origin.Count>0&&r.Headers.Origin.ToString()!=origin)||
 (r.Method!="GET"&&r.Headers.Origin.ToString()!=origin)||(r.Headers["Sec-Fetch-Site"]=="cross-site")){
 if(r.Path=="/pin"||r.Path=="/webauthn")TraceFido(c,"proxy",cfg.rp,"origin-rejected");
 c.Response.StatusCode=403;return;
 }
 if(r.Path.StartsWithSegments("/updates")){
 lock(gate){
 var u=Current(c);
 if(u==null||r.Headers.Origin.ToString()!=origin){c.Response.StatusCode=401;return;}
 c.Items["uid"]=u.id;c.Items["token"]=r.Cookies[cookie];c.Items["check"]=(Func<bool>)(()=>Current(c)!=null);
 }
 }
 if(r.Path=="/upload"){
 lock(gate){if(Current(c)==null){c.Response.StatusCode=401;return;}}
 if(!await uploads.WaitAsync(0)){c.Response.StatusCode=429;return;}
 try{
 c.Features.Get<Microsoft.AspNetCore.Http.Features.IHttpMaxRequestBodySizeFeature>()!.MaxRequestBodySize=(cfg.maxMB*1024L*1024+65536)*15/10;
 await next();
 }finally{uploads.Release();}
 return;
 }
 await next();
});
app.UseRateLimiter();
var provider=new PhysicalFileProvider(Path.GetFullPath("wwwroot"));
app.UseDefaultFiles(new DefaultFilesOptions{FileProvider=provider});
app.UseStaticFiles(new StaticFileOptions{FileProvider=provider});
app.UseRouting();
app.MapHub<Updates>("/updates",o=>o.Transports=Microsoft.AspNetCore.Http.Connections.HttpTransportType.WebSockets);
app.MapGet("/locale",()=>Results.Json(new{
 language=cfg.language is "pl" or "en"?cfg.language:"en"
}));
endpoint?.MapAdmin(app, c => { lock(gate) return Current(c); });
app.MapPost("/{op}",(string op,Input x,HttpContext c)=>{
 lock(gate){
 if(x is null||x.id is null||x.nonce is null||x.signature is null||x.auth is null||x.pgp is null||x.cipher is null)return Results.BadRequest();
 try{return Handle(op,x,c);}catch(FormatException){return Results.BadRequest();}catch(ArgumentException){return Results.BadRequest();}
 }
});
IResult Handle(string op,Input x,HttpContext c){
 var bad=Results.BadRequest();var denied=Results.StatusCode(403);
 var now=DateTime.UtcNow;
 var target=users.Find(u=>u.id==x.id);
 foreach(var step in steps.Where(k=>k.Value.until<=now).ToArray())steps.Remove(step.Key);
 if(op=="webauthn")return WebStep(x,c,target);
 if(op=="challenge"){
 var nonce=RandomToken();
 challenges[nonce]=(x.id,target?.version??0,now.AddSeconds(60));
 return Results.Json(new{nonce});
 }
 if(op=="login"){
 if(!challenges.Remove(x.nonce,out var ch)||ch.until<=now||ch.id!=x.id||target?.status!="Active"||target.version!=ch.version)return denied;
 var alg=SignatureAlgorithm.Ed25519;
 var pk=NSec.Cryptography.PublicKey.Import(alg,Convert.FromBase64String(target.auth),KeyBlobFormat.RawPublicKey);
 if(!alg.Verify(pk,Encoding.UTF8.GetBytes(x.nonce),Convert.FromBase64String(x.signature)))return denied;
 if(target.hash==""){
 var path=Pins.Setup(dir,target);
 if(!File.Exists(path))return Results.StatusCode(428);
 target=target with{hash=File.ReadAllText(path)};Save(target);File.Delete(path);Audit(target.id,"setup",target.id);
 }
 if(Credentials(x.id).Count==0&&WaitPin(x.id))return Results.StatusCode(429);
 var ticket=RandomToken();pending[ticket]=(x.id,now.AddMinutes(2));
 return Results.Json(new{ticket,target.temporary});
 }
 if(op=="pin"){
 if(!pending.Remove(x.ticket??"",out var p)||p.until<=now||target?.status!="Active"||target.id!=p.id)return denied;
 if(Credentials(target.id).Count>0)
 return Finish(target,c,x.action,x.member,x.name,false,new LoginPin(x.pin??"",x.next??""));
 if(WaitPin(x.id))return Results.StatusCode(429);
 if(!Verify(target,x.pin))return denied;
 if(!UpdateTemporaryPin(target,x.pin,x.next))return bad;
 return Finish(users.Single(u=>u.id==x.id),c,x.action,x.member,x.name,false);
 }
 var me=Current(c);
 if(me==null)return Results.Unauthorized();
 var admin=me.role=="Admin";
 if(op=="logout"){Exec("INSERT OR REPLACE INTO activity VALUES($0,unixepoch())",me.id);Drop(c.Request.Cookies[cookie]!);return Results.Ok();}
 if(op=="change"){
 if(!Pins.Valid(x.next)||x.next==x.pin)return bad;
 if(WaitPin(me.id))return Results.StatusCode(429);
 if(!Verify(me,x.pin))return denied;
 Save(me with{hash=Pins.Hash(x.next)});Invalidate(me.id);Audit(me.id,"change",me.id);return Results.Ok();
 }
 if(op!="state"&&op!="history"&&op!="audit"&&op!="stats")Exec("INSERT OR REPLACE INTO activity VALUES($0,unixepoch())",me.id);
 if(op=="state"){
 foreach(var kv in Updates.Seen.ToArray())if(Updates.Seen.TryRemove(kv.Key,out var ts))Exec("INSERT OR REPLACE INTO activity VALUES($0,$1)",kv.Key,ts);
 var groups=Rows("SELECT * FROM rooms").Select(r=>new{id=r[0],name=r[1],owner=r[2],members=Members(r[0])}).Where(g=>admin||g.members.Contains(me.id)).ToArray();
 var unread=Rows("SELECT CASE WHEN m.recipient=$0 THEN m.sender ELSE m.recipient END AS room,count(*) FROM msg m JOIN delivery d ON m.id=d.mid WHERE d.uid=$0 AND d.level<2 GROUP BY room",me.id).ToDictionary(r=>r[0],r=>int.Parse(r[1]));
 foreach(var k in unread.Keys.ToArray())if(k.StartsWith("g-")&&!groups.Any(g=>g.id==k&&g.members.Contains(me.id)))unread.Remove(k);
 return Results.Json(new{me=me.id,groups,unread,cfg.maxMB,endpoint=endpoint!=null&&cfg.endpoint.enabled&&admin,language=cfg.language is "pl" or "en"?cfg.language:"en",rp=AccountRp(me.id),required=Required(me.id),credentials=Credentials(me.id).Select(k=>new{id=k[0],name=k[3],created=k[4],used=k[5]}).ToArray(),last=Rows("SELECT * FROM activity").ToDictionary(r=>r[0],r=>r[1]),
 users=users.Where(u=>(admin||u.status=="Active")&&u.status!="Deleted").Select(u=>new{u.id,u.name,u.auth,u.pgp,u.fingerprint,u.version,u.role,u.status}).ToArray(),online=Updates.Live.Values.Select(v=>v.uid).Distinct().ToArray()});
 }
 if(op=="group"){
 if(x.action is "create" or "rename"&&(string.IsNullOrWhiteSpace(x.name)||x.name.Length>48||x.name.Any(char.IsControl)))return bad;
 string room=x.id;
 using var tx=db.BeginTransaction();
 if(x.action=="create"){
 room="g-"+Guid.NewGuid();Exec("INSERT INTO rooms VALUES($0,$1,$2)",room,x.name,me.id);
 Exec("INSERT INTO members VALUES($0,$1)",room,me.id);
 }else{
 var owner=Rows("SELECT owner FROM rooms WHERE id=$0",room).FirstOrDefault()?[0];
 var ids=Members(room);
 if(owner==null||(!admin&&owner!=me.id&&!(x.action=="leave"&&ids.Contains(me.id))))return denied;
 switch(x.action){
 case "rename":Exec("UPDATE rooms SET name=$1 WHERE id=$0",room,x.name);break;
 case "add" when users.Any(u=>u.id==x.member&&u.status=="Active"):Exec("INSERT OR IGNORE INTO members VALUES($0,$1)",room,x.member);break;
 case "leave":case "remove":
 var uid=x.action=="leave"?me.id:x.member;
 if(uid==owner){
 var next=ids.FirstOrDefault(id=>id!=owner&&users.Any(u=>u.id==id&&u.status=="Active"));
 if(next==null)return bad;
 Exec("UPDATE rooms SET owner=$1 WHERE id=$0",room,next);
 }
 if(Exec("DELETE FROM members WHERE room=$0 AND uid=$1",room,uid)==0)return bad;break;
 case "delete":Exec("DELETE FROM rooms WHERE id=$0",room);Exec("DELETE FROM members WHERE room=$0",room);break;
 default:return bad;
 }
 }
 tx.Commit();Audit(me.id,"group-"+x.action,room+(x.action is "add" or "remove"?" "+x.member:""));
 _=hub.Clients.All.SendAsync("refresh");return Results.Json(new{id=room});
 }
 if(op is "upload" or "download" or "history" or "send" or "typing" or "ack"){
 var multi=x.id=="global"||x.id.StartsWith("g-");
 var members=Members(x.id);
 if(multi?x.id!="global"&&!members.Contains(me.id):target?.status!="Active"||target.id==me.id)return denied;
 var audience=users.Where(u=>u.status=="Active"&&(x.id=="global"||(multi?members.Contains(u.id):u.id==me.id||u.id==x.id))).OrderBy(u=>u.id,StringComparer.Ordinal).ToArray();
 var ids=audience.Select(u=>u.id).ToArray();
 if(op=="typing"){Signal(ids.Where(id=>id!=me.id),"typing",new{room=multi?x.id:me.id,uid=me.id});return Results.Ok();}
 var filter=multi?"m.recipient=$1":"((m.sender=$0 AND m.recipient=$1) OR (m.sender=$1 AND m.recipient=$0))";
 if(op=="ack"){
 if(x.ids==null||x.ids.Length>500||x.action is not ("read" or "received"))return bad;
 int changed=0,level=x.action=="read"?2:1;
 using var tx=db.BeginTransaction();
 foreach(var mid in x.ids)if(Guid.TryParse(mid,out _))changed+=Exec("UPDATE delivery SET level=$2 WHERE uid=$0 AND level<$2 AND mid=$3 AND EXISTS(SELECT 1 FROM msg m WHERE m.id=$3 AND "+filter+")",me.id,x.id,level,mid);
 tx.Commit();if(changed>0)Signal(ids);return Results.Ok();
 }
 if(op=="download"){
 var fileRow=Rows("SELECT m.cipher FROM msg m JOIN delivery d ON d.mid=m.id JOIN files f ON f.mid=m.id WHERE d.uid=$0 AND m.id=$2 AND "+filter,me.id,x.id,x.mid);
 return fileRow.Count==1?Results.Text(fileRow[0][0]):denied;
 }
 if(op=="history"){
 var rows=Rows("SELECT m.id,m.sender,m.recipient,m.sv,m.rv,CASE WHEN f.mid IS NULL THEN m.cipher ELSE '' END,m.ts,coalesce(a.roster,''),coalesce(f.size,0) FROM msg m LEFT JOIN files f ON f.mid=m.id JOIN delivery d ON d.mid=m.id LEFT JOIN audience a ON a.mid=m.id WHERE d.uid=$0 AND "+filter+" ORDER BY m.rowid",me.id,x.id);
 return Results.Json(rows.Select(r=>new{id=r[0],sender=r[1],recipient=r[2],sv=int.Parse(r[3]),rv=int.Parse(r[4]),cipher=r[5],ts=long.Parse(r[6]),roster=r[7],size=int.Parse(r[8]),acks=Rows("SELECT uid,level FROM delivery WHERE mid=$0",r[0]).ToDictionary(a=>a[0],a=>int.Parse(a[1]))}).ToArray());
 }
 var roster=multi?string.Join(",",audience.Select(u=>u.id+":"+u.version+":"+u.fingerprint)):"";
 if(x.sv!=me.version||x.rv!=(multi?0:target!.version)||x.roster!=roster||!Guid.TryParseExact(x.mid,"D",out _)||!x.cipher.StartsWith("-----BEGIN PGP MESSAGE-----\n")||!x.cipher.TrimEnd().EndsWith("-----END PGP MESSAGE-----")||!CheckPackets(x.cipher,audience))return bad;
 if(op=="upload"){
 if(x.cipher.Length>(cfg.maxMB*1048576L+65536)*1.36)return Results.StatusCode(413);
 if(long.Parse(Rows("SELECT coalesce(sum(size),0) FROM files")[0][0])+x.cipher.Length>cfg.quotaMB*1048576L)return Results.StatusCode(507);
 }
 using(var tx=db.BeginTransaction()){
 if(op=="upload"&&Exec("INSERT OR IGNORE INTO files VALUES($0,$1)",x.mid,x.cipher.Length)!=1)return Results.Conflict();
 if(Exec("INSERT OR IGNORE INTO msg VALUES($0,$1,$2,$3,$4,$5,unixepoch())",x.mid,me.id,x.id,x.sv,x.rv,x.cipher)!=1)return Results.Conflict();
 foreach(var id in ids)Exec("INSERT INTO delivery VALUES($0,$1,$2)",x.mid,id,id==me.id?2:0);
 Exec("INSERT INTO audience VALUES($0,$1)",x.mid,roster);tx.Commit();
 }
 Signal(ids);return Results.Ok();
 }
 if(!admin)return denied;
 if(op=="modules"){ if(x.name=="endpoint"&&x.action is ("on" or "off")){
 var enabled=x.action=="on";
 try { if(enabled) Endpoint.ValidateConfiguration(cfg.endpoint,dir); }
 catch (Exception e) when (e is ArgumentException or IOException or UnauthorizedAccessException or CryptographicException or InvalidOperationException) {
 return Results.Json(new{code="endpointConfiguration"},statusCode:409);
 }
 var next=cfg with{endpoint=cfg.endpoint with{enabled=enabled}};
 if(!test)WriteConfig(next);
 cfg=next;Audit(me.id,"module-"+x.action,"endpoint");_ = hub.Clients.All.SendAsync("refresh");return Results.Ok(new{restartRequired=true});
 }
 return bad;
 }
 if(op=="root")return Results.File(root.RawData,"application/pkix-cert","TSM-Root.cer");
 if(op=="policy"&&(x.id=="*"||target?.status=="Active")&&x.action is "require" or "optional"){
 if(x.action=="require")Exec("INSERT OR IGNORE INTO policy VALUES($0)",x.id);else Exec("DELETE FROM policy WHERE uid=$0",x.id);
 Audit(me.id,"fido-"+x.action,x.id);
 foreach(var user in users.Where(u=>x.id=="*"||u.id==x.id))Invalidate(user.id);
 return Results.Ok();
 }
 if(op=="renew"){
 var path=dir+"/renew.request";
 if(File.Exists(path)||File.GetLastWriteTimeUtc(dir+"/server.pfx")>now.AddSeconds(-30))return Results.StatusCode(429);
 File.WriteAllText(path,"");Audit(me.id,"tls-renew",me.id);return Results.Ok();
 }
 if(op=="network"&&x.action=="language"){
 if(x.id is not ("en" or "pl"))return bad;
 cfg=cfg with{language=x.id};
 if(!test){File.WriteAllText("config.json.new",JsonSerializer.Serialize(cfg));File.Move("config.json.new","config.json",true);}
 Audit(me.id,"language",x.id);_ = hub.Clients.All.SendAsync("refresh");return Results.Ok();
 }
 if(op=="network"&&!test){
 if(!System.Net.IPAddress.TryParse(x.id,out _)||x.name is null)return bad;
 if(x.action=="LAN"&&!NetworkInterface.GetAllNetworkInterfaces().Any(n=>n.GetIPProperties().UnicastAddresses.Any(a=>a.Address.ToString()==x.id&&a.PrefixLength==24)))return bad;
 var config=cfg with{mode=x.action,ip=x.id,dns=x.name};
 config.Validate();
 File.WriteAllText("config.json.new",JsonSerializer.Serialize(config));File.Move("config.json.new","config.json",true);
 Audit(me.id,"network",x.id);return Results.Ok();
 }
 if(op=="stats")return Results.Json(new{sessions=sessions.Values.Select(v=>new{v.id,v.until}).ToArray(),count=Rows("SELECT count(*) FROM msg")[0][0],accounts=users.Count(u=>u.status=="Active"),network=cfg,interfaces=Config.Interfaces(),policies=Rows("SELECT uid FROM policy").Select(k=>k[0]).ToArray(),certs=JsonSerializer.Deserialize<JsonElement>(File.ReadAllText(dir+"/tls.json")),ca=root.NotAfter,sha=root.GetCertHashString(HashAlgorithmName.SHA256)});

 if(op=="audit")return Results.Json(File.ReadLines(dir+"/audit.log").TakeLast(100).Reverse().ToArray());
 if(op!="manage"||!Guid.TryParseExact(x.id,"D",out _))return bad;
 var list=users.ToList();var action=x.action;string? temp=null;
 if(action=="kick"&&target!=null){Invalidate(target.id);Audit(me.id,action,target.id);return Results.Ok();}
 if(action=="reset"&&target!=null&&target.status!="Deleted"){
 Exec("DELETE FROM failures WHERE uid=$0",x.id);temp=Pins.Temp();Save(target with{hash=Pins.Hash(temp),temporary=true});Invalidate(target.id);
 Audit(me.id,action,target.id);return Results.Json(new{temp});
 }
 if(action=="create"||action=="rotate"){
 if((action=="create")!=(target==null)||Convert.FromBase64String(x.auth).Length!=32||x.pgp.Length>4096||!ValidPublic(Convert.FromBase64String(x.pgp))||users.Any(u=>u.auth==x.auth||u.pgp==x.pgp))return bad;
 var fp=Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(x.auth+"."+x.pgp)));
 var fresh=new User(x.id,target?.name??x.name,target?.role??"User",x.auth,x.pgp,fp,target?.status=="Blocked"?"Blocked":"Active",(target?.version??0)+1,target?.hash??Pins.Hash(temp=Pins.Temp()),target?.temporary??true);
 if(target==null)list.Add(fresh);else list[list.IndexOf(target)]=fresh;
 }else{
 if(target==null||target.status=="Deleted")return bad;
 var updated=action switch{
 "rename"=>target with{name=x.name},
 "role" when x.role is "User" or "Admin"=>target with{role=x.role},
 "block" when target.status=="Active"=>target with{status="Blocked"},
 "unblock" when target.status=="Blocked"=>target with{status="Active"},
 "revoke"=>target with{status="Revoked"},
 "delete"=>target with{status="Deleted",name="Deleted-"+target.id,auth="",pgp="",fingerprint="",hash=""},
 _=>null};
 if(updated==null)return bad;
 list[list.IndexOf(target)]=updated;
 }
 if(target?.status=="Deleted"||list.Any(u=>string.IsNullOrWhiteSpace(u.name)||u.name.Length>48||u.name!=u.name.Trim()||u.name.Any(char.IsControl))||list.Select(u=>u.name).Distinct(StringComparer.OrdinalIgnoreCase).Count()!=list.Count||!list.Any(u=>u.role=="Admin"&&u.status=="Active"))return bad;
 File.WriteAllText(file+".tmp",JsonSerializer.Serialize(list));File.Move(file+".tmp",file,true);users=list;
 if(action!="rename")Invalidate(x.id);
 if(action=="delete"){
 foreach(var room in Rows("SELECT room FROM members WHERE uid=$0",x.id)){
 Exec("DELETE FROM members WHERE uid=$0 AND room=$1",x.id,room[0]);
 var next=Members(room[0]).FirstOrDefault();
 if(next==null)Exec("DELETE FROM rooms WHERE id=$0",room[0]);
 else Exec("UPDATE rooms SET owner=$2 WHERE id=$0 AND owner=$1",room[0],x.id,next);
 }
 }
 _=hub.Clients.All.SendAsync("refresh");
 Audit(me.id,action,x.id);
 return Results.Json(new{temp});
}
bool ValidPublic(byte[] b){
 int i=0;
 foreach(int tag in new[]{6,2,13,2,14,2}){
 if(i+2>b.Length||b[i++]!=(192+tag))return false;
 int n=b[i++];if(n>=192){if(n>=224||i>=b.Length)return false;n=(n-192)*256+b[i++]+192;}
 if(i+n>b.Length||n==0)return false;
 if(tag is 6 or 14 &&(n!=42||b[i]!=6||b[i+5]!=(tag==6?27:25)))return false;
 i+=n;
 }
 return i==b.Length;
}
app.Lifetime.ApplicationStarted.Register(() =>
 Console.WriteLine(origins.First()+" TLS SHA256 "+cert.GetCertHashString(HashAlgorithmName.SHA256)));
_ = Task.Run(async()=>{_ = await Console.OpenStandardInput().ReadAsync(new byte[1]);app.Lifetime.StopApplication();}); var recovery=Recovery.Listen(dir,(name,sid)=>{
 lock(gate){
 var u=users.SingleOrDefault(u=>u.status=="Active"&&u.name==name);
 if(u==null)return Localization.Text("Nie znaleziono aktywnego konta.","Active account not found.");
 using var tx=db.BeginTransaction();
 Exec("DELETE FROM credential_scope WHERE cid IN (SELECT cid FROM credentials WHERE uid=$0)",u.id);
 var removed=Exec("DELETE FROM credentials WHERE uid=$0",u.id);
 Exec("INSERT OR IGNORE INTO recovery VALUES($0)",u.id);
 Exec("INSERT INTO recovery_audit VALUES($0,$1,unixepoch(),$2)",u.id,sid,removed);
 tx.Commit();
 Invalidate(u.id);
 Audit("CLI-"+sid,"webauthn-reset",u.id);
 return "OK";
 }
},app.Lifetime.ApplicationStopping);
if(recovery.IsFaulted)await recovery;
app.Run();

record User(string id,string name,string role,string auth,string pgp,string fingerprint,string status,int version,string hash="",bool temporary=false);
record Input(string id="",string nonce="",string signature="",string name="",string action="",string auth="",string pgp="",string role="",string mid="",int sv=0,int rv=0,string cipher="",string pin="",string next="",string ticket="",string member="",string roster="",string[]? ids=null,JsonElement response=default);
class Updates:Hub{
 internal static readonly ConcurrentDictionary<string,long> Seen=new();
 internal static readonly object Gate=new();
 internal static readonly ConcurrentDictionary<string,(string uid,string token,HubCallerContext ctx)> Live=new();
 public override Task OnConnectedAsync(){
 var items=Context.GetHttpContext()!.Items;
 lock(Gate){
 if(!((Func<bool>)items["check"]!)()){Context.Abort();return Task.CompletedTask;}
 Live[Context.ConnectionId]=((string)items["uid"]!,(string)items["token"]!,Context);
 }
 return Clients.All.SendAsync("refresh");
 }
 public override Task OnDisconnectedAsync(Exception? e){
 if(Live.TryRemove(Context.ConnectionId,out var item))Seen[item.uid]=DateTimeOffset.UtcNow.ToUnixTimeSeconds();return Clients.All.SendAsync("refresh");
 }
}








record LoginPin(string Value,string Next);

partial class Program
{
    static void WriteConfig(Config config)
    {
        File.WriteAllText("config.json.new", JsonSerializer.Serialize(config, new JsonSerializerOptions { WriteIndented = true }));
        File.Move("config.json.new", "config.json", true);
    }
}
