using DressStore.Api.Data;
using DressStore.Api.DTOs;
using DressStore.Api.Models;
using DressStore.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace DressStore.Api.Controllers;

[Route("api/promotions")]
public class PromotionsController : ApiBase
{
    private readonly AppDbContext _db;
    public PromotionsController(AppDbContext db) => _db = db;

    /// <summary>Public: promotions running today (shown on the home page).</summary>
    [HttpGet("active")]
    public async Task<IActionResult> Active()
    {
        var today = DateOnly.FromDateTime(DateTime.Today);
        return Ok(await _db.Promotions.Where(p => p.StartDate <= today && p.EndDate >= today).OrderByDescending(p => p.DiscountPercent).ToListAsync());
    }

    [HttpGet, Authorize(Roles = Roles.Staff)]
    public async Task<IActionResult> GetAll()
    {
        var today = DateOnly.FromDateTime(DateTime.Today);
        var list = await _db.Promotions.Include(p => p.CreatedBy).OrderByDescending(p => p.StartDate).ToListAsync();
        return Ok(list.Select(p => new
        {
            p.Id, p.Title, p.Description, p.DiscountPercent, p.StartDate, p.EndDate, CreatedBy = p.CreatedBy?.Name,
            State = p.EndDate < today ? "Ended" : p.StartDate > today ? "Scheduled" : "Running",
            Sales = _db.Sales.Count(s => s.PromotionId == p.Id),
        }));
    }

    [HttpPost, Authorize(Roles = Roles.Catalog)]
    public async Task<IActionResult> Create(PromotionRequest req)
    {
        if (req.EndDate < req.StartDate) return BadRequest(new { message = "End date must be after start date." });
        var p = new Promotion { Title = req.Title.Trim(), Description = req.Description, DiscountPercent = req.DiscountPercent, StartDate = req.StartDate, EndDate = req.EndDate, CreatedById = CurrentUserId };
        _db.Promotions.Add(p);
        await _db.SaveChangesAsync();
        return Ok(p);
    }

    [HttpPut("{id:int}"), Authorize(Roles = Roles.Catalog)]
    public async Task<IActionResult> Update(int id, PromotionRequest req)
    {
        var p = await _db.Promotions.FindAsync(id);
        if (p == null) return NotFound();
        if (req.EndDate < req.StartDate) return BadRequest(new { message = "End date must be after start date." });
        p.Title = req.Title.Trim(); p.Description = req.Description; p.DiscountPercent = req.DiscountPercent; p.StartDate = req.StartDate; p.EndDate = req.EndDate;
        await _db.SaveChangesAsync();
        return Ok(p);
    }

    [HttpDelete("{id:int}"), Authorize(Roles = Roles.Catalog)]
    public async Task<IActionResult> Delete(int id)
    {
        var p = await _db.Promotions.FindAsync(id);
        if (p == null) return NotFound();
        if (await _db.Sales.AnyAsync(s => s.PromotionId == id))
            p.EndDate = DateOnly.FromDateTime(DateTime.Today).AddDays(-1);      // used on invoices: end it instead
        else _db.Promotions.Remove(p);
        await _db.SaveChangesAsync();
        return NoContent();
    }
}

[Route("api/employees"), Authorize(Roles = Roles.Manager)]
public class EmployeesController : ApiBase
{
    private readonly AppDbContext _db;
    private readonly PasswordHasher<User> _hasher = new();
    public EmployeesController(AppDbContext db) => _db = db;

    private static object View(Employee e) => new { e.Id, e.Name, e.Email, e.Phone, e.Role, e.Salary, e.HireDate, e.IsActive, e.CreatedAt };

    [HttpGet]
    public async Task<IActionResult> GetAll() =>
        Ok((await _db.Employees.OrderBy(e => e.Role).ThenBy(e => e.Name).ToListAsync()).Select(View));

    [HttpPost]
    public async Task<IActionResult> Create(EmployeeRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Password) || req.Password.Length < 6)
            return BadRequest(new { message = "Password must be at least 6 characters." });
        if (await _db.Users.AnyAsync(u => u.Email == req.Email)) return Conflict(new { message = "Email already used." });
        var e = new Employee { Name = req.Name.Trim(), Email = req.Email.Trim(), Phone = req.Phone, Role = req.Role, Salary = req.Salary, HireDate = req.HireDate, IsActive = req.IsActive };
        e.PasswordHash = _hasher.HashPassword(e, req.Password);
        _db.Employees.Add(e);
        await _db.SaveChangesAsync();
        return Ok(View(e));
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, EmployeeRequest req)
    {
        var e = await _db.Employees.FindAsync(id);
        if (e == null) return NotFound();
        if (await _db.Users.AnyAsync(u => u.Email == req.Email && u.Id != id)) return Conflict(new { message = "Email already used." });
        if (id == CurrentUserId && (!req.IsActive || req.Role != EmployeeRole.Manager))
            return BadRequest(new { message = "You cannot deactivate yourself or remove your own manager role." });
        e.Name = req.Name.Trim(); e.Email = req.Email.Trim(); e.Phone = req.Phone; e.Role = req.Role; e.Salary = req.Salary; e.HireDate = req.HireDate; e.IsActive = req.IsActive;
        if (!string.IsNullOrWhiteSpace(req.Password))
        {
            if (req.Password.Length < 6) return BadRequest(new { message = "Password must be at least 6 characters." });
            e.PasswordHash = _hasher.HashPassword(e, req.Password);
        }
        await _db.SaveChangesAsync();
        return Ok(View(e));
    }
}

[Route("api/payments"), Authorize(Roles = Roles.Counter)]
public class PaymentsController : ApiBase
{
    private readonly AppDbContext _db;
    public PaymentsController(AppDbContext db) => _db = db;

    /// <summary>Payments are read-only: corrections are made with refunds, so the record stays auditable.</summary>
    [HttpGet]
    public async Task<IActionResult> GetAll(DateOnly? from, DateOnly? to, PaymentMethod? method, PaymentType? type)
    {
        var f = (from ?? DateOnly.FromDateTime(DateTime.Today).AddDays(-30)).ToDateTime(TimeOnly.MinValue);
        var t = (to ?? DateOnly.FromDateTime(DateTime.Today)).ToDateTime(TimeOnly.MaxValue);
        var q = _db.Payments.Where(p => p.PaidAt >= f && p.PaidAt <= t);
        if (method.HasValue) q = q.Where(p => p.Method == method);
        if (type.HasValue) q = q.Where(p => p.Type == type);
        var list = await q.OrderByDescending(p => p.PaidAt)
            .Select(p => new
            {
                p.Id, p.Amount, p.Method, p.Type, p.Reference, p.PaidAt, p.RentalId, p.SaleId,
                Customer = p.Rental != null ? p.Rental.Customer!.Name : p.Sale != null ? p.Sale.Customer!.Name : null,
                ReceivedBy = _db.Users.Where(u => u.Id == p.ReceivedById).Select(u => u.Name).FirstOrDefault(),
            }).ToListAsync();
        var incoming = list.Where(p => p.Type != PaymentType.Refund && !(p.Type == PaymentType.Fine && p.Reference == "Deducted from deposit")).Sum(p => p.Amount);
        var refunds = list.Where(p => p.Type == PaymentType.Refund).Sum(p => p.Amount);
        return Ok(new { payments = list, incoming, refunds, net = incoming - refunds });
    }
}

[Route("api/dashboard"), Authorize(Roles = Roles.Manager)]
public class DashboardController : ApiBase
{
    private readonly AppDbContext _db;
    public DashboardController(AppDbContext db) => _db = db;

    [HttpGet]
    public async Task<IActionResult> Get()
    {
        var today = DateOnly.FromDateTime(DateTime.Today);
        var dayStart = DateTime.Today;
        var monthStart = new DateTime(dayStart.Year, dayStart.Month, 1);
        var sixMonthsAgo = monthStart.AddMonths(-5);

        // Cash actually received (rent, sale, fines paid, alterations) minus refunds; deposits are held, not revenue.
        var payments = await _db.Payments.Where(p => p.PaidAt >= sixMonthsAgo)
            .Select(p => new { p.PaidAt, p.Amount, p.Type, p.Reference }).ToListAsync();
        var revenueRows = payments
            .Where(p => p.Type == PaymentType.Rent || p.Type == PaymentType.Sale || p.Type == PaymentType.Alteration || p.Type == PaymentType.Fine)
            .ToList();

        var revenueByMonth = Enumerable.Range(0, 6).Select(i =>
        {
            var m = sixMonthsAgo.AddMonths(i);
            var rows = revenueRows.Where(p => p.PaidAt.Year == m.Year && p.PaidAt.Month == m.Month).ToList();
            return new
            {
                Month = m.ToString("MMM yyyy"),
                Rentals = rows.Where(p => p.Type != PaymentType.Sale).Sum(p => p.Amount),
                Sales = rows.Where(p => p.Type == PaymentType.Sale).Sum(p => p.Amount),
            };
        }).ToList();

        var activeRentals = await _db.Rentals.CountAsync(r => r.Status == RentalStatus.Active);
        var overdue = await _db.Rentals.Include(r => r.Customer).Include(r => r.Dress)
            .Where(r => r.Status == RentalStatus.Active && r.EndDate < today).OrderBy(r => r.EndDate)
            .Select(r => new { r.Id, Customer = r.Customer!.Name, r.Customer.Phone, Dress = r.Dress!.Name, r.EndDate }).ToListAsync();
        var weekEnd = today.AddDays(7);
        var pickups = await _db.Rentals.Where(r => r.Status == RentalStatus.Reserved && r.StartDate >= today && r.StartDate <= weekEnd)
            .OrderBy(r => r.StartDate)
            .Select(r => new { r.Id, Customer = r.Customer!.Name, Dress = r.Dress!.Name, r.StartDate, r.IsPaid }).ToListAsync();
        var fittingsToday = await _db.FittingAppointments.CountAsync(f => f.DateTime >= dayStart && f.DateTime < dayStart.AddDays(1) && f.Status == AppointmentStatus.Booked);
        var openAlterations = await _db.Alterations.CountAsync(a => a.Status == AlterationStatus.Pending || a.Status == AlterationStatus.InProgress);
        var dressesByStatus = await _db.Dresses.GroupBy(d => d.Status).Select(g => new { Status = g.Key, Count = g.Count() }).ToListAsync();
        var topDresses = await _db.Rentals.Where(r => r.Status != RentalStatus.Cancelled)
            .GroupBy(r => new { r.DressId, r.Dress!.Name })
            .Select(g => new { g.Key.DressId, g.Key.Name, Rentals = g.Count(), Revenue = g.Sum(r => r.RentAmount) })
            .OrderByDescending(x => x.Rentals).Take(5).ToListAsync();
        var outstanding = await _db.Rentals.SumAsync(r => r.BalanceDue);

        var todayRows = revenueRows.Where(p => p.PaidAt >= dayStart).ToList();
        var monthRows = revenueRows.Where(p => p.PaidAt >= monthStart).ToList();

        return Ok(new
        {
            TodayRevenue = todayRows.Sum(p => p.Amount),
            MonthRevenue = monthRows.Sum(p => p.Amount),
            MonthSales = monthRows.Where(p => p.Type == PaymentType.Sale).Sum(p => p.Amount),
            MonthRentals = monthRows.Where(p => p.Type != PaymentType.Sale).Sum(p => p.Amount),
            ActiveRentals = activeRentals,
            OverdueCount = overdue.Count,
            Overdue = overdue,
            UpcomingPickups = pickups,
            FittingsToday = fittingsToday,
            OpenAlterations = openAlterations,
            OutstandingBalance = outstanding,
            DressesByStatus = dressesByStatus,
            TopDresses = topDresses,
            RevenueByMonth = revenueByMonth,
        });
    }
}
