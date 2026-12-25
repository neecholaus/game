import { creatures } from './config/creatures';
import { fire } from './config/fire';
import { him } from './config/him';
import { land } from './config/land';
import { picture } from './config/picture';
import { skies } from './config/skies';
import { weapons } from './config/weapons';

/** Every number worth tweaking, one file for each subject in `config/`. */
export const CONFIG = {
  saveEvery: 45, // seconds between automatic saves
  ...land,
  ...him,
  ...weapons,
  ...creatures,
  ...fire,
  ...skies,
  ...picture,
};
