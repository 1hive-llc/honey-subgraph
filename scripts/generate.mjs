import {readFile, writeFile, mkdir, cp, symlink, realpath} from 'node:fs/promises';
import {resolve, join, sep} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {deploymentInput} from './deployment-input.mjs';

const usage = 'Usage: node scripts/generate.mjs MANIFEST START_BLOCK OUTPUT_DIR [NETWORK]';
const repo=resolve(fileURLToPath(new URL('..',import.meta.url)));
export async function generateDeployment({ manifest, startArg, outArg, network = 'gnosis',
  rpc = process.env.GRAPH_ETHEREUM_RPC, request = fetch }) {
  if (!outArg) throw Error('Supply an output directory outside this repository.');
  if (!/^\d+$/.test(startArg || '') || !/^[a-z0-9-]+$/.test(network)) throw Error(usage);
  await mkdir(outArg,{recursive:true,mode:0o700});
  const output=await realpath(outArg);
  if(output===repo || output.startsWith(repo+sep)) throw Error('The generated deployment must be outside the repository.');
  manifest = deploymentInput(manifest);
  const address=name=>{const value=manifest.contracts?.[name];const addr=typeof value==='string'?value:value?.address;if(!/^0x[0-9a-f]{40}$/i.test(addr||''))throw Error(`Missing contract ${name}`);return addr;};
  const optionalAddress=name=>{const value=manifest.contracts?.[name];const addr=typeof value==='string'?value:value?.address;return /^0x[0-9a-f]{40}$/i.test(addr||'')?addr:null;};
  if (!rpc) throw Error('Set GRAPH_ETHEREUM_RPC to read the common pool from the configured deployment.');
  try {const url=new URL(rpc);if(url.protocol!=='https:' && !(url.protocol==='http:' && ['127.0.0.1','localhost','[::1]'].includes(url.hostname)))throw Error();} catch {throw Error('GRAPH_ETHEREUM_RPC must be HTTPS or loopback HTTP.');}
  const safeFetch=async (...args)=>{try {return await request(...args);} catch {throw Error('RPC request failed.');}};
  const readRpc=async(method,params)=>{const r=await safeFetch(rpc,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('RPC request failed.');const body=await r.json().catch(()=>null);if(!body || body.error)throw Error('RPC request failed.');return body.result;};
  const chain=await readRpc('eth_chainId',[]);
  if (BigInt(chain)!==BigInt(manifest.chainId)) throw Error('RPC chain does not match the deployment manifest.');
  if(manifest.sourceBlock){const source=await readRpc('eth_getBlockByNumber',['0x'+BigInt(manifest.sourceBlock.blockNumber).toString(16),false]);if(!source?.hash || source.hash.toLowerCase()!==String(manifest.sourceBlock.blockHash).toLowerCase())throw Error('RPC source block does not match the deployment manifest.');}
  const response=await safeFetch(rpc,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'eth_call',params:[{to:address('ConvictionVoting'),data:'0xfbfa77cf'},'latest']}),signal:AbortSignal.timeout(15000)});
  const result=await response.json();
  if (!response.ok || !/^0x0{24}[0-9a-f]{40}$/i.test(result.result || '')) throw Error('Unable to read the configured common pool.');
  const pool='0x'+result.result.slice(-40);
  if (/^0x0{40}$/i.test(pool)) throw Error('The configured common pool is empty.');
  const abstainResponse=await safeFetch(rpc,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:2,method:'eth_call',params:[{to:address('ConvictionVoting'),data:'0x1522eb43'},'latest']}),signal:AbortSignal.timeout(15000)});
  const abstainResult=await abstainResponse.json();
  if (!abstainResponse.ok || !/^0x[0-9a-f]{64}$/i.test(abstainResult.result || '')) throw Error('Unable to read the abstain proposal ID.');
  const abstain=BigInt(abstainResult.result).toString();
  let sortitionModule=optionalAddress('SortitionModule');
  if (!sortitionModule) {
    const sortitionResult=await readRpc('eth_call',[{to:address('KeeperCore'),data:'0x2e1daf2f'},'latest']);
    if (!/^0x0{24}[0-9a-f]{40}$/i.test(sortitionResult || '')) throw Error('Unable to read the configured sortition module.');
    sortitionModule='0x'+sortitionResult.slice(-40);
    if (/^0x0{40}$/i.test(sortitionModule)) throw Error('The configured sortition module is empty.');
  }
  const agreementAdapter=/^0x[0-9a-f]{40}$/i.test(manifest.agreementAdapter||'') ? manifest.agreementAdapter : optionalAddress('KlerosAgreementAdapter');
  const disputeKit=optionalAddress('DisputeKit');
  const sources=[
    {name:'ConvictionVoting',entities:['Proposal','ProposalSupport','SupportEvent','ProposalAction','Deployment'],events:['ProposalAdded(indexed address,indexed uint256,indexed uint256,string,bytes,uint256,bool,address):handleProposalAdded','StakeAdded(indexed address,indexed uint256,uint256,uint256,uint256,uint256):handleStakeAdded','StakeWithdrawn(address,indexed uint256,uint256,uint256,uint256,uint256):handleStakeWithdrawn','ProposalExecuted(indexed uint256,uint256):handleProposalExecuted','ProposalCancelled(indexed uint256):handleProposalCancelled']},
    {name:'DecisionVoting',entities:['Decision','DecisionVote','DecisionChallenge'],events:['StartVote(indexed uint256,indexed address,bytes,bytes):handleStartVote','CastVote(indexed uint256,indexed address,bool,address):handleCastVote','ExecuteVote(indexed uint256):handleExecuteVote','CancelVote(indexed uint256):handleCancelVote','PauseVote(indexed uint256,indexed uint256):handlePauseVote','ResumeVote(indexed uint256):handleResumeVote']},
    {name:'Honey',entities:['PoolMovement'],events:['Transfer(indexed address,indexed address,uint256):handleTransfer']},
    {name:'IdentityRegistry',entities:['Keeper'],events:['ApplicationSubmitted(indexed uint256,indexed address,indexed address,bytes32,uint64):handleApplicationSubmitted','ApplicationFinalized(indexed uint256,indexed address):handleApplicationFinalized','ApplicationRejected(indexed uint256,indexed address):handleApplicationRejected','MemberChallengeSubmitted(indexed uint256,indexed address,indexed address,bytes32):handleMemberChallengeSubmitted','MemberChallengeResolved(indexed uint256,indexed address,uint256):handleMemberChallengeResolved']},
    {name:'SortitionModule',sourceAddress:sortitionModule,entities:['Keeper'],events:['StakeSet(indexed address,uint256,uint256,uint256):handleStakeSet']},
    {name:'KeeperCore',entities:['CourtDispute','CourtPeriodChange','CourtDraw','CourtRewardPenalty'],events:['NewPeriod(indexed uint256,uint8):handleNewPeriod','Draw(indexed address,indexed uint256,uint256,uint256):handleDraw','JurorRewardPenalty(indexed address,indexed uint256,indexed uint256,uint256,uint256,int256,int256,address):handleJurorRewardPenalty']},
    {name:'Agreement',entities:['Challenge','AgreementAction','AgreementSigner','Proposal'],events:['ActionSubmitted(indexed uint256,indexed address):handleActionSubmitted','Signed(indexed address,uint256):handleSigned','ActionChallenged(indexed uint256,indexed uint256):handleActionChallenged','ActionSettled(indexed uint256,indexed uint256):handleActionSettled','ActionDisputed(indexed uint256,indexed uint256):handleActionDisputed','ActionAccepted(indexed uint256,indexed uint256):handleActionAccepted','ActionVoided(indexed uint256,indexed uint256):handleActionVoided','ActionRejected(indexed uint256,indexed uint256):handleActionRejected']}];
  if (agreementAdapter) {
    sources.push({name:'KlerosAgreementAdapter',sourceAddress:agreementAdapter,entities:['CourtDispute','AdapterDisputeLookup','CourtEvidence'],events:['DisputeCreated(indexed uint256,indexed uint256,bytes):handleDisputeCreated','EvidenceSubmitted(indexed uint256,indexed address,bytes):handleEvidenceSubmitted','RulingReceived(indexed uint256,indexed uint256,uint256,uint256):handleRulingReceived']});
  }
  if (disputeKit) {
    sources.push({name:'DisputeKit',sourceAddress:disputeKit,entities:['CourtVote','CourtDispute'],events:['VoteCast(indexed uint256,indexed address,uint256[],indexed uint256,string):handleVoteCast']});
  }
  const tokenSet=new Set([address('Honey').toLowerCase()]);
  for (const token of Object.values(manifest.tokens || {})) {
    const value=typeof token==='string'?token:token?.address;
    if (!/^0x[0-9a-f]{40}$/i.test(value || '')) throw Error('Invalid manifest token.');
    if (!tokenSet.has(value.toLowerCase())) {tokenSet.add(value.toLowerCase());sources.push({name:'PoolToken'+tokenSet.size,abi:'Honey',sourceAddress:value,entities:['PoolMovement'],events:['Transfer(indexed address,indexed address,uint256):handleTransfer'],isPoolToken:true});}
  }
  const yaml=`specVersion: 1.2.0\nschema:\n  file: ./schema.graphql\ndataSources:\n`+sources.map(({name,abi,sourceAddress,entities,events,isPoolToken})=>{const target=abi||name;return `  - kind: ethereum\n    name: ${name}\n    network: ${network}\n    source:\n      address: "${sourceAddress || address(name)}"\n      abi: ${target}\n      startBlock: ${startArg}\n${name==='Honey' || isPoolToken ? `    context:\n      poolAddress:\n        type: String\n        data: "${pool}"\n` : name==='ConvictionVoting' ? `    context:\n      abstainId:\n        type: String\n        data: "${abstain}"\n      convictionVoting:\n        type: String\n        data: "${address('ConvictionVoting')}"\n      decisionVoting:\n        type: String\n        data: "${address('DecisionVoting')}"\n      agreement:\n        type: String\n        data: "${address('Agreement')}"\n      honey:\n        type: String\n        data: "${address('Honey')}"\n` : ''}    mapping:\n      kind: ethereum/events\n      apiVersion: 0.0.9\n      language: wasm/assemblyscript\n      entities:\n${entities.map(entity=>`        - ${entity}\n`).join('')}      abis:\n        - name: ${target}\n          file: ./abis/${target}.json\n      eventHandlers:\n${events.map(v=>{const i=v.lastIndexOf(':');return `        - event: ${v.slice(0,i)}\n          handler: ${v.slice(i+1)}\n`}).join('')}      file: ./src/${target}.ts\n`;}).join('');
  for(const name of ['schema.graphql','abis','src','tests']) await cp(join(repo,name),join(output,name),{recursive:true,filter:source=>!['.bin','.docker','.latest.json'].includes(source.split(sep).at(-1))});
  try { await symlink(join(repo,'node_modules'),join(output,'node_modules'),'dir'); } catch (error) { if (error.code !== 'EEXIST') throw error; }
  await writeFile(join(output,'subgraph.yaml'),yaml,{mode:0o600});
  return output;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [manifestPath, startArg, outArg, network] = process.argv.slice(2);
  if (!manifestPath) throw Error(usage);
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  await generateDeployment({ manifest, startArg, outArg, network });
}
