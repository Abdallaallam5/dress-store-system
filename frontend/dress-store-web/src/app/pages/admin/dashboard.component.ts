import { Component, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, MoneyPipe, SpacedPipe, errMsg } from '../../core/core';

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, MoneyPipe, SpacedPipe],
  template: `
  <header class="page-head"><h1>Dashboard</h1><button class="btn ghost" (click)="load()">Refresh</button></header>
  @if (err) { <p class="error">{{ err }}</p> }
  @if (d) {
    <div class="kpis">
      <div class="kpi"><span>Revenue today</span><b>{{ d.todayRevenue | money }}</b></div>
      <div class="kpi"><span>Revenue this month</span><b>{{ d.monthRevenue | money }}</b><small>Rentals {{ d.monthRentals | money }} · Sales {{ d.monthSales | money }}</small></div>
      <div class="kpi"><span>Active rentals</span><b>{{ d.activeRentals }}</b></div>
      <div class="kpi" [class.alert]="d.overdueCount > 0"><span>Overdue returns</span><b>{{ d.overdueCount }}</b></div>
      <div class="kpi"><span>Fittings today</span><b>{{ d.fittingsToday }}</b></div>
      <div class="kpi"><span>Open alteration jobs</span><b>{{ d.openAlterations }}</b></div>
      <div class="kpi"><span>Unpaid customer balances</span><b>{{ d.outstandingBalance | money }}</b></div>
    </div>

    <div class="two">
      <div class="card">
        <h3>Revenue by month (rentals + sales)</h3>
        <div class="bars">
          @for (m of d.revenueByMonth; track m.month) {
            <div class="bar-col">
              <div class="bar-stack" [style.height.px]="h(m.rentals + m.sales)" [attr.title]="(m.rentals + m.sales | money)">
                <div class="bar-sales" [style.height.%]="pct(m.sales, m.rentals + m.sales)"></div>
              </div>
              <span class="bar-val">{{ (m.rentals + m.sales) | money }}</span>
              <span class="bar-lbl">{{ m.month }}</span>
            </div>
          }
        </div>
        <p class="legend"><span class="sw rent"></span> Rentals and fines <span class="sw sale"></span> Sales</p>
      </div>
      <div class="card">
        <h3>Most rented dresses</h3>
        <table class="table">
          <tr><th>Dress</th><th>Rentals</th><th>Rent revenue</th></tr>
          @for (t of d.topDresses; track t.dressId) { <tr><td>{{ t.name }}</td><td>{{ t.rentals }}</td><td>{{ t.revenue | money }}</td></tr> }
          @empty { <tr><td colspan="3" class="muted">No rentals yet.</td></tr> }
        </table>
        <h3>Dresses by status</h3>
        <p>@for (s of d.dressesByStatus; track s.status) { <span class="chip">{{ s.status | spaced }}: {{ s.count }}</span> }</p>
      </div>
    </div>

    <div class="two">
      <div class="card">
        <h3>Overdue returns</h3>
        <table class="table">
          <tr><th>#</th><th>Customer</th><th>Dress</th><th>Due</th></tr>
          @for (o of d.overdue; track o.id) { <tr><td><a [routerLink]="['/admin/rentals', o.id]">{{ o.id }}</a></td><td>{{ o.customer }}<br><small class="muted">{{ o.phone }}</small></td><td>{{ o.dress }}</td><td class="danger-text">{{ o.endDate }}</td></tr> }
          @empty { <tr><td colspan="4" class="muted">Nothing overdue.</td></tr> }
        </table>
      </div>
      <div class="card">
        <h3>Pickups in the next 7 days</h3>
        <table class="table">
          <tr><th>#</th><th>Customer</th><th>Dress</th><th>Date</th><th>Paid</th></tr>
          @for (p of d.upcomingPickups; track p.id) { <tr><td><a [routerLink]="['/admin/rentals', p.id]">{{ p.id }}</a></td><td>{{ p.customer }}</td><td>{{ p.dress }}</td><td>{{ p.startDate }}</td><td>{{ p.isPaid ? 'Yes' : 'No' }}</td></tr> }
          @empty { <tr><td colspan="5" class="muted">No pickups this week.</td></tr> }
        </table>
      </div>
    </div>
  }`,
})
export class DashboardComponent implements OnInit {
  private api = inject(Api);
  d: any = null; err = ''; max = 1;

  ngOnInit() { this.load(); }
  load() {
    this.api.get('/dashboard').subscribe({
      next: d => { this.d = d; this.max = Math.max(1, ...d.revenueByMonth.map((m: any) => m.rentals + m.sales)); },
      error: e => this.err = errMsg(e),
    });
  }
  h(v: number) { return Math.max(4, Math.round((v / this.max) * 180)); }
  pct(part: number, total: number) { return total ? Math.round(part / total * 100) : 0; }
}
