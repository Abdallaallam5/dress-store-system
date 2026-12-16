import { Component, OnInit, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Api, AuthService, Customer, Dress, MoneyPipe, SpacedPipe, errMsg, todayIso } from '../../core/core';
import { CustomerPickerComponent, DressPickerComponent } from '../../shared/pickers.component';

@Component({
  selector: 'app-fittings-admin',
  imports: [FormsModule, DatePipe, SpacedPipe, CustomerPickerComponent, DressPickerComponent],
  template: `
  <header class="page-head">
    <h1>Fittings (prova)</h1>
    @if (auth.has('Manager', 'Cashier', 'Sales')) { <button class="btn" (click)="adding = !adding">+ Book fitting</button> }
  </header>

  @if (adding) {
    <div class="card">
      <h3>New fitting</h3>
      <div class="two">
        <div><h4>Customer</h4><app-customer-picker [(selected)]="customer" /></div>
        <div><h4>Dress</h4><app-dress-picker [(selected)]="dress" /></div>
      </div>
      <div class="row">
        <label>Date and time<input type="datetime-local" [(ngModel)]="at" name="at"></label>
        <label class="grow">Notes<input [(ngModel)]="notes" name="notes"></label>
      </div>
      @if (err) { <p class="error">{{ err }}</p> }
      <button class="btn" (click)="book()" [disabled]="!customer || !dress || !at">Book</button>
    </div>
  }

  <div class="filters">
    <label class="inline">Day <input type="date" [(ngModel)]="day" name="day" (change)="load()"></label>
    <select [(ngModel)]="status" (change)="load()" name="st"><option value="">All</option><option>Booked</option><option>Done</option><option>Cancelled</option><option value="NoShow">No show</option></select>
    <button class="btn ghost" (click)="day = ''; load()">All days</button>
  </div>

  <table class="table">
    <tr><th>Time</th><th>Customer</th><th>Dress</th><th>Notes</th><th>Status</th><th>Alterations</th><th></th></tr>
    @for (f of fittings; track f.id) {
      <tr>
        <td>{{ f.dateTime | date:'EEE d MMM, HH:mm' }}</td><td>{{ f.customer }}<br><small class="muted">{{ f.customerPhone }}</small></td>
        <td>{{ f.dress }}</td><td>{{ f.notes }}</td><td><span class="badge" [class]="'st-' + f.status">{{ f.status | spaced }}</span></td>
        <td>@for (a of f.alterations; track a.id) { <div><small>{{ a.description }} · {{ a.status | spaced }}</small></div> }</td>
        <td class="actions">
          @if (f.status === 'Booked') {
            <button class="btn ghost sm" (click)="set(f, 'Done')">Done</button>
            <button class="btn ghost sm" (click)="set(f, 'NoShow')">No show</button>
            <button class="btn ghost sm" (click)="set(f, 'Cancelled')">Cancel</button>
          }
          <button class="btn ghost sm" (click)="altFor = f; alt = { description: '', cost: 0, dueDate: due, tailorId: null }">+ Alteration</button>
        </td>
      </tr>
      @if (altFor?.id === f.id) {
        <tr><td colspan="7">
          <div class="row wrap">
            <input class="grow" placeholder="What to change (shorten hem, take in waist…)" [(ngModel)]="alt.description" name="ad">
            <label>Cost<input type="number" min="0" [(ngModel)]="alt.cost" name="ac" class="narrow"></label>
            <label>Due<input type="date" [(ngModel)]="alt.dueDate" name="add"></label>
            <select [(ngModel)]="alt.tailorId" name="at2"><option [ngValue]="null">Any tailor</option>@for (t of tailors; track t.id) { <option [ngValue]="t.id">{{ t.name }}</option> }</select>
            <button class="btn sm" (click)="addAlteration(f)">Save</button><button class="btn ghost sm" (click)="altFor = null">Cancel</button>
          </div>
        </td></tr>
      }
    } @empty { <tr><td colspan="7" class="muted">No fittings.</td></tr> }
  </table>`,
})
export class FittingsAdminComponent implements OnInit {
  private api = inject(Api);
  auth = inject(AuthService);
  fittings: any[] = []; tailors: any[] = []; day = todayIso(); status = ''; err = '';
  adding = false; customer: Customer | null = null; dress: Dress | null = null; at = ''; notes = '';
  altFor: any = null; alt: any = {}; due = todayIso(5);

  ngOnInit() { this.load(); this.api.get<any[]>('/alterations/tailors').subscribe(t => this.tailors = t); }
  load() { this.api.get<any[]>('/fittings', { date: this.day, status: this.status }).subscribe({ next: f => this.fittings = f, error: e => this.err = errMsg(e) }); }
  book() {
    this.err = '';
    this.api.post('/fittings', { customerId: this.customer!.id, dressId: this.dress!.id, dateTime: this.at, notes: this.notes }).subscribe({
      next: () => { this.adding = false; this.customer = null; this.dress = null; this.at = ''; this.notes = ''; this.load(); },
      error: e => this.err = errMsg(e),
    });
  }
  set(f: any, status: string) { this.api.put(`/fittings/${f.id}/status`, { status }).subscribe({ next: () => this.load(), error: e => this.err = errMsg(e) }); }
  addAlteration(f: any) {
    if (!this.alt.description) return;
    this.api.post('/alterations', { ...this.alt, dressId: f.dressId, appointmentId: f.id }).subscribe({
      next: () => { this.altFor = null; this.load(); }, error: e => this.err = errMsg(e),
    });
  }
}

@Component({
  selector: 'app-alterations',
  imports: [FormsModule, MoneyPipe, SpacedPipe, DressPickerComponent],
  template: `
  <header class="page-head">
    <h1>Alterations and repairs</h1>
    <button class="btn" (click)="adding = !adding">+ New job</button>
  </header>

  @if (adding) {
    <div class="card">
      <h3>New alteration / repair job</h3>
      <app-dress-picker [(selected)]="dress" />
      <div class="row wrap">
        <input class="grow" placeholder="Description" [(ngModel)]="form.description" name="d">
        <label>Cost<input type="number" min="0" [(ngModel)]="form.cost" name="c" class="narrow"></label>
        <label>Due<input type="date" [(ngModel)]="form.dueDate" name="due"></label>
        <select [(ngModel)]="form.tailorId" name="t"><option [ngValue]="null">Any tailor</option>@for (t of tailors; track t.id) { <option [ngValue]="t.id">{{ t.name }}</option> }</select>
      </div>
      @if (err) { <p class="error">{{ err }}</p> }
      <button class="btn" (click)="create()" [disabled]="!dress || !form.description">Save job</button>
    </div>
  }

  <div class="filters">
    <select [(ngModel)]="status" (change)="load()" name="st"><option value="">All</option><option>Pending</option><option value="InProgress">In progress</option><option>Done</option></select>
    @if (auth.has('Tailor')) { <label class="check"><input type="checkbox" [(ngModel)]="mine" (change)="load()" name="m"> My jobs and unassigned</label> }
  </div>

  <div class="jobs">
    @for (a of jobs; track a.id) {
      <div class="job" [class.late]="a.isLate" [class.done]="a.status === 'Done'">
        <div class="job-head"><b>{{ a.dress }}</b> <small class="muted">{{ a.dressBarcode }}</small>
          <span class="badge" [class]="'st-' + a.status">{{ a.status | spaced }}</span>
          @if (a.rentalId) { <span class="badge warn">Repair · rental #{{ a.rentalId }}</span> }</div>
        <p>{{ a.description }}</p>
        <p class="muted small">Due {{ a.dueDate }}@if (a.isLate) { <span class="danger-text"> · late</span> } · {{ a.tailor || 'unassigned' }}@if (a.customer) { · for {{ a.customer }} } · {{ a.cost | money }}</p>
        @if (auth.has('Manager', 'Tailor')) {
          <div class="row">
            @if (a.status === 'Pending') { <button class="btn sm" (click)="set(a, 'InProgress')">Start</button> }
            @if (a.status === 'InProgress' || a.status === 'Pending') { <button class="btn ghost sm" (click)="set(a, 'Done')">Mark done</button> }
          </div>
        }
      </div>
    } @empty { <p class="muted">No jobs.</p> }
  </div>`,
})
export class AlterationsComponent implements OnInit {
  private api = inject(Api);
  auth = inject(AuthService);
  jobs: any[] = []; tailors: any[] = []; status = ''; mine = false; err = '';
  adding = false; dress: Dress | null = null; form: any = { description: '', cost: 0, dueDate: todayIso(3), tailorId: null };

  ngOnInit() { this.mine = this.auth.has('Tailor'); this.load(); this.api.get<any[]>('/alterations/tailors').subscribe(t => this.tailors = t); }
  load() { this.api.get<any[]>('/alterations', { status: this.status, mine: this.mine || null }).subscribe({ next: j => this.jobs = j, error: e => this.err = errMsg(e) }); }
  set(a: any, status: string) { this.api.put(`/alterations/${a.id}/status`, { status }).subscribe({ next: () => this.load(), error: e => this.err = errMsg(e) }); }
  create() {
    this.err = '';
    this.api.post('/alterations', { ...this.form, dressId: this.dress!.id }).subscribe({
      next: () => { this.adding = false; this.dress = null; this.form = { description: '', cost: 0, dueDate: todayIso(3), tailorId: null }; this.load(); },
      error: e => this.err = errMsg(e),
    });
  }
}
