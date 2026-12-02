import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
const synthetic='0x'+'11'.repeat(20),hash='0x'+'aa'.repeat(32);
test('generator binds the chain and writes only to the requested external directory',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'synthetic-graph-')),server=createServer(async(req,res)=>{let text='';for await(const c of req)text+=c;const q=JSON.parse(text);const result=q.method==='eth_chainId'?'0x64':q.method==='eth_getBlockByNumber'?{hash}:q.params[0].data==='0xfbfa77cf'?'0x'+'0'.repeat(24)+synthetic.slice(2):'0x'+'0'.repeat(63)+'1';res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify({jsonrpc:'2.0',id:q.id,result}));});
 try {await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const manifest={chainId:100,sourceBlock:{blockNumber:12,blockHash:hash},contracts:Object.fromEntries(['ConvictionVoting','DecisionVoting','Agreement','Honey','IdentityRegistry','KeeperCore'].map(k=>[k,{address:synthetic}])),tokens:{HNY:synthetic}};const input=join(dir,'manifest.json'),out=join(dir,'generated');await writeFile(input,JSON.stringify(manifest));const child=spawn(process.execPath,[resolve('scripts/generate.mjs'),input,'5',out],{env:{...process.env,GRAPH_ETHEREUM_RPC:`http://127.0.0.1:${server.address().port}`},stdio:'pipe'});const [code]=await once(child,'exit');assert.equal(code,0);const yaml=await readFile(join(out,'subgraph.yaml'),'utf8');assert.match(yaml,/startBlock: 5/);assert.match(yaml,/abstainId:/);assert.ok(yaml.includes(synthetic));}
 finally {server.close();await rm(dir,{recursive:true,force:true});}
});
