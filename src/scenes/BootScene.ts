import Phaser from 'phaser';
import { roomArt } from '../systems/GuildRooms';

import { ALL_BREED_IDS } from '../utils/constants';
const BREEDS_WITH_SPRITES = ALL_BREED_IDS as readonly string[];
const DIRECTIONS = ['south', 'north', 'east', 'west'];
const WALK_FRAMES = 6;

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  preload(): void {
    const { width, height } = this.cameras.main;
    const barW = width * 0.6;
    const barH = 20;
    const barX = (width - barW) / 2;
    const barY = height / 2;

    const title = this.add.text(width / 2, barY - 40, 'Clowder & Crest', {
      fontFamily: 'Georgia, serif', fontSize: '20px', color: '#c4956a',
    }).setOrigin(0.5);
    const loadText = this.add.text(width / 2, barY + 24, 'Loading...', {
      fontFamily: 'Georgia, serif', fontSize: '12px', color: '#6b5b3e',
    }).setOrigin(0.5);
    const bg = this.add.rectangle(barX + barW / 2, barY, barW, barH, 0x333333);
    const fill = this.add.rectangle(barX, barY, 0, barH, 0xc4956a);
    fill.setOrigin(0, 0.5);

    this.load.on('progress', (value: number) => {
      fill.width = barW * value;
      loadText.setText(`Loading... ${Math.round(value * 100)}%`);
    });

    this.load.on('complete', () => {
      bg.destroy();
      fill.destroy();
      title.destroy();
      loadText.destroy();
    });

    // Handle load errors gracefully — skip missing assets
    let failCount = 0;
    this.load.on('loaderror', (file: { key: string }) => {
      failCount++;
      if (failCount <= 3) {
        loadText.setText(`Loading... (${failCount} asset${failCount > 1 ? 's' : ''} unavailable)`);
      }
    });

    // Load cat sprites
    for (const breed of BREEDS_WITH_SPRITES) {
      // Idle rotations
      for (const dir of DIRECTIONS) {
        this.load.image(`${breed}_idle_${dir}`, `assets/sprites/${breed}/${dir}.png`);
      }
      // Walk animations
      for (const dir of DIRECTIONS) {
        for (let f = 0; f < WALK_FRAMES; f++) {
          const frame = String(f).padStart(3, '0');
          this.load.image(`${breed}_walk_${dir}_${f}`, `assets/sprites/${breed}/walk/${dir}/frame_${frame}.png`);
        }
      }
    }

    // Load interaction animations (scratch, sit, eat) for ALL breeds
    const interactions = [
      { name: 'scratch', frames: 12 },
      { name: 'sit', frames: 8 },
      { name: 'eat', frames: 7 },
    ];
    for (const breed of BREEDS_WITH_SPRITES) {
      for (const anim of interactions) {
        for (let f = 0; f < anim.frames; f++) {
          const frame = String(f).padStart(3, '0');
          this.load.image(`${breed}_${anim.name}_${f}`, `assets/sprites/${breed}/interact/${anim.name}/frame_${frame}.png`);
        }
      }
    }

    // Load sleep animation for all breeds (10 frames each)
    for (const breed of BREEDS_WITH_SPRITES) {
      for (let f = 0; f < 10; f++) {
        const frame = String(f).padStart(3, '0');
        this.load.image(`${breed}_sleep_${f}`, `assets/sprites/${breed}/interact/sleep/frame_${frame}.png`);
      }
    }

    // Load sound effects — only wildcat has recorded vocalizations
    // Other breeds use pitch-shifted wildcat sounds (handled in RoomScene)
    this.load.audio('wildcat_meow', 'assets/sfx/wildcat_meow.mp3');
    this.load.audio('wildcat_chirp', 'assets/sfx/wildcat_chirp.mp3');
    this.load.audio('sfx_fish_earn', 'assets/sfx/fish_earn.mp3');
    this.load.audio('sfx_block_slide', 'assets/sfx/block_slide.mp3');
    this.load.audio('sfx_purr', 'assets/sfx/purr.mp3');
    this.load.audio('sfx_day_bell', 'assets/sfx/day_bell.mp3');
    this.load.audio('sfx_job_accept', 'assets/sfx/job_accept.mp3');
    this.load.audio('sfx_chapter', 'assets/sfx/chapter_complete.mp3');
    this.load.audio('sfx_tap', 'assets/sfx/ui_tap.mp3');
    this.load.audio('sfx_hiss', 'assets/sfx/cat_hiss.mp3');

    // Load furniture sprites
    const furnitureIds = [
      'straw_bed', 'scratching_post', 'lantern', 'cushioned_basket',
      'bookshelf', 'potted_catnip', 'rug_wool', 'candle_stand',
      'woolen_blanket', 'fish_barrel', 'herb_rack', 'stone_hearth',
      'notice_board', 'saints_icon', 'fish_bone_mobile',
    ];
    for (const id of furnitureIds) {
      this.load.image(`furniture_${id}`, `assets/sprites/furniture/${id}.png`);
    }

    // Load dialogue scene art
    for (const scene of ['guildhall', 'rooftop', 'granary']) {
      this.load.image(`dialogue_${scene}`, `assets/sprites/dialogues/${scene}.png`);
    }

    // Load puzzle block sprites
    for (const block of ['crate', 'barrel', 'flour_sack', 'cart', 'pew']) {
      this.load.image(`block_${block}`, `assets/sprites/blocks/${block}.png`);
    }

    // Load rat, dog, fish, and barrel sprites
    this.load.image('rat', 'assets/sprites/rat.png');
    this.load.image('dog', 'assets/sprites/dog.png');
    this.load.image('guard', 'assets/sprites/guard.png');
    this.load.image('fish_sprite', 'assets/sprites/fish.png');
    this.load.image('barrel_sprite', 'assets/sprites/barrel.png');

    // Load minigame pixel art sprites (generated via PixelLab 2026-04-10)
    // Patrol
    this.load.image('lantern_lit', 'assets/sprites/patrol/lantern_lit.png');
    this.load.image('lantern_dark', 'assets/sprites/patrol/lantern_dark.png');
    this.load.image('lantern_trap', 'assets/sprites/patrol/lantern_trap.png');
    this.load.image('prowler_sprite', 'assets/sprites/patrol/prowler.png');
    // Ritual
    this.load.image('candle_sprite', 'assets/sprites/ritual/candle.png');
    this.load.image('altar_sprite', 'assets/sprites/ritual/altar.png');
    // Heist
    this.load.image('lock_body', 'assets/sprites/heist/lock_body.png');
    // Brawl
    this.load.image('rat_boss', 'assets/sprites/brawl/rat_boss.png');
    this.load.image('rat_skirmisher', 'assets/sprites/brawl/rat_skirmisher.png');
    this.load.image('arena_floor', 'assets/sprites/brawl/arena_floor.png');
    // Fishing
    this.load.image('bobber_sprite', 'assets/sprites/fishing/bobber.png');
    this.load.image('dock_sprite', 'assets/sprites/fishing/dock.png');
    this.load.image('water_tile', 'assets/sprites/fishing/water_tile.png');
    // Pounce
    this.load.image('block_wood', 'assets/sprites/pounce/block_wood.png');
    this.load.image('block_stone', 'assets/sprites/pounce/block_stone.png');
    this.load.image('block_glass', 'assets/sprites/pounce/block_glass.png');
    // Roof Scout
    this.load.image('roof_ledge', 'assets/sprites/roof_scout/ledge.png');
    this.load.image('roof_wall', 'assets/sprites/roof_scout/wall.png');
    this.load.image('roof_summit', 'assets/sprites/roof_scout/summit.png');

    // Load crest logo
    this.load.image('crest', 'assets/sprites/crest.png');

    // Load scene art
    this.load.image('scene_guildhall', 'assets/sprites/scenes/guildhall.png');
    this.load.image('scene_town', 'assets/sprites/scenes/town.png');
    this.load.image('scene_town_day', 'assets/sprites/scenes/town_day.png');
    this.load.image('scene_town_dusk', 'assets/sprites/scenes/town_dusk.png');
    this.load.image('scene_town_plague', 'assets/sprites/scenes/town_plague.png');
    for (const [room, path] of Object.entries(roomArt)) this.load.image('guild_' + room, path);

    // Placeholder texture for non-sprite breeds
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    this.textures.addCanvas('pixel', canvas);
  }

  create(): void {
    // Generate a reusable white-circle particle texture so every scene can
    // create particle bursts without needing a dedicated sprite. Scenes tint
    // the particle via config (e.g. tint: 0x6abe3f for green catnip bursts).
    if (!this.textures.exists('particle_pixel')) {
      const pixelGfx = this.add.graphics();
      pixelGfx.fillStyle(0xffffff, 1);
      pixelGfx.fillCircle(4, 4, 4);
      pixelGfx.generateTexture('particle_pixel', 8, 8);
      pixelGfx.destroy();
    }

    // Create walk animations for each breed/direction
    for (const breed of BREEDS_WITH_SPRITES) {
      for (const dir of DIRECTIONS) {
        const frames: Phaser.Types.Animations.AnimationFrame[] = [];
        for (let f = 0; f < WALK_FRAMES; f++) {
          frames.push({ key: `${breed}_walk_${dir}_${f}` });
        }
        this.anims.create({
          key: `${breed}_walk_${dir}`,
          frames,
          frameRate: 8,
          repeat: -1,
        });
      }
    }

    // Create interaction animations for ALL breeds
    for (const breed of BREEDS_WITH_SPRITES) {
      for (const { name, frames } of [
        { name: 'scratch', frames: 12 },
        { name: 'sit', frames: 8 },
        { name: 'eat', frames: 7 },
      ]) {
        const animFrames: Phaser.Types.Animations.AnimationFrame[] = [];
        for (let f = 0; f < frames; f++) {
          animFrames.push({ key: `${breed}_${name}_${f}` });
        }
        this.anims.create({
          key: `${breed}_${name}`,
          frames: animFrames,
          frameRate: 6,
          repeat: 0,
        });
      }
    }

    // Create sleep animations for all breeds
    for (const breed of BREEDS_WITH_SPRITES) {
      const sleepFrames: Phaser.Types.Animations.AnimationFrame[] = [];
      for (let f = 0; f < 10; f++) {
        sleepFrames.push({ key: `${breed}_sleep_${f}` });
      }
      this.anims.create({
        key: `${breed}_sleep`,
        frames: sleepFrames,
        frameRate: 4,
        repeat: -1, // loop — cat sleeps until disturbed
      });
    }

    this.scene.start('TitleScene');
  }
}
