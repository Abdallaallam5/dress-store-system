import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, Customer, Dress, MoneyPipe, SpacedPipe, errMsg } from '../core/core';

/** Search a customer by name or phone, or add a walk-in customer on the spot. */
@Component({
  selector: 'app-customer-picker',
  imports: [FormsModule],
  template: `
  @if (selected) {
    <div class="picked">
      <div><b>{{ selected.name }}</b><span class="muted"> · {{ selected.phone }}</span></div>
      <button type="button" class="btn ghost sm" (click)="clear()">Change</button>
    </div>
  } @else {
    <div class="row">
      <input class="grow" placeholder="Search customer by name or phone…" [(ngModel)]="q" (ngModelChange)="search()" name="custq">
      <button type="button" class="btn ghost" (click)="adding = !adding">+ New customer</button>
    </div>
    @if (results.length) {
      <ul class="pick-list">
        @for (c of results; track c.id) {
          <li (click)="choose(c)"><b>{{ c.name }}</b> <span class="muted">{{ c.phone }}</span></li>
        }
      </ul>
    }
    @if (adding) {
      <div class="card sub">
        <div class="grid3">
          <label>Name<input [(ngModel)]="nc.name" name="ncname" required></label>
          <label>Phone<input [(ngModel)]="nc.phone" name="ncphone" required></label>
          <label>National ID<input [(ngModel)]="nc.nationalId" name="ncnid"></label>
        </div>
        <label>Address<input [(ngModel)]="nc.address" name="ncaddr"></label>
        @if (err) { <p class="error">{{ err }}</p> }
        <button type="button" class="btn" (click)="create()">Save customer</button>
      </div>
    }
  }`,
})
export class CustomerPickerComponent {
  private api = inject(Api);
  @Input() selected: Customer | null = null;
  @Output() selectedChange = new EventEmitter<Customer | null>();
  q = ''; results: Customer[] = []; adding = false; err = '';
  nc: Partial<Customer> = {};
  private timer: any;

  search() {
    clearTimeout(this.timer);
    if (this.q.trim().length < 2) { this.results = []; return; }
    this.timer = setTimeout(() => this.api.get<Customer[]>('/customers', { search: this.q.trim() }).subscribe(r => this.results = r.slice(0, 8)), 250);
  }
  choose(c: Customer) { this.selected = c; this.results = []; this.q = ''; this.selectedChange.emit(c); }
  clear() { this.selected = null; this.selectedChange.emit(null); }
  create() {
    this.err = '';
    if (!this.nc.name || !this.nc.phone) { this.err = 'Name and phone are required.'; return; }
    this.api.post<Customer>('/customers', this.nc).subscribe({
      next: c => { this.adding = false; this.nc = {}; this.choose(c); },
      error: e => this.err = errMsg(e),
    });
  }
}

/** Find a dress by name or scan its barcode. */
@Component({
  selector: 'app-dress-picker',
  imports: [FormsModule, MoneyPipe, SpacedPipe],
  template: `
  @if (selected && !multi) {
    <div class="picked">
      <div><b>{{ selected.name }}</b><span class="muted"> · {{ selected.barcode }} · size {{ selected.size }} · {{ selected.color }}</span></div>
      <button type="button" class="btn ghost sm" (click)="clear()">Change</button>
    </div>
  } @else {
    <input placeholder="Dress name, color or barcode (scan here)…" [(ngModel)]="q" (ngModelChange)="search()" (keydown.enter)="scan($event)" name="dressq">
    @if (err) { <p class="error">{{ err }}</p> }
    @if (results.length) {
      <ul class="pick-list">
        @for (d of results; track d.id) {
          <li (click)="choose(d)">
            <b>{{ d.name }}</b> <span class="muted">{{ d.barcode }} · {{ d.size }} · {{ d.color }} · {{ mode === 'sale' ? (d.salePrice | money) : (d.rentPrice | money) }}</span>
            @if (d.status !== 'Available') { <span class="badge">{{ d.status | spaced }}</span> }
          </li>
        }
      </ul>
    }
  }`,
})
export class DressPickerComponent {
  private api = inject(Api);
  @Input() selected: Dress | null = null;
  @Input() mode: 'rent' | 'sale' = 'rent';
  @Input() multi = false;
  @Output() selectedChange = new EventEmitter<Dress | null>();
  q = ''; results: Dress[] = []; err = '';
  private timer: any;

  search() {
    clearTimeout(this.timer); this.err = '';
    if (this.q.trim().length < 2) { this.results = []; return; }
    this.timer = setTimeout(() => this.api.get<Dress[]>('/dresses', { search: this.q.trim() }).subscribe(r =>
      this.results = r.filter(d => this.mode === 'sale' ? d.forSale : d.forRent).slice(0, 8)), 250);
  }
  scan(ev: Event) {
    ev.preventDefault();
    const code = this.q.trim();
    if (!code) return;
    this.api.get<Dress>('/dresses/barcode/' + encodeURIComponent(code)).subscribe({
      next: d => this.choose(d),
      error: () => { /* not a barcode: keep the name search results */ },
    });
  }
  choose(d: Dress) {
    this.results = []; this.q = '';
    if (!this.multi) this.selected = d;
    this.selectedChange.emit(d);
  }
  clear() { this.selected = null; this.selectedChange.emit(null); }
}
