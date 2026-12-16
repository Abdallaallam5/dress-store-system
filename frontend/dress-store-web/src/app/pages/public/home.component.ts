import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, Dress, MoneyPipe, SpacedPipe, errMsg, todayIso } from '../../core/core';

@Component({
  selector: 'app-home',
  imports: [FormsModule, RouterLink, MoneyPipe, SpacedPipe],
  template: `
  <section class="hero">
    <p class="eyebrow">Rent · Buy · Tailor</p>
    <h1>Your dress for the day that matters</h1>
    <p class="lead">Browse the collection, check the exact dates you need, and book a fitting — no calls, no waiting.</p>
  </section>

  @for (p of promos; track p.id) {
    <div class="promo"><b>{{ p.title }}</b> — {{ p.discountPercent }}% off · until {{ p.endDate }}@if (p.description) { · {{ p.description }} }</div>
  }

  <section class="container">
    <form class="filters" (ngSubmit)="load()">
      <input placeholder="Search name or color" [(ngModel)]="f.search" name="search">
      <select [(ngModel)]="f.category" name="category">
        <option value="">All categories</option>
        @for (c of categories; track c) { <option [value]="c">{{ c }}</option> }
      </select>
      <input placeholder="Size" [(ngModel)]="f.size" name="size" class="narrow">
      <label class="inline">From <input type="date" [(ngModel)]="f.from" name="from" [min]="today"></label>
      <label class="inline">To <input type="date" [(ngModel)]="f.to" name="to" [min]="f.from || today"></label>
      <button class="btn">Search</button>
      <button type="button" class="btn ghost" (click)="reset()">Clear</button>
    </form>
    @if (f.from && f.to) { <p class="muted">Showing dresses free to rent from {{ f.from }} to {{ f.to }}.</p> }
    @if (err) { <p class="error">{{ err }}</p> }
    @if (loading) { <p class="muted">Loading…</p> }

    <div class="dress-grid">
      @for (d of dresses; track d.id) {
        <a class="dress-card" [routerLink]="['/dresses', d.id]">
          <div class="dress-img" [style.background-image]="d.imageUrl ? 'url(' + d.imageUrl + ')' : null">
            @if (!d.imageUrl) { <span>{{ d.name.charAt(0) }}</span> }
            @if (d.status !== 'Available') { <span class="badge on-img">{{ d.status | spaced }}</span> }
          </div>
          <div class="dress-body">
            <p class="cat">{{ d.category }} · size {{ d.size }}</p>
            <h3>{{ d.name }}</h3>
            <p class="prices">
              @if (d.forRent) { <span>Rent {{ d.rentPrice | money }}</span> }
              @if (d.forSale) { <span>Buy {{ d.salePrice | money }}</span> }
            </p>
          </div>
        </a>
      } @empty {
        @if (!loading) { <p class="muted">No dresses match your search.</p> }
      }
    </div>
  </section>`,
})
export class HomeComponent implements OnInit {
  private api = inject(Api);
  dresses: Dress[] = []; categories: string[] = []; promos: any[] = [];
  f: any = { search: '', category: '', size: '', from: '', to: '' };
  today = todayIso(); loading = false; err = '';

  ngOnInit() {
    this.api.get<string[]>('/dresses/categories').subscribe(c => this.categories = c);
    this.api.get<any[]>('/promotions/active').subscribe(p => this.promos = p);
    this.load();
  }
  load() {
    this.err = '';
    if ((this.f.from && !this.f.to) || (!this.f.from && this.f.to)) { this.err = 'Choose both dates to check availability.'; return; }
    this.loading = true;
    this.api.get<Dress[]>('/dresses', this.f).subscribe({
      next: d => { this.dresses = d; this.loading = false; },
      error: e => { this.err = errMsg(e); this.loading = false; },
    });
  }
  reset() { this.f = { search: '', category: '', size: '', from: '', to: '' }; this.load(); }
}
