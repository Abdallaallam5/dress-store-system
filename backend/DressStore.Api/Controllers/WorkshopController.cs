using DressStore.Api.Data;
using DressStore.Api.DTOs;
using DressStore.Api.Models;
using DressStore.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace DressStore.Api.Controllers;

/// <summary>Fitting (prova) appointments — customers book online, staff book at the counter.</summary>
[Route("api/fittings"), Authorize]
public class FittingsController : ApiBase
{
    private readonly AppDbContext _db;
    public FittingsController(AppDbContext db) => _db = db;

    private static object View(FittingAppointment f) => new
    {
        f.Id, f.CustomerId, Customer = f.Customer?.Name, CustomerPhone = f.Customer?.Phone,
        f.DressId, Dress = f.Dress?.Name, DressImage = f.Dress?.ImageUrl,
        f.DateTime, f.Notes, f.Status, f.CreatedAt,
        Alterations = f.Alterations.Select(a => new { a.Id, a.Description, a.Status, a.DueDate }),
    };

    private IQueryable<FittingAppointment> Full => _db.FittingAppointments
        .Include(f => f.Customer).Include(f => f.Dress).Include(f => f.Alterations);

    [HttpGet, Authorize(Roles = Roles.Staff)]
    public async Task<IActionResult> GetAll(DateOnly? date, AppointmentStatus? status)
    {
        var q = Full.AsQueryable();
        if (date.HasValue)
        {
            var start = date.Value.ToDateTime(TimeOnly.MinValue); var end = start.AddDays(1);
            q = q.Where(f => f.DateTime >= start && f.DateTime < end);
        }
        if (status.HasValue) q = q.Where(f => f.Status == status);
        var list = await q.OrderBy(f => f.DateTime).Take(300).ToListAsync();
        return Ok(list.Select(View));
    }

    [HttpGet("mine"), Authorize(Roles = Roles.Customer)]
    public async Task<IActionResult> Mine()
    {
        var list = await Full.Where(f => f.CustomerId == CurrentUserId).OrderByDescending(f => f.DateTime).ToListAsync();
        return Ok(list.Select(View));
    }

    [HttpPost]
    public async Task<IActionResult> Create(FittingRequest req)
    {
        int customerId;
        if (IsCustomer) customerId = CurrentUserId;
        else if (CurrentRole is Roles.Manager or Roles.Cashier or Roles.Sales && req.CustomerId.HasValue) customerId = req.CustomerId.Value;
        else return BadRequest(new { message = "Choose a customer." });

        if (req.DateTime < DateTime.Now) return BadRequest(new { message = "Choose a time in the future." });
        if (req.DateTime.Hour < 11 || req.DateTime.Hour >= 22) return BadRequest(new { message = "Fittings are between 11:00 and 22:00." });
        if (!await _db.Dresses.AnyAsync(d => d.Id == req.DressId && d.Status != DressStatus.Sold && d.Status != DressStatus.Retired))
            return BadRequest(new { message = "Dress not available." });

        // one fitting room: no two fittings within the same 30 minutes
        var from = req.DateTime.AddMinutes(-29); var to = req.DateTime.AddMinutes(29);
        if (await _db.FittingAppointments.AnyAsync(f => f.Status == AppointmentStatus.Booked && f.DateTime >= from && f.DateTime <= to))
            return Conflict(new { message = "This time slot is taken. Try 30 minutes earlier or later." });

        var f = new FittingAppointment { CustomerId = customerId, DressId = req.DressId, DateTime = req.DateTime, Notes = req.Notes };
        _db.FittingAppointments.Add(f);
        await _db.SaveChangesAsync();
        return Ok(View(await Full.FirstAsync(x => x.Id == f.Id)));
    }

    [HttpPut("{id:int}/status")]
    public async Task<IActionResult> SetStatus(int id, StatusRequest<AppointmentStatus> req)
    {
        var f = await Full.FirstOrDefaultAsync(x => x.Id == id);
        if (f == null) return NotFound();
        if (IsCustomer && (f.CustomerId != CurrentUserId || req.Status != AppointmentStatus.Cancelled)) return Forbid();
        f.Status = req.Status;
        await _db.SaveChangesAsync();
        return Ok(View(f));
    }
}

/// <summary>Alteration and repair jobs for the tailor.</summary>
[Route("api/alterations"), Authorize(Roles = Roles.Staff)]
public class AlterationsController : ApiBase
{
    private readonly AppDbContext _db;
    public AlterationsController(AppDbContext db) => _db = db;

    private static object View(Alteration a) => new
    {
        a.Id, a.DressId, Dress = a.Dress?.Name, DressBarcode = a.Dress?.Barcode,
        a.AppointmentId, Customer = a.Appointment?.Customer?.Name, a.RentalId,
        a.TailorId, Tailor = a.Tailor?.Name,
        a.Description, a.Cost, a.DueDate, a.Status, a.CreatedAt, a.CompletedAt,
        IsLate = a.Status != AlterationStatus.Done && a.Status != AlterationStatus.Cancelled && a.DueDate < DateOnly.FromDateTime(DateTime.Today),
    };

    private IQueryable<Alteration> Full => _db.Alterations
        .Include(a => a.Dress).Include(a => a.Tailor).Include(a => a.Appointment).ThenInclude(f => f!.Customer);

    [HttpGet]
    public async Task<IActionResult> GetAll(AlterationStatus? status, bool mine = false)
    {
        var q = Full.AsQueryable();
        if (status.HasValue) q = q.Where(a => a.Status == status);
        if (mine) { var me = CurrentUserId; q = q.Where(a => a.TailorId == me || a.TailorId == null); }
        var list = await q.OrderBy(a => a.Status == AlterationStatus.Done).ThenBy(a => a.DueDate).Take(300).ToListAsync();
        return Ok(list.Select(View));
    }

    [HttpGet("tailors")]
    public async Task<IActionResult> Tailors() =>
        Ok(await _db.Employees.Where(e => e.Role == EmployeeRole.Tailor && e.IsActive).Select(e => new { e.Id, e.Name }).ToListAsync());

    [HttpPost]
    public async Task<IActionResult> Create(AlterationRequest req)
    {
        if (!await _db.Dresses.AnyAsync(d => d.Id == req.DressId)) return BadRequest(new { message = "Dress not found." });
        var a = new Alteration
        {
            DressId = req.DressId, AppointmentId = req.AppointmentId, Description = req.Description.Trim(),
            Cost = req.Cost, DueDate = req.DueDate,
            TailorId = req.TailorId ?? (CurrentRole == Roles.Tailor ? CurrentUserId : null),
        };
        _db.Alterations.Add(a);
        await _db.SaveChangesAsync();
        return Ok(View(await Full.FirstAsync(x => x.Id == a.Id)));
    }

    [HttpPut("{id:int}/status"), Authorize(Roles = Roles.Workshop)]
    public async Task<IActionResult> SetStatus(int id, StatusRequest<AlterationStatus> req)
    {
        var a = await Full.FirstOrDefaultAsync(x => x.Id == id);
        if (a == null) return NotFound();
        a.Status = req.Status;
        if (req.Status == AlterationStatus.InProgress && a.TailorId == null && CurrentRole == Roles.Tailor) a.TailorId = CurrentUserId;
        if (req.Status == AlterationStatus.Done)
        {
            a.CompletedAt = DateTime.UtcNow;
            // a repaired dress goes back on the rack when no other repair job is open
            var openJobs = await _db.Alterations.AnyAsync(x => x.DressId == a.DressId && x.Id != a.Id && x.RentalId != null
                                                             && (x.Status == AlterationStatus.Pending || x.Status == AlterationStatus.InProgress));
            if (a.RentalId != null && !openJobs && a.Dress!.Status == DressStatus.InRepair) a.Dress.Status = DressStatus.Available;
        }
        await _db.SaveChangesAsync();
        return Ok(View(a));
    }
}
