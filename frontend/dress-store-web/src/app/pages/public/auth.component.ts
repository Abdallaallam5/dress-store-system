import { Component, Input, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Api, AuthService, AuthUser, errMsg } from '../../core/core';

@Component({
  selector: 'app-login',
  imports: [FormsModule, RouterLink],
  template: `
  <section class="auth-box">
    <h1>Log in</h1>
    <form (ngSubmit)="submit()">
      <label>Email<input type="email" [(ngModel)]="email" name="email" required autocomplete="username"></label>
      <label>Password<input type="password" [(ngModel)]="password" name="password" required autocomplete="current-password"></label>
      @if (err) { <p class="error">{{ err }}</p> }
      <button class="btn wide" [disabled]="busy">{{ busy ? 'Logging in…' : 'Log in' }}</button>
    </form>
    <p class="muted">New customer? <a routerLink="/register">Create an account</a></p>
    <details class="demo">
      <summary>Demo accounts (password Pass&#64;123)</summary>
      <p>manager&#64;dressstore.com · cashier&#64;dressstore.com · tailor&#64;dressstore.com · sales&#64;dressstore.com · customer&#64;dressstore.com</p>
    </details>
  </section>`,
})
export class LoginComponent {
  private api = inject(Api); private auth = inject(AuthService); private router = inject(Router);
  @Input() returnUrl = '';
  email = ''; password = ''; err = ''; busy = false;

  submit() {
    this.err = ''; this.busy = true;
    this.api.post<AuthUser>('/auth/login', { email: this.email, password: this.password }).subscribe({
      next: u => {
        this.auth.set(u); this.busy = false;
        const staff = u.role !== 'Customer';
        this.router.navigateByUrl(this.returnUrl || (staff ? '/admin' : '/account'));
      },
      error: e => { this.err = errMsg(e); this.busy = false; },
    });
  }
}

@Component({
  selector: 'app-register',
  imports: [FormsModule, RouterLink],
  template: `
  <section class="auth-box">
    <h1>Create your account</h1>
    <form (ngSubmit)="submit()">
      <label>Full name<input [(ngModel)]="m.name" name="name" required></label>
      <label>Phone<input [(ngModel)]="m.phone" name="phone" required></label>
      <label>Email<input type="email" [(ngModel)]="m.email" name="email" required></label>
      <label>Address<input [(ngModel)]="m.address" name="address"></label>
      <label>Password<input type="password" [(ngModel)]="m.password" name="password" required minlength="6" autocomplete="new-password"></label>
      @if (err) { <p class="error">{{ err }}</p> }
      <button class="btn wide" [disabled]="busy">Create account</button>
    </form>
    <p class="muted">Already have an account? <a routerLink="/login">Log in</a></p>
  </section>`,
})
export class RegisterComponent {
  private api = inject(Api); private auth = inject(AuthService); private router = inject(Router);
  m: any = {}; err = ''; busy = false;

  submit() {
    this.err = '';
    if (!this.m.name || !this.m.phone || !this.m.email || (this.m.password || '').length < 6) {
      this.err = 'Fill in name, phone, email and a password of at least 6 characters.'; return;
    }
    this.busy = true;
    this.api.post<AuthUser>('/auth/register', this.m).subscribe({
      next: u => { this.auth.set(u); this.router.navigate(['/']); },
      error: e => { this.err = errMsg(e); this.busy = false; },
    });
  }
}
