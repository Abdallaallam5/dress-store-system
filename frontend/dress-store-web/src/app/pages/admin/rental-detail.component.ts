import { Component, Input, OnChanges, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, AuthService, MoneyPipe, SpacedPipe, errMsg } from '../../core/core';

/** Rental contract: payment, pickup, cancellation and UC-02 Return Dress. */
@Component({
  selector: 'app-rental-detail',
  imports: [FormsModule, RouterLink, DatePipe, MoneyPipe, SpacedPipe],
  template: `
  <a routerLink="/admin/rentals" class="back no-print">← All rentals</a>
  @if (err) { <p class="error">{{ err }}</p> }
  @if (r) {
    <header class="page-head">
      <h1>Rental #{{ r.id }} <span class="badge" [class]="'st-' + r.status">{{ r.status }}</span>
        @if (r.isOverdue) { <span class="badge danger">{{ r.lateDays }} days late</span> }</h1>
      <button class="btn ghost no-print" (click)="print()">Print contract / invoice</button>
    </header>

    <div class="two">
      <div class="card">
        <h3>Contract</h3>
        <dl class="dl">
          <dt>Customer</dt><dd>{{ r.customer }} · {{ r.customerPhone }}</dd>
          <dt>Dress</dt><dd>{{ r.dress }} ({{ r.dressBarcode }})</dd>
          <dt>Dates</dt><dd>{{ r.startDate }} → {{ r.endDate }}</dd>
          <dt>Picked up</dt><dd>{{ r.pickupDate || '—' }}</dd>
          <dt>Returned</dt><dd>{{ r.returnDate || '—' }}</dd>
          <dt>Rent</dt><dd>{{ r.rentAmount | money }}</dd>
          <dt>Deposit</dt><dd>{{ r.depositAmount | money }}</dd>
          @if (r.status === 'Returned') {
            <dt>Fine</dt><dd>{{ r.fineAmount | money }}</dd>
            <dt>Refunded</dt><dd>{{ r.refundAmount | money }}</dd>
            <dt>Customer owes</dt><dd [class.danger-text]="r.balanceDue > 0">{{ r.balanceDue | money }}</dd>
          }
          <dt>Paid</dt><dd>{{ r.isPaid ? 'Yes' : 'No' }}@if (r.bookedOnline) { · booked online }</dd>
          <dt>Cashier</dt><dd>{{ r.cashier || '—' }}</dd>
        </dl>
        @if (r.inspection) {
          <h4>Return inspection</h4>
          <p>{{ r.inspection.condition | spaced }} · late {{ r.inspection.lateDays }} days ({{ r.inspection.lateFine | money }}) · damage {{ r.inspection.damageCost | money }}
            @if (r.inspection.tailor) { · by {{ r.inspection.tailor }} }</p>
          @if (r.inspection.notes) { <p class="muted">{{ r.inspection.notes }}</p> }
        }
      </div>

      <div class="card">
        <h3>Payments</h3>
        <table class="table">
          <tr><th>Date</th><th>Type</th><th>Method</th><th>Amount</th><th>Reference</th></tr>
          @for (p of r.payments; track p.id) {
            <tr><td>{{ p.paidAt | date:'d MMM y HH:mm' }}</td><td>{{ p.type }}</td><td>{{ p.method }}</td>
              <td [class.danger-text]="p.type === 'Refund'">{{ p.type === 'Refund' ? '−' : '' }}{{ p.amount | money }}</td><td><small>{{ p.reference }}</small></td></tr>
          } @empty { <tr><td colspan="5" class="muted">No payments yet.</td></tr> }
        </table>

        <div class="no-print">
          @if (counter && r.status === 'Reserved' && !r.isPaid) {
            <h4>Take payment ({{ r.rentAmount + r.depositAmount | money }})</h4>
            <div class="row">
              <select [(ngModel)]="payMethod" name="pm"><option>Cash</option><option>Card</option></select>
              @if (payMethod === 'Card') { <input placeholder="Last 4" [(ngModel)]="last4" name="l4" maxlength="4" class="narrow"> }
              <button class="btn" (click)="pay()">Pay</button>
            </div>
          }
          <div class="row">
            @if (counter && r.status === 'Reserved' && r.isPaid) { <button class="btn" (click)="act('pickup')">Hand over dress (pickup)</button> }
            @if (counter && r.status === 'Reserved') { <button class="btn ghost" (click)="cancel()">Cancel reservation</button> }
          </div>
        </div>
      </div>
    </div>

    @if (r.status === 'Active') {
      <div class="card no-print">
        <h3>Return the dress</h3>
        <div class="grid3">
          <label>Condition
            <select [(ngModel)]="ret.condition" name="cond" (change)="preview()">
              <option value="Good">Good</option><option value="MinorDamage">Minor damage</option><option value="MajorDamage">Major damage</option>
            </select>
          </label>
          <label>Damage cost<input type="number" min="0" [(ngModel)]="ret.damageCost" name="dc" (change)="preview()" [disabled]="ret.condition === 'Good'"></label>
          <label>Inspected by
            <select [(ngModel)]="ret.tailorId" name="tl">
              <option [ngValue]="null">—</option>
              @for (t of tailors; track t.id) { <option [ngValue]="t.id">{{ t.name }}</option> }
            </select>
          </label>
        </div>
        <label>Inspection notes<input [(ngModel)]="ret.notes" name="notes" placeholder="Stains, torn hem, missing beads…"></label>
        @if (pv) {
          <div class="settle">
            <span>Late {{ pv.lateDays }} days × {{ pv.finePerDay | money }} = {{ pv.lateFine | money }}</span>
            <span>Damage {{ pv.damageCost | money }}</span>
            <span>Total fine <b>{{ pv.fine | money }}</b></span>
            <span>Deposit {{ pv.deposit | money }}</span>
            <span class="ok">Refund <b>{{ pv.refund | money }}</b></span>
            @if (pv.balanceDue > 0) { <span class="danger-text">Customer must pay <b>{{ pv.balanceDue | money }}</b></span> }
          </div>
          @if (pv.balanceDue > 0) {
            <div class="row">
              <label>Collect the rest now
                <select [(ngModel)]="ret.balanceMethod" name="bm"><option [ngValue]="null">No — keep as balance</option><option value="Cash">Cash</option><option value="Card">Card</option></select>
              </label>
              @if (ret.balanceMethod === 'Card') { <label>Last 4<input [(ngModel)]="ret.cardLast4" name="rl4" maxlength="4" class="narrow"></label> }
            </div>
          }
        }
        <button class="btn big" (click)="doReturn()">Confirm return</button>
      </div>
    }
    @if (msg) { <p class="ok">{{ msg }}</p> }
  }`,
})
export class RentalDetailComponent implements OnChanges {
  private api = inject(Api);
  private auth = inject(AuthService);
  @Input() id!: string;
  r: any = null; err = ''; msg = ''; tailors: any[] = []; pv: any = null;
  payMethod = 'Cash'; last4 = '';
  ret: any = { condition: 'Good', damageCost: 0, notes: '', tailorId: null, balanceMethod: null, cardLast4: '' };
  get counter() { return this.auth.has('Manager', 'Cashier'); }

  ngOnChanges() {
    this.load();
    this.api.get<any[]>('/alterations/tailors').subscribe(t => this.tailors = t);
  }
  load() {
    this.err = '';
    this.api.get('/rentals/' + this.id).subscribe({
      next: r => { this.r = r; if (r.status === 'Active') this.preview(); },
      error: e => this.err = errMsg(e),
    });
  }
  preview() {
    const dc = this.ret.condition === 'Good' ? 0 : (this.ret.damageCost || 0);
    this.api.get(`/rentals/${this.id}/return-preview`, { damageCost: dc }).subscribe(p => this.pv = p);
  }
  pay() {
    this.err = ''; this.msg = '';
    this.api.post(`/rentals/${this.id}/pay`, { method: this.payMethod, cardLast4: this.last4 || null })
      .subscribe({ next: r => { this.r = r; this.msg = 'Payment recorded.'; }, error: e => this.err = errMsg(e) });
  }
  act(action: string) {
    this.err = ''; this.msg = '';
    this.api.post(`/rentals/${this.id}/${action}`).subscribe({ next: r => { this.r = r; this.msg = 'Done.'; if (r.status === 'Active') this.preview(); }, error: e => this.err = errMsg(e) });
  }
  cancel() { if (confirm('Cancel this reservation? Paid amounts are refunded.')) this.act('cancel'); }
  doReturn() {
    this.err = ''; this.msg = '';
    const body = { ...this.ret, damageCost: this.ret.condition === 'Good' ? 0 : (this.ret.damageCost || 0), cardLast4: this.ret.cardLast4 || null };
    this.api.post(`/rentals/${this.id}/return`, body).subscribe({
      next: r => { this.r = r; this.msg = r.refundAmount > 0 ? `Return saved. Refund ${r.refundAmount} to the customer.` : 'Return saved.'; },
      error: e => this.err = errMsg(e),
    });
  }
  print() { window.print(); }
}
