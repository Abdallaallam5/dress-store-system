import { Component, OnInit, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, AuthService, MoneyPipe, SpacedPipe, errMsg } from '../../core/core';

@Component({
  selector: 'app-customers-admin',
  imports: [FormsModule, RouterLink, DatePipe, MoneyPipe, SpacedPipe],
  template: `
  <header class="page-head">
    <h1>Customers</h1>
    @if (auth.has('Manager', 'Cashier')) { <button class="btn" (click)="form = {}">+ Add customer</button> }
  </header>

  @if (form) {
    <form class="card" (ngSubmit)="save()">
      <h3>{{ form.id ? 'Edit customer' : 'New customer' }}</h3>
      <div class="grid3">
        <label>Name<input [(ngModel)]="form.name" name="name" required></label>
        <label>Phone<input [(ngModel)]="form.phone" name="phone" required></label>
        <label>Email<input type="email" [(ngModel)]="form.email" name="email"></label>
        <label>National ID<input [(ngModel)]="form.nationalId" name="nationalId"></label>
        <label class="span2">Address<input [(ngModel)]="form.address" name="address"></label>
      </div>
      @if (err) { <p class="error">{{ err }}</p> }
      <div class="row"><button class="btn">Save</button><button type="button" class="btn ghost" (click)="form = null">Cancel</button></div>
    </form>
  }

  <div class="filters">
    <input placeholder="Search name, phone or email" [(ngModel)]="search" (keyup.enter)="load()" name="s">
    <button class="btn ghost" (click)="load()">Search</button>
  </div>

  <div class="two wide-left">
    <table class="table">
      <tr><th>Name</th><th>Phone</th><th>Rentals</th><th>Purchases</th><th>Balance</th><th>Online</th><th></th></tr>
      @for (c of customers; track c.id) {
        <tr [class.sel]="detail?.id === c.id">
          <td><a href="" (click)="$event.preventDefault(); open(c.id)"><b>{{ c.name }}</b></a></td><td>{{ c.phone }}</td>
          <td>{{ c.rentals }}</td><td>{{ c.purchases }}</td>
          <td [class.danger-text]="c.balance > 0">{{ c.balance | money }}</td><td>{{ c.hasAccount ? 'Yes' : '—' }}</td>
          <td>@if (auth.has('Manager', 'Cashier')) { <button class="btn ghost sm" (click)="edit(c)">Edit</button> }</td>
        </tr>
      } @empty { <tr><td colspan="7" class="muted">No customers found.</td></tr> }
    </table>

    @if (detail) {
      <div class="card">
        <h3>{{ detail.name }}</h3>
        <p class="muted">{{ detail.phone }} · {{ detail.email || 'no email' }} · {{ detail.address || '' }}</p>
        <h4>Rentals</h4>
        @for (r of detail.rentals; track r.id) {
          <p><a [routerLink]="['/admin/rentals', r.id]">#{{ r.id }}</a> {{ r.dress }} · {{ r.startDate }} → {{ r.endDate }} · <span class="badge" [class]="'st-' + r.status">{{ r.status }}</span>
            @if (r.fineAmount > 0) { · fine {{ r.fineAmount | money }} }</p>
        } @empty { <p class="muted">None</p> }
        <h4>Purchases</h4>
        @for (s of detail.sales; track s.id) { <p>#{{ s.id }} · {{ s.saleDate | date:'d MMM y' }} · {{ s.dresses.join(', ') }} · {{ s.total | money }}</p> } @empty { <p class="muted">None</p> }
        <h4>Fittings</h4>
        @for (f of detail.fittings; track f.id) { <p>{{ f.dateTime | date:'d MMM y HH:mm' }} · {{ f.dress }} · {{ f.status | spaced }}</p> } @empty { <p class="muted">None</p> }
      </div>
    }
  </div>`,
})
export class CustomersAdminComponent implements OnInit {
  private api = inject(Api);
  auth = inject(AuthService);
  customers: any[] = []; search = ''; form: any = null; detail: any = null; err = '';

  ngOnInit() { this.load(); }
  load() { this.api.get<any[]>('/customers', { search: this.search }).subscribe({ next: c => this.customers = c, error: e => this.err = errMsg(e) }); }
  edit(c: any) { this.err = ''; this.form = { ...c }; }
  open(id: number) { this.api.get('/customers/' + id).subscribe(d => this.detail = d); }
  save() {
    this.err = '';
    const req = this.form.id ? this.api.put('/customers/' + this.form.id, this.form) : this.api.post('/customers', this.form);
    req.subscribe({ next: () => { this.form = null; this.load(); }, error: e => this.err = errMsg(e) });
  }
}
