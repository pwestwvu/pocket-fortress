import { FactionId } from '../shared/constants';
import type { TradeOfferItem, TradeStateSummary, UiSnapshot } from '../shared/types';

export type TradePaneTab = 'caravan' | 'fortress';

export interface TradeModalCallbacks {
  onStageGoods: (offerItemIds: number[]) => void;
  onUnstageGoods: (offerItemIds: number[]) => void;
  onToggleRequest: (requestItemIds: number[]) => void;
  onProposeTrade: () => void;
  onGiveGift: () => void;
  onSeizeGoods: () => void;
  onDismissCaravan: () => void;
}

const MOOD_LABELS: Record<string, string> = {
  ecstatic: 'Ecstatic',
  pleased: 'Pleased',
  willing: 'Willing',
  impatient: 'Impatient',
  departed: 'Departed',
};

export class TradeModal {
  readonly el = document.createElement('section');
  private callbacks: TradeModalCallbacks;
  private closeBtn = document.createElement('button');
  private bodyEl = document.createElement('div');
  private activePane: TradePaneTab = 'caravan';
  private seizeConfirmUntil = 0;
  private open = false;
  private lastSnapshot: UiSnapshot | null = null;

  constructor(callbacks: TradeModalCallbacks) {
    this.callbacks = callbacks;
    this.el.className = 'labor-modal trade-modal';
    this.el.setAttribute('data-testid', 'trade-modal');
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', 'Trade Post Barter');

    const header = document.createElement('div');
    header.className = 'labor-header';

    const title = document.createElement('strong');
    title.className = 'labor-title';
    title.textContent = '⚖ Trade Post & Caravan Barter';

    this.closeBtn.type = 'button';
    this.closeBtn.textContent = '✕ Close';
    this.closeBtn.setAttribute('data-testid', 'trade-close-btn');
    this.closeBtn.addEventListener('click', () => this.hide());

    header.append(title, this.closeBtn);

    this.bodyEl.className = 'stockpile-body trade-body';
    this.el.append(header, this.bodyEl);
  }

  show(snapshot: UiSnapshot | null): void {
    this.open = true;
    this.seizeConfirmUntil = 0;
    this.lastSnapshot = snapshot;
    this.el.classList.add('open');
    this.render();
  }

  hide(): void {
    this.open = false;
    this.seizeConfirmUntil = 0;
    this.el.classList.remove('open');
  }

  update(snapshot: UiSnapshot): void {
    this.lastSnapshot = snapshot;
    if (this.open) {
      this.render();
    }
  }

  private render(): void {
    this.bodyEl.innerHTML = '';
    const snap = this.lastSnapshot;
    const trade: TradeStateSummary | undefined = snap?.trade;

    if (!trade || !trade.hasTradePost) {
      const empty = document.createElement('div');
      empty.className = 'docs-card';
      empty.innerHTML = `
        <h3>No Trade Post Built</h3>
        <div>Place a 5×5 <strong>Trade Post</strong> in <strong>Build → Trade Post</strong> with a clear 3×3 wagon approach to host seasonal caravans.</div>
      `;
      this.bodyEl.appendChild(empty);
      return;
    }

    const caravan = trade.activeCaravan;
    if (!caravan) {
      const waitCard = document.createElement('div');
      waitCard.className = 'docs-card';
      const pathText = trade.wagonPathClear
        ? 'Wagon approach (3×3) is clear.'
        : 'Wagon approach blocked — clear a 3×3 path to the map edge for Sunreach & Craghold wagons (Boughkin pack beasts need 1 tile).';
      waitCard.innerHTML = `
        <h3>Awaiting Seasonal Caravan</h3>
        <div>${pathText}</div>
        <div>• <strong>Spring:</strong> Boughkin Conclave (pack beasts; refuses wood, bone, leather &amp; charcoal)</div>
        <div>• <strong>Summer:</strong> Sunreach Freeholds (wagons)</div>
        <div>• <strong>Autumn:</strong> Craghold League (wagons)</div>
      `;
      this.bodyEl.appendChild(waitCard);
      return;
    }

    // 1. Caravan Header / Mood / Patience / Profit Ratio
    const banner = document.createElement('div');
    banner.className = 'docs-card trade-caravan-banner';

    const bannerTop = document.createElement('div');
    bannerTop.className = 'labor-header';
    const factionTitle = document.createElement('strong');
    factionTitle.textContent = `${caravan.factionName} · ${caravan.isPackBeast ? 'Pack Beasts' : 'Wagons'}`;
    const moodBadge = document.createElement('span');
    moodBadge.className = `trade-mood-badge mood-${caravan.mood}`;
    moodBadge.textContent = `Mood: ${MOOD_LABELS[caravan.mood] ?? caravan.mood}`;
    bannerTop.append(factionTitle, moodBadge);

    const meterWrap = document.createElement('div');
    meterWrap.className = 'trade-patience-wrap';
    const patiencePct = Math.max(0, Math.min(100, Math.round(caravan.patiencePct)));
    meterWrap.innerHTML = `
      <div class="trade-patience-label">
        <span>Merchant Patience: <strong>${patiencePct}%</strong></span>
        <span>Profit Ratio: <strong>${caravan.profitRatio.toFixed(2)}×</strong> (min ${caravan.minProfitRatio.toFixed(2)}×)</span>
      </div>
      <div class="trade-patience-track"><div class="trade-patience-fill" style="width:${patiencePct}%"></div></div>
    `;

    banner.append(bannerTop, meterWrap);
    this.bodyEl.appendChild(banner);

    // 2. Boughkin Conclave inline taboo warning
    const isBoughkin = caravan.factionId === FactionId.BOUGHKIN_CONCLAVE;
    const hasTabooStaged = caravan.goods.some(
      (g) => caravan.stagedOfferIds.includes(g.id) && g.tabooForBoughkin
    );
    if (isBoughkin) {
      const tabooBanner = document.createElement('div');
      tabooBanner.className = 'worldgen-crew-warnings trade-taboo-banner';
      tabooBanner.setAttribute('data-testid', 'trade-boughkin-warning');
      tabooBanner.textContent = hasTabooStaged
        ? '⚠ Boughkin Conclave Taboo: Remove wood, bone, leather, and charcoal from your offer — they will walk out if proposed!'
        : '🌿 Boughkin Conclave Taboo: Do not offer wood/logs, leather/hide, bone, or charcoal.';
      this.bodyEl.appendChild(tabooBanner);
    }

    // 3. Portrait Segmented Control (hidden in landscape/wide where both columns show side-by-side)
    const seg = document.createElement('div');
    seg.className = 'trade-segmented';
    seg.setAttribute('role', 'tablist');

    const caravanTabBtn = document.createElement('button');
    caravanTabBtn.type = 'button';
    caravanTabBtn.className = `subtool-pill ${this.activePane === 'caravan' ? 'active' : ''}`;
    caravanTabBtn.setAttribute('data-testid', 'trade-pane-caravan-btn');
    caravanTabBtn.textContent = `Caravan Goods (${caravan.goods.length})`;
    caravanTabBtn.addEventListener('click', () => {
      this.activePane = 'caravan';
      this.render();
    });

    const fortressTabBtn = document.createElement('button');
    fortressTabBtn.type = 'button';
    fortressTabBtn.className = `subtool-pill ${this.activePane === 'fortress' ? 'active' : ''}`;
    fortressTabBtn.setAttribute('data-testid', 'trade-pane-fortress-btn');
    fortressTabBtn.textContent = `Fortress Offer (${caravan.stagedOfferIds.length})`;
    fortressTabBtn.addEventListener('click', () => {
      this.activePane = 'fortress';
      this.render();
    });

    seg.append(caravanTabBtn, fortressTabBtn);
    this.bodyEl.appendChild(seg);

    // 4. Dual-pane columns (Caravan Goods | Fortress Offer)
    const cols = document.createElement('div');
    cols.className = 'trade-columns';

    const stagedSet = new Set(caravan.stagedOfferIds);
    const requestedSet = new Set(caravan.requestedIds);
    const caravanItems = caravan.goods.filter((g) => !stagedSet.has(g.id));
    const stagedItems = caravan.goods.filter((g) => stagedSet.has(g.id));

    const caravanPane = this.buildPane(
      'Caravan Goods',
      caravanItems,
      'caravan',
      requestedSet,
      caravan.appraisesExact
    );
    if (this.activePane !== 'caravan') caravanPane.classList.add('trade-pane-hidden-portrait');

    const fortressPane = this.buildPane(
      'Fortress Offer',
      stagedItems,
      'fortress',
      stagedSet,
      caravan.appraisesExact,
      caravan.offeredMk,
      caravan.stagedOfferIds.length
    );
    if (this.activePane !== 'fortress') fortressPane.classList.add('trade-pane-hidden-portrait');

    cols.append(caravanPane, fortressPane);
    this.bodyEl.appendChild(cols);

    // 5. Appraisal Totals & Action Footer
    const footer = document.createElement('div');
    footer.className = 'docs-card trade-footer';

    const totals = document.createElement('div');
    totals.className = 'trade-totals';
    const approx = caravan.appraisesExact ? '' : '~';
    totals.textContent = `Offered: ${approx}${caravan.offeredMk} mk · Requested: ${approx}${caravan.requestedMk} mk`;

    const actions = document.createElement('div');
    actions.className = 'save-slot-actions';

    const proposeBtn = document.createElement('button');
    proposeBtn.type = 'button';
    proposeBtn.className = 'btn-confirm';
    proposeBtn.textContent = '🤝 Propose Trade';
    proposeBtn.setAttribute('data-testid', 'trade-propose-btn');
    proposeBtn.addEventListener('click', () => this.callbacks.onProposeTrade());

    const giftBtn = document.createElement('button');
    giftBtn.type = 'button';
    giftBtn.className = 'btn-accent';
    giftBtn.textContent = '🎁 Give Gift';
    giftBtn.setAttribute('data-testid', 'trade-gift-btn');
    giftBtn.addEventListener('click', () => this.callbacks.onGiveGift());

    const dismissBtn = document.createElement('button');
    dismissBtn.type = 'button';
    dismissBtn.textContent = '👋 Dismiss';
    dismissBtn.setAttribute('data-testid', 'trade-dismiss-btn');
    dismissBtn.addEventListener('click', () => this.callbacks.onDismissCaravan());

    const seizeBtn = document.createElement('button');
    seizeBtn.type = 'button';
    seizeBtn.className = 'btn-danger';
    const confirmingSeize = Date.now() < this.seizeConfirmUntil;
    seizeBtn.textContent = confirmingSeize ? '⚠ Confirm Seize?' : '⚔ Seize Goods';
    seizeBtn.setAttribute('data-testid', 'trade-seize-btn');
    seizeBtn.addEventListener('click', () => {
      if (Date.now() < this.seizeConfirmUntil) {
        this.seizeConfirmUntil = 0;
        this.callbacks.onSeizeGoods();
      } else {
        this.seizeConfirmUntil = Date.now() + 4000;
        this.render();
      }
    });

    actions.append(proposeBtn, giftBtn, dismissBtn, seizeBtn);
    footer.append(totals, actions);
    this.bodyEl.appendChild(footer);
  }

  private buildPane(
    heading: string,
    items: TradeOfferItem[],
    kind: TradePaneTab,
    activeSet: Set<number>,
    appraisesExact: boolean,
    offeredMkFallback = 0,
    stagedCountFallback = 0
  ): HTMLElement {
    const pane = document.createElement('div');
    pane.className = 'docs-card trade-pane';

    const h3 = document.createElement('h3');
    h3.textContent = heading;
    pane.appendChild(h3);

    if (items.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'labor-summary';
      if (kind === 'fortress' && stagedCountFallback > 0) {
        empty.textContent = `${stagedCountFallback} fortress item(s) staged (${appraisesExact ? '' : '~'}${offeredMkFallback} mk).`;
      } else {
        empty.textContent =
          kind === 'caravan'
            ? 'No caravan goods available.'
            : 'No fortress goods staged yet. Haul items to the Trade Post to offer them.';
      }
      pane.appendChild(empty);
      return pane;
    }

    const list = document.createElement('div');
    list.className = 'trade-item-list';

    for (const item of items) {
      const row = document.createElement('div');
      row.className = 'trade-item-row';

      const info = document.createElement('div');
      info.className = 'trade-item-info';
      const qty = item.stackCount > 1 ? ` ×${item.stackCount}` : '';
      const taboo = item.tabooForBoughkin ? ' [Taboo]' : '';
      const approx = appraisesExact ? '' : '~';
      const title = document.createElement('strong');
      title.textContent = `${item.label}${qty}${taboo}`;
      const val = document.createElement('span');
      val.className = 'labor-summary';
      val.textContent = `${approx}${item.valueMk} mk`;
      info.append(title, val);

      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      const isSelected = activeSet.has(item.id);
      if (kind === 'caravan') {
        toggleBtn.className = isSelected ? 'btn-confirm' : '';
        toggleBtn.textContent = isSelected ? '✓ Requested' : 'Request';
        toggleBtn.addEventListener('click', () => {
          this.callbacks.onToggleRequest([item.id]);
        });
      } else {
        toggleBtn.className = 'btn-accent';
        toggleBtn.textContent = 'Unstage';
        toggleBtn.addEventListener('click', () => {
          this.callbacks.onUnstageGoods([item.id]);
        });
      }

      row.append(info, toggleBtn);
      list.appendChild(row);
    }

    pane.appendChild(list);
    return pane;
  }
}
