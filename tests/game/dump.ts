/** npx tsx tests/game/dump.ts level n x-from x-to: what is there. */
import { LEVELS } from '../../src/game/levels/index.ts';
import { World } from '../../src/game/core/world.ts';
const [id,n,lo,hi]=process.argv.slice(2);
const w=new World(LEVELS.find(l=>l.id===id)!,+n);
for(const b of w.physics.bodies) if(b.x<+hi&&b.x+b.w>+lo) console.log(Math.round(b.x),Math.round(b.right),'y',b.y,'h',b.h,b.dim??'',(b.owner as any)?.constructor?.name??'ground');
for(const e of w.entities){const p=e.props as any;if(p.x<+hi&&p.x+(p.w??0)>+lo)console.log('  ',e.constructor.name,JSON.stringify(p))}
console.log(w.level.marks);
