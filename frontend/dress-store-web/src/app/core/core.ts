import { Injectable, inject, Pipe, PipeTransform } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpInterceptorFn, HttpParams } from '@angular/common/http';
import { CanActivateFn, Router } from '@angular/router';
import { Observable, catchError, throwError } from 'rxjs';

/** Change this if the API runs on another port. */
export const API_URL = 'http://localhost:5080/api';
export const CURRENCY = 'EGP';

export type Role = 'Manager' | 'Cashier' | 'Tailor' | 'Sales' | 'Customer';
export const STAFF: Role[] = ['Manager', 'Cashier', 'Tailor', 'Sales'];

export interface AuthUser { token: string; id: number; name: string; role: Role; email?: string; }

export interface Dress {
  id: number; name: string; category: string; size: string; color: string; description?: string; imageUrl?: string;
  barcode: string; salePrice: number; rentPrice: number; depositAmount: number; forSale: boolean; forRent: boolean;
  status: 'Available' | 'Rented' | 'InRepair' | 'Sold' | 'Retired';
}
export interface Customer { id: number; name: string; phone: string; email?: string; address?: string; nationalId?: string; }

@Injectable({ providedIn: 'root' })
export class AuthService {
  private key = 'dressstore.user';
  user: AuthUser | null = this.load();

  private load(): AuthUser | null {
    try { return JSON.parse(localStorage.getItem(this.key) || 'null'); } catch { return null; }
  }
  set(u: AuthUser | null) {
    this.user = u;
    try { u ? localStorage.setItem(this.key, JSON.stringify(u)) : localStorage.removeItem(this.key); } catch { /* storage unavailable */ }
  }
  get isStaff() { return !!this.user && STAFF.includes(this.user.role); }
  get isCustomer() { return this.user?.role === 'Customer'; }
  has(...roles: Role[]) { return !!this.user && roles.includes(this.user.role); }
  logout() { this.set(null); }
}

@Injectable({ providedIn: 'root' })
export class Api {
  private http = inject(HttpClient);

  private params(p?: Record<string, any>) {
    let hp = new HttpParams();
    Object.entries(p || {}).forEach(([k, v]) => { if (v !== null && v !== undefined && v !== '') hp = hp.set(k, String(v)); });
    return hp;
  }
  get<T = any>(path: string, p?: Record<string, any>): Observable<T> { return this.http.get<T>(API_URL + path, { params: this.params(p) }); }
  post<T = any>(path: string, body: any = {}): Observable<T> { return this.http.post<T>(API_URL + path, body); }
  put<T = any>(path: string, body: any = {}): Observable<T> { return this.http.put<T>(API_URL + path, body); }
  delete<T = any>(path: string): Observable<T> { return this.http.delete<T>(API_URL + path); }
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const token = auth.user?.token;
  const r = token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;
  return next(r).pipe(catchError((e: HttpErrorResponse) => {
    if (e.status === 401 && token) { auth.logout(); router.navigate(['/login']); }
    return throwError(() => e);
  }));
};

/** Route guard: the user must be logged in with one of the given roles. */
export function roleGuard(...roles: Role[]): CanActivateFn {
  return (_route, state) => {
    const auth = inject(AuthService);
    const router = inject(Router);
    if (!auth.user) return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
    if (roles.length && !auth.has(...roles)) return router.createUrlTree([auth.isStaff ? '/admin' : '/']);
    return true;
  };
}

export function errMsg(e: any): string {
  if (e?.status === 0) return 'Cannot reach the server. Is the API running?';
  if (e?.status === 403) return 'You do not have permission for this action.';
  const err = e?.error;
  if (err?.message) return err.message;
  if (err?.errors) return Object.values(err.errors).flat().join(' ');
  if (err?.title) return err.title;
  return 'Something went wrong. Please try again.';
}

export function todayIso(offsetDays = 0): string {
  const d = new Date(); d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

@Pipe({ name: 'money', standalone: true })
export class MoneyPipe implements PipeTransform {
  transform(v: number | null | undefined): string {
    const n = Number(v || 0);
    return n.toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' ' + CURRENCY;
  }
}

@Pipe({ name: 'spaced', standalone: true })
export class SpacedPipe implements PipeTransform {
  /** InRepair → In Repair */
  transform(v: string | null | undefined): string { return (v || '').replace(/([a-z])([A-Z])/g, '$1 $2'); }
}
