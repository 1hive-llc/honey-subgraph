// Container side: Graph's HTTP RPC requests travel over a reverse loopback tunnel.
import http from 'node:http';
import net from 'node:net';
let socket, next=0, buffer='';
const pending=new Map();
net.createServer(s=>{if(socket) {s.destroy();return;}socket=s;s.on('data',chunk=>{buffer+=chunk.toString();let i;while((i=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,i);buffer=buffer.slice(i+1);try{const reply=JSON.parse(line);const p=pending.get(reply.id);if(p){pending.delete(reply.id);clearTimeout(p.timer);p.res.writeHead(reply.status,{'content-type':'application/json'}).end(reply.body);}}catch{}}});s.on('close',()=>{socket=undefined;buffer='';for(const p of pending.values()){clearTimeout(p.timer);p.res.writeHead(503).end();}pending.clear();});}).listen(8081,'0.0.0.0');
http.createServer((req,res)=>{if(req.method!=='POST'||!socket){res.writeHead(503).end();return;}let body='';req.on('data',c=>{body+=c;if(body.length>1048576)req.destroy();});req.on('end',()=>{const id=++next;const timer=setTimeout(()=>{pending.delete(id);res.writeHead(504).end();},30000);pending.set(id,{res,timer});socket.write(JSON.stringify({id,body})+'\n');});}).listen(8080,'0.0.0.0');
