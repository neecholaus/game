import type { Parts } from './parts';
import { Color, Vector3 } from 'three';
import { shared } from '../render/uniforms';

/** What a storm does close to the ground, and the thunder that follows each flash. `air` is the colour of the light. */
export function createStorm(g: Parts, air: Color) {
  const { player, rig, sound, puffs, weather, lightning } = g;
  const at = new Vector3(), drift = new Vector3();

  /** Thunder still on its way: light arrives at once, sound takes three seconds a kilometre. */
  let thunder: { wait: number; distance: number; way: number }[] = [];
  weather.onStrike = (distance) => {
    // Most strikes fall somewhere in view, where they can be enjoyed.
    const off = (Math.random() - 0.5) * (Math.random() < 0.65 ? 1.2 : 6);
    lightning.strike(at.copy(player.position).setY(Math.min(player.position.y, g.world.heightAt(player.position.x, player.position.z) + 3)), rig.heading + off, distance);
    thunder.push({ wait: distance / 343, distance, way: rig.heading + off });
  };

  let spindrift = 0, splash = 0;
  /** What a storm does close to the ground, and the thunder that follows each flash. */
  function storm(dt: number): void {
    for (const t of thunder) {
      if ((t.wait -= dt) > 0) continue;
      sound.play(t.distance < 700 ? 'thunderClose' : 'thunder', 1.5 / (0.8 + t.distance / 900), { x: player.position.x + Math.sin(t.way) * 20, y: player.position.y + 14, z: player.position.z + Math.cos(t.way) * 20 });
    }
    thunder = thunder.filter((t) => t.wait > 0);

    const { drift: lifted, rain: wet } = weather.now, wind = shared.uWind.value, { x, z } = player.position;
    spindrift -= dt * lifted;
    while (spindrift < 0 && lifted > 0.02) {
      spindrift += 0.035;
      // Snow streams along the ground from upwind.
      const px = x - 6 + (Math.random() - 0.5) * 34, pz = z - 2 + (Math.random() - 0.5) * 30;
      if (g.world.siteAt(px, pz).snowDepth < 0.05 || g.world.shelters.at(px, pz)) continue;
      at.set(px, g.world.heightAt(px, pz) + 0.1 + Math.random() * 0.35, pz);
      drift.set(wind * (1.3 + Math.random() * 0.8), 0.1 + Math.random() * 0.3, wind * (0.4 + Math.random() * 0.35));
      const pale: [number, number, number] = [air.r * 1.9 + 0.01, air.g * 1.9 + 0.012, air.b * 1.9 + 0.018];
      puffs.emit(at, drift, 1.5, 0.6 + Math.random() * 0.7, 0.42, pale, 0);
      // A blizzard also throws whole sheets of it past at head height.
      if (weather.now.snow < 1 || Math.random() < 0.55) continue;
      at.y += 0.8 + Math.random() * 3.5;
      drift.multiplyScalar(1.5);
      puffs.emit(at, drift, 1.4, 2 + Math.random() * 2, 0.15, pale, 0);
    }
    splash -= dt * wet;
    while (splash < 0 && wet > 0.02) {
      splash += 0.014;
      const px = x + (Math.random() - 0.5) * 16, pz = z + (Math.random() - 0.5) * 16;
      if (g.world.shelters.near(px, pz, 4)) continue;
      at.set(px, g.world.heightAt(px, pz) + 0.03, pz);
      drift.set((Math.random() - 0.5) * 0.5, 0.7 + Math.random() * 0.5, (Math.random() - 0.5) * 0.5);
      puffs.emit(at, drift, 0.24, 0.035, 0.45, [air.r * 1.4 + 0.04, air.g * 1.4 + 0.04, air.b * 1.4 + 0.05], 5);
    }
  }

  return storm;
}
