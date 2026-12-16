import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, AuthService, Dress, MoneyPipe, SpacedPipe, errMsg } from '../../core/core';

const EMPTY = { name: '', category: 'Wedding', size: '', color: '', description: '', imageUrl: '', barcode: '', salePrice: 0, rentPrice: 0, depositAmount: 0, forSale: true, forRent: true, status: 'Available' };

@Component({
  selector: 'app-dresses-admin',
  imports: [FormsModule, MoneyPipe, SpacedPipe],
  template: `
  <header class="page-head">
    <h1>Dresses</h1>
    @if (canEdit) { <button class="btn" (click)="edit(null)">+ Add dress</button> }
  </header>

  @if (form) {
    <form class="card" (ngSubmit)="save()">
      <h3>{{ form.id ? 'Edit dress' : 'New dress' }}</h3>
      @if (canEdit) {
        <div class="grid3">
          <label>Name<input [(ngModel)]="form.name" name="name" required></label>
          <label>Category
            <input [(ngModel)]="form.category" name="category" list="cats" required>
            <datalist id="cats">@for (c of categories; track c) { <option [value]="c"></option> }</datalist>
          </label>
          <label>Barcode<input [(ngModel)]="form.barcode" name="barcode" placeholder="Empty = automatic"></label>
          <label>Size<input [(ngModel)]="form.size" name="size" required></label>
          <label>Color<input [(ngModel)]="form.color" name="color" required></label>
          <label>Image URL<input [(ngModel)]="form.imageUrl" name="imageUrl" placeholder="https://…"></label>
          <label>Sale price<input type="number" min="0" [(ngModel)]="form.salePrice" name="salePrice"></label>
          <label>Rent price<input type="number" min="0" [(ngModel)]="form.rentPrice" name="rentPrice"></label>
          <label>Deposit<input type="number" min="0" [(ngModel)]="form.depositAmount" name="depositAmount"></label>
        </div>
        <label>Description<textarea [(ngModel)]="form.description" name="description" rows="2"></textarea></label>
        <div class="row">
          <label class="check"><input type="checkbox" [(ngModel)]="form.forRent" name="forRent"> For rent</label>
          <label class="check"><input type="checkbox" [(ngModel)]="form.forSale" name="forSale"> For sale</label>
        </div>
      }
      <label class="narrow-label">Status
        <select [(ngModel)]="form.status" name="status">
          @for (s of statuses; track s) { <option [value]="s">{{ s | spaced }}</option> }
        </select>
      </label>
      @if (err) { <p class="error">{{ err }}</p> }
      <div class="row"><button class="btn">Save</button><button type="button" class="btn ghost" (click)="form = null">Cancel</button></div>
    </form>
  }

  <div class="filters">
    <input placeholder="Search name, color or barcode" [(ngModel)]="search" (keyup.enter)="load()" name="s">
    <label class="check"><input type="checkbox" [(ngModel)]="includeAll" (change)="load()" name="all"> Show sold and retired</label>
    <button class="btn ghost" (click)="load()">Search</button>
  </div>

  <table class="table">
    <tr><th>Code</th><th>Name</th><th>Category</th><th>Size / color</th><th>Rent</th><th>Deposit</th><th>Sale</th><th>Status</th><th></th></tr>
    @for (d of dresses; track d.id) {
      <tr>
        <td>{{ d.barcode }}</td><td><b>{{ d.name }}</b></td><td>{{ d.category }}</td><td>{{ d.size }} · {{ d.color }}</td>
        <td>{{ d.forRent ? (d.rentPrice | money) : '—' }}</td><td>{{ d.depositAmount | money }}</td><td>{{ d.forSale ? (d.salePrice | money) : '—' }}</td>
        <td><span class="badge" [class]="'st-' + d.status">{{ d.status | spaced }}</span></td>
        <td class="actions">
          @if (canEdit || auth.has('Tailor', 'Cashier')) { <button class="btn ghost sm" (click)="edit(d)">{{ canEdit ? 'Edit' : 'Status' }}</button> }
          @if (auth.has('Manager') && d.status !== 'Retired') { <button class="btn ghost sm" (click)="retire(d)">Remove</button> }
        </td>
      </tr>
    } @empty { <tr><td colspan="9" class="muted">No dresses found.</td></tr> }
  </table>`,
})
export class DressesAdminComponent implements OnInit {
  private api = inject(Api);
  auth = inject(AuthService);
  dresses: Dress[] = []; categories: string[] = []; search = ''; includeAll = false;
  form: any = null; err = '';
  statuses = ['Available', 'Rented', 'InRepair', 'Sold', 'Retired'];
  get canEdit() { return this.auth.has('Manager', 'Sales'); }

  ngOnInit() { this.load(); this.api.get<string[]>('/dresses/categories').subscribe(c => this.categories = c); }
  load() { this.api.get<Dress[]>('/dresses', { search: this.search, includeAll: this.includeAll }).subscribe({ next: d => this.dresses = d, error: e => this.err = errMsg(e) }); }
  edit(d: Dress | null) { this.err = ''; this.form = d ? { ...d } : { ...EMPTY }; window.scrollTo({ top: 0 }); }
  save() {
    this.err = '';
    const body = { ...this.form, barcode: this.form.barcode || null, imageUrl: this.form.imageUrl || null };
    const req = this.form.id ? this.api.put('/dresses/' + this.form.id, body) : this.api.post('/dresses', body);
    req.subscribe({ next: () => { this.form = null; this.load(); }, error: e => this.err = errMsg(e) });
  }
  retire(d: Dress) {
    if (!confirm(`Remove ${d.name}? Dresses with history are kept as Retired.`)) return;
    this.api.delete('/dresses/' + d.id).subscribe({ next: () => this.load(), error: e => this.err = errMsg(e) });
  }
}
