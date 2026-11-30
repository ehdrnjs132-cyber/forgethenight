// Phaser redraws every Graphics object from its command list on every frame (CPU: the shapes are
// triangulated again each time). Shapes that do not change are cheaper as a texture drawn once
// (2026-11-30 performance pass, user: "cpu/gpu 많이 먹는지 확인해서 효율적으로").
import Phaser from 'phaser';

let seq = 0;

/**
 * Draws `g` once into a texture of the region (x, y, w, h) — in g's own coordinates — and puts an Image
 * with that texture where `g` was (same parent, display order, depth, blend and alpha). `g` is destroyed.
 * With `key`, an existing texture of that name is reused instead of drawing again (shared shapes).
 */
export function bakeGraphics(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, key?: string): Phaser.GameObjects.Image {
  const scene = g.scene;
  const k = key ?? `__bake${seq++}`;
  if (!scene.textures.exists(k)) {
    // one-off textures go with the scene (a forge restarts every morning); shared keys stay
    if (!key) scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.textures.remove(k));
    const dt = scene.textures.addDynamicTexture(k, Math.max(1, Math.ceil(w)), Math.max(1, Math.ceil(h)));
    if (dt) {
      const blend = g.blendMode;
      const alpha = g.alpha;
      g.setBlendMode(Phaser.BlendModes.NORMAL).setAlpha(1);
      dt.draw(g, -x, -y);
      g.setBlendMode(blend).setAlpha(alpha);
    }
  }
  const img = scene.make.image({ x: g.x + x, y: g.y + y, key: k }, false).setOrigin(0, 0);
  img.setBlendMode(g.blendMode).setAlpha(g.alpha).setDepth(g.depth).setScrollFactor(g.scrollFactorX, g.scrollFactorY).setVisible(g.visible);
  const parent = g.parentContainer;
  if (parent) parent.addAt(img, parent.getIndex(g));
  else {
    const list = scene.children;
    list.addAt(img, Math.max(0, list.getIndex(g)));
  }
  g.destroy();
  return img;
}

/**
 * A shape that is redrawn now and then (odds bars): draw into the off-screen Graphics, then call
 * `commit()` to copy it into the texture the screen shows. Nothing is triangulated between commits.
 */
export class BakedLayer {
  readonly g: Phaser.GameObjects.Graphics;
  readonly img: Phaser.GameObjects.Image;
  private readonly dt: Phaser.Textures.DynamicTexture | null;

  constructor(scene: Phaser.Scene, private readonly x: number, private readonly y: number, w: number, h: number) {
    const key = `__layer${seq++}`;
    this.g = scene.make.graphics({}, false);
    this.dt = scene.textures.addDynamicTexture(key, Math.max(1, Math.ceil(w)), Math.max(1, Math.ceil(h)));
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.textures.remove(key));
    this.img = scene.add.image(x, y, key).setOrigin(0, 0);
  }

  commit() {
    if (!this.dt) return;
    this.dt.clear();
    this.dt.draw(this.g, -this.x, -this.y);
  }
}

/**
 * A small shared shape texture (badge pills, stone chips): drawn once per look by `draw` into a w×h canvas
 * (its own coordinates start at 0,0), then reused by every object that shows that look.
 */
export function shapeTexture(scene: Phaser.Scene, key: string, w: number, h: number, draw: (g: Phaser.GameObjects.Graphics) => void): string {
  if (scene.textures.exists(key)) return key;
  const g = scene.make.graphics({}, false);
  draw(g);
  const dt = scene.textures.addDynamicTexture(key, Math.max(1, Math.ceil(w)), Math.max(1, Math.ceil(h)));
  dt?.draw(g, 0, 0);
  g.destroy();
  return key;
}
