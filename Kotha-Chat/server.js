import express from 'express';
import http from 'node:http';
import { Server } from 'socket.io';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const __dirname=path.dirname(fileURLToPath(import.meta.url));
const app=express(), server=http.createServer(app);
const io=new Server(server,{cors:{origin:process.env.ALLOWED_ORIGIN||'*',methods:['GET','POST']},maxHttpBufferSize:1e6});
app.use(express.static(__dirname));
app.get('/health',(_req,res)=>res.json({ok:true,service:'Kotha Chat',waiting:queue.length,online:io.engine.clientsCount}));
const queue=[],partners=new Map(),profiles=new Map();
function leave(id,reason='Partner disconnected'){const p=partners.get(id);partners.delete(id);if(p){partners.delete(p);io.to(p).emit('partner-left',{reason});}const i=queue.findIndex(x=>x.id===id);if(i>=0)queue.splice(i,1);}
function compatible(a,b){return (!a.room||a.room==='random'||!b.room||b.room==='random'||a.room===b.room)&&(!a.lang||a.lang==='any'||!b.lang||b.lang==='any'||a.lang===b.lang)&&(!a.region||a.region==='any'||!b.region||b.region==='any'||a.region===b.region);}
io.on('connection',socket=>{
 socket.emit('server-ready',{online:io.engine.clientsCount});
 socket.on('find-partner',data=>{leave(socket.id);const p={room:String(data?.room||'random'),lang:String(data?.lang||'any'),region:String(data?.region||'any')};profiles.set(socket.id,p);const i=queue.findIndex(x=>x.id!==socket.id&&compatible(p,x.profile));if(i>=0){const other=queue.splice(i,1)[0];partners.set(socket.id,other.id);partners.set(other.id,socket.id);socket.emit('matched',{peer:'Stranger'});io.to(other.id).emit('matched',{peer:'Stranger'});}else{queue.push({id:socket.id,profile:p});socket.emit('queued');}});
 socket.on('chat-message',payload=>{const peer=partners.get(socket.id),text=String(payload?.text||'').trim().slice(0,2000);if(peer&&text)io.to(peer).emit('chat-message',{text,at:Date.now()});});
 socket.on('skip',()=>{leave(socket.id,'Stranger skipped.');socket.emit('partner-left',{reason:'You skipped. Find another stranger.'});});
 socket.on('report',()=>{const peer=partners.get(socket.id);leave(socket.id,'Chat ended after a report.');socket.emit('report-received',{ok:true});if(peer)io.to(peer).emit('partner-left',{reason:'Chat ended.'});});
 socket.on('disconnect',()=>{leave(socket.id);profiles.delete(socket.id);});
});
const port=Number(process.env.PORT||3000);server.listen(port,'0.0.0.0',()=>console.log('Kotha server listening on '+port));
