/** The smallest game that uses every part of the shell. Copy it to start a new one. */
import * as THREE from 'three';
import { Kit } from '../../../src/world3d/kit';
import { cat } from '../../shell/cat';
import { launch } from '../../shell/shell';
import tap from '../../../public/assets/sfx/ui_tap.mp3';

void launch({
  id: 'sample', title: 'Sample', tagline: 'Reach the lamp.', how: { touch: 'Tap to hop right.', keys: 'Press an arrow to walk.' }, sounds: { tap },
  create(host) {
    const kit = new Kit(3);
    kit.floor('cobble', '#a89aa2', 60, 30);
    for (let x = -24; x <= 24; x += 5) kit.house(x, -6, {});
    kit.lampPost(6, 0);
    const group = kit.finish();
    const hero = cat('wildcat', { height: 1.8 });
    group.add(hero.mesh);
    let x = -6;
    let was = x;
    const view = { kind: 'free' as const, position: new THREE.Vector3(0, 9, 22), target: new THREE.Vector3(0, 1.5, 0), fov: 30 };
    host.input.onDown = () => { x += .6; host.sound.play('tap'); };
    return {
      stage: { group, view, mood: { time: .62 }, flames: kit.flames },
      next: () => { x = was = -6; },
      step: () => {
        was = x;
        if (host.input.held.has('right')) x += .08;
        if (host.input.held.has('left')) x -= .08;
        host.hud(`${Math.max(0, Math.ceil(6 - x))} to go`);
        if (x >= 6) host.over({ won: true, title: 'You made it', stars: 3 });
      },
      frame: (blend, delta) => {
        hero.mesh.position.set(was + (x - was) * blend, 0, 0);
        hero.pose(x !== was ? 'walk' : 'stand', x < was ? 'west' : 'east', delta);
      },
      resize: (w, h) => { view.position.set(0, 9, w > h ? 18 : 34); },
    };
  },
});
