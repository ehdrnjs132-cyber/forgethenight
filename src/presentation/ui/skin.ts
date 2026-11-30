// Painted UI skin (2026-11-30, user: "아이폰 UI가 매우 별로야, 세련되게"; approved mockup
// art-samples/ui_mobile.png). Carved wood and hammered gold, cut from the Higgsfield frame sample into
// public/assets/ui and drawn as nine-slices, so any size keeps its corners.
import Phaser from 'phaser';

export const SKIN = {
  /** 512×152: a gold-framed plate; the rivets sit in the side bands. */
  gold: { key: 'ui-btn_gold', w: 512, h: 152, edge: 46 },
  wood: { key: 'ui-btn_wood', w: 512, h: 152, edge: 46 },
  /** 1024×541: carved wood with gold corner knots, parchment inside. */
  panel: { key: 'ui-panel', w: 1024, h: 541, edge: 120 },
} as const;

export type SkinKind = keyof typeof SKIN;

export function loadSkin(scene: Phaser.Scene) {
  scene.load.image(SKIN.gold.key, 'assets/ui/btn_gold.png');
  scene.load.image(SKIN.wood.key, 'assets/ui/btn_wood.png');
  scene.load.image(SKIN.panel.key, 'assets/ui/panel_parchment.png');
}

/**
 * A skinned box `w`×`h` centred at (x, y), or null when the art is not loaded. `corner` is how big the
 * corners look on screen; the slice is built at a scale that keeps them that size.
 */
export function skinBox(scene: Phaser.Scene, kind: SkinKind, x: number, y: number, w: number, h: number, corner?: number): Phaser.GameObjects.NineSlice | null {
  const s = SKIN[kind];
  if (!scene.textures.exists(s.key)) return null;
  // corners about a third of a button's height, a fixed size on panels
  // a slimmer frame on small buttons leaves room for the label (2026-11-30)
  const want = corner ?? (kind === 'panel' ? 46 : Math.max(9, Math.min(22, h * 0.22)));
  const k = Math.min(1, want / s.edge, (h / 2 - 1) / s.edge, (w / 2 - 1) / s.edge);
  const ns = scene.add.nineslice(x, y, s.key, undefined, w / k, h / k, s.edge, s.edge, s.edge, s.edge);
  ns.setScale(k);
  return ns;
}
