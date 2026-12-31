import { StakeSet } from '../generated/SortitionModule/SortitionModule';
import { Keeper } from '../generated/schema';

export function handleStakeSet(e: StakeSet): void {
  let key = e.params._address.toHexString();
  let k = Keeper.load(key);
  if (k === null) {
    k = new Keeper(key);
    k.status = 'Unknown';
  }
  k.stake = e.params._amountAllCourts;
  k.updatedAt = e.block.timestamp;
  k.save();
}
