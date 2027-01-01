import { Address, BigInt, Bytes, ethereum } from '@graphprotocol/graph-ts';
import { assert, clearStore, describe, test, newMockEvent } from 'matchstick-as/assembly/index';
import { DisputeCreated, EvidenceSubmitted, RulingReceived } from '../generated/KlerosAgreementAdapter/KlerosAgreementAdapter';
import { Draw, JurorRewardPenalty, NewPeriod } from '../generated/KeeperCore/KeeperCore';
import { VoteCast } from '../generated/DisputeKit/DisputeKit';
import { handleDisputeCreated, handleEvidenceSubmitted, handleRulingReceived } from '../src/KlerosAgreementAdapter';
import { handleDraw, handleJurorRewardPenalty, handleNewPeriod } from '../src/KeeperCore';
import { handleVoteCast } from '../src/DisputeKit';

const juror = Address.fromString('0x1111111111111111111111111111111111111111');
const feeToken = Address.fromString('0x2222222222222222222222222222222222222222');
function u(n: i32): ethereum.Value { return ethereum.Value.fromUnsignedBigInt(BigInt.fromI32(n)); }
function p(n: string, v: ethereum.Value): ethereum.EventParam { return new ethereum.EventParam(n, v); }

describe('court lifecycle', () => {
  test('indexes adapter disputes, evidence, periods, draws, votes, rewards, and rulings', () => {
    let created = changetype<DisputeCreated>(newMockEvent());
    created.parameters = [p('disputeId', u(42)), p('coreId', u(7)), p('metadata', ethereum.Value.fromBytes(Bytes.fromUTF8('ctx')))];
    handleDisputeCreated(created);
    assert.fieldEquals('CourtDispute', '7', 'adapterDisputeId', '42');
    assert.fieldEquals('CourtDispute', '7', 'period', '0');
    assert.fieldEquals('CourtDispute', '7', 'finalised', 'false');
    assert.fieldEquals('AdapterDisputeLookup', '42', 'coreId', '7');

    let ev = changetype<EvidenceSubmitted>(newMockEvent());
    ev.logIndex = BigInt.fromI32(1);
    ev.parameters = [p('disputeId', u(42)), p('submitter', ethereum.Value.fromAddress(juror)), p('evidence', ethereum.Value.fromBytes(Bytes.fromUTF8('ipfs://ev')))];
    handleEvidenceSubmitted(ev);
    let evId = ev.transaction.hash.toHexString() + '-' + ev.logIndex.toString();
    assert.fieldEquals('CourtEvidence', evId, 'dispute', '7');
    assert.fieldEquals('CourtEvidence', evId, 'submitter', juror.toHexString());

    let np = changetype<NewPeriod>(newMockEvent());
    np.logIndex = BigInt.fromI32(2);
    np.parameters = [p('_disputeID', u(7)), p('_period', ethereum.Value.fromI32(2))];
    handleNewPeriod(np);
    assert.fieldEquals('CourtDispute', '7', 'period', '2');
    assert.fieldEquals('CourtPeriodChange', np.transaction.hash.toHexString() + '-2', 'dispute', '7');

    let draw = changetype<Draw>(newMockEvent());
    draw.logIndex = BigInt.fromI32(3);
    draw.parameters = [p('_address', ethereum.Value.fromAddress(juror)), p('_disputeID', u(7)), p('_roundID', u(0)), p('_voteID', u(1))];
    handleDraw(draw);
    let drawId = draw.transaction.hash.toHexString() + '-3';
    assert.fieldEquals('CourtDraw', drawId, 'dispute', '7');
    assert.fieldEquals('CourtDraw', drawId, 'voteId', '1');

    let vote = changetype<VoteCast>(newMockEvent());
    vote.logIndex = BigInt.fromI32(4);
    vote.parameters = [
      p('_coreDisputeID', u(7)),
      p('_juror', ethereum.Value.fromAddress(juror)),
      p('_voteIDs', ethereum.Value.fromUnsignedBigIntArray([BigInt.fromI32(1)])),
      p('_choice', u(2)),
      p('_justification', ethereum.Value.fromString('Because evidence')),
    ];
    handleVoteCast(vote);
    let voteId = vote.transaction.hash.toHexString() + '-4';
    assert.fieldEquals('CourtVote', voteId, 'dispute', '7');
    assert.fieldEquals('CourtVote', voteId, 'choice', '2');
    assert.fieldEquals('CourtVote', voteId, 'justification', 'Because evidence');

    let rp = changetype<JurorRewardPenalty>(newMockEvent());
    rp.logIndex = BigInt.fromI32(5);
    rp.parameters = [
      p('_account', ethereum.Value.fromAddress(juror)),
      p('_disputeID', u(7)),
      p('_roundID', u(0)),
      p('_degreeOfCoherencyPnk', u(10000)),
      p('_degreeOfCoherencyFee', u(10000)),
      p('_amountPnk', ethereum.Value.fromSignedBigInt(BigInt.fromI32(-5))),
      p('_amountFee', ethereum.Value.fromSignedBigInt(BigInt.fromI32(10))),
      p('_feeToken', ethereum.Value.fromAddress(feeToken)),
    ];
    handleJurorRewardPenalty(rp);
    let rpId = rp.transaction.hash.toHexString() + '-5';
    assert.fieldEquals('CourtRewardPenalty', rpId, 'dispute', '7');
    assert.fieldEquals('CourtRewardPenalty', rpId, 'amountPnk', '-5');
    assert.fieldEquals('CourtRewardPenalty', rpId, 'amountFee', '10');

    let ruling = changetype<RulingReceived>(newMockEvent());
    ruling.logIndex = BigInt.fromI32(6);
    ruling.parameters = [p('disputeId', u(42)), p('coreId', u(7)), p('klerosRuling', u(2)), p('agreementRuling', u(4))];
    handleRulingReceived(ruling);
    assert.fieldEquals('CourtDispute', '7', 'finalised', 'true');
    assert.fieldEquals('CourtDispute', '7', 'klerosRuling', '2');
    assert.fieldEquals('CourtDispute', '7', 'agreementRuling', '4');

    // Non-Agreement core dispute IDs (e.g. IdentityArbitrator) still record events with null dispute.
    let otherNp = changetype<NewPeriod>(newMockEvent());
    otherNp.logIndex = BigInt.fromI32(7);
    otherNp.parameters = [p('_disputeID', u(99)), p('_period', ethereum.Value.fromI32(1))];
    handleNewPeriod(otherNp);
    assert.fieldEquals('CourtPeriodChange', otherNp.transaction.hash.toHexString() + '-7', 'coreDisputeId', '99');
    assert.entityCount('CourtDispute', 1);
    clearStore();
  });
});
