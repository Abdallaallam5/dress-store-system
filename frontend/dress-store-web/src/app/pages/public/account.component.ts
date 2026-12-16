import { Component, Input, OnInit, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Api, MoneyPipe, SpacedPipe, errMsg } from '../../core/core';

@Component({
  selector: 'app-account',
  imports: [RouterLink, DatePipe, MoneyPipe, SpacedPipe],
  template: `
  <section class="container">
    <h1>My bookings</h1>
    @if (reserved) { <p class="ok">Your reservation is saved. Pay at the store when you pick up the dress.</p> }
    @if (err) { <p class="error">{{ err }}</p> }

    <h2>Rentals</h2>
    <table class="table">
      <tr><th>#</th><th>Dress</th><th>Dates</th><th>Rent</th><th>Deposit</th><th>Status</th><th></th></tr>
      @for (r of rentals; track r.id) {
        <tr>
          <td>{{ r.id }}</td><td><a [routerLink]="['/dresses', r.dressId]">{{ r.dress }}</a></td>
          <td>{{ r.startDate }} → {{ r.endDate }}</td><td>{{ r.rentAmount | money }}</td><td>{{ r.depositAmount | money }}</td>
          <td><span class="badge" [class]="'st-' + r.status">{{ r.status }}</span>
            @if (r.status === 'Reserved' && !r.isPaid) { <span class="badge warn">Pay at store</span> }
            @if (r.isOverdue) { <span class="badge danger">Overdue</span> }
            @if (r.balanceDue > 0) { <span class="badge danger">You owe {{ r.balanceDue | money }}</span> }</td>
          <td>@if (r.status === 'Reserved' && !r.isPaid) { <button class="btn ghost sm" (click)="cancelRental(r)">Cancel</button> }</td>
        </tr>
      } @empty { <tr><td colspan="7" class="muted">No rentals yet. <a routerLink="/">Browse the collection</a>.</td></tr> }
    </table>

    <h2>Fittings</h2>
    <table class="table">
      <tr><th>Dress</th><th>Date</th><th>Status</th><th>Alterations</th><th></th></tr>
      @for (f of fittings; track f.id) {
        <tr>
          <td>{{ f.dress }}</td><td>{{ f.dateTime | date:'EEE d MMM y, HH:mm' }}</td>
          <td><span class="badge" [class]="'st-' + f.status">{{ f.status | spaced }}</span></td>
          <td>@for (a of f.alterations; track a.id) { <div>{{ a.description }} — {{ a.status | spaced }}</div> }</td>
          <td>@if (f.status === 'Booked') { <button class="btn ghost sm" (click)="cancelFitting(f)">Cancel</button> }</td>
        </tr>
      } @empty { <tr><td colspan="5" class="muted">No fittings booked.</td></tr> }
    </table>
  </section>`,
})
export class AccountComponent implements OnInit {
  private api = inject(Api);
  @Input() reserved = '';
  rentals: any[] = []; fittings: any[] = []; err = '';

  ngOnInit() { this.load(); }
  load() {
    this.api.get<any[]>('/rentals/mine').subscribe({ next: r => this.rentals = r, error: e => this.err = errMsg(e) });
    this.api.get<any[]>('/fittings/mine').subscribe({ next: f => this.fittings = f, error: e => this.err = errMsg(e) });
  }
  cancelRental(r: any) {
    if (!confirm('Cancel this reservation?')) return;
    this.api.post(`/rentals/${r.id}/cancel`).subscribe({ next: () => this.load(), error: e => this.err = errMsg(e) });
  }
  cancelFitting(f: any) {
    if (!confirm('Cancel this fitting?')) return;
    this.api.put(`/fittings/${f.id}/status`, { status: 'Cancelled' }).subscribe({ next: () => this.load(), error: e => this.err = errMsg(e) });
  }
}
