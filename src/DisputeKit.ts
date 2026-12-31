import { VoteCast } from '../generated/DisputeKit/DisputeKit';
import { CourtDispute, CourtVote } from '../generated/schema';

export function handleVoteCast(e: VoteCast): void {
  let coreId = e.params._coreDisputeID.toString();
  let dispute = CourtDispute.load(coreId);
  let vote = new CourtVote(e.transaction.hash.toHexString() + '-' + e.logIndex.toString());
  vote.coreDisputeId = e.params._coreDisputeID;
  vote.dispute = dispute !== null ? coreId : null;
  vote.juror = e.params._juror;
  vote.voteIds = e.params._voteIDs;
  vote.choice = e.params._choice;
  vote.justification = e.params._justification;
  vote.blockNumber = e.block.number;
  vote.logIndex = e.logIndex;
  vote.timestamp = e.block.timestamp;
  vote.save();
}
