import type {Preferences} from '../storage/preferences';
import {sailColor} from '../systems/cosmetics';
import {BOSSES, bossPhase} from '../levels/bosses';
import Phaser from 'phaser';
import {C} from '../config';
import {COURSES, STAGES, type StageId} from '../levels/courses';
import {translate} from '../i18n';
import type {Runner} from '../player/runner';
import {assetUrl} from '../assets/catalog';
import {REGIONS, sheetUrl} from '../assets/terrain';
import {SCENERY_ART} from '../assets/scenery-art';
import {CRUMBLE_DELAY, isCeiling} from '../levels/courses';
import {decorFor, harborMix, type ViewId} from '../levels/scenery';
import {heroInfo} from '../systems/heroes';
import {RUN_ART} from '../assets/runner-art';
import {DISPLAY, type DisplayViewport} from '../rendering/display';
import {CROUCH_ART, MONSTER_ART} from '../assets/expansion-art';
import {ENEMY_TYPES} from '../levels/enemies';
import {heroPose, itemPose, enemyPose, obstaclePose} from '../rendering/poses';
import {HOME_FILES, GAME_FILES, backgroundFiles} from '../assets/loading';
import {GATE_O, GATE_X, gateStatement} from '../levels/play-extras';
import type {FxLayers} from './run-fx';
import {CHASERS} from '../levels/play-dynamics';
// Phaser measures text with '|MÉqgy'; without the É the accented-letter font file is not
// fetched for Korean and English players.
const TEST_STRING = '|Mqgy';
export interface SceneHost {
  frame(delta: number): void;
  loaded(): void;
  loadError(): void;
  reduced(): boolean;
  density(): number;
  view(): DisplayViewport;
  cosmetics(): Preferences;
  // The comparison voyage's position now, drawn as a see-through runner.
  ghost(): {x: number; friend: boolean} | null;
  // How far the run is between its last two steps (0 to 1), to draw smoothly in between.
  blend?(): number;
  // The player uses the on-screen buttons (captions name them instead of keys).
  touch?(): boolean;
}
// What the hero says at a few moments of a run.
const SPEECH: Record<string, string> = {
  fever: '가자!',
  'chase-start': '뛰어!',
  mission: '해냈다!',
  stomp: '에잇!',
  revive: '고마워!',
};
const PAINTED_TOP: Record<string, number> = {'view-cave': 0.5, 'view-storm': 0.5, 'view-palace': 0.55};
// Where a painting's lower edge meets the drawn sea, and how far out of focus it is drawn.
const PAINTED_BASE = 356,
  SOFTEN = 3.5,
  BAKED_MAX = 3200;
// The night route's painted stars would read as collectible starlight: cool them to blue.
const PAINTED_TINT: Record<string, number> = {'view-night': 0x8f9cc8};
// The drawing of a run's moving parts loads with the first island, not with the start screen.
let paint: typeof import('./run-fx') | null = null;
// Phaser's single-precision matrices leave an image some 0.00003 of a pixel off the grid, and the
// browser then resamples all of it: a screen-wide layer is always put on whole pixels.
type Drawn = {
  renderCanvas(renderer: unknown, image: unknown, camera: {renderRoundPixels: boolean}, parent: unknown): void;
};
const onPixels = (images: Phaser.GameObjects.Image[]) =>
  (images as unknown as Drawn[]).forEach(image => {
    const draw = image.renderCanvas;
    image.renderCanvas = (renderer, self, camera, parent) => {
      const before = camera.renderRoundPixels;
      camera.renderRoundPixels = true;
      draw(renderer, self, camera, parent);
      camera.renderRoundPixels = before;
    };
  });
export class World extends Phaser.Scene {
  private bg: Phaser.GameObjects.Image[][] = [];
  private ground!: Phaser.GameObjects.Graphics;
  private fx!: Phaser.GameObjects.Graphics;
  // Rain, storm and fog: in front of the course, behind the hero and the warnings.
  private weatherFx!: Phaser.GameObjects.Graphics;
  private hero!: Phaser.GameObjects.Image;
  private ghost!: Phaser.GameObjects.Image;
  private ghostTag!: Phaser.GameObjects.Text;
  private boat!: Phaser.GameObjects.Image;
  private giant!: Phaser.GameObjects.Image;
  private chaser: Phaser.GameObjects.Image | null = null;
  private obstacles: Phaser.GameObjects.Image[] = [];
  private items: Phaser.GameObjects.Image[] = [];
  private platforms: Phaser.GameObjects.Image[] = [];
  private decor: {sprite: Phaser.GameObjects.Image; x: number; w: number}[] = [];
  // The painted landscape (and the harbor of Ithaca fading in near the end), between the sky and the hills.
  private painted: Phaser.GameObjects.Image[] = [];
  private label!: Phaser.GameObjects.Text;
  private captionBand!: Phaser.GameObjects.Graphics;
  // An O/X question is on screen; news that would cover it is held until the gate is passed.
  private quiz = false;
  private held: {kind: string; x: number; y: number; message?: string} | null = null;
  private bursts: {text: Phaser.GameObjects.Text; life: number}[] = [];
  // Where the short pop-up words sit: just above the caption when there is one, so a section's name
  // never lands on top of an O/X question.
  private burstY = 180;
  private warning!: Phaser.GameObjects.Text;
  private monsters: Phaser.GameObjects.Image[] = [];
  private projectiles: Phaser.GameObjects.Image[] = [];
  private sailDecor!: Phaser.GameObjects.Graphics;
  private costume!: Phaser.GameObjects.Graphics;
  private groundArt: Phaser.GameObjects.TileSprite[] = [];
  private gameplayReady = false;
  private preparing: Promise<void> | null = null;
  private stage: StageId = 'beach';
  private run: Runner | null = null;
  private mode: 'home' | 'run' = 'home';
  private failed = false;
  // Feel (see systems/run-feel): the hit flash, the landing squash and the dust it raises.
  private flash = 0;
  private land = 0;
  private wasGrounded = true;
  private dust: {x: number; y: number; vx: number; life: number}[] = [];
  private frameDelta = 1 / 60;
  private chest: Phaser.GameObjects.Image | null = null;
  // The moving camera (zoom out in the air, a shake on a hit) and the hero's speech bubble.
  private zoom = 1;
  private shake = 0;
  private baseScroll = {x: 0, y: 0};
  private speech!: Phaser.GameObjects.Text;
  private get layers(): FxLayers {
    return {fx: this.fx, w: this.weatherFx, view: this.view, stage: this.stage};
  }
  private speechLife = 0;
  private said = new Set<string>();
  // Danger signs: the kinds already named in this run, and whether each danger's sign names it.
  private met = new Set<string>();
  private signs = new Map<string, boolean>();
  private cue!: Phaser.GameObjects.Text;
  // Photo mode: the hero drawn in a chosen pose over the paused course (null while playing).
  private posed: 'run' | 'jump' | 'crouch' | 'cheer' | null = null;
  photo(pose: 'run' | 'jump' | 'crouch' | 'cheer' | null) {
    this.posed = pose;
    this.label?.setVisible(!pose);
    this.captionBand?.setVisible(!pose);
    this.warning?.setVisible(!pose);
    this.cue?.setVisible(!pose);
    this.bursts.forEach(b => b.text.setVisible(!pose));
  }
  constructor(private host: SceneHost) {
    super('World');
  }
  private get view() {
    return this.host.view();
  }
  // Whole device pixels, so a backdrop layer is copied to the screen instead of being resampled.
  private whole(n: number) {
    const d = this.host.density();
    return Math.round(n * d) / d;
  }
  private get bgWidth() {
    return this.whole(1600 * Math.max(this.view.height / 540, this.view.width / 1600));
  }
  // A little taller than the view, so the camera zoomed out in the air never shows an empty band.
  private get bgHeight() {
    return this.whole(540 * Math.max(this.view.height / 540, this.view.width / 1600) + 40);
  }
  preload() {
    this.load.xhr.timeout = 20000;
    this.syncDisplay();
    const g = this.add.graphics();
    g.fillStyle(0x102f46).fillRect(0, -this.view.extraHeight, this.view.width, this.view.height);
    const t = this.add
      .text(this.view.width / 2, 250, '항해를 준비하고 있어요…', {
        fontFamily: "'Odyssey UI', sans-serif",
        testString: TEST_STRING,
        fontSize: '22px',
        color: '#f6e8c5',
        resolution: this.host.density(),
      })
      .setOrigin(0.5);
    const bar = this.add.graphics();
    const initialProgress = (n: number) => {
      bar
        .clear()
        .fillStyle(0xe9b957)
        .fillRoundedRect(this.view.width / 2 - 180, 296, 360 * n, 5, 3);
      t.setText(translate(`항해를 준비하고 있어요… ${Math.round(n * 100)}%`));
    };
    this.load.on('progress', initialProgress);
    const initialError = () => {
      this.failed = true;
    };
    this.load.on('loaderror', initialError);
    HOME_FILES.forEach(f =>
      f.svg ? this.load.svg(f.key, f.url, {scale: DISPLAY.svgDensity}) : this.load.image(f.key, f.url),
    );
    this.load.once('complete', () => {
      this.load.off('progress', initialProgress);
      this.load.off('loaderror', initialError);
      g.destroy();
      t.destroy();
      bar.destroy();
    });
  }
  create() {
    if (this.failed) {
      this.host.loadError();
      return;
    }
    // Draw source images directly; a logical-size TileSprite would downsample
    // the high-resolution SVG before the final display scaling.
    this.bg = ['sky', 'far', 'mid'].map(layer =>
      [0, 1].map(i =>
        this.add
          .image(i * 1600, 0, `beach-${layer}`)
          .setOrigin(0)
          .setDisplaySize(1600, 540),
      ),
    );
    onPixels(this.bg.flat());
    this.giant = this.add.image(-100, 440, 'boat').setOrigin(0.5, 1).setAlpha(0.8).setVisible(false);
    this.ground = this.add.graphics();
    this.fx = this.add.graphics();
    this.weatherFx = this.add.graphics().setDepth(9);
    this.costume = this.add.graphics().setDepth(11);
    this.sailDecor = this.add.graphics().setDepth(2);
    this.boat = this.add.image(744, 444, 'boat').setDisplaySize(350, 230);
    this.ghost = this.add.image(0, 440, 'odysseus').setDepth(8).setOrigin(0.5, 1).setAlpha(0.35).setVisible(false);
    this.ghostTag = this.add
      .text(0, 330, '', {
        fontFamily: "'Odyssey UI', sans-serif",
        testString: TEST_STRING,
        fontSize: '13px',
        color: '#eaf6ff',
        stroke: '#20394b',
        strokeThickness: 3,
        resolution: this.host.density(),
      })
      .setOrigin(0.5)
      .setDepth(8)
      .setVisible(false);
    this.hero = this.add.image(744, 442, 'odysseus').setDepth(10).setOrigin(0.5, 1).setDisplaySize(180, 240);
    this.label = this.add
      .text(480, 275, '', {
        fontFamily: "'Odyssey UI', sans-serif",
        testString: TEST_STRING,
        fontSize: '22px',
        color: '#fff2d2',
        stroke: '#223e4b',
        strokeThickness: 5,
        align: 'center',
        resolution: this.host.density(),
      })
      .setOrigin(0.5);
    this.captionBand = this.add.graphics();
    this.warning = this.add
      .text(590, 260, '', {
        fontFamily: "'Odyssey UI', sans-serif",
        testString: TEST_STRING,
        fontSize: '17px',
        fontStyle: 'bold',
        color: '#fff6dc',
        resolution: this.host.density(),
      })
      .setOrigin(0.5)
      .setDepth(20);
    this.cue = this.add
      .text(0, 0, '', {
        fontFamily: "'Odyssey UI', sans-serif",
        testString: TEST_STRING,
        fontStyle: 'bold',
        fontSize: '16px',
        color: '#fff6dc',
        stroke: '#20394b',
        strokeThickness: 4,
        resolution: this.host.density(),
      })
      .setOrigin(0.5)
      .setDepth(21);
    this.speech = this.add
      .text(0, 0, '', {
        fontFamily: "'Odyssey UI', sans-serif",
        testString: TEST_STRING,
        fontStyle: 'bold',
        fontSize: '15px',
        color: '#22404f',
        resolution: this.host.density(),
      })
      .setOrigin(0.5)
      .setDepth(22);
    this.syncDisplay();
    this.host.loaded();
  }
  async prepare(stage: StageId, onProgress: (n: number) => void = () => {}): Promise<void> {
    paint ??= await import('./run-fx');
    if (this.preparing) {
      // A failed earlier request must not fail this one; it retries with its own files.
      await this.preparing.catch(() => {});
      return this.prepare(stage, onProgress);
    }
    const files = [...GAME_FILES, ...backgroundFiles(stage)].filter(f => !this.textures.exists(f.key));
    if (!files.length) {
      this.ensureFrames();
      return;
    }
    this.preparing = new Promise<void>((resolve, reject) => {
      let failed = false;
      const progress = (n: number) => onProgress(n),
        error = () => {
          failed = true;
        };
      this.load.on('progress', progress);
      this.load.on('loaderror', error);
      this.load.once('complete', () => {
        this.load.off('progress', progress);
        this.load.off('loaderror', error);
        if (failed) {
          reject(Error('필요한 그림을 불러오지 못했어요. 연결을 확인하고 다시 시도해 주세요.'));
          return;
        }
        this.ensureFrames();
        resolve();
      });
      files.forEach(f =>
        f.svg ? this.load.svg(f.key, f.url, {scale: DISPLAY.svgDensity}) : this.load.image(f.key, f.url),
      );
      this.load.start();
    });
    try {
      await this.preparing;
    } finally {
      this.preparing = null;
    }
  }
  // Frames are registered once every game file exists, even if an earlier batch partly failed.
  private ensureFrames() {
    if (this.gameplayReady || GAME_FILES.some(f => !this.textures.exists(f.key))) return;
    Object.entries(REGIONS)
      .filter(([, r]) => r.sheet === 'terrain-sheet')
      .forEach(([id, r]) => this.textures.get(r.sheet).add(id, 0, r.x, r.y, r.w, r.h));
    RUN_ART.frames.forEach((f, i) => this.textures.get('odysseus-run').add(`run-${i}`, 0, f.x, f.y, f.w, f.h));
    const crouch = CROUCH_ART.frame;
    this.textures.get('hero-crouch').add('crouch', 0, crouch.x, crouch.y, crouch.w, crouch.h);
    Object.entries(MONSTER_ART.frames).forEach(([id, f]) =>
      this.textures.get('monster-atlas').add(id, 0, f.x, f.y, f.w, f.h),
    );
    Object.entries(SCENERY_ART.frames).forEach(([id, f]) =>
      this.textures.get('scenery').add(id, 0, f.x, f.y, f.w, f.h),
    );
    // Only the upper part of each painted panel: its lower part shows platforms the hero cannot use.
    Object.entries(REGIONS)
      .filter(([id]) => id.startsWith('view-'))
      .forEach(([id, r]) =>
        this.textures.get(r.sheet).add('painted-' + id, 0, r.x, r.y, r.w, Math.round(r.h * (PAINTED_TOP[id] ?? 0.6))),
      );
    for (let i = 0; i < 5; i++)
      this.groundArt.push(
        this.add.tileSprite(0, 440, 1, 33, 'terrain-sheet', 'ground-beach').setOrigin(0).setVisible(false),
      );
    this.drawnTextures();
    this.giant.setTexture('giant');
    this.gameplayReady = true;
  }
  // Pieces with no painted art: the pounding column and the lift's cage, drawn once into textures.
  private drawnTextures() {
    if (this.textures.exists('pounder')) return;
    const g = this.make.graphics({x: 0, y: 0}, false);
    g.fillStyle(0x8c8a86).fillRect(10, 0, 54, 168);
    g.fillStyle(0xa9a59d).fillRect(16, 0, 10, 168);
    g.lineStyle(3, 0x5f5c58, 1);
    for (let y = 24; y < 168; y += 36) g.lineBetween(10, y, 64, y);
    g.fillStyle(0x6f6b66).fillRoundedRect(0, 160, 74, 30, 6);
    g.fillStyle(0x4d4a46);
    for (let x = 6; x < 74; x += 14) g.fillTriangle(x, 186, x + 7, 190, x + 14, 186);
    g.generateTexture('pounder', 74, 190);
    // The hidden treasure chest.
    g.clear();
    g.fillStyle(0x6b4423).fillRoundedRect(0, 8, 36, 22, 3);
    g.fillStyle(0x8a5a2e).fillRoundedRect(0, 0, 36, 12, {tl: 8, tr: 8, bl: 0, br: 0});
    g.fillStyle(0xe7c35a).fillRect(0, 10, 36, 3).fillRect(16, 6, 4, 24);
    g.fillStyle(0xfff0b0).fillRect(17, 14, 2, 4);
    g.generateTexture('chest', 36, 30);
    g.destroy();
  }
  showHome() {
    this.mode = 'home';
    this.run = null;
    this.clearObjects();
    this.painted.forEach(p => p.setVisible(false));
    this.setStage('beach');
    this.boat.setVisible(true).setPosition(744, 410).setDisplaySize(350, 230);
    this.hero
      .setTexture('odysseus')
      .setOrigin(0.5, 1)
      .setDisplaySize(180, 240)
      .setPosition(744, 442)
      .setRotation(0)
      .setAlpha(1)
      .clearTint();
    this.giant.setVisible(false);
    this.ghost.setVisible(false);
    this.ghostTag.setVisible(false);
    this.weatherFx.clear();
    this.label.setText('');
    this.captionBand.clear();
    this.held = null;
    this.quiz = false;
    this.warning.setText('');
    this.cue?.setText('');
    this.speech?.setText('');
    this.zoom = 1;
    this.shake = 0;
    this.camera();
  }
  setStage(id: StageId) {
    this.stage = id;
    this.dressBackdrop();
    // The second copy is mirrored, which hides the seam.
    this.bg.slice(1).forEach(pair => pair[1].setFlipX(true));
    this.groundArt.forEach(s => s.setTexture('terrain-sheet', `ground-${id}`).setVisible(false));
  }
  // The near hills and temples stand level with the course: during a run they step back, so only
  // what can be touched looks solid.
  private dressBackdrop() {
    const used = new Set<string>();
    this.bg.forEach((pair, i) => {
      const name = `${this.stage}-${['sky', 'far', 'mid'][i]}`,
        alpha = this.mode === 'run' && i === 2 ? 0.5 : 1,
        baked = this.mode === 'run' ? this.bakedLayer(name, alpha) : null;
      if (baked) used.add(baked);
      pair.forEach(b =>
        b
          .setTexture(baked ?? name)
          .setDisplaySize(this.bgWidth, this.bgHeight)
          .setAlpha(baked ? 1 : alpha),
      );
    });
    this.baked.forEach(key => {
      if (!used.has(key)) this.textures.remove(key);
    });
    this.baked = used;
  }
  private baked = new Set<string>();
  // A layer drawn once at the size it has on this screen. Shrinking three full-screen layers (one of
  // them see-through) in every frame took about half of a slow device's time.
  private bakedLayer(name: string, alpha: number) {
    const d = this.host.density(),
      w = Math.round(this.bgWidth * d),
      h = Math.round(this.bgHeight * d),
      key = `baked-${name}-${w}x${h}`;
    if (this.textures.exists(key)) return key;
    const source = this.textures.get(name).getSourceImage() as HTMLImageElement;
    // On a large screen the layer is not shrunk: there is nothing to save.
    if (!this.textures.exists(name) || w >= source.width) return null;
    const canvas = this.textures.createCanvas(key, w, h),
      ctx = canvas?.getContext();
    if (!canvas || !ctx) return null;
    ctx.imageSmoothingQuality = 'high';
    ctx.globalAlpha = alpha;
    ctx.drawImage(source, 0, 0, w, h);
    canvas.refresh();
    return key;
  }
  syncDisplay() {
    const d = this.host.density(),
      v = this.view;
    if (!this.cameras?.main) return;
    // Uniform fit keeps the complete minimum 960x540 view. Wider/taller screens
    // extend the world; the fixed camera never animates or crops the course.
    const width = Math.round(v.width * d),
      height = Math.round(v.height * d);
    this.baseScroll = {x: (width * (1 - d)) / (2 * d), y: (height * (1 - d)) / (2 * d) - v.extraHeight};
    this.cameras.main
      .setSize(width, height)
      .setZoom(d * this.zoom)
      .setScroll(this.baseScroll.x, this.baseScroll.y);
    if (this.bg.length) this.dressBackdrop();
    if (this.label) this.label.setResolution(d);
    if (this.ghostTag) this.ghostTag.setResolution(d);
    if (this.warning) this.warning.setResolution(d);
    if (this.cue) this.cue.setResolution(d);
    if (this.speech) this.speech.setResolution(d);
    this.bursts.forEach(b => b.text.setResolution(d).setX(v.width / 2));
    const context = this.game.canvas.getContext('2d');
    if (context) context.imageSmoothingQuality = 'high';
  }
  // The sun painted on the home screen's sky (beach-sky.svg: centre 1130,138, radius 63, the sky
  // scrolled 310), as shares of the view: the hero's caption is centred in it.
  homeSun() {
    const v = this.view,
      sx = this.bgWidth / 1600,
      sy = this.bgHeight / 540;
    return {x: (1130 * sx - 310) / v.width, y: (138 * sy - 20) / v.height, r: (63 * sx) / v.width};
  }
  private backgroundScroll(layer: number, position: number) {
    const width = this.bgWidth,
      offset = this.whole(((position % width) + width) % width);
    this.bg[layer].forEach((image, i) => {
      const x = i * width - offset;
      image
        .setPosition(x, this.whole(-this.view.extraHeight - 20))
        .setVisible(x < this.view.width + 60 && x + width > -60);
    });
  }
  showRun(run: Runner) {
    this.mode = 'run';
    this.run = run;
    this.clearObjects();
    this.setStage(run.stage);
    this.boat.setVisible(false);
    this.hero.setDisplaySize(66, 88).setRotation(0);
    if (!this.painted.length) {
      this.painted = [0, 1].map(() => this.add.image(0, 0, 'landscape-sheet').setOrigin(0).setVisible(false));
      onPixels(this.painted);
      // In front of the drawn hills and temples (they no longer show through the painting as pale
      // shapes), behind the course: the course and its hazards stay in front.
      this.painted.forEach(p => this.children.moveAbove(p, this.bg[2][1]));
      this.children.moveAbove(this.painted[1], this.painted[0]);
    }
    this.children.moveAbove(this.giant, this.painted[1]);
    decorFor(run.course, [
      ...run.springs,
      ...run.ropes,
      ...run.adventure.stories.map(t => t.x),
      ...(run.gate ? [run.gate.x] : []),
    ]).forEach(d => {
      const f = SCENERY_ART.frames[d.frame],
        w = (f.w / f.h) * d.h;
      this.decor.push({
        sprite: this.add
          .image(d.x, C.ground + 3, 'scenery', d.frame)
          .setOrigin(0, 1)
          .setDisplaySize(w, d.h)
          .setAlpha(0.72),
        x: d.x,
        w,
      });
    });
    run.course.obstacles.forEach(o => {
      this.obstacles.push(
        o.kind === 'spikes'
          ? this.add.image(o.x, o.y, 'scenery', 'spikes').setOrigin(0).setDisplaySize(o.w, o.h)
          : this.outlined(o.kind === 'falling' ? 'rock' : o.kind, o),
      );
    });
    run.course.items.forEach(i => {
      const p = itemPose(i.kind, i.x, i.y);
      this.items.push(this.add.image(i.x, i.y, i.kind).setDisplaySize(p.w, p.h));
    });
    run.course.platforms.forEach(p =>
      this.platforms.push(
        p.crumble
          ? this.add
              .image(p.x, p.y, 'scenery', 'crumble')
              .setOrigin(0, 0.12)
              .setDisplaySize(p.w + 36, ((p.w + 36) * SCENERY_ART.frames.crumble.h) / SCENERY_ART.frames.crumble.w)
          : p.seesaw
            ? this.add
                .image(p.x, p.y, 'terrain-sheet', 'wood-platform')
                .setOrigin(0.5, 0)
                .setDisplaySize(p.w, 18)
                .setTint(0xe8c48a)
            : this.add
                .image(p.x, p.y, 'terrain-sheet', 'wood-platform')
                .setOrigin(0)
                .setDisplaySize(p.w, 20)
                .setTint(
                  p.id.includes('branch') ? 0xf4d99c : p.id.includes('cloud') ? 0xe5efdc : p.lift ? 0xd9e6f0 : 0xffffff,
                ),
      ),
    );
    run.enemyStates.forEach(e => {
      const p = enemyPose(e);
      this.monsters.push(
        this.add
          .image(p.anchorX, p.anchorY, p.texture, p.frame)
          .setOrigin(p.originX, p.originY)
          .setScale(p.scale!)
          .setFlipX(!!p.flipX)
          .setDepth(4),
      );
      this.projectiles.push(
        this.add.image(e.x, e.y, 'rock').setOrigin(0).setDisplaySize(36, 28).setDepth(5).setVisible(false),
      );
    });
    if (run.treasure && this.textures.exists('chest'))
      this.chest = this.add.image(run.treasure.x, run.treasure.y, 'chest').setOrigin(0).setDepth(6);
    this.photo(null);
    this.said.clear();
    this.met.clear();
    this.signs.clear();
    this.speechLife = 0;
    this.speech.setText('');
    this.flash = this.land = 0;
    this.dust = [];
    this.wasGrounded = true;
    this.cue.setText('');
    this.held = null;
    this.quiz = false;
    this.hero.setDepth(10);
    this.label.setDepth(20);
    this.captionBand.setDepth(19);
    this.fx.setDepth(15);
    this.drawRun();
  }
  private clearObjects() {
    this.obstacles.forEach(o => o.destroy());
    this.items.forEach(o => o.destroy());
    this.platforms.forEach(o => o.destroy());
    this.decor.forEach(d => d.sprite.destroy());
    this.monsters.forEach(o => o.destroy());
    this.projectiles.forEach(o => o.destroy());
    this.obstacles = [];
    this.items = [];
    this.platforms = [];
    this.decor = [];
    this.monsters = [];
    this.projectiles = [];
    this.bursts.forEach(b => b.text.destroy());
    this.bursts = [];
    this.chest?.destroy();
    this.chest = null;
    this.chaser?.destroy();
    this.chaser = null;
  }
  feedback(kind: string, x: number, y: number, message?: string) {
    // A hit flashes the screen for a blink (never with reduced motion).
    if ((kind === 'hurt' || kind === 'fall') && !this.host.reduced()) {
      this.flash = 0.12;
      this.shake = 0.25;
    }
    // While an O/X question is up, only hits and the answer itself flash over it; other news waits.
    if (this.quiz && !['jump', 'star', 'highlight', 'hurt', 'fall', 'block', 'gate', 'strike'].includes(kind)) {
      this.held = {kind, x, y, message};
      return;
    }
    const line = SPEECH[kind];
    if (line) this.speak(line);
    // A section's name is already the caption's first line for the whole section.
    if (kind === 'jump' || kind === 'star' || kind === 'highlight') return;
    this.bursts.forEach(b => b.text.destroy());
    this.bursts = [];
    const words: Record<string, string> = {
      map: '지도 발견! +100',
      shield: '아테나의 방패',
      wings: '6초간 활공',
      magnet: '별빛 자석 · 6초',
      apple: '황금 사과 · 회복',
      trident: '삼지창 · 다음 몬스터 격퇴',
      lantern: '등불 · 공중 위협 방어 6초',
      compass: '나침반 · 안전지점 갱신',
      moly: '몰리 약초 · 9초간 마법을 막아요',
      strike: '삼지창으로 격퇴!',
      hurt: '체력 −1',
      fall: '안전지점으로!',
      block: '방패가 지켰어요!',
      finish: '이타카를 향해!',
    };
    const text = this.add
      .text(
        this.view.width / 2,
        this.burstY,
        translate(
          [
            'near',
            'discovery',
            'constellation',
            'combo',
            'route',
            'highlight',
            'trick',
            'strike',
            'charm',
            'gate',
            'treasure',
            'rescue',
            'stomp',
            'fever',
            'spring',
            'swing',
            'mission',
            'mission-start',
            'mission-fail',
            'chase-start',
            'chase',
            'revive',
            'streak',
            'overtake',
          ].includes(kind)
            ? message || words[kind] || '새로운 발견!'
            : words[kind] || '',
        ),
        {
          fontFamily: "'Odyssey UI', sans-serif",
          testString: TEST_STRING,
          fontStyle: 'bold',
          fontSize: `${this.textSize(18, 15, 24)}px`,
          color:
            kind === 'hurt' || kind === 'mission-fail' || (kind === 'gate' && message?.startsWith('아쉬워요'))
              ? this.host.cosmetics().colorSafe
                ? '#9cc8ff'
                : '#ffb8a3'
              : kind === 'charm'
                ? '#e6c8ff'
                : '#ffebae',
          stroke: '#20394b',
          strokeThickness: 4,
          resolution: this.host.density(),
        },
      )
      .setOrigin(0.5)
      .setDepth(30);
    this.bursts.push({text, life: 0.9});
  }
  update(_time: number, delta: number) {
    if (!this.hero) return;
    this.frameDelta = Math.min(0.1, delta / 1000);
    this.host.frame(delta / 1000);
    if (this.mode === 'home') {
      this.backgroundScroll(0, 310);
      this.backgroundScroll(1, 100);
      this.backgroundScroll(2, 0);
      this.boat.setPosition(this.view.width * 0.775, 410);
      this.hero.setPosition(this.view.width * 0.775, 442).setTint(heroInfo(this.host.cosmetics().hero).tint);
      this.ground.clear();
      this.fx.clear();
      this.drawCostume(this.view.width * 0.775, 442, false, true);
    } else this.drawRun();
    const playing = this.run?.state === 'playing';
    if (playing) {
      for (let i = this.bursts.length - 1; i >= 0; i--) {
        const b = this.bursts[i];
        b.life -= Math.min(delta / 1000, 0.05);
        b.text.setAlpha(Math.min(1, b.life * 2)).setY(this.burstY);
        if (b.life <= 0) {
          b.text.destroy();
          this.bursts.splice(i, 1);
        }
      }
    }
  }
  // The painted landscape pans slowly from one end of the panel to the other over the whole
  // voyage (fixed with reduced motion); near the end of an island the harbor of Ithaca fades in.
  private drawPainted(r: Runner, reduced: boolean) {
    const [own, harbor] = this.painted;
    if (!own) return;
    const place = (img: Phaser.GameObjects.Image, view: ViewId, progress: number, alpha: number) => {
      // Each panel's frame sits on its own sheet (the strait's is not on the landscape sheet); asking
      // the wrong sheet quietly gives that sheet's first panel, the beach.
      const sheet = REGIONS[view].sheet,
        name = 'painted-' + view,
        f = this.textures.get(sheet).has(name) ? this.textures.getFrame(sheet, name) : null;
      if (!f || alpha <= 0) {
        img.setVisible(false);
        return;
      }
      const scale = Math.max(190 / f.height, (this.view.width * 1.35) / f.width),
        w = this.whole(f.width * scale),
        h = this.whole(f.height * scale),
        soft = this.softPainting(view, f, w, h);
      (soft ? img.setTexture(soft) : img.setTexture(sheet, name))
        .setDisplaySize(w, h)
        .setPosition(this.whole(-progress * (w - this.view.width)), this.whole(PAINTED_BASE - h))
        .setAlpha(alpha)
        .setTint(PAINTED_TINT[view] ?? 0xffffff)
        .setVisible(true);
    };
    const mix = harborMix(r.course, r.x),
      progress = reduced ? 0.35 : Math.min(1, Math.max(0, r.x / r.length));
    place(own, r.scenery, progress, 0.85 * (1 - mix));
    place(harbor, 'view-ithaca', reduced ? 0.6 : 0.4 + 0.3 * mix, 0.85 * mix);
  }
  // Something comes up behind the hero during the chase, closer with each hit. The cave's giant is
  // the one already following; the others are drawn once (see run-art).
  private drawChaser(r: Runner, rt: number, reduced: boolean) {
    const on = r.chasing && !this.posed,
      kind = CHASERS[r.stage].texture;
    paint?.drawChase(this.layers, r);
    if (!on || kind === 'giant' || !paint) {
      this.chaser?.setVisible(false);
      return;
    }
    const key = paint!.chaserTexture(this, kind);
    this.chaser ??= this.add.image(0, 0, key).setOrigin(1, 1).setDepth(this.hero.depth);
    this.children.moveBelow(this.chaser, this.hero);
    const near = Math.min(2, r.chaseHits),
      bob = reduced ? 0 : Math.sin(rt * 5) * 6;
    this.chaser
      .setTexture(key)
      .setDisplaySize(230, 210 + (reduced ? 0 : Math.sin(rt * 3.4) * 7))
      .setPosition(this.view.heroX - 92 + near * 22 + bob, C.ground + 6)
      .setVisible(true);
  }
  // An obstacle with a dark line around it, so it stands out from the painted columns and walls.
  private outlined(key: string, o: {x: number; y: number; w: number; h: number}) {
    const line = 3,
      name = 'outlined-' + key,
      source = this.textures.get(key).getSourceImage() as HTMLCanvasElement,
      px = Math.ceil((line * source.width) / o.w),
      py = Math.ceil((line * source.height) / o.h),
      w = source.width + px * 2,
      h = source.height + py * 2;
    if (!this.textures.exists(name)) {
      const canvas = this.textures.createCanvas(name, w, h),
        ctx = canvas?.getContext();
      if (!canvas || !ctx) return this.add.image(o.x, o.y, key).setOrigin(0).setDisplaySize(o.w, o.h);
      for (let k = 0; k < 16; k++)
        ctx.drawImage(source, px + px * Math.cos((k * Math.PI) / 8), py + py * Math.sin((k * Math.PI) / 8));
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = '#22313b';
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(source, px, py);
      canvas.refresh();
    }
    return this.add
      .image(o.x, o.y, name)
      .setOrigin(px / w, py / h)
      .setDisplaySize((o.w * w) / source.width, (o.h * h) / source.height);
  }
  // A copy of a painting whose top and bottom fade out, made once per painting: the panel melts
  // into the sky above and the sea below instead of ending in straight lines. It is kept at the size
  // it has on this screen (up to BAKED_MAX), so it is not enlarged again in every frame.
  private softPainting(view: ViewId, f: Phaser.Textures.Frame, width: number, height: number) {
    const base = this.softPanel(view, f),
      d = this.host.density(),
      w = Math.round(width * d),
      h = Math.round(height * d),
      key = `${base}-sized`;
    if (!base || w > BAKED_MAX) return base;
    const old = this.textures.exists(key) ? this.textures.get(key).getSourceImage() : null;
    if (old?.width === w && old.height === h) return key;
    if (old) this.textures.remove(key);
    const canvas = this.textures.createCanvas(key, w, h),
      ctx = canvas?.getContext();
    if (!canvas || !ctx) return base;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.textures.get(base).getSourceImage() as HTMLCanvasElement, 0, 0, w, h);
    canvas.refresh();
    return key;
  }
  private softPanel(view: ViewId, f: Phaser.Textures.Frame) {
    const key = 'painted-soft-' + view;
    if (this.textures.exists(key)) return key;
    const w = f.cutWidth,
      h = f.cutHeight,
      canvas = this.textures.createCanvas(key, w, h),
      ctx = canvas?.getContext();
    if (!canvas || !ctx) return null;
    // Out of focus and a little hazy: painted roofs, columns and floating rocks must not look like
    // something to stand on. (Drawn small and back up: canvas filters are missing in older Safari.)
    const small = document.createElement('canvas');
    small.width = Math.round(w / SOFTEN);
    small.height = Math.round(h / SOFTEN);
    const blur = small.getContext('2d');
    if (blur) {
      blur.imageSmoothingQuality = 'high';
      blur.drawImage(f.source.image as CanvasImageSource, f.cutX, f.cutY, w, h, 0, 0, small.width, small.height);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(small, 0, 0, w, h);
    } else ctx.drawImage(f.source.image as CanvasImageSource, f.cutX, f.cutY, w, h, 0, 0, w, h);
    ctx.fillStyle = view === 'view-cave' ? 'rgba(58,68,88,.28)' : 'rgba(206,222,230,.26)';
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'destination-in';
    const fade = ctx.createLinearGradient(0, 0, 0, h);
    fade.addColorStop(0, 'rgba(0,0,0,0)');
    fade.addColorStop(0.24, 'rgba(0,0,0,1)');
    fade.addColorStop(0.96, 'rgba(0,0,0,1)');
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, w, h);
    canvas.refresh();
    return key;
  }
  private drawRun() {
    const r = this.run;
    if (!r) return;
    // Draw between the last two steps; a jump back to a safe point is drawn at once.
    const k = r.state === 'playing' && Math.abs(r.x - r.prevX) < 60 ? (this.host.blend?.() ?? 1) : 1,
      rx = r.prevX + (r.x - r.prevX) * k,
      ry = r.prevY + (r.y - r.prevY) * k,
      rt = r.prevTime + (r.time - r.prevTime) * k;
    const cam = rx - this.view.heroX;
    const dark = this.stage === 'cave';
    const reduced = this.host.reduced();
    // Only the far layers move, and slowly (nothing big slides past the eyes); still with reduced motion.
    const far = reduced ? 0 : Math.max(0, rx);
    this.backgroundScroll(0, 310);
    this.backgroundScroll(1, 100 + far * DISPLAY.farParallax);
    this.backgroundScroll(2, far * DISPLAY.nearParallax);
    this.drawPainted(r, reduced);
    const g = this.ground;
    g.clear();
    // Ground spans retain the complete logical view, including on small screens.
    let start = cam - 80,
      spanIndex = 0;
    this.groundArt.forEach(s => s.setVisible(false));
    const groundSpan = (a: number, b: number) => {
      if (b <= a) return;
      g.fillStyle(
        dark
          ? 0x505b68
          : this.stage === 'wind'
            ? 0x9aaca5
            : this.stage === 'circe'
              ? 0x8f9a7e
              : this.stage === 'strait'
                ? 0xb9a98a
                : this.stage === 'palace'
                  ? 0xd2b78c
                  : 0xcab28c,
      ).fillRect(a - cam, 440, b - a, 200);
      g.fillStyle(dark ? 0x465360 : 0x81988e, 0.12).fillRect(a - cam, 516, b - a, 24);
      const band = this.groundArt[spanIndex++];
      if (band && b - a >= 1) {
        // A fixed canvas width avoids reallocating the tile canvas every frame; the crop hides the gap side.
        const width = Math.ceil(this.view.width) + 80;
        if (band.width !== width) band.setSize(width, 16);
        band
          .setPosition(a - cam, 440)
          .setCrop(0, 0, Math.min(width, b - a), 16)
          .setAlpha(reduced ? 0.035 : 0.08)
          .setVisible(true);
        // Anchor the pattern to the world so the ground visibly scrolls with the run.
        band.tilePositionX = a;
      }
      g.lineStyle(2, dark ? 0xb1bbc1 : 0xe7d5ac, 0.8).lineBetween(a - cam, 440, b - cam, 440);
    };
    for (const gap of r.course.gaps) {
      if (gap.x + gap.w < start || gap.x > cam + this.view.width + 40) continue;
      groundSpan(start, gap.x);
      start = gap.x + gap.w;
    }
    groundSpan(start, cam + this.view.width + 120);
    // A gap reads as a hole, not as a seam in the ground: it darkens downwards and its two edges
    // show a dirt lip, so it stands out even half behind a thumb button.
    for (const gap of r.course.gaps) {
      const x = gap.x - cam;
      if (x + gap.w < -20 || x > this.view.width + 20) continue;
      g.fillStyle(dark ? 0x10161d : 0x0f3140, 0.5).fillRect(x, 440, gap.w, 200);
      g.fillStyle(dark ? 0x0b1015 : 0x0a2430, 0.35).fillRect(x, 470, gap.w, 170);
      g.fillStyle(dark ? 0x39424c : 0x7a5f45, 0.95)
        .fillRect(x - 6, 440, 6, 44)
        .fillRect(x + gap.w, 440, 6, 44);
      g.lineStyle(3, dark ? 0xd3dbe0 : 0xf4e3bb, 0.95)
        .lineBetween(x - 8, 440, x, 440)
        .lineBetween(x + gap.w, 440, x + gap.w + 8, 440);
    }
    this.obstacles.forEach((s, i) => {
      const o = r.course.obstacles[i],
        p = obstaclePose(o, rx),
        x = p.x - cam;
      s.setVisible(x > -200 && x < this.view.width + 60).setPosition(x, p.y);
    });
    this.items.forEach((s, i) => {
      const item = r.course.items[i],
        x = item.x - cam;
      s.setVisible(
        !(item.kind === 'shield' && r.rule === 'no-shield') &&
          !r.collected.has(item.id) &&
          x > -40 &&
          x < this.view.width + 40,
      ).setPosition(x, item.y);
    });
    this.platforms.forEach((s, i) => {
      const p = r.course.platforms[i],
        visible = p.x - cam + p.w + 40 > 0 && p.x - cam - 40 < this.view.width;
      if (p.seesaw) {
        // Pivot in the middle; the plank turns with the slope under the hero.
        const mid = p.x + p.w / 2;
        s.setPosition(mid - cam, r.seesawY(p, mid, rx))
          .setRotation(Math.atan(r.seesawSlope(p, rx)))
          .setVisible(visible);
        return;
      }
      if (!p.crumble) {
        s.setPosition(p.x - cam, r.platformY(p, rx, rt, rx)).setVisible(visible);
        return;
      }
      // A crumbling plank shakes once stood on, then drops away; it is whole again after a fall.
      const age = r.crumbleAge(p),
        shake = age >= 0 && age < CRUMBLE_DELAY && !reduced ? Math.sin(age * 90) * 2 : 0,
        drop = age >= CRUMBLE_DELAY ? (age - CRUMBLE_DELAY) ** 2 * 900 : 0;
      s.setPosition(p.x - 18 - cam + shake, p.y + drop)
        .setRotation(drop ? Math.min(0.5, drop / 400) : 0)
        .setAlpha(drop ? Math.max(0, 1 - drop / 160) : 1)
        .setVisible(visible && drop < 160);
    });
    this.decor.forEach(d => {
      const x = d.x - cam;
      d.sprite.setPosition(x, C.ground + 3).setVisible(x + d.w > 0 && x < this.view.width);
    });
    this.monsters.forEach((s, i) => {
      const e = r.enemyStates[i],
        x = e.x - cam,
        p = enemyPose(e),
        f = MONSTER_ART.frames[e.kind];
      s.setVisible(!e.defeated && e.reveal > 0 && x > -150 && x < this.view.width + 90)
        .setPosition(p.anchorX - cam, p.anchorY)
        .setAlpha(e.repelled ? 0.4 : e.kind === 'shade' && !e.active ? 0.35 : 1);
      if (e.kind === 'scylla') s.setCrop(0, 0, f.w, Math.max(1, Math.floor(f.h * e.reveal)));
      const rock = this.projectiles[i];
      rock
        .setPosition(e.projectile.x - cam, e.projectile.y)
        .setVisible(e.projectile.active && x > -200 && x < this.view.width + 90);
    });
    const fx = this.fx;
    fx.clear();
    // A low gate hangs from two chains, so it reads as something to duck under rather than a wall
    // to jump; a shadow line marks its underside.
    r.course.obstacles.forEach(o => {
      if (o.kind !== 'gate') return;
      const x = o.x - cam;
      if (x + o.w < -20 || x > this.view.width + 20) return;
      for (const cx of [x + 24, x + o.w - 24])
        for (let y = o.y - 12, k = 0; y > o.y - 150; y -= 13, k++)
          fx.lineStyle(3, dark ? 0x9aa5ad : 0x5f5a52, Math.max(0.15, 0.95 - k * 0.06)).strokeEllipse(
            cx,
            y,
            k % 2 ? 4 : 9,
            14,
          );
      fx.fillStyle(0x1b2a33, 0.4).fillRect(x + 6, o.y + o.h, o.w - 12, 5);
    });
    // Circe's spell: a violet haze over the stretch, with slow sparkles; it thins once moly is eaten.
    r.course.spells?.forEach(z => {
      const x = z.x - cam;
      if (x + z.w < 0 || x > this.view.width) return;
      const strength = r.moly > 0 ? 0.08 : 0.2;
      fx.fillStyle(0xb48ad8, strength).fillRect(x, 60, z.w, 380);
      fx.fillStyle(0xe9d5ff, strength * 3);
      for (let k = 0; k < z.w / 120; k++) {
        const sx = x + 50 + k * 120,
          sy = 160 + ((k * 53 + (reduced ? 0 : r.time * 25)) % 240);
        if (sx > -10 && sx < this.view.width + 10) fx.fillCircle(sx, sy, 2.5);
      }
    });
    r.course.platforms.forEach(p => {
      const x = p.x - cam;
      if (x + p.w < -20 || x > this.view.width + 20) return;
      if (p.lift) {
        const y = r.platformY(p, rx, rt, rx);
        fx.lineStyle(2, 0x6d6a64, 0.8)
          .lineBetween(x + 6, 40, x + 6, y)
          .lineBetween(x + p.w - 6, 40, x + p.w - 6, y);
      } else if (p.seesaw) {
        const mid = x + p.w / 2,
          top = r.seesawY(p, p.x + p.w / 2, rx) + 16;
        fx.fillStyle(0x7a5a3a, 1).fillTriangle(mid, top, mid - 14, C.ground + 30, mid + 14, C.ground + 30);
      }
    });
    // Charybdis's whirlpools: turning rings on the ground; reduced motion keeps them still.
    r.course.currents?.forEach(z => {
      const x = z.x - cam;
      if (x + z.w < 0 || x > this.view.width) return;
      const cx = x + z.w / 2,
        turn = reduced ? 0 : r.time * 2.4;
      fx.fillStyle(0x2f6f8a, 0.35).fillEllipse(cx, C.ground + 14, z.w, 46);
      for (let k = 1; k <= 4; k++) {
        const rx = (z.w / 2) * (k / 4),
          a = turn + k;
        fx.lineStyle(3, 0xcfe8f2, 0.6).strokeEllipse(cx + Math.cos(a) * 6, C.ground + 14, rx * 2, rx * 0.36);
      }
    });
    r.course.winds.forEach(w => {
      const x = w.x - cam;
      if (x + w.w < 0 || x > this.view.width) return;
      fx.fillStyle(0xc8f0da, 0.2).fillRect(x, w.y, w.w, w.h);
      fx.lineStyle(3, 0xe1f6ce, 0.8);
      for (let k = 0; k < (reduced ? 4 : 8); k++) {
        const xx = x + 40 + k * 80,
          yy = 400 - ((k * 41) % 290);
        fx.lineBetween(xx, yy + 12, xx, yy - 16);
        fx.lineBetween(xx, yy - 16, xx - 8, yy - 5);
        fx.lineBetween(xx, yy - 16, xx + 8, yy - 5);
      }
    });
    r.course.obstacles
      .filter(o => o.role === 'hazard' && o.x - r.x <= 700 && o.x + o.w > r.x - 32)
      .forEach(o => {
        // Colour-safe: a blue glow instead of an orange one.
        const safe = this.host.cosmetics().colorSafe;
        fx.fillStyle(safe ? 0x2f6fd0 : 0xe8b04d, safe ? 0.22 : 0.18).fillRect(o.x - cam - 8, 340, o.w + 16, 100);
      });
    // Hazard marks: black-and-yellow striped frames around every hazard and active monster.
    if (this.host.cosmetics().hazardMarks) {
      const frame = (x: number, y: number, w: number, h: number) => {
        fx.lineStyle(5, 0x111111, 0.95).strokeRect(x - 4, y - 4, w + 8, h + 8);
        fx.lineStyle(3, 0xffd500, 1);
        for (let k = 0; k < w + h; k += 18) {
          const a = Math.min(k, w),
            b = Math.max(0, k - w);
          fx.lineBetween(x + a, y - 4, x + a - 8, y - 4);
          fx.lineBetween(x + w + 4, y + b, x + w + 4, y + b + 8);
        }
        fx.strokeRect(x - 1, y - 1, w + 2, h + 2);
      };
      r.course.obstacles.forEach(o => {
        if (o.role !== 'hazard') return;
        const p = obstaclePose(o, rx);
        if (p.x - cam > -200 && p.x - cam < this.view.width + 60) frame(p.x - cam, p.y, p.w, p.h);
      });
      r.enemyStates.forEach(e => {
        if (e.active && !e.defeated && e.x - cam > -150 && e.x - cam < this.view.width + 90)
          frame(e.x - cam, e.y, e.w, e.h);
      });
    }
    this.drawKinds(r, cam, rt, reduced);
    paint?.drawAdventure(this.layers, r, cam, reduced);
    this.drawExtras(r, cam, rt);
    paint?.drawMoves(this.layers, r, cam, rt, ry);
    paint?.drawWeather(this.layers, r, reduced);
    paint?.drawSpeed(this.layers, r, rt, reduced);
    paint?.drawScenery(this.layers, r, rt, reduced);
    this.drawChaser(r, rt, reduced);
    this.drawGhost(r, cam);
    this.drawHero(r, ry, reduced);
    this.drawCostume(
      this.view.heroX,
      ry - (this.posed === 'jump' && r.grounded ? 90 : 0),
      this.posed ? this.posed === 'crouch' : r.sliding,
      false,
    );
    this.drawDust(r, cam, reduced);
    // The shield is blue: gold stays the colour of things to pick up.
    if (r.shield) {
      fx.lineStyle(3, 0x6fb7ff, 0.85).strokeEllipse(
        this.view.heroX,
        ry - (r.sliding ? 18 : 40),
        r.sliding ? 66 : 86,
        r.sliding ? 44 : 96,
      );
    }
    if (r.wings > 0) {
      fx.lineStyle(4, 0xf4f3d4, 0.8);
      fx.lineBetween(this.view.heroX - 32, ry - 40, this.view.heroX - 60, ry - 63);
      fx.lineBetween(this.view.heroX + 30, ry - 40, this.view.heroX + 54, ry - 63);
    }
    if (r.fever > 0) {
      // Fever: a golden glow around the hero and a warm wash over the course.
      const pulse = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(rt * 12);
      fx.fillStyle(0xffd76a, 0.06).fillRect(0, -this.view.extraHeight, this.view.width, this.view.height);
      fx.lineStyle(4, 0xffd76a, 0.5 + 0.4 * pulse).strokeEllipse(this.view.heroX, ry - 40, 96 + pulse * 10, 110);
      if (!reduced)
        for (let i = 0; i < 6; i++)
          fx.fillStyle(0xfff1b8, 0.8).fillCircle(
            this.view.heroX - 20 - ((rt * 400 + i * 37) % 160),
            ry - 20 - ((i * 23) % 60),
            2.5,
          );
    }
    this.drawSpeech(r, ry);
    this.camera(r, ry, reduced);
    if (this.flash > 0) {
      this.flash -= this.frameDelta;
      fx.fillStyle(0xffffff, Math.max(0, this.flash / 0.12) * 0.35).fillRect(
        0,
        -this.view.extraHeight,
        this.view.width,
        this.view.height,
      );
    }
    this.giant
      .setVisible(this.stage === 'cave')
      .setPosition(
        this.view.heroX -
          192 +
          (r.hp <= 0 ? 140 : r.hp === 3 ? -45 : r.hp === 2 ? 15 : 63) +
          (r.chasing ? 70 + (reduced ? 0 : Math.sin(rt * 5) * 6) : 0),
        440,
      )
      .setDisplaySize(170, 230);
    // Pick the final caption first: Text.setText re-renders whenever the value changes.
    let caption = '',
      captionX = 0,
      captionY = 215;
    if (r.x < 3200) {
      captionX = 590;
      caption =
        r.x < 1000
          ? heroInfo(this.host.cosmetics().hero).start
          : this.stage === 'wind'
            ? '↑ 바람길에서 가볍게 뛰어 보세요'
            : r.x < 2100
              ? this.host.touch?.()
                ? '「점프」 버튼 · 한 번 더 누르면 2단 점프'
                : 'Space / ↑ · 점프, 한 번 더 누르면 2단 점프'
              : this.host.touch?.()
                ? '「숙이기」 버튼 꾹 · 낮은 곳 지나기'
                : '↓ 꾹 누르기 · 숙이기';
    } else if (r.x > 22400 && r.course.mode !== 'endless') {
      captionX = 650;
      caption = this.stage === STAGES.at(-1) ? '이타카 항구가 보여요!' : '도착 항구가 보여요!';
      this.boat
        .setVisible(true)
        .setPosition((this.view.width * 760) / 960 - (r.x - 22400) * 0.08, 370)
        .setDisplaySize(216, 142);
    } else this.boat.setVisible(false);
    const highlight = r.adventure.highlight,
      branch = r.adventure.branch;
    if (r.x >= highlight.start && r.x <= highlight.end) {
      captionX = 580;
      caption = `${highlight.name}\n${highlight.hint}`;
    } else if (r.x >= branch.start - 700 && r.x < branch.end && !this.chest?.visible) {
      // The route hint makes way for the hidden chest, which floats at the caption's height.
      captionX = 620;
      caption = '↑ 높은 길: 별자리와 이야기 · 아래: 안전한 길';
    }
    // The prologue's step-by-step captions (and 처음 모드's), then an O/X gate over them.
    const step = r.guide.filter(g => r.x >= g.x && (g.until === undefined || r.x < g.until)).at(-1);
    // A 처음 모드 caption (with an end) only fills a quiet moment; the prologue's always shows.
    if (step && (step.until === undefined || !caption)) {
      captionX = 560;
      caption = step.text;
    }
    const gate = r.gate;
    this.quiz = false;
    if (gate && r.gateSaid === null && r.x < gate.x) {
      const g = gateStatement(gate),
        // A longer statement shows sooner: about 2.5 s plus a second per 9 letters (4.7–8 s at full speed).
        lead = Math.min(gate.lead, Math.max(1500, C.speed * (2.5 + (g.question.length + g.option.length) / 9)));
      if (r.x >= gate.x - lead) {
        captionX = 560;
        caption = `O/X · ${g.question} → ${g.option}\nO라면 점프해서 ⭕, X라면 그대로 달려 ❌`;
        this.quiz = true;
      }
    }
    if (r.course.mode === 'boss') {
      captionX = 576;
      captionY = 210;
      caption = BOSSES[r.stage].phases[bossPhase(r.stage, r.x)];
    }
    this.drawCue(r, ry);
    this.label.setPosition((this.view.width * captionX) / 960, captionY);
    // Line by line: a caption of a name and a hint is translated as two texts.
    caption = caption
      .split('\n')
      .map(line => translate(line))
      .join('\n');
    if (this.label.text !== caption) this.label.setText(caption);
    // A soft dark band behind the caption keeps it readable over the busy painting.
    const band = this.captionBand.clear();
    if (caption) {
      const b = this.label.getBounds();
      band
        .fillStyle(0x163042, this.quiz ? 0.62 : 0.42)
        .fillRoundedRect(b.x - 14, b.y - 6, b.width + 28, b.height + 12, 12);
      if (this.quiz)
        band.lineStyle(2, 0xf3d58b, 0.75).strokeRoundedRect(b.x - 14, b.y - 6, b.width + 28, b.height + 12, 12);
    }
    this.bursts.forEach(({text}) => {
      if (text.text)
        band
          .fillStyle(0x163042, 0.5 * text.alpha)
          .fillRoundedRect(
            text.x - text.width / 2 - 12,
            text.y - text.height / 2 - 4,
            text.width + 24,
            text.height + 8,
            10,
          );
    });
    this.drawWarning(r, cam, rx, ry, band);
    this.burstY = caption ? Math.min(180, captionY - this.label.height / 2 - 30) : 180;
    if (!this.quiz && this.held && !this.bursts.length) {
      const h = this.held;
      this.held = null;
      this.feedback(h.kind, h.x, h.y, h.message);
    }
  }
  // Text drawn on the canvas shrinks with the view: at least this many screen pixels on a phone.
  private textSize(size: number, screen: number, most: number) {
    return Math.round(Math.max(size, Math.min(most, screen / this.view.scale)));
  }
  // What to do about the next danger, on a sign right above it: 「↑ 점프!」 or 「↓ 숙여요!」. The first
  // time a kind comes up in a run the sign also names it (and a boss's attacks are always named).
  private drawWarning(r: Runner, cam: number, rx: number, ry: number, band: Phaser.GameObjects.Graphics) {
    const near = (x: number, w: number, reach: number) => x - r.x <= reach && x + w > r.x - 32,
      list: {
        id: string;
        kind: string;
        x: number;
        w: number;
        top: number;
        full: string;
        act: 'jump' | 'jump2' | 'duck';
      }[] = [];
    r.enemyStates.forEach(e => {
      if (!e.warning || e.defeated || e.repelled || e.x + e.w <= r.x - 32) return;
      const {name, hint} = ENEMY_TYPES[e.kind];
      list.push({
        id: e.id,
        kind: e.kind,
        x: e.x,
        w: e.w,
        // Above the red 「!」 badge.
        top: Math.min(e.y, C.ground - ENEMY_TYPES[e.kind].h) - 34,
        full: `! ${name} · ${hint}`,
        act: hint.includes('숙') ? 'duck' : hint.includes('2') ? 'jump2' : 'jump',
      });
    });
    r.course.obstacles.forEach(o => {
      if (o.role !== 'hazard' || !near(o.x, o.w, 700)) return;
      const text: Partial<Record<typeof o.kind, string>> = {
        hand: '! 거인의 손 · 숙이기',
        pounder: '! 내려치는 기둥 · 숙이기',
        falling: '! 낙석 · 점프',
        spikes: '! 가시 함정 · 점프',
      };
      list.push({
        id: o.id,
        kind: o.kind,
        // The column fills the space above its own foot: its sign stands just before it.
        x: o.kind === 'pounder' ? o.x - 110 : o.x,
        w: o.kind === 'pounder' ? 60 : o.w,
        top: o.kind === 'pounder' || o.kind === 'falling' ? 312 : o.y - 16,
        full: text[o.kind] ?? '! 위험 장애물 · 점프',
        act: isCeiling(o.kind) ? 'duck' : 'jump',
      });
    });
    r.course.gaps.forEach(g => {
      if (!near(g.x, g.w, 600)) return;
      const plank = r.course.platforms.find(p => p.x < g.x + g.w && p.x + p.w > g.x && p.y === C.ground),
        full = plank?.crumble
          ? '! 무너지는 다리 · 점프로 건너기'
          : plank?.lift
            ? '! 오르내리는 발판 · 낮을 때 올라타거나 점프'
            : '! 낭떠러지 · 점프';
      // A seesaw is walked over: no order to jump.
      if (!plank?.seesaw)
        list.push({
          id: `gap-${g.x}`,
          kind: plank?.crumble ? 'crumble' : plank?.lift ? 'lift' : 'gap',
          x: g.x,
          w: g.w,
          top: 372,
          full,
          act: 'jump',
        });
    });
    r.course.currents?.forEach(z => {
      if (near(z.x, z.w, 600))
        list.push({
          id: `current-${z.x}`,
          kind: 'current',
          x: z.x,
          w: z.w,
          top: 392,
          full: '! 카리브디스의 소용돌이 · 점프로 건너기',
          act: 'jump',
        });
    });
    const next = list.sort((a, b) => a.x - b.x)[0];
    let text = '',
      x = this.view.heroX,
      y = ry - (r.sliding ? 70 : 132),
      color = 0x163042;
    if (next) {
      // The sign keeps its wording while the same danger comes closer.
      if (!this.signs.has(next.id)) {
        this.signs.set(next.id, r.course.mode === 'boss' || !this.met.has(next.kind));
        this.met.add(next.kind);
      }
      text = this.signs.get(next.id)
        ? next.full
        : next.act === 'duck'
          ? '↓ 숙여요!'
          : next.act === 'jump2'
            ? '↑↑ 2단 점프!'
            : '↑ 점프!';
      x = next.x - cam + next.w / 2;
      y = next.top;
      color = next.act === 'duck' ? 0x1f5f8a : 0x8a3f1e;
    } else if (r.enemyStates.some(e => e.warning && !e.defeated && e.repelled && e.x + e.w > r.x - 32))
      text = '등불이 지켜 주고 있어요';
    else if (r.course.spells?.some(z => near(z.x, z.w, 600)))
      text = r.moly > 0 ? `몰리 약초가 지켜 주고 있어요 · ${Math.ceil(r.moly)}초` : '! 키르케의 마법 · 2단 점프 봉인';
    text = translate(text);
    const size = `${Math.round(this.textSize(18, 15, 26) * (this.host.cosmetics().hazardMarks ? 1.3 : 1))}px`;
    if (this.warning.style.fontSize !== size) this.warning.setFontSize(size);
    if (this.warning.text !== text) this.warning.setText(text);
    const show = !!text && !this.posed && (r.state === 'playing' || r.state === 'paused');
    this.warning.setVisible(show);
    if (!show) return;
    const w = this.warning.width + 22,
      h = this.warning.height + 8;
    x = Math.max(w / 2 + 8, Math.min(this.view.width - w / 2 - 8, x));
    // Clear of the caption band, which it would otherwise cover on a tall danger.
    if (this.label.text) y = Math.max(y, this.label.getBounds().bottom + h / 2 + 10);
    this.warning.setPosition(x, y);
    band.fillStyle(color, 0.92).fillRoundedRect(x - w / 2, y - h / 2, w, h, 9);
    band.lineStyle(2, 0xfff1ce, 0.9).strokeRoundedRect(x - w / 2, y - h / 2, w, h, 9);
    if (next) {
      const tip = Math.max(x - w / 2 + 16, Math.min(x + w / 2 - 16, next.x - cam + next.w / 2));
      band.fillStyle(0xfff1ce, 0.9).fillTriangle(tip - 7, y + h / 2, tip + 7, y + h / 2, tip, y + h / 2 + 8);
    }
  }
  // The comparison voyage runs along the ground beside the hero; only its distance is recorded.
  private drawGhost(r: Runner, cam: number) {
    const g = this.host.ghost(),
      x = g ? g.x - cam : -999,
      show = !!g && x > -60 && x < this.view.width + 60 && Math.abs(g.x - r.x) > 12;
    this.ghost.setVisible(show);
    this.ghostTag.setVisible(show);
    if (!show) return;
    const i = Math.floor(r.time * RUN_ART.fps) % RUN_ART.frames.length,
      f = RUN_ART.frames[i];
    this.ghost
      .setTexture('odysseus-run', `run-${i}`)
      .setOrigin(f.originX, f.originY)
      .setScale(RUN_ART.scale)
      .setPosition(x, C.ground)
      .setTint(g!.friend ? 0xffd9a8 : 0xbfe3ff);
    const label = translate(g!.friend ? '친구' : '나의 최고');
    if (this.ghostTag.text !== label) this.ghostTag.setText(label);
    this.ghostTag.setPosition(x, C.ground - 100);
  }
  private drawCostume(x: number, y: number, crouch: boolean, home: boolean) {
    const c = this.host.cosmetics(),
      g = this.costume,
      scale = home ? 2.3 : 1,
      cy = y - (home ? 150 : crouch ? 21 : 51);
    g.clear();
    if (c.cape !== 'classic') {
      g.fillStyle(c.cape === 'sea' ? 0x277d94 : 0x79549b, 0.95).fillPoints(
        [
          {x: x - 12 * scale, y: cy},
          {x: x - 24 * scale, y: cy + 26 * scale},
          {x: x - 11 * scale, y: cy + 30 * scale},
          {x: x - 5 * scale, y: cy + 5 * scale},
        ],
        true,
      );
      g.lineStyle(2, 0xe4c373, 0.9).lineBetween(x - 24 * scale, cy + 26 * scale, x - 11 * scale, cy + 30 * scale);
    }
    // Each playable hero wears one small sign: a traveller's hat, a veil or a crested helmet.
    const head = cy - (crouch && !home ? 9 : 27) * scale;
    if (c.hero === 'telemachus') {
      g.fillStyle(0x8a6a3c, 1).fillEllipse(x + 2 * scale, head + 2 * scale, 30 * scale, 7 * scale);
      g.fillStyle(0xa9844c, 1).fillEllipse(x + 2 * scale, head - 3 * scale, 15 * scale, 10 * scale);
    } else if (c.hero === 'penelope') {
      g.fillStyle(0xf3ecf6, 0.9).fillPoints(
        [
          {x: x - 6 * scale, y: head - 6 * scale},
          {x: x + 8 * scale, y: head - 8 * scale},
          {x: x - 4 * scale, y: head + 10 * scale},
          {x: x - 18 * scale, y: head + 26 * scale},
          {x: x - 14 * scale, y: head + 4 * scale},
        ],
        true,
      );
    } else if (c.hero === 'athena') {
      g.fillStyle(0xb8bccb, 1).fillEllipse(x + 2 * scale, head, 20 * scale, 12 * scale);
      g.fillStyle(0xc0503e, 1).fillPoints(
        [
          {x: x - 9 * scale, y: head - 4 * scale},
          {x: x + 2 * scale, y: head - 16 * scale},
          {x: x + 13 * scale, y: head - 4 * scale},
          {x: x + 2 * scale, y: head - 8 * scale},
        ],
        true,
      );
    }
    if (c.emblem !== 'plain') {
      const fx = this.fx,
        bx = x + 9 * scale,
        by = cy + 14 * scale;
      fx.lineStyle(1.5 * scale, 0xffe7a0, 1);
      if (c.emblem === 'owl') {
        fx.strokeCircle(bx - 3 * scale, by, 3 * scale).strokeCircle(bx + 3 * scale, by, 3 * scale);
        fx.lineBetween(bx - 2 * scale, by + 4 * scale, bx, by + 7 * scale).lineBetween(
          bx,
          by + 7 * scale,
          bx + 2 * scale,
          by + 4 * scale,
        );
      } else fx.strokeTriangle(bx, by - 6 * scale, bx - 5 * scale, by + 4 * scale, bx + 5 * scale, by + 4 * scale);
    }
    this.sailDecor.clear();
    if (c.sail !== 'plain' && (home || this.boat.visible)) {
      const sx = this.boat.displayWidth / 290,
        sy = this.boat.displayHeight / 190,
        bx = this.boat.x - this.boat.displayWidth / 2,
        by = this.boat.y - this.boat.displayHeight / 2,
        points: Phaser.Types.Math.Vector2Like[] = [];
      for (let i = 0; i <= 12; i++) {
        const t = i / 12;
        points.push({
          x: bx + ((1 - t) * (1 - t) * 139 + 2 * (1 - t) * t * 62 + t * t * 61) * sx,
          y: by + ((1 - t) * (1 - t) * 22 + 2 * (1 - t) * t * 53 + t * t * 111) * sy,
        });
      }
      points.push({x: bx + 138 * sx, y: by + 102 * sy});
      this.sailDecor
        .fillStyle(Phaser.Display.Color.HexStringToColor(sailColor(c.sail)).color, 1)
        .fillPoints(points, true);
    }
  }
  private drawHero(r: Runner, ry: number, reduced: boolean) {
    const posed = this.posed,
      lift = posed === 'jump' && r.grounded ? 90 : 0,
      p = posed
        ? heroPose({
            x: r.x,
            y: r.y - lift,
            time: r.time,
            sliding: posed === 'crouch',
            grounded: posed === 'run' || posed === 'cheer' || posed === 'crouch',
            state: posed === 'cheer' ? 'success' : 'playing',
          })
        : heroPose(r);
    if (posed === 'cheer') p.anchorY = r.y + 2;
    if (lift) p.anchorY = r.y - lift + 2;
    this.hero
      .setTexture(p.texture, p.frame)
      .setOrigin(p.originX, p.originY)
      .setPosition(this.view.heroX, p.anchorY + ry - r.y)
      .setRotation(0)
      .setAlpha(r.invincible > 0 ? 0.72 : 1)
      .setTint(r.charmed ? 0xf3c6e4 : heroInfo(this.host.cosmetics().hero).tint);
    if (p.scale !== undefined) this.hero.setScale(p.scale);
    else this.hero.setDisplaySize(p.w, p.h);
    // Stretch while rising, squash on landing (kept still with reduced motion).
    if (reduced || r.state !== 'playing') {
      this.land = 0;
      this.wasGrounded = r.grounded;
      return;
    }
    if (r.grounded && !this.wasGrounded) {
      this.land = 0.14;
      this.puff(r.x, r.y, 4);
    } else if (!r.grounded && this.wasGrounded && r.vy < 0) this.puff(r.x, r.y, 3);
    this.wasGrounded = r.grounded;
    let sx = 1,
      sy = 1;
    if (this.land > 0) {
      const t = this.land / 0.14;
      sx = 1 + 0.16 * t;
      sy = 1 - 0.13 * t;
      this.land -= this.frameDelta;
    } else if (!r.grounded && r.vy < -250) {
      sx = 0.94;
      sy = 1.07;
    }
    if (sx !== 1 || sy !== 1) this.hero.setScale(this.hero.scaleX * sx, this.hero.scaleY * sy);
  }
  // Things to take and things to avoid never look alike: power-ups and maps sit in a gold bubble
  // (it breathes gently, still with reduced motion), and every monster carries a red ring at its
  // feet and a red 「!」 badge above it (a shape as well as a colour, for colour-blind players).
  private drawKinds(r: Runner, cam: number, rt: number, reduced: boolean) {
    const fx = this.layers.fx,
      t = reduced ? 0.5 : Math.sin(rt * 4) * 0.5 + 0.5;
    for (const item of r.course.items) {
      if (item.kind === 'star' || r.collected.has(item.id)) continue;
      if (item.kind === 'shield' && r.rule === 'no-shield') continue;
      const x = item.x - cam;
      if (x < -40 || x > this.view.width + 40) continue;
      fx.fillStyle(0xffe08a, 0.14 + 0.08 * t).fillCircle(x, item.y, 30);
      fx.lineStyle(3, 0xffcf57, 0.9).strokeCircle(x, item.y, 30 + 2 * t);
    }
    // Colour-safe: yellow and black instead of red (the 「!」 shape stays the same).
    const prefs = this.host.cosmetics(),
      safe = prefs.colorSafe,
      mark = safe ? 0xffd500 : 0xd8352a,
      glyph = safe ? 0x111111 : 0xffffff;
    const badge = (x: number, y: number) => {
      fx.fillStyle(mark, 1).fillCircle(x, y, 11);
      fx.lineStyle(2, glyph, 1).strokeCircle(x, y, 11);
      fx.fillStyle(glyph, 1)
        .fillRect(x - 1.5, y - 6, 3, 7)
        .fillCircle(x, y + 5, 1.8);
    };
    for (const e of r.enemyStates) {
      if (!e.active || e.defeated || e.repelled) continue;
      const x = e.x - cam;
      if (x + e.w < -40 || x > this.view.width + 40) continue;
      const mid = x + e.w / 2;
      fx.lineStyle(3, mark, 0.9).strokeEllipse(mid, e.y + e.h + 3, e.w + 16, 16);
      badge(mid, Math.max(18, e.y - 20));
    }
    // The next monster, hazard, gap or low ceiling still past the right edge (about a second away)
    // is announced at the edge, at its height, with the same 「!」 badge and an arrow pointing in
    // from the right; a ceiling to duck under also has a 「▼」 under the badge. (Monsters at the
    // bottom right used to get a second badge high above them, for the big jump button; on phones
    // that button now sits under the running line, and this warning comes earlier.)
    const edge = this.view.width,
      reach = edge + 340,
      ahead: {x: number; y: number; duck?: boolean}[] = [
        ...r.enemyStates.filter(e => !e.defeated && !e.repelled).map(e => ({x: e.x - cam, y: e.y + e.h / 2})),
        ...r.course.obstacles
          .filter(o => o.role === 'hazard' || isCeiling(o.kind))
          .map(o =>
            isCeiling(o.kind) ? {x: o.x - cam, y: o.y + o.h - 10, duck: true} : {x: o.x - cam, y: o.y + o.h / 2},
          ),
        ...r.course.gaps.map(g => ({x: g.x - cam, y: C.ground - 14})),
      ].filter(a => a.x > edge && a.x < reach);
    const next = ahead.sort((a, b) => a.x - b.x)[0];
    if (next && r.state === 'playing') {
      const y = Math.max(150, Math.min(C.ground - 14, next.y)),
        x = edge - 20 - (reduced ? 0 : 3 * Math.sin(rt * 10)),
        a = 0.55 + 0.45 * (1 - (next.x - edge) / (reach - edge));
      fx.fillStyle(mark, a).fillTriangle(x - 26, y, x - 15, y - 8, x - 15, y + 8);
      badge(x, y);
      if (next.duck) fx.fillStyle(mark, 1).fillTriangle(x - 7, y + 15, x + 7, y + 15, x, y + 25);
    }
  }
  // The camera holds still (only a short shake on a hit, none with reduced motion). It used to zoom
  // out high in the air; zooming about the screen's centre slid the course backwards under a jump.
  private camera(r?: Runner, _ry: number = C.ground, reduced = true) {
    const cam = this.cameras?.main;
    if (!cam) return;
    if (reduced || !r) this.shake = 0;
    this.zoom = 1;
    const shake = this.shake > 0 ? (this.shake / 0.25) * 6 : 0;
    if (this.shake > 0) this.shake -= this.frameDelta;
    cam
      .setZoom(this.host.density() * this.zoom)
      .setScroll(this.baseScroll.x + (Math.random() - 0.5) * shake, this.baseScroll.y + (Math.random() - 0.5) * shake);
  }
  private speak(text: string) {
    if (!this.speech || this.posed) return;
    text = translate(text);
    if (this.speech.text !== text) this.speech.setText(text);
    this.speechLife = 1.6;
  }
  // Short lines from the hero: low on hearts, close to the end, a long combo.
  private drawSpeech(r: Runner, ry: number) {
    const once = (id: string, on: boolean, line: string) => {
      if (on && !this.said.has(id)) {
        this.said.add(id);
        this.speak(line);
      }
    };
    if (r.state === 'playing') {
      once('low', r.hp === 1, '조심해야 해!');
      once('combo', r.combo >= 25, '좋아, 이대로!');
      once('end', r.x > r.length * 0.9 && r.course.mode !== 'endless', '조금만 더!');
      this.speechLife -= this.frameDelta;
    }
    const show = this.speechLife > 0 && !this.cue.text && !this.posed;
    this.speech.setVisible(show);
    if (!show) return;
    const x = this.view.heroX + 70,
      y = ry - 112,
      w = this.speech.width + 18;
    this.fx.fillStyle(0xfffaf0, 0.95).fillRoundedRect(x - w / 2, y - 14, w, 28, 10);
    this.fx.fillTriangle(x - w / 2 + 12, y + 12, x - w / 2 + 26, y + 12, x - w / 2 + 6, y + 24);
    this.speech.setPosition(x, y);
  }
  private puff(x: number, y: number, n: number) {
    for (let i = 0; i < n; i++) this.dust.push({x: x - 10 + i * 7, y: y - 2, vx: -40 - i * 25, life: 0.35});
    if (this.dust.length > 24) this.dust.splice(0, this.dust.length - 24);
  }
  private drawDust(r: Runner, cam: number, reduced: boolean) {
    if (reduced) {
      this.dust = [];
      return;
    }
    const dark = this.stage === 'cave';
    for (let i = this.dust.length - 1; i >= 0; i--) {
      const d = this.dust[i];
      if (r.state === 'playing') {
        d.life -= this.frameDelta;
        d.x += d.vx * this.frameDelta;
        d.y -= 18 * this.frameDelta;
      }
      if (d.life <= 0) {
        this.dust.splice(i, 1);
        continue;
      }
      this.fx
        .fillStyle(dark ? 0xb7c0c8 : 0xf1e2c0, (d.life / 0.35) * 0.7)
        .fillCircle(d.x - cam, d.y, 3 + (0.35 - d.life) * 10);
    }
  }
  // Boss runs: a jump or duck sign over the hero just before the next attack reaches them.
  private drawCue(r: Runner, ry: number) {
    let cue = '';
    if (r.course.mode === 'boss' && r.state === 'playing') {
      const reach = r.speed * 0.8,
        front = r.x + 21,
        next = r.course.obstacles
          .filter(o => o.role === 'hazard' && o.x + o.w > r.x - 21 && o.x - front <= reach)
          .sort((a, b) => a.x - b.x)[0],
        enemy = r.enemyStates
          .filter(e => !e.defeated && !e.repelled && e.x + e.w > r.x - 21 && e.x - front <= reach)
          .sort((a, b) => a.x - b.x)[0];
      if (next && (!enemy || next.x <= enemy.x)) cue = isCeiling(next.kind) ? '↓ 숙여요!' : '↑ 점프!';
      else if (enemy) cue = ENEMY_TYPES[enemy.kind].hint.includes('숙') ? '↓ 숙여요!' : '↑ 점프!';
    }
    cue = translate(cue);
    if (this.cue.text !== cue) this.cue.setText(cue);
    if (!cue) return;
    const x = this.view.heroX,
      y = ry - (r.sliding ? 70 : 118);
    this.fx.fillStyle(cue.startsWith('↓') ? 0x2f6f8a : 0x8a5a2e, 0.9).fillRoundedRect(x - 52, y - 15, 104, 30, 8);
    this.cue.setPosition(x, y);
  }
  // The hidden chest (faint until near) and the O/X gate's two signs.
  private drawExtras(r: Runner, cam: number, rt: number) {
    const t = r.treasure;
    if (this.chest && t) {
      const x = t.x - cam;
      this.chest
        .setPosition(x, t.y + Math.sin(rt * 3) * 2)
        .setAlpha(x - this.view.heroX < 360 ? 1 : 0.5)
        .setVisible(!r.treasureFound && x > -60 && x < this.view.width + 40);
    }
    const g = r.gate;
    if (!g || r.gateSaid !== null) return;
    const x = g.x - cam;
    if (x < -80 || x > this.view.width + 80) return;
    const fx = this.fx;
    fx.fillStyle(0x6e5236, 0.85)
      .fillRect(x - 34, 250, 6, 190)
      .fillRect(x + 28, 250, 6, 190);
    fx.fillStyle(0xf6e8c5, 0.9).fillRoundedRect(x - 36, 244, 72, 10, 4);
    const o = {x: x + GATE_O.x + GATE_O.w / 2, y: GATE_O.y + GATE_O.h / 2},
      xx = {x: x + GATE_X.x + GATE_X.w / 2, y: GATE_X.y + GATE_X.h / 2};
    fx.fillStyle(0x20394b, 0.7).fillCircle(o.x, o.y, 22).fillCircle(xx.x, xx.y, 22);
    fx.lineStyle(5, 0x8fe0a8, 1).strokeCircle(o.x, o.y, 13);
    fx.lineStyle(5, 0xff9f8a, 1)
      .lineBetween(xx.x - 11, xx.y - 11, xx.x + 11, xx.y + 11)
      .lineBetween(xx.x + 11, xx.y - 11, xx.x - 11, xx.y + 11);
  }
}
