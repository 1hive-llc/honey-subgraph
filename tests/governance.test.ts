import { Address, BigInt, Bytes, ethereum } from '@graphprotocol/graph-ts';
import { assert, clearStore, describe, test, newMockEvent } from 'matchstick-as/assembly/index';
import { StartVote, ExecuteVote } from '../generated/DecisionVoting/DecisionVoting';
import { ActionChallenged, ActionDisputed, ActionSubmitted, Signed } from '../generated/Agreement/Agreement';
import { ApplicationSubmitted, ApplicationFinalized } from '../generated/IdentityRegistry/IdentityRegistry';
import { StakeSet } from '../generated/KeeperCore/KeeperCore';
import { handleStartVote, handleExecuteVote } from '../src/DecisionVoting';
import { handleActionChallenged, handleActionDisputed, handleActionSubmitted, handleSigned } from '../src/Agreement';
import { handleApplicationSubmitted, handleApplicationFinalized } from '../src/IdentityRegistry';
import { handleStakeSet } from '../src/KeeperCore';
const a=Address.fromString('0x1111111111111111111111111111111111111111');
function u(n:i32):ethereum.Value{return ethereum.Value.fromUnsignedBigInt(BigInt.fromI32(n));}
function p(n:string,v:ethereum.Value):ethereum.EventParam{return new ethereum.EventParam(n,v);}
describe('governance',()=>{
 test('decision lifecycle',()=>{let e=changetype<StartVote>(newMockEvent());e.parameters=[p('voteId',u(3)),p('creator',ethereum.Value.fromAddress(a)),p('context',ethereum.Value.fromBytes(Bytes.fromUTF8('Synthetic'))),p('executionScript',ethereum.Value.fromBytes(Bytes.empty()))];handleStartVote(e);assert.fieldEquals('Decision','3','status','Open');let x=changetype<ExecuteVote>(newMockEvent());x.parameters=[p('voteId',u(3))];handleExecuteVote(x);assert.fieldEquals('Decision','3','status','Enacted');clearStore();});
 test('challenge and agreement signing',()=>{let action=changetype<ActionSubmitted>(newMockEvent());action.parameters=[p('actionId',u(2)),p('disputable',ethereum.Value.fromAddress(a))];handleActionSubmitted(action);let e=changetype<ActionChallenged>(newMockEvent());e.parameters=[p('actionId',u(2)),p('challengeId',u(9))];handleActionChallenged(e);assert.fieldEquals('Challenge','9','app',a.toHexString());assert.fieldEquals('Challenge','9','status','Waiting');let d=changetype<ActionDisputed>(newMockEvent());d.parameters=e.parameters;handleActionDisputed(d);assert.fieldEquals('Challenge','9','status','Disputed');let s=changetype<Signed>(newMockEvent());s.parameters=[p('signer',ethereum.Value.fromAddress(a)),p('settingId',u(4))];handleSigned(s);assert.fieldEquals('AgreementSigner',a.toHexString(),'settingId','4');clearStore();});
 test('keeper verification and stake',()=>{let e=changetype<ApplicationSubmitted>(newMockEvent());e.parameters=[p('applicationId',u(1)),p('account',ethereum.Value.fromAddress(a)),p('applicant',ethereum.Value.fromAddress(a)),p('evidenceHash',ethereum.Value.fromFixedBytes(Bytes.fromHexString('0x'+'00'.repeat(32)))),p('challengeDeadline',u(10))];handleApplicationSubmitted(e);assert.fieldEquals('Keeper',a.toHexString(),'status','Pending');let f=changetype<ApplicationFinalized>(newMockEvent());f.parameters=[p('applicationId',u(1)),p('account',ethereum.Value.fromAddress(a))];handleApplicationFinalized(f);let s=changetype<StakeSet>(newMockEvent());s.parameters=[p('_address',ethereum.Value.fromAddress(a)),p('_courtID',u(1)),p('_amount',u(12)),p('_amountAllCourts',u(15))];handleStakeSet(s);assert.fieldEquals('Keeper',a.toHexString(),'status','Verified');assert.fieldEquals('Keeper',a.toHexString(),'stake','15');clearStore();});
});
