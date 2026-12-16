import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Api, AuthService, Customer, Dress, MoneyPipe, errMsg, todayIso } from '../../core/core';
import { CustomerPickerComponent, DressPickerComponent } from '../../shared/pickers.component';

/** UC-01 Rent Dress — at the counter. */
@Component({
  selector: 'app-new-rental',
  imports: [FormsModule, MoneyPipe, CustomerPickerComponent, DressPickerComponent],
  template: `
  <header class="page-head"><h1>New rental</h1></header>
  <div class="steps">
    <div class="card">
      <h3>1. Customer</h3>
      <app-customer-picker [(selected)]="customer" />
    </div>
    <div class="card">
      <h3>2. Dress and dates</h3>
      <app-dress-picker [(selected)]="dress" (selectedChange)="quote = null" mode="rent" />
      <div class="row">
        <label>From <input type="date" [(ngModel)]="from" name="from" [min]="today" (change)="quote = null"></label>
        <label>To <input type="date" [(ngModel)]="to" name="to" [min]="from || today" (change)="quote = null"></label>
        <button class="btn ghost" (click)="getQuote()" [disabled]="!dress || !from || !to">Check availability</button>
      </div>
      @if (quote) {
        @if (quote.available) {
          <p class="ok">Available · {{ quote.days }} days · rent {{ quote.rent | money }} + deposit {{ quote.deposit | money }} = <b>{{ quote.total | money }}</b></p>
        } @else {
          <p class="error">Booked on these dates.</p>
          @if (quote.alternatives.length) {
            <p>Similar dresses that are free:</p>
            <div class="row wrap">@for (a of quote.alternatives; track a.id) { <button class="btn ghost sm" (click)="useAlt(a)">{{ a.name }} · {{ a.size }}</button> }</div>
          }
        }
      }
    </div>
    <div class="card">
      <h3>3. Payment</h3>
      <div class="row">
        <label class="check"><input type="radio" name="pm" value="Cash" [(ngModel)]="method"> Cash</label>
        <label class="check"><input type="radio" name="pm" value="Card" [(ngModel)]="method"> Card</label>
        <label class="check"><input type="radio" name="pm" value="" [(ngModel)]="method"> Pay later (reservation only)</label>
        @if (method === 'Card') { <label>Card last 4 digits <input [(ngModel)]="last4" name="last4" maxlength="4" class="narrow"></label> }
      </div>
      @if (method === 'Card') { <p class="muted small">Card payments go through the simulated gateway. Last digits 0000 = declined (for testing).</p> }
      @if (err) { <p class="error">{{ err }}</p> }
      <button class="btn big" (click)="create()" [disabled]="!customer || !quote?.available || busy">
        Create rental{{ method ? ' and take ' + (quote?.total | money) : '' }}
      </button>
    </div>
  </div>`,
})
export class NewRentalComponent {
  private api = inject(Api); private router = inject(Router);
  customer: Customer | null = null; dress: Dress | null = null;
  from = todayIso(); to = todayIso(2); today = todayIso();
  quote: any = null; method = 'Cash'; last4 = ''; err = ''; busy = false;

  getQuote() {
    this.err = '';
    this.api.post('/rentals/quote', { dressId: this.dress!.id, startDate: this.from, endDate: this.to }).subscribe({
      next: q => this.quote = q, error: e => { this.quote = null; this.err = errMsg(e); },
    });
  }
  useAlt(a: any) { this.api.get<any>('/dresses/' + a.id).subscribe(r => { this.dress = r.dress; this.getQuote(); }); }
  create() {
    this.err = ''; this.busy = true;
    this.api.post('/rentals', {
      customerId: this.customer!.id, dressId: this.dress!.id, startDate: this.from, endDate: this.to,
      paymentMethod: this.method || null, cardLast4: this.last4 || null,
    }).subscribe({
      next: r => this.router.navigate(['/admin/rentals', r.id]),
      error: e => { this.err = errMsg(e); this.busy = false; },
    });
  }
}

@Component({
  selector: 'app-rentals-list',
  imports: [FormsModule, RouterLink, MoneyPipe],
  template: `
  <header class="page-head">
    <h1>Rentals and returns</h1>
    @if (auth.has('Manager', 'Cashier')) { <a routerLink="/admin/rentals/new" class="btn">+ New rental</a> }
  </header>
  <div class="filters">
    <input placeholder="Customer, phone, dress, barcode or #" [(ngModel)]="search" (keyup.enter)="load()" name="s">
    <select [(ngModel)]="status" (change)="load()" name="st">
      <option value="">All statuses</option><option>Reserved</option><option>Active</option><option>Returned</option><option>Cancelled</option>
    </select>
    <label class="check"><input type="checkbox" [(ngModel)]="overdue" (change)="load()" name="od"> Overdue only</label>
    <button class="btn ghost" (click)="load()">Search</button>
  </div>
  @if (err) { <p class="error">{{ err }}</p> }
  <table class="table">
    <tr><th>#</th><th>Customer</th><th>Dress</th><th>Dates</th><th>Rent</th><th>Status</th><th></th></tr>
    @for (r of rentals; track r.id) {
      <tr>
        <td>{{ r.id }}</td><td>{{ r.customer }}<br><small class="muted">{{ r.customerPhone }}</small></td>
        <td>{{ r.dress }}<br><small class="muted">{{ r.dressBarcode }}</small></td>
        <td>{{ r.startDate }} → {{ r.endDate }}</td><td>{{ r.rentAmount | money }}</td>
        <td><span class="badge" [class]="'st-' + r.status">{{ r.status }}</span>
          @if (r.isOverdue) { <span class="badge danger">{{ r.lateDays }} days late</span> }
          @if (r.status === 'Reserved' && !r.isPaid) { <span class="badge warn">Unpaid</span> }
          @if (r.bookedOnline) { <span class="badge">Online</span> }</td>
        <td><a class="btn ghost sm" [routerLink]="['/admin/rentals', r.id]">Open</a></td>
      </tr>
    } @empty { <tr><td colspan="7" class="muted">No rentals found.</td></tr> }
  </table>`,
})
export class RentalsListComponent implements OnInit {
  private api = inject(Api);
  auth = inject(AuthService);
  rentals: any[] = []; search = ''; status = ''; overdue = false; err = '';
  ngOnInit() { this.load(); }
  load() {
    this.api.get<any[]>('/rentals', { search: this.search, status: this.status, overdue: this.overdue || null })
      .subscribe({ next: r => this.rentals = r, error: e => this.err = errMsg(e) });
  }
}
