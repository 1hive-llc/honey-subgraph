import { Draw, JurorRewardPenalty, NewPeriod } from '../generated/KeeperCore/KeeperCore';
import { CourtDispute, CourtDraw, CourtPeriodChange, CourtRewardPenalty } from '../generated/schema';

export function handleNewPeriod(e: NewPeriod): void {
  let coreId = e.params._disputeID.toString();
  let dispute = CourtDispute.load(coreId);
  if (dispute !== null) {
    dispute.period = e.params._period;
    dispute.updatedAt = e.block.timestamp;
    dispute.save();
  }
  let change = new CourtPeriodChange(e.transaction.hash.toHexString() + '-' + e.logIndex.toString());
  change.coreDisputeId = e.params._disputeID;
  change.dispute = dispute !== null ? coreId : null;
  change.period = e.params._period;
  change.blockNumber = e.block.number;
  change.logIndex = e.logIndex;
  change.timestamp = e.block.timestamp;
  change.save();
}

export function handleDraw(e: Draw): void {
  let coreId = e.params._disputeID.toString();
  let dispute = CourtDispute.load(coreId);
  let draw = new CourtDraw(e.transaction.hash.toHexString() + '-' + e.logIndex.toString());
  draw.coreDisputeId = e.params._disputeID;
  draw.dispute = dispute !== null ? coreId : null;
  draw.roundId = e.params._roundID;
  draw.voteId = e.params._voteID;
  draw.juror = e.params._address;
  draw.blockNumber = e.block.number;
  draw.logIndex = e.logIndex;
  draw.timestamp = e.block.timestamp;
  draw.save();
}

export function handleJurorRewardPenalty(e: JurorRewardPenalty): void {
  let coreId = e.params._disputeID.toString();
  let dispute = CourtDispute.load(coreId);
  let entry = new CourtRewardPenalty(e.transaction.hash.toHexString() + '-' + e.logIndex.toString());
  entry.coreDisputeId = e.params._disputeID;
  entry.dispute = dispute !== null ? coreId : null;
  entry.roundId = e.params._roundID;
  entry.juror = e.params._account;
  entry.degreeOfCoherencyPnk = e.params._degreeOfCoherencyPnk;
  entry.degreeOfCoherencyFee = e.params._degreeOfCoherencyFee;
  entry.amountPnk = e.params._amountPnk;
  entry.amountFee = e.params._amountFee;
  entry.feeToken = e.params._feeToken;
  entry.blockNumber = e.block.number;
  entry.logIndex = e.logIndex;
  entry.timestamp = e.block.timestamp;
  entry.save();
}
