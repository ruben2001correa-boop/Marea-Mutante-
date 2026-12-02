import type { RemotePlayerState, RoomMultiplayerClient } from './multiplayer';
import { safeSubsystemRun, TtlLruCache } from './runtimeCache';
import type {
  AnimalEntity,
  FloatingDrop,
  IslandEntity,
  PersistentState,
  RoomAnimalDeltaPayload,
  RoomAnimalPosUpdate,
  RoomAnimalSyncRecord,
  RoomBotHitPayload,
  RoomBotSyncRecord,
  RoomWorldEntityDelta,
  WorldBotShipEntity,
} from './types';

export function buildAnimalSyncSnapshot(
  animal: AnimalEntity,
  ownerId: string
): RoomAnimalSyncRecord {
  const syncId = animal.syncId || `ranim_tmp_${animal.id}`;
  animal.syncId = syncId;
  return {
    syncId,
    kind: animal.kind,
    name: animal.name,
    islandId: animal.islandId,
    isWild: Boolean(animal.isWild),
    capturable: Boolean(animal.capturable),
    x: Math.round(animal.x * 10) / 10,
    y: Math.round(animal.y * 10) / 10,
    vx: Math.round(animal.vx * 10) / 10,
    vy: Math.round(animal.vy * 10) / 10,
    hp: Math.max(0, Math.round(animal.hp)),
    maxHp: Math.max(1, Math.round(animal.maxHp)),
    dmg: Math.max(0, Math.round(animal.dmg)),
    radius: Math.round(animal.radius),
    alive: animal.hp > 0,
    ownerId: animal.roomOwnerId || ownerId,
    updatedAt: Date.now(),
  };
}

export function isLocalAuthorityForAnimal(
  animal: AnimalEntity,
  localId: string,
  localX: number,
  localY: number,
  remotePlayers: RemotePlayerState[]
): boolean {
  if (!localId || remotePlayers.length === 0) {
    if (localId) animal.roomOwnerId = localId;
    return true;
  }

  let bestId = localId;
  let bestDist = Math.hypot(animal.x - localX, animal.y - localY);
  if (animal.roomOwnerId === localId) {
    bestDist = Math.max(0, bestDist - 65);
  }

  for (const rp of remotePlayers) {
    let d = Math.hypot(animal.x - rp.x, animal.y - rp.y);
    if (animal.roomOwnerId === rp.id) {
      d = Math.max(0, d - 65);
    }
    if (d < bestDist - 1 || (Math.abs(d - bestDist) <= 1 && rp.id < bestId)) {
      bestDist = d;
      bestId = rp.id;
    }
  }

  animal.roomOwnerId = bestId;
  return bestId === localId;
}

export function buildBotSyncRecords(ships: WorldBotShipEntity[]): RoomBotSyncRecord[] {
  const now = Date.now();
  return ships.slice(0, 16).map((s) => ({
    id: s.id,
    name: s.name,
    titleName: s.titleName,
    roleLabel: s.roleLabel,
    tier: s.tier,
    personality: s.personality,
    powerScore: s.powerScore,
    clanId: s.clanId,
    clanTag: s.clanTag,
    shipClass: s.shipClass,
    raftLevel: s.raftLevel,
    x: Math.round(s.x * 10) / 10,
    y: Math.round(s.y * 10) / 10,
    vx: Math.round(s.vx * 10) / 10,
    vy: Math.round(s.vy * 10) / 10,
    angle: Math.round(s.angle * 1000) / 1000,
    hp: Math.max(0, Math.round(s.hp)),
    maxHp: Math.max(1, Math.round(s.maxHp)),
    bounty: Math.max(0, Math.round(s.bounty)),
    isRevolutionary: Boolean(s.isRevolutionary),
    isSabo: Boolean(s.isSabo),
    alliedWithPlayer: Boolean(s.alliedWithPlayer),
    alliedBotIds: s.alliedBotIds,
    onLand: Boolean(s.onLand),
    landIslandId: s.landIslandId ?? null,
    landAnchorX: typeof s.landAnchorX === 'number' ? Math.round(s.landAnchorX * 10) / 10 : undefined,
    landAnchorY: typeof s.landAnchorY === 'number' ? Math.round(s.landAnchorY * 10) / 10 : undefined,
    landTargetX: typeof s.landTargetX === 'number' ? Math.round(s.landTargetX * 10) / 10 : undefined,
    landTargetY: typeof s.landTargetY === 'number' ? Math.round(s.landTargetY * 10) / 10 : undefined,
    landAngle: typeof s.landAngle === 'number' ? Math.round(s.landAngle * 1000) / 1000 : undefined,
    garrisoned: Boolean(s.garrisoned),
    evadingStrongThreat: Boolean(s.evadingStrongThreat),
    targetX: Math.round(s.targetX * 10) / 10,
    targetY: Math.round(s.targetY * 10) / 10,
    speech: s.speech,
    speechT: typeof s.speechT === 'number' ? Math.round(s.speechT * 10) / 10 : undefined,
    updatedAt: now,
  }));
}

interface PendingDropClaim {
  drop: FloatingDrop;
  at: number;
}

interface PendingNodeClaim {
  id: string;
  islandId: string;
  kind: RoomWorldEntityDelta['kind'];
  nodeKind?: string;
  onWin: () => void;
  at: number;
}

interface RemoteAnimalTargetState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  ownerId?: string;
  updatedAt: number;
}

interface RemoteBotTargetState {
  x: number;
  y: number;
  angle: number;
  landAnchorX?: number;
  landAnchorY?: number;
  updatedAt: number;
}

/**
 * Modular Room World Synchronization Coordinator:
 * - Atomic single-winner claims for drops (`claimingDrops`), instant/depleted nodes (`pendingNodeClaims`), and animals.
 * - Proximity-authority + 80ms position updates & smooth interpolation for `AnimalEntity[]`.
 * - Deterministic leader/follower sync for `WorldBotShipEntity[]`.
 */
export class RoomWorldSyncCoordinator {
  private claimingDrops = new Map<string, PendingDropClaim>();
  private pendingNodeClaims = new Map<string, PendingNodeClaim>();
  private pendingNodeDepleteRewards = new Map<string, () => void>();
  private awardedNodeKeys = new TtlLruCache<string, boolean>(260, 240_000);

  // Animals state
  private defeatedAnimalSyncIds = new Map<string, number>();
  private recentAnimalHits = new Map<string, number>();
  private animalTargets = new Map<string, RemoteAnimalTargetState>();
  private animalRegistry = new Map<string, number>();
  private lastAnimalPosSendAt = 0;

  // Bots state
  private botTargets = new Map<string, RemoteBotTargetState>();
  private lastBotSyncSendAt = 0;

  reset(): void {
    this.claimingDrops.clear();
    this.pendingNodeClaims.clear();
    this.pendingNodeDepleteRewards.clear();
    this.awardedNodeKeys.clear();
    this.defeatedAnimalSyncIds.clear();
    this.recentAnimalHits.clear();
    this.animalTargets.clear();
    this.animalRegistry.clear();
    this.lastAnimalPosSendAt = 0;
    this.botTargets.clear();
    this.lastBotSyncSendAt = 0;
  }

  // -------------------------------------------------------------------------
  // 1. Atomic FloatingDrop Claim Queue
  // -------------------------------------------------------------------------
  isDropClaimPending(syncId?: string): boolean {
    if (!syncId) return false;
    return this.claimingDrops.has(syncId);
  }

  requestDropClaim(
    drop: FloatingDrop,
    client: RoomMultiplayerClient | null,
    localDrops: FloatingDrop[]
  ): void {
    if (!drop.syncId || !client?.isConnectedToRoom()) return;
    if (this.claimingDrops.has(drop.syncId)) return;
    this.claimingDrops.set(drop.syncId, { drop: { ...drop }, at: Date.now() });
    drop.claimingAt = Date.now();
    const idx = localDrops.findIndex((d) => d.syncId === drop.syncId);
    if (idx >= 0) localDrops.splice(idx, 1);
    client.claimRoomDrop(drop.syncId);
  }

  resolveDropClaimed(syncId: string, claimedById: string, localId: string): FloatingDrop | null {
    const entry = this.claimingDrops.get(syncId);
    this.claimingDrops.delete(syncId);
    if (!entry) return null;
    if (claimedById === localId) {
      return entry.drop;
    }
    return null;
  }

  resolveDropClaimRejected(syncId: string): FloatingDrop | null {
    const entry = this.claimingDrops.get(syncId);
    this.claimingDrops.delete(syncId);
    return entry?.drop || null;
  }

  pruneStaleClaims(now = Date.now()): void {
    for (const [sid, entry] of this.claimingDrops.entries()) {
      if (now - entry.at > 4000) this.claimingDrops.delete(sid);
    }
    for (const [nid, entry] of this.pendingNodeClaims.entries()) {
      if (now - entry.at > 4500) this.pendingNodeClaims.delete(nid);
    }
  }

  // -------------------------------------------------------------------------
  // 2. Atomic World Node Claim & Multi-hit Damage Sync
  // -------------------------------------------------------------------------
  requestInstantNodeClaim(
    client: RoomMultiplayerClient | null,
    params: {
      id: string;
      kind: RoomWorldEntityDelta['kind'];
      nodeKind?: RoomWorldEntityDelta['nodeKind'];
      islandId: string;
      x: number;
      y: number;
      maxHp: number;
      updatedBy: string;
      onWin: () => void;
    }
  ): boolean {
    if (!client?.isConnectedToRoom()) {
      params.onWin();
      return true;
    }
    if (this.pendingNodeClaims.has(params.id)) return false;
    this.pendingNodeClaims.set(params.id, {
      id: params.id,
      islandId: params.islandId,
      kind: params.kind,
      nodeKind: params.nodeKind,
      onWin: params.onWin,
      at: Date.now(),
    });
    client.syncWorldEntityDelta({
      id: params.id,
      kind: params.kind,
      nodeKind: params.nodeKind,
      islandId: params.islandId,
      x: params.x,
      y: params.y,
      hp: 0,
      maxHp: Math.max(1, Math.round(params.maxHp)),
      depleted: true,
      updatedBy: params.updatedBy,
      updatedAt: Date.now(),
    });
    return true;
  }

  registerDepleteRewardHandler(nodeId: string, onWin: () => void): void {
    this.pendingNodeDepleteRewards.set(nodeId, onWin);
  }

  publishNodeDamage(
    client: RoomMultiplayerClient | null,
    params: {
      id: string;
      kind: RoomWorldEntityDelta['kind'];
      nodeKind?: RoomWorldEntityDelta['nodeKind'];
      islandId: string;
      x: number;
      y: number;
      hp: number;
      maxHp: number;
      dmg: number;
      updatedBy: string;
      onDepletedWin?: () => void;
    }
  ): void {
    if (!client?.isConnectedToRoom()) {
      if (params.hp <= 0) params.onDepletedWin?.();
      return;
    }
    if (params.onDepletedWin) {
      this.pendingNodeDepleteRewards.set(params.id, params.onDepletedWin);
    }
    client.syncWorldEntityDelta({
      id: params.id,
      kind: params.kind,
      nodeKind: params.nodeKind,
      islandId: params.islandId,
      x: params.x,
      y: params.y,
      hp: Math.max(0, Math.round(params.hp)),
      maxHp: Math.max(1, Math.round(params.maxHp)),
      dmg: Math.max(1, Math.round(params.dmg)),
      depleted: params.hp <= 0,
      updatedBy: params.updatedBy,
      updatedAt: Date.now(),
    });
  }

  handleWorldEntityDeltaOutcome(
    delta: RoomWorldEntityDelta,
    localId: string,
    islands: IslandEntity[]
  ): { wonInstantClaim: boolean; wonDeplete: boolean; rejectedPendingClaim: boolean } {
    let wonInstantClaim = false;
    let wonDeplete = false;
    let rejectedPendingClaim = false;

    const dedupKey = `${delta.id}_${delta.seq || delta.updatedAt}`;
    const instantPending = this.pendingNodeClaims.get(delta.id);
    if (instantPending) {
      this.pendingNodeClaims.delete(delta.id);
      if (delta.depleted && delta.winnerId === localId && !this.awardedNodeKeys.get(dedupKey)) {
        this.awardedNodeKeys.set(dedupKey, true);
        safeSubsystemRun(undefined, () => instantPending.onWin());
        wonInstantClaim = true;
      } else {
        rejectedPendingClaim = true;
        // Revert optimistic local depletion if server rejected? Server delta already marks depleted=true for canonical winner!
        for (const isl of islands) {
          if (isl.id !== delta.islandId) continue;
          const nd = isl.nodes.find((n) => n.id === delta.id);
          if (nd) {
            nd.depleted = Boolean(delta.depleted);
            nd.hp = delta.depleted ? 0 : Math.max(1, delta.hp);
          }
        }
      }
    }

    const depleteHandler = this.pendingNodeDepleteRewards.get(delta.id);
    if (delta.depleted && depleteHandler) {
      this.pendingNodeDepleteRewards.delete(delta.id);
      if (delta.winnerId === localId && !this.awardedNodeKeys.get(dedupKey)) {
        this.awardedNodeKeys.set(dedupKey, true);
        safeSubsystemRun(undefined, () => depleteHandler());
        wonDeplete = true;
      }
    }

    return { wonInstantClaim, wonDeplete, rejectedPendingClaim };
  }

  // -------------------------------------------------------------------------
  // 3. Animal Room Synchronization
  // -------------------------------------------------------------------------
  markAnimalHit(syncId?: string): void {
    if (!syncId) return;
    this.recentAnimalHits.set(syncId, Date.now());
  }

  markAnimalDefeated(syncId?: string): void {
    if (!syncId) return;
    this.defeatedAnimalSyncIds.set(syncId, Date.now());
    this.animalTargets.delete(syncId);
    this.animalRegistry.delete(syncId);
  }

  private pruneAnimals(now: number): void {
    for (const [sid, at] of this.defeatedAnimalSyncIds.entries()) {
      if (now - at > 95_000) this.defeatedAnimalSyncIds.delete(sid);
    }
    for (const [sid, at] of this.recentAnimalHits.entries()) {
      if (now - at > 1200) this.recentAnimalHits.delete(sid);
    }
    for (const [sid, st] of this.animalTargets.entries()) {
      if (now - st.updatedAt > 20_000) this.animalTargets.delete(sid);
    }
  }

  reconcileServerAnimals(
    animals: AnimalEntity[],
    records: RoomAnimalSyncRecord[],
    nextLocalId: () => number
  ): { added: number; updated: number; removed: number } {
    const now = Date.now();
    this.pruneAnimals(now);
    let added = 0;
    let updated = 0;
    let removed = 0;

    for (const rec of records) {
      if (!rec || !rec.syncId) continue;
      this.animalRegistry.set(rec.syncId, now);
      const idx = animals.findIndex((a) => a.syncId === rec.syncId);

      if (!rec.alive || rec.hp <= 0 || rec.capturedBy) {
        this.defeatedAnimalSyncIds.set(rec.syncId, now);
        this.animalTargets.delete(rec.syncId);
        if (idx >= 0) {
          animals.splice(idx, 1);
          removed += 1;
        }
        continue;
      }

      if (this.defeatedAnimalSyncIds.has(rec.syncId)) continue;

      if (idx >= 0) {
        const existing = animals[idx];
        const hitRecently = (this.recentAnimalHits.get(rec.syncId) || 0) > now - 350;
        existing.maxHp = Math.max(1, rec.maxHp);
        existing.hp = hitRecently
          ? Math.min(existing.hp, rec.hp)
          : Math.max(1, Math.min(existing.maxHp, rec.hp));
        if (rec.ownerId) existing.roomOwnerId = rec.ownerId;
        this.animalTargets.set(rec.syncId, {
          x: rec.x,
          y: rec.y,
          vx: rec.vx,
          vy: rec.vy,
          ownerId: rec.ownerId,
          updatedAt: now,
        });
        updated += 1;
      } else {
        animals.push({
          id: nextLocalId(),
          syncId: rec.syncId,
          roomOwnerId: rec.ownerId,
          kind: rec.kind,
          name: rec.name,
          islandId: rec.islandId,
          isWild: rec.isWild,
          capturable: rec.capturable,
          x: rec.x,
          y: rec.y,
          vx: rec.vx,
          vy: rec.vy,
          hp: Math.max(1, rec.hp),
          maxHp: Math.max(1, rec.maxHp),
          dmg: rec.dmg,
          radius: rec.radius,
          hitT: 0,
          cd: 0,
          wanderT: 1 + Math.random() * 2,
          gaitPhase: Math.random() * 6,
          aiState: 'graze',
          aiTimer: 1.5,
        });
        this.animalTargets.set(rec.syncId, {
          x: rec.x,
          y: rec.y,
          vx: rec.vx,
          vy: rec.vy,
          ownerId: rec.ownerId,
          updatedAt: now,
        });
        added += 1;
      }
    }

    return { added, updated, removed };
  }

  applyAnimalDelta(
    animals: AnimalEntity[],
    delta: RoomAnimalDeltaPayload
  ): { removedAnimal?: AnimalEntity; hitAnimal?: AnimalEntity; killedRemotely?: boolean } {
    if (!delta || !delta.syncId) return {};
    const now = Date.now();
    const idx = animals.findIndex((a) => a.syncId === delta.syncId);

    if (!delta.alive || delta.hp <= 0 || delta.capturedBy) {
      this.defeatedAnimalSyncIds.set(delta.syncId, now);
      this.animalTargets.delete(delta.syncId);
      if (idx >= 0) {
        const [removedAnimal] = animals.splice(idx, 1);
        return { removedAnimal, killedRemotely: true };
      }
      return { killedRemotely: false };
    }

    if (idx >= 0) {
      const a = animals[idx];
      const hitRecently = (this.recentAnimalHits.get(delta.syncId) || 0) > now - 300;
      a.maxHp = Math.max(a.maxHp, delta.maxHp || a.maxHp);
      a.hp = hitRecently ? Math.min(a.hp, delta.hp) : Math.max(1, Math.min(a.maxHp, delta.hp));
      a.hitT = 0.14;
      return { hitAnimal: a };
    }
    return {};
  }

  applyAnimalPositionUpdates(updates: RoomAnimalPosUpdate[], localId: string): void {
    const now = Date.now();
    for (const u of updates) {
      if (!u || !u.syncId || u.ownerId === localId) continue;
      this.animalTargets.set(u.syncId, {
        x: u.x,
        y: u.y,
        vx: u.vx,
        vy: u.vy,
        ownerId: u.ownerId,
        updatedAt: now,
      });
    }
  }

  stepNonAuthorityAnimalInterpolation(
    animals: AnimalEntity[],
    dt: number,
    isAuthorityFn: (a: AnimalEntity) => boolean
  ): void {
    if (dt <= 0) return;
    const now = Date.now();
    const alpha = Math.min(1, dt * 14);
    for (const a of animals) {
      if (!a.syncId) continue;
      if (isAuthorityFn(a)) continue;
      const target = this.animalTargets.get(a.syncId);
      if (!target || now - target.updatedAt > 6500) continue;
      const dx = target.x - a.x;
      const dy = target.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 220) {
        a.x = target.x;
        a.y = target.y;
      } else if (dist > 0.4) {
        a.x += dx * alpha;
        a.y += dy * alpha;
      }
      a.vx = target.vx;
      a.vy = target.vy;
      if (Math.hypot(target.vx, target.vy) > 4 || dist > 2) {
        a.gaitPhase += dt * 8;
      }
    }
  }

  collectOwnedAnimalPositionUpdates(
    animals: AnimalEntity[],
    localId: string,
    localX: number,
    localY: number,
    isAuthorityFn: (a: AnimalEntity) => boolean
  ): RoomAnimalPosUpdate[] | null {
    const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowPerf - this.lastAnimalPosSendAt < 80) return null;
    this.lastAnimalPosSendAt = nowPerf;

    const updates: RoomAnimalPosUpdate[] = [];
    for (const a of animals) {
      if (!a.syncId || a.hp <= 0) continue;
      if (Math.hypot(a.x - localX, a.y - localY) > 1350) continue;
      if (!isAuthorityFn(a)) continue;
      updates.push({
        syncId: a.syncId,
        x: Math.round(a.x * 10) / 10,
        y: Math.round(a.y * 10) / 10,
        vx: Math.round(a.vx * 10) / 10,
        vy: Math.round(a.vy * 10) / 10,
        ownerId: localId,
      });
      if (updates.length >= 24) break;
    }
    return updates.length > 0 ? updates : null;
  }

  collectUnsyncedNearbyAnimals(
    animals: AnimalEntity[],
    localId: string,
    localX: number,
    localY: number
  ): RoomAnimalSyncRecord[] {
    const now = Date.now();
    const batch: RoomAnimalSyncRecord[] = [];
    for (const a of animals) {
      if (!a.syncId || a.hp <= 0 || this.defeatedAnimalSyncIds.has(a.syncId)) continue;
      if (Math.hypot(a.x - localX, a.y - localY) > 1350) continue;
      const lastReg = this.animalRegistry.get(a.syncId) || 0;
      if (now - lastReg < 15_000) continue;
      this.animalRegistry.set(a.syncId, now);
      batch.push(buildAnimalSyncSnapshot(a, localId));
      if (batch.length >= 24) break;
    }
    return batch;
  }

  // -------------------------------------------------------------------------
  // 4. World Bot Room Synchronization
  // -------------------------------------------------------------------------
  shouldPublishBotSync(intervalMs = 340): boolean {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastBotSyncSendAt < intervalMs) return false;
    this.lastBotSyncSendAt = now;
    return true;
  }

  recordBotTargets(records: RoomBotSyncRecord[]): void {
    const now = Date.now();
    for (const r of records) {
      if (!r || !r.id) continue;
      this.botTargets.set(r.id, {
        x: r.x,
        y: r.y,
        angle: r.angle,
        landAnchorX: r.landAnchorX,
        landAnchorY: r.landAnchorY,
        updatedAt: now,
      });
    }
  }

  interpolateNonLeaderBots(ships: WorldBotShipEntity[], dt: number): void {
    if (dt <= 0) return;
    const now = Date.now();
    const alpha = Math.min(1, dt * 10);
    for (const s of ships) {
      const tgt = this.botTargets.get(s.id);
      if (!tgt || now - tgt.updatedAt > 6500) continue;
      if (Math.hypot(tgt.x - s.x, tgt.y - s.y) > 420) {
        s.x = tgt.x;
        s.y = tgt.y;
        s.angle = tgt.angle;
      } else {
        s.x += (tgt.x - s.x) * alpha;
        s.y += (tgt.y - s.y) * alpha;
        const diff = Math.atan2(Math.sin(tgt.angle - s.angle), Math.cos(tgt.angle - s.angle));
        s.angle += diff * alpha;
      }
      if (typeof tgt.landAnchorX === 'number' && typeof tgt.landAnchorY === 'number') {
        if (s.landAnchorX === undefined || s.landAnchorY === undefined || Math.hypot(tgt.landAnchorX - s.landAnchorX, tgt.landAnchorY - s.landAnchorY) > 220) {
          s.landAnchorX = tgt.landAnchorX;
          s.landAnchorY = tgt.landAnchorY;
        } else {
          s.landAnchorX += (tgt.landAnchorX - s.landAnchorX) * alpha;
          s.landAnchorY += (tgt.landAnchorY - s.landAnchorY) * alpha;
        }
      }
      if ((s.speechT || 0) > 0) s.speechT = Math.max(0, (s.speechT || 0) - dt);
      if (s.hitT > 0) s.hitT = Math.max(0, s.hitT - dt);
    }
  }

  syncRemoteBotBountiesToDirector(
    records: RoomBotSyncRecord[],
    state: PersistentState
  ): void {
    const bots = state.factionDirector?.pirateBots;
    if (!bots) return;
    const byId = new Map(bots.map((b) => [b.id, b]));
    for (const rec of records) {
      const b = byId.get(rec.id);
      if (b && typeof rec.bounty === 'number' && rec.bounty > b.bounty) {
        b.bounty = rec.bounty;
      }
    }
  }

  handleRemoteBotHitEffect(
    hit: RoomBotHitPayload,
    ships: WorldBotShipEntity[]
  ): WorldBotShipEntity | undefined {
    const ship = ships.find((s) => s.id === hit.botId);
    if (!ship) return undefined;
    if (typeof hit.hp === 'number') {
      ship.hp = Math.max(0, Math.min(ship.maxHp, hit.hp));
    } else {
      ship.hp = Math.max(0, ship.hp - Math.max(1, hit.dmg));
    }
    ship.hitT = 0.16;
    if (hit.sunk || ship.hp <= 0) {
      ship.hp = ship.maxHp;
      ship.garrisoned = true;
      ship.garrisonTimer = 35;
      ship.onLand = false;
      ship.landIslandId = undefined;
      ship.landAnchorX = undefined;
      ship.landAnchorY = undefined;
      ship.speech = '¡Retirada táctica al astillero!';
      ship.speechT = 3.2;
    }
    return ship;
  }
}
