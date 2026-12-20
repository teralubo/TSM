import {publish,monitor} from './crl.mjs'
import tls from 'node:tls'
import net from 'node:net'
import fs from 'node:fs'
import {X509Certificate,randomUUID} from 'node:crypto'
import {spawn,execFile} from 'node:child_process'
import {promisify} from 'node:util'
const test=process.env.TSM_TEST==='1',dir=test?'testdata':'data'
const cfg=JSON.parse(fs.readFileSync('config.json')),port=test?18443:cfg.port
const lan=!test&&cfg.mode==='LAN',hosts=['127.0.0.1','::1',...(lan?[cfg.ip]:[])]
const secret=randomUUID()+randomUUID()
const pipe='tsm-'+randomUUID(),exe='dotnet',dll='bin/Debug/net10.0/TSM.dll'
const servers=[],live=dir+'/server.pfx',candidate=dir+'/candidate.pfx',status=dir+'/tls.json',request=dir+'/renew.request'
const lanPrefix=cfg.ip.split('.').slice(0,3).join('.')+'.'
process.env.TSM_ENDPOINT_KEYS??='.offline/endpoint/keys'
process.env.TSM_ENDPOINT_TLS_PFX??='.offline/endpoint/tls.pfx'
process.env.TSM_ENDPOINT_TLS_ROOT??='TSM-Root.cer'
const root=new X509Certificate(fs.readFileSync('TSM-Root.cer'))
let state=fs.existsSync(status)?JSON.parse(fs.readFileSync(status)):{},busy=false,options
function report(change){
 Object.assign(state,change)
 fs.writeFileSync(status+'.new',JSON.stringify(state));fs.renameSync(status+'.new',status)
}
async function inspect(opt){
 const probe=tls.createServer(opt,s=>s.end())
 await new Promise((ok,no)=>probe.once('error',no).listen(0,'127.0.0.1',ok))
 try{return await new Promise((ok,no)=>{
 const s=tls.connect({host:'127.0.0.1',port:probe.address().port,ca:root.toString(),rejectUnauthorized:true},()=>{
 try{
 const cert=s.getPeerX509Certificate()
 if(!cert.checkHost('localhost',{subject:'never'})||!cert.checkIP('127.0.0.1')||lan&&(!cert.checkIP(cfg.ip)||cfg.dns&&!cert.checkHost(cfg.dns,{subject:'never'})))throw Error('SAN')
 ok({tls:cert.validTo,issuer:cert.issuerCertificate?.validTo||null,next:new Date(Date.parse(cert.validTo)-30*86400000),leaf:cert.fingerprint256})
 }catch(e){no(e)}finally{s.end()}
 });s.on('error',no)
 })}finally{probe.close()}
}
async function activate(path){
 const next={pfx:fs.readFileSync(path),minVersion:'TLSv1.2',handshakeTimeout:10000}
 const meta=await inspect(next)
 const old=options
 try{
 for(const s of servers)s.setSecureContext(next)
 if(path===candidate)fs.renameSync(candidate,live)
 }catch(e){if(old)for(const s of servers)s.setSecureContext(old);throw e}
 options=next;report({...meta,error:null,updated:new Date()})
}
async function renew(){
 if(busy)return
 busy=true
 try{
 if(fs.existsSync(request))fs.unlinkSync(request)
 await promisify(execFile)(exe,[dll,'renew'],{windowsHide:true})
 await activate(candidate)
 fs.appendFileSync(dir+'/audit.log',new Date().toISOString()+' TLS renewed\n')
 }catch{report({error:JSON.parse(fs.readFileSync('config.json','utf8')).language==='pl'?'Odnowienie nieudane. Zachowano poprzedni certyfikat.':'Renewal failed. The previous certificate was retained.'});fs.appendFileSync(dir+'/audit.log',new Date().toISOString()+' TLS failed\n')}
 finally{busy=false}
}
if(!test){
 await publish()
 await monitor(exe,dll)
 setInterval(()=>monitor(exe,dll),6*3600000)
}
if(fs.existsSync(candidate)){try{await activate(candidate)}catch{await activate(live)}}
else await activate(live)
if(Date.parse(state.next)<=Date.now())await renew()
setInterval(()=>{if(Date.parse(state.next)<=Date.now())renew()},3600000)
setInterval(()=>{if(fs.existsSync(request))renew()},2000)
const child=spawn(exe,[dll],{env:{...process.env,TSM_PIPE:pipe,TSM_TLS_SECRET:secret},stdio:['pipe','pipe','inherit'],windowsHide:true})
child.on('exit',code=>process.exit(code??1))
child.stdout.once('data',data=>{
 console.log(data.toString().trim())
 const listeners=hosts.map(host=>({host,listenPort:port}))
 for(const {host,listenPort} of listeners){
 const server=tls.createServer(options,s=>{
 const back=net.connect('\\\\.\\pipe\\'+pipe)
 s.on('error',()=>back.destroy()).on('close',()=>back.destroy())
 back.on('error',()=>s.destroy()).on('close',()=>s.destroy())
 back.write('TSM HTTPS '+secret+'\n','ascii')
 s.pipe(back).pipe(s)
 })
 server.prependListener('connection',s=>{const peer=s.remoteAddress?.replace(/^::ffff:/,'');if(host===cfg.ip&&!peer?.startsWith(lanPrefix))s.destroy()})
 server.maxConnections=128
 servers.push(server)
 server.listen({host,port:listenPort,exclusive:true})
 }
})
