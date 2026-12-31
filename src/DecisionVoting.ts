import { StartVote, CastVote, ExecuteVote, CancelVote, PauseVote, ResumeVote } from '../generated/DecisionVoting/DecisionVoting';
import { Decision, DecisionChallenge, DecisionVote } from '../generated/schema';
export function handleStartVote(e: StartVote): void {let d=new Decision(e.params.voteId.toString());d.number=e.params.voteId;d.creator=e.params.creator;d.context=e.params.context;d.executionScript=e.params.executionScript;d.status='Open';d.createdAt=e.block.timestamp;d.save();}
export function handleCastVote(e: CastVote): void {let v=new DecisionVote(e.transaction.hash.toHexString()+'-'+e.logIndex.toString());v.decision=e.params.voteId.toString();v.member=e.params.voter;v.caster=e.params.caster;v.supports=e.params.supports;v.timestamp=e.block.timestamp;v.save();}
function status(id: string, value: string): void {let d=Decision.load(id);if(d!==null){d.status=value;d.save();}}
export function handleExecuteVote(e: ExecuteVote): void {let d=Decision.load(e.params.voteId.toString());if(d!==null){d.status='Enacted';d.executedAt=e.block.timestamp;d.save();}}
export function handleCancelVote(e: CancelVote): void {status(e.params.voteId.toString(),'Cancelled');}
export function handlePauseVote(e: PauseVote): void {let id=e.params.voteId.toString();let d=Decision.load(id);if(d!==null){d.status='Paused';d.save();let c=new DecisionChallenge(e.params.challengeId.toString());c.decision=id;c.save();}}
export function handleResumeVote(e: ResumeVote): void {status(e.params.voteId.toString(),'Open');}
