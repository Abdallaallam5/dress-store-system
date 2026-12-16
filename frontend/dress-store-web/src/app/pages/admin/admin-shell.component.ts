import { Component, OnInit, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService, Role } from '../../core/core';

interface NavItem { path: string; label: string; roles: Role[]; }

export const NAV: NavItem[] = [
  { path: 'dashboard', label: 'Dashboard', roles: ['Manager'] },
  { path: 'rentals/new', label: 'New rental', roles: ['Manager', 'Cashier'] },
  { path: 'rentals', label: 'Rentals & returns', roles: ['Manager', 'Cashier', 'Tailor', 'Sales'] },
  { path: 'pos', label: 'Point of sale', roles: ['Manager', 'Cashier'] },
  { path: 'sales', label: 'Sales', roles: ['Manager', 'Cashier', 'Sales'] },
  { path: 'fittings', label: 'Fittings (prova)', roles: ['Manager', 'Cashier', 'Tailor', 'Sales'] },
  { path: 'alterations', label: 'Alterations', roles: ['Manager', 'Tailor', 'Cashier', 'Sales'] },
  { path: 'dresses', label: 'Dresses', roles: ['Manager', 'Sales', 'Cashier', 'Tailor'] },
  { path: 'customers', label: 'Customers', roles: ['Manager', 'Cashier', 'Sales'] },
  { path: 'promotions', label: 'Promotions', roles: ['Manager', 'Sales'] },
  { path: 'payments', label: 'Payments', roles: ['Manager', 'Cashier'] },
  { path: 'employees', label: 'Employees', roles: ['Manager'] },
];

@Component({
  selector: 'app-admin-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
  <div class="admin">
    <aside class="side">
      <a routerLink="/" class="logo light">Maison <span>Dress</span></a>
      <p class="role-tag">{{ auth.user?.role }}</p>
      <nav>
        @for (n of items; track n.path) {
          <a [routerLink]="n.path" routerLinkActive="on" [routerLinkActiveOptions]="{ exact: n.path === 'rentals' }">{{ n.label }}</a>
        }
      </nav>
      <div class="side-foot">
        <p>{{ auth.user?.name }}</p>
        <button class="btn ghost sm light" (click)="logout()">Log out</button>
      </div>
    </aside>
    <section class="admin-main"><router-outlet /></section>
  </div>`,
})
export class AdminShellComponent {
  auth = inject(AuthService);
  private router = inject(Router);
  get items() { return NAV.filter(n => this.auth.has(...n.roles)); }
  logout() { this.auth.logout(); this.router.navigate(['/login']); }
}

/** Sends each role to the screen it uses most. */
@Component({ selector: 'app-admin-home', template: '' })
export class AdminHomeComponent implements OnInit {
  private auth = inject(AuthService); private router = inject(Router);
  ngOnInit() {
    const home: Record<string, string> = { Manager: 'dashboard', Cashier: 'rentals/new', Tailor: 'alterations', Sales: 'dresses' };
    this.router.navigate(['/admin', ...home[this.auth.user?.role || 'Manager'].split('/')], { replaceUrl: true });
  }
}
