import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/core';

@Component({
  selector: 'app-public-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
  <header class="site-header">
    <a routerLink="/" class="logo">Maison <span>Dress</span></a>
    <nav>
      <a routerLink="/" routerLinkActive="on" [routerLinkActiveOptions]="{ exact: true }">Collection</a>
      @if (auth.isCustomer) { <a routerLink="/account" routerLinkActive="on">My bookings</a> }
      @if (auth.isStaff) { <a routerLink="/admin" class="btn sm">Staff panel</a> }
      @if (auth.user) {
        <span class="hello">Hi, {{ auth.user.name.split(' ')[0] }}</span>
        <button class="btn ghost sm" (click)="logout()">Log out</button>
      } @else {
        <a routerLink="/login">Log in</a>
        <a routerLink="/register" class="btn sm">Create account</a>
      }
    </nav>
  </header>
  <main><router-outlet /></main>
  <footer class="site-footer">
    <p>Maison Dress · Wedding, engagement and soiree dresses — rent, buy and tailor.</p>
    <p class="muted">Dress Store Management System · System Analysis &amp; Design Project</p>
  </footer>`,
})
export class PublicShellComponent {
  auth = inject(AuthService);
  private router = inject(Router);
  logout() { this.auth.logout(); this.router.navigate(['/']); }
}
