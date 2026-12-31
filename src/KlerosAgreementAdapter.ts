import { Bytes } from '@graphprotocol/graph-ts';
import { DisputeCreated, EvidenceSubmitted, RulingReceived } from '../generated/KlerosAgreementAdapter/KlerosAgreementAdapter';
import { AdapterDisputeLookup, CourtDispute, CourtEvidence } from '../generated/schema';

export function handleDisputeCreated(e: DisputeCreated): void {
  let coreId = e.params.coreId.toString();
  let dispute = new CourtDispute(coreId);
  dispute.adapterDisputeId = e.params.disputeId;
  dispute.metadata = e.params.metadata;
  dispute.period = 0;
  dispute.finalised = false;
  dispute.createdAt = e.block.timestamp;
  dispute.createdBlock = e.block.number;
  dispute.updatedAt = e.block.timestamp;
  dispute.save();

  let lookup = new AdapterDisputeLookup(e.params.disputeId.toString());
  lookup.coreId = e.params.coreId;
  lookup.save();
}

export function handleEvidenceSubmitted(e: EvidenceSubmitted): void {
  let lookup = AdapterDisputeLookup.load(e.params.disputeId.toString());
  let entry = new CourtEvidence(e.transaction.hash.toHexString() + '-' + e.logIndex.toString());
  entry.adapterDisputeId = e.params.disputeId;
  entry.dispute = lookup !== null ? lookup.coreId.toString() : null;
  entry.submitter = e.params.submitter;
  entry.evidence = e.params.evidence;
  entry.blockNumber = e.block.number;
  entry.logIndex = e.logIndex;
  entry.timestamp = e.block.timestamp;
  entry.save();
}

export function handleRulingReceived(e: RulingReceived): void {
  let coreId = e.params.coreId.toString();
  let dispute = CourtDispute.load(coreId);
  if (dispute === null) {
    dispute = new CourtDispute(coreId);
    dispute.adapterDisputeId = e.params.disputeId;
    dispute.metadata = Bytes.empty();
    dispute.period = 0;
    dispute.createdAt = e.block.timestamp;
    dispute.createdBlock = e.block.number;
  }
  dispute.klerosRuling = e.params.klerosRuling;
  dispute.agreementRuling = e.params.agreementRuling;
  dispute.finalised = true;
  dispute.finalisedAt = e.block.timestamp;
  dispute.finalisedBlock = e.block.number;
  dispute.updatedAt = e.block.timestamp;
  dispute.save();
}
