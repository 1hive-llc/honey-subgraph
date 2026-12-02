import { BigInt, Address, Bytes, dataSource } from '@graphprotocol/graph-ts';
import { ProposalAdded, StakeAdded, StakeWithdrawn, ProposalExecuted, ProposalCancelled } from '../generated/ConvictionVoting/ConvictionVoting';
import { Proposal, ProposalSupport, SupportEvent, ProposalAction, Deployment } from '../generated/schema';
function ensureAbstain(address: Address, timestamp: BigInt): BigInt {
  let context=dataSource.context();
  if (Deployment.load('current')===null) {let d=new Deployment('current');d.convictionVoting=Address.fromString(context.getString('convictionVoting'));d.decisionVoting=Address.fromString(context.getString('decisionVoting'));d.agreement=Address.fromString(context.getString('agreement'));d.honey=Address.fromString(context.getString('honey'));d.save();}
  let id=BigInt.fromString(context.getString('abstainId'));
  if (Proposal.load(id.toString()) === null) {
    let p=new Proposal(id.toString()); p.number=id; p.title='Abstain'; p.link=Bytes.empty(); p.requestedAmount=BigInt.zero(); p.stable=false; p.type='abstain'; p.status='Reserved'; p.totalSupport=BigInt.zero(); p.abstain=true; p.createdAt=timestamp; p.save();
  }
  return id;
}
export function handleProposalAdded(e: ProposalAdded): void {
  let abstain=ensureAbstain(e.address,e.block.timestamp);
  let p = new Proposal(e.params.id.toString());
  p.number=e.params.id; p.title=e.params.title; p.link=e.params.link; p.creator=e.params.entity; p.actionId=e.params.actionId;
  p.requestedAmount=e.params.amount; p.stable=e.params.stable; p.beneficiary=e.params.beneficiary;
  p.type=e.params.amount.equals(BigInt.zero()) ? 'signaling' : 'funding'; p.status='Active'; p.totalSupport=BigInt.zero(); p.abstain=e.params.id.equals(abstain); p.createdAt=e.block.timestamp; p.save(); let a=new ProposalAction(e.params.actionId.toString());a.proposal=p.id;a.save();
}
function support(id: BigInt, member: Address, amount: BigInt, total: BigInt): void {
  let p=Proposal.load(id.toString()); if (p===null) return;
  let key=id.toString()+'-'+member.toHexString(); let s=ProposalSupport.load(key); if (s===null) {s=new ProposalSupport(key);s.proposal=p.id;s.member=member;} s.amount=amount;s.save();p.totalSupport=total;p.save();
}
export function handleStakeAdded(e: StakeAdded): void {ensureAbstain(e.address,e.block.timestamp);support(e.params.id,e.params.entity,e.params.tokensStaked,e.params.totalTokensStaked);let h=new SupportEvent(e.transaction.hash.toHexString()+'-'+e.logIndex.toString());h.proposal=e.params.id.toString();h.member=e.params.entity;h.amount=e.params.amount;h.direction='Added';h.memberTotal=e.params.tokensStaked;h.proposalTotal=e.params.totalTokensStaked;h.blockNumber=e.block.number;h.logIndex=e.logIndex;h.timestamp=e.block.timestamp;h.save();}
export function handleStakeWithdrawn(e: StakeWithdrawn): void {ensureAbstain(e.address,e.block.timestamp);support(e.params.id,e.params.entity,e.params.tokensStaked,e.params.totalTokensStaked);let h=new SupportEvent(e.transaction.hash.toHexString()+'-'+e.logIndex.toString());h.proposal=e.params.id.toString();h.member=e.params.entity;h.amount=e.params.amount;h.direction='Withdrawn';h.memberTotal=e.params.tokensStaked;h.proposalTotal=e.params.totalTokensStaked;h.blockNumber=e.block.number;h.logIndex=e.logIndex;h.timestamp=e.block.timestamp;h.save();}
export function handleProposalExecuted(e: ProposalExecuted): void {let p=Proposal.load(e.params.id.toString());if(p!==null){p.status='Executed';p.save();}}
export function handleProposalCancelled(e: ProposalCancelled): void {let p=Proposal.load(e.params.proposalId.toString());if(p!==null){p.status='Cancelled';p.save();}}
