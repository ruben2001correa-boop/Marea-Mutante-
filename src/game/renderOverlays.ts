import { getRaftHalfSize } from './constants';
import { getIslandFactionControl, getPirateRankInfo } from './worldGen';
import type { RemotePlayerState } from './multiplayer';
import type {
  EnemyEntity,
  GraphicsQualityMode,
  IslandEntity,
  PersistentState,
  PlayerEntity,
  RaftEntity,
  RescueBoatEntity,
  WorldBotShipEntity,
} from './types';
import type { ClaimedRoomIsland } from './multiplayer';

export interface MinimapRenderInputs {
  state: PersistentState;
  player: PlayerEntity;
  raft: RaftEntity;
  islands: IslandEntity[];
  enemies: EnemyEntity[];
  rescueBoats?: RescueBoatEntity[];
  remotePlayers?: RemotePlayerState[];
  worldBotShips?: WorldBotShipEntity[];
  claimedIslands?: ClaimedRoomIsland[];
}

export function drawMinimap(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  rc: MinimapRenderInputs
): void {
  const mapSize = 98;
  const pad = 10;
  const mx = canvasWidth - mapSize - pad;
  const my = pad;
  const hasRadar = rc.state.craftedTech.includes('tech_radar');
  const scale = hasRadar ? 0.015 : 0.022;

  ctx.save();
  ctx.fillStyle = 'rgba(5, 17, 28, 0.82)';
  ctx.strokeStyle = hasRadar ? '#22d3ee' : '#284f70';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(mx, my, mapSize, mapSize, 8);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.rect(mx + 2, my + 2, mapSize - 4, mapSize - 4);
  ctx.clip();

  const cx = mx + mapSize / 2;
  const cy = my + mapSize / 2;

  for (const isl of rc.islands) {
    const dx = (isl.x - rc.player.x) * scale;
    const dy = (isl.y - rc.player.y) * scale;
    const rad = Math.max(3.5, isl.radius * scale);
    const control = getIslandFactionControl(isl);
    const offlineMini = (rc.claimedIslands || []).some(
      (c) => c.islandId === isl.id && !c.online && c.ownerId !== rc.state.playerProfile.id
    );
    ctx.fillStyle = offlineMini
      ? '#64748b'
      : rc.state.hqIslandId === isl.id
        ? '#34d399'
        : isl.isMythical
          ? '#fde047'
          : control === 'neutral_safe' || control === 'revolutionary'
            ? '#10b981'
            : control === 'marina_gov'
              ? '#2563eb'
              : control === 'cross_guild' || control === 'pirate' || isl.dangerous
                ? '#e11d48'
                : isl.discovered
                  ? '#84cc16'
                  : '#38bdf8';
    ctx.beginPath();
    ctx.arc(cx + dx, cy + dy, rad, 0, Math.PI * 2);
    ctx.fill();
    if (offlineMini) {
      ctx.save();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([2, 2]);
      ctx.stroke();
      ctx.restore();
    } else if (control === 'neutral_safe') {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx + dx - 2.2, cy + dy);
      ctx.lineTo(cx + dx + 2.2, cy + dy);
      ctx.moveTo(cx + dx, cy + dy - 2.2);
      ctx.lineTo(cx + dx, cy + dy + 2.2);
      ctx.stroke();
    } else if (control === 'marina_gov') {
      const hasHq = isl.nodes.some((n) => n.kind === 'marine_hq' && !n.depleted);
      ctx.strokeStyle = hasHq ? '#ffffff' : '#93c5fd';
      ctx.lineWidth = hasHq ? 1.8 : 1.1;
      ctx.stroke();
      if (hasHq) {
        ctx.fillStyle = '#eff6ff';
        ctx.beginPath();
        ctx.moveTo(cx + dx, cy + dy - 3.6);
        ctx.lineTo(cx + dx + 3.6, cy + dy);
        ctx.lineTo(cx + dx, cy + dy + 3.6);
        ctx.lineTo(cx + dx - 3.6, cy + dy);
        ctx.closePath();
        ctx.fill();
      }
    } else if (isl.pirateRank) {
      ctx.strokeStyle = getPirateRankInfo(isl.pirateRank).color;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }

  const activeMissionMini = rc.state.storyMissions.find(
    (m) => m.status === 'active' && typeof m.markerX === 'number' && typeof m.markerY === 'number'
  );
  if (
    activeMissionMini &&
    typeof activeMissionMini.markerX === 'number' &&
    typeof activeMissionMini.markerY === 'number'
  ) {
    const mdx = (activeMissionMini.markerX - rc.player.x) * scale;
    const mdy = (activeMissionMini.markerY - rc.player.y) * scale;
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx + mdx, cy + mdy, 4.5, 0, Math.PI * 2);
    ctx.stroke();
  }

  for (const e of rc.enemies) {
    const dx = (e.x - rc.player.x) * scale;
    const dy = (e.y - rc.player.y) * scale;
    ctx.fillStyle =
      e.kind === 'rev_raider' || e.kind === 'rev_commander'
        ? '#10b981'
        : e.bountyId
          ? '#facc15'
          : e.isLeviathan
            ? '#22d3ee'
            : e.isBandit
              ? '#fb7185'
              : '#f97316';
    if (e.isLeviathan) {
      ctx.beginPath();
      ctx.arc(cx + dx, cy + dy, Math.max(5, e.radius * scale), 0, Math.PI * 2);
      ctx.fill();
    } else {
      const sz = e.bountyId ? 5 : 3;
      ctx.fillRect(cx + dx - sz / 2, cy + dy - sz / 2, sz, sz);
    }
  }

  for (const boat of rc.rescueBoats || []) {
    const bdx = (boat.x - rc.player.x) * scale;
    const bdy = (boat.y - rc.player.y) * scale;
    ctx.fillStyle = '#fb923c';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx + bdx, cy + bdy, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  if (rc.state.checkpoint) {
    const cpx = (rc.state.checkpoint.x - rc.player.x) * scale;
    const cpy = (rc.state.checkpoint.y - rc.player.y) * scale;
    ctx.fillStyle = '#34d399';
    ctx.fillRect(cx + cpx - 2, cy + cpy - 2, 4, 4);
  }

  const rdx = (rc.raft.x - rc.player.x) * scale;
  const rdy = (rc.raft.y - rc.player.y) * scale;
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(cx + rdx - 3, cy + rdy - 3, 6, 6);

  if (rc.state.customWaypoint) {
    const wdx = (rc.state.customWaypoint.x - rc.player.x) * scale;
    const wdy = (rc.state.customWaypoint.y - rc.player.y) * scale;
    const maxOffset = mapSize / 2 - 7;
    const mag = Math.hypot(wdx, wdy);
    const px = cx + (mag > maxOffset ? (wdx / mag) * maxOffset : wdx);
    const py = cy + (mag > maxOffset ? (wdy / mag) * maxOffset : wdy);
    ctx.fillStyle = '#e879f9';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(px, py - 5);
    ctx.lineTo(px + 4, py);
    ctx.lineTo(px, py + 5);
    ctx.lineTo(px - 4, py);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  for (const bot of rc.worldBotShips || []) {
    const bdx = (bot.x - rc.player.x) * scale;
    const bdy = (bot.y - rc.player.y) * scale;
    if (Math.abs(bdx) > mapSize * 0.55 || Math.abs(bdy) > mapSize * 0.55) continue;
    ctx.fillStyle = bot.isSabo
      ? '#10b981'
      : bot.clanTag || bot.alliedWithPlayer
        ? '#34d399'
        : bot.tier === 'rey_pirata' || bot.tier === 'emperador'
          ? '#fbbf24'
          : '#fb923c';
    ctx.beginPath();
    ctx.arc(cx + bdx, cy + bdy, bot.isSabo || bot.tier === 'rey_pirata' ? 3.2 : 2.3, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const rp of rc.remotePlayers || []) {
    const rpdx = (rp.x - rc.player.x) * scale;
    const rpdy = (rp.y - rc.player.y) * scale;
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx + rpdx, cy + rpdy, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export function drawRemoteCaptainAndVessel(
  ctx: CanvasRenderingContext2D,
  rp: RemotePlayerState,
  time: number,
  isSameClan = false,
  quality: GraphicsQualityMode = 'medio'
): void {
  const shipScale = 1 + Math.min(6, Math.max(0, rp.raftLevel - 1)) * 0.14;
  const ringStroke = isSameClan ? '#34d399' : '#fb7185';

  ctx.save();
  ctx.translate(rp.raftX, rp.raftY);
  ctx.rotate(rp.angle || 0);
  const w = 24 * shipScale;
  const h = 15 * shipScale;
  ctx.fillStyle = rp.raftLevel >= 4 ? '#78350f' : '#92400e';
  ctx.strokeStyle = ringStroke;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(w + 6, 0);
  ctx.lineTo(w * 0.4, -h);
  ctx.lineTo(-w, -h * 0.85);
  ctx.lineTo(-w, h * 0.85);
  ctx.lineTo(w * 0.4, h);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = isSameClan ? 'rgba(52, 211, 153, 0.78)' : 'rgba(251, 113, 133, 0.78)';
  ctx.fillRect(-3, -h * 0.65, 5, h * 1.3);
  ctx.restore();

  ctx.save();
  ctx.translate(rp.x, rp.y);
  ctx.strokeStyle = isSameClan ? 'rgba(52, 211, 153, 0.55)' : 'rgba(251, 113, 133, 0.62)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.stroke();

  if (rp.swimming) {
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 15 + Math.sin(time * 5) * 2, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = isSameClan ? '#10b981' : '#e11d48';
  ctx.strokeStyle = '#e0f2fe';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.arc(0, -1, 7.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(-5, -2.5, 10, 2);

  const prefix = isSameClan ? '🤝 ' : '⚔️ ';
  const label = `${prefix}${rp.clanTag ? `[${rp.clanTag}] ` : ''}${rp.name} · Nv.${rp.level}`;
  ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  const tw = Math.min(200, ctx.measureText(label).width + 10);
  ctx.fillStyle = 'rgba(4, 15, 25, 0.84)';
  ctx.fillRect(-tw / 2, -31, tw, 13);
  ctx.fillStyle = isSameClan ? '#6ee7b7' : '#fecdd3';
  ctx.fillText(label, 0, -21);

  const hpPct = Math.max(0, Math.min(1, (rp.hpPct ?? 100) / 100));
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.fillRect(-16, -16, 32, 4);
  ctx.fillStyle = isSameClan ? '#34d399' : hpPct > 0.45 ? '#fbbf24' : '#fb7185';
  ctx.fillRect(-16, -16, 32 * hpPct, 4);
  ctx.restore();

  if (rp.barrierActive) {
    const bx = rp.onRaft ? rp.raftX : rp.x;
    const by = rp.onRaft ? rp.raftY : rp.y;
    const br = rp.onRaft ? getRaftHalfSize(rp.raftLevel || 1) + 18 : 26;
    drawBartolomeBarrier(ctx, bx, by, br, time, '🤞 Barrera', quality);
  }
}

export function drawBartolomeBarrier(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  time: number,
  label?: string,
  quality: GraphicsQualityMode = 'medio'
): void {
  const pulse = Math.sin(time * 4.4) * 2.2;
  const r = Math.max(24, radius + pulse);
  ctx.save();
  ctx.translate(x, y);

  if (quality === 'alto') {
    const grad = ctx.createRadialGradient(0, 0, r * 0.18, 0, 0, r);
    grad.addColorStop(0, 'rgba(52, 211, 153, 0.04)');
    grad.addColorStop(0.68, 'rgba(16, 185, 129, 0.16)');
    grad.addColorStop(1, 'rgba(103, 232, 249, 0.42)');
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
  }
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(110, 231, 183, 0.88)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();

  if (quality !== 'bajo') {
    const sides = 6;
    const rot = time * 0.55;
    ctx.strokeStyle = 'rgba(165, 243, 252, 0.65)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i <= sides; i++) {
      const a = rot + (i / sides) * Math.PI * 2;
      const px = Math.cos(a) * (r * 0.94);
      const py = Math.sin(a) * (r * 0.94);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(236, 253, 245, 0.78)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(
      0,
      0,
      r * 0.86,
      -Math.PI * 0.78 + Math.sin(time * 1.4) * 0.25,
      -Math.PI * 0.22 + Math.sin(time * 1.4) * 0.25
    );
    ctx.stroke();
  }

  if (label) {
    ctx.font = '800 10px "Outfit", sans-serif';
    ctx.textAlign = 'center';
    const tw = Math.min(180, ctx.measureText(label).width + 12);
    ctx.fillStyle = 'rgba(4, 24, 28, 0.84)';
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.72)';
    ctx.lineWidth = 1.1;
    ctx.fillRect(-tw / 2, -r - 18, tw, 14);
    ctx.strokeRect(-tw / 2, -r - 18, tw, 14);
    ctx.fillStyle = '#6ee7b7';
    ctx.fillText(label, 0, -r - 8);
  }

  ctx.restore();
}

export function drawLogPoseWidget(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  player: PlayerEntity,
  target: { x: number; y: number; name: string },
  time: number
): void {
  const w = 98;
  const h = 42;
  const pad = 10;
  const x = canvasWidth - w - pad;
  const y = 114;

  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const ang = Math.atan2(dy, dx);
  const distM = Math.round(Math.hypot(dx, dy) / 10);

  ctx.save();
  ctx.fillStyle = 'rgba(5, 17, 28, 0.84)';
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();

  const orbX = x + 19;
  const orbY = y + h / 2;
  const orbR = 11;
  ctx.fillStyle = 'rgba(14, 116, 144, 0.35)';
  ctx.strokeStyle = `rgba(125, 211, 252, ${0.65 + Math.sin(time * 4) * 0.2})`;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(orbX, orbY, orbR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.translate(orbX, orbY);
  ctx.rotate(ang);
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.moveTo(orbR - 2, 0);
  ctx.lineTo(-4, -3.2);
  ctx.lineTo(-2, 0);
  ctx.lineTo(-4, 3.2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.textAlign = 'left';
  ctx.font = '800 8.5px "Outfit", sans-serif';
  ctx.fillStyle = '#7dd3fc';
  ctx.fillText('LOG POSE', x + 35, y + 14);

  ctx.font = '700 8.5px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#f8fafc';
  const shortName = target.name.length > 10 ? `${target.name.slice(0, 9)}…` : target.name;
  ctx.fillText(shortName, x + 35, y + 25);

  ctx.font = '700 8px "JetBrains Mono", monospace';
  ctx.fillStyle = '#fde047';
  ctx.fillText(`${distM}m`, x + 35, y + 36);
  ctx.restore();
}

export function drawWorldBotShip(
  ctx: CanvasRenderingContext2D,
  ship: WorldBotShipEntity,
  time: number,
  quality: GraphicsQualityMode = 'medio'
): void {
  const shipScale = 0.95 + Math.min(6, Math.max(0, ship.raftLevel - 3)) * 0.13;
  const w = 22 * shipScale;
  const h = 13.5 * shipScale;
  const isAllied = Boolean(ship.isSabo || ship.alliedWithPlayer || ship.clanTag);

  const hullColor = ship.hitT > 0
    ? '#ffffff'
    : ship.isSabo
      ? '#0f2922'
      : isAllied
        ? '#14532d'
        : ship.tier === 'rey_pirata' || ship.tier === 'emperador'
          ? '#450a0a'
          : ship.tier === 'guerrero_mar'
            ? '#312e81'
            : '#7c2d12';
  const strokeColor = ship.isSabo
    ? '#fb923c'
    : isAllied
      ? '#34d399'
      : ship.tier === 'rey_pirata'
        ? '#fde047'
        : ship.tier === 'guerrero_mar'
          ? '#818cf8'
          : '#fb7185';

  ctx.save();
  ctx.translate(ship.x, ship.y);

  // Subtle wake lines on medium/high quality while moving at sea
  if (quality !== 'bajo' && !ship.onLand && !ship.garrisoned) {
    ctx.save();
    ctx.rotate(ship.angle || 0);
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.25)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-w - 2, -h * 0.45);
    ctx.lineTo(-w - 14 - Math.sin(time * 5 + ship.x * 0.02) * 3, -h * 0.85);
    ctx.moveTo(-w - 2, h * 0.45);
    ctx.lineTo(-w - 14 - Math.sin(time * 5 + ship.x * 0.02) * 3, h * 0.85);
    ctx.stroke();
    ctx.restore();
  }

  // Vessel hull
  ctx.save();
  ctx.rotate(ship.angle || 0);
  ctx.fillStyle = hullColor;
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(w + 7, 0);
  ctx.lineTo(w * 0.42, -h);
  ctx.lineTo(-w, -h * 0.84);
  ctx.lineTo(-w, h * 0.84);
  ctx.lineTo(w * 0.42, h);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Sail & mast
  ctx.fillStyle = ship.isSabo
    ? '#f97316'
    : isAllied
      ? '#10b981'
      : ship.tier === 'rey_pirata'
        ? '#facc15'
        : '#e11d48';
  ctx.fillRect(-3, -h * 0.68, 5.5, h * 1.36);
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // HP bar
  const hpPct = Math.max(0, Math.min(1, ship.hp / Math.max(1, ship.maxHp)));
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.fillRect(-20, -h - 14, 40, 4);
  ctx.fillStyle = ship.isSabo ? '#fb923c' : isAllied ? '#34d399' : '#fb7185';
  ctx.fillRect(-20, -h - 14, 40 * hpPct, 4);

  // Label with BOT badge + state
  const stateTag = ship.garrisoned
    ? '🛡️ '
    : ship.onLand
      ? '🏝️ '
      : ship.evadingStrongThreat
        ? '💨 '
        : '';
  const tagText = ship.isSabo
    ? `${stateTag}🔥 Sabo · Alba Libre`
    : ship.clanTag
      ? `${stateTag}🤝 [${ship.clanTag}] ${ship.name} [BOT]`
      : `${stateTag}🏴‍☠️ ${ship.name} [BOT]`;
  ctx.font = '700 9.5px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  const tw = Math.min(220, ctx.measureText(tagText).width + 10);
  ctx.fillStyle = 'rgba(4, 15, 25, 0.84)';
  ctx.fillRect(-tw / 2, -h - 29, tw, 13);
  ctx.fillStyle = ship.isSabo ? '#fdba74' : isAllied ? '#6ee7b7' : '#fecdd3';
  ctx.fillText(tagText, 0, -h - 19, 210);

  if (ship.speech && (ship.speechT || 0) > 0 && quality !== 'bajo') {
    const sw = Math.min(190, ctx.measureText(ship.speech).width + 12);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 1.1;
    ctx.fillRect(-sw / 2, -h - 46, sw, 14);
    ctx.strokeRect(-sw / 2, -h - 46, sw, 14);
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(ship.speech, 0, -h - 36, 180);
  }

  ctx.restore();

  // If bot captain disembarked or garrisoned on island shore, draw active explorer avatar on land
  if ((ship.onLand || ship.garrisoned) && typeof ship.landAnchorX === 'number' && typeof ship.landAnchorY === 'number') {
    const walking = !ship.garrisoned && Math.hypot(ship.vx || 0, ship.vy || 0) > 4;
    const landBob = walking ? Math.sin(performance.now() * 0.012) * 1.6 : 0;
    ctx.save();
    ctx.translate(ship.landAnchorX, ship.landAnchorY + landBob);

    if (isAllied) {
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 10.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = ship.garrisoned ? '#38bdf8' : isAllied ? '#10b981' : '#f59e0b';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Facing / weapon directional indicator
    if (!ship.garrisoned) {
      const fAng = ship.landAngle ?? ship.angle ?? 0;
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(Math.cos(fAng) * 4, Math.sin(fAng) * 4);
      ctx.lineTo(Math.cos(fAng) * 12, Math.sin(fAng) * 12);
      ctx.stroke();
    }

    // Compact land HP bar
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    ctx.fillRect(-14, -14, 28, 3);
    ctx.fillStyle = isAllied ? '#34d399' : '#fb7185';
    ctx.fillRect(-14, -14, 28 * hpPct, 3);

    ctx.font = '700 8.5px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = isAllied ? '#a7f3d0' : '#f8fafc';
    ctx.fillText(
      ship.garrisoned
        ? `🛡️ ${ship.name}`
        : `${ship.clanTag ? `[${ship.clanTag}] ` : '🏝️ '}${ship.name}`,
      0,
      -17,
      150
    );
    ctx.restore();
  }
}

export function drawCampfireVisual(
  ctx: CanvasRenderingContext2D,
  time: number,
  quality: GraphicsQualityMode = 'medio',
  label = '🔥 FOGATA'
): void {
  const flicker = quality === 'bajo' ? 1 : 0.85 + Math.sin(time * 9.5) * 0.15;
  if (quality !== 'bajo') {
    ctx.fillStyle = `rgba(251, 146, 60, ${0.14 * flicker})`;
    ctx.beginPath();
    ctx.arc(0, 0, 26 * flicker, 0, Math.PI * 2);
    ctx.fill();
  }
  // Stone ring
  ctx.fillStyle = '#475569';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 10, Math.sin(a) * 9, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  // Crossed logs
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(-9, -4);
  ctx.lineTo(9, 4);
  ctx.moveTo(-9, 4);
  ctx.lineTo(9, -4);
  ctx.stroke();
  // Outer flame
  ctx.fillStyle = '#f97316';
  ctx.beginPath();
  ctx.moveTo(0, -13 * flicker);
  ctx.quadraticCurveTo(8, -2, 5, 4);
  ctx.lineTo(-5, 4);
  ctx.quadraticCurveTo(-8, -2, 0, -13 * flicker);
  ctx.fill();
  // Inner flame
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.arc(0, -1, 3.6 * flicker, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = '700 8.5px "Outfit", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fed7aa';
  ctx.fillText(label, 0, -17);
}


