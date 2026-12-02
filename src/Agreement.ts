import { BigInt } from '@graphprotocol/graph-ts';
import { Signed, ActionChallenged, ActionSettled, ActionDisputed, ActionAccepted, ActionVoided, ActionRejected } from '../generated/Agreement/Agreement';
import { AgreementSigner, Challenge, ProposalAction, Proposal } from '../generated/schema';
export function handleSigned(e: Signed): void {let s=new AgreementSigner(e.params.signer.toHexString());s.settingId=e.params.settingId;s.signedAt=e.block.timestamp;s.save();}
function update(id: BigInt, action: BigInt, timestamp: BigInt, state: string): void {let c=Challenge.load(id.toString());if(c===null){c=new Challenge(id.toString());c.actionId=action;c.createdAt=timestamp;}c.status=state;c.updatedAt=timestamp;c.save();let a=ProposalAction.load(action.toString());if(a!==null){let proposal=Proposal.load(a.proposal);if(proposal!==null && proposal.status!=='Executed' && proposal.status!=='Cancelled'){proposal.status=(state==='Waiting'||state==='Disputed')?'Paused':'Unknown';proposal.save();}}}
export function handleActionChallenged(e: ActionChallenged): void {update(e.params.challengeId,e.params.actionId,e.block.timestamp,'Waiting');}
export function handleActionSettled(e: ActionSettled): void {update(e.params.challengeId,e.params.actionId,e.block.timestamp,'Settled');}
export function handleActionDisputed(e: ActionDisputed): void {update(e.params.challengeId,e.params.actionId,e.block.timestamp,'Disputed');}
export function handleActionAccepted(e: ActionAccepted): void {update(e.params.challengeId,e.params.actionId,e.block.timestamp,'Accepted');}
export function handleActionVoided(e: ActionVoided): void {update(e.params.challengeId,e.params.actionId,e.block.timestamp,'Voided');}
export function handleActionRejected(e: ActionRejected): void {update(e.params.challengeId,e.params.actionId,e.block.timestamp,'Rejected');}
