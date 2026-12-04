// Integration harness: all transaction RPCs remain on the test runner's loopback fork.
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import assert from 'node:assert/strict';
const demo=process.env.HONEY_DEMO_REPO, manifest=process.env.HONEY_TEST_DAO_MANIFEST;
if(!demo || !manifest || !process.env.CHROMIUM_PATH) throw Error('Set HONEY_DEMO_REPO, HONEY_TEST_DAO_MANIFEST and CHROMIUM_PATH; Foundry must be on PATH.');
const root=resolve(new URL('..',import.meta.url).pathname), scratch=await mkdtemp(join(tmpdir(),'honey-graph-e2e-')), hold=join(scratch,'hold'), deployment=join(scratch,'deployment');
const project='honey-graph-e2e-'+process.pid;
const run=async(args,options={})=>{const child=spawn(args[0],args.slice(1),{cwd:root,stdio:'inherit',...options});const [code]=await once(child,'exit');if(code!==0)throw Error(`${args[0]} failed (exit ${code})`);};
let fork, connection, forkUrl, evidence, buffer='', started=false;
const allowed=new Set(['eth_chainId','net_version','web3_clientVersion','eth_blockNumber','eth_getBlockByNumber','eth_getBlockByHash','eth_getLogs','eth_getTransactionByHash','eth_getTransactionReceipt','eth_getBlockReceipts','eth_getCode','eth_call','eth_getStorageAt','eth_getProof']);
async function forward(line){let q;try{q=JSON.parse(line);const rpc=JSON.parse(q.body);const requests=Array.isArray(rpc)?rpc:[rpc];if(!requests.every(x=>allowed.has(x.method)))throw Error('RPC method is not read-only');const r=await fetch(forkUrl,{method:'POST',headers:{'content-type':'application/json'},body:q.body,signal:AbortSignal.timeout(25000)});return {id:q.id,status:r.status,body:await r.text()};}catch(e){return {id:q?.id,status:502,body:JSON.stringify({error:'fork bridge unavailable'})};}}
async function rpc(method,params=[]){const r=await fetch(forkUrl,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})});const data=await r.json();if(data.error)throw Error(data.error.message);return data.result;}
async function waitUntil(fn,ms,label){const until=Date.now()+ms;while(Date.now()<until){const value=await fn().catch(()=>null);if(value)return value;if(fork?.exitCode!==null)throw Error('Fork flow exited before '+label);await sleep(1000);}throw Error('Timed out waiting for '+label);}
try {
 fork=spawn(process.execPath,['test/web/fork-live.mjs','--write-flows'],{cwd:resolve(demo),env:{...process.env,HONEY_FORK_HOLD_FILE:hold,HONEY_FORK_OUTPUT:scratch},stdio:['ignore','pipe','pipe']});
 let text='';fork.stdout.on('data',c=>{process.stdout.write(c);text+=c;forkUrl??=text.match(/Local fork (http:\/\/127\.0\.0\.1:\d+)/)?.[1];evidence??=text.match(/Evidence ([^\r\n]+)/)?.[1];});fork.stderr.on('data',c=>process.stderr.write(c));
 await waitUntil(async()=>forkUrl,90000,'fork');const first=BigInt(await rpc('eth_blockNumber'));const start=first>2n?first-2n:0n;
 await run(['podman','compose','-p',project,'-f','docker-compose.fork.yml','up','-d'],{stdio:'inherit'});started=true;
 connection=await waitUntil(()=>new Promise(resolve=>{let s=net.connect(38210,'127.0.0.1');s.once('connect',()=>resolve(s));s.once('error',()=>resolve(null));}),60000,'bridge');
 connection.on('data',chunk=>{buffer+=chunk.toString();let i;while((i=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,i);buffer=buffer.slice(i+1);void forward(line).then(reply=>connection.write(JSON.stringify(reply)+'\n'));}});
 await run(['node','scripts/generate.mjs',resolve(manifest),String(start),deployment,'gnosis'],{env:{...process.env,GRAPH_ETHEREUM_RPC:forkUrl}});
 await run(['npx','graph','codegen',join(deployment,'subgraph.yaml'),'--output-dir',join(deployment,'generated')],{stdio:'inherit'});await waitUntil(async()=>{const r=await fetch('http://127.0.0.1:38202/',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'subgraph_create',params:{name:'honey/fork'}})});const j=await r.json();return j.result||j.error?.message?.includes('already exists');},120000,'graph node');
 await run(['npx','graph','deploy','--node','http://127.0.0.1:38202/','--ipfs','http://127.0.0.1:38205/','--version-label','fork','--output-dir',join(deployment,'build'),'honey/fork',join(deployment,'subgraph.yaml')],{stdio:'inherit'});
 await waitUntil(()=>stat(hold).then(()=>true),1200000,'fork flow receipts');const target=BigInt(await rpc('eth_blockNumber'));const records=JSON.parse(await readFile(join(evidence,'results.json'),'utf8'));
 const proposal=records.find(r=>r.flow==='signaling proposal readback'), stake=records.find(r=>r.flow==='stake readback'), challenge=records.find(r=>r.flow==='challenge-signaling readback');assert(proposal&&stake&&challenge,'Fork must create a proposal, support it and challenge it');
 const result=await waitUntil(async()=>{const r=await fetch('http://127.0.0.1:38200/subgraphs/name/honey/fork',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({query:'query($id: ID!){ _meta { block { number } hasIndexingErrors } proposal(id:$id){ id title actionId } supportEvents(first:100){ id } challenges(first:100){ actionId } }',variables:{id:proposal.id}})});const j=await r.json();if(j.errors||!j.data?._meta || BigInt(j.data._meta.block.number)<target || j.data._meta.hasIndexingErrors)return null;return j.data;},300000,'indexed fork receipts');
 assert(result.proposal?.title,'Proposal title indexed');assert(result.supportEvents.some(x=>x.id.startsWith(stake.hash.toLowerCase())),'Support receipt indexed');assert(result.challenges.some(x=>x.actionId===result.proposal.actionId),'Challenge indexed');console.log('PASS: fork proposal, support and challenge indexed; evidence',evidence);
} finally {await rm(hold,{force:true});connection?.destroy();if(fork && fork.exitCode===null){fork.kill('SIGTERM');}if(started)spawnSync('podman',['compose','-p',project,'-f','docker-compose.fork.yml','down','-v'],{cwd:root,stdio:'inherit'});}
