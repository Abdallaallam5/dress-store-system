import { Component, OnInit, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Api, AuthService, MoneyPipe, errMsg, todayIso } from '../../core/core';

@Component({
  selector: 'app-promotions',
  imports: [FormsModule],
  template: `
  <header class="page-head">
    <h1>Promotions</h1>
    @if (canEdit) { <button class="btn" (click)="form = { title: '', description: '', discountPercent: 10, startDate: today, endDate: today }">+ New promotion</button> }
  </header>
  @if (form) {
    <form class="card" (ngSubmit)="save()">
      <div class="grid3">
        <label>Title<input [(ngModel)]="form.title" name="t" required></label>
        <label>Discount %<input type="number" min="0" max="90" [(ngModel)]="form.discountPercent" name="p"></label>
        <span></span>
        <label>Starts<input type="date" [(ngModel)]="form.startDate" name="s"></label>
        <label>Ends<input type="date" [(ngModel)]="form.endDate" name="e"></label>
      </div>
      <label>Description<input [(ngModel)]="form.description" name="d"></label>
      @if (err) { <p class="error">{{ err }}</p> }
      <div class="row"><button class="btn">Save</button><button type="button" class="btn ghost" (click)="form = null">Cancel</button></div>
    </form>
  }
  <table class="table">
    <tr><th>Title</th><th>Discount</th><th>Period</th><th>State</th><th>Sales using it</th><th>By</th><th></th></tr>
    @for (p of list; track p.id) {
      <tr><td><b>{{ p.title }}</b><br><small class="muted">{{ p.description }}</small></td><td>{{ p.discountPercent }}%</td>
        <td>{{ p.startDate }} → {{ p.endDate }}</td><td><span class="badge" [class]="'st-' + p.state">{{ p.state }}</span></td>
        <td>{{ p.sales }}</td><td>{{ p.createdBy }}</td>
        <td class="actions">@if (canEdit) { <button class="btn ghost sm" (click)="edit(p)">Edit</button><button class="btn ghost sm" (click)="remove(p)">End / delete</button> }</td></tr>
    } @empty { <tr><td colspan="7" class="muted">No promotions yet.</td></tr> }
  </table>`,
})
export class PromotionsComponent implements OnInit {
  private api = inject(Api);
  private auth = inject(AuthService);
  list: any[] = []; form: any = null; err = ''; today = todayIso();
  get canEdit() { return this.auth.has('Manager', 'Sales'); }
  ngOnInit() { this.load(); }
  load() { this.api.get<any[]>('/promotions').subscribe({ next: l => this.list = l, error: e => this.err = errMsg(e) }); }
  save() {
    this.err = '';
    const req = this.form.id ? this.api.put('/promotions/' + this.form.id, this.form) : this.api.post('/promotions', this.form);
    req.subscribe({ next: () => { this.form = null; this.load(); }, error: e => this.err = errMsg(e) });
  }
  edit(p: any) { this.err = ''; this.form = { ...p }; }
  remove(p: any) { if (confirm('End or delete this promotion?')) this.api.delete('/promotions/' + p.id).subscribe({ next: () => this.load(), error: e => this.err = errMsg(e) }); }
}

@Component({
  selector: 'app-employees',
  imports: [FormsModule, MoneyPipe],
  template: `
  <header class="page-head">
    <h1>Employees</h1>
    <button class="btn" (click)="form = { role: 'Cashier', salary: 0, hireDate: today, isActive: true }">+ Add employee</button>
  </header>
  @if (form) {
    <form class="card" (ngSubmit)="save()">
      <div class="grid3">
        <label>Name<input [(ngModel)]="form.name" name="n" required></label>
        <label>Email (login)<input type="email" [(ngModel)]="form.email" name="e" required></label>
        <label>Phone<input [(ngModel)]="form.phone" name="ph" required></label>
        <label>Role<select [(ngModel)]="form.role" name="r"><option>Manager</option><option>Cashier</option><option>Tailor</option><option>Sales</option></select></label>
        <label>Salary<input type="number" min="0" [(ngModel)]="form.salary" name="s"></label>
        <label>Hire date<input type="date" [(ngModel)]="form.hireDate" name="h"></label>
        <label>{{ form.id ? 'New password (optional)' : 'Password' }}<input type="password" [(ngModel)]="form.password" name="pw" autocomplete="new-password"></label>
        <label class="check"><input type="checkbox" [(ngModel)]="form.isActive" name="a"> Active</label>
      </div>
      @if (err) { <p class="error">{{ err }}</p> }
      <div class="row"><button class="btn">Save</button><button type="button" class="btn ghost" (click)="form = null">Cancel</button></div>
    </form>
  }
  <table class="table">
    <tr><th>Name</th><th>Role</th><th>Email</th><th>Phone</th><th>Salary</th><th>Hired</th><th>Status</th><th></th></tr>
    @for (e of list; track e.id) {
      <tr [class.muted]="!e.isActive"><td><b>{{ e.name }}</b></td><td>{{ e.role }}</td><td>{{ e.email }}</td><td>{{ e.phone }}</td>
        <td>{{ e.salary | money }}</td><td>{{ e.hireDate }}</td><td>{{ e.isActive ? 'Active' : 'Deactivated' }}</td>
        <td><button class="btn ghost sm" (click)="edit(e)">Edit</button></td></tr>
    }
  </table>
  <p class="muted">Monthly payroll: <b>{{ payroll | money }}</b></p>`,
})
export class EmployeesComponent implements OnInit {
  private api = inject(Api);
  list: any[] = []; form: any = null; err = ''; today = todayIso();
  edit(e: any) { this.err = ''; this.form = { ...e, password: '' }; }
  get payroll() { return this.list.filter(e => e.isActive).reduce((s, e) => s + e.salary, 0); }
  ngOnInit() { this.load(); }
  load() { this.api.get<any[]>('/employees').subscribe({ next: l => this.list = l, error: e => this.err = errMsg(e) }); }
  save() {
    this.err = '';
    const body = { ...this.form, password: this.form.password || null };
    const req = this.form.id ? this.api.put('/employees/' + this.form.id, body) : this.api.post('/employees', body);
    req.subscribe({ next: () => { this.form = null; this.load(); }, error: e => this.err = errMsg(e) });
  }
}

@Component({
  selector: 'app-payments',
  imports: [FormsModule, DatePipe, MoneyPipe],
  template: `
  <header class="page-head"><h1>Payments</h1></header>
  <div class="filters">
    <label class="inline">From <input type="date" [(ngModel)]="f.from" name="f"></label>
    <label class="inline">To <input type="date" [(ngModel)]="f.to" name="t"></label>
    <select [(ngModel)]="f.method" name="m"><option value="">All methods</option><option>Cash</option><option>Card</option></select>
    <select [(ngModel)]="f.type" name="ty"><option value="">All types</option><option>Rent</option><option>Deposit</option><option>Sale</option><option>Fine</option><option>Refund</option></select>
    <button class="btn ghost" (click)="load()">Show</button>
  </div>
  @if (err) { <p class="error">{{ err }}</p> }
  @if (data) {
    <div class="kpis small">
      <div class="kpi"><span>Received</span><b>{{ data.incoming | money }}</b></div>
      <div class="kpi"><span>Refunded</span><b>{{ data.refunds | money }}</b></div>
      <div class="kpi"><span>Net cash</span><b>{{ data.net | money }}</b></div>
    </div>
    <table class="table">
      <tr><th>Date</th><th>Type</th><th>Method</th><th>Amount</th><th>Customer</th><th>For</th><th>Reference</th><th>By</th></tr>
      @for (p of data.payments; track p.id) {
        <tr><td>{{ p.paidAt | date:'d MMM y HH:mm' }}</td><td>{{ p.type }}</td><td>{{ p.method }}</td>
          <td [class.danger-text]="p.type === 'Refund'">{{ p.type === 'Refund' ? '−' : '' }}{{ p.amount | money }}</td>
          <td>{{ p.customer }}</td><td>{{ p.rentalId ? 'Rental #' + p.rentalId : p.saleId ? 'Sale #' + p.saleId : '' }}</td>
          <td><small>{{ p.reference }}</small></td><td>{{ p.receivedBy }}</td></tr>
      } @empty { <tr><td colspan="8" class="muted">No payments in this period.</td></tr> }
    </table>
    <p class="muted small">Payments cannot be edited or deleted; corrections are made with refunds so the record stays auditable.</p>
  }`,
})
export class PaymentsComponent implements OnInit {
  private api = inject(Api);
  f: any = { from: todayIso(-30), to: todayIso(), method: '', type: '' }; data: any = null; err = '';
  ngOnInit() { this.load(); }
  load() { this.api.get('/payments', this.f).subscribe({ next: d => this.data = d, error: e => this.err = errMsg(e) }); }
}
