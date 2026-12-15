import http from 'node:http'
import fs from 'node:fs'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
export function lanPeer(address,ip){
 const prefix=ip.slice(0,ip.lastIndexOf('.')+1)
 return address?.startsWith(prefix) ?? false
}
export async function publish(cfg=JSON.parse(fs.readFileSync('config.json'))){
 const host=cfg.mode==='LAN'?cfg.ip:'127.0.0.1'
 const server=http.createServer({maxHeaderSize:4096,headersTimeout:5000,requestTimeout:10000},(req,res)=>{
 const reject=code=>{res.writeHead(code,{'Connection':'close','Content-Length':0});res.end()}
 if(!lanPeer(req.socket.remoteAddress,host))return reject(403)
 if(!['GET','HEAD'].includes(req.method))return reject(405)
 if(!/^\/crl\/(root|issuer-[A-F0-9]{16})\.crl$/.test(req.url))return reject(404)
 fs.readFile('data'+req.url,(err,der)=>{
 if(err)return reject(err.code==='ENOENT'?404:503)
 res.writeHead(200,{'Content-Type':'application/pkix-crl','Content-Length':der.length,'Cache-Control':'public, max-age=300','X-Content-Type-Options':'nosniff','Connection':'close'})
 res.end(req.method==='HEAD'?undefined:der)
 })
 })
 server.maxConnections=64
 await new Promise((ok,no)=>server.once('error',no).listen(8081,host,ok))
 return server
}
export async function monitor(exe,dll){
 try{
 const {stdout}=await promisify(execFile)(exe,[dll,'crl-check'],{windowsHide:true,timeout:30000})
 const lists=stdout.trim().split(/\r?\n/).map(line=>JSON.parse(line))
 const warning=lists.some(l=>l.offline&&Date.parse(l.renew)<=Date.now())
 fs.writeFileSync('data/crl-status.json.new',JSON.stringify({checked:new Date(),lists,warning}))
 fs.renameSync('data/crl-status.json.new','data/crl-status.json')
 if(warning)console.error('TSM Root CRL: offline renewal due.')
 }catch{
 console.error('CRL verification or renewal failed. Inspect tsm.cmd crl-check.')
 fs.appendFileSync('data/audit.log',new Date().toISOString()+' CRL check failed\n')
 }
}
if(import.meta.main)await publish()
