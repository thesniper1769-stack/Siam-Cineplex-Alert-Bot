import express from 'express';
import http from 'node:http';
import { Server } from 'socket.io';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: process.env.ALLOWED_ORIGIN || true, methods: ['GET','POST'] }, maxHttpBufferSize: 1e6 });
app.use(express.static(__dirname));
const waiting=[];
const partner=new Map();
const profile=new Map();
const reports=[];
app.get('/health', (_req,res) => res.json({ ok:true, service:'Kotha Chat', waiting:waiting.length, online:io.engine.clientsCount }));
function leave(id, reason='Partner disconnected') {
  const p=partner.get(id); partner.delete(id);
  if (p) { partner.delete(p); io.to(p).emit('partner-left',{reason}); }
  const i=waiting.findIndex(x=>x.id===id); if(i>=0) waiting.splice(i,1);
}
function compatible(a,b){ return (!a.room||a.room==='random'||!b.room||b.room==='random'||a.room===b.room) && (!a.lang||a.lang==='any'||!b.lang||b.lang==='any'||a.lang===b.lang) && (!a.region||a.region==='any'||!b.region||b.region==='any'||a.region===b.region) && (!a.ageGroup||a.ageGroup==='any'||!b.ageGroup||b.ageGroup==='any'||a.ageGroup===b.ageGroup); }
io.on('connection',socket=>{
 socket.emit('server-ready',{online:io.engine.clientsCount});
 socket.on('find-partner',data=>{
  leave(socket.id,'Searching again');
  const p={room:String(data?.room||'random').slice(0,40),lang:String(data?.lang||'any').slice(0,20),region:String(data?.region||'any').slice(0,20),ageGroup:String(data?.ageGroup||'any').slice(0,20),interests:Array.isArray(data?.interests)?data.interests.map(x=>String(x).slice(0,24)).slice(0,6):[]}; profile.set(socket.id,p);
  const idx=waiting.findIndex(x=>x.id!==socket.id&&compatible(p,x.profile));
  if(idx>=0){const other=waiting.splice(idx,1)[0]; partner.set(socket.id,other.id);partner.set(other.id,socket.id);socket.emit('matched',{peer:'Stranger'});io.to(other.id).emit('matched',{peer:'Stranger'});}
  else {waiting.push({id:socket.id,profile:p});socket.emit('queued');}
 });
 socket.on('chat-message',payload=>{const peer=partner.get(socket.id);const text=String(payload?.text||'').trim().slice(0,2000);if(peer&&text)io.to(peer).emit('chat-message',{text,at:Date.now()});});
 socket.on('get-online',()=>socket.emit('online-count',io.engine.clientsCount));
 socket.on('skip',()=>{leave(socket.id,'Stranger skipped. Searching for someone new.');socket.emit('partner-left',{reason:'You skipped. Find another stranger.'});});
 socket.on('report',payload=>{const peer=partner.get(socket.id);reports.push({reportedSocket:peer||'unknown',reporterSocket:socket.id,reason:String(payload?.reason||'Reported').slice(0,120),at:Date.now()});if(reports.length>1000)reports.shift();leave(socket.id,'Chat ended after a report.');socket.emit('report-received',{ok:true});});
 socket.on('disconnect',()=>{leave(socket.id);profile.delete(socket.id);});
});
const port=Number(process.env.PORT||3000);server.listen(port,'0.0.0.0',()=>console.log(`Kotha server listening on ${port}`));
