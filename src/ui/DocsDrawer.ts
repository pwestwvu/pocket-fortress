export type DocsTabId = 'guide' | 'settings' | 'credits';
export type GuideSectionId =
  | 'controls'
  | 'digging'
  | 'materials'
  | 'caverns'
  | 'labors'
  | 'farming'
  | 'military'
  | 'society'
  | 'tips';

export interface GuideSectionDef {
  id: GuideSectionId;
  testId: string;
  label: string;
  title: string;
  summary: string;
  bullets: readonly { heading: string; text: string }[];
}

export const GUIDE_SECTIONS: readonly GuideSectionDef[] = [
  {
    id: 'controls',
    testId: 'guide-sec-controls',
    label: 'Controls & Z-Levels',
    title: 'Touch Controls & Z-Level Navigation',
    summary:
      'Pocket Fortress is built for one-handed portrait and two-handed landscape play across a 72-slice mountain world.',
    bullets: [
      {
        heading: 'Camera Pan & Zoom',
        text: 'In Look mode, drag with 1 finger to pan smoothly. Pinch with 2 fingers (or scroll on desktop) to zoom between 0.5× and 4×.',
      },
      {
        heading: 'Tap & Long-Press',
        text: 'Tap any tile or Cragkin settler to open the Inspect Sheet. Press and hold for 450 ms to open the radial tile context menu.',
      },
      {
        heading: 'Z-Rail (Bedrock to Sky)',
        text: 'Use the ▲ / ▼ buttons or drag the vertical Z-slider on the right edge to step through all 72 depth slices (z = 0..71). Tap ⌂Z0 to snap back to the surface.',
      },
      {
        heading: 'Magnifier Loupe & Confirm Bar',
        text: 'When dragging a designation box in Dig, Build, Zone, or Stockpile mode, a 3× Magnifier Loupe previews exact tiles under your thumb before you tap Apply.',
      },
    ],
  },
  {
    id: 'digging',
    testId: 'guide-sec-digging',
    label: 'Digging & Stockpiles',
    title: 'Carving Halls & Organizing Stockpiles',
    summary:
      'Shape your mountain hold with designations, connect depth slices with stairs and ramps, and keep supplies flowing.',
    bullets: [
      {
        heading: 'Dig Sub-Tools & Priority (P1–P7)',
        text: 'Select Dig from the bottom toolbar to Mine stone, Channel downward, carve Ramps or Stairs (▲ / ▼ / ↕), Chop timber, or Gather wild shrubs. Tap P4 to cycle priority from P1 (urgent) to P7.',
      },
      {
        heading: 'Moving Between Slices',
        text: 'To descend underground, place a Down Stair (▼) or Up/Down Stair (↕) on the surface and an Up/Down Stair on the slice directly below.',
      },
      {
        heading: 'Stockpiles & Hauling',
        text: 'Paint Food, Wood, Stone, Ore, Goods, or Refuse stockpiles near your workshops. Tap any stockpile and press Edit Stockpile to filter categories, item quality, or workshop links.',
      },
      {
        heading: 'Zones & Room Quality',
        text: 'Designate Bedrooms, Dormitories, Dining Halls, Barracks, Infirmaries, Safe Zones, and Farm Plots in Zone mode. Avoid overlapping zones to keep full room quality.',
      },
    ],
  },
  {
    id: 'materials',
    testId: 'guide-sec-materials',
    label: 'Ores & Woods',
    title: 'Ores, Stone Strata, Flux & Biome Woods',
    summary:
      'Deeper mountain slices hold richer stone strata, flux minerals, metal ores, and rare gems, while surface biomes yield specialized timber.',
    bullets: [
      {
        heading: 'Stone Strata & Flux Minerals',
        text: 'Digging through topsoil reveals sedimentary layers (Chalkstone, Limestone, Dolostone, Red Sandstone), metamorphic bands (Marble, Serpentine Stone), and deep intrusive/extrusive rock (Red Granite, Pumice Tuff). Calcite Spar, Chalkstone, Limestone, Dolostone, and Marble act as flux for high-tier smelting.',
      },
      {
        heading: 'Metal Ores & Rare Veins',
        text: 'Smelt Verdigris Ore and Malachite into Copper, Tinstone into Tin (for Bronze), Rustspire and Redhematite into Iron/Steel, Glimmervein and Leadglance into Silver/Lead, Sunflake into Gold, Zincspar and Nickelspar into alloys, and deep Starvein Ore into masterwork arms.',
      },
      {
        heading: 'Gems & Fuels',
        text: 'Seam clusters drop Ruby, Emerald, Sky Sapphire, Amber, Onyx, and Diamond for Artisan encrusting, while Blackcoal and Peat seams fuel your Bloomery Smithy.',
      },
      {
        heading: 'Biome Trees & Timber',
        text: 'Fell Valley Oak, Highland Pine, Silver Birch, Stoneheart Cedar, Bog Willow, Ashwood, Deep Ironwood, and Glacier Spruce. Denser woods like Deep Ironwood and Stoneheart Cedar produce sturdier furniture and higher trade value.',
      },
    ],
  },
  {
    id: 'caverns',
    testId: 'guide-sec-caverns',
    label: 'Caverns & Deep World',
    title: 'Subterranean Caverns & Deep World',
    summary:
      'Descend beneath the mountain hold through 72 depth slices to discover two ancient cavern biomes, bioluminescent flora, and perilous deep ecology.',
    bullets: [
      {
        heading: 'Upper Fungal Cavern (z = 26–34)',
        text: 'Lush subterranean halls carpeted in Gloom-Moss, Lantern-Cap, and Spore-Stalk fungi, dotted with shimmering Cavern Pools and Glow-Crystal clusters.',
      },
      {
        heading: 'Deep Echo Cavern (z = 8–16)',
        text: 'Vast obsidian-flecked vaults rich in Starvein Ore and rare gems, bathed in cold deep-earth echoes.',
      },
      {
        heading: 'Cavern Breach & Auto-Pause',
        text: 'Piercing into an undiscovered cavern triggers a Cavern Breached alert and auto-pauses the simulation so you can seal or fortify the entry.',
      },
      {
        heading: 'Deep Ecology',
        text: 'Upper Fungal caverns harbor Blind Cave-Crawlers, Spore-Bats, and Silkmoths, while Deep Echo vaults conceal aggressive Stone-Stalkers and Deepscale Wyrms.',
      },
    ],
  },
  {
    id: 'labors',
    testId: 'guide-sec-labors',
    label: 'Labors & Workshops',
    title: 'Settler Labors, Workshops & Moods',
    summary:
      'Assign specialists, craft tools and furniture, brew drinks, and satisfy your Cragkin colony needs.',
    bullets: [
      {
        heading: 'Auto-Labor & Manual Overrides',
        text: 'Open Orders → Labors to view the Settler × Labor grid. Auto-Assign balances tasks automatically, or tap any cell to Lock On (✓) or Lock Off (✕) specific duties.',
      },
      {
        heading: 'Workshops & Standing Orders',
        text: 'Build Woodwright, Stonecutter, Artisan, Still, Kitchen, Butcher’s Block, Tannery, and Smithy stations in Build mode. Queue one-off recipes or automate targets under Standing Orders.',
      },
      {
        heading: 'Needs & Stress',
        text: 'Cragkin settlers need potable drink (brewed at the Still), prepared meals, and bunks. Unmet needs raise stress, while fine meals, bedrooms, and relics lift morale.',
      },
      {
        heading: 'Inspired Craft & Relics',
        text: 'Occasionally a skilled settler enters an inspired crafting mood and claims a workshop. Supply their requested materials to forge a named Fortress Relic.',
      },
    ],
  },
  {
    id: 'farming',
    testId: 'guide-sec-farming',
    label: 'Farming & Needs',
    title: 'Crops, Workshops & Colony Needs',
    summary:
      'Keep casks full and pantries stocked year-round by matching underground and surface crops to the four mountain seasons.',
    bullets: [
      {
        heading: 'Subterranean & Surface Crops',
        text: 'Paint Farm Plots on soil tiles in Zone mode, then tap the plot to pick seasonal crops. Subterranean fungi grow sheltered underground, while surface grains and tubers thrive outdoors in Spring, Summer, and Autumn.',
      },
      {
        heading: 'Seed Lifecycle',
        text: 'Eating raw harvests or brewing them at the Still returns seeds to your stockpiles. Cooking crops at the Kitchen creates high-morale meals but consumes the seeds—keep Kitchen permissions balanced!',
      },
      {
        heading: 'Drink, Meals & Sleep',
        text: 'Always keep a Still stocked with brewable crops and empty Casks so settlers never go thirsty. Pair a Dining Hall with tables/chairs and individual Bedrooms to boost daily thoughts.',
      },
      {
        heading: 'Craft Quality & Skill Growth',
        text: 'Specialists gain experience with each completed order, climbing 16 ranks up to Legendary and rolling higher item quality from Plain to Mastercraft.',
      },
    ],
  },
  {
    id: 'military',
    testId: 'guide-sec-military',
    label: 'Military & Trade',
    title: 'Defense, Squads, Wounds & Caravans',
    summary:
      'Protect your hold against predators and Ashfang Horde raiders, heal wounded settlers, and barter with seasonal caravans.',
    bullets: [
      {
        heading: 'Squads & Uniforms',
        text: 'Open Military → Squads to form up to 4 squads, assign settlers, choose Uniform & Metal Tier (Copper through Steel), and set Train, Station, Patrol, or Attack orders.',
      },
      {
        heading: 'Safe Zone Recall & Traps',
        text: 'Tap Recall (or Alert: Safe Zone) to pull civilians into designated Safe Zones during raids. Place Cage, Spike, and Stonefall traps along choke points in Build mode.',
      },
      {
        heading: 'Wounds & Infirmary Care',
        text: 'Combat tracks 8 body zones and blood volume. Build an Infirmary with Infirmary Tables, splints, thread, and cloth so medics can diagnose, suture, splint, and bandage.',
      },
      {
        heading: 'Trade Post & Caravans',
        text: 'Build a 5×5 Trade Post with a clear 3×3 wagon approach. Seasonal caravans arrive from the Boughkin Conclave (Spring—avoid wood, bone, leather, or charcoal!), Sunreach Freeholds (Summer), and Craghold League (Autumn).',
      },
    ],
  },
  {
    id: 'tips',
    testId: 'guide-sec-tips',
    label: 'Touch & Survival',
    title: 'iPhone Touch Gestures & Survival Tips',
    summary:
      'Master quick iPhone gestures, avoid early colony bottlenecks, and back up your fortress safely.',
    bullets: [
      {
        heading: 'iPhone 15+ & Landscape Ergonomics',
        text: 'Rotate to landscape for a side-by-side command rail and right-side Inspect Panel. Tap ▼ +2 on the left rail to scroll extra modes without leaving the map.',
      },
      {
        heading: 'First-Year Survival Checklist',
        text: 'Carve an entrance hall into soil, link an Up/Down Stair, build a Woodwright and Still, designate Food & Wood stockpiles, and plant your first seasonal Farm Plot.',
      },
      {
        heading: 'Audio & Alerts',
        text: 'Tap the Alerts bell in the top bar to jump straight to raids, caravans, or inspired moods. Toggle audio anytime from the top bar or Settings.',
      },
      {
        heading: 'Portable .pfsave Backups',
        text: 'Safari and Home Screen PWA storage are isolated on iOS. Use Saves → Export .pfsave to download a timestamped backup you can import anywhere.',
      },
    ],
  },
  {
    id: 'society',
    testId: 'guide-sec-society',
    label: 'Society & Politics',
    title: 'Society, Visitors, Offices & Justice',
    summary:
      'Manage your colony’s living social web, welcome allied visitors, seat civic offices, and adjudicate petitions and justice.',
    bullets: [
      {
        heading: 'Personalities, Bonds & Shades',
        text: 'Each settler has 3 traits that shape social bonds, rivalries, and grief. Bury fallen settlers in a Tomb or engrave a Memorial Slab to lay Restless Shades to rest.',
      },
      {
        heading: 'Taverns, Temples & Guildhalls',
        text: 'Designate community zones in Zone mode and toggle Open to Visitors in Manage Zones to attract bards, pilgrims, and scholars who may petition to stay as autonomous residents.',
      },
      {
        heading: 'Offices, Nobles & Mandates',
        text: 'Open Orders → Society to appoint a Trade Broker, Bookkeeper, or Captain of the Guard. At Pop ≥ 20, settlers elect a Mayor; meet their room demands and fulfill mandates.',
      },
      {
        heading: 'Petitions & Player-Chosen Justice',
        text: 'Approve, Defer, or Reject petitions and sentence reported crimes with a Reprimand, Fine, or Stockade (requires a Guardroom with an installed Stockade Cage).',
      },
    ],
  },
];

export interface DocsDrawerCallbacks {
  onToggleLoupe?: (enabled: boolean) => void;
  onToggleMute?: () => boolean;
  onOpenSaves?: () => void;
  onOpenWorldGen?: () => void;
}

export class DocsDrawer {
  readonly el = document.createElement('section');
  private closeBtn = document.createElement('button');
  private footerCloseBtn = document.createElement('button');
  private tabButtons = new Map<DocsTabId, HTMLButtonElement>();
  private tabPanels = new Map<DocsTabId, HTMLElement>();
  private guideSectionButtons = new Map<GuideSectionId, HTMLButtonElement>();
  private guideContentEl = document.createElement('div');
  private loupeBtn = document.createElement('button');
  private muteBtn = document.createElement('button');

  private loupeEnabled = true;

  constructor(callbacks: DocsDrawerCallbacks = {}) {
    this.el.className = 'docs-drawer';
    this.el.setAttribute('data-testid', 'docs-drawer');
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', 'Guide, Settings & Credits');

    const header = document.createElement('div');
    header.className = 'inspect-header';

    const title = document.createElement('div');
    title.className = 'inspect-title';
    title.textContent = 'Pocket Fortress — Guide & Menu';

    this.closeBtn.type = 'button';
    this.closeBtn.textContent = '✕ Close';
    this.closeBtn.setAttribute('data-testid', 'docs-close-btn');
    this.closeBtn.addEventListener('click', () => this.hide());

    header.append(title, this.closeBtn);

    const tabList = document.createElement('div');
    tabList.className = 'docs-tabs';
    tabList.setAttribute('role', 'tablist');
    tabList.setAttribute('aria-label', 'Menu Sections');

    const tabs: Array<{ id: DocsTabId; testId: string; label: string }> = [
      { id: 'guide', testId: 'docs-tab-guide', label: '🧭 How to Play' },
      { id: 'settings', testId: 'docs-tab-settings', label: '⚙ Settings & Saves' },
      { id: 'credits', testId: 'docs-tab-credits', label: '📜 Credits' },
    ];

    for (const t of tabs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'docs-tab';
      btn.id = `docs-tab-${t.id}`;
      btn.setAttribute('role', 'tab');
      btn.setAttribute('data-testid', t.testId);
      btn.setAttribute('aria-selected', 'false');
      btn.textContent = t.label;
      btn.addEventListener('click', () => this.setTab(t.id));
      this.tabButtons.set(t.id, btn);
      tabList.appendChild(btn);
    }

    // Panel 1: How to Play
    const guidePanel = document.createElement('div');
    guidePanel.className = 'docs-tabpanel';
    guidePanel.setAttribute('role', 'tabpanel');
    guidePanel.setAttribute('aria-labelledby', 'docs-tab-guide');
    guidePanel.setAttribute('data-testid', 'docs-panel-guide');

    const subTabList = document.createElement('div');
    subTabList.className = 'guide-subtabs';
    subTabList.setAttribute('role', 'tablist');
    subTabList.setAttribute('aria-label', 'How to Play Topics');

    for (const sec of GUIDE_SECTIONS) {
      const sBtn = document.createElement('button');
      sBtn.type = 'button';
      sBtn.className = 'guide-subtab';
      sBtn.setAttribute('role', 'tab');
      sBtn.setAttribute('data-testid', sec.testId);
      sBtn.setAttribute('aria-selected', 'false');
      sBtn.textContent = sec.label;
      sBtn.addEventListener('click', () => this.setGuideSection(sec.id));
      this.guideSectionButtons.set(sec.id, sBtn);
      subTabList.appendChild(sBtn);
    }

    this.guideContentEl.className = 'guide-content';
    guidePanel.append(subTabList, this.guideContentEl);
    this.tabPanels.set('guide', guidePanel);

    // Panel 2: Settings & Saves
    const settingsPanel = document.createElement('div');
    settingsPanel.className = 'docs-tabpanel';
    settingsPanel.setAttribute('role', 'tabpanel');
    settingsPanel.setAttribute('aria-labelledby', 'docs-tab-settings');
    settingsPanel.setAttribute('data-testid', 'docs-panel-settings');

    const settingsCard = document.createElement('div');
    settingsCard.className = 'docs-card';
    const settingsHeading = document.createElement('h3');
    settingsHeading.textContent = 'Settings & Saves';
    const settingsRow = document.createElement('div');
    settingsRow.className = 'save-slot-actions';

    this.loupeBtn.type = 'button';
    this.loupeBtn.textContent = '🔍 Magnifier Loupe: On';
    this.loupeBtn.className = 'btn-accent';
    this.loupeBtn.setAttribute('data-testid', 'loupe-toggle');
    this.loupeBtn.setAttribute('aria-pressed', 'true');
    this.loupeBtn.addEventListener('click', () => {
      this.loupeEnabled = !this.loupeEnabled;
      this.loupeBtn.textContent = this.loupeEnabled
        ? '🔍 Magnifier Loupe: On'
        : '🔍 Magnifier Loupe: Off';
      this.loupeBtn.setAttribute('aria-pressed', this.loupeEnabled ? 'true' : 'false');
      callbacks.onToggleLoupe?.(this.loupeEnabled);
    });

    this.muteBtn.type = 'button';
    this.muteBtn.textContent = '🔊 Audio: On';
    this.muteBtn.className = 'btn-accent';
    this.muteBtn.setAttribute('data-testid', 'docs-mute-btn');
    this.muteBtn.setAttribute('aria-pressed', 'false');
    this.muteBtn.addEventListener('click', () => {
      const muted = callbacks.onToggleMute?.() ?? false;
      this.setMuted(muted);
    });

    const openSavesBtn = document.createElement('button');
    openSavesBtn.type = 'button';
    openSavesBtn.textContent = '💾 Colony Saves & .pfsave';
    openSavesBtn.setAttribute('data-testid', 'docs-open-saves');
    openSavesBtn.addEventListener('click', () => {
      this.hide();
      callbacks.onOpenSaves?.();
    });

    const openWorldGenBtn = document.createElement('button');
    openWorldGenBtn.type = 'button';
    openWorldGenBtn.textContent = '🌍 New World & Embark';
    openWorldGenBtn.className = 'btn-confirm';
    openWorldGenBtn.setAttribute('data-testid', 'open-worldgen-btn');
    openWorldGenBtn.addEventListener('click', () => {
      this.hide();
      callbacks.onOpenWorldGen?.();
    });

    settingsRow.append(this.loupeBtn, this.muteBtn, openSavesBtn, openWorldGenBtn);
    settingsCard.append(settingsHeading, settingsRow);

    const loreCard = document.createElement('div');
    loreCard.className = 'docs-card';
    loreCard.innerHTML = `
      <h3>Fortress Engine &amp; Offline PWA</h3>
      <div>Guiding <strong>Cragkin</strong> settlers across a 96×96×72 world in a dedicated Web Worker at 10 Hz with zero-copy transferable diffs, IndexedDB autosave, and portable .pfsave export.</div>
    `;

    settingsPanel.append(settingsCard, loreCard);
    this.tabPanels.set('settings', settingsPanel);

    // Panel 3: Credits
    const creditsPanel = document.createElement('div');
    creditsPanel.className = 'docs-tabpanel';
    creditsPanel.setAttribute('role', 'tabpanel');
    creditsPanel.setAttribute('aria-labelledby', 'docs-tab-credits');
    creditsPanel.setAttribute('data-testid', 'docs-panel-credits');

    const creditsCard = document.createElement('div');
    creditsCard.className = 'docs-card';
    creditsCard.innerHTML = `
      <h3>Credits &amp; CC0 Licenses</h3>
      <div>• <strong>Visuals:</strong> Kenney CC0 1.0 (Roguelike/RPG, Caves &amp; Dungeons, Tiny Town, Tiny Dungeon) quantized to DawnBringer 32</div>
      <div>• <strong>Audio:</strong> Juhani Junkala 512 Retro SFX (CC0 1.0) &amp; Project-Original 16-bit PCM .wav ambient</div>
      <div>• <strong>Clean-Room Design:</strong> All mechanics, Cragkin lore, species, and UI prose are original to Pocket Fortress.</div>
    `;
    creditsPanel.append(creditsCard);
    this.tabPanels.set('credits', creditsPanel);

    const footer = document.createElement('div');
    footer.className = 'docs-footer';
    this.footerCloseBtn.type = 'button';
    this.footerCloseBtn.textContent = 'Return to Fortress';
    this.footerCloseBtn.setAttribute('data-testid', 'docs-close');
    this.footerCloseBtn.addEventListener('click', () => this.hide());
    footer.appendChild(this.footerCloseBtn);

    this.el.append(header, tabList, guidePanel, settingsPanel, creditsPanel, footer);

    this.setGuideSection('controls');
    this.setTab('settings');
  }

  setTab(tab: DocsTabId): void {
    for (const [id, btn] of this.tabButtons.entries()) {
      const selected = id === tab;
      btn.setAttribute('aria-selected', selected ? 'true' : 'false');
      if (selected) {
        btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    }
    for (const [id, panel] of this.tabPanels.entries()) {
      panel.hidden = id !== tab;
    }
  }

  setGuideSection(sectionId: GuideSectionId): void {
    for (const [id, btn] of this.guideSectionButtons.entries()) {
      const selected = id === sectionId;
      btn.setAttribute('aria-selected', selected ? 'true' : 'false');
      if (selected) {
        btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    }
    const def = GUIDE_SECTIONS.find((s) => s.id === sectionId) ?? GUIDE_SECTIONS[0];
    this.guideContentEl.innerHTML = '';

    const card = document.createElement('div');
    card.className = 'docs-card guide-section-card';
    card.setAttribute('data-testid', 'guide-active-card');

    const h3 = document.createElement('h3');
    h3.textContent = def.title;

    const intro = document.createElement('p');
    intro.className = 'guide-summary';
    intro.textContent = def.summary;

    const list = document.createElement('div');
    list.className = 'guide-bullets';
    for (const b of def.bullets) {
      const row = document.createElement('div');
      row.className = 'guide-bullet-item';
      const strong = document.createElement('strong');
      strong.textContent = `${b.heading}: `;
      const span = document.createElement('span');
      span.textContent = b.text;
      row.append(strong, span);
      list.appendChild(row);
    }

    card.append(h3, intro, list);
    this.guideContentEl.appendChild(card);
  }

  setMuted(muted: boolean): void {
    this.muteBtn.textContent = muted ? '🔇 Audio: Muted' : '🔊 Audio: On';
    this.muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    this.muteBtn.className = muted ? 'btn-muted' : 'btn-accent';
  }

  show(tab: DocsTabId = 'settings'): void {
    this.setTab(tab);
    this.el.classList.add('open');
  }

  hide(): void {
    this.el.classList.remove('open');
  }
}
