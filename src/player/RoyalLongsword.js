import * as THREE from 'three';
import { AshenClaymoreSword } from './AshenClaymoreSword.js';

// Grounded Medieval Hand-and-a-Half / Two-Handed Gothic Longsword
// Inherits AshenClaymoreSword's razor fuller geometry, Catmull-Rom slash trail, and Sekiro deflect flash,
// upgraded with gleaming brushed high-carbon steel & royal sapphire pommel inlay.
export class RoyalLongsword extends AshenClaymoreSword {
  constructor(scene) {
    super(scene);
    this.group.name = 'RoyalLongsword';

    // Broaden & thicken the forged greatsword blade slightly so it never disappears as a hairline from behind
    if (this.bladeMesh) {
      this.bladeMesh.scale.set(1.45, 1.0, 1.32);
    }

    // Refine blade sheen for sunlit cathedral PMREM reflections
    this.matBlade.color.setHex(0xe8eef6);
    this.matBlade.roughness = 0.24;
    this.matBlade.metalness = 0.88;

    this.matDarkIron.color.setHex(0x3a424e);
    this.matDarkIron.roughness = 0.34;
    this.matDarkIron.metalness = 0.88;

    this.matAgedBronze.color.setHex(0xcab689);
    this.matAgedBronze.roughness = 0.30;
    this.matAgedBronze.metalness = 0.86;

    // Replace fiery Ashen ember vein with subtle brushed royal sapphire-steel fuller sheen
    this.matEmberVein.color.setHex(0x7ac8ff);
    this.matEmberVein.emissive.setHex(0x2878c8);
    this.matEmberVein.emissiveIntensity = 0.32;
  }
}
