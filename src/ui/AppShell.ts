import { AudioManager } from '../audio/AudioManager';
import { GestureInput } from '../render/GestureInput';
import { PixiRenderer } from '../render/PixiRenderer';
import {
  FURNITURE_KINDS,
  type FurnitureKind,
  TRAP_KINDS,
  WORKSHOP_KINDS,
  type WorkshopKind,
  ZONE_KINDS,
  type ZoneKind,
} from '../shared/constants';
import type { SimCommand, WorkerOutMessage } from '../shared/protocol';
import type { SimSpeed, TileRect, ToolMode, UiSnapshot } from '../shared/types';
import {
  IndexedDbStorageAdapter,
  WebHapticsAdapter,
  formatPfSaveFilename,
} from '../storage/SaveStore';
import { AutoPauseModal } from './AutoPauseModal';
import { BottomToolbar, getToolHint } from './BottomToolbar';
import { ConfirmBar } from './ConfirmBar';
import { ContextMenu } from './ContextMenu';
import { DocsDrawer } from './DocsDrawer';
import { HomeScreen } from './HomeScreen';
import { InspectSheet } from './InspectSheet';
import { LaborModal } from './LaborModal';
import { MagnifierLoupe } from './MagnifierLoupe';
import { MilitaryModal } from './MilitaryModal';
import { SaveModal } from './SaveModal';
import { SocietyModal } from './SocietyModal';
import { StockpileModal } from './StockpileModal';
import { SubToolFlyout } from './SubToolFlyout';
import { TopBar } from './TopBar';
import { TradeModal } from './TradeModal';
import { WorkshopModal } from './WorkshopModal';
import { WorldGenModal } from './WorldGenModal';
import { ZoneModal } from './ZoneModal';
import { ZSlider } from './ZSlider';

export class AppShell {
  private root: HTMLElement;
  private canvasHost = document.createElement('div');
  private toastStack = document.createElement('div');
  private swBanner = document.createElement('div');
  private marqueePill = document.createElement('div');
  private toolHintPill = document.createElement('div');
  private toolHintTimer: number | null = null;
  private longPressRing = document.createElement('div');
  private longPressCircle: SVGCircleElement;

  private renderer: PixiRenderer;
  private gesture: GestureInput | null = null;
  private worker: Worker;
  private audio = new AudioManager();
  private storage = new IndexedDbStorageAdapter();
  private haptics = new WebHapticsAdapter();

  private topBar: TopBar;
  private toolbar: BottomToolbar;
  private subToolFlyout: SubToolFlyout;
  private zSlider: ZSlider;
  private confirmBar: ConfirmBar;
  private loupe = new MagnifierLoupe();
  private inspectSheet: InspectSheet;
  private contextMenu: ContextMenu;
  private docsDrawer: DocsDrawer;
  private saveModal: SaveModal;
  private worldGenModal: WorldGenModal;
  private laborModal: LaborModal;
  private stockpileModal: StockpileModal;
  private workshopModal: WorkshopModal;
  private zoneModal: ZoneModal;
  private militaryModal: MilitaryModal;
  private tradeModal: TradeModal;
  private societyModal: SocietyModal;
  private autoPauseModal: AutoPauseModal;
  private homeScreen: HomeScreen;

  private mode: ToolMode = 'look';
  private pendingRect: TileRect | null = null;
  private pendingOpenCustomStockpile = false;
  private pendingMilitaryOrder: {
    squadId: number;
    action: 'station' | 'patrol' | 'attack';
  } | null = null;
  private snapshot: UiSnapshot | null = null;
  private worldInitPosted = false;
  private desiredPaused = false;
  private desiredSpeed: SimSpeed = 1;
  private localSpeedSeq = 0;
  private activeZ = 3;
  private surfaceZ = 3;
  private lastAlertId: string | null = null;
  private autosaveTimer: number | null = null;
  private pendingSaveResolvers = new Map<string, () => void>();

  constructor(root: HTMLElement) {
    this.root = root;
    this.canvasHost.className = 'canvas-host';
    this.toastStack.className = 'toast-stack';
    this.swBanner.className = 'sw-banner';

    this.marqueePill.className = 'marquee-pill';
    this.marqueePill.setAttribute('data-testid', 'marquee-pill');

    this.toolHintPill.className = 'tool-hint-pill';
    this.toolHintPill.setAttribute('data-testid', 'tool-hint-pill');
    this.toolHintPill.setAttribute('role', 'status');
    this.toolHintPill.setAttribute('aria-live', 'polite');

    this.longPressRing.className = 'long-press-ring';
    this.longPressRing.setAttribute('data-testid', 'long-press-ring');
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 48 48');
    const bgCircle = document.createElementNS(svgNS, 'circle');
    bgCircle.setAttribute('cx', '24');
    bgCircle.setAttribute('cy', '24');
    bgCircle.setAttribute('r', '20');
    bgCircle.setAttribute('class', 'lp-track');
    this.longPressCircle = document.createElementNS(svgNS, 'circle');
    this.longPressCircle.setAttribute('cx', '24');
    this.longPressCircle.setAttribute('cy', '24');
    this.longPressCircle.setAttribute('r', '20');
    this.longPressCircle.setAttribute('class', 'lp-fill');
    svg.append(bgCircle, this.longPressCircle);
    this.longPressRing.appendChild(svg);

    this.renderer = new PixiRenderer(this.canvasHost, (lost) => {
      this.showToast(lost ? 'WebGL context paused — recovering…' : 'Renderer restored');
    });

    this.saveModal = new SaveModal({
      onRequestSave: (slotId) => {
        void this.audio.play('confirm');
        this.postCommand({ type: 'REQUEST_SAVE', slotId });
      },
      onRequestLoad: async (slotId) => {
        const record = await this.storage.loadSlot(slotId);
        if (!record) {
          this.saveModal.setStatus(`Slot ${slotId} is empty.`, 'error');
          return;
        }
        void this.audio.play('confirm');
        this.localSpeedSeq = 0;
        const copy = record.bytes.slice();
        this.worker.postMessage(
          { type: 'LOAD_SAVE', buffer: copy.buffer } satisfies SimCommand,
          [copy.buffer]
        );
        const wasHomeOpen = this.homeScreen.isOpen();
        this.saveModal.hide();
        this.homeScreen.hide();
        if (wasHomeOpen) {
          this.resumeFromHomeScreen();
        }
        this.showToast(`Loaded ${record.meta.label}`);
      },
      onRequestDelete: async (slotId) => {
        await this.storage.deleteSlot(slotId);
        this.saveModal.setStatus(`Deleted ${slotId}.`);
        const slots = await this.storage.listSlots();
        this.homeScreen.setSavedSlots(slots);
      },
      onExportPfSave: async (slotId) => {
        const bytes = await this.storage.exportPfSave(slotId);
        if (!bytes) {
          this.saveModal.setStatus(`Nothing to export in ${slotId}.`, 'error');
          return;
        }
        const filename = this.downloadPfSave(slotId, bytes);
        const kb = Math.max(1, Math.round(bytes.byteLength / 1024));
        this.saveModal.setStatus(`Exported ${filename} (${kb} KB).`, 'ok');
      },
      onImportPfSave: async (bytes) => {
        const imported = await this.storage.importPfSave(bytes);
        this.localSpeedSeq = 0;
        const copy = imported.bytes.slice();
        this.worker.postMessage(
          { type: 'LOAD_SAVE', buffer: copy.buffer } satisfies SimCommand,
          [copy.buffer]
        );
        const wasHomeOpen = this.homeScreen.isOpen();
        this.homeScreen.hide();
        if (wasHomeOpen) {
          this.resumeFromHomeScreen();
        }
        this.showToast(`Imported ${imported.meta.label}`);
      },
      listSlots: () => this.storage.listSlots(),
      onOpenWorldGen: () => {
        void this.audio.play('tap');
        this.worldGenModal.show();
      },
    });

    this.docsDrawer = new DocsDrawer({
      onToggleLoupe: (enabled) => {
        this.loupe.setEnabled(enabled);
      },
      onToggleMute: () => {
        const muted = this.audio.toggleMute();
        this.topBar.setMuted(muted);
        this.docsDrawer.setMuted(muted);
        if (!muted) void this.audio.play('tap');
        this.showToast(muted ? 'Audio muted' : 'Audio unmuted');
        return muted;
      },
      onOpenSaves: () => {
        void this.saveModal.show();
      },
      onOpenWorldGen: () => {
        void this.audio.play('tap');
        this.worldGenModal.show();
      },
    });

    this.homeScreen = new HomeScreen({
      onUnlockAudio: () => {
        this.audio.unlockFromGesture();
      },
      onContinue: async (slotId) => {
        const record = await this.storage.loadSlot(slotId);
        if (!record) {
          this.homeScreen.hide();
          this.resumeFromHomeScreen();
          return;
        }
        void this.audio.play('confirm');
        this.localSpeedSeq = 0;
        const copy = record.bytes.slice();
        this.worker.postMessage(
          { type: 'LOAD_SAVE', buffer: copy.buffer } satisfies SimCommand,
          [copy.buffer]
        );
        this.homeScreen.hide();
        this.resumeFromHomeScreen();
        this.showToast(`Resumed ${record.meta.label}`);
      },
      onNewFortress: () => {
        void this.audio.play('tap');
        this.worldGenModal.show();
      },
      onQuickStart: () => {
        void this.audio.play('confirm');
        this.homeScreen.hide();
        this.resumeFromHomeScreen();
      },
      onLoadSave: () => {
        void this.audio.play('tap');
        void this.saveModal.show();
      },
      onSettings: () => {
        void this.audio.play('tap');
        this.docsDrawer.show('settings');
      },
      onGuide: () => {
        void this.audio.play('tap');
        this.docsDrawer.show('guide');
      },
      onDocs: () => {
        void this.audio.play('tap');
        this.docsDrawer.show('credits');
      },
    });

    this.workshopModal = new WorkshopModal({
      onOrderAction: (payload) => {
        void this.audio.play('tap');
        this.postCommand({
          type: 'QUEUE_WORKSHOP_ORDER',
          workshopId: payload.workshopId,
          recipeId: payload.recipeId,
          action: payload.action,
          orderId: payload.orderId,
        });
      },
      onSetStandingOrder: (payload) => {
        void this.audio.play('tap');
        this.postCommand({
          type: 'SET_STANDING_ORDER',
          ruleId: payload.ruleId,
          enabled: payload.enabled,
          targetStock: payload.targetStock,
          threshold: payload.threshold,
        });
      },
      onSetKitchenPermission: (payload) => {
        void this.audio.play('tap');
        this.postCommand({
          type: 'SET_KITCHEN_PERMISSION',
          cropId: payload.cropId,
          brewEnabled: payload.brewEnabled,
          cookEnabled: payload.cookEnabled,
        });
      },
      onDeconstructWorkshop: (workshopId, x, y, z) => {
        void this.audio.play('cancel');
        this.postCommand({ type: 'DECONSTRUCT_BUILDING', workshopId, x, y, z });
      },
    });

    this.zoneModal = new ZoneModal({
      onAssignOwner: (zoneId, unitId) => {
        void this.audio.play('tap');
        this.postCommand({ type: 'ASSIGN_ROOM_OWNER', zoneId, unitId });
      },
      onSetFarmCrop: (plotId, season, cropId) => {
        void this.audio.play('tap');
        this.postCommand({ type: 'SET_FARM_CROP', plotId, season, cropId });
      },
      onDeleteZone: (zoneId) => {
        void this.audio.play('cancel');
        this.postCommand({ type: 'DELETE_ZONE', zoneId });
      },
      onSetVisitorOpen: (zoneId, open) => {
        void this.audio.play('tap');
        this.postCommand({ type: 'SET_ZONE_VISITOR_OPEN', zoneId, open });
      },
    });

    this.societyModal = new SocietyModal({
      onAssignOffice: (officeId, unitId) => {
        void this.audio.play('confirm');
        this.postCommand({ type: 'ASSIGN_OFFICE', officeId, unitId });
      },
      onResolvePetition: (petitionId, decision) => {
        void this.audio.play(decision === 'approve' ? 'confirm' : 'tap');
        this.postCommand({ type: 'RESOLVE_PETITION', petitionId, decision });
      },
      onIssueSentence: (caseId, sentence) => {
        void this.audio.play('confirm');
        this.postCommand({ type: 'ISSUE_SENTENCE', caseId, sentence });
      },
      onEngraveMemorial: (deceasedUnitId) => {
        void this.audio.play('confirm');
        this.postCommand({ type: 'ENGRAVE_MEMORIAL', deceasedUnitId });
      },
    });

    this.militaryModal = new MilitaryModal({
      onCreateSquad: (name) => {
        void this.audio.play('confirm');
        this.postCommand({ type: 'MILITARY_COMMAND', action: 'create_squad', payload: { name } });
      },
      onAssignMember: (squadId, unitId) => {
        void this.audio.play('tap');
        this.postCommand({
          type: 'MILITARY_COMMAND',
          action: 'assign_member',
          squadId,
          payload: { unitId },
        });
      },
      onRemoveMember: (squadId, unitId) => {
        void this.audio.play('tap');
        this.postCommand({
          type: 'MILITARY_COMMAND',
          action: 'remove_member',
          squadId,
          payload: { unitId },
        });
      },
      onSetUniform: (squadId, uniform, metalPref) => {
        void this.audio.play('tap');
        this.postCommand({
          type: 'MILITARY_COMMAND',
          action: 'set_uniform',
          squadId,
          payload: { uniform, metalPref },
        });
      },
      onSetSchedule: (squadId, schedule) => {
        void this.audio.play('tap');
        this.postCommand({
          type: 'MILITARY_COMMAND',
          action: 'set_schedule',
          squadId,
          payload: { schedule },
        });
      },
      onRequestMapOrder: (squadId, order) => {
        void this.audio.play('tap');
        this.pendingMilitaryOrder = { squadId, action: order };
        this.showToast(`Tap map to set squad ${order} target`);
      },
      onStandDown: (squadId) => {
        void this.audio.play('tap');
        this.postCommand({ type: 'MILITARY_COMMAND', action: 'stand_down', squadId });
      },
      onToggleAlert: () => {
        void this.audio.play('combat');
        this.postCommand({ type: 'MILITARY_COMMAND', action: 'toggle_alert' });
      },
    });

    this.tradeModal = new TradeModal({
      onStageGoods: (offerItemIds) => {
        void this.audio.play('tap');
        this.postCommand({ type: 'TRADE_ACTION', action: 'stage_goods', offerItemIds });
      },
      onUnstageGoods: (offerItemIds) => {
        void this.audio.play('tap');
        this.postCommand({ type: 'TRADE_ACTION', action: 'unstage_goods', offerItemIds });
      },
      onToggleRequest: (requestItemIds) => {
        void this.audio.play('tap');
        this.postCommand({ type: 'TRADE_ACTION', action: 'toggle_request', requestItemIds });
      },
      onProposeTrade: () => {
        void this.audio.play('trade');
        this.postCommand({ type: 'TRADE_ACTION', action: 'propose' });
      },
      onGiveGift: () => {
        void this.audio.play('trade');
        this.postCommand({ type: 'TRADE_ACTION', action: 'gift' });
      },
      onSeizeGoods: () => {
        void this.audio.play('combat');
        this.postCommand({ type: 'TRADE_ACTION', action: 'seize' });
      },
      onDismissCaravan: () => {
        void this.audio.play('tap');
        this.postCommand({ type: 'TRADE_ACTION', action: 'dismiss' });
      },
    });

    this.autoPauseModal = new AutoPauseModal({
      onJumpTo: (x, y, z) => {
        void this.audio.play('zstep');
        this.activeZ = z;
        this.renderer.setActiveZ(z);
        this.postCommand({ type: 'SET_VIEW_Z', z });
        this.renderer.centerOnTile(x, y);
      },
      onDismiss: (resumeSpeed) => {
        void this.audio.play('tap');
        this.postCommand({ type: 'DISMISS_AUTOPAUSE', resumeSpeed });
      },
    });

    this.worldGenModal = new WorldGenModal({
      onGenerateWorld: (seed, size, historyYears) => {
        void this.audio.play('tap');
        this.postCommand({ type: 'GENERATE_WORLD', seed, size, historyYears });
      },
      onSelectEmbark: (wx, wy, cursorSize, settlementName, crew) => {
        void this.audio.play('confirm');
        this.postCommand({
          type: 'SELECT_EMBARK',
          wx,
          wy,
          cursorSize,
          settlementName,
          crew,
        });
      },
    });

    this.topBar = new TopBar({
      onTogglePause: () => {
        void this.audio.play('tap');
        this.desiredPaused = !this.desiredPaused;
        const nextSpeed: SimSpeed = this.desiredPaused ? 0 : (this.desiredSpeed || 1);
        this.localSpeedSeq += 1;
        this.topBar.setSpeedState(this.desiredPaused, this.desiredSpeed);
        if (this.worldInitPosted) {
          this.postCommand({ type: 'SET_SPEED', speed: nextSpeed, seq: this.localSpeedSeq });
        }
      },
      onCycleSpeed: () => {
        void this.audio.play('tap');
        const cur = this.desiredPaused ? 0 : this.desiredSpeed;
        const next: SimSpeed = cur === 1 ? 2 : cur === 2 ? 4 : 1;
        this.desiredPaused = false;
        this.desiredSpeed = next;
        this.localSpeedSeq += 1;
        this.topBar.setSpeedState(false, next);
        if (this.worldInitPosted) {
          this.postCommand({ type: 'SET_SPEED', speed: next, seq: this.localSpeedSeq });
        }
      },
      onToggleMute: () => {
        const muted = this.audio.toggleMute();
        this.topBar.setMuted(muted);
        this.docsDrawer.setMuted(muted);
        if (!muted) void this.audio.play('tap');
        this.showToast(muted ? 'Audio muted' : 'Audio unmuted');
      },
      onOpenDocs: () => {
        void this.audio.play('tap');
        this.topBar.hideAlertsPopover();
        this.docsDrawer.show();
      },
      onOpenSaves: () => {
        void this.audio.play('tap');
        this.topBar.hideAlertsPopover();
        void this.saveModal.show();
      },
      onJumpToAlert: (x, y, z) => {
        void this.audio.play('zstep');
        this.activeZ = z;
        this.renderer.setActiveZ(z);
        this.postCommand({ type: 'SET_VIEW_Z', z });
        this.renderer.centerOnTile(x, y);
      },
    });

    this.laborModal = new LaborModal({
      onSetAutoLabor: (enabled) => {
        void this.audio.play('tap');
        this.postCommand({ type: 'SET_AUTO_LABOR', enabled });
      },
      onSetLaborLock: (unitId, laborId, lock) => {
        void this.audio.play('tap');
        this.postCommand({ type: 'SET_LABOR_LOCK', unitId, laborId, lock });
      },
      onApplyPreset: (unitId, preset) => {
        void this.audio.play('confirm');
        this.postCommand({ type: 'APPLY_LABOR_PRESET', unitId, preset });
      },
    });

    this.stockpileModal = new StockpileModal({
      onApplyFilter: (payload) => {
        void this.audio.play('tap');
        this.postCommand({
          type: 'SET_STOCKPILE_FILTER',
          zoneId: payload.zoneId,
          preset: payload.preset,
          categoriesMask: payload.categoriesMask,
          minQuality: payload.minQuality,
          maxCasks: payload.maxCasks,
          maxCrates: payload.maxCrates,
          allowAnywhere: payload.allowAnywhere,
          giveWorkshopIds: payload.giveWorkshopIds,
          takeFromIds: payload.takeFromIds,
        });
      },
      onDeleteZone: (zoneId) => {
        void this.audio.play('cancel');
        this.postCommand({ type: 'DELETE_STOCKPILE', zoneId });
        this.showToast('Stockpile zone deleted.');
      },
    });

    this.subToolFlyout = new SubToolFlyout((mode, subTool) => {
      void this.audio.play('tap');
      this.showToolHint(mode, subTool);
      if (mode === 'orders') {
        if (subTool === 'labors') {
          this.laborModal.show(this.snapshot);
        } else if (subTool === 'workshops') {
          this.workshopModal.show(this.snapshot, 'workshops');
        } else if (subTool === 'standing') {
          this.workshopModal.show(this.snapshot, 'standing');
        } else if (subTool === 'kitchen') {
          this.workshopModal.show(this.snapshot, 'kitchen');
        } else if (subTool === 'society') {
          this.societyModal.show(this.snapshot);
        }
        return;
      }

      if (mode === 'zone' && subTool === 'manage_zones') {
        this.zoneModal.show(this.snapshot);
        return;
      }

      if (mode === 'military') {
        if (subTool === 'squads') {
          this.militaryModal.show(this.snapshot, 'squads');
        } else if (subTool === 'combat_log') {
          this.militaryModal.show(this.snapshot, 'combat');
        } else if (subTool === 'recall') {
          void this.audio.play('combat');
          this.postCommand({ type: 'MILITARY_COMMAND', action: 'toggle_alert' });
        } else if (subTool === 'station' || subTool === 'patrol') {
          const squads = this.snapshot?.squads ?? [];
          if (squads.length === 0) {
            this.militaryModal.show(this.snapshot, 'squads');
            this.showToast('Create a squad first to set map orders');
          } else {
            this.pendingMilitaryOrder = { squadId: squads[0].id, action: subTool };
            this.showToast(`Tap map to set ${squads[0].name} ${subTool} target`);
          }
        }
        return;
      }

      if (mode === 'stockpile' && subTool === 'custom') {
        const targetZone =
          this.snapshot?.selectedStockpile ??
          (this.snapshot?.stockpiles && this.snapshot.stockpiles.length > 0
            ? this.snapshot.stockpiles[this.snapshot.stockpiles.length - 1]
            : null);
        if (targetZone && !this.pendingRect) {
          this.stockpileModal.show(targetZone.id, this.snapshot);
          return;
        }
        if (!this.pendingRect) {
          this.showToast('Drag a Stockpile zone to customize, or tap an existing Stockpile.');
        }
      }

      if (this.pendingRect) {
        this.renderer.setMarquee(this.pendingRect, true, this.activeZ, this.mode, subTool);
      }
    });

    this.toolbar = new BottomToolbar((mode) => {
      void this.audio.play('tap');
      this.setMode(mode);
    });

    this.zSlider = new ZSlider({
      onChangeZ: (z) => {
        void this.audio.play('zstep');
        this.activeZ = z;
        this.renderer.setActiveZ(z);
        this.postCommand({ type: 'SET_VIEW_Z', z });
      },
      onSnapSurface: () => {
        void this.audio.play('zstep');
        this.activeZ = this.surfaceZ;
        this.renderer.setActiveZ(this.surfaceZ);
        this.postCommand({ type: 'SET_VIEW_Z', z: this.surfaceZ });
      },
    });

    this.confirmBar = new ConfirmBar({
      onApply: () => {
        if (!this.pendingRect) return;
        const tool =
          this.mode === 'dig' ||
          this.mode === 'build' ||
          this.mode === 'zone' ||
          this.mode === 'stockpile'
            ? this.mode
            : 'dig';
        const subTool = this.subToolFlyout.getSubTool(tool);
        const priority = tool === 'dig' ? this.subToolFlyout.getDigPriority() : undefined;
        const sfxKey =
          tool === 'build'
            ? 'build'
            : tool === 'dig' && (subTool === 'chop' || subTool === 'gather')
              ? 'chop'
              : tool === 'dig'
                ? 'dig'
                : 'confirm';
        void this.audio.play(sfxKey);
        this.haptics.impact('medium');

        if (tool === 'build' && subTool) {
          const x0 = Math.min(this.pendingRect.x0, this.pendingRect.x1);
          const y0 = Math.min(this.pendingRect.y0, this.pendingRect.y1);
          if ((WORKSHOP_KINDS as readonly string[]).includes(subTool)) {
            this.postCommand({
              type: 'PLACE_BUILDING',
              kind: subTool as WorkshopKind,
              category: 'workshop',
              x: x0,
              y: y0,
              z: this.activeZ,
            });
            this.clearPendingMarquee();
            return;
          }
          if ((FURNITURE_KINDS as readonly string[]).includes(subTool)) {
            this.postCommand({
              type: 'PLACE_BUILDING',
              kind: subTool as FurnitureKind,
              category: 'furniture',
              x: x0,
              y: y0,
              z: this.activeZ,
            });
            this.clearPendingMarquee();
            return;
          }
          if (subTool === 'trade_post') {
            this.postCommand({
              type: 'PLACE_BUILDING',
              kind: 'trade_post',
              category: 'trade_post',
              x: x0,
              y: y0,
              z: this.activeZ,
            });
            this.clearPendingMarquee();
            return;
          }
          if ((TRAP_KINDS as readonly string[]).includes(subTool)) {
            this.postCommand({
              type: 'PLACE_BUILDING',
              kind: subTool,
              category: 'trap',
              x: x0,
              y: y0,
              z: this.activeZ,
            });
            this.clearPendingMarquee();
            return;
          }
        }

        if (tool === 'zone' && subTool) {
          if (subTool === 'manage_zones') {
            this.zoneModal.show(this.snapshot);
            this.clearPendingMarquee();
            return;
          }
          if ((ZONE_KINDS as readonly string[]).includes(subTool)) {
            this.postCommand({
              type: 'CREATE_ZONE',
              kind: subTool as ZoneKind,
              rect: this.pendingRect,
              z: this.activeZ,
            });
            this.clearPendingMarquee();
            return;
          }
        }

        if (tool === 'stockpile' && subTool === 'custom') {
          this.pendingOpenCustomStockpile = true;
        }

        this.postCommand({
          type: 'ISSUE_DESIGNATION',
          tool,
          rect: this.pendingRect,
          z: this.activeZ,
          subTool,
          priority,
        });

        if (tool === 'stockpile' && subTool === 'delete' && this.snapshot?.stockpiles) {
          const rx0 = Math.min(this.pendingRect.x0, this.pendingRect.x1);
          const rx1 = Math.max(this.pendingRect.x0, this.pendingRect.x1);
          const ry0 = Math.min(this.pendingRect.y0, this.pendingRect.y1);
          const ry1 = Math.max(this.pendingRect.y0, this.pendingRect.y1);
          for (const sp of this.snapshot.stockpiles) {
            if (sp.z !== this.activeZ) continue;
            const sx0 = Math.min(sp.rect.x0, sp.rect.x1);
            const sx1 = Math.max(sp.rect.x0, sp.rect.x1);
            const sy0 = Math.min(sp.rect.y0, sp.rect.y1);
            const sy1 = Math.max(sp.rect.y0, sp.rect.y1);
            if (rx0 <= sx1 && rx1 >= sx0 && ry0 <= sy1 && ry1 >= sy0) {
              this.postCommand({ type: 'DELETE_STOCKPILE', zoneId: sp.id });
            }
          }
        }

        this.clearPendingMarquee();
      },
      onResize: () => {
        void this.audio.play('tap');
        this.confirmBar.hide();
        if (this.pendingRect) {
          const subTool = this.subToolFlyout.getSubTool(this.mode);
          this.renderer.setMarquee(this.pendingRect, false, this.activeZ, this.mode, subTool);
          this.showToast('Drag to resize selection');
        }
      },
      onCancel: () => {
        void this.audio.play('cancel');
        this.clearPendingMarquee();
      },
    });

    this.inspectSheet = new InspectSheet({
      onClose: () => {
        void this.audio.play('tap');
        this.renderer.setInspectedTile(null, null);
        this.postCommand({ type: 'CLEAR_INSPECT' });
      },
      onCenter: (x, y) => {
        void this.audio.play('tap');
        this.renderer.centerOnTile(x, y);
      },
      onOpenLabors: (unitId) => {
        void this.audio.play('tap');
        this.laborModal.show(this.snapshot, unitId);
      },
      onOpenStockpile: (zoneId) => {
        void this.audio.play('tap');
        this.stockpileModal.show(zoneId, this.snapshot);
      },
      onOpenWorkshop: (workshopId) => {
        void this.audio.play('tap');
        this.workshopModal.show(this.snapshot, 'workshops', workshopId);
      },
      onOpenZone: (zoneId) => {
        void this.audio.play('tap');
        this.zoneModal.show(this.snapshot, zoneId);
      },
      onOpenTrade: () => {
        void this.audio.play('tap');
        this.tradeModal.show(this.snapshot);
      },
    });

    this.contextMenu = new ContextMenu({
      onAction: (actionId, tx, ty) => {
        void this.audio.play('tap');
        if (actionId === 'center_here') {
          this.renderer.centerOnTile(tx, ty);
        } else {
          this.postCommand({
            type: 'CONTEXT_ACTION',
            actionId,
            x: tx,
            y: ty,
            z: this.activeZ,
          });
        }
      },
    });

    this.root.append(
      this.canvasHost,
      this.topBar.el,
      this.topBar.alertsPopover,
      this.toastStack,
      this.swBanner,
      this.marqueePill,
      this.toolHintPill,
      this.longPressRing,
      this.loupe.canvas,
      this.zSlider.el,
      this.confirmBar.el,
      this.inspectSheet.el,
      this.subToolFlyout.el,
      this.toolbar.el,
      this.contextMenu.el,
      this.homeScreen.el,
      this.docsDrawer.el,
      this.saveModal.el,
      this.worldGenModal.el,
      this.laborModal.el,
      this.stockpileModal.el,
      this.workshopModal.el,
      this.zoneModal.el,
      this.militaryModal.el,
      this.tradeModal.el,
      this.societyModal.el,
      this.autoPauseModal.el
    );

    this.worker = new Worker(new URL('../sim/worker.ts', import.meta.url), {
      type: 'module',
    });
    this.worker.onmessage = (ev: MessageEvent<WorkerOutMessage>) =>
      this.onWorkerMessage(ev.data);
    this.worker.onerror = (err) => {
      this.showToast(`Worker error: ${err.message}`);
    };
  }

  async mount(): Promise<void> {
    await this.renderer.init();
    this.renderer.centerOnTile(48, 48);

    this.gesture = new GestureInput(this.canvasHost, this.renderer.camera, {
      getMode: () => this.mode,
      onCameraChange: () => {
        this.contextMenu.hide();
        this.topBar.hideAlertsPopover();
        this.renderer.syncCameraTransform();
      },
      onTapInspect: (tx, ty) => {
        this.contextMenu.hide();
        this.topBar.hideAlertsPopover();
        if (this.pendingMilitaryOrder) {
          const order = this.pendingMilitaryOrder;
          this.pendingMilitaryOrder = null;
          void this.audio.play('confirm');
          this.postCommand({
            type: 'MILITARY_COMMAND',
            action: order.action,
            squadId: order.squadId,
            payload: { x: tx, y: ty, z: this.activeZ },
          });
          this.showToast(`Squad ${order.action} order set at (${tx}, ${ty})`);
          return;
        }
        void this.audio.play('tap');
        this.renderer.setInspectedTile(tx, ty);
        this.postCommand({ type: 'INSPECT_AT', x: tx, y: ty, z: this.activeZ });
      },
      onLongPress: (tx, ty, clientX, clientY) => {
        void this.audio.play('tap');
        this.contextMenu.show(tx, ty, clientX, clientY);
      },
      onLongPressProgress: (clientX, clientY, pct) => {
        if (pct <= 0) {
          this.longPressRing.classList.remove('open');
          return;
        }
        const circumference = 2 * Math.PI * 20;
        this.longPressCircle.style.strokeDasharray = String(circumference);
        this.longPressCircle.style.strokeDashoffset = String(circumference * (1 - pct));
        this.longPressRing.style.left = `${Math.round(clientX - 24)}px`;
        this.longPressRing.style.top = `${Math.round(clientY - 24)}px`;
        this.longPressRing.classList.add('open');
      },
      onMarqueeUpdate: (rect, clientX, clientY, tileX, tileY) => {
        this.contextMenu.hide();
        this.pendingRect = rect;
        const subTool = this.subToolFlyout.getSubTool(this.mode);
        this.renderer.setMarquee(rect, false, this.activeZ, this.mode, subTool);
        this.updateMarqueePill(rect);
        this.loupe.show(
          clientX,
          clientY,
          tileX,
          tileY,
          this.activeZ,
          this.renderer.getChunkCache(),
          this.renderer.getLoadedAtlas()
        );
      },
      onMarqueeCommit: (rect) => {
        this.loupe.hide();
        this.pendingRect = rect;
        const subTool = this.subToolFlyout.getSubTool(this.mode);
        this.renderer.setMarquee(rect, true, this.activeZ, this.mode, subTool);
        this.updateMarqueePill(rect);
        const count =
          (Math.abs(rect.x1 - rect.x0) + 1) * (Math.abs(rect.y1 - rect.y0) + 1);
        this.confirmBar.show(count);
      },
      onMarqueeCancel: () => {
        this.clearPendingMarquee();
      },
    });

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      this.homeScreen.hide();
    } else if (this.homeScreen.isOpen()) {
      this.desiredPaused = true;
      this.desiredSpeed = 1;
      this.localSpeedSeq += 1;
      this.topBar.setSpeedState(true, 1);
    }
    void this.storage
      .listSlots()
      .then((slots) => this.homeScreen.setSavedSlots(slots))
      .catch(() => {
        // Ignore IndexedDB errors on restricted contexts
      });

    this.postCommand({ type: 'INIT_WORLD', seed: 1337, scenario: 'fortress' });
    this.worldInitPosted = true;
    if (this.localSpeedSeq > 0) {
      const pendingSpeed: SimSpeed = this.desiredPaused ? 0 : (this.desiredSpeed || 1);
      this.postCommand({
        type: 'SET_SPEED',
        speed: pendingSpeed,
        seq: this.localSpeedSeq,
      });
    }
    void this.storage.ensurePersistentStorage();
    void this.registerPwaPrompt();

    this.autosaveTimer = window.setInterval(() => {
      if (this.snapshot && !this.snapshot.paused) {
        this.postCommand({ type: 'REQUEST_SAVE', slotId: 'autosave' });
      }
    }, 60_000);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  private onVisibilityChange = (): void => {
    if (document.visibilityState === 'hidden' && this.snapshot) {
      this.postCommand({ type: 'REQUEST_SAVE', slotId: 'autosave' });
    }
  };

  private updateMarqueePill(rect: TileRect | null): void {
    if (!rect) {
      this.marqueePill.classList.remove('open');
      return;
    }
    const w = Math.abs(rect.x1 - rect.x0) + 1;
    const h = Math.abs(rect.y1 - rect.y0) + 1;
    const n = w * h;
    this.marqueePill.textContent = `${w} × ${h} (${n} tile${n === 1 ? '' : 's'})`;
    this.marqueePill.classList.add('open');
  }

  private flushAutosave(): Promise<void> {
    return new Promise((resolve) => {
      const timeout = window.setTimeout(() => {
        this.pendingSaveResolvers.delete('autosave');
        resolve();
      }, 1500);
      this.pendingSaveResolvers.set('autosave', () => {
        window.clearTimeout(timeout);
        resolve();
      });
      this.postCommand({ type: 'REQUEST_SAVE', slotId: 'autosave' });
    });
  }

  private downloadPfSave(slotId: string, bytes: Uint8Array): string {
    const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const fortressName = this.worldGenModal.getSettlementName() || slotId;
    const filename = formatPfSaveFilename(fortressName);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return filename;
  }

  private async registerPwaPrompt(): Promise<void> {
    try {
      const { registerSW } = await import('virtual:pwa-register');
      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh: () => {
          this.swBanner.innerHTML = '';
          const label = document.createElement('span');
          label.textContent = 'Update ready';
          const reloadBtn = document.createElement('button');
          reloadBtn.className = 'btn-confirm';
          reloadBtn.setAttribute('data-testid', 'sw-reload-btn');
          reloadBtn.textContent = 'Reload';
          reloadBtn.addEventListener('click', async () => {
            reloadBtn.disabled = true;
            reloadBtn.textContent = 'Saving…';
            await this.flushAutosave();
            void updateSW(true);
          });
          this.swBanner.append(label, reloadBtn);
          this.swBanner.classList.add('open');
        },
      });
    } catch {
      // PWA plugin disabled in unit test or unsupported context
    }
  }

  private setMode(mode: ToolMode): void {
    const sameMode = this.mode === mode;
    this.mode = mode;
    this.toolbar.setMode(mode);
    this.subToolFlyout.setMode(mode, sameMode);
    this.root.classList.toggle('flyout-open', this.subToolFlyout.isOpen());
    this.showToolHint(mode, this.subToolFlyout.getSubTool(mode));
    if (!sameMode) {
      this.clearPendingMarquee();
    }
    this.contextMenu.hide();
  }

  private showToolHint(mode: ToolMode, subTool?: string): void {
    const hint = getToolHint(mode, subTool);
    if (!hint) {
      this.toolHintPill.classList.remove('open');
      return;
    }
    this.toolHintPill.textContent = hint;
    this.toolHintPill.classList.add('open');
    if (this.toolHintTimer !== null) {
      window.clearTimeout(this.toolHintTimer);
    }
    this.toolHintTimer = window.setTimeout(() => {
      this.toolHintPill.classList.remove('open');
      this.toolHintTimer = null;
    }, 3200);
  }

  private clearPendingMarquee(): void {
    this.pendingRect = null;
    this.loupe.hide();
    this.updateMarqueePill(null);
    this.renderer.setMarquee(null, false);
    this.confirmBar.hide();
  }

  private resumeFromHomeScreen(): void {
    this.desiredPaused = false;
    this.desiredSpeed = 1;
    this.localSpeedSeq += 1;
    this.topBar.setSpeedState(false, 1);
    if (this.worldInitPosted) {
      this.postCommand({ type: 'SET_SPEED', speed: 1, seq: this.localSpeedSeq });
    }
  }

  private postCommand(cmd: SimCommand): void {
    this.worker.postMessage(cmd);
  }

  private onWorkerMessage(msg: WorkerOutMessage): void {
    switch (msg.type) {
      case 'READY':
        this.renderer.resetWorld();
        this.activeZ = msg.defaultZ;
        this.surfaceZ = msg.defaultZ;
        this.renderer.setActiveZ(msg.defaultZ);
        this.renderer.centerOnTile(
          Math.floor(msg.mapWidth / 2),
          Math.floor(msg.mapHeight / 2)
        );
        if (this.worldGenModal.isOpen()) {
          const wasHomeOpen = this.homeScreen.isOpen();
          this.worldGenModal.hide();
          this.homeScreen.hide();
          if (wasHomeOpen) {
            this.resumeFromHomeScreen();
          }
          this.showToast(`Embarked at ${this.worldGenModal.getSettlementName()}`);
        } else if (this.homeScreen.isOpen()) {
          this.desiredPaused = true;
          this.localSpeedSeq += 1;
          this.topBar.setSpeedState(true, this.desiredSpeed || 1);
          this.postCommand({ type: 'SET_SPEED', speed: 0, seq: this.localSpeedSeq });
        }
        break;

      case 'WORLD_GENERATED':
        this.worldGenModal.setWorldData(
          msg.width,
          msg.height,
          msg.gridBuffer,
          msg.chronicle
        );
        break;

      case 'EMBARK_REJECTED':
        this.worldGenModal.setEmbarkRejected(msg.message);
        this.showToast(msg.message);
        break;

      case 'FRAME_DELTA':
        if (msg.chunks.length > 0) {
          this.renderer.applyChunks(msg.chunks);
        }
        this.renderer.applyEntities(msg.entities);
        if (msg.snapshot) {
          this.applySnapshot(msg.snapshot);
        }
        break;

      case 'SAVE_EXPORT':
        void this.handleSaveExport(msg.slotId, new Uint8Array(msg.compressedBuffer));
        break;

      case 'ERROR':
        this.showToast(msg.message);
        break;
    }
  }

  private async handleSaveExport(slotId: string, bytes: Uint8Array): Promise<void> {
    const label = slotId === 'autosave' ? 'Autosave' : slotId.replace('slot-', 'Manual Slot ');
    try {
      await this.storage.saveSlot(
        slotId,
        {
          id: slotId,
          label,
          savedAt: Date.now(),
          tick: this.snapshot?.tick ?? 0,
          calendarLabel: this.snapshot?.calendarLabel ?? 'Yr 1 · Thawmarch 1 · Spr',
          population: this.snapshot?.population ?? 7,
        },
        bytes
      );
      if (slotId !== 'autosave') {
        this.saveModal.setStatus(`Saved ${label}.`, 'ok');
      }
      if (this.saveModal.el.classList.contains('open')) {
        await this.saveModal.refresh();
      }
      const slots = await this.storage.listSlots();
      this.homeScreen.setSavedSlots(slots);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.saveModal.setStatus(`Save error: ${message}`, 'error');
      this.showToast(`Save failed: ${message}`);
    } finally {
      const resolver = this.pendingSaveResolvers.get(slotId);
      if (resolver) {
        this.pendingSaveResolvers.delete(slotId);
        resolver();
      }
    }
  }

  private applySnapshot(snap: UiSnapshot): void {
    const snapSeq = snap.speedSeq ?? 0;
    const effectiveSnap: UiSnapshot =
      snapSeq < this.localSpeedSeq
        ? {
            ...snap,
            paused: this.desiredPaused,
            speed: this.desiredPaused ? 0 : this.desiredSpeed,
          }
        : snap;
    if (snapSeq >= this.localSpeedSeq) {
      this.desiredPaused = snap.paused;
      if (!snap.paused && snap.speed !== 0) {
        this.desiredSpeed = snap.speed;
      }
    }

    this.snapshot = effectiveSnap;
    this.activeZ = effectiveSnap.activeZ;
    this.surfaceZ = effectiveSnap.surfaceZ;
    this.topBar.update(effectiveSnap);
    this.zSlider.update(
      effectiveSnap.activeZ,
      effectiveSnap.surfaceZ,
      effectiveSnap.minZ,
      effectiveSnap.maxZ
    );

    const isInspectOpen = this.inspectSheet.update(
      effectiveSnap.inspected,
      effectiveSnap.surfaceZ
    );
    this.root.classList.toggle('inspect-open', isInspectOpen);

    this.laborModal.update(effectiveSnap);
    this.stockpileModal.update(effectiveSnap);
    this.workshopModal.update(effectiveSnap);
    this.zoneModal.update(effectiveSnap);
    this.militaryModal.update(effectiveSnap);
    this.tradeModal.update(effectiveSnap);
    this.societyModal.update(effectiveSnap);
    if (!this.homeScreen.isOpen()) {
      this.autoPauseModal.update(effectiveSnap.autoPauseModal);
    }

    if (
      this.pendingOpenCustomStockpile &&
      effectiveSnap.stockpiles &&
      effectiveSnap.stockpiles.length > 0
    ) {
      this.pendingOpenCustomStockpile = false;
      const targetId =
        effectiveSnap.selectedStockpile?.id ??
        effectiveSnap.stockpiles[effectiveSnap.stockpiles.length - 1].id;
      this.stockpileModal.show(targetId, effectiveSnap);
    }

    if (effectiveSnap.alerts.length > 0 && effectiveSnap.alerts[0].id !== this.lastAlertId) {
      const latest = effectiveSnap.alerts[0];
      this.lastAlertId = latest.id;
      this.showToast(latest.text);
      if (!this.homeScreen.isOpen()) {
        if (/raid|attack|ambush|combat|wound|ashfang|siege/i.test(latest.text)) {
          void this.audio.play('combat');
        } else if (/caravan|merchant|trade/i.test(latest.text)) {
          void this.audio.play('trade');
        } else if (latest.severity === 'warn' || latest.severity === 'critical') {
          void this.audio.play('alert');
        }
      }
    }
  }

  private showToast(text: string): void {
    const pill = document.createElement('div');
    pill.className = 'toast-pill';
    pill.textContent = text;
    this.toastStack.prepend(pill);
    while (this.toastStack.children.length > 2) {
      this.toastStack.lastElementChild?.remove();
    }
    window.setTimeout(() => {
      pill.remove();
    }, 3600);
  }

  dispose(): void {
    if (this.autosaveTimer !== null) {
      window.clearInterval(this.autosaveTimer);
      this.autosaveTimer = null;
    }
    if (this.toolHintTimer !== null) {
      window.clearTimeout(this.toolHintTimer);
      this.toolHintTimer = null;
    }
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.homeScreen.dispose();
    this.gesture?.dispose();
    this.worker.terminate();
    this.renderer.dispose();
    this.audio.dispose();
  }
}
