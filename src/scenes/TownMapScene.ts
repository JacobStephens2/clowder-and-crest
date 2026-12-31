import Phaser from 'phaser';
import { eventBus } from '../utils/events';
import { DPR, GAME_WIDTH, GAME_HEIGHT, ALL_BREED_IDS, BREED_NAMES } from '../utils/constants';
import { TouchJoystick } from '../ui/touchJoystick';
import { getGameState, getAcceptedJob, getWorkedCatIds } from '../main';
import { destination } from '../systems/Approaches';
import { guildLayout } from '../ui/Guildhall';
import { TownStreet } from '../ui/TownStreet';
import { TownWorld, townFor } from '../ui/TownWorld';
import { mountStage } from '../world3d/mount';
import { openOffers } from '../systems/Workday';
import type { JobDef } from '../systems/JobBoard';
import { getCurrentPhase } from '../systems/DayTimer';

import { miniatureOn } from '../world3d/preference';
import { world3d } from '../world3d/engine';
import { playSfx } from '../systems/SfxManager';
import { getReputationRecruitModifier } from '../systems/ReputationSystem';
import { getAvailableRecruits } from '../systems/CatManager';
import type { SaveData } from '../systems/SaveManager';

// ── Grid layout ──
const COLS = 8;
const ROWS = 10;
const TILE = 44;
const GRID_W = COLS * TILE;
const GRID_H = ROWS * TILE;
const GRID_LEFT = Math.floor((GAME_WIDTH - GRID_W) / 2);
const GRID_TOP = 50;

// Tile types
const PATH = 0;
const GRASS = 1;
const BUILDING = 2;

// Building definitions
interface BuildingDef {
  id: string;
  name: string;
  col: number;
  row: number;
  w: number;   // width in tiles
  h: number;   // height in tiles
  doorCol: number;
  doorRow: number;
  color: number;
  roofColor: number;
}

const BUILDINGS: BuildingDef[] = [
  { id: 'cathedral', name: 'Cathedral', col: 0, row: 0, w: 3, h: 2, doorCol: 1, doorRow: 2, color: 0x282622, roofColor: 0x3a3530 },
  // Guildhall sits in the gap between the cathedral and the castle.
  // Per user feedback (2026-04-08): "add a spot on the town map that
  // lets the player return to the guild by movement rather than
  // needing to tap on the guild icon on the bottom of the screen."
  // Walking onto the door tile auto-enters via checkDoorProximity,
  // mirroring the Job Board pattern.
  { id: 'guildhall', name: 'Guildhall', col: 3, row: 0, w: 2, h: 2, doorCol: 3, doorRow: 2, color: 0x4a3a28, roofColor: 0x6b4a28 },
  { id: 'castle', name: 'Castle', col: 5, row: 0, w: 3, h: 2, doorCol: 6, doorRow: 2, color: 0x2e2a26, roofColor: 0x3a3632 },
  { id: 'tavern', name: 'Tavern', col: 0, row: 4, w: 2, h: 2, doorCol: 1, doorRow: 6, color: 0x2a2420, roofColor: 0x3a2a22 },
  { id: 'market', name: 'Market', col: 6, row: 4, w: 2, h: 2, doorCol: 6, doorRow: 6, color: 0x2a2620, roofColor: 0x3a2e28 },
  { id: 'jobs', name: 'Job Board', col: 3, row: 3, w: 2, h: 1, doorCol: 4, doorRow: 4, color: 0x3a3530, roofColor: 0x4a4038 },
  { id: 'docks', name: 'Docks', col: 0, row: 7, w: 2, h: 2, doorCol: 1, doorRow: 7, color: 0x2a3028, roofColor: 0x3a4030 },
  { id: 'carpenter', name: 'Carpenter', col: 3, row: 7, w: 2, h: 1, doorCol: 4, doorRow: 8, color: 0x3a2e22, roofColor: 0x4a3e28 },
  { id: 'mill', name: 'Mill', col: 6, row: 7, w: 2, h: 2, doorCol: 6, doorRow: 7, color: 0x2e2822, roofColor: 0x3e3828 },
];

function buildGrid(): number[][] {
  const grid: number[][] = [];
  for (let r = 0; r < ROWS; r++) {
    const row: number[] = [];
    for (let c = 0; c < COLS; c++) {
      // Edges are grass
      if (c === 0 || c === COLS - 1 || r === 0 || r === ROWS - 1) {
        row.push(GRASS);
      } else {
        row.push(PATH);
      }
    }
    grid.push(row);
  }
  // Place buildings as blocked tiles
  for (const b of BUILDINGS) {
    for (let r = b.row; r < b.row + b.h; r++) {
      for (let c = b.col; c < b.col + b.w; c++) {
        if (r >= 0 && r < ROWS && c >= 0 && c < COLS) {
          grid[r][c] = BUILDING;
        }
      }
    }
    // Ensure door tile is walkable
    if (b.doorRow >= 0 && b.doorRow < ROWS && b.doorCol >= 0 && b.doorCol < COLS) {
      grid[b.doorRow][b.doorCol] = PATH;
    }
  }
  // Ensure main streets are clear
  for (let c = 1; c < COLS - 1; c++) {
    grid[3][c] = PATH; // horizontal street
    grid[6][c] = PATH; // horizontal street
  }
  for (let r = 1; r < ROWS - 1; r++) {
    grid[r][3] = PATH; // vertical street left
    grid[r][4] = PATH; // vertical street right
  }
  return grid;
}

function toWorld(col: number, row: number): { x: number; y: number } {
  return {
    x: GRID_LEFT + col * TILE + TILE / 2,
    y: GRID_TOP + row * TILE + TILE / 2,
  };
}

export class TownMapScene extends Phaser.Scene {
  /** The painted street on wide screens, or the 3D town on any screen. */
  private street?: TownStreet | TownWorld;

  refreshStreet() { this.street?.refresh(); }

  // Accept an offer while already in the square without respawning the cat.
  walkToJob(job: JobDef): boolean {
    if (!this.street) return false;
    this.street.visit(destination(job).toLowerCase(), true);
    return true;
  }

  update(_time: number, delta: number) {
    this.street?.update(delta);
  }

  private grid: number[][] = [];
  private playerPos = { col: 4, row: 8 };
  private playerSprite: Phaser.GameObjects.Sprite | null = null;
  private playerIndicator: Phaser.GameObjects.Graphics | null = null;
  private isMoving = false;
  private catBreed = 'wildcat';
  private buildingLabels: Map<string, Phaser.GameObjects.Text> = new Map();
  private promptText: Phaser.GameObjects.Text | null = null;
  private activeDoor: BuildingDef | null = null;
  /** When set, walkPathThenEnter is in flight toward this building.
   *  Used by checkDoorProximity to suppress the door-tile auto-enter
   *  for OTHER buildings the player passes through on the way (e.g.
   *  walking to the Guildhall from the spawn point passes through the
   *  Jobs door tile, which used to hijack the walk and open the job
   *  board overlay). */
  private walkingToBuilding: BuildingDef | null = null;
  private strayCats: { breed: string; col: number; row: number; sprite: Phaser.GameObjects.Sprite; nameLabel: Phaser.GameObjects.Text }[] = [];
  /** Recruited cats wandering the town. Tracked per-instance so the
   *  player can tap them and trigger an interaction. Per user
   *  feedback (2026-04-08): "in the town scene, the player should be
   *  able to click cats that have already joined the guild to have
   *  their cat interact with that cat." */
  private npcCats: { cat: SaveData['cats'][number]; sprite: Phaser.GameObjects.Sprite }[] = [];
  private visiting = false;

  constructor() {
    super({ key: 'TownMapScene' });
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#1c1b19');
    this.cameras.main.setZoom(DPR);
    this.cameras.main.centerOn(GAME_WIDTH / 2, GAME_HEIGHT / 2);
    this.cameras.main.fadeIn(250, 10, 9, 8);

    const save = getGameState();
    // Only one route and one input surface run at once. Recreate the map
    // on a layout change, including any pending job held by the session.
    const layout = guildLayout();
    const resize = () => this.scene.restart();
    layout.addEventListener('change', resize);
    this.events.once('shutdown', () => {
      layout.removeEventListener('change', resize);
      this.street?.destroy();
      this.street = undefined;
      this.input.enabled = true;
    });
    const actions = {
      enter: (id: string) => {
        const building = BUILDINGS.find(b => b.id === id)!;
        if (id === 'guildhall') eventBus.emit('navigate', 'GuildhallScene');
        else if (!getAcceptedJob() && openOffers(save!).some(j => destination(j) === building.name)) {
          eventBus.emit('show-town-overlay', building.name);
        } else this.enterBuilding(building);
      },
      greet: (cat: SaveData['cats'][number]) => this.showCatInteraction(cat),
    };
    let town: ReturnType<typeof townFor> | undefined;
    const stage = save && mountStage(this, () => (town = townFor(save)).stage);
    if (save && (layout.matches || stage)) {
      this.input.enabled = !layout.matches;
      this.cameras.main.setVisible(!layout.matches);
      if (stage) this.street = new TownWorld(town!, save, BUILDINGS, actions, layout.matches ? undefined : this.touchTown());
      else this.street = new TownStreet(save, BUILDINGS, actions);
      eventBus.emit('show-ui');
      eventBus.emit('set-active-tab', 'town');
      const job = getAcceptedJob();
      if (job) this.walkToJob(job);
      return;
    }
    // Per playtest (2026-04-18): "in the town scene, make it so the
    // cat the player moves around is a cat that still hasn't worked
    // that day." Pick the first unworked cat; fall back to the player
    // cat if all have worked.
    const worked = getWorkedCatIds();
    const unworkedCat = save?.cats.find(c => !worked.has(c.id) && !save.stationedCats.some(s => s.catId === c.id)) ?? save?.cats.find(c => c.isPlayer);
    this.catBreed = unworkedCat?.breed ?? 'wildcat';
    this.isMoving = false;
    this.strayCats = [];
    this.npcCats = [];
    this.visiting = false;
    this.activeDoor = null;
    // Defensive resets per user feedback (2026-04-08): "I clicked the
    // guildhall on the town scene and my cat went to the guildhall,
    // but I couldn't enter the guildhall, and then my cat got stuck
    // on the guildhall entry spot and couldn't move to any other
    // spots." Two latent state-leak risks fixed:
    //   1. walkingToBuilding wasn't reset in create(), so a directed
    //      walk that ended via the auto-enter path (which doesn't go
    //      through walkPathThenEnter's clearing branch) left the
    //      flag pointing at the previous destination. On the next
    //      scene load, that flag would re-enable the auto-enter for
    //      the SAME building.
    //   2. playerPos persisted across scene loads, so if the player
    //      had walked to the guildhall door, the next TownMapScene
    //      load spawned them ON the door tile — and the next time
    //      checkDoorProximity ran, the auto-enter could refire and
    //      bounce them right back into the guildhall.
    // Both are now explicitly reset on every create().
    this.walkingToBuilding = null;
    this.playerPos = { col: 4, row: 8 };
    this.buildingLabels = new Map();

    // Build grid
    this.grid = buildGrid();

    // Draw map
    this.drawMap();
    this.drawBuildings();

    // Spawn player
    this.spawnPlayer();

    // Spawn a few wandering NPC cats
    this.spawnNPCCats();

    // Spawn recruitable stray cats
    if (!getAcceptedJob()) {
      this.spawnStrayCats();
      this.spawnMerchant();
    }

    // Spawn plague rats if active
    const save2 = getGameState();
    if (save2?.flags.ratPlagueStarted && !save2.flags.ratPlagueResolved) {
      this.spawnPlagueRats();
    }

    // Controls
    this.setupControls();

    // Virtual joystick — uses the shared TouchJoystick helper. Hidden
    // at rest, floating, scaled radial dead zone, brighter active state.
    // Activates on any touch BELOW the town grid; touches inside the
    // grid still go to the tap-to-walk handler in setupControls().
    new TouchJoystick(this, {
      homeX: GAME_WIDTH / 2,
      homeY: GAME_HEIGHT - 120,
      activationMinY: 650,
      cooldownMs: 200,
      onMoveTick: (mdy, mdx) => {
        if (this.isMoving || this.visiting || this.walkingToBuilding || document.body.classList.contains('desk-blocked')) return;
        this.movePlayer(mdx, mdy);
      },
    });

    // Prompt text for building interactions
    this.promptText = this.add.text(GAME_WIDTH / 2, GRID_TOP + GRID_H + 8, '', {
      fontFamily: 'Georgia, serif', fontSize: '12px', color: '#c4956a',
    }).setOrigin(0.5).setAlpha(0);

    const accepted = getAcceptedJob();
    if (accepted) {
      const building = BUILDINGS.find(b => b.name === destination(accepted))!;
      const door = toWorld(building.doorCol, building.doorRow);
      const ring = this.add.circle(door.x, door.y, TILE / 2, 0xffc05b, 0.2).setStrokeStyle(2, 0xffd682);
      const label = this.add.text(GAME_WIDTH / 2, GRID_TOP + GRID_H + 35, `Off to the ${building.name} · ${accepted.name}`, {
        fontFamily: 'Georgia, serif', fontSize: '15px', color: '#ffd682',
      }).setOrigin(0.5);
      this.input.enabled = false;
      this.time.delayedCall(100, () => this.walkToThenEnter(building));
      this.events.once('arrival', () => {
        ring.destroy();
        label.destroy();
        this.input.enabled = true;
      });
    } else {
      this.input.enabled = true;
    }

    // Ambient mist
    for (let i = 0; i < 4; i++) {
      const mist = this.add.ellipse(
        GRID_LEFT + Math.random() * GRID_W,
        GRID_TOP + GRID_H * 0.6 + Math.random() * GRID_H * 0.4,
        40 + Math.random() * 30, 8, 0x1c1b19, 0.2
      );
      this.tweens.add({
        targets: mist,
        x: mist.x + 30 + Math.random() * 20,
        alpha: 0,
        duration: 6000 + Math.random() * 4000,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    // Clean up timers and tweens when scene stops (prevents memory leaks)
    this.events.once('shutdown', () => {
      this.time.removeAllEvents();
      this.tweens.killAll();
      this.input.keyboard?.removeAllListeners();
    });

    eventBus.emit('show-ui');
    eventBus.emit('set-active-tab', 'town');
  }

  /** Phone controls for the 3D town: a quick tap walks there, a drag in the
   *  lower half is the thumb stick. Returns the stick's live push. */
  private touchTown(): () => { x: number; y: number } {
    const stick = new TouchJoystick(this, {
      homeX: GAME_WIDTH / 2, homeY: GAME_HEIGHT - 170, activationMinY: 470, cooldownMs: 200, onMoveTick: () => {},
    });
    let dragged = false;
    // A minigame's Quit acts on finger down; that finger then lifts over the town.
    let pressedHere = false;
    this.input.on('pointerdown', () => { dragged = false; pressedHere = true; });
    this.input.on('pointermove', () => { if (stick.isActive) dragged = true; });
    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      const ours = pressedHere;
      pressedHere = false;
      if (!ours || dragged || pointer.getDuration() > 500 || pointer.getDistance() > 14 * DPR) return;
      const box = this.game.canvas.getBoundingClientRect();
      (this.street as TownWorld).tap(box.left + pointer.x / this.scale.width * box.width, box.top + pointer.y / this.scale.height * box.height);
    });
    return () => stick.push;
  }

  private drawMap(): void {
    const gfx = this.add.graphics();

    // Time of day tint
    const phase = getCurrentPhase();
    const isDusk = phase === 'Afternoon' || phase === 'Dusk';
    const isNight = phase === 'Night' || phase === 'Late Night';
    const sky = this.add.image(GAME_WIDTH / 2, GAME_HEIGHT, isDusk ? 'scene_town_dusk' : 'scene_town')
      .setOrigin(0.5, 1).setAlpha(0.46).setDepth(-1);
    sky.setScale(Math.max(GAME_WIDTH / sky.width, GAME_HEIGHT / sky.height));
    gfx.lineStyle(2, 0x997048);
    gfx.strokeRect(GRID_LEFT - 2, GRID_TOP - 2, GRID_W + 4, GRID_H + 4);

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const x = GRID_LEFT + c * TILE;
        const y = GRID_TOP + r * TILE;
        const tile = this.grid[r][c];

        if (tile === PATH) {
          // Cobblestone path
          const shade = (c + r) % 2 === 0 ? 0x2e2a25 : 0x322e28;
          gfx.fillStyle(shade);
          gfx.fillRect(x, y, TILE, TILE);
          // Stone block lines
          gfx.lineStyle(1, 0x252220, 0.15);
          gfx.lineBetween(x, y + TILE / 2, x + TILE, y + TILE / 2);
          const offset = (r % 2) * (TILE / 2);
          gfx.lineBetween(x + offset, y, x + offset, y + TILE);
          gfx.lineBetween(x + offset + TILE / 2, y, x + offset + TILE / 2, y + TILE);
        } else if (tile === GRASS) {
          gfx.fillStyle(0x1e2a1e);
          gfx.fillRect(x, y, TILE, TILE);
          // Grass tufts
          gfx.fillStyle(0x2a3a2a, 0.4);
          const seed = c * 7 + r * 13;
          gfx.fillCircle(x + (seed % 30) + 8, y + ((seed * 3) % 30) + 8, 3);
        }
      }
    }

    // Night/dusk overlay
    if (isNight) {
      gfx.fillStyle(0x0a0a14, 0.4);
      gfx.fillRect(GRID_LEFT, GRID_TOP, GRID_W, GRID_H);
    } else if (isDusk) {
      gfx.fillStyle(0x1a0a0a, 0.15);
      gfx.fillRect(GRID_LEFT, GRID_TOP, GRID_W, GRID_H);
    }
  }

  private drawBuildings(): void {
    const art: Record<string, string> = {
      cathedral: 'furniture_saints_icon', guildhall: 'crest', castle: 'furniture_candle_stand',
      market: 'furniture_fish_barrel', tavern: 'furniture_stone_hearth',
      docks: 'fish_sprite', mill: 'block_flour_sack',
    };
    for (const b of BUILDINGS) {
      const x = GRID_LEFT + b.col * TILE;
      const y = GRID_TOP + b.row * TILE;
      const w = b.w * TILE;
      const h = b.h * TILE;

      const gfx = this.add.graphics();

      // Building body
      gfx.fillStyle(b.color);
      gfx.fillRoundedRect(x + 2, y + 2, w - 4, h - 4, 3);

      // Roof accent
      gfx.fillStyle(b.roofColor);
      gfx.fillRect(x + 2, y + 2, w - 4, 8);

      // Building-specific details
      this.drawBuildingDetails(gfx, b, x, y, w, h);

      // Door glow (torch light at entrance)
      const doorX = GRID_LEFT + b.doorCol * TILE + TILE / 2;
      const doorY = GRID_TOP + b.doorRow * TILE + TILE / 2;
      gfx.fillStyle(0xdda055, 0.12);
      gfx.fillCircle(doorX, doorY, 16);
      gfx.fillStyle(0xdda055, 0.25);
      gfx.fillCircle(doorX, doorY, 6);

      // Torch flicker animation
      const torch = this.add.circle(doorX, doorY - 2, 3, 0xdda055, 0.5);
      this.tweens.add({
        targets: torch, alpha: 0.2, scaleX: 0.7, scaleY: 0.7,
        duration: 400 + Math.random() * 200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
      });

      // Building name
      if (art[b.id]) {
        const icon = this.add.image(x + w / 2, y + 34, art[b.id]);
        icon.setScale(40 / Math.max(icon.width, icon.height));
      }
      const labelY = y + (b.h === 1 ? 24 : 64);
      const label = this.add.text(x + w / 2, labelY, b.name, {
        fontFamily: 'Georgia, serif',
        fontSize: '13px', resolution: Math.max(2, DPR),
        color: '#f4d39d', stroke: '#1a120f', strokeThickness: 3,
        align: 'center',
        wordWrap: { width: w - 8 },
      }).setOrigin(0.5);
      this.buildingLabels.set(b.id, label);

      // Make building interactive — only for the hand cursor on desktop.
      // The actual click routing happens in the global pointerdown handler
      // (setupControls) so that there's a single source of truth and the
      // tap-to-move handler doesn't compete with a per-building handler
      // for the same tap. Without this unification, every tap on a
      // building fired BOTH walkToThenEnter (from the hit zone) AND a
      // single-step movePlayer (from the global handler), and the
      // isMoving guard made the resulting walk unreliable.
      const hitZone = this.add.zone(x + w / 2, y + h / 2, w, h);
      hitZone.setInteractive({ useHandCursor: true });
    }
  }

  private drawBuildingDetails(gfx: Phaser.GameObjects.Graphics, b: BuildingDef, x: number, y: number, w: number, h: number): void {
    switch (b.id) {
      case 'cathedral': {
        // Steeple / cross
        const cx = x + w / 2;
        gfx.fillStyle(b.roofColor);
        gfx.fillTriangle(cx - 15, y + 10, cx, y - 6, cx + 15, y + 10);
        gfx.fillStyle(0x6b5b3e, 0.6);
        gfx.fillRect(cx - 1, y - 12, 3, 10);
        gfx.fillRect(cx - 4, y - 8, 9, 2);
        // Stained glass window
        gfx.fillStyle(0x4a5a6a, 0.25);
        gfx.fillCircle(cx, y + h / 2, 8);
        gfx.fillStyle(0x6b5b3e, 0.1);
        gfx.fillRect(cx - 1, y + h / 2 - 8, 2, 16);
        break;
      }
      case 'castle': {
        // Battlements
        const bw = 8;
        for (let bx = x + 4; bx < x + w - 4; bx += bw * 2) {
          gfx.fillStyle(b.roofColor);
          gfx.fillRect(bx, y - 4, bw, 8);
        }
        // Gate
        gfx.fillStyle(0x1a1818);
        gfx.fillRect(x + w / 2 - 8, y + h - 18, 16, 18);
        gfx.fillStyle(0x3a3530, 0.5);
        gfx.fillRect(x + w / 2 - 7, y + h - 17, 14, 1);
        gfx.fillRect(x + w / 2 - 7, y + h - 12, 14, 1);
        gfx.fillRect(x + w / 2 - 7, y + h - 7, 14, 1);
        break;
      }
      case 'tavern': {
        // Windows with warm glow
        gfx.fillStyle(0x8a6a3a, 0.2);
        gfx.fillRect(x + 8, y + 16, 12, 10);
        gfx.fillRect(x + w - 20, y + 16, 12, 10);
        // Glow
        gfx.fillStyle(0xdda055, 0.06);
        gfx.fillCircle(x + 14, y + 21, 14);
        gfx.fillCircle(x + w - 14, y + 21, 14);
        break;
      }
      case 'market': {
        // Awning stripes
        gfx.fillStyle(0x4a3a28, 0.5);
        for (let sx = x + 6; sx < x + w - 6; sx += 10) {
          gfx.fillRect(sx, y + 10, 4, h - 16);
        }
        // Crates
        gfx.fillStyle(0x4a3a28);
        gfx.fillRect(x + 6, y + h - 14, 10, 8);
        gfx.fillRect(x + w - 16, y + h - 14, 10, 8);
        break;
      }
      case 'jobs': {
        // Notice board posts
        gfx.fillStyle(0x5a4a3a);
        gfx.fillRect(x + 8, y + 4, 4, h - 8);
        gfx.fillRect(x + w - 12, y + 4, 4, h - 8);
        // Papers
        gfx.fillStyle(0x8b7355, 0.3);
        gfx.fillRect(x + 16, y + 8, 12, 8);
        gfx.fillRect(x + 32, y + 6, 10, 10);
        gfx.fillRect(x + w - 30, y + 8, 14, 8);
        break;
      }
      case 'docks': {
        // Water edge
        gfx.fillStyle(0x2a3a4a, 0.4);
        gfx.fillRect(x + 2, y + h - 10, w - 4, 8);
        // Rope coils
        gfx.lineStyle(1, 0x6b5b3e, 0.3);
        gfx.strokeCircle(x + 12, y + 20, 5);
        gfx.strokeCircle(x + w - 12, y + 20, 5);
        break;
      }
      case 'mill': {
        // Wheel/fan
        const mx = x + w / 2;
        const my = y + h / 2 - 4;
        gfx.lineStyle(2, 0x5a4a3a, 0.5);
        for (let a = 0; a < 4; a++) {
          const angle = (a * Math.PI) / 2 + Date.now() * 0.001;
          gfx.lineBetween(mx, my, mx + Math.cos(angle) * 14, my + Math.sin(angle) * 14);
        }
        gfx.fillStyle(0x5a4a3a, 0.5);
        gfx.fillCircle(mx, my, 3);
        break;
      }
      case 'carpenter': {
        // Saw and wood planks
        gfx.fillStyle(0x5a4a3a, 0.5);
        gfx.fillRect(x + 6, y + h / 2 - 2, w - 12, 4); // workbench
        // Wood planks
        gfx.fillStyle(0x6a5a3a, 0.4);
        gfx.fillRect(x + 8, y + 4, 14, 5);
        gfx.fillRect(x + w - 22, y + 4, 14, 5);
        break;
      }
    }
  }

  private spawnPlayer(): void {
    const { x, y } = toWorld(this.playerPos.col, this.playerPos.row);

    // Golden indicator
    this.playerIndicator = this.add.graphics();
    this.playerIndicator.fillStyle(0xdda055, 0.4);
    this.playerIndicator.fillTriangle(-6, 0, 0, -4, 6, 0);
    this.playerIndicator.fillTriangle(-6, 0, 0, 4, 6, 0);
    this.playerIndicator.setPosition(x, y - 20);

    // Cat sprite
    const idleKey = `${this.catBreed}_idle_south`;
    if (this.textures.exists(idleKey)) {
      this.playerSprite = this.add.sprite(x, y, idleKey);
      this.playerSprite.setScale(0.8);
      this.playerSprite.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
    }

    // Bob animation on indicator
    this.tweens.add({
      targets: this.playerIndicator,
      y: y - 24,
      duration: 1000,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private spawnNPCCats(): void {
    const save = getGameState();
    if (!save || save.cats.length < 2) return;
    this.npcCats = [];

    // Pick guild cats (excluding the player) to wander the town. Each
    // sprite is associated with its actual cat object so the click
    // handler can show that specific cat's name and trigger an
    // interaction beat.
    const guildCats = save.cats.filter((c) => !c.isPlayer);
    const pathTiles: { col: number; row: number }[] = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (this.grid[r][c] === PATH && r >= 4 && !(r === 5 && c === 5) &&
            !BUILDINGS.some(b => b.doorRow === r && b.doorCol === c)) {
          pathTiles.push({ col: c, row: r });
        }
      }
    }

    const count = Math.min(2, guildCats.length, pathTiles.length);
    for (let i = 0; i < count; i++) {
      const cat = guildCats[i];
      const breed = cat.breed;
      const tile = pathTiles[Math.floor(Math.random() * pathTiles.length)];
      pathTiles.splice(pathTiles.indexOf(tile), 1);

      const { x, y } = toWorld(tile.col, tile.row);
      const dir = ['south', 'north', 'east', 'west'][Math.floor(Math.random() * 4)];
      const key = `${breed}_idle_${dir}`;
      if (this.textures.exists(key)) {
        const npc = this.add.sprite(x, y, key);
        npc.setScale(0.7);
        npc.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
        npc.setAlpha(0.8);
        // Tappable — opens a small interaction popup naming this
        // specific guild cat.
        npc.setInteractive({ useHandCursor: true });
        // Per playtest (2026-04-18): "when i click a cat, make the
        // cat i am controlling move to that cat before that cat's
        // response is displayed."
        npc.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, event: Phaser.Types.Input.EventData) => {
          event.stopPropagation();
          // Walk to the NPC's tile, then show the interaction
          const npcTile = { col: Math.floor((npc.x - GRID_LEFT) / TILE), row: Math.floor((npc.y - GRID_TOP) / TILE) };
          if (this.playerPos.col !== npcTile.col || this.playerPos.row !== npcTile.row) {
            this.walkToTile(npcTile.col, npcTile.row, () => this.showCatInteraction(cat));
          } else {
            this.showCatInteraction(cat);
          }
        });
        this.npcCats.push({ cat, sprite: npc });

        // Gentle wander — stay on walkable tiles
        let npcCol = tile.col;
        let npcRow = tile.row;
        this.time.addEvent({
          delay: 3000 + Math.random() * 4000,
          callback: () => {
            // Pick a random adjacent walkable tile
            const dirs = [{ dc: 0, dr: -1 }, { dc: 0, dr: 1 }, { dc: -1, dr: 0 }, { dc: 1, dr: 0 }];
            const shuffled = dirs.sort(() => Math.random() - 0.5);
            for (const d of shuffled) {
              const nc = npcCol + d.dc;
              const nr = npcRow + d.dr;
              if (nc >= 0 && nc < COLS && nr >= 0 && nr < ROWS && this.grid[nr][nc] === PATH) {
                npcCol = nc;
                npcRow = nr;
                const dest = toWorld(nc, nr);
                const walkDir = Math.abs(d.dc) > Math.abs(d.dr) ? (d.dc > 0 ? 'east' : 'west') : (d.dr > 0 ? 'south' : 'north');
                const walkKey = `${breed}_walk_${walkDir}`;
                if (!npc.active) return;
                if (this.anims.exists(walkKey) && npc.anims.currentAnim?.key !== walkKey) {
                  npc.play(walkKey);
                }
                this.tweens.add({
                  targets: npc, x: dest.x, y: dest.y, duration: 600, ease: 'Linear',
                  onComplete: () => {
                    if (!npc.active) return;
                    const idleDir = `${breed}_idle_${walkDir}`;
                    if (this.textures.exists(idleDir)) { npc.stop(); npc.setTexture(idleDir); }
                  },
                });
                break;
              }
            }
          },
          loop: true,
        });
      }
    }
  }

  private spawnStrayCats(): void {
    const save = getGameState();
    if (!save) return;
    this.strayCats = [];

    const recruits = getAvailableRecruits(save);
    const text = (x: number, y: number, label: string, size: number, color = '#ffe1ac') =>
      this.add.text(x, y, label, {
        fontFamily: 'Georgia, serif', fontSize: size + 'px', resolution: Math.max(2, DPR),
        color, stroke: '#1e1212', strokeThickness: 3,
      }).setOrigin(0.5);
    text(195, 641, this.sys.game.device.input.touch
      ? 'Tap to visit a building or drag below to walk'
      : 'WASD or arrows to walk  ·  Click or Enter to visit', 13);
    if (recruits.length === 0) return;
    text(195, 528, 'Meet the strays', 19);

    // Find walkable tiles away from player and buildings
    const pathTiles: { col: number; row: number }[] = [];
    for (let r = 2; r < ROWS - 2; r++) {
      for (let c = 1; c < COLS - 1; c++) {
        if (this.grid[r][c] === PATH && r >= 4 && !(r === 5 && c === 5) &&
            !BUILDINGS.some(b => b.doorRow === r && b.doorCol === c)) {
          pathTiles.push({ col: c, row: r });
        }
      }
    }

    // Place up to 2 stray cats
    const count = Math.min(2, recruits.length, pathTiles.length);
    for (let i = 0; i < count; i++) {
      const breed = recruits[i];
      const tileIdx = Math.floor(Math.random() * pathTiles.length);
      const tile = pathTiles[tileIdx];
      pathTiles.splice(tileIdx, 1);

      const { x, y } = toWorld(tile.col, tile.row);
      const idleKey = `${breed.id}_idle_south`;

      let sprite: Phaser.GameObjects.Sprite;
      if (this.textures.exists(idleKey)) {
        sprite = this.add.sprite(x, y, idleKey);
        sprite.setScale(0.75);
        sprite.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
      } else {
        // Fallback — won't have sprite but still trackable
        sprite = this.add.sprite(x, y, 'pixel');
      }

      const nameLabel = text(x, y - 19, '?', 16, '#ffca6b');
      this.tweens.add({ targets: nameLabel, y: y - 23, duration: 800, yoyo: true, repeat: -1 });

      // Both the street and the invitation use the same route. A declined
      // invitation stays available until the cat joins or the day changes.
      const visit = (_p: Phaser.Input.Pointer, _x: number, _y: number, event: Phaser.Types.Input.EventData) => {
        event.stopPropagation();
        this.walkToTile(tile.col, tile.row, () => eventBus.emit('recruit-cat', breed.id));
      };
      sprite.setInteractive({ useHandCursor: true }).on('pointerdown', visit);
      const cx = count === 1 ? 195 : 105 + i * 180;
      const card = this.add.rectangle(cx, 584, 171, 72, 0x2d211e, 0.96).setStrokeStyle(1, 0xaa7847);
      const cost = Math.floor(breed.recruitCost * getReputationRecruitModifier(save.reputationScore));
      const [stat, value] = Object.entries(breed.baseStats).sort((a, b) => b[1] - a[1])[0];
      this.add.image(cx - 56, 584, breed.id + '_idle_east').setDisplaySize(54, 54);
      text(cx + 22, 565, breed.name, 15);
      text(cx + 22, 585, stat + ' ' + value, 13, '#dfc3a3');
      text(cx + 22, 604, cost + ' fish', 14, save.fish >= cost ? '#a6e7b4' : '#ffaf87');
      card.setInteractive({ useHandCursor: true }).on('pointerdown', visit)
        .on('pointerover', () => card.setFillStyle(0x49312a))
        .on('pointerout', () => card.setFillStyle(0x2d211e));

      this.strayCats.push({ breed: breed.id, col: tile.col, row: tile.row, sprite, nameLabel });

      // Gentle idle animation
      this.time.addEvent({
        delay: 4000 + Math.random() * 3000,
        callback: () => {
          const dirs = ['south', 'north', 'east', 'west'];
          const dir = dirs[Math.floor(Math.random() * dirs.length)];
          if (!sprite.active) return;
          const key = `${breed.id}_idle_${dir}`;
          if (this.textures.exists(key)) sprite.setTexture(key);
        },
        loop: true,
      });
    }
  }

  /** Visible-on-the-map traveling merchant. Per user request: "make the
   *  presence of the traveling merchant more clear - perhaps make a
   *  sprite / pixel art for him and place him on the town map when
   *  he's around and let the player click him to talk with him."
   *
   *  Mirrors the merchant trigger in main.ts:968 (chapter ≥ 2 every
   *  3rd day). Uses the existing guard.png NPC sprite as the visual
   *  until a dedicated merchant sprite is generated. Tap walks the cat
   *  to the merchant and then opens the town overlay (which contains
   *  the merchant section). */
  private spawnMerchant(): void {
    const save = getGameState();
    if (!save) return;
    if (save.chapter < 2 || save.day % 3 !== 0) return;

    // Anchor near the market building (col 6, row 4) so the merchant
    // visually associates with the market area. Use a fixed walkable
    // tile next to the market.
    const merchantCol = 5;
    const merchantRow = 5;
    if (this.grid[merchantRow][merchantCol] !== PATH) return;

    const { x, y } = toWorld(merchantCol, merchantRow);

    let sprite: Phaser.GameObjects.Sprite;
    if (this.textures.exists('guard')) {
      sprite = this.add.sprite(x, y, 'guard');
      sprite.setScale(0.85);
      sprite.setTint(0xddaa55); // warm tint to distinguish from a guard
      sprite.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
    } else {
      // Fallback rectangle if the asset failed to load
      const rect = this.add.rectangle(x, y, 18, 24, 0xddaa55).setStrokeStyle(1, 0x6b5b3e);
      sprite = rect as unknown as Phaser.GameObjects.Sprite;
    }

    // Label + bobbing coin indicator above the merchant
    const label = this.add.text(x, y - 22, 'Merchant', {
      fontFamily: 'Georgia, serif', fontSize: '8px', color: '#dda055',
    }).setOrigin(0.5);
    const coin = this.add.text(x, y - 32, '\u{1FA99}', {
      fontFamily: 'Georgia, serif', fontSize: '14px',
    }).setOrigin(0.5);
    this.tweens.add({
      targets: coin, y: y - 36, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
    });

    // Click → walk to the merchant tile, then open the town overlay
    // (which contains the merchant section). The town overlay handles
    // the actual purchase UI; this is just the discoverable entry point.
    sprite.setInteractive({ useHandCursor: true });
    sprite.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, event: Phaser.Types.Input.EventData) => {
      event.stopPropagation();
      this.walkToTile(merchantCol, merchantRow, () => eventBus.emit('show-merchant-overlay'));
    });
  }

  /** Follow a route to a visitor without opening unrelated doors on the way. */
  private walkToTile(col: number, row: number, onArrival: () => void): void {
    if (this.visiting || this.walkingToBuilding || this.isMoving) return;
    const path = this.findPath(col, row);
    if (!path) return;
    this.visiting = true;
    this.walkPathAndCallback(path, () => {
      this.visiting = false;
      if (!document.body.classList.contains('desk-blocked')) onArrival();
    });
  }

  private walkPathAndCallback(path: Array<{ col: number; row: number }>, onArrival: () => void): void {
    if (path.length === 0) { onArrival(); return; }
    const next = path[0];
    const stepDc = next.col - this.playerPos.col;
    const stepDr = next.row - this.playerPos.row;
    this.movePlayer(stepDc, stepDr);
    this.time.delayedCall(220, () => {
      if (this.playerPos.col === next.col && this.playerPos.row === next.row) {
        this.walkPathAndCallback(path.slice(1), onArrival);
      } else {
        onArrival(); // path blocked, just trigger immediately
      }
    });
  }

  private spawnPlagueRats(): void {
    // Scatter rat sprites around the town during the plague
    const pathTiles: { col: number; row: number }[] = [];
    for (let r = 1; r < ROWS - 1; r++) {
      for (let c = 1; c < COLS - 1; c++) {
        if (this.grid[r][c] === PATH) pathTiles.push({ col: c, row: r });
      }
    }
    const count = Math.min(5, pathTiles.length);
    for (let i = 0; i < count; i++) {
      const idx = Math.floor(Math.random() * pathTiles.length);
      const tile = pathTiles.splice(idx, 1)[0];
      const { x, y } = toWorld(tile.col, tile.row);

      if (this.textures.exists('rat')) {
        const rat = this.add.sprite(x, y, 'rat');
        rat.setScale(0.6);
        rat.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
        rat.setAlpha(0.7);
        // Skitter around
        this.time.addEvent({
          delay: 2000 + Math.random() * 3000,
          callback: () => {
            if (!rat.active) return;
            const nx = x + (Math.random() - 0.5) * TILE * 2;
            const ny = y + (Math.random() - 0.5) * TILE * 2;
            this.tweens.add({ targets: rat, x: Phaser.Math.Clamp(nx, GRID_LEFT + TILE, GRID_LEFT + GRID_W - TILE), y: Phaser.Math.Clamp(ny, GRID_TOP + TILE, GRID_TOP + GRID_H - TILE), duration: 400, ease: 'Linear' });
          },
          loop: true,
        });
      }
    }
  }

  private setupControls(): void {
    if (this.input.keyboard) {
      this.input.keyboard.on('keydown', (e: KeyboardEvent) => {
        if (!this.input.enabled || this.visiting || this.walkingToBuilding || document.body.classList.contains('desk-blocked') ||
            e.metaKey || e.ctrlKey || e.altKey ||
            (e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [contenteditable]'))) return;
        if (e.target instanceof HTMLButtonElement) {
          if (!/^(ArrowUp|ArrowDown|ArrowLeft|ArrowRight|[wasd])$/i.test(e.key)) return;
          e.target.blur();
        }
        switch (e.key) {
          case 'ArrowUp': case 'w': case 'W': this.movePlayer(0, -1); break;
          case 'ArrowDown': case 's': case 'S': this.movePlayer(0, 1); break;
          case 'ArrowLeft': case 'a': case 'A': this.movePlayer(-1, 0); break;
          case 'ArrowRight': case 'd': case 'D': this.movePlayer(1, 0); break;
          case 'Enter': case ' ':
            if (this.activeDoor) this.enterBuilding(this.activeDoor);
            break;
        }
      });
    }

    // Tap to move
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.visiting || this.walkingToBuilding || document.body.classList.contains('desk-blocked')) return;
      const wx = pointer.worldX;
      const wy = pointer.worldY;
      if (wx < GRID_LEFT || wx > GRID_LEFT + GRID_W || wy < GRID_TOP || wy > GRID_TOP + GRID_H) return;

      const col = Math.floor((wx - GRID_LEFT) / TILE);
      const row = Math.floor((wy - GRID_TOP) / TILE);
      if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return;

      // Tap on a building tile? Find which building and walk to its door.
      // This is the single source of truth for building taps — the per-
      // building hit zones no longer have click handlers (they only set
      // the hand cursor). Without this unified routing, taps on the job
      // board fired BOTH walkToThenEnter (from the hit zone) AND a
      // single-step movePlayer toward the tap, and the isMoving collision
      // made the cat fail to reach the door reliably.
      for (const b of BUILDINGS) {
        if (col >= b.col && col < b.col + b.w && row >= b.row && row < b.row + b.h) {
          const dist = Math.abs(this.playerPos.col - b.doorCol) + Math.abs(this.playerPos.row - b.doorRow);
          if (dist === 0) {
            this.enterBuilding(b);
          } else {
            this.walkToThenEnter(b);
          }
          return;
        }
      }

      // Walk continuously toward the tapped tile (non-building destination).
      // The previous behaviour was single-step-toward-tap which forced the
      // player to tap repeatedly to traverse the town and made movement
      // feel unresponsive. walkToward chains delayedCalls until reached
      // (or blocked by a building wall), the same pattern walkToThenEnter
      // uses for buildings.
      this.walkToward(col, row);
    });
  }

  /** BFS over walkable tiles. Returns the sequence of (col,row) tiles
   *  the player should walk to reach (toCol,toRow), or null if unreachable.
   *  The starting tile is NOT included; the destination IS. The previous
   *  greedy single-axis-step pathing couldn't handle U-shaped obstacles
   *  (e.g. clicking the castle from inside the market door — the path
   *  has to go AROUND the market footprint). BFS handles any layout. */
  private findPath(toCol: number, toRow: number): Array<{ col: number; row: number }> | null {
    if (toCol < 0 || toCol >= COLS || toRow < 0 || toRow >= ROWS) return null;
    if (this.grid[toRow][toCol] === BUILDING) return null;
    if (this.playerPos.col === toCol && this.playerPos.row === toRow) return [];

    const startKey = `${this.playerPos.col},${this.playerPos.row}`;
    const visited = new Set<string>([startKey]);
    const parents = new Map<string, { col: number; row: number }>();
    const queue: Array<{ col: number; row: number }> = [{ col: this.playerPos.col, row: this.playerPos.row }];
    const DIRS = [{ dc: 1, dr: 0 }, { dc: -1, dr: 0 }, { dc: 0, dr: 1 }, { dc: 0, dr: -1 }];

    while (queue.length > 0) {
      const cur = queue.shift()!;
      if (cur.col === toCol && cur.row === toRow) {
        // Reconstruct path back to start
        const path: Array<{ col: number; row: number }> = [];
        let node: { col: number; row: number } | undefined = cur;
        while (node) {
          path.unshift(node);
          const key = `${node.col},${node.row}`;
          node = parents.get(key);
        }
        // Drop the starting tile (the player is already on it)
        return path.slice(1);
      }
      for (const { dc, dr } of DIRS) {
        const nc = cur.col + dc;
        const nr = cur.row + dr;
        if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) continue;
        if (this.grid[nr][nc] === BUILDING) continue;
        const key = `${nc},${nr}`;
        if (visited.has(key)) continue;
        visited.add(key);
        parents.set(key, cur);
        queue.push({ col: nc, row: nr });
      }
    }
    return null; // unreachable
  }

  /** Walk the player along a precomputed BFS path, one tile per delayedCall. */
  private walkPath(path: Array<{ col: number; row: number }>): void {
    if (path.length === 0) return;
    const next = path[0];
    const stepDc = next.col - this.playerPos.col;
    const stepDr = next.row - this.playerPos.row;
    this.movePlayer(stepDc, stepDr);
    this.time.delayedCall(220, () => {
      // If the player landed where we expected, advance the path.
      // If they're off-route (joystick interrupted), recompute.
      if (this.playerPos.col === next.col && this.playerPos.row === next.row) {
        this.walkPath(path.slice(1));
      } else if (path.length > 0) {
        const final = path[path.length - 1];
        const replan = this.findPath(final.col, final.row);
        if (replan) this.walkPath(replan);
      }
    });
  }

  private walkToward(targetCol: number, targetRow: number): void {
    const path = this.findPath(targetCol, targetRow);
    if (!path || path.length === 0) return;
    this.walkPath(path);
  }

  private movePlayer(dx: number, dy: number): void {
    if (this.isMoving) return;
    const nc = this.playerPos.col + dx;
    const nr = this.playerPos.row + dy;
    if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) return;
    if (this.grid[nr][nc] === BUILDING) return;

    this.isMoving = true;
    this.playerPos = { col: nc, row: nr };
    const dest = toWorld(nc, nr);

    // Safety reset: if the tween's onComplete doesn't fire within
    // 350ms (e.g., the sprite was destroyed mid-flight, the scene
    // was paused, or any other edge case), force isMoving back to
    // false so the next move can fire. This is a belt-and-suspenders
    // backstop for the "I clicked the guildhall and the town scene
    // got stuck, I can't move anymore" bug — the underlying race is
    // hard to pin down precisely, but a short safety timer cuts the
    // worst case from "force-quit the app" to "wait 0.35s."
    this.time.delayedCall(350, () => {
      if (this.isMoving) this.isMoving = false;
    });

    // Walk animation
    const dir = Math.abs(dx) > Math.abs(dy)
      ? (dx > 0 ? 'east' : 'west')
      : (dy > 0 ? 'south' : 'north');
    const walkKey = `${this.catBreed}_walk_${dir}`;
    if (this.playerSprite && this.anims.exists(walkKey) && this.playerSprite.anims.currentAnim?.key !== walkKey) {
      this.playerSprite.play(walkKey);
    }

    // Move sprite — smooth easing. If playerSprite is null (the
    // breed texture failed to load), the tween branch is skipped
    // entirely, so we have to advance state manually or isMoving
    // gets stuck. Per the Map Traversal doc's recommendation #2.
    if (!this.playerSprite) {
      this.isMoving = false;
      this.checkDoorProximity();
      return;
    }
    if (this.playerSprite) {
      this.tweens.add({
        targets: this.playerSprite,
        x: dest.x, y: dest.y,
        duration: 160,
        ease: 'Sine.easeOut',
        onComplete: () => {
          this.isMoving = false;
          const idleKey = `${this.catBreed}_idle_${dir}`;
          if (this.playerSprite && this.textures.exists(idleKey)) {
            (this.playerSprite as Phaser.GameObjects.Sprite).stop();
            (this.playerSprite as Phaser.GameObjects.Sprite).setTexture(idleKey);
          }
          this.checkDoorProximity();
        },
      });
    }

    // Move indicator
    if (this.playerIndicator) {
      this.tweens.killTweensOf(this.playerIndicator);
      this.tweens.add({
        targets: this.playerIndicator,
        x: dest.x, y: dest.y - 20,
        duration: 160,
        ease: 'Sine.easeInOut',
        onComplete: () => {
          this.tweens.add({
            targets: this.playerIndicator,
            y: dest.y - 24,
            duration: 1000,
            yoyo: true,
            repeat: -1,
            ease: 'Sine.easeInOut',
          });
        },
      });
    }
  }

  private checkDoorProximity(): void {
    const prevDoor = this.activeDoor;
    this.activeDoor = null;
    for (const b of BUILDINGS) {
      const dist = Math.abs(this.playerPos.col - b.doorCol) + Math.abs(this.playerPos.row - b.doorRow);
      if (dist <= 1) {
        this.activeDoor = b;
        break;
      }
    }

    // Auto-enter on door tile for buildings that don't need an
    // intermediate prompt — Job Board (opens job overlay) and
    // Guildhall (returns to the home scene). Per user feedback
    // (2026-04-08): walking onto the guildhall door is the physical
    // "go home" affordance the player wanted as an alternative to
    // the bottom-nav guildhall button.
    //
    // BUT: if the player is mid-walk toward a DIFFERENT building,
    // suppress the auto-enter so the directed walk isn't hijacked
    // by passing through an unrelated door tile. This was the bug
    // where tapping the Guildhall (which routes through the Jobs
    // door tile) silently triggered the job board overlay instead.
    if (this.activeDoor && (this.activeDoor.id === 'jobs' || this.activeDoor.id === 'guildhall') &&
        this.playerPos.col === this.activeDoor.doorCol && this.playerPos.row === this.activeDoor.doorRow &&
        !this.walkingToBuilding && !this.visiting) {
      this.enterBuilding(this.activeDoor);
    }

    if (this.promptText) {
      if (this.activeDoor) {
        // Check if there's an accepted job to start here
        const hasJob = !!getAcceptedJob() && this.activeDoor.name === destination(getAcceptedJob()!);
        this.promptText.setText(hasJob ? `Start job at ${this.activeDoor.name}` : `Enter ${this.activeDoor.name}`);
        this.promptText.setAlpha(1);
      } else {
        this.promptText.setAlpha(0);
      }
    }

    // Highlight/unhighlight building labels
    if (prevDoor && prevDoor !== this.activeDoor) {
      const prevLabel = this.buildingLabels.get(prevDoor.id);
      if (prevLabel) prevLabel.setColor('#f4d39d');
    }
    if (this.activeDoor) {
      const label = this.buildingLabels.get(this.activeDoor.id);
      if (label) label.setColor('#fff5bf');
    }

    // Check for stray cat proximity — show prompt when nearby, tap to recruit
    for (const stray of this.strayCats) {
      const dist = Math.abs(this.playerPos.col - stray.col) + Math.abs(this.playerPos.row - stray.row);
      if (dist <= 1) {
        if (this.promptText) {
          this.promptText.setText(`Tap to talk to stray`);
          this.promptText.setAlpha(1);
        }
        return; // Don't show building prompt if near a stray
      }
    }
  }

  private walkToThenEnter(b: BuildingDef): void {
    // BFS to the door tile, then enter on arrival. The previous greedy
    // single-step pathing failed for cases like "click the castle from
    // inside the market door" where the path has to go AROUND the
    // market footprint — that's the user's reported regression.
    if (this.playerPos.col === b.doorCol && this.playerPos.row === b.doorRow) {
      this.enterBuilding(b);
      return;
    }
    const path = this.findPath(b.doorCol, b.doorRow);
    if (!path || path.length === 0) {
      // Door isn't reachable from here. Best we can do is bail gracefully.
      return;
    }
    // Mark the directed walk so checkDoorProximity skips auto-entering
    // OTHER buildings the player passes through on the way.
    this.walkingToBuilding = b;
    this.walkPathThenEnter(path, b);
  }

  /** Walk a precomputed path one tile per delayedCall, then enterBuilding
   *  on arrival. Used by walkToThenEnter for building taps. */
  private walkPathThenEnter(path: Array<{ col: number; row: number }>, b: BuildingDef): void {
    if (path.length === 0) {
      this.walkingToBuilding = null;
      this.events.emit('arrival');
      this.enterBuilding(b);
      return;
    }
    const next = path[0];
    const stepDc = next.col - this.playerPos.col;
    const stepDr = next.row - this.playerPos.row;
    this.movePlayer(stepDc, stepDr);
    this.time.delayedCall(220, () => {
      if (this.playerPos.col === next.col && this.playerPos.row === next.row) {
        this.walkPathThenEnter(path.slice(1), b);
      } else {
        // Off-route (joystick interrupted). Replan from current position.
        const replan = this.findPath(b.doorCol, b.doorRow);
        if (replan) this.walkPathThenEnter(replan, b);
        else this.walkingToBuilding = null;
      }
    });
  }

  /** Pop up a small in-scene interaction with a guild cat the player
   *  tapped while wandering the town. v1: shows their name, breed,
   *  mood, and a flavor line that varies by mood. Future iterations
   *  could trigger a 1-line bond conversation or grant a small bond
   *  bump per day, but for now this is the lightweight greeting beat
   *  the user asked for. */
  private showCatInteraction(cat: SaveData['cats'][number]): void {
    const breedName = BREED_NAMES[cat.breed] ?? cat.breed;
    const moodLines: Record<string, string[]> = {
      happy: [
        'purrs and bumps your shin',
        'rolls onto its back, exposing a fluffy belly',
        'chirps a small happy trill at you',
      ],
      content: [
        'blinks slowly — the cat-equivalent of a smile',
        'bumps your shoulder with its head',
        'twitches its tail in greeting',
      ],
      tired: [
        'half-opens an eye, then closes it again',
        'leans against your leg without speaking',
        'yawns wide, ears flattening',
      ],
      unhappy: [
        'looks away when you approach',
        'twitches its tail in irritation',
        'mews quietly, asking for something you can\u2019t name',
      ],
    };
    const lines = moodLines[cat.mood] ?? moodLines.content;
    const flavor = lines[Math.floor(Math.random() * lines.length)];

    // Reuse the overlay layer used by the rest of the UI so the
    // popup sits above the canvas without competing for Phaser input.
    const layer = document.getElementById('overlay-layer');
    if (!layer) return;
    // Don't stack — close any existing interaction popup first.
    layer.querySelectorAll('.cat-interaction-overlay').forEach((el) => el.remove());

    const overlay = document.createElement('div');
    overlay.className = 'cat-interaction-overlay';
    overlay.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);background:#1a1612;border:2px solid #6b5b3e;border-radius:8px;padding:18px 22px;max-width:300px;z-index:9000;font-family:Georgia,serif;color:#c4956a;text-align:center;box-shadow:0 4px 24px rgba(0,0,0,0.6)';
    const escName = cat.name.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
    const escBreed = breedName.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
    const escFlavor = flavor.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
    overlay.innerHTML = `
      <div style="font-size:16px;color:#dda055;margin-bottom:4px">${escName}</div>
      <div style="font-size:11px;color:#8b7355;margin-bottom:10px">${escBreed} \u2022 ${cat.mood}</div>
      <div style="font-size:13px;color:#c4956a;font-style:italic;line-height:1.5">${escFlavor}</div>
      <button id="cat-interact-close" style="margin-top:14px;padding:6px 16px;background:#2a2520;border:1px solid #6b5b3e;border-radius:4px;color:#c4956a;font-family:Georgia,serif;font-size:12px;cursor:pointer">Close</button>
    `;
    layer.appendChild(overlay);
    const close = () => overlay.remove();
    document.getElementById('cat-interact-close')?.addEventListener('click', close);
    overlay.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).id !== 'cat-interact-close') return;
    });
    playSfx('purr', 0.25);
  }

  private enterBuilding(b: BuildingDef): void {
    playSfx('tap', 0.3);
    // In the miniature the carpenter has a workshop: the shop opens from the
    // bench inside. A cat on its way to a job just gets the shop, as before.
    if (b.id === 'carpenter' && (getAcceptedJob() || !miniatureOn() || !world3d.available)) {
      eventBus.emit('show-furniture-shop');
    } else if (b.id === 'jobs') {
      eventBus.emit('show-town-overlay');
    } else if (b.id === 'guildhall') {
      // Walking-back-to-home affordance: route to GuildhallScene
      // through a 200ms camera fade so the cut feels intentional
      // rather than abrupt. Per the Map Traversal doc: "On
      // Capacitor/Android, fadeOut → once('camerafadeoutcomplete')
      // → scene.start() is the standard pattern. The key detail:
      // listen with .once() so the callback doesn't fire repeatedly
      // on the next scene load."
      this.cameras.main.fadeOut(200, 10, 9, 8);
      this.cameras.main.once('camerafadeoutcomplete', () => {
        eventBus.emit('navigate', 'GuildhallScene');
      });
    } else {
      // Other buildings (cathedral, castle, tavern, market, docks, mill).
      // Route through 'enter-building' which main.ts handles: if there's
      // an accepted job for this location it shows the assign overlay
      // (the existing behavior); otherwise it opens BuildingInteriorScene
      // for a quick atmospheric look inside. Per user feedback (2026-04-08):
      // "make each building on the map a place the player can enter to
      // view a new scene that is inside that building."
      eventBus.emit('enter-building', b.id);
    }
  }
}
