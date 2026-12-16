using DressStore.Api.Data;
using DressStore.Api.DTOs;
using DressStore.Api.Models;
using DressStore.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace DressStore.Api.Controllers;

[Route("api/dresses")]
public class DressesController : ApiBase
{
    private readonly AppDbContext _db;
    private readonly RentalService _rentals;
    public DressesController(AppDbContext db, RentalService rentals) { _db = db; _rentals = rentals; }

    /// <summary>Public catalog with filters. With from/to it returns only dresses free for those dates.</summary>
    [HttpGet]
    public async Task<IActionResult> GetAll(string? search, string? category, string? size, string? color,
        DateOnly? from, DateOnly? to, bool includeAll = false)
    {
        var q = _db.Dresses.AsQueryable();
        var staff = User.Identity?.IsAuthenticated == true && !IsCustomer;
        if (!(includeAll && staff))
            q = q.Where(d => d.Status != DressStatus.Sold && d.Status != DressStatus.Retired);
        if (!string.IsNullOrWhiteSpace(search))
            q = q.Where(d => d.Name.Contains(search) || d.Barcode == search || d.Color.Contains(search));
        if (!string.IsNullOrWhiteSpace(category)) q = q.Where(d => d.Category == category);
        if (!string.IsNullOrWhiteSpace(size)) q = q.Where(d => d.Size == size);
        if (!string.IsNullOrWhiteSpace(color)) q = q.Where(d => d.Color.Contains(color));
        if (from.HasValue && to.HasValue)
        {
            var f = from.Value; var t = to.Value;
            q = q.Where(d => d.ForRent && !_db.Rentals.Any(r => r.DressId == d.Id
                && (r.Status == RentalStatus.Reserved || r.Status == RentalStatus.Active)
                && r.StartDate <= t && r.EndDate >= f));
        }
        return Ok(await q.OrderBy(d => d.Category).ThenBy(d => d.Name).ToListAsync());
    }

    [HttpGet("categories")]
    public async Task<IActionResult> Categories() =>
        Ok(await _db.Dresses.Select(d => d.Category).Distinct().OrderBy(c => c).ToListAsync());

    /// <summary>Dress details plus the booked date ranges, for the availability calendar.</summary>
    [HttpGet("{id:int}")]
    public async Task<IActionResult> Get(int id)
    {
        var d = await _db.Dresses.FindAsync(id);
        if (d == null) return NotFound();
        var today = DateOnly.FromDateTime(DateTime.Today);
        var booked = await _db.Rentals
            .Where(r => r.DressId == id && (r.Status == RentalStatus.Reserved || r.Status == RentalStatus.Active) && r.EndDate >= today)
            .OrderBy(r => r.StartDate)
            .Select(r => new { r.StartDate, r.EndDate })
            .ToListAsync();
        return Ok(new { dress = d, booked, settings = _rentals.Settings });
    }

    [HttpGet("{id:int}/availability")]
    public async Task<IActionResult> Availability(int id, DateOnly from, DateOnly to)
    {
        var d = await _db.Dresses.FindAsync(id);
        if (d == null) return NotFound();
        if (to < from) return BadRequest(new { message = "End date must be after start date." });
        var free = d.ForRent && d.Status != DressStatus.Sold && d.Status != DressStatus.Retired
                   && await _rentals.IsFreeAsync(id, from, to);
        return Ok(new { available = free, rent = _rentals.RentFor(d, from, to), deposit = d.DepositAmount, days = RentalService.Days(from, to) });
    }

    [Authorize(Roles = Roles.Staff), HttpGet("barcode/{code}")]
    public async Task<IActionResult> ByBarcode(string code)
    {
        var d = await _db.Dresses.FirstOrDefaultAsync(x => x.Barcode == code);
        return d == null ? NotFound(new { message = "No dress with this barcode." }) : Ok(d);
    }

    [Authorize(Roles = Roles.Catalog), HttpPost]
    public async Task<IActionResult> Create(DressRequest req)
    {
        var d = new Dress();
        Map(req, d);
        d.Barcode = string.IsNullOrWhiteSpace(req.Barcode) ? await NextBarcode() : req.Barcode.Trim();
        if (await _db.Dresses.AnyAsync(x => x.Barcode == d.Barcode))
            return Conflict(new { message = "Barcode already used." });
        _db.Dresses.Add(d);
        await _db.SaveChangesAsync();
        return CreatedAtAction(nameof(Get), new { id = d.Id }, d);
    }

    [Authorize(Roles = Roles.Staff), HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, DressRequest req)
    {
        var d = await _db.Dresses.FindAsync(id);
        if (d == null) return NotFound();
        // Tailors may only change the status (e.g. back from repair); catalog staff edit everything.
        if (CurrentRole == Roles.Tailor || CurrentRole == Roles.Cashier)
        {
            if (req.Status.HasValue) d.Status = req.Status.Value;
        }
        else
        {
            Map(req, d);
            if (!string.IsNullOrWhiteSpace(req.Barcode) && req.Barcode != d.Barcode)
            {
                if (await _db.Dresses.AnyAsync(x => x.Barcode == req.Barcode && x.Id != id))
                    return Conflict(new { message = "Barcode already used." });
                d.Barcode = req.Barcode.Trim();
            }
        }
        await _db.SaveChangesAsync();
        return Ok(d);
    }

    /// <summary>Dresses with history are retired, never deleted, so old invoices stay valid.</summary>
    [Authorize(Roles = Roles.Manager), HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var d = await _db.Dresses.FindAsync(id);
        if (d == null) return NotFound();
        var used = await _db.Rentals.AnyAsync(r => r.DressId == id) || await _db.SaleItems.AnyAsync(s => s.DressId == id)
                   || await _db.FittingAppointments.AnyAsync(f => f.DressId == id) || await _db.Alterations.AnyAsync(a => a.DressId == id);
        if (used) d.Status = DressStatus.Retired; else _db.Dresses.Remove(d);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    private static void Map(DressRequest r, Dress d)
    {
        d.Name = r.Name.Trim(); d.Category = r.Category.Trim(); d.Size = r.Size.Trim(); d.Color = r.Color.Trim();
        d.Description = r.Description; d.ImageUrl = r.ImageUrl;
        d.SalePrice = r.SalePrice; d.RentPrice = r.RentPrice; d.DepositAmount = r.DepositAmount;
        d.ForSale = r.ForSale; d.ForRent = r.ForRent;
        if (r.Status.HasValue) d.Status = r.Status.Value;
    }

    private async Task<string> NextBarcode()
    {
        var n = await _db.Dresses.CountAsync() + 1;
        string code;
        do { code = $"DS-{n++:D4}"; } while (await _db.Dresses.AnyAsync(d => d.Barcode == code));
        return code;
    }
}
