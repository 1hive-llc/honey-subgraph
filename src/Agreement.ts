import { BigInt } from '@graphprotocol/graph-ts';
import { ActionSubmitted, Signed, ActionChallenged, ActionSettled, ActionDisputed, ActionAccepted, ActionVoided, ActionRejected } from '../generated/Agreement/Agreement';
import { AgreementSigner, Challenge, ProposalAction, Proposal, AgreementAction } from '../generated/schema';
export function handleActionSubmitted(e: ActionSubmitted): void {let a=new AgreementAction(e.params.actionId.toString());a.app=e.params.disputable;a.save();}
export function handleSigned(e: Signed): void {let s=new AgreementSigner(e.params.signer.toHexString());s.settingId=e.params.settingId;s.signedAt=e.block.timestamp;s.save();}
function proposalStatusForChallenge(state: string): string {
  if (state == 'Waiting' || state == 'Disputed') return 'Paused';
  if (state == 'Settled' || state == 'Rejected') return 'Cancelled';
  if (state == 'Accepted' || state == 'Voided') return 'Active';
  return 'Unknown';
}
function update(id: BigInt, action: BigInt, timestamp: BigInt, blockNumber: BigInt, logIndex: BigInt, state: string): void {let c=Challenge.load(id.toString());if(c===null){c=new Challenge(id.toString());c.actionId=action;c.createdAt=timestamp;c.blockNumber=blockNumber;c.logIndex=logIndex;let a=AgreementAction.load(action.toString());if(a!==null)c.app=a.app;}c.status=state;c.updatedAt=timestamp;c.save();let a=ProposalAction.load(action.toString());if(a!==null){let proposal=Proposal.load(a.proposal);if(proposal!==null && proposal.status!='Executed' && proposal.status!='Cancelled'){proposal.status=proposalStatusForChallenge(state);proposal.save();}}}
export function handleActionChallenged(e: ActionChallenged): void {update(e.params.challengeId,e.params.actionId,e.block.timestamp,e.block.number,e.logIndex,'Waiting');}
export function handleActionSettled(e: ActionSettled): void {update(e.params.challengeId,e.params.actionId,e.block.timestamp,e.block.number,e.logIndex,'Settled');}
export function handleActionDisputed(e: ActionDisputed): void {update(e.params.challengeId,e.params.actionId,e.block.timestamp,e.block.number,e.logIndex,'Disputed');}
export function handleActionAccepted(e: ActionAccepted): void {update(e.params.challengeId,e.params.actionId,e.block.timestamp,e.block.number,e.logIndex,'Accepted');}
export function handleActionVoided(e: ActionVoided): void {update(e.params.challengeId,e.params.actionId,e.block.timestamp,e.block.number,e.logIndex,'Voided');}
export function handleActionRejected(e: ActionRejected): void {update(e.params.challengeId,e.params.actionId,e.block.timestamp,e.block.number,e.logIndex,'Rejected');}
