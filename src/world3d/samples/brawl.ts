import { brawlStage } from '../stages/brawl';

const obstacles = [{ x: 100, y: 180, r: 14 }, { x: 290, y: 250, r: 14 }, { x: 130, y: 430, r: 14 }];
export const sample = () => brawlStage({
  arena: { left: 20, top: 100, right: 370, bottom: 520 }, skin: new URLSearchParams(location.search).get('skin') ?? 'tavern',
  view: { obstacles: () => obstacles, fighters: visit => { visit(195, 320, 16); visit(250, 350, 12); } },
});
