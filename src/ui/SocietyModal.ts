import { OFFICE_META, type OfficeId, type SentenceKind } from '../shared/constants';
import type { SocietySnapshot, UiSnapshot } from '../shared/types';

export type SocietyTabId = 'offices' | 'petitions' | 'chronicle';

export interface SocietyModalCallbacks {
  onAssignOffice: (officeId: OfficeId, unitId: number | null) => void;
  onResolvePetition: (petitionId: number, decision: 'approve' | 'defer' | 'reject') => void;
  onIssueSentence: (caseId: number, sentence: SentenceKind) => void;
  onEngraveMemorial: (deceasedUnitId: number) => void;
}

function makeTextEl<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text: string,
  className?: string
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (className) el.className = className;
  el.textContent = text;
  return el;
}

export class SocietyModal {
  readonly el = document.createElement('section');
  private callbacks: SocietyModalCallbacks;
  private closeBtn = document.createElement('button');
  private tabButtons = new Map<SocietyTabId, HTMLButtonElement>();
  private bodyEl = document.createElement('div');
  private activeTab: SocietyTabId = 'offices';
  private open = false;
  private lastSnapshot: UiSnapshot | null = null;

  constructor(callbacks: SocietyModalCallbacks) {
    this.callbacks = callbacks;
    this.el.className = 'labor-modal society-modal';
    this.el.setAttribute('data-testid', 'society-modal');
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', 'Society and Politics');

    const header = document.createElement('div');
    header.className = 'labor-header';

    const title = makeTextEl('strong', 'Society & Politics', 'labor-title');

    this.closeBtn.textContent = '✕ Close';
    this.closeBtn.setAttribute('data-testid', 'society-close-btn');
    this.closeBtn.addEventListener('click', () => this.hide());

    header.append(title, this.closeBtn);

    const tabs = document.createElement('div');
    tabs.className = 'docs-tabs society-tabs';
    tabs.setAttribute('role', 'tablist');

    const tabDefs: Array<{ id: SocietyTabId; label: string }> = [
      { id: 'offices', label: 'Offices & Mandates' },
      { id: 'petitions', label: 'Petitions & Justice' },
      { id: 'chronicle', label: 'Chronicle & Bonds' },
    ];
    for (const def of tabDefs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'docs-tab';
      btn.textContent = def.label;
      btn.setAttribute('role', 'tab');
      btn.setAttribute('data-testid', `society-tab-${def.id}`);
      btn.addEventListener('click', () => {
        this.activeTab = def.id;
        this.render();
      });
      this.tabButtons.set(def.id, btn);
      tabs.appendChild(btn);
    }

    this.bodyEl.className = 'stockpile-body society-body';
    this.bodyEl.setAttribute('data-testid', 'society-body');

    this.el.append(header, tabs, this.bodyEl);
  }

  show(snap: UiSnapshot | null, tab?: SocietyTabId): void {
    if (tab) this.activeTab = tab;
    this.open = true;
    this.el.classList.add('open');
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

  private render(): void {
    for (const [id, btn] of this.tabButtons.entries()) {
      const active = id === this.activeTab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    }

    this.bodyEl.textContent = '';
    const society = this.lastSnapshot?.society;
    if (!society) {
      this.bodyEl.appendChild(makeTextEl('div', 'Society simulation initializing…', 'docs-card'));
      return;
    }

    if (this.activeTab === 'offices') {
      this.renderOfficesAndMandates(society);
    } else if (this.activeTab === 'petitions') {
      this.renderPetitionsAndJustice(society);
    } else {
      this.renderChronicleAndBonds(society);
    }
  }

  private renderOfficesAndMandates(society: SocietySnapshot): void {
    const statusCard = document.createElement('div');
    statusCard.className = 'docs-card society-status-card';
    const dipPct = Math.round(society.diplomacyModifier * 100);
    const dipSign = dipPct >= 0 ? `+${dipPct}%` : `${dipPct}%`;
    const mayorNote = society.mayorElectionEligible
      ? 'Mayor Election Ready (Pop ≥ 20)'
      : 'Expedition Leader Era (Mayor at Pop ≥ 20)';
    statusCard.append(
      makeTextEl('strong', 'Colony Standing'),
      makeTextEl(
        'div',
        `Unrest: ${society.unrest}% · Diplomacy: ${dipSign} · ${mayorNote}`,
        'inspect-meta'
      )
    );
    this.bodyEl.appendChild(statusCard);

    const candidates: Array<{ id: number; label: string }> = [];
    for (const s of this.lastSnapshot?.settlers ?? []) {
      candidates.push({ id: s.unitId, label: `${s.name} (${s.role})` });
    }
    for (const v of society.visitors) {
      if (v.status === 'resident' && !candidates.some((c) => c.id === v.unitId)) {
        candidates.push({ id: v.unitId, label: `${v.name} (Resident ${v.role})` });
      }
    }

    this.bodyEl.appendChild(
      makeTextEl('div', 'Civic Offices & Nobles', 'society-section-label')
    );

    for (const office of society.offices) {
      const card = document.createElement('div');
      card.className = 'docs-card workshop-card';
      card.setAttribute('data-testid', `society-office-${office.officeId}`);

      const meta = OFFICE_META[office.officeId];
      const badgeText = office.elected
        ? 'Elected'
        : office.unitId !== null
          ? 'Appointed'
          : 'Vacant';

      const row = document.createElement('div');
      row.className = 'stockpile-stepper-row';

      const info = document.createElement('div');
      const titleLine = document.createElement('div');
      titleLine.append(
        makeTextEl('strong', office.label),
        document.createTextNode(' '),
        makeTextEl('span', `(${badgeText})`, 'inspect-meta')
      );

      const descLine = document.createElement('div');
      descLine.className = 'inspect-meta';
      descLine.textContent = meta.description;
      if (office.unitId !== null) {
        descLine.appendChild(document.createTextNode(' '));
        if (office.demandsMet) {
          descLine.appendChild(makeTextEl('span', 'Rooms Met', 'society-badge-ok'));
        } else {
          descLine.appendChild(
            makeTextEl('span', `Needs: ${office.unmetDemands.join(', ')}`, 'society-badge-warn')
          );
        }
      }
      info.append(titleLine, descLine);

      const select = document.createElement('select');
      select.className = 'stockpile-select society-select';
      select.setAttribute('data-testid', `society-office-select-${office.officeId}`);

      const noneOpt = document.createElement('option');
      noneOpt.value = '';
      noneOpt.textContent = '— Vacant —';
      select.appendChild(noneOpt);

      for (const c of candidates) {
        const opt = document.createElement('option');
        opt.value = String(c.id);
        opt.textContent = c.label;
        select.appendChild(opt);
      }

      select.value = office.unitId !== null ? String(office.unitId) : '';
      select.addEventListener('change', () => {
        const val = select.value;
        this.callbacks.onAssignOffice(office.officeId, val ? Number(val) : null);
      });

      row.append(info, select);
      card.appendChild(row);
      this.bodyEl.appendChild(card);
    }

    this.bodyEl.appendChild(
      makeTextEl('div', 'Noble & Civic Mandates', 'society-section-label')
    );

    if (society.mandates.length === 0) {
      this.bodyEl.appendChild(makeTextEl('div', 'No active or past mandates.', 'docs-card'));
      return;
    }

    for (const m of society.mandates.slice(0, 8)) {
      const card = document.createElement('div');
      card.className = 'docs-card';
      card.setAttribute('data-testid', `society-mandate-${m.id}`);
      const titleLine = document.createElement('div');
      titleLine.append(
        makeTextEl('strong', m.label),
        document.createTextNode(' '),
        makeTextEl('span', `[${m.status.toUpperCase()}]`, 'inspect-meta')
      );
      const metaLine = makeTextEl(
        'div',
        `Issued by ${m.issuerName} · Progress ${m.progressCount}/${m.requiredCount} · Due T${m.deadlineTick}`,
        'inspect-meta'
      );
      card.append(titleLine, metaLine);
      this.bodyEl.appendChild(card);
    }
  }

  private renderPetitionsAndJustice(society: SocietySnapshot): void {
    this.bodyEl.appendChild(makeTextEl('div', 'Petitions', 'society-section-label'));

    if (society.petitions.length === 0) {
      this.bodyEl.appendChild(
        makeTextEl('div', 'No petitions awaiting council review.', 'docs-card')
      );
    } else {
      for (const p of society.petitions.slice(0, 10)) {
        const card = document.createElement('div');
        card.className = 'docs-card workshop-card';
        card.setAttribute('data-testid', `society-petition-${p.id}`);

        const info = document.createElement('div');
        const titleLine = document.createElement('div');
        titleLine.append(
          makeTextEl('strong', p.title),
          document.createTextNode(' '),
          makeTextEl('span', `[${p.status.toUpperCase()}]`, 'inspect-meta')
        );
        info.append(titleLine, makeTextEl('div', p.detail, 'inspect-meta'));
        card.appendChild(info);

        if (p.status === 'pending' || p.status === 'deferred') {
          const actions = document.createElement('div');
          actions.className = 'society-action-row';

          const approveBtn = document.createElement('button');
          approveBtn.className = 'btn-confirm society-action-btn';
          approveBtn.textContent = '✓ Approve';
          approveBtn.setAttribute('data-testid', `petition-approve-${p.id}`);
          approveBtn.addEventListener('click', () =>
            this.callbacks.onResolvePetition(p.id, 'approve')
          );

          const deferBtn = document.createElement('button');
          deferBtn.className = 'btn-muted society-action-btn';
          deferBtn.textContent = '⏸ Defer';
          deferBtn.setAttribute('data-testid', `petition-defer-${p.id}`);
          deferBtn.disabled = p.status === 'deferred';
          deferBtn.addEventListener('click', () =>
            this.callbacks.onResolvePetition(p.id, 'defer')
          );

          const rejectBtn = document.createElement('button');
          rejectBtn.className = 'btn-muted society-action-btn';
          rejectBtn.textContent = '✕ Reject';
          rejectBtn.setAttribute('data-testid', `petition-reject-${p.id}`);
          rejectBtn.addEventListener('click', () =>
            this.callbacks.onResolvePetition(p.id, 'reject')
          );

          actions.append(approveBtn, deferBtn, rejectBtn);
          card.appendChild(actions);
        }

        this.bodyEl.appendChild(card);
      }
    }

    this.bodyEl.appendChild(
      makeTextEl(
        'div',
        `Justice & Crimes (${society.hasGuardroomCell ? 'Guardroom Cell Ready' : 'No Guardroom Cell — Stockade falls back to Fine'})`,
        'society-section-label'
      )
    );

    if (society.crimes.length === 0) {
      this.bodyEl.appendChild(makeTextEl('div', 'No crimes reported.', 'docs-card'));
      return;
    }

    for (const c of society.crimes.slice(0, 10)) {
      const card = document.createElement('div');
      card.className = 'docs-card workshop-card';
      card.setAttribute('data-testid', `society-crime-${c.id}`);

      const victimStr = c.victimName ? ` against ${c.victimName}` : '';
      const sentenceStr = c.sentence ? ` · Sentence: ${c.sentence}` : '';
      const info = document.createElement('div');
      const titleLine = document.createElement('div');
      titleLine.append(
        makeTextEl('strong', c.label),
        document.createTextNode(' '),
        makeTextEl('span', `[${c.status.toUpperCase()}]`, 'inspect-meta')
      );
      info.append(
        titleLine,
        makeTextEl(
          'div',
          `Accused: ${c.accusedName}${victimStr} · T${c.reportedTick}${sentenceStr}`,
          'inspect-meta'
        )
      );
      card.appendChild(info);

      if (c.status === 'pending_sentence') {
        const actions = document.createElement('div');
        actions.className = 'society-action-row';

        const reprimandBtn = document.createElement('button');
        reprimandBtn.className = 'btn-muted society-action-btn';
        reprimandBtn.textContent = 'Reprimand';
        reprimandBtn.setAttribute('data-testid', `sentence-reprimand-${c.id}`);
        reprimandBtn.addEventListener('click', () =>
          this.callbacks.onIssueSentence(c.id, 'reprimand')
        );

        const fineBtn = document.createElement('button');
        fineBtn.className = 'btn-accent society-action-btn';
        fineBtn.textContent = 'Fine';
        fineBtn.setAttribute('data-testid', `sentence-fine-${c.id}`);
        fineBtn.addEventListener('click', () =>
          this.callbacks.onIssueSentence(c.id, 'fine')
        );

        const stockadeBtn = document.createElement('button');
        stockadeBtn.className = society.hasGuardroomCell
          ? 'btn-confirm society-action-btn'
          : 'btn-muted society-action-btn';
        stockadeBtn.textContent = society.hasGuardroomCell
          ? 'Stockade'
          : 'Stockade (→ Fine)';
        stockadeBtn.title = society.hasGuardroomCell
          ? 'Escort to Guardroom Stockade Cage'
          : 'No Guardroom with installed Stockade Cage; converts to Fine';
        stockadeBtn.setAttribute('data-testid', `sentence-stockade-${c.id}`);
        stockadeBtn.addEventListener('click', () =>
          this.callbacks.onIssueSentence(c.id, 'stockade')
        );

        actions.append(reprimandBtn, fineBtn, stockadeBtn);
        card.appendChild(actions);
      }

      this.bodyEl.appendChild(card);
    }
  }

  private renderChronicleAndBonds(society: SocietySnapshot): void {
    this.bodyEl.appendChild(
      makeTextEl('div', 'Memorials & Restless Shades', 'society-section-label')
    );

    if (society.shades.length === 0) {
      this.bodyEl.appendChild(
        makeTextEl('div', 'No fallen settlers or haunting shades.', 'docs-card')
      );
    } else {
      for (const sh of society.shades) {
        const card = document.createElement('div');
        card.className = 'docs-card workshop-card';
        card.setAttribute('data-testid', `society-shade-${sh.unitId}`);

        const row = document.createElement('div');
        row.className = 'stockpile-stepper-row';
        const status = sh.buried
          ? 'Buried in Tomb'
          : sh.memorialized
            ? 'Memorialized'
            : sh.haunting
              ? 'Haunting!'
              : 'Unburied';
        const info = document.createElement('div');
        info.append(
          makeTextEl('strong', sh.name),
          makeTextEl('div', `Died T${sh.diedTick} · ${status}`, 'inspect-meta')
        );
        row.appendChild(info);

        if (!sh.buried && !sh.memorialized) {
          const engraveBtn = document.createElement('button');
          const availableSlabs = society.availableMemorialSlabs ?? 0;
          engraveBtn.className = 'btn-accent society-action-btn';
          engraveBtn.setAttribute('data-testid', `engrave-memorial-${sh.unitId}`);
          if (availableSlabs <= 0) {
            engraveBtn.disabled = true;
            engraveBtn.textContent = 'Build & install Memorial Slab';
            engraveBtn.title = 'Craft and install a Memorial Slab before engraving.';
          } else {
            engraveBtn.textContent = 'Engrave Memorial';
            engraveBtn.addEventListener('click', () =>
              this.callbacks.onEngraveMemorial(sh.unitId)
            );
          }
          row.appendChild(engraveBtn);
        }

        card.appendChild(row);
        this.bodyEl.appendChild(card);
      }
    }

    this.bodyEl.appendChild(
      makeTextEl('div', 'Visitors & Autonomous Residents', 'society-section-label')
    );

    if (society.visitors.length === 0) {
      this.bodyEl.appendChild(
        makeTextEl(
          'div',
          'No visitors or residents yet. Open a Tavern, Temple, or Guildhall in Zone Manager.',
          'docs-card'
        )
      );
    } else {
      for (const v of society.visitors) {
        const card = document.createElement('div');
        card.className = 'docs-card';
        const titleLine = document.createElement('div');
        titleLine.append(
          makeTextEl('strong', v.name),
          document.createTextNode(' '),
          makeTextEl('span', `[${v.status.toUpperCase()}]`, 'inspect-meta')
        );
        card.append(
          titleLine,
          makeTextEl('div', `${v.role} · ${v.factionName}`, 'inspect-meta')
        );
        this.bodyEl.appendChild(card);
      }
    }

    this.bodyEl.appendChild(
      makeTextEl('div', 'Notable Social Bonds', 'society-section-label')
    );

    if (society.notableBonds.length === 0) {
      this.bodyEl.appendChild(
        makeTextEl('div', 'Settlers are still getting to know one another.', 'docs-card')
      );
    } else {
      for (const b of society.notableBonds) {
        const card = document.createElement('div');
        card.className = 'docs-card';
        card.append(
          makeTextEl('strong', `${b.unitAName} ↔ ${b.unitBName}`),
          makeTextEl(
            'div',
            `${b.kind.replace('_', ' ')} (Affinity ${b.affinity})`,
            'inspect-meta'
          )
        );
        this.bodyEl.appendChild(card);
      }
    }

    this.bodyEl.appendChild(
      makeTextEl('div', 'Settlement Chronicle', 'society-section-label')
    );

    if (society.chronicle.length === 0) {
      this.bodyEl.appendChild(makeTextEl('div', 'No chronicle entries yet.', 'docs-card'));
    } else {
      const list = document.createElement('div');
      list.className = 'docs-card';
      for (const entry of society.chronicle.slice(0, 15)) {
        list.appendChild(makeTextEl('div', `• ${entry}`, 'inspect-meta'));
      }
      this.bodyEl.appendChild(list);
    }
  }
}
