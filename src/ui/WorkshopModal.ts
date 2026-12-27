import {
  CROP_IDS,
  CROP_META,
  type CropId,
  WORKSHOP_RECIPES,
} from '../shared/constants';
import type {
  KitchenPermission,
  StandingOrderRule,
  UiSnapshot,
  WorkshopSummary,
} from '../shared/types';

export type WorkshopModalTab = 'workshops' | 'standing' | 'kitchen';

export interface WorkshopModalCallbacks {
  onOrderAction: (payload: {
    workshopId: number;
    recipeId: string;
    action: 'add' | 'toggle_repeat' | 'toggle_suspend' | 'move_up' | 'move_down' | 'remove';
    orderId?: number;
  }) => void;
  onSetStandingOrder: (payload: {
    ruleId: string;
    enabled?: boolean;
    targetStock?: number;
    threshold?: number;
  }) => void;
  onSetKitchenPermission: (payload: {
    cropId: CropId;
    brewEnabled?: boolean;
    cookEnabled?: boolean;
  }) => void;
  onDeconstructWorkshop?: (workshopId: number, x: number, y: number, z: number) => void;
}

export class WorkshopModal {
  readonly el = document.createElement('section');
  private callbacks: WorkshopModalCallbacks;
  private tabWorkshopsBtn = document.createElement('button');
  private tabStandingBtn = document.createElement('button');
  private tabKitchenBtn = document.createElement('button');
  private closeBtn = document.createElement('button');
  private bodyEl = document.createElement('div');

  private activeTab: WorkshopModalTab = 'workshops';
  private focusWorkshopId: number | null = null;
  private open = false;
  private lastSnapshot: UiSnapshot | null = null;

  constructor(callbacks: WorkshopModalCallbacks) {
    this.callbacks = callbacks;
    this.el.className = 'labor-modal workshop-modal';
    this.el.setAttribute('data-testid', 'workshop-modal');
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', 'Workshops & Production');

    const header = document.createElement('div');
    header.className = 'labor-header';

    const title = document.createElement('strong');
    title.className = 'labor-title';
    title.textContent = 'Workshops & Production';

    this.closeBtn.textContent = '✕ Close';
    this.closeBtn.setAttribute('data-testid', 'workshop-close-btn');
    this.closeBtn.addEventListener('click', () => this.hide());

    header.append(title, this.closeBtn);

    const tabs = document.createElement('div');
    tabs.className = 'modal-tabs';

    this.tabWorkshopsBtn.textContent = 'Workshops';
    this.tabWorkshopsBtn.className = 'subtool-pill active';
    this.tabWorkshopsBtn.setAttribute('data-testid', 'workshop-tab-workshops');
    this.tabWorkshopsBtn.addEventListener('click', () => this.setTab('workshops'));

    this.tabStandingBtn.textContent = 'Standing Orders';
    this.tabStandingBtn.className = 'subtool-pill';
    this.tabStandingBtn.setAttribute('data-testid', 'workshop-standing-tab');
    this.tabStandingBtn.addEventListener('click', () => this.setTab('standing'));

    this.tabKitchenBtn.textContent = 'Kitchen Perms';
    this.tabKitchenBtn.className = 'subtool-pill';
    this.tabKitchenBtn.setAttribute('data-testid', 'workshop-kitchen-tab');
    this.tabKitchenBtn.addEventListener('click', () => this.setTab('kitchen'));

    tabs.append(this.tabWorkshopsBtn, this.tabStandingBtn, this.tabKitchenBtn);

    this.bodyEl.className = 'stockpile-body';
    this.el.append(header, tabs, this.bodyEl);
  }

  show(
    snap: UiSnapshot | null,
    tab: WorkshopModalTab = 'workshops',
    focusWorkshopId?: number
  ): void {
    this.activeTab = tab;
    this.focusWorkshopId = focusWorkshopId ?? null;
    this.open = true;
    this.el.classList.add('open');
    this.syncTabButtons();
    if (snap) {
      this.lastSnapshot = snap;
    }
    this.render();
  }

  hide(): void {
    this.open = false;
    this.el.classList.remove('open');
  }

  update(snap: UiSnapshot): void {
    this.lastSnapshot = snap;
    if (!this.open) return;
    this.render();
  }

  private setTab(tab: WorkshopModalTab): void {
    this.activeTab = tab;
    this.syncTabButtons();
    this.render();
  }

  private syncTabButtons(): void {
    this.tabWorkshopsBtn.classList.toggle('active', this.activeTab === 'workshops');
    this.tabStandingBtn.classList.toggle('active', this.activeTab === 'standing');
    this.tabKitchenBtn.classList.toggle('active', this.activeTab === 'kitchen');
  }

  private render(): void {
    this.bodyEl.innerHTML = '';
    if (this.activeTab === 'workshops') {
      this.renderWorkshops();
    } else if (this.activeTab === 'standing') {
      this.renderStandingOrders();
    } else {
      this.renderKitchenPermissions();
    }
  }

  private renderWorkshops(): void {
    const list = document.createElement('div');
    list.className = 'save-slot-list';
    list.setAttribute('data-testid', 'workshop-list');

    const workshops: WorkshopSummary[] = this.lastSnapshot?.workshops ?? [];
    if (workshops.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'docs-card';
      empty.textContent =
        'No workshops built yet. Select Build → Workshop and tap/drag on a floor tile.';
      list.appendChild(empty);
      this.bodyEl.appendChild(list);
      return;
    }

    const ordered = [...workshops].sort((a, b) => {
      if (this.focusWorkshopId !== null) {
        if (a.id === this.focusWorkshopId) return -1;
        if (b.id === this.focusWorkshopId) return 1;
      }
      return a.id - b.id;
    });

    for (const ws of ordered) {
      const card = document.createElement('div');
      card.className = 'docs-card workshop-card';
      if (this.focusWorkshopId === ws.id) {
        card.classList.add('workshop-card-focused');
      }
      card.setAttribute('data-testid', `workshop-card-${ws.id}`);

      const head = document.createElement('div');
      head.className = 'stockpile-stepper-row';

      const titleWrap = document.createElement('div');
      const title = document.createElement('strong');
      title.textContent = `${ws.label} (#${ws.id})`;
      const loc = document.createElement('div');
      loc.className = 'inspect-meta';
      const clutterText =
        ws.clutterCount > 0
          ? `Clutter: ${ws.clutterCount} (${Math.round(ws.clutterPenalty * 100)}% slower)`
          : 'Clutter: Clear';
      loc.textContent = `(${ws.x}, ${ws.y}, Z ${ws.z}) · ${clutterText}`;
      titleWrap.append(title, loc);

      const deconstructBtn = document.createElement('button');
      deconstructBtn.className = 'btn-muted';
      deconstructBtn.textContent = '🗑 Remove';
      deconstructBtn.setAttribute('data-testid', `workshop-remove-${ws.id}`);
      deconstructBtn.addEventListener('click', () => {
        this.callbacks.onDeconstructWorkshop?.(ws.id, ws.x, ws.y, ws.z);
      });

      head.append(titleWrap, deconstructBtn);
      card.appendChild(head);

      // Active orders queue
      const queueWrap = document.createElement('div');
      queueWrap.className = 'workshop-queue';
      if (ws.orders.length === 0) {
        const noOrders = document.createElement('div');
        noOrders.className = 'inspect-meta';
        noOrders.textContent = 'Queue empty — tap a recipe below to add an order.';
        queueWrap.appendChild(noOrders);
      } else {
        for (const order of ws.orders) {
          const row = document.createElement('div');
          row.className = 'workshop-order-row';
          row.setAttribute('data-testid', `workshop-order-${order.id}`);

          const info = document.createElement('div');
          info.className = 'workshop-order-info';
          const status = order.suspend
            ? 'Paused'
            : order.missingMaterial
              ? `Need ${order.missingMaterial}`
              : `${Math.round(order.progressPct)}%`;
          info.innerHTML = `<strong>${order.label}</strong> <span class="inspect-meta">${order.repeat ? '↻ Repeat · ' : ''}${status}</span>`;

          const btns = document.createElement('div');
          btns.className = 'save-slot-actions';

          const repBtn = document.createElement('button');
          repBtn.textContent = order.repeat ? '↻ On' : '↻';
          repBtn.className = order.repeat ? 'btn-accent' : '';
          repBtn.setAttribute('aria-label', 'Toggle Repeat');
          repBtn.addEventListener('click', () =>
            this.callbacks.onOrderAction({
              workshopId: ws.id,
              recipeId: order.recipeId,
              action: 'toggle_repeat',
              orderId: order.id,
            })
          );

          const suspBtn = document.createElement('button');
          suspBtn.textContent = order.suspend ? '▶' : '⏸';
          suspBtn.setAttribute('aria-label', order.suspend ? 'Resume Order' : 'Suspend Order');
          suspBtn.addEventListener('click', () =>
            this.callbacks.onOrderAction({
              workshopId: ws.id,
              recipeId: order.recipeId,
              action: 'toggle_suspend',
              orderId: order.id,
            })
          );

          const upBtn = document.createElement('button');
          upBtn.textContent = '▲';
          upBtn.setAttribute('aria-label', 'Move Order Up');
          upBtn.addEventListener('click', () =>
            this.callbacks.onOrderAction({
              workshopId: ws.id,
              recipeId: order.recipeId,
              action: 'move_up',
              orderId: order.id,
            })
          );

          const downBtn = document.createElement('button');
          downBtn.textContent = '▼';
          downBtn.setAttribute('aria-label', 'Move Order Down');
          downBtn.addEventListener('click', () =>
            this.callbacks.onOrderAction({
              workshopId: ws.id,
              recipeId: order.recipeId,
              action: 'move_down',
              orderId: order.id,
            })
          );

          const delBtn = document.createElement('button');
          delBtn.textContent = '✕';
          delBtn.className = 'btn-muted';
          delBtn.setAttribute('aria-label', 'Remove Order');
          delBtn.addEventListener('click', () =>
            this.callbacks.onOrderAction({
              workshopId: ws.id,
              recipeId: order.recipeId,
              action: 'remove',
              orderId: order.id,
            })
          );

          btns.append(repBtn, suspBtn, upBtn, downBtn, delBtn);
          row.append(info, btns);
          queueWrap.appendChild(row);
        }
      }
      card.appendChild(queueWrap);

      // Recipes for this workshop
      const recipes = WORKSHOP_RECIPES.filter((r) => r.workshopKind === ws.kind);
      const recipeGrid = document.createElement('div');
      recipeGrid.className = 'stockpile-chip-row';
      for (const recipe of recipes) {
        const btn = document.createElement('button');
        btn.className = 'subtool-pill';
        btn.textContent = `+ ${recipe.label}`;
        btn.setAttribute('data-testid', `workshop-order-add-${recipe.id}`);
        btn.title = recipe.inputs.map((i) => `${i.count}× ${i.label}`).join(' + ');
        btn.addEventListener('click', () => {
          this.callbacks.onOrderAction({
            workshopId: ws.id,
            recipeId: recipe.id,
            action: 'add',
          });
        });
        recipeGrid.appendChild(btn);
      }
      card.appendChild(recipeGrid);
      list.appendChild(card);
    }

    this.bodyEl.appendChild(list);
  }

  private renderStandingOrders(): void {
    const rules: StandingOrderRule[] = this.lastSnapshot?.standingOrders ?? [];
    const list = document.createElement('div');
    list.className = 'save-slot-list';

    if (rules.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'docs-card';
      empty.textContent = 'Standing Orders will populate once the simulation initializes.';
      list.appendChild(empty);
      this.bodyEl.appendChild(list);
      return;
    }

    for (const rule of rules) {
      const card = document.createElement('div');
      card.className = 'docs-card';
      card.setAttribute('data-testid', `standing-rule-${rule.id}`);

      const row = document.createElement('div');
      row.className = 'stockpile-stepper-row';

      const info = document.createElement('div');
      info.innerHTML = `<strong>${rule.label}</strong><div class="inspect-meta">Maintain ${rule.targetStock} (trigger &lt; ${rule.threshold})</div>`;

      const toggleBtn = document.createElement('button');
      toggleBtn.className = rule.enabled ? 'btn-confirm' : 'btn-muted';
      toggleBtn.textContent = rule.enabled ? 'Auto: ON' : 'Auto: OFF';
      toggleBtn.setAttribute('data-testid', `standing-toggle-${rule.id}`);
      toggleBtn.addEventListener('click', () => {
        this.callbacks.onSetStandingOrder({
          ruleId: rule.id,
          enabled: !rule.enabled,
        });
      });

      row.append(info, toggleBtn);

      const steppers = document.createElement('div');
      steppers.className = 'save-slot-actions';

      const minusBtn = document.createElement('button');
      minusBtn.textContent = 'Target -5';
      minusBtn.addEventListener('click', () => {
        const next = Math.max(5, rule.targetStock - 5);
        this.callbacks.onSetStandingOrder({
          ruleId: rule.id,
          targetStock: next,
          threshold: Math.max(1, Math.floor(next * 0.5)),
        });
      });

      const plusBtn = document.createElement('button');
      plusBtn.textContent = 'Target +5';
      plusBtn.addEventListener('click', () => {
        const next = Math.min(200, rule.targetStock + 5);
        this.callbacks.onSetStandingOrder({
          ruleId: rule.id,
          targetStock: next,
          threshold: Math.max(1, Math.floor(next * 0.5)),
        });
      });

      steppers.append(minusBtn, plusBtn);
      card.append(row, steppers);
      list.appendChild(card);
    }

    this.bodyEl.appendChild(list);
  }

  private renderKitchenPermissions(): void {
    const perms = this.lastSnapshot?.kitchenPermissions ?? [];
    const permMap = new Map<CropId, KitchenPermission>();
    for (const p of perms) {
      permMap.set(p.cropId, p);
    }

    const list = document.createElement('div');
    list.className = 'save-slot-list';

    for (const cropId of CROP_IDS) {
      const meta = CROP_META[cropId];
      const perm = permMap.get(cropId) ?? {
        cropId,
        brewEnabled: meta.brewable,
        cookEnabled: meta.cookableDefault,
      };

      const card = document.createElement('div');
      card.className = 'docs-card stockpile-stepper-row';
      card.setAttribute('data-testid', `kitchen-perm-${cropId}`);

      const info = document.createElement('div');
      info.innerHTML = `<strong>${meta.label}</strong><div class="inspect-meta">${meta.light} · ${meta.seasons.join('/')}</div>`;

      const btns = document.createElement('div');
      btns.className = 'save-slot-actions';

      const brewBtn = document.createElement('button');
      brewBtn.className = perm.brewEnabled ? 'btn-accent' : '';
      brewBtn.textContent = perm.brewEnabled ? '🍺 Brew: ON' : '🍺 Brew: OFF';
      brewBtn.disabled = !meta.brewable;
      brewBtn.addEventListener('click', () => {
        this.callbacks.onSetKitchenPermission({
          cropId,
          brewEnabled: !perm.brewEnabled,
        });
      });

      const cookBtn = document.createElement('button');
      cookBtn.className = perm.cookEnabled ? 'btn-confirm' : '';
      cookBtn.textContent = perm.cookEnabled ? '🍲 Cook: ON' : '🍲 Cook: OFF';
      cookBtn.addEventListener('click', () => {
        this.callbacks.onSetKitchenPermission({
          cropId,
          cookEnabled: !perm.cookEnabled,
        });
      });

      btns.append(brewBtn, cookBtn);
      card.append(info, btns);
      list.appendChild(card);
    }

    this.bodyEl.appendChild(list);
  }
}
