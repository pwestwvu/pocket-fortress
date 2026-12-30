import { OFFICE_META, type OfficeId, type SentenceKind } from '../shared/constants';
import type { SocietySnapshot, UiSnapshot } from '../shared/types';

export type SocietyTabId = 'offices' | 'petitions' | 'chronicle';

export interface SocietyModalCallbacks {
  onAssignOffice: (officeId: OfficeId, unitId: number | null) => void;
  onResolvePetition: (petitionId: number, decision: 'approve' | 'defer' | 'reject') => void;
  onIssueSentence: (caseId: number, sentence: SentenceKind) => void;
  onEngraveMemorial: (deceasedUnitId: number) => void;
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

    const title = document.createElement('strong');
    title.className = 'labor-title';
    title.textContent = 'Society & Politics';

    this.closeBtn.textContent = '✕ Close';
    this.closeBtn.setAttribute('data-testid', 'society-close-btn');
    this.closeBtn.addEventListener('click', () => this.hide());

    header.append(title, this.closeBtn);

    const tabs = document.createElement('div');
    tabs.className = 'docs-tabs society-tabs';

    const tabDefs: Array<{ id: SocietyTabId; label: string }> = [
      { id: 'offices', label: 'Offices & Mandates' },
      { id: 'petitions', label: 'Petitions & Justice' },
      { id: 'chronicle', label: 'Chronicle & Bonds' },
    ];
    for (const def of tabDefs) {
      const btn = document.createElement('button');
      btn.className = 'docs-tab-btn';
      btn.textContent = def.label;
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

    this.bodyEl.innerHTML = '';
    const society = this.lastSnapshot?.society;
    if (!society) {
      const empty = document.createElement('div');
      empty.className = 'docs-card';
      empty.textContent = 'Society simulation initializing…';
      this.bodyEl.appendChild(empty);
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
    statusCard.innerHTML = `<strong>Colony Standing</strong><div class="inspect-meta">Unrest: ${society.unrest}% · Diplomacy: ${dipSign} · ${mayorNote}</div>`;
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

    const officesHeader = document.createElement('div');
    officesHeader.className = 'society-section-label';
    officesHeader.textContent = 'Civic Offices & Nobles';
    this.bodyEl.appendChild(officesHeader);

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
      const demandHtml =
        office.unitId === null
          ? ''
          : office.demandsMet
            ? '<span class="society-badge-ok">Rooms Met</span>'
            : `<span class="society-badge-warn">Needs: ${office.unmetDemands.join(', ')}</span>`;

      const row = document.createElement('div');
      row.className = 'stockpile-stepper-row';

      const info = document.createElement('div');
      info.innerHTML = `<strong>${office.label}</strong> <span class="inspect-meta">(${badgeText})</span><div class="inspect-meta">${meta.description} ${demandHtml}</div>`;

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

    const mandatesHeader = document.createElement('div');
    mandatesHeader.className = 'society-section-label';
    mandatesHeader.textContent = 'Noble & Civic Mandates';
    this.bodyEl.appendChild(mandatesHeader);

    if (society.mandates.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'docs-card';
      empty.textContent = 'No active or past mandates.';
      this.bodyEl.appendChild(empty);
      return;
    }

    for (const m of society.mandates.slice(0, 8)) {
      const card = document.createElement('div');
      card.className = 'docs-card';
      card.setAttribute('data-testid', `society-mandate-${m.id}`);
      card.innerHTML = `<strong>${m.label}</strong> <span class="inspect-meta">[${m.status.toUpperCase()}]</span><div class="inspect-meta">Issued by ${m.issuerName} · Progress ${m.progressCount}/${m.requiredCount} · Due T${m.deadlineTick}</div>`;
      this.bodyEl.appendChild(card);
    }
  }

  private renderPetitionsAndJustice(society: SocietySnapshot): void {
    const petHeader = document.createElement('div');
    petHeader.className = 'society-section-label';
    petHeader.textContent = 'Petitions';
    this.bodyEl.appendChild(petHeader);

    if (society.petitions.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'docs-card';
      empty.textContent = 'No petitions awaiting council review.';
      this.bodyEl.appendChild(empty);
    } else {
      for (const p of society.petitions.slice(0, 10)) {
        const card = document.createElement('div');
        card.className = 'docs-card workshop-card';
        card.setAttribute('data-testid', `society-petition-${p.id}`);

        const info = document.createElement('div');
        info.innerHTML = `<strong>${p.title}</strong> <span class="inspect-meta">[${p.status.toUpperCase()}]</span><div class="inspect-meta">${p.detail}</div>`;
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

    const justiceHeader = document.createElement('div');
    justiceHeader.className = 'society-section-label';
    justiceHeader.textContent = `Justice & Crimes (${society.hasGuardroomCell ? 'Guardroom Cell Ready' : 'No Guardroom Cell — Stockade falls back to Fine'})`;
    this.bodyEl.appendChild(justiceHeader);

    if (society.crimes.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'docs-card';
      empty.textContent = 'No crimes reported.';
      this.bodyEl.appendChild(empty);
      return;
    }

    for (const c of society.crimes.slice(0, 10)) {
      const card = document.createElement('div');
      card.className = 'docs-card workshop-card';
      card.setAttribute('data-testid', `society-crime-${c.id}`);

      const victimStr = c.victimName ? ` against ${c.victimName}` : '';
      const sentenceStr = c.sentence ? ` · Sentence: ${c.sentence}` : '';
      const info = document.createElement('div');
      info.innerHTML = `<strong>${c.label}</strong> <span class="inspect-meta">[${c.status.toUpperCase()}]</span><div class="inspect-meta">Accused: ${c.accusedName}${victimStr} · T${c.reportedTick}${sentenceStr}</div>`;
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
    const shadesHeader = document.createElement('div');
    shadesHeader.className = 'society-section-label';
    shadesHeader.textContent = 'Memorials & Restless Shades';
    this.bodyEl.appendChild(shadesHeader);

    if (society.shades.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'docs-card';
      empty.textContent = 'No fallen settlers or haunting shades.';
      this.bodyEl.appendChild(empty);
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
        info.innerHTML = `<strong>${sh.name}</strong><div class="inspect-meta">Died T${sh.diedTick} · ${status}</div>`;
        row.appendChild(info);

        if (!sh.buried && !sh.memorialized) {
          const engraveBtn = document.createElement('button');
          engraveBtn.className = 'btn-accent society-action-btn';
          engraveBtn.textContent = 'Engrave Memorial';
          engraveBtn.setAttribute('data-testid', `engrave-memorial-${sh.unitId}`);
          engraveBtn.addEventListener('click', () =>
            this.callbacks.onEngraveMemorial(sh.unitId)
          );
          row.appendChild(engraveBtn);
        }

        card.appendChild(row);
        this.bodyEl.appendChild(card);
      }
    }

    const visitorsHeader = document.createElement('div');
    visitorsHeader.className = 'society-section-label';
    visitorsHeader.textContent = 'Visitors & Autonomous Residents';
    this.bodyEl.appendChild(visitorsHeader);

    if (society.visitors.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'docs-card';
      empty.textContent = 'No visitors or residents yet. Open a Tavern, Temple, or Guildhall in Zone Manager.';
      this.bodyEl.appendChild(empty);
    } else {
      for (const v of society.visitors) {
        const card = document.createElement('div');
        card.className = 'docs-card';
        card.innerHTML = `<strong>${v.name}</strong> <span class="inspect-meta">[${v.status.toUpperCase()}]</span><div class="inspect-meta">${v.role} · ${v.factionName}</div>`;
        this.bodyEl.appendChild(card);
      }
    }

    const bondsHeader = document.createElement('div');
    bondsHeader.className = 'society-section-label';
    bondsHeader.textContent = 'Notable Social Bonds';
    this.bodyEl.appendChild(bondsHeader);

    if (society.notableBonds.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'docs-card';
      empty.textContent = 'Settlers are still getting to know one another.';
      this.bodyEl.appendChild(empty);
    } else {
      for (const b of society.notableBonds) {
        const card = document.createElement('div');
        card.className = 'docs-card';
        card.innerHTML = `<strong>${b.unitAName} ↔ ${b.unitBName}</strong><div class="inspect-meta">${b.kind.replace('_', ' ')} (Affinity ${b.affinity})</div>`;
        this.bodyEl.appendChild(card);
      }
    }

    const chronHeader = document.createElement('div');
    chronHeader.className = 'society-section-label';
    chronHeader.textContent = 'Settlement Chronicle';
    this.bodyEl.appendChild(chronHeader);

    if (society.chronicle.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'docs-card';
      empty.textContent = 'No chronicle entries yet.';
      this.bodyEl.appendChild(empty);
    } else {
      const list = document.createElement('div');
      list.className = 'docs-card';
      list.innerHTML = society.chronicle
        .slice(0, 15)
        .map((entry) => `<div class="inspect-meta">• ${entry}</div>`)
        .join('');
      this.bodyEl.appendChild(list);
    }
  }
}
