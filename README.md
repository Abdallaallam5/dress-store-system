# Dress Store Management System

A full web system for a dress store that **rents, sells and tailors** dresses — built from the System Analysis & Design project (vision, FURPS+, use cases, class diagram and ERD).

| Part | Technology |
|---|---|
| Backend | ASP.NET Core 10 Web API · Entity Framework Core 10 · SQL Server · JWT roles · Swagger |
| Frontend | Angular 19 (standalone components) |

## What it does

**Customers (public website)**
- Browse the catalog, filter by category, size, color and **exact rental dates**.
- See a dress’s booked dates, get the price (rent + deposit), and see similar free dresses when it is taken.
- Create an account, **reserve a dress online** (pay at the store), **book a fitting (prova)**, and follow their bookings.

**Staff panel (`/admin`)** — what each role sees:

| Screen | Manager | Cashier | Tailor | Sales |
|---|:-:|:-:|:-:|:-:|
| Dashboard (revenue, overdue, pickups, top dresses) | ✓ | | | |
| New rental (UC-01) · take payment · pickup | ✓ | ✓ | | |
| Rentals & returns (UC-02: inspection, late/damage fine, deposit refund) | ✓ | ✓ | ✓ | view |
| Point of sale (UC-03: barcode, promotion, cash/card, invoice) | ✓ | ✓ | | |
| Fittings and alteration jobs | ✓ | ✓ | ✓ | ✓ |
| Dresses (catalog, prices, status) | ✓ | status | status | ✓ |
| Customers and their history | ✓ | ✓ | | view |
| Promotions | ✓ | | | ✓ |
| Payments (read-only, auditable) | ✓ | ✓ | | |
| Employees and salaries | ✓ | | | |

Business rules (in `appsettings.json` → `StoreSettings`): rent covers 3 days, each extra day +20%, late fine 300 EGP/day. A damaged return sends the dress to **In Repair** and opens a repair job for the tailor; when the job is done the dress is available again. A dress with future rentals cannot be sold.

Card payments use a **simulated gateway** (`PaymentGateway` in `Services/Services.cs`). Card last digits `0000` are always declined, for testing. Replace it with Paymob / Fawry / Stripe for real payments.

## Run it

### 1. API
Requirements: .NET 10 SDK and SQL Server (Express or LocalDB is fine).

1. Open `backend/DressStore.Api/appsettings.json` and check the connection string. Examples:
   - SQL Server Express: `Server=.\\SQLEXPRESS;Database=DressStoreDb;Trusted_Connection=True;TrustServerCertificate=True`
   - LocalDB: `Server=(localdb)\\MSSQLLocalDB;Database=DressStoreDb;Trusted_Connection=True`
2. Change `Jwt:Key` to your own long random secret.
3. Run:
   ```bash
   cd backend/DressStore.Api
   dotnet run
   ```
   The database and demo data are created automatically on the first run. Swagger: http://localhost:5080/swagger

(Or open `DressStore.sln` in Visual Studio and press F5.)

> To use EF migrations instead of the automatic creation: delete the `EnsureCreated()` line in `Program.cs`, then `dotnet ef migrations add Initial` and `dotnet ef database update`.

### 2. Website
Requirements: Node.js 18+.
```bash
cd frontend/dress-store-web
npm install
npm start
```
Open http://localhost:4200. If the API runs on another port, change `API_URL` in `src/app/core/core.ts`.

### Demo accounts (password `Pass@123`)
| Role | Email |
|---|---|
| Manager | manager@dressstore.com |
| Cashier | cashier@dressstore.com |
| Tailor | tailor@dressstore.com |
| Sales | sales@dressstore.com |
| Customer | customer@dressstore.com |

## Project structure
```
backend/DressStore.Api
  Models/Entities.cs        entities = the class diagram / ERD (Users TPH, Dresses, Rentals, Inspections, Sales, SaleItems, Payments, FittingAppointments, Alterations, Promotions)
  Data/AppDbContext.cs      EF Core mapping (enums as text, no cascade deletes)
  Data/DbSeeder.cs          demo data
  Services/Services.cs      JWT, pricing/availability/fines, payment gateway
  Controllers/              auth, dresses, customers, rentals, sales, fittings, alterations, promotions, employees, payments, dashboard
frontend/dress-store-web/src/app
  core/core.ts              API client, auth, guards, pipes
  shared/pickers.component  customer and dress pickers (search / barcode)
  pages/public              catalog, dress page, login/register, my bookings
  pages/admin               staff panel screens
```

## Author
**Abdalla Allam** — Back-End .NET Developer
[LinkedIn](https://www.linkedin.com/in/abdalla-allam-483562272) · [GitHub](https://github.com/Abdallaallam5)
