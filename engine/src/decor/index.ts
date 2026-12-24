import { barn, house, lighthouse, townhouse, windmill } from './buildings';
import { campfire, tent } from './camp';
import { castleWall, tower } from './castle';
import { bridge, palm, rowboat, sailboat } from './shore';
import { barrels, bench, crates, fence, fountain, lamp, marketStall, signpost, well } from './street';

/**
 * Ready things for `props`: `decor.house([x, y, z], { roof: '#3f7fd1', turn: 90 })`.
 * The point is the middle of the foot, on the surface of a platform. The front looks towards +Z until turned.
 */
export const decor = {
  house,
  townhouse,
  barn,
  windmill,
  lighthouse,
  tower,
  castleWall,
  fountain,
  well,
  lamp,
  bench,
  fence,
  signpost,
  marketStall,
  crates,
  barrels,
  bridge,
  rowboat,
  sailboat,
  palm,
  tent,
  campfire,
};
