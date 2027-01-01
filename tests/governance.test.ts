import { Address, BigInt, Bytes, DataSourceContext, ethereum } from '@graphprotocol/graph-ts';
import { assert, clearStore, dataSourceMock, describe, test, newMockEvent } from 'matchstick-as/assembly/index';
import { StartVote, PauseVote, ExecuteVote } from '../generated/DecisionVoting/DecisionVoting';
import { ActionAccepted, ActionChallenged, ActionDisputed, ActionRejected, ActionSettled, ActionSubmitted, ActionVoided, Signed } from '../generated/Agreement/Agreement';
import { ApplicationSubmitted, ApplicationFinalized } from '../generated/IdentityRegistry/IdentityRegistry';
import { StakeSet } from '../generated/SortitionModule/SortitionModule';
import { ProposalAdded, ProposalExecuted } from '../generated/ConvictionVoting/ConvictionVoting';
import { handleStartVote, handlePauseVote, handleExecuteVote } from '../src/DecisionVoting';
import { handleActionAccepted, handleActionChallenged, handleActionDisputed, handleActionRejected, handleActionSettled, handleActionSubmitted, handleActionVoided, handleSigned } from '../src/Agreement';
import { handleApplicationSubmitted, handleApplicationFinalized } from '../src/IdentityRegistry';
import { handleStakeSet } from '../src/SortitionModule';
import { handleProposalAdded, handleProposalExecuted } from '../src/ConvictionVoting';

const a = Address.fromString('0x1111111111111111111111111111111111111111');
function u(n: i32): ethereum.Value { return ethereum.Value.fromUnsignedBigInt(BigInt.fromI32(n)); }
function p(n: string, v: ethereum.Value): ethereum.EventParam { return new ethereum.EventParam(n, v); }
function setupProposal(id: i32, actionId: i32): void {
  let context = new DataSourceContext();
  context.setString('abstainId', '1');
  context.setString('convictionVoting', a.toHexString());
  context.setString('decisionVoting', a.toHexString());
  context.setString('agreement', a.toHexString());
  context.setString('honey', a.toHexString());
  dataSourceMock.setContext(context);
  let e = changetype<ProposalAdded>(newMockEvent());
  e.parameters = [
    p('entity', ethereum.Value.fromAddress(a)),
    p('id', u(id)),
    p('actionId', u(actionId)),
    p('title', ethereum.Value.fromString('Synthetic proposal')),
    p('link', ethereum.Value.fromBytes(Bytes.fromUTF8('https://example.org/'))),
    p('amount', u(9)),
    p('stable', ethereum.Value.fromBoolean(false)),
    p('beneficiary', ethereum.Value.fromAddress(a)),
  ];
  handleProposalAdded(e);
}

describe('governance', () => {
  test('decision lifecycle and pause challenge link', () => {
    let e = changetype<StartVote>(newMockEvent());
    e.parameters = [
      p('voteId', u(3)),
      p('creator', ethereum.Value.fromAddress(a)),
      p('context', ethereum.Value.fromBytes(Bytes.fromUTF8('Synthetic'))),
      p('executionScript', ethereum.Value.fromBytes(Bytes.empty())),
    ];
    handleStartVote(e);
    assert.fieldEquals('Decision', '3', 'status', 'Open');
    let pv = changetype<PauseVote>(newMockEvent());
    pv.parameters = [p('voteId', u(3)), p('challengeId', u(14))];
    handlePauseVote(pv);
    assert.fieldEquals('Decision', '3', 'status', 'Paused');
    assert.fieldEquals('DecisionChallenge', '14', 'decision', '3');
    let x = changetype<ExecuteVote>(newMockEvent());
    x.parameters = [p('voteId', u(3))];
    handleExecuteVote(x);
    assert.fieldEquals('Decision', '3', 'status', 'Enacted');
    clearStore();
  });

  test('challenge and agreement signing', () => {
    let action = changetype<ActionSubmitted>(newMockEvent());
    action.parameters = [p('actionId', u(2)), p('disputable', ethereum.Value.fromAddress(a))];
    handleActionSubmitted(action);
    let e = changetype<ActionChallenged>(newMockEvent());
    e.parameters = [p('actionId', u(2)), p('challengeId', u(9))];
    handleActionChallenged(e);
    assert.fieldEquals('Challenge', '9', 'app', a.toHexString());
    assert.fieldEquals('Challenge', '9', 'blockNumber', e.block.number.toString());
    assert.fieldEquals('Challenge', '9', 'logIndex', e.logIndex.toString());
    assert.fieldEquals('Challenge', '9', 'status', 'Waiting');
    let d = changetype<ActionDisputed>(newMockEvent());
    d.parameters = e.parameters;
    handleActionDisputed(d);
    assert.fieldEquals('Challenge', '9', 'status', 'Disputed');
    let s = changetype<Signed>(newMockEvent());
    s.parameters = [p('signer', ethereum.Value.fromAddress(a)), p('settingId', u(4))];
    handleSigned(s);
    assert.fieldEquals('AgreementSigner', a.toHexString(), 'settingId', '4');
    clearStore();
  });

  test('agreement outcomes map proposal status without overwriting terminal states', () => {
    setupProposal(2, 10);
    let c = changetype<ActionChallenged>(newMockEvent());
    c.parameters = [p('actionId', u(10)), p('challengeId', u(1))];
    handleActionChallenged(c);
    assert.fieldEquals('Proposal', '2', 'status', 'Paused', 'after ActionChallenged');

    let d = changetype<ActionDisputed>(newMockEvent());
    d.parameters = c.parameters;
    handleActionDisputed(d);
    assert.fieldEquals('Proposal', '2', 'status', 'Paused', 'after ActionDisputed');

    let acc = changetype<ActionAccepted>(newMockEvent());
    acc.parameters = c.parameters;
    handleActionAccepted(acc);
    assert.fieldEquals('Proposal', '2', 'status', 'Active', 'after ActionAccepted');

    let vd = changetype<ActionVoided>(newMockEvent());
    vd.parameters = c.parameters;
    handleActionVoided(vd);
    assert.fieldEquals('Proposal', '2', 'status', 'Active', 'after ActionVoided');

    let rj = changetype<ActionRejected>(newMockEvent());
    rj.parameters = c.parameters;
    handleActionRejected(rj);
    assert.fieldEquals('Challenge', '1', 'status', 'Rejected', 'challenge status after ActionRejected');
    assert.fieldEquals('Proposal', '2', 'status', 'Cancelled', 'after ActionRejected');

    // Terminal Cancelled state must not be overwritten by a subsequent Accepted event.
    handleActionAccepted(acc);
    assert.fieldEquals('Proposal', '2', 'status', 'Cancelled', 'after Accepted on Cancelled');

    setupProposal(3, 11);
    let s = changetype<ActionSettled>(newMockEvent());
    s.parameters = [p('actionId', u(11)), p('challengeId', u(2))];
    handleActionSettled(s);
    assert.fieldEquals('Challenge', '2', 'status', 'Settled', 'challenge status after ActionSettled');
    assert.fieldEquals('Proposal', '3', 'status', 'Cancelled', 'after ActionSettled');

    setupProposal(4, 12);
    let ex = changetype<ProposalExecuted>(newMockEvent());
    ex.parameters = [p('id', u(4)), p('conviction', u(100))];
    handleProposalExecuted(ex);
    let rj4 = changetype<ActionRejected>(newMockEvent());
    rj4.parameters = [p('actionId', u(12)), p('challengeId', u(3))];
    handleActionRejected(rj4);
    assert.fieldEquals('Proposal', '4', 'status', 'Executed', 'after ActionRejected on Executed');
    clearStore();
  });

  test('keeper verification and sortition module stake', () => {
    let e = changetype<ApplicationSubmitted>(newMockEvent());
    e.parameters = [
      p('applicationId', u(1)),
      p('account', ethereum.Value.fromAddress(a)),
      p('applicant', ethereum.Value.fromAddress(a)),
      p('evidenceHash', ethereum.Value.fromFixedBytes(Bytes.fromHexString('0x' + '00'.repeat(32)))),
      p('challengeDeadline', u(10)),
    ];
    handleApplicationSubmitted(e);
    assert.fieldEquals('Keeper', a.toHexString(), 'status', 'Pending');
    let f = changetype<ApplicationFinalized>(newMockEvent());
    f.parameters = [p('applicationId', u(1)), p('account', ethereum.Value.fromAddress(a))];
    handleApplicationFinalized(f);
    let s = changetype<StakeSet>(newMockEvent());
    s.parameters = [p('_address', ethereum.Value.fromAddress(a)), p('_courtID', u(1)), p('_amount', u(12)), p('_amountAllCourts', u(15))];
    handleStakeSet(s);
    assert.fieldEquals('Keeper', a.toHexString(), 'status', 'Verified');
    assert.fieldEquals('Keeper', a.toHexString(), 'stake', '15');
    clearStore();
  });
});
