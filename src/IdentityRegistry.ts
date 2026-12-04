import { Address, BigInt } from '@graphprotocol/graph-ts';
import { ApplicationSubmitted, ApplicationFinalized, ApplicationRejected, MemberChallengeSubmitted, MemberChallengeResolved } from '../generated/IdentityRegistry/IdentityRegistry';
import { Keeper } from '../generated/schema';
function update(member: Address, state: string, time: BigInt): void {let k=Keeper.load(member.toHexString());if(k===null)k=new Keeper(member.toHexString());k.status=state;k.updatedAt=time;k.save();}
export function handleApplicationSubmitted(e: ApplicationSubmitted): void {update(e.params.account,'Pending',e.block.timestamp);}
export function handleApplicationFinalized(e: ApplicationFinalized): void {update(e.params.account,'Verified',e.block.timestamp);}
export function handleApplicationRejected(e: ApplicationRejected): void {update(e.params.account,'Rejected',e.block.timestamp);}
export function handleMemberChallengeSubmitted(e: MemberChallengeSubmitted): void {update(e.params.member,'Challenged',e.block.timestamp);}
export function handleMemberChallengeResolved(e: MemberChallengeResolved): void {update(e.params.member,'Resolution requires current read',e.block.timestamp);}
