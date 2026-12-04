import { Address, BigInt, DataSourceContext, ethereum } from '@graphprotocol/graph-ts';
import { assert, clearStore, dataSourceMock, describe, newMockEvent, test } from 'matchstick-as/assembly/index';
import { Transfer } from '../generated/Honey/Honey';
import { handleTransfer } from '../src/Honey';
const pool=Address.fromString('0x1111111111111111111111111111111111111111');
const member=Address.fromString('0x2222222222222222222222222222222222222222');
describe('common pool',()=>{test('records configured token transfers involving the pool',()=>{const c=new DataSourceContext();c.setString('poolAddress',pool.toHexString());dataSourceMock.setContext(c);const e=changetype<Transfer>(newMockEvent());e.parameters=[new ethereum.EventParam('from',ethereum.Value.fromAddress(member)),new ethereum.EventParam('to',ethereum.Value.fromAddress(pool)),new ethereum.EventParam('value',ethereum.Value.fromUnsignedBigInt(BigInt.fromI32(7)))];handleTransfer(e);assert.entityCount('PoolMovement',1);assert.fieldEquals('PoolMovement',e.transaction.hash.toHexString()+'-'+e.logIndex.toString(),'amount','7');clearStore();});});
