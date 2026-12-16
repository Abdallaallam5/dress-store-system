import { Component, OnInit, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Api, Customer, Dress, MoneyPipe, errMsg, todayIso } from '../../core/core';
import { CustomerPickerComponent, DressPickerComponent } from '../../shared/pickers.component';

/** UC-03 Buy Dress — point of sale. */
@Component({
  selector: 'app-pos',
  imports: [FormsModule, DatePipe, MoneyPipe, CustomerPickerComponent, DressPickerComponent],
  template: `
  <header class="page-head no-print"><h1>Point of sale</h1></header>

  @if (receipt) {
    <div class="card receipt">
      <h2>Maison Dress — Invoice #{{ receipt.id }}</h2>
      <p class="muted">{{ receipt.saleDate | date:'d MMM y, HH:mm' }} · Customer: {{ receipt.customer }} ({{ receipt.customerPhone }}) · Cashier: {{ receipt.cashier }}</p>
      <table class="table">
        <tr><th>Code</th><th>Dress</th><th>Price</th></tr>
        @for (i of receipt.items; track i.dressId) { <tr><td>{{ i.barcode }}</td><td>{{ i.dress }}</td><td>{{ i.unitPrice | money }}</td></tr> }
        <tr><td></td><td>Subtotal</td><td>{{ receipt.subtotal | money }}</td></tr>
        @if (receipt.discount > 0) { <tr><td></td><td>Discount ({{ receipt.promotion }})</td><td>−{{ receipt.discount | money }}</td></tr> }
        <tr class="total"><td></td><td>Total</td><td>{{ receipt.total | money }}</td></tr>
      </table>
      <p>Paid by {{ receipt.payments[0]?.method }} · Ref {{ receipt.payments[0]?.reference }}</p>
      <div class="row no-print"><button class="btn" (click)="print()">Print invoice</button><button class="btn ghost" (click)="reset()">New sale</button></div>
    </div>
  } @else {
    <div class="two">
      <div>
        <div class="card"><h3>Customer</h3><app-customer-picker [(selected)]="customer" /></div>
        <div class="card"><h3>Add dresses (scan barcode or search)</h3><app-dress-picker mode="sale" [multi]="true" (selectedChange)="add($event)" /></div>
      </div>
      <div class="card">
        <h3>Cart</h3>
        <table class="table">
          @for (d of cart; track d.id) {
            <tr><td>{{ d.name }}<br><small class="muted">{{ d.barcode }}</small></td><td>{{ d.salePrice | money }}</td><td><button class="btn ghost sm" (click)="remove(d)">✕</button></td></tr>
          } @empty { <tr><td class="muted">Cart is empty.</td></tr> }
        </table>
        <p>Subtotal <b>{{ subtotal | money }}</b></p>
        @if (promo) {
          <label class="check"><input type="checkbox" [(ngModel)]="usePromo" name="up"> Apply “{{ promo.title }}” (−{{ promo.discountPercent }}%)</label>
          @if (usePromo) { <p>Discount −{{ discount | money }}</p> }
        }
        <p class="grand">Total {{ total | money }}</p>
        <div class="row">
          <label class="check"><input type="radio" name="pm" value="Cash" [(ngModel)]="method"> Cash</label>
          <label class="check"><input type="radio" name="pm" value="Card" [(ngModel)]="method"> Card</label>
          @if (method === 'Card') { <input placeholder="Last 4" [(ngModel)]="last4" name="l4" maxlength="4" class="narrow"> }
        </div>
        @if (err) { <p class="error">{{ err }}</p> }
        <button class="btn big wide" (click)="checkout()" [disabled]="!customer || !cart.length || busy">Checkout</button>
      </div>
    </div>
  }`,
})
export class PosComponent implements OnInit {
  private api = inject(Api);
  customer: Customer | null = null; cart: Dress[] = []; promo: any = null; usePromo = true;
  method = 'Cash'; last4 = ''; err = ''; busy = false; receipt: any = null;

  ngOnInit() { this.api.get('/sales/active-promotion').subscribe(p => this.promo = p); }
  get subtotal() { return this.cart.reduce((s, d) => s + d.salePrice, 0); }
  get discount() { return this.promo && this.usePromo ? Math.round(this.subtotal * this.promo.discountPercent) / 100 : 0; }
  get total() { return this.subtotal - this.discount; }
  add(d: Dress | null) {
    this.err = '';
    if (!d) return;
    if (d.status !== 'Available') { this.err = `${d.name} is ${d.status}.`; return; }
    if (!this.cart.some(x => x.id === d.id)) this.cart = [...this.cart, d];
  }
  remove(d: Dress) { this.cart = this.cart.filter(x => x.id !== d.id); }
  checkout() {
    this.err = ''; this.busy = true;
    this.api.post('/sales', {
      customerId: this.customer!.id, dressIds: this.cart.map(d => d.id), method: this.method,
      cardLast4: this.last4 || null, promotionId: this.promo && this.usePromo ? this.promo.id : null,
    }).subscribe({
      next: s => { this.receipt = s; this.busy = false; },
      error: e => { this.err = errMsg(e); this.busy = false; },
    });
  }
  reset() { this.receipt = null; this.cart = []; this.customer = null; this.last4 = ''; }
  print() { window.print(); }
}

@Component({
  selector: 'app-sales-list',
  imports: [FormsModule, DatePipe, MoneyPipe],
  template: `
  <header class="page-head"><h1>Sales</h1></header>
  <div class="filters">
    <label class="inline">From <input type="date" [(ngModel)]="from" name="f"></label>
    <label class="inline">To <input type="date" [(ngModel)]="to" name="t"></label>
    <button class="btn ghost" (click)="load()">Show</button>
    <span class="grow"></span><b>Total {{ sum | money }}</b>
  </div>
  @if (err) { <p class="error">{{ err }}</p> }
  <table class="table">
    <tr><th>#</th><th>Date</th><th>Customer</th><th>Dresses</th><th>Discount</th><th>Total</th><th>Method</th><th>Cashier</th></tr>
    @for (s of sales; track s.id) {
      <tr><td>{{ s.id }}</td><td>{{ s.saleDate | date:'d MMM y HH:mm' }}</td><td>{{ s.customer }}</td>
        <td>@for (i of s.items; track i.dressId) { <div>{{ i.dress }}</div> }</td>
        <td>{{ s.discount | money }}</td><td><b>{{ s.total | money }}</b></td><td>{{ s.payments[0]?.method }}</td><td>{{ s.cashier }}</td></tr>
    } @empty { <tr><td colspan="8" class="muted">No sales in this period.</td></tr> }
  </table>`,
})
export class SalesListComponent implements OnInit {
  private api = inject(Api);
  sales: any[] = []; from = todayIso(-30); to = todayIso(); err = '';
  get sum() { return this.sales.reduce((s, x) => s + x.total, 0); }
  ngOnInit() { this.load(); }
  load() { this.api.get<any[]>('/sales', { from: this.from, to: this.to }).subscribe({ next: s => this.sales = s, error: e => this.err = errMsg(e) }); }
}
