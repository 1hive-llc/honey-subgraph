import { Address, dataSource } from '@graphprotocol/graph-ts';
import { Transfer } from '../generated/Honey/Honey';
import { PoolMovement } from '../generated/schema';
export function handleTransfer(e: Transfer): void {
  let vault=Address.fromString(dataSource.context().getString('poolAddress'));
  if (!e.params.from.equals(vault) && !e.params.to.equals(vault)) return;
  let movement=new PoolMovement(e.transaction.hash.toHexString()+'-'+e.logIndex.toString());movement.token=e.address;movement.from=e.params.from;movement.to=e.params.to;movement.amount=e.params.value;movement.timestamp=e.block.timestamp;movement.save();
}
