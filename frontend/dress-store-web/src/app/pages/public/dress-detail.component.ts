import { Component, Input, OnChanges, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Api, AuthService, Dress, MoneyPipe, SpacedPipe, errMsg, todayIso } from '../../core/core';

@Component({
  selector: 'app-dress-detail',
  imports: [FormsModule, RouterLink, MoneyPipe, SpacedPipe],
  template: `
  <section class="container">
    <a routerLink="/" class="back">← Back to collection</a>
    @if (err && !dress) { <p class="error">{{ err }}</p> }
    @if (dress) {
      <div class="detail">
        <div class="detail-img" [style.background-image]="dress.imageUrl ? 'url(' + dress.imageUrl + ')' : null">
          @if (!dress.imageUrl) { <span>{{ dress.name.charAt(0) }}</span> }
        </div>
        <div class="detail-info">
          <p class="eyebrow">{{ dress.category }}</p>
          <h1>{{ dress.name }}</h1>
          <p class="muted">Size {{ dress.size }} · {{ dress.color }} · Code {{ dress.barcode }}
            @if (dress.status !== 'Available') { · <span class="badge">{{ dress.status | spaced }}</span> }</p>
          @if (dress.description) { <p>{{ dress.description }}</p> }
          <div class="price-row">
            @if (dress.forRent) { <div><span class="muted">Rent ({{ settings?.standardRentalDays }} days)</span><b>{{ dress.rentPrice | money }}</b></div>
              <div><span class="muted">Refundable deposit</span><b>{{ dress.depositAmount | money }}</b></div> }
            @if (dress.forSale) { <div><span class="muted">Buy</span><b>{{ dress.salePrice | money }}</b></div> }
          </div>

          @if (dress.forRent) {
            <div class="card">
              <h3>Check your dates</h3>
              <div class="row">
                <label>From <input type="date" [(ngModel)]="from" name="from" [min]="today"></label>
                <label>To <input type="date" [(ngModel)]="to" name="to" [min]="from || today"></label>
                <button class="btn" (click)="quote()" [disabled]="!from || !to">Check</button>
              </div>
              @if (q) {
                @if (q.available) {
                  <p class="ok">Available for {{ q.days }} days — rent {{ q.rent | money }} + deposit {{ q.deposit | money }} = <b>{{ q.total | money }}</b></p>
                  @if (auth.isCustomer) {
                    <button class="btn" (click)="reserve()">Reserve these dates</button>
                    <p class="muted small">You pay at the store when you pick the dress up.</p>
                  } @else if (!auth.user) {
                    <a class="btn" [routerLink]="['/login']" [queryParams]="{ returnUrl: '/dresses/' + dress.id }">Log in to reserve</a>
                  }
                } @else {
                  <p class="error">Already booked on these dates.</p>
                  @if (q.alternatives.length) {
                    <p>Similar dresses free on your dates:</p>
                    <ul class="alts">
                      @for (a of q.alternatives; track a.id) { <li><a [routerLink]="['/dresses', a.id]">{{ a.name }}</a> · size {{ a.size }} · {{ a.rentPrice | money }}</li> }
                    </ul>
                  }
                }
              }
              @if (booked.length) {
                <p class="muted small">Already booked: @for (b of booked; track $index) { <span class="chip">{{ b.startDate }} → {{ b.endDate }}</span> }</p>
              }
            </div>
          }

          <div class="card">
            <h3>Book a fitting (prova)</h3>
            @if (auth.isCustomer) {
              <div class="row">
                <label>Date and time <input type="datetime-local" [(ngModel)]="fitAt" name="fitAt"></label>
                <label class="grow">Notes <input [(ngModel)]="fitNotes" name="fitNotes" placeholder="Optional"></label>
                <button class="btn" (click)="bookFitting()" [disabled]="!fitAt">Book</button>
              </div>
              <p class="muted small">Fittings are between 11:00 and 22:00, 30 minutes each.</p>
            } @else if (!auth.user) {
              <a class="btn ghost" [routerLink]="['/login']" [queryParams]="{ returnUrl: '/dresses/' + dress.id }">Log in to book a fitting</a>
            } @else { <p class="muted">Staff can book fittings from the staff panel.</p> }
          </div>
          @if (msg) { <p class="ok">{{ msg }}</p> }
          @if (err) { <p class="error">{{ err }}</p> }
        </div>
      </div>
    }
  </section>`,
})
export class DressDetailComponent implements OnChanges {
  private api = inject(Api);
  private router = inject(Router);
  auth = inject(AuthService);
  @Input() id!: string;
  dress: Dress | null = null; booked: any[] = []; settings: any;
  from = ''; to = ''; q: any = null; today = todayIso();
  fitAt = ''; fitNotes = ''; msg = ''; err = '';

  ngOnChanges() {
    this.dress = null; this.q = null; this.msg = ''; this.err = '';
    this.api.get('/dresses/' + this.id).subscribe({
      next: r => { this.dress = r.dress; this.booked = r.booked; this.settings = r.settings; },
      error: e => this.err = errMsg(e),
    });
  }
  quote() {
    this.err = ''; this.msg = '';
    this.api.post('/rentals/quote', { dressId: this.dress!.id, startDate: this.from, endDate: this.to }).subscribe({
      next: q => this.q = q, error: e => { this.q = null; this.err = errMsg(e); },
    });
  }
  reserve() {
    this.err = '';
    this.api.post('/rentals/reserve', { dressId: this.dress!.id, startDate: this.from, endDate: this.to }).subscribe({
      next: () => this.router.navigate(['/account'], { queryParams: { reserved: 1 } }),
      error: e => this.err = errMsg(e),
    });
  }
  bookFitting() {
    this.err = ''; this.msg = '';
    this.api.post('/fittings', { dressId: this.dress!.id, dateTime: this.fitAt, notes: this.fitNotes }).subscribe({
      next: () => { this.msg = 'Fitting booked. See it under My bookings.'; this.fitAt = ''; this.fitNotes = ''; },
      error: e => this.err = errMsg(e),
    });
  }
}
