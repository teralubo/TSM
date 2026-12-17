import fs from 'node:fs'
import {generate,fp} from './wwwroot/keys.mjs'
import {execFileSync} from 'node:child_process'
const action=process.argv[2],dir=process.env.TSM_TEST==='1'?'testdata':'data'
if(!['init','recover'].includes(action))throw Error(JSON.parse(fs.readFileSync('config.json','utf8')).language==='pl'?'Użycie: node admin.mjs init | recover':'Usage: node admin.mjs init | recover')
if(!fs.existsSync(dir))fs.mkdirSync(dir)
const sid=execFileSync('whoami.exe',['/user','/fo','csv','/nh'],{encoding:'utf8'}).match(/S-1-[\d-]+/)[0]
execFileSync('icacls.exe',[dir,'/inheritance:r','/grant:r','*'+sid+':(OI)(CI)F'])
process.chdir(dir)
if(fs.existsSync('server.lock'))fs.closeSync(fs.openSync('server.lock','r+'))
const path='users.json'
const users=action==='init'?[]:JSON.parse(fs.readFileSync(path,'utf8'))
if(action==='init'&&fs.existsSync(path))throw Error(JSON.parse(fs.readFileSync('../config.json','utf8')).language==='pl'?'Już zainicjalizowano':'Already initialized')
const old=users[0]
const {pub,key}=await generate(old?.id)
const version=(old?.version||0)+1
users[0]={...pub,name:old&&old.status!=='Deleted'?old.name:users.slice(1).some(u=>u.name.toLowerCase()==='admin')?'Admin-'+version:'Admin',role:'Admin',status:'Active',version,fingerprint:await fp(pub)}
const file='Admin-v'+version+'.tsmkey'
fs.writeFileSync(file,JSON.stringify(key),{flag:'wx'})
fs.writeFileSync(path+'.new',JSON.stringify(users),{flag:'wx'})
fs.renameSync(path+'.new',path)
fs.appendFileSync('audit.log',new Date().toISOString()+' CLI '+action+' '+pub.id+'\n')
console.log(file)
