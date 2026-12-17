using System.Formats.Asn1;
using System.Numerics;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Text.Json;

[System.Runtime.Versioning.SupportedOSPlatform("windows")]
static class Crl {
 const string Folder="data/crl";
 public static string FileName(X509Certificate2 ca)=>ca.Subject==ca.Issuer?"root.crl":"issuer-"+ca.GetCertHashString(HashAlgorithmName.SHA256)[..16]+".crl";
 public static X509Extension Distribution(X509Certificate2 ca,Config cfg)=>CertificateRevocationListBuilder.BuildCrlDistributionPointExtension([$"http://{(cfg.mode=="LAN"?cfg.ip:"127.0.0.1")}:8081/crl/{FileName(ca)}"],false);
 public static X509Certificate2 OfflineRoot(){
 using var pfx=X509CertificateLoader.LoadPkcs12FromFile(".offline/TSM-Root.pfx",null,X509KeyStorageFlags.EphemeralKeySet|X509KeyStorageFlags.Exportable);
 using var key=pfx.GetRSAPrivateKey()!;
 using var cert=X509CertificateLoader.LoadCertificateFromFile("TSM-Root.cer");
 return cert.CopyWithPrivateKey(key);
 }
 public static X509Certificate2 Issuer(string path)=>X509CertificateLoader.LoadPkcs12(ProtectedData.Unprotect(File.ReadAllBytes(path),null,DataProtectionScope.CurrentUser),null,X509KeyStorageFlags.EphemeralKeySet);
 static DateTimeOffset Verify(byte[] der,X509Certificate2 ca){
 var reader=new AsnReader(der,AsnEncodingRules.DER);
 var seq=reader.ReadSequence();reader.ThrowIfNotEmpty();
 var tbs=seq.ReadEncodedValue();
 var algorithm=seq.ReadSequence();
 if(algorithm.ReadObjectIdentifier()!="1.2.840.113549.1.1.11")throw new CryptographicException("CRL algorithm");
 var signature=seq.ReadBitString(out int unused);seq.ThrowIfNotEmpty();
 using var key=ca.GetRSAPublicKey()!;
 if(unused!=0||!key.VerifyData(tbs.Span,signature,HashAlgorithmName.SHA256,RSASignaturePadding.Pkcs1))throw new CryptographicException("CRL signature");
 var fields=new AsnReader(tbs,AsnEncodingRules.DER).ReadSequence();
 fields.ReadInteger();fields.ReadEncodedValue();
 if(!fields.ReadEncodedValue().Span.SequenceEqual(ca.SubjectName.RawData))throw new CryptographicException("CRL issuer");
 DateTimeOffset ReadTime()=>fields.PeekTag().TagValue==23?fields.ReadUtcTime():fields.ReadGeneralizedTime();
 if(ReadTime()>DateTimeOffset.UtcNow.AddMinutes(1))throw new CryptographicException("CRL future");
 return ReadTime();
 }
 public static void Publish(X509Certificate2 ca,bool force,string? revoke=null,bool initialize=false){
 Directory.CreateDirectory(Folder);
 string name=FileName(ca),path=Folder+"/"+name;
 bool root=name=="root.crl";
 using var l=new FileStream("data/crl.lock",FileMode.OpenOrCreate,FileAccess.ReadWrite,FileShare.None);
 var now=DateTimeOffset.UtcNow;
 var builder=new CertificateRevocationListBuilder();
 BigInteger previous=0;
 DateTimeOffset next=DateTimeOffset.MinValue;
 if(File.Exists(path)){
 var current=File.ReadAllBytes(path);
 next=Verify(current,ca);
 builder=CertificateRevocationListBuilder.Load(current,out previous);
 }else if(!initialize)throw new FileNotFoundException(Localization.Text("Brak listy CRL. Przywróć ostatnio podpisaną listę.","Missing CRL. Restore the last signed list."),path);
 bool due=next<=now.AddDays(root?60:2);
 if((force||revoke!=null||due&&!root)&&ca.HasPrivateKey){
 if(revoke!=null){
 var serial=Convert.FromHexString(revoke);
 if(serial.Length is 0 or >20)throw new ArgumentException("Serial");
 builder.AddEntry(serial,now,X509RevocationReason.Unspecified);
 }
 var number=BigInteger.Max(previous+1,now.ToUnixTimeSeconds());
 var until=now.AddDays(root?365:7);
 if(until>ca.NotAfter.ToUniversalTime())until=ca.NotAfter.ToUniversalTime();
 var der=builder.Build(ca,number,until,HashAlgorithmName.SHA256,RSASignaturePadding.Pkcs1,now.AddMinutes(-2));
 next=Verify(der,ca);
 CertificateRevocationListBuilder.Load(der,out var check);
 if(check!=number||next<=now)throw new CryptographicException("CRL validity");
 File.WriteAllBytes(path+".new",der);File.Move(path+".new",path,true);
 File.AppendAllText("data/audit.log",$"{now:O} CRL {name} {number} {next:O}\n");
 previous=number;
 }
 Console.WriteLine(JsonSerializer.Serialize(new{file=name,number=previous.ToString(),next,renew=next.AddDays(root?-60:-2),offline=root}));
 if(next<=now)throw new CryptographicException("CRL expired");
 }
 public static void Run(string[] args,Config cfg){
 if(args.Length>2||args[0]=="crl-check"&&args.Length!=1)throw new ArgumentException();
 if(args[0]=="crl-root"){
 using var root=OfflineRoot();Publish(root,true,args.ElementAtOrDefault(1));return;
 }
 using var issuer=Issuer("data/issuer.dpapi");
 Publish(issuer,args[0]=="crl-issuer",args.ElementAtOrDefault(1));
 using var pub=X509CertificateLoader.LoadCertificateFromFile("TSM-Root.cer");Publish(pub,false);
 }
}
