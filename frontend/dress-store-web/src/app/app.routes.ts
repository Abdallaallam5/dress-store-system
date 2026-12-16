import { Routes } from '@angular/router';
import { roleGuard } from './core/core';
import { PublicShellComponent } from './pages/public/public-shell.component';
import { HomeComponent } from './pages/public/home.component';
import { DressDetailComponent } from './pages/public/dress-detail.component';
import { LoginComponent, RegisterComponent } from './pages/public/auth.component';
import { AccountComponent } from './pages/public/account.component';
import { AdminShellComponent, AdminHomeComponent } from './pages/admin/admin-shell.component';
import { DashboardComponent } from './pages/admin/dashboard.component';
import { DressesAdminComponent } from './pages/admin/dresses.component';
import { CustomersAdminComponent } from './pages/admin/customers.component';
import { NewRentalComponent, RentalsListComponent } from './pages/admin/rentals.component';
import { RentalDetailComponent } from './pages/admin/rental-detail.component';
import { PosComponent, SalesListComponent } from './pages/admin/sales.component';
import { FittingsAdminComponent, AlterationsComponent } from './pages/admin/workshop.component';
import { PromotionsComponent, EmployeesComponent, PaymentsComponent } from './pages/admin/management.component';

export const routes: Routes = [
  {
    path: '', component: PublicShellComponent, children: [
      { path: '', component: HomeComponent, title: 'Dress Store' },
      { path: 'dresses/:id', component: DressDetailComponent, title: 'Dress · Dress Store' },
      { path: 'login', component: LoginComponent, title: 'Log in · Dress Store' },
      { path: 'register', component: RegisterComponent, title: 'Create account · Dress Store' },
      { path: 'account', component: AccountComponent, canActivate: [roleGuard('Customer')], title: 'My account · Dress Store' },
    ],
  },
  {
    path: 'admin', component: AdminShellComponent, canActivate: [roleGuard('Manager', 'Cashier', 'Tailor', 'Sales')], children: [
      { path: '', component: AdminHomeComponent },
      { path: 'dashboard', component: DashboardComponent, canActivate: [roleGuard('Manager')], title: 'Dashboard' },
      { path: 'rentals/new', component: NewRentalComponent, canActivate: [roleGuard('Manager', 'Cashier')], title: 'New rental' },
      { path: 'rentals/:id', component: RentalDetailComponent, title: 'Rental' },
      { path: 'rentals', component: RentalsListComponent, title: 'Rentals' },
      { path: 'pos', component: PosComponent, canActivate: [roleGuard('Manager', 'Cashier')], title: 'Point of sale' },
      { path: 'sales', component: SalesListComponent, title: 'Sales' },
      { path: 'fittings', component: FittingsAdminComponent, title: 'Fittings' },
      { path: 'alterations', component: AlterationsComponent, title: 'Alterations' },
      { path: 'dresses', component: DressesAdminComponent, title: 'Dresses' },
      { path: 'customers', component: CustomersAdminComponent, title: 'Customers' },
      { path: 'promotions', component: PromotionsComponent, title: 'Promotions' },
      { path: 'payments', component: PaymentsComponent, canActivate: [roleGuard('Manager', 'Cashier')], title: 'Payments' },
      { path: 'employees', component: EmployeesComponent, canActivate: [roleGuard('Manager')], title: 'Employees' },
    ],
  },
  { path: '**', redirectTo: '' },
];
